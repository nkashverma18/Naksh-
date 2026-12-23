import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { requireGuildAccess } from '@/lib/auth';
import { botHeartbeat, cloudConfigured, getPanels, getSettings, getStats } from '@/lib/cloud';
import { botGuildStatus } from '@/lib/discord';

export const dynamic = 'force-dynamic';

type Tone = 'on' | 'warn' | '';
interface Card { href: string; icon: string; title: string; blurb: string; pill?: [string, Tone] }

export default async function Overview({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  const base = `/dashboard/${guild.id}`;
  const cloud = cloudConfigured();
  const [bot, settings, stats, panels, beat] = await Promise.all([
    botGuildStatus(guild.id),
    cloud ? getSettings(guild.id).catch(() => null) : null,
    cloud ? getStats(guild.id).catch(() => null) : null,
    cloud ? getPanels(guild.id).catch(() => []) : [],
    cloud ? botHeartbeat().catch(() => null) : null,
  ]);
  const fmt = (n?: number) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
  const sec = settings?.security as Record<string, boolean> | undefined;
  const protections = sec ? ['antiRaidEnabled', 'antiSpamEnabled', 'antiBotEnabled', 'antiWebhookEnabled', 'massMentionEnabled', 'suspiciousAccountEnabled'].filter((k) => sec[k]).length : null;
  const logs = settings ? Object.values((settings.logging?.channels ?? {}) as Record<string, string | null>).filter(Boolean).length : null;
  const on = (b?: boolean): [string, Tone] | undefined => (b === undefined ? undefined : b ? ['On', 'on'] : ['Off', 'warn']);

  const cards: Card[] = [
    { href: `${base}/tickets`, icon: 'ticket', title: 'Tickets', blurb: 'Create ticket panels with dropdown or buttons, support roles and transcripts.', pill: cloud ? [`${panels.length} panel${panels.length === 1 ? '' : 's'}`, panels.length ? 'on' : ''] : undefined },
    { href: `${base}/embeds`, icon: 'embed', title: 'Embed Builder', blurb: 'Design embeds with a live preview, dropdowns and buttons.' },
    { href: `${base}/logging`, icon: 'logs', title: 'Logging', blurb: 'Pick a channel for every log category.', pill: logs === null ? undefined : [`${logs}/10 set`, logs >= 8 ? 'on' : 'warn'] },
    { href: `${base}/antinuke`, icon: 'target', title: 'Anti-Nuke', blurb: 'Stop mass deletions, bans and kicks, and recover automatically.', pill: on((settings?.antinuke as Record<string, boolean> | undefined)?.antiNukeEnabled) },
    { href: `${base}/security`, icon: 'shield', title: 'Security', blurb: 'Anti-raid, anti-spam, anti-bot and new-account checks.', pill: protections === null ? undefined : [`${protections}/6 on`, protections >= 4 ? 'on' : 'warn'] },
    { href: `${base}/automod`, icon: 'bot', title: 'Auto Moderation', blurb: 'Word and invite filters with exemptions.', pill: on((settings?.automod as Record<string, boolean> | undefined)?.enabled) },
    { href: `${base}/moderation`, icon: 'gavel', title: 'Moderation', blurb: 'Moderation log channel and activity.', pill: stats ? [`${stats.moderation?.total ?? 0} actions`, ''] : undefined },
    { href: `${base}/commands`, icon: 'terminal', title: 'Commands', blurb: 'Search commands and switch them on or off.', pill: settings ? [`${settings.commands?.disabled?.length ?? 0} disabled`, ''] : undefined },
    { href: `${base}/analytics`, icon: 'chart', title: 'Server Analytics', blurb: 'Activity, moderation, security and ticket numbers.' },
    { href: `${base}/settings`, icon: 'settings', title: 'Server Settings', blurb: 'Prefix and no-prefix mode.', pill: settings ? [`Prefix ${settings.server?.prefix ?? '?'}`, ''] : undefined },
  ];

  return (
    <>
      <h1 className="dash-title">Overview</h1>
      <div className="stats">
        <div className="card stat"><span>Bot status</span><strong>{cloud ? (beat?.online ? 'Online' : 'Offline') : bot.installed === 'yes' ? 'Installed' : 'Unknown'}</strong></div>
        <div className="card stat"><span>Members (approx.)</span><strong>{fmt(bot.approxMembers)}</strong></div>
        <div className="card stat"><span>Online (approx.)</span><strong>{fmt(bot.approxOnline)}</strong></div>
        <div className="card stat"><span>Security incidents</span><strong>{stats ? fmt(stats.security?.total) : '—'}</strong></div>
      </div>
      {!cloud && <p className="muted small">Connect the dashboard database (TURSO_* variables) to unlock saving and live status on every panel.</p>}
      <h2 className="dash-sub">Setup panels</h2>
      <div className="setup-grid">
        {cards.map((c, i) => (
          <Link key={c.title} href={c.href} className="card setup-card" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="icon-box"><Icon name={c.icon} /></div>
            <h3>{c.title}</h3>
            <p>{c.blurb}</p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              {c.pill ? <span className={`pill ${c.pill[1]}`}>{c.pill[0]}</span> : <span />}
              <span className="go">Open <Icon name="arrow" size={16} /></span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
