import { NotConnected } from '@/components/NotConnected';
import { TicketManager } from '@/components/TicketManager';
import { requireGuildAccess } from '@/lib/auth';
import { botHeartbeat, cloudConfigured, getPanels } from '@/lib/cloud';
import { guildMeta } from '@/lib/discord';

export const dynamic = 'force-dynamic';

export default async function Tickets({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  if (!cloudConfigured()) {
    return <><h1 className="dash-title">Tickets</h1><NotConnected title="Tickets" blurb="Create, edit and delete ticket panels." needs="TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to be set on Vercel" /></>;
  }
  const meta = await guildMeta(guild.id);
  if (!meta) {
    return <><h1 className="dash-title">Tickets</h1><NotConnected title="Tickets" blurb="Create, edit and delete ticket panels." needs="DISCORD_BOT_TOKEN on Vercel and Veltrix inside this server (needed to list channels and roles)" /></>;
  }
  const [panels, beat] = await Promise.all([getPanels(guild.id).catch(() => []), botHeartbeat().catch(() => ({ online: false, ageSeconds: null }))]);
  return (
    <>
      <h1 className="dash-title">Tickets</h1>
      <TicketManager
        guildId={guild.id}
        textChannels={meta.channels.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name }))}
        categories={meta.channels.filter((c) => c.type === 4).map((c) => ({ id: c.id, name: c.name }))}
        roles={meta.roles.map((r) => ({ id: r.id, name: r.name }))}
        initialPanels={panels}
        botOnline={beat.online}
      />
    </>
  );
}
