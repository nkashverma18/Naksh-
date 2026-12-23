import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { avatarUrl } from '@/lib/discord';

export const dynamic = 'force-dynamic';

/** Public profile fields only. The access token never leaves the server. */
export function GET() {
  const s = getSession();
  if (!s) return NextResponse.json({ user: null }, { headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(
    { user: { id: s.id, name: s.globalName || s.username, avatar: avatarUrl(s, 64) } },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
