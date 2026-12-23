export const DEFAULT_INVITE =
  'https://discord.com/oauth2/authorize?client_id=1580129370612441210&permissions=0&scope=bot%20applications.commands';

export const INVITE_URL = process.env.NEXT_PUBLIC_INVITE_URL || DEFAULT_INVITE;
export const SUPPORT_URL = process.env.NEXT_PUBLIC_SUPPORT_URL || '';

/** Invite link that pre-selects one server. */
export function inviteForGuild(guildId: string): string {
  try {
    const u = new URL(INVITE_URL);
    u.searchParams.set('guild_id', guildId);
    u.searchParams.set('disable_guild_select', 'true');
    return u.toString();
  } catch {
    return INVITE_URL;
  }
}
