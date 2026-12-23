import Link from 'next/link';
import { INVITE_URL } from '@/lib/links';
import { CountUp } from './CountUp';
import { Icon } from './Icon';
import { MagneticField } from './MagneticField';
import { Reveal } from './Reveal';
import { SplitText } from './SplitText';

const FEATURES = [
  { icon: 'gavel', title: 'Advanced Moderation', text: 'Warn, timeout, kick, ban and purge with full case history and automatic escalation.' },
  { icon: 'target', title: 'Anti-Nuke Protection', text: 'Detects mass channel, role, ban and kick abuse, punishes the attacker and rebuilds the damage.' },
  { icon: 'raid', title: 'Anti-Raid Security', text: 'Spots join floods and suspicious new accounts, with emergency lockdown for the whole server.' },
  { icon: 'bot', title: 'Auto Moderation', text: 'Filters for invites and blocked words, plus automatic roles for new members.' },
  { icon: 'chart', title: 'Server Analytics', text: 'Member, message and voice activity, moderation and security statistics in one view.' },
  { icon: 'ticket', title: 'Ticket Management', text: 'Guided panel setup with dropdown or buttons, support roles and automatic transcripts.' },
  { icon: 'embed', title: 'Embed Builder', text: 'Build embeds with a live preview, plus dropdown and button panels that show their own embed.' },
  { icon: 'logs', title: 'Logging System', text: 'Message, member, role, channel, voice, security and ticket logs in a private category.' },
  { icon: 'terminal', title: 'Command Management', text: 'Every command works as a slash command and with a prefix, or with no prefix for moderators.' },
  { icon: 'bolt', title: 'Server Automation', text: 'Giveaways, reminders, sticky messages, role menus, starboard and welcome tools.' },
];

export function Hero() {
  return (
    <section className="hero" id="top">
      <div className="hero-bg"><div className="aurora a1" /><div className="aurora a2" /><MagneticField /><div className="hero-glow" /></div>
      <div className="hero-inner">
        <Reveal>
          <div className="orb" aria-hidden="true">
            <span className="orb-ring r1" /><span className="orb-ring r2" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={88} height={88} />
          </div>
        </Reveal>
        <Reveal><span className="chip"><i className="dot" /> Discord management platform</span></Reveal>
        <SplitText as="h1" mode="chars" className="hero-title" text="WELCOME TO VELTRIX" delay={1700} />
        <SplitText as="p" className="hero-sub" text="The Ultimate Discord Server Management Experience." delay={2200} />
        <Reveal delay={2500}>
          <p className="hero-desc">
            One powerful bot. Complete server control. Experience next-generation moderation, advanced security,
            intelligent automation and powerful management tools — all in one place.
          </p>
        </Reveal>
        <Reveal delay={2700}>
          <div className="hero-cta">
            <Link href="/dashboard" className="btn btn-primary">Go to Dashboard <Icon name="arrow" size={18} /></Link>
            <a href={INVITE_URL} className="btn btn-ghost" target="_blank" rel="noopener noreferrer">Invite Veltrix</a>
            <a href="/api/auth/login" className="btn btn-ghost">Sign Up with Discord</a>
          </div>
        </Reveal>
        <Reveal delay={2800}><p className="gesture-hint"><span className="hint-touch">Tap, swipe or draw a circle on the screen</span><span className="hint-mouse">Move your cursor through the field</span></p></Reveal>
        <Reveal delay={2900} className="hero-banner-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="hero-banner" src="/banner.jpg" alt="Veltrix — a multipurpose bot" width={1079} height={374} />
        </Reveal>
      </div>
    </section>
  );
}

export function Features() {
  return (
    <section className="section" id="features">
      <div className="section-head">
        <span className="eyebrow">Features</span>
        <SplitText as="h2" text="Everything your server needs" />
        <p>Ten core systems, built to work together.</p>
      </div>
      <div className="grid">
        {FEATURES.map((f, i) => (
          <Reveal key={f.title} delay={(i % 5) * 70}>
            <article className="card feature">
              <div className="icon-box"><Icon name={f.icon} /></div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function Security() {
  const items = [
    ['Anti-Nuke protection', 'Mass deletions, bans and kicks trigger an instant response and automatic recovery of deleted channels and roles.'],
    ['Anti-Raid systems', 'Join-flood and suspicious-account detection with an owner-only emergency lockdown.'],
    ['Anti-Spam protection', 'Rate-based spam and mention-flood detection with configurable thresholds.'],
    ['Suspicious activity detection', 'Dangerous permission grants and unauthorised bots are blocked and reported to the owner.'],
    ['Automated moderation', 'Invite and word filters with exemptions for trusted roles.'],
    ['Configurable security', 'Thresholds and punishments are set per server; the server owner controls the trusted whitelist.'],
  ];
  return (
    <section className="section" id="security">
      <div className="section-head">
        <span className="eyebrow">Security</span>
        <SplitText as="h2" text="YOUR SERVER. YOUR CONTROL. YOUR SECURITY." />
      </div>
      <div className="grid grid-3">
        {items.map(([t, d], i) => (
          <Reveal key={t} delay={(i % 3) * 80}>
            <article className="card security">
              <Icon name="shield" size={20} />
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function DashboardPromo() {
  return (
    <section className="section" id="dashboard-promo">
      <Reveal curtain>
        <div className="promo">
          <div className="promo-copy">
            <span className="eyebrow">Dashboard</span>
            <SplitText as="h2" text="CONTROL EVERYTHING FROM ONE PLACE." />
            <p>Connect your Discord server and manage your entire server infrastructure through the Veltrix dashboard.</p>
            <p className="promo-status">
              Live now: Discord login and server selection. More configuration modules are being rolled out step by step.
            </p>
            <Link href="/dashboard" className="btn btn-primary">OPEN DASHBOARD <Icon name="arrow" size={18} /></Link>
          </div>
          <div className="promo-art" aria-hidden="true">
            <div className="mock-side">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
            <div className="mock-main">
              <div className="mock-row"><i /><i /><i /></div>
              <div className="mock-chart"><b /><b /><b /><b /><b /><b /><b /></div>
              <div className="mock-row"><i /><i /></div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Docs() {
  return (
    <section className="section slim" id="docs">
      <Reveal>
        <div className="card docs">
          <Icon name="logs" />
          <div>
            <h3>Documentation</h3>
            <p>The full command and setup guide is coming soon. Until then, run <code>/help</code> in any server with Veltrix.</p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

const TICKER = ['Moderation', 'Anti-Nuke', 'Anti-Raid', 'Auto Moderation', 'Tickets', 'Transcripts', 'Embed Builder', 'Logging', 'Analytics', 'Prefix & Slash', 'Role Guard', 'Server Recovery'];

export function Marquee() {
  const row = TICKER.map((t) => <span key={t}><i />{t}</span>);
  return <div className="marquee" aria-hidden="true"><div className="marquee-track">{row}{row}</div></div>;
}

export function StatsBand() {
  const stats = [[66, '', 'Commands'], [11, '', 'Dashboard modules'], [10, '', 'Log categories'], [24, '/7', 'Protection']] as const;
  return (
    <section className="stats-band">
      {stats.map(([n, suf, label]) => (
        <Reveal key={label}><div className="card stat-big"><strong><CountUp to={n} suffix={suf} /></strong><span>{label}</span></div></Reveal>
      ))}
    </section>
  );
}

const UPDATES = [
  { tag: 'NEW', title: 'Dashboard setup panels', date: 'December 2026', points: ['Set up Logging, Auto Moderation, Anti-Nuke, Security and Server settings from the dashboard.', 'Enable or disable commands per server, and see real analytics.', 'Every save is confirmed by the bot before the page says it worked.', 'Smoother animations on phones, with touch effects for tap, swipe and circle gestures.'] },
  { tag: 'UPDATE', title: 'Tickets and Embed Builder on the web', date: 'December 2026', points: ['Create, edit and delete ticket panels with dropdown or buttons.', 'Embed builder with live preview, dropdown/button embeds and saved drafts.'] },
  { tag: 'BOT', title: 'Prefix commands, logs and stats', date: 'December 2026', points: ['Every command works with the prefix; moderators can also use no-prefix mode.', '/autosetuplog builds the Server Logs category; stats now include voice time.', 'Safer anti-nuke: role-grant guard, mass-kick detection and automatic recovery.'] },
  { tag: 'LAUNCH', title: 'Website and Discord login', date: 'December 2026', points: ['Home page, Discord OAuth login and server picker.', 'Terms and Privacy pages.'] },
];

export function Updates() {
  return (
    <section className="section" id="updates">
      <div className="section-head">
        <span className="eyebrow">Website updates</span>
        <SplitText as="h2" text="What's new in Veltrix" />
        <p>Latest changes to the bot and the dashboard.</p>
      </div>
      <ol className="timeline">
        {UPDATES.map((u, i) => (
          <Reveal key={u.title} delay={i * 80}>
            <li className="card tl-item">
              <div className="tl-head"><span className={`tl-tag ${u.tag === 'NEW' ? 'hot' : ''}`}>{u.tag}</span><h3>{u.title}</h3><time>{u.date}</time></div>
              <ul>{u.points.map((p) => <li key={p}>{p}</li>)}</ul>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
