import { getDb } from '../db.js';
import { DEFAULT_SECURITY_CONFIG } from '../../config/constants.js';

export type SecurityConfig = typeof DEFAULT_SECURITY_CONFIG;

const securityCache = new Map<string, SecurityConfig>();
const whitelistCache = new Map<string, Set<string>>();

export function getSecurityConfig(guildId: string): SecurityConfig {
  const cached = securityCache.get(guildId);
  if (cached) return { ...cached };
  const fresh = readSecurityConfig(guildId);
  securityCache.set(guildId, fresh);
  return { ...fresh };
}

function readSecurityConfig(guildId: string): SecurityConfig {
  const db = getDb();
  const row = db.prepare('SELECT config_json FROM security_configs WHERE guild_id = ?').get(guildId) as { config_json: string } | undefined;
  if (!row) {
    db.prepare('INSERT INTO security_configs (guild_id, config_json) VALUES (?, ?)').run(guildId, JSON.stringify(DEFAULT_SECURITY_CONFIG));
    return { ...DEFAULT_SECURITY_CONFIG };
  }
  try {
    return { ...DEFAULT_SECURITY_CONFIG, ...JSON.parse(row.config_json) };
  } catch {
    return { ...DEFAULT_SECURITY_CONFIG };
  }
}

export function updateSecurityConfig(guildId: string, patch: Partial<SecurityConfig>): SecurityConfig {
  const current = getSecurityConfig(guildId);
  const merged = { ...current, ...patch };
  securityCache.delete(guildId);
  const db = getDb();
  db.prepare(`
    INSERT INTO security_configs (guild_id, config_json) VALUES (?, ?)
    ON CONFLICT (guild_id) DO UPDATE SET config_json = excluded.config_json
  `).run(guildId, JSON.stringify(merged));
  return merged;
}

export function isWhitelisted(guildId: string, userId: string): boolean {
  let set = whitelistCache.get(guildId);
  if (!set) {
    const rows = getDb().prepare('SELECT user_id FROM antinuke_whitelist WHERE guild_id = ?').all(guildId);
    set = new Set(rows.map((r) => String(r.user_id)));
    whitelistCache.set(guildId, set);
  }
  return set.has(userId);
}

export function addWhitelist(guildId: string, userId: string, actorId: string): boolean {
  const db = getDb();
  const now = Date.now();
  const exists = isWhitelisted(guildId, userId);
  if (exists) return false;
  whitelistCache.delete(guildId);
  db.prepare('INSERT INTO antinuke_whitelist (guild_id, user_id, added_by, added_at) VALUES (?, ?, ?, ?)').run(guildId, userId, actorId, now);
  db.prepare('INSERT INTO antinuke_whitelist_audit (guild_id, action, target_id, actor_id, created_at) VALUES (?, ?, ?, ?, ?)').run(guildId, 'ADD', userId, actorId, now);
  return true;
}

export function removeWhitelist(guildId: string, userId: string, actorId: string): boolean {
  const db = getDb();
  whitelistCache.delete(guildId);
  const res = db.prepare('DELETE FROM antinuke_whitelist WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  if (Number(res.changes) > 0) {
    db.prepare('INSERT INTO antinuke_whitelist_audit (guild_id, action, target_id, actor_id, created_at) VALUES (?, ?, ?, ?, ?)').run(guildId, 'REMOVE', userId, actorId, Date.now());
    return true;
  }
  return false;
}

export function getWhitelist(guildId: string): Array<{ userId: string; addedBy: string; addedAt: number }> {
  const db = getDb();
  const rows = db.prepare('SELECT user_id, added_by, added_at FROM antinuke_whitelist WHERE guild_id = ? ORDER BY added_at DESC').all(guildId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    userId: String(r.user_id),
    addedBy: String(r.added_by),
    addedAt: Number(r.added_at),
  }));
}

export function approveBot(guildId: string, botId: string, approvedBy: string): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO approved_bots (guild_id, bot_id, approved_by, approved_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (guild_id, bot_id) DO UPDATE SET approved_by = excluded.approved_by, approved_at = excluded.approved_at
  `).run(guildId, botId, approvedBy, Date.now());
}

export function isBotApproved(guildId: string, botId: string): boolean {
  const db = getDb();
  const row = db.prepare('SELECT 1 FROM approved_bots WHERE guild_id = ? AND bot_id = ?').get(guildId, botId);
  return Boolean(row);
}

export function recordSecurityIncident(
  guildId: string,
  type: string,
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  actionTaken: string,
  actorId: string | null = null,
  targetId: string | null = null,
  details: Record<string, unknown> = {},
): number {
  const db = getDb();
  const res = db.prepare(`
    INSERT INTO security_incidents (guild_id, type, actor_id, target_id, severity, details, action_taken, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, type, actorId, targetId, severity, JSON.stringify(details), actionTaken, Date.now());
  return Number(res.lastInsertRowid);
}

export function getSecurityIncidentStats(guildId: string): { total: number; byType: Record<string, number> } {
  const db = getDb();
  const rows = db.prepare('SELECT type, COUNT(*) as cnt FROM security_incidents WHERE guild_id = ? GROUP BY type').all(guildId) as Array<{ type: string; cnt: number }>;
  const byType: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    byType[r.type] = Number(r.cnt);
    total += Number(r.cnt);
  }
  return { total, byType };
}
