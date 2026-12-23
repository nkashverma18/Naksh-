'use client';
import { useEffect, useState } from 'react';

interface Me { id: string; name: string; avatar: string }

/** Shows "Log in" or the user's avatar. Fetched client-side so the home page can stay static and fast. */
export function AuthButton({ compact = false }: { compact?: boolean }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetch('/api/me', { cache: 'no-store' }).then((r) => r.json()).then((j) => alive && setMe(j.user ?? null)).catch(() => alive && setMe(null));
    return () => { alive = false; };
  }, []);

  if (me) {
    return (
      <a className="btn btn-ghost btn-sm" href="/dashboard">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="avatar-xs" src={me.avatar} alt="" width={22} height={22} />
        {compact ? 'Dashboard' : me.name}
      </a>
    );
  }
  return <a className="btn btn-primary btn-sm" href="/api/auth/login">Log in with Discord</a>;
}
