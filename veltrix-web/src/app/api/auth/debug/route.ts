import { NextRequest, NextResponse } from 'next/server';
import { config } from '@/lib/env';
import { STATE_COOKIE } from '@/lib/session';
import { requestHost } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * Login diagnostics: open /api/auth/debug on the live site. Shows the exact Redirect URL the app
 * sends to Discord and whether the secrets exist. It never prints a secret value.
 */
export function GET(req: NextRequest) {
  let redirectUri: string | null = null;
  try { redirectUri = config.redirectUri(); } catch { /* not configured */ }
  const host = requestHost(req);
  const flag = (f: () => unknown) => { try { f(); return true; } catch { return false; } };
  return NextResponse.json({
    youAreOnHost: host,
    redirectUriUsedForLogin: redirectUri,
    redirectUriSource: config.redirectUriSource(),
    hostMatchesRedirectUri: redirectUri ? new URL(redirectUri).host === host : false,
    addThisExactUrlInDiscordPortal: redirectUri,
    clientIdSet: flag(config.clientId),
    clientSecretSet: flag(config.clientSecret),
    sessionSecretOk: flag(config.sessionSecret),
    botTokenSet: Boolean(config.botToken()),
    loginCookiePresentRightNow: Boolean(req.cookies.get(STATE_COOKIE)),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
