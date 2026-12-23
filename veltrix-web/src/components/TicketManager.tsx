'use client';
import { useState } from 'react';
import { JobStatus } from './JobStatus';
import { useJob } from './useJob';

export interface Opt { id: string; name: string }
export interface PanelView {
  id: number; channelId: string; title: string; description: string; style: 'dropdown' | 'buttons';
  roleIds: string[]; parentId: string | null; transcriptId: string | null; types: Array<{ emoji: string; name: string; description: string }>;
}
interface Draft {
  panelId?: number; channelId: string; parentId: string; transcriptId: string; roleIds: string[]; style: 'dropdown' | 'buttons';
  title: string; description: string; types: Array<{ emoji: string; name: string; description: string }>;
}

const blank = (channelId: string): Draft => ({
  channelId, parentId: '', transcriptId: '', roleIds: [], style: 'dropdown', title: 'Support Tickets',
  description: 'Need help? Choose a category below and a private ticket will be opened for you and our staff.',
  types: [{ emoji: '🎫', name: 'Support', description: 'Get help from our staff' }, { emoji: '🚨', name: 'Report', description: 'Report a member or a problem' }],
});

export function TicketManager({ guildId, textChannels, categories, roles, initialPanels, botOnline }: {
  guildId: string; textChannels: Opt[]; categories: Opt[]; roles: Opt[]; initialPanels: PanelView[]; botOnline: boolean;
}) {
  const [panels, setPanels] = useState<PanelView[]>(initialPanels);
  const [draft, setDraft] = useState<Draft | null>(null);
  const { ui, run, reset } = useJob(guildId);
  const busy = ui.state === 'sending' || ui.state === 'waiting';
  const name = (list: Opt[], id: string | null) => (id ? list.find((o) => o.id === id)?.name ?? 'unknown' : '—');

  const edit = (p: PanelView) => { reset(); setDraft({ panelId: p.id, channelId: p.channelId, parentId: p.parentId ?? '', transcriptId: p.transcriptId ?? '', roleIds: p.roleIds, style: p.style, title: p.title, description: p.description, types: p.types.map((t) => ({ ...t })) }); };
  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setType = (i: number, p: Partial<Draft['types'][number]>) => setDraft((d) => d && { ...d, types: d.types.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  async function publish() {
    if (!draft) return;
    const result = await run('ticket_panel_publish', { ...draft, parentId: draft.parentId || undefined, transcriptId: draft.transcriptId || undefined });
    if (result && typeof result.panelId === 'number') {
      const view: PanelView = { id: result.panelId, channelId: draft.channelId, title: draft.title, description: draft.description, style: draft.style, roleIds: draft.roleIds, parentId: draft.parentId || null, transcriptId: draft.transcriptId || null, types: draft.types };
      setPanels((ps) => (ps.some((p) => p.id === view.id) ? ps.map((p) => (p.id === view.id ? view : p)) : [...ps, view]));
      setDraft({ ...draft, panelId: result.panelId });
    }
  }

  async function remove(id: number) {
    if (!window.confirm('Delete this panel and its message? Open tickets stay open.')) return;
    const result = await run('ticket_panel_delete', { panelId: id });
    if (result) { setPanels((ps) => ps.filter((p) => p.id !== id)); if (draft?.panelId === id) setDraft(null); }
  }

  return (
    <div className="manager">
      <p className={`bot-state ${botOnline ? 'on' : 'off'}`}>{botOnline ? 'Bot online' : 'Bot offline — changes will wait until it is back (requests expire after 10 minutes)'}</p>

      <section className="card pane">
        <div className="pane-head"><h2>Ticket panels</h2><button className="btn btn-primary btn-sm" onClick={() => { reset(); setDraft(blank(textChannels[0]?.id ?? '')); }}>Create panel</button></div>
        {panels.length === 0 && <p className="muted">No panels yet. Panels you create here or with <code>/ticket-setup</code> appear in this list (the bot syncs them about once a minute).</p>}
        <ul className="plain-list">
          {panels.map((p) => (
            <li key={p.id}>
              <div><strong>#{p.id} {p.title}</strong><span className="muted small">{p.style} · {p.types.length} types · in #{name(textChannels, p.channelId)}</span></div>
              <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => edit(p)} disabled={busy}>Edit</button><button className="btn btn-ghost btn-sm" onClick={() => remove(p.id)} disabled={busy}>Delete</button></div>
            </li>
          ))}
        </ul>
        {!draft && <JobStatus ui={ui} doneText="Done." />}
      </section>

      {draft && (
        <section className="card pane">
          <h2>{draft.panelId ? `Edit panel #${draft.panelId}` : 'Create panel'}</h2>
          <div className="form">
            <label>Panel style
              <select className="input" value={draft.style} onChange={(e) => patch({ style: e.target.value as Draft['style'] })}>
                <option value="dropdown">Dropdown menu</option><option value="buttons">Buttons</option>
              </select>
            </label>
            <label>Panel title<input className="input" maxLength={256} value={draft.title} onChange={(e) => patch({ title: e.target.value })} /></label>
            <label>Panel description<textarea className="input" rows={4} maxLength={2000} value={draft.description} onChange={(e) => patch({ description: e.target.value })} /></label>
            <label>Panel channel (where the panel is posted)
              <select className="input" value={draft.channelId} onChange={(e) => patch({ channelId: e.target.value })}>
                <option value="">Choose a channel…</option>{textChannels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
              </select>
            </label>
            <label>Ticket category (tickets are created here)
              <select className="input" value={draft.parentId} onChange={(e) => patch({ parentId: e.target.value })}>
                <option value="">Automatic (“Tickets” category)</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Transcript channel (saved when a ticket closes)
              <select className="input" value={draft.transcriptId} onChange={(e) => patch({ transcriptId: e.target.value })}>
                <option value="">Default from logs (run ?autosetuplog)</option>{textChannels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
              </select>
            </label>
            <fieldset className="chips"><legend>Support roles (pinged in new tickets, max 5)</legend>
              {roles.map((r) => {
                const on = draft.roleIds.includes(r.id);
                return <label key={r.id} className={`chip-opt ${on ? 'on' : ''}`}><input type="checkbox" checked={on} disabled={!on && draft.roleIds.length >= 5} onChange={() => patch({ roleIds: on ? draft.roleIds.filter((x) => x !== r.id) : [...draft.roleIds, r.id] })} />@{r.name}</label>;
              })}
            </fieldset>
            <fieldset className="types"><legend>Ticket types ({draft.types.length}/10)</legend>
              {draft.types.map((t, i) => (
                <div className="type-row" key={i}>
                  <input className="input emoji" maxLength={8} placeholder="🎫" value={t.emoji} onChange={(e) => setType(i, { emoji: e.target.value })} aria-label="Emoji" />
                  <input className="input" maxLength={80} placeholder="Name" value={t.name} onChange={(e) => setType(i, { name: e.target.value })} aria-label="Type name" />
                  <input className="input" maxLength={100} placeholder="Short description" value={t.description} onChange={(e) => setType(i, { description: e.target.value })} aria-label="Type description" />
                  <button className="btn btn-ghost btn-sm" onClick={() => patch({ types: draft.types.filter((_, j) => j !== i) })} disabled={draft.types.length <= 1} aria-label="Remove type">✕</button>
                </div>
              ))}
              <button className="btn btn-ghost btn-sm" onClick={() => patch({ types: [...draft.types, { emoji: '', name: '', description: '' }] })} disabled={draft.types.length >= 10}>Add type</button>
            </fieldset>
          </div>
          <div className="row end">
            <button className="btn btn-ghost" onClick={() => { setDraft(null); reset(); }} disabled={busy}>Close</button>
            <button className="btn btn-primary" onClick={publish} disabled={busy || !draft.channelId || draft.types.some((t) => !t.name.trim())}>{busy ? 'Working…' : draft.panelId ? 'Update panel' : 'Publish panel'}</button>
          </div>
          <JobStatus ui={ui} doneText="The bot confirmed the panel is live." />
        </section>
      )}
    </div>
  );
}
