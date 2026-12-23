import { NextRequest, NextResponse } from 'next/server';
import { buildAuthorizeUrl } from '@/lib/discord';
import { config } from '@/lib/env';
import { clientIp, requestHost } from '@/lib/http';
import { rateLimit } from '@/lib/rateLimit';
import { STATE_COOKIE, cookieOptions, newState } from '@/lib/session';

export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  if (!rateLimit(`login:${clientIp(req)}`, 15, 60_000)) {
    return new NextResponse('Too many attempts. Please wait a minute.', { status: 429 });
  }
  // Cookies belong to one host. Always start the login on the same host Discord will return to,
  // otherwise the state cookie is set on host A and the callback arrives on host B.
  try {
    const canonical = new URL(config.redirectUri());
    const host = requestHost(req);
    if (host && host !== canonical.host && !req.nextUrl.searchParams.has('c')) {
      return NextResponse.redirect(new URL('/api/auth/login?c=1', canonical.origin));
    }
  } catch { /* not configured: handled below */ }

  let url: string;
  const state = newState();
  try {
    url = buildAuthorizeUrl(state);
  } catch {
    return new NextResponse('Discord login is not configured on this server yet.', { status: 503 });
  }
  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, cookieOptions(600));
  return res;
}
