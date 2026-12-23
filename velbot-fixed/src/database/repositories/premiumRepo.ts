import { getDb } from '../db.js';
import { PREMIUM_OWNER_ID } from '../../config/constants.js';

export function isPremiumAuthorized(userId: string, guildId?: string): boolean {
  if (userId === PREMIUM_OWNER_ID) return true;
  const db = getDb();
  const userRow = db.prepare('SELECT active FROM premium_access WHERE target_id = ? AND target_type = ? AND active = 1').get(userId, 'user');
  if (userRow) return true;
  if (guildId) {
    const guildRow = db.prepare('SELECT active FROM premium_access WHERE target_id = ? AND target_type = ? AND active = 1').get(guildId, 'guild');
    if (guildRow) return true;
  }
  return false;
}

export function grantPremium(targetId: string, targetType: 'user' | 'guild', grantedBy: string): void {
  if (grantedBy !== PREMIUM_OWNER_ID) {
    throw new Error('Unauthorized: Only the exclusive Veltrix Premium Authority can grant premium access.');
  }
  getDb().prepare(`
    INSERT INTO premium_access (target_id, target_type, granted_by, granted_at, active)
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT (target_id) DO UPDATE SET active = 1, granted_by = excluded.granted_by, granted_at = excluded.granted_at
  `).run(targetId, targetType, grantedBy, Date.now());
}

export function revokePremium(targetId: string, revokedBy: string): boolean {
  if (revokedBy !== PREMIUM_OWNER_ID) {
    throw new Error('Unauthorized: Only the exclusive Veltrix Premium Authority can revoke premium access.');
  }
  const res = getDb().prepare('UPDATE premium_access SET active = 0 WHERE target_id = ?').run(targetId);
  return Number(res.changes) > 0;
}

export function listPremiumAccess(): Array<{ targetId: string; targetType: string; grantedBy: string; grantedAt: number }> {
  const rows = getDb().prepare('SELECT target_id, target_type, granted_by, granted_at FROM premium_access WHERE active = 1 ORDER BY granted_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    targetId: String(r.target_id),
    targetType: String(r.target_type),
    grantedBy: String(r.granted_by),
    grantedAt: Number(r.granted_at),
  }));
}

export function logPremiumExecution(guildId: string, userId: string, rawCommand: string, parsedAction: string, status: string): void {
  getDb().prepare(`
    INSERT INTO premium_logs (guild_id, user_id, raw_command, parsed_action, status, executed_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(guildId, userId, rawCommand, parsedAction, status, Date.now());
}

export function getPremiumLogs(guildId: string, limit = 15): Array<{ userId: string; rawCommand: string; parsedAction: string; status: string; executedAt: number }> {
  const rows = getDb().prepare('SELECT * FROM premium_logs WHERE guild_id = ? ORDER BY executed_at DESC LIMIT ?').all(guildId, limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    userId: String(r.user_id),
    rawCommand: String(r.raw_command),
    parsedAction: String(r.parsed_action),
    status: String(r.status),
    executedAt: Number(r.executed_at),
  }));
}
