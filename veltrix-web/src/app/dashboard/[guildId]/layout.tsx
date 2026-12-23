import type { ReactNode } from 'react';
import { Nav } from '@/components/Nav';
import { Sidebar } from '@/components/Sidebar';
import { requireGuildAccess } from '@/lib/auth';
import { botGuildStatus, guildIconUrl } from '@/lib/discord';
import { inviteForGuild } from '@/lib/links';

export const dynamic = 'force-dynamic';

export default async function GuildLayout({ children, params }: { children: ReactNode; params: { guildId: string } }) {
  const { guild } = await requireGuildAccess(params.guildId);

  const bot = await botGuildStatus(guild.id);

  return (
    <>
      <Nav />
      <div className="dash">
        <Sidebar guildId={guild.id} guildName={guild.name} iconUrl={guildIconUrl(guild, 64)} />
        <main className="dash-main">
          {bot.installed === 'no' ? (
            <div className="card notice">
              <div>
                <h2>Veltrix is not in this server yet</h2>
                <p>Invite the bot to {guild.name} to start configuring it.</p>
                <a className="btn btn-primary" href={inviteForGuild(guild.id)} target="_blank" rel="noopener noreferrer">Invite Veltrix</a>
              </div>
            </div>
          ) : children}
        </main>
      </div>
    </>
  );
}
