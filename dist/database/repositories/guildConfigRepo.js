import { getDb } from '../db.js';
import { DEFAULT_PREFIX } from '../../config/constants.js';
function safeJson(raw, fallback) {
    if (typeof raw !== 'string' || !raw)
        return fallback;
    try {
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
const guildConfigCache = new Map();
const logChannelCache = new Map();
/** Cached read (config is read on almost every message/interaction). Callers get a private copy. */
export function getGuildConfig(guildId) {
    let cached = guildConfigCache.get(guildId);
    if (!cached) {
        cached = readGuildConfig(guildId);
        guildConfigCache.set(guildId, cached);
    }
    return structuredClone(cached);
}
function readGuildConfig(guildId) {
    const db = getDb();
    let row = db.prepare('SELECT * FROM guild_configs WHERE guild_id = ?').get(guildId);
    if (!row) {
        db.prepare('INSERT INTO guild_configs (guild_id, prefix) VALUES (?, ?)').run(guildId, DEFAULT_PREFIX);
        row = db.prepare('SELECT * FROM guild_configs WHERE guild_id = ?').get(guildId);
    }
    return {
        guildId: String(row.guild_id),
        moderationActivated: Boolean(row.moderation_activated),
        activatedBy: row.activated_by ? String(row.activated_by) : null,
        activatedAt: row.activated_at ? Number(row.activated_at) : null,
        prefix: String(row.prefix || DEFAULT_PREFIX),
        responseMode: row.response_mode === 'text' ? 'text' : 'embed',
        muteRoleId: row.mute_role_id ? String(row.mute_role_id) : null,
        autoroleEnabled: Boolean(row.autorole_enabled),
        autoroleIds: safeJson(row.autorole_ids, []),
        welcomeConfig: safeJson(row.welcome_config, { enabled: false }),
        goodbyeConfig: safeJson(row.goodbye_config, { enabled: false }),
        aiConfig: safeJson(row.ai_config, { enabled: false, cooldownSeconds: 5, maxTokens: 500 }),
        lockdownActive: Boolean(row.lockdown_active),
        lockdownSnapshot: safeJson(row.lockdown_snapshot, {}),
        starboardConfig: safeJson(row.starboard_config, { enabled: false, threshold: 3, emoji: '⭐' }),
        tempvoiceConfig: safeJson(row.tempvoice_config, { enabled: false, nameTemplate: "{user}'s VC" }),
        suggestChannelId: row.suggest_channel_id ? String(row.suggest_channel_id) : null,
    };
}
export function updateGuildConfig(guildId, patch) {
    const current = getGuildConfig(guildId);
    const merged = { ...current, ...patch };
    guildConfigCache.delete(guildId);
    const db = getDb();
    db.prepare(`
    UPDATE guild_configs SET
      moderation_activated = ?,
      activated_by = ?,
      activated_at = ?,
      prefix = ?,
      response_mode = ?,
      mute_role_id = ?,
      autorole_enabled = ?,
      autorole_ids = ?,
      welcome_config = ?,
      goodbye_config = ?,
      ai_config = ?,
      lockdown_active = ?,
      lockdown_snapshot = ?,
      starboard_config = ?,
      tempvoice_config = ?,
      suggest_channel_id = ?
    WHERE guild_id = ?
  `).run(merged.moderationActivated ? 1 : 0, merged.activatedBy, merged.activatedAt, merged.prefix, merged.responseMode, merged.muteRoleId, merged.autoroleEnabled ? 1 : 0, JSON.stringify(merged.autoroleIds), JSON.stringify(merged.welcomeConfig), JSON.stringify(merged.goodbyeConfig), JSON.stringify(merged.aiConfig), merged.lockdownActive ? 1 : 0, JSON.stringify(merged.lockdownSnapshot), JSON.stringify(merged.starboardConfig), JSON.stringify(merged.tempvoiceConfig), merged.suggestChannelId, guildId);
    return merged;
}
export function setLogChannel(guildId, category, channelId) {
    const db = getDb();
    logChannelCache.delete(guildId);
    if (!channelId) {
        db.prepare('DELETE FROM log_channels WHERE guild_id = ? AND category = ?').run(guildId, category);
        return;
    }
    db.prepare(`
    INSERT INTO log_channels (guild_id, category, channel_id)
    VALUES (?, ?, ?)
    ON CONFLICT (guild_id, category) DO UPDATE SET channel_id = excluded.channel_id
  `).run(guildId, category, channelId);
}
export function getLogChannel(guildId, category) {
    return getAllLogChannels(guildId)[category] ?? null;
}
export function getAllLogChannels(guildId) {
    const cached = logChannelCache.get(guildId);
    if (cached)
        return { ...cached };
    const db = getDb();
    const rows = db.prepare('SELECT category, channel_id FROM log_channels WHERE guild_id = ?').all(guildId);
    const result = {};
    for (const row of rows)
        result[row.category] = row.channel_id;
    logChannelCache.set(guildId, result);
    return { ...result };
}
