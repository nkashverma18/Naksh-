import { NextRequest, NextResponse } from 'next/server';
import { checkGuildAccess } from '@/lib/auth';
import { cloudConfigured, countOpenJobs, createJob, getCommandList } from '@/lib/cloud';
import { guildMeta } from '@/lib/discord';
import { isSameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rateLimit';
import { validateEmbedSend, validateSettings, validateTicketDelete, validateTicketPublish } from '@/lib/validate';

export const dynamic = 'force-dynamic';
const MAX_BODY = 80_000;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Queues a change for the bot. Nothing is "saved" until the bot reports back (see GET .../jobs/[jobId]). */
export async function POST(req: NextRequest, { params }: { params: { guildId: string } }) {
  if (!isSameOrigin(req)) return json({ error: 'Forbidden' }, 403);
  const access = await checkGuildAccess(params.guildId); // verified against Discord, server-side
  if (!access) return json({ error: 'You do not have access to this server.' }, 403);
  if (!cloudConfigured()) return json({ error: 'The dashboard database is not configured yet.' }, 503);
  if (!rateLimit(`job:${access.session.id}`, 12, 60_000)) return json({ error: 'Too many requests. Please wait a minute.' }, 429);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'Request is too large.' }, 413);
  let body: { type?: string; payload?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: 'Malformed request.' }, 400); }

  const meta = await guildMeta(params.guildId);
  if (!meta) return json({ error: 'Could not load this server from Discord. Is the bot token configured and the bot in the server?' }, 502);

  const v =
    body.type === 'ticket_panel_publish' ? validateTicketPublish(body.payload, meta)
    : body.type === 'ticket_panel_delete' ? validateTicketDelete(body.payload)
    : body.type === 'embed_send' ? validateEmbedSend(body.payload, meta)
    : body.type === 'settings_update' ? validateSettings(body.payload, meta, (await getCommandList().catch(() => [])).map((c) => c.name))
    : null;
  if (!v) return json({ error: 'Unknown request type.' }, 400);
  if (!v.ok) return json({ error: v.error }, 400);

  try {
    if ((await countOpenJobs(params.guildId)) >= 5) return json({ error: 'The bot is still working on earlier requests. Try again in a moment.' }, 429);
    const jobId = await createJob(params.guildId, body.type as string, v.value, access.session.id);
    return json({ jobId });
  } catch {
    return json({ error: 'Could not reach the dashboard database.' }, 502);
  }
}
