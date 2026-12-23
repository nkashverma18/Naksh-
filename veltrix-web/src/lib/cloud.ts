import { createClient, type Client } from '@libsql/client/web';
import { config } from './env';

/** Shared Turso database (the bot reads and writes the same tables). */
let client: Client | null = null;
let schemaReady: Promise<void> | null = null;

export function cloudConfigured(): boolean {
  return Boolean(config.tursoUrl() && config.tursoToken());
}

export function db(): Client {
  if (!client) {
    const url = config.tursoUrl();
    const authToken = config.tursoToken();
    if (!url || !authToken) throw new Error('Turso is not configured');
    client = createClient({ url: url.replace(/^libsql:/, 'https:'), authToken });
  }
  return client;
}

/** Test hook. */
export function setDbForTests(c: unknown) { client = c as Client; schemaReady = null; }

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', result TEXT, requested_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs (status, id)`,
  `CREATE TABLE IF NOT EXISTS ticket_panels_sync (guild_id TEXT NOT NULL, panel_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (guild_id, panel_id))`,
  `CREATE TABLE IF NOT EXISTS bot_status (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS guild_settings_sync (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS guild_stats_sync (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS embed_drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (guild_id, name))`,
];

export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => { for (const sql of SCHEMA) await db().execute(sql); })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

export type JobStatus = 'pending' | 'running' | 'done' | 'failed';
export interface Job { id: number; guildId: string; type: string; status: JobStatus; result: Record<string, unknown> | null; requestedBy: string }

export async function createJob(guildId: string, type: string, payload: unknown, requestedBy: string): Promise<number> {
  await ensureSchema();
  const t = Date.now();
  const r = await db().execute({ sql: `INSERT INTO jobs (guild_id, type, payload, requested_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, args: [guildId, type, JSON.stringify(payload), requestedBy, t, t] });
  return Number(r.lastInsertRowid);
}

export async function countOpenJobs(guildId: string): Promise<number> {
  await ensureSchema();
  const r = await db().execute({ sql: `SELECT COUNT(*) AS n FROM jobs WHERE guild_id = ? AND status IN ('pending','running')`, args: [guildId] });
  return Number(r.rows[0]?.n ?? 0);
}

export async function getJob(id: number): Promise<Job | null> {
  await ensureSchema();
  const r = await db().execute({ sql: 'SELECT id, guild_id, type, status, result, requested_by FROM jobs WHERE id = ?', args: [id] });
  const row = r.rows[0];
  if (!row) return null;
  let result: Record<string, unknown> | null = null;
  try { result = row.result ? JSON.parse(String(row.result)) : null; } catch { /* ignore */ }
  return { id: Number(row.id), guildId: String(row.guild_id), type: String(row.type), status: String(row.status) as JobStatus, result, requestedBy: String(row.requested_by) };
}

export interface PanelMirror {
  id: number; channelId: string; messageId: string | null; title: string; description: string; style: 'dropdown' | 'buttons';
  roleIds: string[]; parentId: string | null; transcriptId: string | null; types: Array<{ emoji: string; name: string; description: string }>;
}

export async function getPanels(guildId: string): Promise<PanelMirror[]> {
  await ensureSchema();
  const r = await db().execute({ sql: 'SELECT data FROM ticket_panels_sync WHERE guild_id = ? ORDER BY panel_id', args: [guildId] });
  const out: PanelMirror[] = [];
  for (const row of r.rows) { try { out.push(JSON.parse(String(row.data))); } catch { /* skip corrupt row */ } }
  return out;
}

export async function botHeartbeat(): Promise<{ online: boolean; ageSeconds: number | null }> {
  await ensureSchema();
  const r = await db().execute(`SELECT updated_at FROM bot_status WHERE key = 'heartbeat'`);
  const at = r.rows[0] ? Number(r.rows[0].updated_at) : null;
  if (at === null) return { online: false, ageSeconds: null };
  const age = Math.round((Date.now() - at) / 1000);
  return { online: age < 180, ageSeconds: age };
}

// ---- embed drafts ("Save embed") ----
export async function listDrafts(guildId: string): Promise<Array<{ id: number; name: string; data: unknown }>> {
  await ensureSchema();
  const r = await db().execute({ sql: 'SELECT id, name, data FROM embed_drafts WHERE guild_id = ? ORDER BY updated_at DESC LIMIT 25', args: [guildId] });
  return r.rows.map((x) => { let data: unknown = null; try { data = JSON.parse(String(x.data)); } catch { /* ignore */ } return { id: Number(x.id), name: String(x.name), data }; });
}

export async function saveDraft(guildId: string, name: string, data: unknown): Promise<void> {
  await ensureSchema();
  const count = await db().execute({ sql: 'SELECT COUNT(*) AS n FROM embed_drafts WHERE guild_id = ?', args: [guildId] });
  const exists = await db().execute({ sql: 'SELECT 1 FROM embed_drafts WHERE guild_id = ? AND name = ?', args: [guildId, name] });
  if (!exists.rows.length && Number(count.rows[0]?.n ?? 0) >= 25) throw new Error('DRAFT_LIMIT');
  await db().execute({ sql: `INSERT INTO embed_drafts (guild_id, name, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (guild_id, name) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`, args: [guildId, name, JSON.stringify(data), Date.now()] });
}

export async function deleteDraft(guildId: string, id: number): Promise<void> {
  await ensureSchema();
  await db().execute({ sql: 'DELETE FROM embed_drafts WHERE guild_id = ? AND id = ?', args: [guildId, id] });
}

// ---- settings / analytics / command list mirrored by the bot ----
async function mirrorRow(table: 'guild_settings_sync' | 'guild_stats_sync', guildId: string): Promise<Record<string, any> | null> {
  await ensureSchema();
  const r = await db().execute({ sql: `SELECT data FROM ${table} WHERE guild_id = ?`, args: [guildId] });
  if (!r.rows[0]) return null;
  try { return JSON.parse(String(r.rows[0].data)); } catch { return null; }
}
export const getSettings = (guildId: string) => mirrorRow('guild_settings_sync', guildId);
export const getStats = (guildId: string) => mirrorRow('guild_stats_sync', guildId);

export async function getCommandList(): Promise<Array<{ name: string; description: string; category: string }>> {
  await ensureSchema();
  const r = await db().execute(`SELECT value FROM bot_status WHERE key = 'commands'`);
  if (!r.rows[0]) return [];
  try { return JSON.parse(String(r.rows[0].value)); } catch { return []; }
}
