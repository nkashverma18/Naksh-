import { randomBytes } from 'node:crypto';

/**
 * Short-lived, in-memory editing sessions for interactive builders
 * (embed builder, ticket setup). Sessions belong to one user and expire
 * after 20 minutes of inactivity.
 */
const TTL_MS = 20 * 60 * 1000;

export interface Session<T> {
  id: string;
  ownerId: string;
  guildId: string;
  expires: number;
  data: T;
}

const sessions = new Map<string, Session<unknown>>();

function prune(now: number): void {
  if (sessions.size < 50) return;
  for (const [id, s] of sessions) if (s.expires < now) sessions.delete(id);
}

export function createSession<T>(ownerId: string, guildId: string, data: T): Session<T> {
  const now = Date.now();
  prune(now);
  const id = randomBytes(4).toString('hex'); // 8 chars keeps customIds short
  const session: Session<T> = { id, ownerId, guildId, expires: now + TTL_MS, data };
  sessions.set(id, session as Session<unknown>);
  return session;
}

export type SessionLookup<T> =
  | { ok: true; session: Session<T> }
  | { ok: false; reason: 'expired' | 'not_owner' };

export function getSession<T>(id: string, userId: string): SessionLookup<T> {
  const s = sessions.get(id) as Session<T> | undefined;
  if (!s || s.expires < Date.now()) {
    sessions.delete(id);
    return { ok: false, reason: 'expired' };
  }
  if (s.ownerId !== userId) return { ok: false, reason: 'not_owner' };
  s.expires = Date.now() + TTL_MS; // sliding window
  return { ok: true, session: s };
}

export function endSession(id: string): void {
  sessions.delete(id);
}
