import { getDb } from '../db.js';
// Message counters are batched in memory and written every 20s: counting every message with an
// immediate SQL write is the single most frequent database operation in the bot.
const pendingCounts = new Map();
let countFlushTimer = null;
export function incrementMessageCount(guildId, userId) {
    const key = `${guildId}:${userId}`;
    pendingCounts.set(key, (pendingCounts.get(key) ?? 0) + 1);
    if (!countFlushTimer) {
        countFlushTimer = setInterval(flushMessageCounts, 20_000);
        countFlushTimer.unref();
    }
}
export function flushMessageCounts() {
    if (pendingCounts.size === 0)
        return;
    const batch = [...pendingCounts.entries()];
    pendingCounts.clear();
    try {
        const stmt = getDb().prepare(`
      INSERT INTO member_message_counts (guild_id, user_id, count) VALUES (?, ?, ?)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET count = count + excluded.count
    `);
        for (const [key, n] of batch) {
            const [guildId, userId] = key.split(':');
            stmt.run(guildId, userId, n);
        }
    }
    catch (err) {
        // Put the counts back so nothing is lost if the database was briefly unavailable.
        for (const [key, n] of batch)
            pendingCounts.set(key, (pendingCounts.get(key) ?? 0) + n);
        throw err;
    }
}
export function getMessageCount(guildId, userId) {
    const row = getDb().prepare('SELECT count FROM member_message_counts WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    return (row ? Number(row.count) : 0) + (pendingCounts.get(`${guildId}:${userId}`) ?? 0);
}
export function createRoleMenu(data) {
    const res = getDb().prepare(`
    INSERT INTO role_menus (guild_id, channel_id, message_id, type, title, description, items_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.guildId, data.channelId, data.messageId, data.type, data.title, data.description, JSON.stringify(data.items), Date.now());
    return { ...data, id: Number(res.lastInsertRowid) };
}
export function setRoleMenuMessageId(id, messageId) {
    getDb().prepare('UPDATE role_menus SET message_id = ? WHERE id = ?').run(messageId, id);
}
export function getRoleMenuByMessage(messageId) {
    const row = getDb().prepare('SELECT * FROM role_menus WHERE message_id = ?').get(messageId);
    if (!row)
        return null;
    return {
        id: Number(row.id),
        guildId: String(row.guild_id),
        channelId: String(row.channel_id),
        messageId: row.message_id ? String(row.message_id) : null,
        type: row.type,
        title: String(row.title),
        description: String(row.description),
        items: JSON.parse(String(row.items_json || '[]')),
    };
}
export function setStickyMessage(channelId, guildId, content, lastMessageId = null) {
    getDb().prepare(`
    INSERT INTO sticky_messages (channel_id, guild_id, content, last_message_id, enabled)
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT (channel_id) DO UPDATE SET content = excluded.content, last_message_id = excluded.last_message_id, enabled = 1
  `).run(channelId, guildId, content, lastMessageId);
}
export function getStickyMessage(channelId) {
    const row = getDb().prepare('SELECT * FROM sticky_messages WHERE channel_id = ? AND enabled = 1').get(channelId);
    if (!row)
        return null;
    return {
        channelId: String(row.channel_id),
        guildId: String(row.guild_id),
        content: String(row.content),
        lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
        enabled: Boolean(row.enabled),
    };
}
export function updateStickyLastId(channelId, lastMessageId) {
    getDb().prepare('UPDATE sticky_messages SET last_message_id = ? WHERE channel_id = ?').run(lastMessageId, channelId);
}
export function removeStickyMessage(channelId) {
    const res = getDb().prepare('DELETE FROM sticky_messages WHERE channel_id = ?').run(channelId);
    return Number(res.changes) > 0;
}
export function setAfk(guildId, userId, reason) {
    getDb().prepare(`
    INSERT INTO afk_users (guild_id, user_id, reason, since) VALUES (?, ?, ?, ?)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET reason = excluded.reason, since = excluded.since
  `).run(guildId, userId, reason, Date.now());
}
export function getAfk(guildId, userId) {
    const row = getDb().prepare('SELECT reason, since FROM afk_users WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    if (!row)
        return null;
    return { reason: String(row.reason), since: Number(row.since) };
}
export function clearAfk(guildId, userId) {
    getDb().prepare('DELETE FROM afk_users WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}
export function setBirthday(guildId, userId, month, day) {
    getDb().prepare(`
    INSERT INTO birthdays (guild_id, user_id, month, day, last_announced_year) VALUES (?, ?, ?, ?, 0)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET month = excluded.month, day = excluded.day
  `).run(guildId, userId, month, day);
}
export function getBirthdaysForDate(month, day, year) {
    const rows = getDb().prepare('SELECT guild_id, user_id FROM birthdays WHERE month = ? AND day = ? AND last_announced_year < ?').all(month, day, year);
    return rows.map((r) => ({ guildId: String(r.guild_id), userId: String(r.user_id) }));
}
export function markBirthdayAnnounced(guildId, userId, year) {
    getDb().prepare('UPDATE birthdays SET last_announced_year = ? WHERE guild_id = ? AND user_id = ?').run(year, guildId, userId);
}
export function registerTempVoice(channelId, guildId, ownerId) {
    getDb().prepare('INSERT INTO temp_voice_channels (channel_id, guild_id, owner_id, created_at) VALUES (?, ?, ?, ?)').run(channelId, guildId, ownerId, Date.now());
}
export function isTempVoice(channelId) {
    const row = getDb().prepare('SELECT 1 FROM temp_voice_channels WHERE channel_id = ?').get(channelId);
    return Boolean(row);
}
export function unregisterTempVoice(channelId) {
    getDb().prepare('DELETE FROM temp_voice_channels WHERE channel_id = ?').run(channelId);
}
export function createReminder(userId, guildId, channelId, message, remindAt) {
    const res = getDb().prepare('INSERT INTO reminders (user_id, guild_id, channel_id, message, remind_at, completed) VALUES (?, ?, ?, ?, ?, 0)')
        .run(userId, guildId, channelId, message, remindAt);
    return Number(res.lastInsertRowid);
}
export function getPendingReminders() {
    const rows = getDb().prepare('SELECT * FROM reminders WHERE completed = 0').all();
    return rows.map((r) => ({
        id: Number(r.id),
        userId: String(r.user_id),
        guildId: r.guild_id ? String(r.guild_id) : null,
        channelId: String(r.channel_id),
        message: String(r.message),
        remindAt: Number(r.remind_at),
    }));
}
export function completeReminder(id) {
    getDb().prepare('UPDATE reminders SET completed = 1 WHERE id = ?').run(id);
}
