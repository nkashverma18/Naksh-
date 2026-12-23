import { getDb } from '../db.js';
function map(r) {
    return {
        id: Number(r.id),
        guildId: String(r.guild_id),
        channelId: r.channel_id ? String(r.channel_id) : null,
        messageId: r.message_id ? String(r.message_id) : null,
        createdBy: String(r.created_by),
        mode: r.mode === 'buttons' ? 'buttons' : 'dropdown',
        items: JSON.parse(String(r.items_json || '[]')),
    };
}
export function createInfoPanel(guildId, createdBy, mode, items) {
    const res = getDb().prepare(`
    INSERT INTO info_panels (guild_id, created_by, mode, items_json, created_at) VALUES (?, ?, ?, ?, ?)
  `).run(guildId, createdBy, mode, JSON.stringify(items), Date.now());
    return { id: Number(res.lastInsertRowid), guildId, channelId: null, messageId: null, createdBy, mode, items };
}
export function setInfoPanelMessage(id, channelId, messageId) {
    getDb().prepare('UPDATE info_panels SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
}
export function getInfoPanel(id) {
    const r = getDb().prepare('SELECT * FROM info_panels WHERE id = ?').get(id);
    return r ? map(r) : null;
}
