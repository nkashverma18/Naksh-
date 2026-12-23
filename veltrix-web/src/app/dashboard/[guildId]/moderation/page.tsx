import Link from 'next/link';
import { Bars } from '@/components/Bars';
import { SettingsPage } from '@/components/SettingsPage';
import { requireGuildAccess } from '@/lib/auth';
import { cloudConfigured, getStats } from '@/lib/cloud';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  const stats = cloudConfigured() ? await getStats(guild.id).catch(() => null) : null;
  const byAction = Object.entries((stats?.moderation?.byAction ?? {}) as Record<string, number>).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <SettingsPage guildId={params.guildId} sectionId="logging" onlyKeys={['moderation']} title="Moderation" />
      <section className="card pane" style={{ marginTop: 16 }}>
        <h2>Moderation activity</h2>
        {stats ? <><p className="muted small">{stats.moderation?.total ?? 0} actions recorded in total.</p><Bars rows={byAction.map(([label, value]) => ({ label, value }))} empty="No moderation actions recorded yet." /></> : <p className="muted">Statistics appear once the bot has reported for this server.</p>}
        <p className="muted small">Warn, timeout, kick, ban and purge are used in Discord (<code>/warn</code>, <code>?ban @user</code>…). Their automatic filters are on the <Link href={`/dashboard/${guild.id}/automod`}>Auto Moderation</Link> page.</p>
      </section>
    </>
  );
}
