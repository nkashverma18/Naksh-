import { Routes } from 'discord.js';
import type { Client } from 'discord.js';
import { getBotSetting, setBotSetting } from '../database/repositories/settingsRepo.js';
import { UserFacingError } from '../utils/interaction.js';

/**
 * Bot identity: presence ("Playing ?help"), global profile and per-server profile.
 * Global changes are restricted to BOT_OWNER_ID by the commands; this module only does the work.
 */
export const ACTIVITY_TYPES = { playing: 0, listening: 2, watching: 3, competing: 5 } as const;
export type ActivityKey = keyof typeof ACTIVITY_TYPES;
export type PresenceState = 'online' | 'idle' | 'dnd' | 'invisible';

interface StoredPresence { type: ActivityKey; text: string; status: PresenceState }

const DEFAULT_PRESENCE: StoredPresence = { type: 'playing', text: '?help', status: 'online' };

export function getStoredPresence(): StoredPresence {
  try {
    const raw = getBotSetting('presence');
    return raw ? { ...DEFAULT_PRESENCE, ...(JSON.parse(raw) as Partial<StoredPresence>) } : { ...DEFAULT_PRESENCE };
  } catch {
    return { ...DEFAULT_PRESENCE };
  }
}

export function applyPresence(client: Client): void {
  const p = getStoredPresence();
  client.user?.setPresence({
    status: p.status,
    activities: p.text ? [{ name: p.text, type: ACTIVITY_TYPES[p.type] }] : [],
  });
}

export function setActivity(client: Client, type: ActivityKey, text: string): void {
  setBotSetting('presence', JSON.stringify({ ...getStoredPresence(), type, text: text.slice(0, 120) }));
  applyPresence(client);
}

export function setPresenceState(client: Client, status: PresenceState): void {
  setBotSetting('presence', JSON.stringify({ ...getStoredPresence(), status }));
  applyPresence(client);
}

export function resetPresence(client: Client): void {
  setBotSetting('presence', null);
  applyPresence(client);
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/** Downloads an image (attachment or URL) and returns the data URI Discord's API expects. */
export async function imageToDataUri(url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) throw new UserFacingError('Give me a direct image link or attach an image.', 'Invalid Image');
  const res = await fetch(url).catch(() => null);
  if (!res || !res.ok) throw new UserFacingError('I could not download that image.', 'Invalid Image');
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(type)) throw new UserFacingError('The file must be a PNG, JPG, GIF or WEBP image.', 'Invalid Image');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) throw new UserFacingError('That image is larger than 8 MB.', 'Image Too Large');
  return `data:${type};base64,${buf.toString('base64')}`;
}

// ---------------------------------------------------------------------------
// Global profile (BOT_OWNER_ID only)
// ---------------------------------------------------------------------------
export async function setGlobalAvatar(client: Client, url: string): Promise<void> {
  await client.rest.patch(Routes.user('@me'), { body: { avatar: await imageToDataUri(url) } });
}

export async function setGlobalBanner(client: Client, url: string): Promise<void> {
  await client.rest.patch(Routes.user('@me'), { body: { banner: await imageToDataUri(url) } });
}

export async function setGlobalBio(client: Client, bio: string): Promise<void> {
  await client.rest.patch(Routes.currentApplication(), { body: { description: bio.slice(0, 400) } });
}

export async function setGlobalName(client: Client, name: string): Promise<void> {
  if (!client.user) return;
  await client.user.setUsername(name.slice(0, 32));
}

// ---------------------------------------------------------------------------
// Per-server profile (changes only what members see in that one server)
// ---------------------------------------------------------------------------
export type GuildProfilePatch = { nick?: string | null; avatar?: string | null; banner?: string | null; bio?: string | null };

export async function patchGuildProfile(client: Client, guildId: string, patch: GuildProfilePatch): Promise<void> {
  await client.rest.patch(Routes.guildMember(guildId, '@me'), { body: patch });
}
