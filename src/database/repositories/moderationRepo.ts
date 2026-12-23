import { getDb } from '../db.js';
import { DEFAULT_WARNING_ESCALATION, type WarningEscalationRule } from '../../config/constants.js';

export interface WarningRecord {
  id: number;
  guildId: string;
  userId: string;
  moderatorId: string;
  reason: string;
  createdAt: number;
}

export interface ModlogRecord {
  id: number;
  guildId: string;
  action: string;
  targetId: string;
  moderatorId: string;
  reason: string;
  durationMs: number | null;
  metadata: Record<string, unknown>;
  createdAt: number;
}

export interface AutomodConfig {
  guildId: string;
  enabled: boolean;
  wordFilterEnabled: boolean;
  inviteFilterEnabled: boolean;
  punishment: 'delete' | 'warn' | 'timeout';
  useDefaultWords: boolean;
  customWords: string[];
  exemptChannels: string[];
  exemptRoles: string[];
  approvedInvites: string[];
  escalationRules: WarningEscalationRule[];
  fifthStageRemoval: 'none' | 'softban' | 'kick' | 'ban';
}

export function addWarning(guildId: string, userId: string, moderatorId: string, reason: string): WarningRecord {
  const db = getDb();
  const now = Date.now();
  const res = db.prepare('INSERT INTO warnings (guild_id, user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(guildId, userId, moderatorId, reason, now);
  return { id: Number(res.lastInsertRowid), guildId, userId, moderatorId, reason, createdAt: now };
}

export function getWarnings(guildId: string, userId: string): WarningRecord[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    guildId: String(r.guild_id),
    userId: String(r.user_id),
    moderatorId: String(r.moderator_id),
    reason: String(r.reason),
    createdAt: Number(r.created_at),
  }));
}

export function clearWarnings(guildId: string, userId: string): number {
  const db = getDb();
  const res = db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  return Number(res.changes);
}

export function addModlog(
  guildId: string,
  action: string,
  targetId: string,
  moderatorId: string,
  reason: string,
  durationMs: number | null = null,
  metadata: Record<string, unknown> = {},
): ModlogRecord {
  const db = getDb();
  const now = Date.now();
  const res = db.prepare(`
    INSERT INTO modlogs (guild_id, action, target_id, moderator_id, reason, duration_ms, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, action, targetId, moderatorId, reason, durationMs, JSON.stringify(metadata), now);
  return { id: Number(res.lastInsertRowid), guildId, action, targetId, moderatorId, reason, durationMs, metadata, createdAt: now };
}

export function getModlogs(guildId: string, targetId?: string, limit = 15): ModlogRecord[] {
  const db = getDb();
  const rows = targetId
    ? db.prepare('SELECT * FROM modlogs WHERE guild_id = ? AND target_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, targetId, limit)
    : db.prepare('SELECT * FROM modlogs WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, limit);
  return (rows as Array<Record<string, unknown>>).map((r) => ({
    id: Number(r.id),
    guildId: String(r.guild_id),
    action: String(r.action),
    targetId: String(r.target_id),
    moderatorId: String(r.moderator_id),
    reason: String(r.reason),
    durationMs: r.duration_ms !== null ? Number(r.duration_ms) : null,
    metadata: JSON.parse(String(r.metadata || '{}')),
    createdAt: Number(r.created_at),
  }));
}

export function getModlogStats(guildId: string): { total: number; byAction: Record<string, number> } {
  const db = getDb();
  const rows = db.prepare('SELECT action, COUNT(*) as cnt FROM modlogs WHERE guild_id = ? GROUP BY action').all(guildId) as Array<{ action: string; cnt: number }>;
  const byAction: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    byAction[r.action] = Number(r.cnt);
    total += Number(r.cnt);
  }
  return { total, byAction };
}

const automodCache = new Map<string, AutomodConfig>();

export function getAutomodConfig(guildId: string): AutomodConfig {
  let cached = automodCache.get(guildId);
  if (!cached) {
    cached = readAutomodConfig(guildId);
    automodCache.set(guildId, cached);
  }
  return structuredClone(cached);
}

function readAutomodConfig(guildId: string): AutomodConfig {
  const db = getDb();
  let row = db.prepare('SELECT * FROM automod_configs WHERE guild_id = ?').get(guildId) as Record<string, unknown> | undefined;
  if (!row) {
    db.prepare('INSERT INTO automod_configs (guild_id, escalation_rules) VALUES (?, ?)').run(guildId, JSON.stringify(DEFAULT_WARNING_ESCALATION));
    row = db.prepare('SELECT * FROM automod_configs WHERE guild_id = ?').get(guildId) as Record<string, unknown>;
  }
  const rules = JSON.parse(String(row.escalation_rules || '[]')) as WarningEscalationRule[];
  return {
    guildId: String(row.guild_id),
    enabled: Boolean(row.enabled),
    wordFilterEnabled: Boolean(row.word_filter_enabled),
    inviteFilterEnabled: Boolean(row.invite_filter_enabled),
    punishment: (row.punishment as AutomodConfig['punishment']) || 'warn',
    useDefaultWords: Boolean(row.use_default_words),
    customWords: JSON.parse(String(row.custom_words || '[]')),
    exemptChannels: JSON.parse(String(row.exempt_channels || '[]')),
    exemptRoles: JSON.parse(String(row.exempt_roles || '[]')),
    approvedInvites: JSON.parse(String(row.approved_invites || '[]')),
    escalationRules: rules.length > 0 ? rules : DEFAULT_WARNING_ESCALATION,
    fifthStageRemoval: (row.fifth_stage_removal as AutomodConfig['fifthStageRemoval']) || 'none',
  };
}

export function updateAutomodConfig(guildId: string, patch: Partial<AutomodConfig>): AutomodConfig {
  const current = getAutomodConfig(guildId);
  const merged = { ...current, ...patch };
  automodCache.delete(guildId);
  const db = getDb();
  db.prepare(`
    UPDATE automod_configs SET
      enabled = ?,
      word_filter_enabled = ?,
      invite_filter_enabled = ?,
      punishment = ?,
      use_default_words = ?,
      custom_words = ?,
      exempt_channels = ?,
      exempt_roles = ?,
      approved_invites = ?,
      escalation_rules = ?,
      fifth_stage_removal = ?
    WHERE guild_id = ?
  `).run(
    merged.enabled ? 1 : 0,
    merged.wordFilterEnabled ? 1 : 0,
    merged.inviteFilterEnabled ? 1 : 0,
    merged.punishment,
    merged.useDefaultWords ? 1 : 0,
    JSON.stringify(merged.customWords),
    JSON.stringify(merged.exemptChannels),
    JSON.stringify(merged.exemptRoles),
    JSON.stringify(merged.approvedInvites),
    JSON.stringify(merged.escalationRules),
    merged.fifthStageRemoval,
    guildId,
  );
  return merged;
}
