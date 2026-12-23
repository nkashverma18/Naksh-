import { getDb } from '../db.js';

export interface RoleMenuItem {
  roleId: string;
  label: string;
  emoji?: string;
  description?: string;
}

export interface RoleMenuRecord {
  id: number;
  guildId: string;
  channelId: string;
  messageId: string | null;
  type: 'reaction' | 'button' | 'dropdown';
  title: string;
  description: string;
  items: RoleMenuItem[];
}

// Message counters are batched in memory and written every 20s: counting every message with an
// immediate SQL write is the single most frequent database operation in the bot.
const pendingCounts = new Map<string, number>();
let countFlushTimer: NodeJS.Timeout | null = null;

export function incrementMessageCount(guildId: string, userId: string): void {
  const key = `${guildId}:${userId}`;
  pendingCounts.set(key, (pendingCounts.get(key) ?? 0) + 1);
  if (!countFlushTimer) {
    countFlushTimer = setInterval(flushMessageCounts, 20_000);
    countFlushTimer.unref();
  }
}

export function flushMessageCounts(): void {
  if (pendingCounts.size === 0) return;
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
  } catch (err) {
    // Put the counts back so nothing is lost if the database was briefly unavailable.
    for (const [key, n] of batch) pendingCounts.set(key, (pendingCounts.get(key) ?? 0) + n);
    throw err;
  }
}

export function getMessageCount(guildId: string, userId: string): number {
  const row = getDb().prepare('SELECT count FROM member_message_counts WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as { count: number } | undefined;
  return (row ? Number(row.count) : 0) + (pendingCounts.get(`${guildId}:${userId}`) ?? 0);
}

export function createRoleMenu(data: Omit<RoleMenuRecord, 'id'>): RoleMenuRecord {
  const res = getDb().prepare(`
    INSERT INTO role_menus (guild_id, channel_id, message_id, type, title, description, items_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.guildId, data.channelId, data.messageId, data.type, data.title, data.description, JSON.stringify(data.items), Date.now());
  return { ...data, id: Number(res.lastInsertRowid) };
}

export function setRoleMenuMessageId(id: number, messageId: string): void {
  getDb().prepare('UPDATE role_menus SET message_id = ? WHERE id = ?').run(messageId, id);
}

export function getRoleMenuByMessage(messageId: string): RoleMenuRecord | null {
  const row = getDb().prepare('SELECT * FROM role_menus WHERE message_id = ?').get(messageId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: Number(row.id),
    guildId: String(row.guild_id),
    channelId: String(row.channel_id),
    messageId: row.message_id ? String(row.message_id) : null,
    type: row.type as RoleMenuRecord['type'],
    title: String(row.title),
    description: String(row.description),
    items: JSON.parse(String(row.items_json || '[]')),
  };
}

export function setStickyMessage(channelId: string, guildId: string, content: string, lastMessageId: string | null = null): void {
  getDb().prepare(`
    INSERT INTO sticky_messages (channel_id, guild_id, content, last_message_id, enabled)
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT (channel_id) DO UPDATE SET content = excluded.content, last_message_id = excluded.last_message_id, enabled = 1
  `).run(channelId, guildId, content, lastMessageId);
}

export function getStickyMessage(channelId: string): { channelId: string; guildId: string; content: string; lastMessageId: string | null; enabled: boolean } | null {
  const row = getDb().prepare('SELECT * FROM sticky_messages WHERE channel_id = ? AND enabled = 1').get(channelId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    channelId: String(row.channel_id),
    guildId: String(row.guild_id),
    content: String(row.content),
    lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
    enabled: Boolean(row.enabled),
  };
}

export function updateStickyLastId(channelId: string, lastMessageId: string): void {
  getDb().prepare('UPDATE sticky_messages SET last_message_id = ? WHERE channel_id = ?').run(lastMessageId, channelId);
}

export function removeStickyMessage(channelId: string): boolean {
  const res = getDb().prepare('DELETE FROM sticky_messages WHERE channel_id = ?').run(channelId);
  return Number(res.changes) > 0;
}

export function setAfk(guildId: string, userId: string, reason: string): void {
  getDb().prepare(`
    INSERT INTO afk_users (guild_id, user_id, reason, since) VALUES (?, ?, ?, ?)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET reason = excluded.reason, since = excluded.since
  `).run(guildId, userId, reason, Date.now());
}

export function getAfk(guildId: string, userId: string): { reason: string; since: number } | null {
  const row = getDb().prepare('SELECT reason, since FROM afk_users WHERE guild_id = ? AND user_id = ?').get(guildId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { reason: String(row.reason), since: Number(row.since) };
}

export function clearAfk(guildId: string, userId: string): void {
  getDb().prepare('DELETE FROM afk_users WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

export function setBirthday(guildId: string, userId: string, month: number, day: number): void {
  getDb().prepare(`
    INSERT INTO birthdays (guild_id, user_id, month, day, last_announced_year) VALUES (?, ?, ?, ?, 0)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET month = excluded.month, day = excluded.day
  `).run(guildId, userId, month, day);
}

export function getBirthdaysForDate(month: number, day: number, year: number): Array<{ guildId: string; userId: string }> {
  const rows = getDb().prepare('SELECT guild_id, user_id FROM birthdays WHERE month = ? AND day = ? AND last_announced_year < ?').all(month, day, year) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ guildId: String(r.guild_id), userId: String(r.user_id) }));
}

export function markBirthdayAnnounced(guildId: string, userId: string, year: number): void {
  getDb().prepare('UPDATE birthdays SET last_announced_year = ? WHERE guild_id = ? AND user_id = ?').run(year, guildId, userId);
}

export function registerTempVoice(channelId: string, guildId: string, ownerId: string): void {
  getDb().prepare('INSERT INTO temp_voice_channels (channel_id, guild_id, owner_id, created_at) VALUES (?, ?, ?, ?)').run(channelId, guildId, ownerId, Date.now());
}

export function isTempVoice(channelId: string): boolean {
  const row = getDb().prepare('SELECT 1 FROM temp_voice_channels WHERE channel_id = ?').get(channelId);
  return Boolean(row);
}

export function unregisterTempVoice(channelId: string): void {
  getDb().prepare('DELETE FROM temp_voice_channels WHERE channel_id = ?').run(channelId);
}

export function createReminder(userId: string, guildId: string | null, channelId: string, message: string, remindAt: number): number {
  const res = getDb().prepare('INSERT INTO reminders (user_id, guild_id, channel_id, message, remind_at, completed) VALUES (?, ?, ?, ?, ?, 0)')
    .run(userId, guildId, channelId, message, remindAt);
  return Number(res.lastInsertRowid);
}

export function getPendingReminders(): Array<{ id: number; userId: string; guildId: string | null; channelId: string; message: string; remindAt: number }> {
  const rows = getDb().prepare('SELECT * FROM reminders WHERE completed = 0').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    userId: String(r.user_id),
    guildId: r.guild_id ? String(r.guild_id) : null,
    channelId: String(r.channel_id),
    message: String(r.message),
    remindAt: Number(r.remind_at),
  }));
}

export function completeReminder(id: number): void {
  getDb().prepare('UPDATE reminders SET completed = 1 WHERE id = ?').run(id);
}
