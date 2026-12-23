import { CommandsManager } from '@/components/CommandsManager';
import { NotConnected } from '@/components/NotConnected';
import { requireGuildAccess } from '@/lib/auth';
import { botHeartbeat, cloudConfigured, getCommandList, getSettings } from '@/lib/cloud';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  const blurb = 'Search the command list and switch commands on or off for this server.';
  if (!cloudConfigured()) return <><h1 className="dash-title">Commands</h1><NotConnected title="Commands" blurb={blurb} needs="TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to be set on Vercel" /></>;
  const [commands, settings, beat] = await Promise.all([getCommandList().catch(() => []), getSettings(guild.id).catch(() => null), botHeartbeat().catch(() => ({ online: false, ageSeconds: null }))]);
  if (commands.length === 0 || !settings) return <><h1 className="dash-title">Commands</h1><NotConnected title="Waiting for the bot" blurb={blurb} needs="the bot to publish its command list (it does this when it starts and every minute after; refresh shortly)" /></>;
  return <><h1 className="dash-title">Commands</h1><CommandsManager guildId={guild.id} commands={commands} disabledInitial={settings.commands?.disabled ?? []} botOnline={beat.online} /></>;
}
