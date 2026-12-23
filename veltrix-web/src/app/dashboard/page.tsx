import type { Metadata } from 'next';
import Link from 'next/link';
import { Footer } from '@/components/Footer';
import { Icon } from '@/components/Icon';
import { Nav } from '@/components/Nav';
import { getManageableGuilds, getSession } from '@/lib/auth';
import { avatarUrl, botGuildStatus, guildIconUrl, type ManageableGuild } from '@/lib/discord';
import { inviteForGuild } from '@/lib/links';

export const metadata: Metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  cancelled: 'Login was cancelled.',
  invalid_state: 'The login could not be verified. Please try again.',
  no_state: 'Your browser did not keep the login cookie. Open this site in your normal browser (not inside Discord or another app), use the same web address as the Redirect URL, allow cookies and try again.',
  auth_failed: 'Discord login failed. Please try again.',
};

export default async function Dashboard({ searchParams }: { searchParams: { error?: string } }) {
  const session = getSession();
  const error = searchParams.error ? ERRORS[searchParams.error] ?? 'Something went wrong.' : null;

  if (!session) {
    return (
      <>
        <Nav />
        <main className="center-page">
          <div className="card login-card">
            <Icon name="lock" size={28} />
            <h1>Veltrix Dashboard</h1>
            <p>Log in with Discord to manage the servers where you are an owner, administrator or have Manage Server.</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <a href="/api/auth/login" className="btn btn-primary">Log in with Discord</a>
            <p className="muted small">We only request your identity and server list. Your password is never shared.</p>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  let guilds: ManageableGuild[] = [];
  let loadError = false;
  try { guilds = await getManageableGuilds(session); } catch { loadError = true; }

  // Check installation in small batches to stay well inside Discord's rate limits.
  const status = new Map<string, Awaited<ReturnType<typeof botGuildStatus>>>();
  for (let i = 0; i < guilds.length; i += 5) {
    const batch = guilds.slice(i, i + 5);
    const res = await Promise.all(batch.map((g) => botGuildStatus(g.id)));
    batch.forEach((g, j) => status.set(g.id, res[j]));
  }

  return (
    <>
      <Nav />
      <main className="dash-pick">
        <header className="pick-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="avatar" src={avatarUrl(session, 96)} alt="" width={48} height={48} />
          <div><h1>Welcome, {session.globalName || session.username}</h1><p className="muted">Choose a server to manage.</p></div>
          <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Log out</button></form>
        </header>

        {loadError && <p className="form-error" role="alert">Could not load your servers from Discord. Refresh in a moment.</p>}
        {!loadError && guilds.length === 0 && <div className="card notice"><p>No servers found where you are an owner, administrator or have Manage Server.</p></div>}

        <div className="grid grid-3">
          {guilds.map((g) => {
            const st = status.get(g.id)?.installed ?? 'unknown';
            const icon = guildIconUrl(g);
            return (
              <article key={g.id} className="card guild">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {icon ? <img src={icon} alt="" width={48} height={48} className="guild-icon" /> : <span className="guild-icon fallback">{g.name.slice(0, 1)}</span>}
                <div className="guild-meta">
                  <h3>{g.name}</h3>
                  <span className={`badge ${st}`}>{st === 'yes' ? 'Veltrix installed' : st === 'no' ? 'Not installed' : 'Status unknown'}</span>
                  <span className="muted small">{g.role}</span>
                </div>
                {st === 'yes' || st === 'unknown'
                  ? <Link href={`/dashboard/${g.id}`} className="btn btn-primary btn-sm">Manage</Link>
                  : <a href={inviteForGuild(g.id)} className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer">Invite</a>}
              </article>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
