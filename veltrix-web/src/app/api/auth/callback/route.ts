import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode, fetchUser } from '@/lib/discord';
import { clientIp } from '@/lib/http';
import { rateLimit } from '@/lib/rateLimit';
import { SESSION_COOKIE, SESSION_MAX_AGE_S, STATE_COOKIE, cookieOptions, safeEqual, seal } from '@/lib/session';

export const dynamic = 'force-dynamic';

function back(req: NextRequest, error?: string): NextResponse {
  const url = new URL(error ? `/dashboard?error=${error}` : '/dashboard', req.nextUrl.origin);
  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, '', { ...cookieOptions(0) });
  return res;
}

export async function GET(req: NextRequest) {
  if (!rateLimit(`cb:${clientIp(req)}`, 20, 60_000)) return new NextResponse('Too many attempts.', { status: 429 });

  const params = req.nextUrl.searchParams;
  if (params.get('error')) return back(req, 'cancelled'); // user pressed "Cancel" on Discord

  const code = params.get('code');
  const state = params.get('state');
  const expected = req.cookies.get(STATE_COOKIE)?.value;
  // OAuth "state" ties this callback to the browser that started the login (CSRF protection).
  if (!expected) return back(req, 'no_state'); // browser did not send the login cookie back
  if (!code || !state || !safeEqual(state, expected)) return back(req, 'invalid_state');

  try {
    const token = await exchangeCode(code);
    const user = await fetchUser(token.access_token);
    const lifetime = Math.min(SESSION_MAX_AGE_S, token.expires_in);
    const cookie = seal({
      id: user.id,
      username: user.username,
      globalName: user.global_name,
      avatar: user.avatar,
      accessToken: token.access_token,
      exp: Date.now() + lifetime * 1000,
    });
    const res = back(req);
    res.cookies.set(SESSION_COOKIE, cookie, cookieOptions(lifetime));
    return res;
  } catch (err) {
    console.error('[auth] callback failed:', err instanceof Error ? err.message : 'unknown');
    return back(req, 'auth_failed');
  }
}
