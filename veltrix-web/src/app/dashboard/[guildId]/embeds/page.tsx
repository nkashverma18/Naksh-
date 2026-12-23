import { EmbedBuilder } from '@/components/EmbedBuilder';
import { NotConnected } from '@/components/NotConnected';
import { requireGuildAccess } from '@/lib/auth';
import { botHeartbeat, cloudConfigured } from '@/lib/cloud';
import { guildMeta } from '@/lib/discord';

export const dynamic = 'force-dynamic';

export default async function Embeds({ params }: { params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);
  const cloud = cloudConfigured();
  const meta = cloud ? await guildMeta(guild.id) : null;
  if (!cloud || !meta) {
    return <><h1 className="dash-title">Embed Builder</h1><NotConnected title="Embed Builder" blurb="Design an embed with a live preview and send it to a channel." needs={!cloud ? 'TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to be set on Vercel' : 'DISCORD_BOT_TOKEN on Vercel and Veltrix inside this server'} /></>;
  }
  const beat = await botHeartbeat().catch(() => ({ online: false, ageSeconds: null }));
  return (
    <>
      <h1 className="dash-title">Embed Builder</h1>
      <EmbedBuilder guildId={guild.id} channels={meta.channels.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name }))} botOnline={beat.online} cloudReady />
    </>
  );
}
