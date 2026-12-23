import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface PreparedStatement {
  run: (...params: unknown[]) => RunResult;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
}

export interface VeltrixDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => PreparedStatement;
  close: () => void;
}

let rawDb: SqlJsDatabase | null = null;
let wrappedDb: VeltrixDatabase | null = null;
let currentDbPath = '';

function normalizeParams(params: unknown[]): SqlValue[] {
  return params.map((p) => (p === undefined ? null : (p as SqlValue)));
}

let persistTimer: NodeJS.Timeout | null = null;

function writeNow(): void {
  if (!rawDb || !currentDbPath) return;
  const data = rawDb.export();
  const tmpPath = `${currentDbPath}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, currentDbPath);
}

// Disk writes are batched (max 1 per second) so message traffic never blocks the bot
// long enough to miss Discord's 3-second interaction deadline.
function persistToDisk(): void {
  if (!rawDb || !currentDbPath || persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      writeNow();
    } catch (err) {
      console.error('[VELTRIX ERROR] Database save failed:', err);
    }
  }, 1000);
}

export function flushDb(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  writeNow();
}

export async function initDb(): Promise<VeltrixDatabase> {
  if (wrappedDb) return wrappedDb;

  currentDbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'veltrix.db');
  const dir = path.dirname(currentDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  process.on('exit', () => {
    try {
      if (rawDb) flushDb();
    } catch {
      /* ignore */
    }
  });

  const SQL = await initSqlJs();
  if (fs.existsSync(currentDbPath)) {
    const fileBuffer = fs.readFileSync(currentDbPath);
    rawDb = new SQL.Database(fileBuffer);
  } else {
    rawDb = new SQL.Database();
  }

  wrappedDb = {
    exec(sql: string): void {
      rawDb!.run(sql);
      persistToDisk();
    },

    prepare(sql: string): PreparedStatement {
      return {
        run(...params: unknown[]): RunResult {
          const bound = normalizeParams(params);
          rawDb!.run(sql, bound);
          const changes = rawDb!.getRowsModified();
          const rowIdRes = rawDb!.exec('SELECT last_insert_rowid() AS id');
          const lastInsertRowid =
            rowIdRes.length > 0 && rowIdRes[0].values.length > 0
              ? Number(rowIdRes[0].values[0][0])
              : 0;
          persistToDisk();
          return { changes, lastInsertRowid };
        },

        get(...params: unknown[]): Record<string, unknown> | undefined {
          const stmt = rawDb!.prepare(sql);
          try {
            stmt.bind(normalizeParams(params));
            if (stmt.step()) {
              return stmt.getAsObject() as Record<string, unknown>;
            }
            return undefined;
          } finally {
            stmt.free();
          }
        },

        all(...params: unknown[]): Array<Record<string, unknown>> {
          const stmt = rawDb!.prepare(sql);
          const rows: Array<Record<string, unknown>> = [];
          try {
            stmt.bind(normalizeParams(params));
            while (stmt.step()) {
              rows.push(stmt.getAsObject() as Record<string, unknown>);
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
      };
    },

    close(): void {
      if (rawDb) {
        flushDb();
        rawDb.close();
        rawDb = null;
      }
      wrappedDb = null;
    },
  };

  wrappedDb.exec('PRAGMA foreign_keys = ON;');
  runMigrations(wrappedDb);
  return wrappedDb;
}

export function getDb(): VeltrixDatabase {
  if (!wrappedDb) {
    throw new Error('Database not initialized. Call await initDb() first.');
  }
  return wrappedDb;
}

function runAddonMigrations(db: VeltrixDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_kv (
      guild_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (guild_id, key)
    );
    CREATE TABLE IF NOT EXISTS bot_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS member_voice_stats (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      seconds INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS info_panels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT,
      message_id TEXT,
      created_by TEXT NOT NULL,
      mode TEXT NOT NULL,
      items_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
  // One-time: the default prefix changed from "!" to "?" (only touches servers still on the old default).
  const done = db.prepare("SELECT 1 FROM bot_settings WHERE key = 'migrated_prefix_question_mark'").get();
  if (!done) {
    db.prepare("UPDATE guild_configs SET prefix = '?' WHERE prefix = '!'").run();
    db.prepare("INSERT INTO bot_settings (key, value) VALUES ('migrated_prefix_question_mark', '1')").run();
  }
}

function runMigrations(db: VeltrixDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_configs (
      guild_id TEXT PRIMARY KEY,
      moderation_activated INTEGER NOT NULL DEFAULT 0,
      activated_by TEXT,
      activated_at INTEGER,
      prefix TEXT NOT NULL DEFAULT '!',
      response_mode TEXT NOT NULL DEFAULT 'embed',
      mute_role_id TEXT,
      autorole_enabled INTEGER NOT NULL DEFAULT 0,
      autorole_ids TEXT NOT NULL DEFAULT '[]',
      welcome_config TEXT NOT NULL DEFAULT '{}',
      goodbye_config TEXT NOT NULL DEFAULT '{}',
      ai_config TEXT NOT NULL DEFAULT '{}',
      lockdown_active INTEGER NOT NULL DEFAULT 0,
      lockdown_snapshot TEXT NOT NULL DEFAULT '{}',
      starboard_config TEXT NOT NULL DEFAULT '{}',
      tempvoice_config TEXT NOT NULL DEFAULT '{}',
      suggest_channel_id TEXT
    );

    CREATE TABLE IF NOT EXISTS log_channels (
      guild_id TEXT NOT NULL,
      category TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      PRIMARY KEY (guild_id, category)
    );

    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings (guild_id, user_id);

    CREATE TABLE IF NOT EXISTS modlogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      duration_ms INTEGER,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_modlogs_guild ON modlogs (guild_id, created_at);

    CREATE TABLE IF NOT EXISTS automod_configs (
      guild_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      word_filter_enabled INTEGER NOT NULL DEFAULT 1,
      invite_filter_enabled INTEGER NOT NULL DEFAULT 1,
      punishment TEXT NOT NULL DEFAULT 'warn',
      use_default_words INTEGER NOT NULL DEFAULT 1,
      custom_words TEXT NOT NULL DEFAULT '[]',
      exempt_channels TEXT NOT NULL DEFAULT '[]',
      exempt_roles TEXT NOT NULL DEFAULT '[]',
      approved_invites TEXT NOT NULL DEFAULT '[]',
      escalation_rules TEXT NOT NULL DEFAULT '[]',
      fifth_stage_removal TEXT NOT NULL DEFAULT 'none'
    );

    CREATE TABLE IF NOT EXISTS security_configs (
      guild_id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS antinuke_whitelist (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      added_by TEXT NOT NULL,
      added_at INTEGER NOT NULL,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS antinuke_whitelist_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS approved_bots (
      guild_id TEXT NOT NULL,
      bot_id TEXT NOT NULL,
      approved_by TEXT NOT NULL,
      approved_at INTEGER NOT NULL,
      PRIMARY KEY (guild_id, bot_id)
    );

    CREATE TABLE IF NOT EXISTS security_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      type TEXT NOT NULL,
      actor_id TEXT,
      target_id TEXT,
      severity TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      action_taken TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sec_incidents_guild ON security_incidents (guild_id, created_at);

    CREATE TABLE IF NOT EXISTS ticket_panels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      style TEXT NOT NULL DEFAULT 'dropdown',
      categories_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL UNIQUE,
      panel_id INTEGER,
      category_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      custom_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      claimed_by TEXT,
      transcript_channel_id TEXT,
      created_at INTEGER NOT NULL,
      closed_at INTEGER,
      closed_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_tickets_guild_owner ON tickets (guild_id, owner_id, status);

    CREATE TABLE IF NOT EXISTS ticket_counters (
      guild_id TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS giveaways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      host_id TEXT NOT NULL,
      prize TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      end_message TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      winners_count INTEGER NOT NULL DEFAULT 1,
      required_role_id TEXT,
      required_messages INTEGER NOT NULL DEFAULT 0,
      required_server_id TEXT,
      extra_entry_roles TEXT NOT NULL DEFAULT '{}',
      ends_at INTEGER NOT NULL,
      ended INTEGER NOT NULL DEFAULT 0,
      winners TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS giveaway_entries (
      giveaway_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      entries_count INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (giveaway_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS member_message_counts (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS role_menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sticky_messages (
      channel_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      content TEXT NOT NULL,
      last_message_id TEXT,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS afk_users (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      since INTEGER NOT NULL,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS birthdays (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      month INTEGER NOT NULL,
      day INTEGER NOT NULL,
      last_announced_year INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS temp_voice_channels (
      channel_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      guild_id TEXT,
      channel_id TEXT NOT NULL,
      message TEXT NOT NULL,
      remind_at INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS premium_access (
      target_id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      granted_by TEXT NOT NULL,
      granted_at INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS premium_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      raw_command TEXT NOT NULL,
      parsed_action TEXT NOT NULL,
      status TEXT NOT NULL,
      executed_at INTEGER NOT NULL
    );
  `);

  runAddonMigrations(db);
}

export function closeDb(): void {
  if (wrappedDb) {
    wrappedDb.close();
  }
}
