import { NextResponse } from 'next/server';
import { checkGuildAccess } from '@/lib/auth';
import { cloudConfigured, getJob } from '@/lib/cloud';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, { params }: { params: { guildId: string; jobId: string } }) {
  const access = await checkGuildAccess(params.guildId);
  if (!access) return json({ error: 'Forbidden' }, 403);
  const id = Number(params.jobId);
  if (!Number.isInteger(id) || !cloudConfigured()) return json({ error: 'Not found' }, 404);
  try {
    const job = await getJob(id);
    // A job is only visible inside the server it belongs to.
    if (!job || job.guildId !== params.guildId) return json({ error: 'Not found' }, 404);
    return json({ status: job.status, result: job.result });
  } catch {
    return json({ error: 'Could not reach the dashboard database.' }, 502);
  }
}
