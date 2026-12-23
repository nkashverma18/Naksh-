import { getDb } from '../db.js';
export function createGiveaway(data) {
    const db = getDb();
    const now = Date.now();
    const res = db.prepare(`
    INSERT INTO giveaways (
      guild_id, channel_id, message_id, host_id, prize, description, end_message, image_url,
      winners_count, required_role_id, required_messages, required_server_id, extra_entry_roles,
      ends_at, ended, winners, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '[]', ?)
  `).run(data.guildId, data.channelId, data.messageId, data.hostId, data.prize, data.description, data.endMessage, data.imageUrl, data.winnersCount, data.requiredRoleId, data.requiredMessages, data.requiredServerId, JSON.stringify(data.extraEntryRoles), data.endsAt, now);
    return { ...data, id: Number(res.lastInsertRowid), ended: false, winners: [], createdAt: now };
}
export function setGiveawayMessageId(id, messageId) {
    getDb().prepare('UPDATE giveaways SET message_id = ? WHERE id = ?').run(messageId, id);
}
export function getGiveaway(id) {
    const row = getDb().prepare('SELECT * FROM giveaways WHERE id = ?').get(id);
    return row ? mapGiveaway(row) : null;
}
export function getGiveawayByMessageId(messageId) {
    const row = getDb().prepare('SELECT * FROM giveaways WHERE message_id = ?').get(messageId);
    return row ? mapGiveaway(row) : null;
}
export function getActiveGiveaways() {
    const rows = getDb().prepare('SELECT * FROM giveaways WHERE ended = 0').all();
    return rows.map(mapGiveaway);
}
export function getGuildGiveaways(guildId, onlyActive = false) {
    const rows = onlyActive
        ? getDb().prepare('SELECT * FROM giveaways WHERE guild_id = ? AND ended = 0 ORDER BY ends_at ASC').all(guildId)
        : getDb().prepare('SELECT * FROM giveaways WHERE guild_id = ? ORDER BY created_at DESC LIMIT 25').all(guildId);
    return rows.map(mapGiveaway);
}
export function markGiveawayEnded(id, winners) {
    getDb().prepare('UPDATE giveaways SET ended = 1, winners = ? WHERE id = ?').run(JSON.stringify(winners), id);
}
export function deleteGiveaway(id) {
    const db = getDb();
    db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ?').run(id);
    const res = db.prepare('DELETE FROM giveaways WHERE id = ?').run(id);
    return Number(res.changes) > 0;
}
export function addGiveawayEntry(giveawayId, userId, entriesCount) {
    const db = getDb();
    const exists = db.prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').get(giveawayId, userId);
    if (exists)
        return false;
    db.prepare('INSERT INTO giveaway_entries (giveaway_id, user_id, entries_count) VALUES (?, ?, ?)').run(giveawayId, userId, entriesCount);
    return true;
}
export function removeGiveawayEntry(giveawayId, userId) {
    const res = getDb().prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').run(giveawayId, userId);
    return Number(res.changes) > 0;
}
export function getGiveawayEntries(giveawayId) {
    const rows = getDb().prepare('SELECT user_id, entries_count FROM giveaway_entries WHERE giveaway_id = ?').all(giveawayId);
    return rows.map((r) => ({ userId: String(r.user_id), entriesCount: Number(r.entries_count) }));
}
function mapGiveaway(row) {
    return {
        id: Number(row.id),
        guildId: String(row.guild_id),
        channelId: String(row.channel_id),
        messageId: row.message_id ? String(row.message_id) : null,
        hostId: String(row.host_id),
        prize: String(row.prize),
        description: String(row.description || ''),
        endMessage: String(row.end_message || ''),
        imageUrl: row.image_url ? String(row.image_url) : null,
        winnersCount: Number(row.winners_count),
        requiredRoleId: row.required_role_id ? String(row.required_role_id) : null,
        requiredMessages: Number(row.required_messages || 0),
        requiredServerId: row.required_server_id ? String(row.required_server_id) : null,
        extraEntryRoles: JSON.parse(String(row.extra_entry_roles || '{}')),
        endsAt: Number(row.ends_at),
        ended: Boolean(row.ended),
        winners: JSON.parse(String(row.winners || '[]')),
        createdAt: Number(row.created_at),
    };
}
//# sourceMappingURL=giveawayRepo.js.map