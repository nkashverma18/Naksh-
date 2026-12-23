import { Bars } from '@/components/Bars';
import { NotConnected } from '@/components/NotConnected';
import { requireGuildAccess } from '@/lib/auth';
import { cloudConfigured, getStats } from '@/lib/cloud';
import { botGuildStatus, userNames } from '@/lib/discord';

export const dynamic = 'force-dynamic';

const dur = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? `${h}h ${m}m` : `${m}m`; };

export default async function Page({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  const blurb = 'Real numbers from this server: members, activity, moderation, security and tickets.';
  if (!cloudConfigured()) return <><h1 className="dash-title">Server Analytics</h1><NotConnected title="Server Analytics" blurb={blurb} needs="TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to be set on Vercel" /></>;
  const [stats, live] = await Promise.all([getStats(guild.id).catch(() => null), botGuildStatus(guild.id)]);
  if (!stats) return <><h1 className="dash-title">Server Analytics</h1><NotConnected title="Waiting for the bot" blurb={blurb} needs="the bot's first statistics report (every 5 minutes while it is online; refresh shortly)" /></>;

  const msg = (stats.topMessages ?? []) as Array<{ userId: string; count: number }>;
  const voice = (stats.topVoice ?? []) as Array<{ userId: string; seconds: number }>;
  const names = await userNames([...msg, ...voice].map((x) => x.userId));
  const t = stats.tickets ?? { total: 0, open: 0, closed: 0 };
  const openPct = t.total ? Math.round((t.open / t.total) * 100) : 0;
  const entries = (o: Record<string, number> | undefined) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));

  return (
    <>
      <h1 className="dash-title">Server Analytics</h1>
      <p className="muted">{blurb} Updated {new Date(stats.updatedAt).toLocaleString('en-US')}.</p>
      <div className="stats">
        <div className="card stat"><span>Members</span><strong>{(live.approxMembers ?? stats.members ?? 0).toLocaleString('en-US')}</strong></div>
        <div className="card stat"><span>Moderation actions</span><strong>{stats.moderation?.total ?? 0}</strong></div>
        <div className="card stat"><span>Security incidents</span><strong>{stats.security?.total ?? 0}</strong></div>
        <div className="card stat"><span>Tickets (open / total)</span><strong>{t.open} / {t.total}</strong></div>
      </div>
      <div className="two-col">
        <section className="card pane"><h2>Most active chatters</h2><Bars rows={msg.map((m) => ({ label: names[m.userId] ?? m.userId, value: m.count }))} empty="No messages counted yet." /></section>
        <section className="card pane"><h2>Most time in voice</h2><Bars rows={voice.map((v) => ({ label: names[v.userId] ?? v.userId, value: v.seconds }))} format={dur} empty="No voice time recorded yet." /></section>
        <section className="card pane"><h2>Moderation by action</h2><Bars rows={entries(stats.moderation?.byAction)} empty="No moderation actions yet." /></section>
        <section className="card pane"><h2>Security events</h2><Bars rows={entries(stats.security?.byType)} empty="No security incidents. Quiet is good." /></section>
        <section className="card pane">
          <h2>Tickets</h2>
          <div className="row"><div className="donut" style={{ background: `conic-gradient(#c084fc ${openPct}%, #4c1d95 0)` }}><div><span><strong>{t.total}</strong>total</span></div></div>
            <div><p><strong>{t.open}</strong> open</p><p className="muted">{t.closed} closed</p></div></div>
        </section>
      </div>
      <p className="muted small">Charts over time (member growth, joins and leaves) need history the bot does not record yet, so they are not shown instead of being faked.</p>
    </>
  );
}
