'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Icon } from './Icon';
import { SECTIONS } from '@/lib/sections';

export function Sidebar({ guildId, guildName, iconUrl }: { guildId: string; guildName: string; iconUrl: string | null }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const active = (id: string) => (id === 'overview' ? path === `/dashboard/${guildId}` : path === `/dashboard/${guildId}/${id}`);

  return (
    <>
      <button className="side-toggle" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /> {guildName}</button>
      {open && <div className="side-backdrop" onClick={() => setOpen(false)} />}
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="side-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {iconUrl ? <img src={iconUrl} alt="" width={36} height={36} className="guild-icon" /> : <span className="guild-icon fallback">{guildName.slice(0, 1)}</span>}
          <div><strong>{guildName}</strong><Link href="/dashboard" className="side-switch">Switch server</Link></div>
          <button className="side-close" onClick={() => setOpen(false)} aria-label="Close navigation"><Icon name="close" /></button>
        </div>
        <nav aria-label="Dashboard">
          {SECTIONS.map((s) => (
            <Link key={s.id} href={s.id === 'overview' ? `/dashboard/${guildId}` : `/dashboard/${guildId}/${s.id}`} className={active(s.id) ? 'active' : ''} onClick={() => setOpen(false)}>
              <Icon name={s.icon} size={18} /> {s.label}
            </Link>
          ))}
        </nav>
      </aside>
    </>
  );
}
