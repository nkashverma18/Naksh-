import { config } from './env';
import type { SessionData } from './session';

const API = 'https://discord.com/api/v10';
const ADMINISTRATOR = BigInt(0x8);
const MANAGE_GUILD = BigInt(0x20);

export interface DiscordUser { id: string; username: string; global_name: string | null; avatar: string | null }
export interface UserGuild { id: string; name: string; icon: string | null; owner: boolean; permissions: string }
export interface ManageableGuild { id: string; name: string; icon: string | null; owner: boolean; role: 'Owner' | 'Administrator' | 'Manage Server' }

export function buildAuthorizeUrl(state: string): string {
  const u = new URL('https://discord.com/oauth2/authorize');
  u.searchParams.set('client_id', config.clientId());
  u.searchParams.set('redirect_uri', config.redirectUri());
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'identify guilds');
  u.searchParams.set('state', state);
  u.searchParams.set('prompt', 'none');
  return u.toString();
}

export async function exchangeCode(code: string): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId(),
      client_secret: config.clientSecret(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri(),
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Token exchange failed (${res.status})`);
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error('Token exchange returned no access token');
  return { access_token: json.access_token, expires_in: json.expires_in ?? 3600 };
}

async function userFetch<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
  if (!res.ok) throw new Error(`Discord ${path} failed (${res.status})`);
  return (await res.json()) as T;
}

export const fetchUser = (token: string) => userFetch<DiscordUser>('/users/@me', token);
export const fetchUserGuilds = (token: string) => userFetch<UserGuild[]>('/users/@me/guilds', token);

/** Only servers where the user may configure bots: owner, Administrator or Manage Server. */
export function filterManageable(guilds: UserGuild[]): ManageableGuild[] {
  const out: ManageableGuild[] = [];
  for (const g of guilds) {
    let perms = BigInt(0);
    try { perms = BigInt(g.permissions); } catch { /* treat as no permissions */ }
    const role = g.owner ? 'Owner' : (perms & ADMINISTRATOR) === ADMINISTRATOR ? 'Administrator' : (perms & MANAGE_GUILD) === MANAGE_GUILD ? 'Manage Server' : null;
    if (role) out.push({ id: g.id, name: g.name, icon: g.icon, owner: g.owner, role });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const avatarUrl = (u: Pick<SessionData, 'id' | 'avatar'>, size = 64) =>
  u.avatar
    ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith('a_') ? 'gif' : 'png'}?size=${size}`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(u.id) >> BigInt(22)) % BigInt(6))}.png`;

export const guildIconUrl = (g: { id: string; icon: string | null }, size = 128) =>
  g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${g.icon.startsWith('a_') ? 'gif' : 'png'}?size=${size}` : null;

// ---------------------------------------------------------------------------
// Bot-side lookups (read-only, use the bot token on the server only)
// ---------------------------------------------------------------------------
export interface BotGuildStatus {
  installed: 'yes' | 'no' | 'unknown';
  name?: string;
  approxMembers?: number;
  approxOnline?: number;
}

const botCache = new Map<string, { at: number; value: BotGuildStatus }>();
const BOT_TTL = 5 * 60_000;

export async function botGuildStatus(guildId: string): Promise<BotGuildStatus> {
  const token = config.botToken();
  if (!token) return { installed: 'unknown' };
  const hit = botCache.get(guildId);
  if (hit && Date.now() - hit.at < BOT_TTL) return hit.value;

  let value: BotGuildStatus = { installed: 'unknown' };
  try {
    const res = await fetch(`${API}/guilds/${guildId}?with_counts=true`, { headers: { Authorization: `Bot ${token}` }, cache: 'no-store' });
    if (res.ok) {
      const g = (await res.json()) as { name: string; approximate_member_count?: number; approximate_presence_count?: number };
      value = { installed: 'yes', name: g.name, approxMembers: g.approximate_member_count, approxOnline: g.approximate_presence_count };
    } else if (res.status === 403 || res.status === 404) {
      value = { installed: 'no' };
    } // 429 / 5xx stay "unknown" and are not cached long
  } catch { /* network problem: unknown */ }
  botCache.set(guildId, { at: value.installed === 'unknown' ? Date.now() - BOT_TTL + 15_000 : Date.now(), value });
  if (botCache.size > 500) for (const [k, v] of botCache) if (Date.now() - v.at > BOT_TTL) botCache.delete(k);
  return value;
}

// ---------------------------------------------------------------------------
// Channel / role lists (bot token, server-side only)
// ---------------------------------------------------------------------------
export interface GuildChannel { id: string; name: string; type: number; parentId: string | null }
export interface GuildRole { id: string; name: string; color: number; managed: boolean }
const metaCache = new Map<string, { at: number; channels: GuildChannel[]; roles: GuildRole[] }>();

/** Text (0), announcement (5) and category (4) channels plus roles of a server. */
export async function guildMeta(guildId: string): Promise<{ channels: GuildChannel[]; roles: GuildRole[] } | null> {
  const token = config.botToken();
  if (!token) return null;
  const hit = metaCache.get(guildId);
  if (hit && Date.now() - hit.at < 30_000) return hit;
  try {
    const h = { Authorization: `Bot ${token}` };
    const [c, r] = await Promise.all([
      fetch(`${API}/guilds/${guildId}/channels`, { headers: h, cache: 'no-store' }),
      fetch(`${API}/guilds/${guildId}/roles`, { headers: h, cache: 'no-store' }),
    ]);
    if (!c.ok || !r.ok) return null;
    const channels = ((await c.json()) as Array<{ id: string; name: string; type: number; parent_id: string | null }>)
      .filter((x) => x.type === 0 || x.type === 5 || x.type === 4)
      .map((x) => ({ id: x.id, name: x.name, type: x.type, parentId: x.parent_id }));
    const roles = ((await r.json()) as Array<{ id: string; name: string; color: number; managed: boolean }>)
      .filter((x) => x.id !== guildId && !x.managed)
      .map((x) => ({ id: x.id, name: x.name, color: x.color, managed: x.managed }));
    const value = { at: Date.now(), channels, roles };
    metaCache.set(guildId, value);
    return value;
  } catch {
    return null;
  }
}

const nameCache = new Map<string, { at: number; name: string }>();
/** Display names for user ids (analytics), looked up with the bot token and cached for 10 minutes. */
export async function userNames(ids: string[]): Promise<Record<string, string>> {
  const token = config.botToken();
  const out: Record<string, string> = {};
  await Promise.all([...new Set(ids)].slice(0, 20).map(async (id) => {
    const hit = nameCache.get(id);
    if (hit && Date.now() - hit.at < 600_000) { out[id] = hit.name; return; }
    if (!token || !/^\d{17,20}$/.test(id)) { out[id] = 'Unknown user'; return; }
    try {
      const res = await fetch(`${API}/users/${id}`, { headers: { Authorization: `Bot ${token}` }, cache: 'no-store' });
      const u = res.ok ? ((await res.json()) as { username: string; global_name: string | null }) : null;
      const name = u ? u.global_name || u.username : 'Unknown user';
      nameCache.set(id, { at: Date.now(), name }); out[id] = name;
    } catch { out[id] = 'Unknown user'; }
  }));
  return out;
}
