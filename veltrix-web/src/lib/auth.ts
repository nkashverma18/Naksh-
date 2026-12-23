import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createHash } from 'node:crypto';
import { fetchUserGuilds, filterManageable, type ManageableGuild } from './discord';
import { SESSION_COOKIE, unseal, type SessionData } from './session';

export function getSession(): SessionData | null {
  return unseal(cookies().get(SESSION_COOKIE)?.value);
}

const guildCache = new Map<string, { at: number; guilds: ManageableGuild[] }>();
const GUILD_TTL = 60_000;

/** The servers this user may manage. Always derived from Discord with the user's own token, server-side. */
export async function getManageableGuilds(session: SessionData): Promise<ManageableGuild[]> {
  const key = createHash('sha256').update(session.accessToken).digest('hex');
  const hit = guildCache.get(key);
  if (hit && Date.now() - hit.at < GUILD_TTL) return hit.guilds;
  const guilds = filterManageable(await fetchUserGuilds(session.accessToken));
  guildCache.set(key, { at: Date.now(), guilds });
  if (guildCache.size > 300) for (const [k, v] of guildCache) if (Date.now() - v.at > GUILD_TTL) guildCache.delete(k);
  return guilds;
}

/** Non-throwing check for API routes. */
export async function checkGuildAccess(guildId: string): Promise<{ session: SessionData; guild: ManageableGuild } | null> {
  const session = getSession();
  if (!session || !/^\d{17,20}$/.test(guildId)) return null;
  const guilds = await getManageableGuilds(session).catch(() => null);
  const guild = guilds?.find((g) => g.id === guildId);
  return guild ? { session, guild } : null;
}

/**
 * Server-side gate for every guild page. Call it from each page as well as the layout: Next.js
 * does not re-run layouts on every client-side navigation, so a layout check alone is not enough.
 */
export async function requireGuildAccess(guildId: string): Promise<{ session: SessionData; guild: ManageableGuild }> {
  const session = getSession();
  if (!session) redirect('/dashboard');
  if (!/^\d{17,20}$/.test(guildId)) notFound();
  const guilds = await getManageableGuilds(session).catch(() => null);
  if (!guilds) redirect('/dashboard?error=auth_failed');
  const guild = guilds.find((g) => g.id === guildId);
  if (!guild) notFound();
  return { session, guild };
}
