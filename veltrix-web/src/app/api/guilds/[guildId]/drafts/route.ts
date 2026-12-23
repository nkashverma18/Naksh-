import { NextRequest, NextResponse } from 'next/server';
import { checkGuildAccess } from '@/lib/auth';
import { cloudConfigured, deleteDraft, listDrafts, saveDraft } from '@/lib/cloud';
import { isSameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: NextRequest, { params }: { params: { guildId: string } }) {
  const access = await checkGuildAccess(params.guildId);
  if (!access) return json({ error: 'Forbidden' }, 403);
  if (!cloudConfigured()) return json({ drafts: [] });
  try { return json({ drafts: await listDrafts(params.guildId) }); } catch { return json({ error: 'Database unavailable.' }, 502); }
}

export async function POST(req: NextRequest, { params }: { params: { guildId: string } }) {
  if (!isSameOrigin(req)) return json({ error: 'Forbidden' }, 403);
  const access = await checkGuildAccess(params.guildId);
  if (!access) return json({ error: 'Forbidden' }, 403);
  if (!cloudConfigured()) return json({ error: 'The dashboard database is not configured yet.' }, 503);
  if (!rateLimit(`draft:${access.session.id}`, 20, 60_000)) return json({ error: 'Too many requests.' }, 429);
  const raw = await req.text();
  if (raw.length > 60_000) return json({ error: 'Draft is too large.' }, 413);
  let body: { name?: unknown; data?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: 'Malformed request.' }, 400); }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 60) return json({ error: 'Give the draft a name (1-60 characters).' }, 400);
  if (!body.data || typeof body.data !== 'object') return json({ error: 'Nothing to save.' }, 400);
  try { await saveDraft(params.guildId, name, body.data); return json({ ok: true }); }
  catch (e) { return e instanceof Error && e.message === 'DRAFT_LIMIT' ? json({ error: 'You can keep at most 25 saved embeds.' }, 400) : json({ error: 'Database unavailable.' }, 502); }
}

export async function DELETE(req: NextRequest, { params }: { params: { guildId: string } }) {
  if (!isSameOrigin(req)) return json({ error: 'Forbidden' }, 403);
  const access = await checkGuildAccess(params.guildId);
  if (!access) return json({ error: 'Forbidden' }, 403);
  const id = Number(req.nextUrl.searchParams.get('id'));
  if (!Number.isInteger(id) || !cloudConfigured()) return json({ error: 'Bad request.' }, 400);
  try { await deleteDraft(params.guildId, id); return json({ ok: true }); } catch { return json({ error: 'Database unavailable.' }, 502); }
}
