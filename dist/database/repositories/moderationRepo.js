import { getDb } from '../db.js';
import { DEFAULT_WARNING_ESCALATION } from '../../config/constants.js';
export function addWarning(guildId, userId, moderatorId, reason) {
    const db = getDb();
    const now = Date.now();
    const res = db.prepare('INSERT INTO warnings (guild_id, user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(guildId, userId, moderatorId, reason, now);
    return { id: Number(res.lastInsertRowid), guildId, userId, moderatorId, reason, createdAt: now };
}
export function getWarnings(guildId, userId) {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId);
    return rows.map((r) => ({
        id: Number(r.id),
        guildId: String(r.guild_id),
        userId: String(r.user_id),
        moderatorId: String(r.moderator_id),
        reason: String(r.reason),
        createdAt: Number(r.created_at),
    }));
}
export function clearWarnings(guildId, userId) {
    const db = getDb();
    const res = db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
    return Number(res.changes);
}
export function addModlog(guildId, action, targetId, moderatorId, reason, durationMs = null, metadata = {}) {
    const db = getDb();
    const now = Date.now();
    const res = db.prepare(`
    INSERT INTO modlogs (guild_id, action, target_id, moderator_id, reason, duration_ms, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, action, targetId, moderatorId, reason, durationMs, JSON.stringify(metadata), now);
    return { id: Number(res.lastInsertRowid), guildId, action, targetId, moderatorId, reason, durationMs, metadata, createdAt: now };
}
export function getModlogs(guildId, targetId, limit = 15) {
    const db = getDb();
    const rows = targetId
        ? db.prepare('SELECT * FROM modlogs WHERE guild_id = ? AND target_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, targetId, limit)
        : db.prepare('SELECT * FROM modlogs WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, limit);
    return rows.map((r) => ({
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
export function getModlogStats(guildId) {
    const db = getDb();
    const rows = db.prepare('SELECT action, COUNT(*) as cnt FROM modlogs WHERE guild_id = ? GROUP BY action').all(guildId);
    const byAction = {};
    let total = 0;
    for (const r of rows) {
        byAction[r.action] = Number(r.cnt);
        total += Number(r.cnt);
    }
    return { total, byAction };
}
const automodCache = new Map();
export function getAutomodConfig(guildId) {
    let cached = automodCache.get(guildId);
    if (!cached) {
        cached = readAutomodConfig(guildId);
        automodCache.set(guildId, cached);
    }
    return structuredClone(cached);
}
function readAutomodConfig(guildId) {
    const db = getDb();
    let row = db.prepare('SELECT * FROM automod_configs WHERE guild_id = ?').get(guildId);
    if (!row) {
        db.prepare('INSERT INTO automod_configs (guild_id, escalation_rules) VALUES (?, ?)').run(guildId, JSON.stringify(DEFAULT_WARNING_ESCALATION));
        row = db.prepare('SELECT * FROM automod_configs WHERE guild_id = ?').get(guildId);
    }
    const rules = JSON.parse(String(row.escalation_rules || '[]'));
    return {
        guildId: String(row.guild_id),
        enabled: Boolean(row.enabled),
        wordFilterEnabled: Boolean(row.word_filter_enabled),
        inviteFilterEnabled: Boolean(row.invite_filter_enabled),
        punishment: row.punishment || 'warn',
        useDefaultWords: Boolean(row.use_default_words),
        customWords: JSON.parse(String(row.custom_words || '[]')),
        exemptChannels: JSON.parse(String(row.exempt_channels || '[]')),
        exemptRoles: JSON.parse(String(row.exempt_roles || '[]')),
        approvedInvites: JSON.parse(String(row.approved_invites || '[]')),
        escalationRules: rules.length > 0 ? rules : DEFAULT_WARNING_ESCALATION,
        fifthStageRemoval: row.fifth_stage_removal || 'none',
    };
}
export function updateAutomodConfig(guildId, patch) {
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
  `).run(merged.enabled ? 1 : 0, merged.wordFilterEnabled ? 1 : 0, merged.inviteFilterEnabled ? 1 : 0, merged.punishment, merged.useDefaultWords ? 1 : 0, JSON.stringify(merged.customWords), JSON.stringify(merged.exemptChannels), JSON.stringify(merged.exemptRoles), JSON.stringify(merged.approvedInvites), JSON.stringify(merged.escalationRules), merged.fifthStageRemoval, guildId);
    return merged;
}
