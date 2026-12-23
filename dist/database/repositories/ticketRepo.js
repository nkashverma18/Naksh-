import { getDb } from '../db.js';
export const DEFAULT_TICKET_CATEGORIES = [
    { id: 'general_support', name: 'General Support', description: 'Questions and general help', emoji: '🎫', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 2, requireClaim: false, transcriptsEnabled: true },
    { id: 'help', name: 'Help', description: 'Need assistance from staff', emoji: '🛠️', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 2, requireClaim: false, transcriptsEnabled: true },
    { id: 'staff_app', name: 'Staff Application', description: 'Apply to join our moderation team', emoji: '📋', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 1, requireClaim: true, transcriptsEnabled: true },
    { id: 'claim_perks', name: 'Claim Perks', description: 'Claim booster or event rewards', emoji: '🎁', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 1, requireClaim: false, transcriptsEnabled: true },
    { id: 'report_user', name: 'Report User', description: 'Report rule violations privately', emoji: '🚨', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 2, requireClaim: true, transcriptsEnabled: true },
    { id: 'partnership', name: 'Partnership', description: 'Server partnership inquiries', emoji: '🤝', staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: 1, requireClaim: false, transcriptsEnabled: true },
];
export function createTicketPanel(guildId, channelId, title, description, style, categories = DEFAULT_TICKET_CATEGORIES) {
    const db = getDb();
    const now = Date.now();
    const res = db.prepare(`
    INSERT INTO ticket_panels (guild_id, channel_id, title, description, style, categories_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, channelId, title, description, style, JSON.stringify(categories), now);
    return {
        id: Number(res.lastInsertRowid),
        guildId,
        channelId,
        messageId: null,
        title,
        description,
        style,
        categories,
        createdAt: now,
    };
}
export function setTicketPanelMessageId(panelId, messageId) {
    getDb().prepare('UPDATE ticket_panels SET message_id = ? WHERE id = ?').run(messageId, panelId);
}
export function getTicketPanel(panelId) {
    const row = getDb().prepare('SELECT * FROM ticket_panels WHERE id = ?').get(panelId);
    if (!row)
        return null;
    return mapPanel(row);
}
export function getGuildTicketPanels(guildId) {
    const rows = getDb().prepare('SELECT * FROM ticket_panels WHERE guild_id = ? ORDER BY id DESC').all(guildId);
    return rows.map(mapPanel);
}
export function updateTicketPanel(panelId, patch) {
    const p = getTicketPanel(panelId);
    if (!p)
        return;
    getDb().prepare('UPDATE ticket_panels SET channel_id = ?, title = ?, description = ?, style = ?, categories_json = ? WHERE id = ?').run(patch.channelId ?? p.channelId, patch.title ?? p.title, patch.description ?? p.description, patch.style ?? p.style, JSON.stringify(patch.categories ?? p.categories), panelId);
}
export function deleteTicketPanel(panelId) {
    getDb().prepare('DELETE FROM ticket_panels WHERE id = ?').run(panelId);
}
export function updateTicketPanelCategories(panelId, categories) {
    getDb().prepare('UPDATE ticket_panels SET categories_json = ? WHERE id = ?').run(JSON.stringify(categories), panelId);
}
function mapPanel(row) {
    return {
        id: Number(row.id),
        guildId: String(row.guild_id),
        channelId: String(row.channel_id),
        messageId: row.message_id ? String(row.message_id) : null,
        title: String(row.title),
        description: String(row.description),
        style: row.style === 'buttons' ? 'buttons' : 'dropdown',
        categories: JSON.parse(String(row.categories_json || '[]')),
        createdAt: Number(row.created_at),
    };
}
export function nextTicketNumber(guildId) {
    const db = getDb();
    db.prepare(`
    INSERT INTO ticket_counters (guild_id, count) VALUES (?, 1)
    ON CONFLICT (guild_id) DO UPDATE SET count = count + 1
  `).run(guildId);
    const row = db.prepare('SELECT count FROM ticket_counters WHERE guild_id = ?').get(guildId);
    return Number(row.count);
}
export function createTicket(data) {
    const db = getDb();
    const now = Date.now();
    const res = db.prepare(`
    INSERT INTO tickets (guild_id, channel_id, panel_id, category_id, owner_id, custom_name, status, claimed_by, transcript_channel_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.guildId, data.channelId, data.panelId, data.categoryId, data.ownerId, data.customName, data.status, data.claimedBy, data.transcriptChannelId, now);
    return { ...data, id: Number(res.lastInsertRowid), createdAt: now, closedAt: null, closedBy: null };
}
export function getTicketByChannel(channelId) {
    const row = getDb().prepare('SELECT * FROM tickets WHERE channel_id = ?').get(channelId);
    if (!row)
        return null;
    return mapTicket(row);
}
export function getOpenUserTickets(guildId, ownerId, categoryId) {
    const db = getDb();
    const rows = categoryId
        ? db.prepare("SELECT * FROM tickets WHERE guild_id = ? AND owner_id = ? AND category_id = ? AND status = 'open'").all(guildId, ownerId, categoryId)
        : db.prepare("SELECT * FROM tickets WHERE guild_id = ? AND owner_id = ? AND status = 'open'").all(guildId, ownerId);
    return rows.map(mapTicket);
}
export function updateTicket(channelId, patch) {
    const current = getTicketByChannel(channelId);
    if (!current)
        return;
    const merged = { ...current, ...patch };
    getDb().prepare(`
    UPDATE tickets SET custom_name = ?, status = ?, claimed_by = ?, closed_at = ?, closed_by = ?
    WHERE channel_id = ?
  `).run(merged.customName, merged.status, merged.claimedBy, merged.closedAt, merged.closedBy, channelId);
}
export function getTicketStats(guildId) {
    const db = getDb();
    const total = db.prepare('SELECT COUNT(*) as c FROM tickets WHERE guild_id = ?').get(guildId).c;
    const open = db.prepare("SELECT COUNT(*) as c FROM tickets WHERE guild_id = ? AND status = 'open'").get(guildId).c;
    const closed = db.prepare("SELECT COUNT(*) as c FROM tickets WHERE guild_id = ? AND status IN ('closed', 'deleted')").get(guildId).c;
    return { total: Number(total), open: Number(open), closed: Number(closed) };
}
function mapTicket(row) {
    return {
        id: Number(row.id),
        guildId: String(row.guild_id),
        channelId: String(row.channel_id),
        panelId: row.panel_id ? Number(row.panel_id) : null,
        categoryId: String(row.category_id),
        ownerId: String(row.owner_id),
        customName: String(row.custom_name),
        status: row.status,
        claimedBy: row.claimed_by ? String(row.claimed_by) : null,
        transcriptChannelId: row.transcript_channel_id ? String(row.transcript_channel_id) : null,
        createdAt: Number(row.created_at),
        closedAt: row.closed_at ? Number(row.closed_at) : null,
        closedBy: row.closed_by ? String(row.closed_by) : null,
    };
}
