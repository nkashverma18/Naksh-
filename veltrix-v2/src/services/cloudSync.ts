import type { VeltrixClient } from '../core/VeltrixClient.js';
import { getGuildTicketPanels } from '../database/repositories/ticketRepo.js';
import { UserFacingError } from '../utils/interaction.js';
import { logger } from '../utils/logger.js';
import { JOB_HANDLERS, setKnownCommands, verifyRequester } from './cloudJobs.js';
import { readSettings, readStats } from './guildSettings.js';

/**
 * Link between the website (Vercel) and this bot (Bot-Hosting).
 * Both sides talk to one Turso database:
 *   jobs                – the website queues work, the bot executes it and writes the outcome
 *   ticket_panels_sync  – a read-only copy of each server's ticket panels for the dashboard
 *   bot_status          – heartbeat so the dashboard can show "bot online"
 * Polling is cheap: one indexed SELECT every 15 s and a heartbeat write once a minute.
 */
export interface CloudRow { [k: string]: unknown }
export interface CloudClient {
  execute(q: { sql: string; args?: unknown[] } | string): Promise<{ rows: CloudRow[]; rowsAffected: number }>;
}

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS jobs (
     id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending', result TEXT, requested_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs (status, id)`,
  `CREATE TABLE IF NOT EXISTS ticket_panels_sync (guild_id TEXT NOT NULL, panel_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (guild_id, panel_id))`,
  `CREATE TABLE IF NOT EXISTS bot_status (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS guild_settings_sync (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS guild_stats_sync (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS embed_drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (guild_id, name))`,
];

const JOB_EXPIRY_MS = 10 * 60_000;
const STUCK_MS = 2 * 60_000;

export async function connectCloud(): Promise<CloudClient | null> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !authToken) return null;
  const { createClient } = await import('@libsql/client/web');
  // The web client talks HTTPS, so libsql:// is mapped to https://
  return createClient({ url: url.replace(/^libsql:/, 'https:'), authToken }) as unknown as CloudClient;
}

export async function ensureSchema(db: CloudClient): Promise<void> {
  for (const sql of SCHEMA) await db.execute(sql);
}

const now = () => Date.now();

async function finish(db: CloudClient, id: number, status: 'done' | 'failed', result: Record<string, unknown>): Promise<void> {
  await db.execute({ sql: 'UPDATE jobs SET status = ?, result = ?, updated_at = ? WHERE id = ?', args: [status, JSON.stringify(result), now(), id] });
}

/** Runs queued website jobs once. Exported separately so it can be tested without timers. */
export async function runJobsOnce(client: VeltrixClient, db: CloudClient): Promise<number> {
  await db.execute({ sql: `UPDATE jobs SET status = 'failed', result = ?, updated_at = ? WHERE status = 'running' AND updated_at < ?`, args: [JSON.stringify({ error: 'The bot took too long to finish this request.' }), now(), now() - STUCK_MS] });
  const pending = await db.execute(`SELECT id, guild_id, type, payload, requested_by, created_at FROM jobs WHERE status = 'pending' ORDER BY id LIMIT 5`);
  let handled = 0;

  for (const row of pending.rows) {
    const id = Number(row.id);
    // Claim atomically: only one bot instance can move a job from pending to running.
    const claim = await db.execute({ sql: `UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ? AND status = 'pending'`, args: [now(), id] });
    if (claim.rowsAffected !== 1) continue;
    handled++;
    try {
      if (now() - Number(row.created_at) > JOB_EXPIRY_MS) throw new UserFacingError('This request expired before the bot picked it up. Please try again.', 'Expired');
      const handler = JOB_HANDLERS[String(row.type)];
      if (!handler) throw new UserFacingError('Unknown request type.', 'Invalid Request');
      const guild = client.guilds.cache.get(String(row.guild_id)) ?? (await client.guilds.fetch(String(row.guild_id)).catch(() => null));
      if (!guild) throw new UserFacingError('Veltrix is not in this server.', 'Not Installed');
      await verifyRequester(guild, String(row.requested_by));
      let payload: unknown;
      try { payload = JSON.parse(String(row.payload)); } catch { throw new UserFacingError('Malformed request.', 'Invalid Request'); }
      const result = await handler(guild, payload, String(row.requested_by));
      await finish(db, id, 'done', result);
      if (String(row.type) === 'settings_update') await mirrorSettings(db, guild.id, true).catch(() => null);
    } catch (err) {
      if (err instanceof UserFacingError) {
        await finish(db, id, 'failed', { error: err.message });
      } else {
        logger.error(`Cloud job ${id} (${String(row.type)}) crashed:`, err);
        await finish(db, id, 'failed', { error: 'The bot hit an internal error while doing that. It was logged for the developer.' });
      }
    }
  }
  return handled;
}

const lastPanelHash = new Map<string, string>();

/** Copies each server's ticket panels to the cloud (only when something changed). */
export async function syncPanelsOnce(client: VeltrixClient, db: CloudClient): Promise<number> {
  let written = 0;
  for (const guild of client.guilds.cache.values()) {
    const panels = getGuildTicketPanels(guild.id).map((p) => {
      const first = p.categories[0];
      return {
        id: p.id, channelId: p.channelId, messageId: p.messageId ?? null, title: p.title, description: p.description, style: p.style,
        roleIds: first?.staffRoleIds ?? [], parentId: first?.parentCategoryId ?? null, transcriptId: first?.transcriptChannelId ?? null,
        types: p.categories.map((c) => ({ emoji: c.emoji ?? '', name: c.name, description: c.description })),
      };
    });
    const hash = JSON.stringify(panels);
    if (lastPanelHash.get(guild.id) === hash) continue;
    await db.execute({ sql: 'DELETE FROM ticket_panels_sync WHERE guild_id = ?', args: [guild.id] });
    for (const p of panels) await db.execute({ sql: 'INSERT INTO ticket_panels_sync (guild_id, panel_id, data) VALUES (?, ?, ?)', args: [guild.id, p.id, JSON.stringify(p)] });
    lastPanelHash.set(guild.id, hash);
    written++;
  }
  return written;
}

export async function heartbeat(client: VeltrixClient, db: CloudClient): Promise<void> {
  await db.execute({
    sql: `INSERT INTO bot_status (key, value, updated_at) VALUES ('heartbeat', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [JSON.stringify({ guilds: client.guilds.cache.size }), now()],
  });
  // Housekeeping: drop finished jobs after a week.
  await db.execute({ sql: `DELETE FROM jobs WHERE status IN ('done', 'failed') AND updated_at < ?`, args: [now() - 7 * 24 * 3600_000] });
}

const lastSettingsHash = new Map<string, string>();
const lastStatsHash = new Map<string, string>();

async function upsert(db: CloudClient, table: 'guild_settings_sync' | 'guild_stats_sync', guildId: string, json: string): Promise<void> {
  await db.execute({ sql: `INSERT INTO ${table} (guild_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (guild_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`, args: [guildId, json, now()] });
}

/** Writes the guild's current settings to the cloud when they changed (or when forced). */
export async function mirrorSettings(db: CloudClient, guildId: string, force = false): Promise<boolean> {
  const json = JSON.stringify(readSettings(guildId));
  if (!force && lastSettingsHash.get(guildId) === json) return false;
  await upsert(db, 'guild_settings_sync', guildId, json);
  lastSettingsHash.set(guildId, json);
  return true;
}

export async function syncSettingsOnce(client: VeltrixClient, db: CloudClient): Promise<number> {
  let n = 0;
  for (const g of client.guilds.cache.values()) if (await mirrorSettings(db, g.id)) n++;
  return n;
}

export async function syncStatsOnce(client: VeltrixClient, db: CloudClient): Promise<number> {
  let n = 0;
  for (const g of client.guilds.cache.values()) {
    const { updatedAt: _u, ...rest } = readStats(g) as Record<string, unknown>;
    void _u;
    const json = JSON.stringify(rest);
    if (lastStatsHash.get(g.id) === json) continue;
    await upsert(db, 'guild_stats_sync', g.id, JSON.stringify({ ...rest, updatedAt: now() }));
    lastStatsHash.set(g.id, json);
    n++;
  }
  return n;
}

/** Publishes the command list (for the dashboard's Commands page) and remembers valid names. */
export async function publishCommands(client: VeltrixClient, db: CloudClient): Promise<void> {
  setKnownCommands(client.commands.keys());
  const list = [...client.commands.values()].map((c) => ({ name: c.data.name, description: c.data.toJSON().description, category: c.category }));
  await db.execute({ sql: `INSERT INTO bot_status (key, value, updated_at) VALUES ('commands', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, args: [JSON.stringify(list), now()] });
}

let started = false;

export async function startCloudSync(client: VeltrixClient, injected?: CloudClient): Promise<void> {
  if (started) return;
  let db: CloudClient | null;
  try { db = injected ?? (await connectCloud()); } catch (err) { logger.error('Cloud sync could not start:', err); return; }
  if (!db) { logger.info('Cloud sync disabled (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN not set).'); return; }
  started = true;
  try { await ensureSchema(db); } catch (err) { logger.error('Cloud schema setup failed:', err); started = false; return; }

  let busy = false;
  const guard = (name: string, fn: () => Promise<unknown>) => async () => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (err) { logger.warn(`Cloud sync "${name}" failed: ${err instanceof Error ? err.message : String(err)}`); } finally { busy = false; }
  };
  const database = db;
  setKnownCommands(client.commands.keys());
  void guard('startup', async () => { await heartbeat(client, database); await publishCommands(client, database); await syncPanelsOnce(client, database); await syncSettingsOnce(client, database); await syncStatsOnce(client, database); })();
  setInterval(guard('jobs', () => runJobsOnce(client, database)), 15_000).unref();
  setInterval(guard('panels+heartbeat', async () => { await syncPanelsOnce(client, database); await syncSettingsOnce(client, database); await heartbeat(client, database); }), 60_000).unref();
  setInterval(guard('stats', () => syncStatsOnce(client, database)), 5 * 60_000).unref();
  logger.info('Cloud sync started (dashboard jobs every 15s).');
}
