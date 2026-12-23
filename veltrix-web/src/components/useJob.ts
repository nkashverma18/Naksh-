'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type JobUi =
  | { state: 'idle' }
  | { state: 'sending' }
  | { state: 'waiting' }
  | { state: 'done'; result: Record<string, unknown> }
  | { state: 'failed'; message: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends a change to the bot and follows it. "done" is only reported after the BOT confirmed it,
 * so the dashboard never claims success for something that did not actually happen.
 */
export function useJob(guildId: string) {
  const [ui, setUi] = useState<JobUi>({ state: 'idle' });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const set = (v: JobUi) => { if (alive.current) setUi(v); };

  const run = useCallback(async (type: string, payload: unknown): Promise<Record<string, unknown> | null> => {
    set({ state: 'sending' });
    let res: Response;
    try {
      res = await fetch(`/api/guilds/${guildId}/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, payload }) });
    } catch { set({ state: 'failed', message: 'Network error. Check your connection and try again.' }); return null; }
    const j = (await res.json().catch(() => ({}))) as { jobId?: number; error?: string };
    if (!res.ok || !j.jobId) { set({ state: 'failed', message: j.error ?? 'The request was rejected.' }); return null; }

    set({ state: 'waiting' });
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline && alive.current) {
      await sleep(1500);
      try {
        const r = await fetch(`/api/guilds/${guildId}/jobs/${j.jobId}`, { cache: 'no-store' });
        const s = (await r.json()) as { status?: string; result?: Record<string, unknown> };
        if (s.status === 'done') { set({ state: 'done', result: s.result ?? {} }); return s.result ?? {}; }
        if (s.status === 'failed') { set({ state: 'failed', message: String(s.result?.error ?? 'The bot could not complete this.') }); return null; }
      } catch { /* keep polling */ }
    }
    set({ state: 'failed', message: 'The bot did not answer in time. Make sure it is online; the request is skipped if the bot stays offline for 10 minutes.' });
    return null;
  }, [guildId]);

  return { ui, run, reset: () => set({ state: 'idle' }) };
}
