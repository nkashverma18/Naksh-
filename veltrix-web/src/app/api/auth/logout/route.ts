import { NextRequest, NextResponse } from 'next/server';
import { isSameOrigin } from '@/lib/http';
import { SESSION_COOKIE, cookieOptions } from '@/lib/session';

export const dynamic = 'force-dynamic';

export function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const res = NextResponse.redirect(new URL('/', req.nextUrl.origin), 303);
  res.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
  return res;
}
