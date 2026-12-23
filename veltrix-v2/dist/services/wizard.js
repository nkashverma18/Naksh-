import { randomBytes } from 'node:crypto';
/**
 * Short-lived, in-memory editing sessions for interactive builders
 * (embed builder, ticket setup). Sessions belong to one user and expire
 * after 20 minutes of inactivity.
 */
const TTL_MS = 20 * 60 * 1000;
const sessions = new Map();
function prune(now) {
    if (sessions.size < 50)
        return;
    for (const [id, s] of sessions)
        if (s.expires < now)
            sessions.delete(id);
}
export function createSession(ownerId, guildId, data) {
    const now = Date.now();
    prune(now);
    const id = randomBytes(4).toString('hex'); // 8 chars keeps customIds short
    const session = { id, ownerId, guildId, expires: now + TTL_MS, data };
    sessions.set(id, session);
    return session;
}
export function getSession(id, userId) {
    const s = sessions.get(id);
    if (!s || s.expires < Date.now()) {
        sessions.delete(id);
        return { ok: false, reason: 'expired' };
    }
    if (s.ownerId !== userId)
        return { ok: false, reason: 'not_owner' };
    s.expires = Date.now() + TTL_MS; // sliding window
    return { ok: true, session: s };
}
export function endSession(id) {
    sessions.delete(id);
}
