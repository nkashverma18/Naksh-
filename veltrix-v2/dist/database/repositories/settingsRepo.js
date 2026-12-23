import { getDb } from '../db.js';
const guildKvCache = new Map();
function loadGuild(guildId) {
    let m = guildKvCache.get(guildId);
    if (!m) {
        m = new Map();
        const rows = getDb().prepare('SELECT key, value FROM guild_kv WHERE guild_id = ?').all(guildId);
        for (const r of rows)
            m.set(String(r.key), String(r.value));
        guildKvCache.set(guildId, m);
    }
    return m;
}
/** Small per-server key/value store for feature switches that do not deserve their own column. */
export function getGuildSetting(guildId, key) {
    return loadGuild(guildId).get(key) ?? null;
}
export function setGuildSetting(guildId, key, value) {
    const m = loadGuild(guildId);
    if (value === null) {
        getDb().prepare('DELETE FROM guild_kv WHERE guild_id = ? AND key = ?').run(guildId, key);
        m.delete(key);
        return;
    }
    getDb().prepare(`
    INSERT INTO guild_kv (guild_id, key, value) VALUES (?, ?, ?)
    ON CONFLICT (guild_id, key) DO UPDATE SET value = excluded.value
  `).run(guildId, key, value);
    m.set(key, value);
}
export function isNoPrefixEnabled(guildId) {
    return getGuildSetting(guildId, 'noprefix') === '1';
}
// ---- global bot settings (presence etc.) ----
export function getBotSetting(key) {
    const row = getDb().prepare('SELECT value FROM bot_settings WHERE key = ?').get(key);
    return row ? row.value : null;
}
export function setBotSetting(key, value) {
    if (value === null) {
        getDb().prepare('DELETE FROM bot_settings WHERE key = ?').run(key);
        return;
    }
    getDb().prepare(`
    INSERT INTO bot_settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}
