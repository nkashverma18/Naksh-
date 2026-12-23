import { getDb } from '../db.js';
import { flushMessageCounts } from './engagementRepo.js';
// Voice time is credited in memory and written in batches (same approach as message counters).
const sessions = new Map(); // "guild:user" -> session start (ms)
const pending = new Map(); // "guild:user" -> seconds not yet written
let timer = null;
function ensureTimer() {
    if (timer)
        return;
    timer = setInterval(() => {
        try {
            creditAllSessions();
            flushVoiceStats();
        }
        catch {
            /* logged by caller paths; keep ticking */
        }
    }, 30_000);
    timer.unref();
}
export function startVoiceSession(guildId, userId, now = Date.now()) {
    const key = `${guildId}:${userId}`;
    if (!sessions.has(key))
        sessions.set(key, now);
    ensureTimer();
}
export function endVoiceSession(guildId, userId, now = Date.now()) {
    const key = `${guildId}:${userId}`;
    const start = sessions.get(key);
    if (start === undefined)
        return;
    sessions.delete(key);
    const secs = Math.max(0, Math.floor((now - start) / 1000));
    if (secs > 0)
        pending.set(key, (pending.get(key) ?? 0) + secs);
}
function creditAllSessions(now = Date.now()) {
    for (const [key, start] of sessions) {
        const secs = Math.floor((now - start) / 1000);
        if (secs > 0) {
            pending.set(key, (pending.get(key) ?? 0) + secs);
            sessions.set(key, start + secs * 1000);
        }
    }
}
export function flushVoiceStats() {
    creditAllSessions();
    if (pending.size === 0)
        return;
    const batch = [...pending.entries()];
    pending.clear();
    try {
        const stmt = getDb().prepare(`
      INSERT INTO member_voice_stats (guild_id, user_id, seconds) VALUES (?, ?, ?)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET seconds = seconds + excluded.seconds
    `);
        for (const [key, secs] of batch) {
            const [g, u] = key.split(':');
            stmt.run(g, u, secs);
        }
    }
    catch (err) {
        for (const [key, secs] of batch)
            pending.set(key, (pending.get(key) ?? 0) + secs);
        throw err;
    }
}
export function getVoiceSeconds(guildId, userId) {
    const key = `${guildId}:${userId}`;
    const row = getDb().prepare('SELECT seconds FROM member_voice_stats WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    const live = sessions.has(key) ? Math.floor((Date.now() - sessions.get(key)) / 1000) : 0;
    return (row ? Number(row.seconds) : 0) + (pending.get(key) ?? 0) + live;
}
export function getVoiceRank(guildId, userId) {
    flushVoiceStats();
    const mine = getVoiceSeconds(guildId, userId);
    const row = getDb().prepare('SELECT COUNT(*) AS n FROM member_voice_stats WHERE guild_id = ? AND seconds > ?').get(guildId, mine);
    return Number(row.n) + 1;
}
export function getMessageRank(guildId, userId) {
    flushMessageCounts();
    const mine = getDb().prepare('SELECT count FROM member_message_counts WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    const row = getDb().prepare('SELECT COUNT(*) AS n FROM member_message_counts WHERE guild_id = ? AND count > ?').get(guildId, mine ? Number(mine.count) : 0);
    return Number(row.n) + 1;
}
export function formatDuration(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0)
        return `${d}d ${h}h ${m}m`;
    if (h > 0)
        return `${h}h ${m}m`;
    if (m > 0)
        return `${m}m`;
    return `${s}s`;
}
export function getTopMessages(guildId, limit = 10) {
    flushMessageCounts();
    return getDb().prepare('SELECT user_id, count FROM member_message_counts WHERE guild_id = ? ORDER BY count DESC LIMIT ?').all(guildId, limit)
        .map((r) => ({ userId: String(r.user_id), count: Number(r.count) }));
}
export function getTopVoice(guildId, limit = 10) {
    flushVoiceStats();
    return getDb().prepare('SELECT user_id, seconds FROM member_voice_stats WHERE guild_id = ? ORDER BY seconds DESC LIMIT ?').all(guildId, limit)
        .map((r) => ({ userId: String(r.user_id), seconds: Number(r.seconds) }));
}
