import { NotConnected } from './NotConnected';
import { SettingsForm } from './SettingsForm';
import { requireGuildAccess } from '@/lib/auth';
import { botHeartbeat, cloudConfigured, getSettings } from '@/lib/cloud';
import { guildMeta } from '@/lib/discord';
import { LOG_LABELS, SECTIONS_DEF } from '@/lib/settingsSchema';

/** Shared server-side wrapper for every setup panel: access check, data loading, honest empty states. */
export async function SettingsPage({ guildId, sectionId, onlyKeys, title }: { guildId: string; sectionId: string; onlyKeys?: string[]; title?: string }) {
  const { guild } = await requireGuildAccess(guildId);
  const def = SECTIONS_DEF[sectionId];
  const heading = title ?? def.title;
  if (!cloudConfigured()) return <><h1 className="dash-title">{heading}</h1><NotConnected title={heading} blurb={def.intro} needs="TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to be set on Vercel" /></>;
  const meta = await guildMeta(guild.id);
  if (!meta) return <><h1 className="dash-title">{heading}</h1><NotConnected title={heading} blurb={def.intro} needs="DISCORD_BOT_TOKEN on Vercel and Veltrix inside this server" /></>;
  const [mirror, beat] = await Promise.all([getSettings(guild.id).catch(() => null), botHeartbeat().catch(() => ({ online: false, ageSeconds: null }))]);
  const current = mirror?.[sectionId === 'logging' ? 'logging' : sectionId];
  if (!current) {
    return (
      <>
        <h1 className="dash-title">{heading}</h1>
        <NotConnected title="Waiting for the bot" blurb={def.intro} needs="the bot to report this server's current settings. It does this about once a minute while it is online, then this page fills in by itself (refresh in a minute)" />
      </>
    );
  }
  const initial = sectionId === 'logging' ? { ...Object.fromEntries(Object.keys(LOG_LABELS).map((k) => [k, null])), ...(current.channels ?? {}) } : current;
  return (
    <>
      <h1 className="dash-title">{heading}</h1>
      <p className="muted">{def.intro}</p>
      <SettingsForm
        guildId={guild.id} def={def} initial={initial} onlyKeys={onlyKeys} botOnline={beat.online}
        textChannels={meta.channels.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name }))}
        roles={meta.roles.map((r) => ({ id: r.id, name: r.name }))}
      />
    </>
  );
}
