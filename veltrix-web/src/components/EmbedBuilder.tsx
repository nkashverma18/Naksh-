'use client';
import { useEffect, useState } from 'react';
import type { Opt } from './TicketManager';
import { EmbedPreview, type EmbedState, type ItemState } from './EmbedPreview';
import { JobStatus } from './JobStatus';
import { useJob } from './useJob';

const BLANK: EmbedState = { title: '', description: '', color: '#8b5cf6', authorName: '', authorIcon: '', footerText: '', footerIcon: '', thumbnail: '', image: '', timestamp: false, fields: [] };
const BLANK_ITEM: ItemState = { label: '', emoji: '', url: '', responseTitle: '', responseDescription: '' };
interface Draft { id: number; name: string; data: { embed?: Partial<EmbedState>; mode?: 'dropdown' | 'buttons'; items?: Partial<ItemState>[] } | null }

export function EmbedBuilder({ guildId, channels, botOnline, cloudReady }: { guildId: string; channels: Opt[]; botOnline: boolean; cloudReady: boolean }) {
  const [embed, setEmbed] = useState<EmbedState>(BLANK);
  const [mode, setMode] = useState<'dropdown' | 'buttons'>('dropdown');
  const [items, setItems] = useState<ItemState[]>([]);
  const [channelId, setChannelId] = useState(channels[0]?.id ?? '');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftName, setDraftName] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const { ui, run, reset } = useJob(guildId);
  const busy = ui.state === 'sending' || ui.state === 'waiting';

  const loadDrafts = () => fetch(`/api/guilds/${guildId}/drafts`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setDrafts(j.drafts ?? [])).catch(() => undefined);
  useEffect(() => { if (cloudReady) void loadDrafts(); }, [guildId, cloudReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<EmbedState>) => setEmbed((e) => ({ ...e, ...p }));
  const setItem = (i: number, p: Partial<ItemState>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const max = mode === 'dropdown' ? 25 : 10;

  function resetAll() { setEmbed(BLANK); setItems([]); setMode('dropdown'); reset(); setNote(null); }

  async function save() {
    setNote(null);
    const res = await fetch(`/api/guilds/${guildId}/drafts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: draftName, data: { embed, mode, items } }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) { setNote({ ok: true, text: 'Saved.' }); setDraftName(''); void loadDrafts(); } else setNote({ ok: false, text: j.error ?? 'Could not save.' });
  }
  const load = (d: Draft) => {
    if (!d.data) return;
    setEmbed({ ...BLANK, ...d.data.embed, fields: d.data.embed?.fields ?? [] });
    setMode(d.data.mode === 'buttons' ? 'buttons' : 'dropdown');
    setItems((d.data.items ?? []).map((i) => ({ ...BLANK_ITEM, ...i })));
    reset(); setNote({ ok: true, text: `Loaded “${d.name}”.` });
  };
  async function removeDraft(id: number) {
    const res = await fetch(`/api/guilds/${guildId}/drafts?id=${id}`, { method: 'DELETE' });
    if (res.ok) void loadDrafts();
  }
  async function send() { await run('embed_send', { channelId, embed, mode, items }); }

  return (
    <div className="builder">
      <p className={`bot-state ${botOnline ? 'on' : 'off'}`}>{botOnline ? 'Bot online' : 'Bot offline — the embed will be sent when the bot is back (requests expire after 10 minutes)'}</p>
      <div className="builder-grid">
        <section className="card pane form">
          <h2>Embed</h2>
          <label>Title<input className="input" maxLength={256} value={embed.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label>Description<textarea className="input" rows={5} maxLength={4000} value={embed.description} onChange={(e) => set({ description: e.target.value })} /></label>
          <div className="two">
            <label>Colour<input className="input color" type="color" value={/^#[0-9a-fA-F]{6}$/.test(embed.color) ? embed.color : '#8b5cf6'} onChange={(e) => set({ color: e.target.value })} /></label>
            <label className="check"><input type="checkbox" checked={embed.timestamp} onChange={(e) => set({ timestamp: e.target.checked })} /> Show timestamp</label>
          </div>
          <div className="two">
            <label>Author name<input className="input" maxLength={256} value={embed.authorName} onChange={(e) => set({ authorName: e.target.value })} /></label>
            <label>Author icon link<input className="input" maxLength={500} value={embed.authorIcon} onChange={(e) => set({ authorIcon: e.target.value })} /></label>
          </div>
          <div className="two">
            <label>Footer text<input className="input" maxLength={2048} value={embed.footerText} onChange={(e) => set({ footerText: e.target.value })} /></label>
            <label>Footer icon link<input className="input" maxLength={500} value={embed.footerIcon} onChange={(e) => set({ footerIcon: e.target.value })} /></label>
          </div>
          <div className="two">
            <label>Thumbnail link<input className="input" maxLength={500} value={embed.thumbnail} onChange={(e) => set({ thumbnail: e.target.value })} /></label>
            <label>Large image link<input className="input" maxLength={500} value={embed.image} onChange={(e) => set({ image: e.target.value })} /></label>
          </div>
          <fieldset className="types"><legend>Fields ({embed.fields.length}/25)</legend>
            {embed.fields.map((f, i) => (
              <div className="type-row" key={i}>
                <input className="input" maxLength={256} placeholder="Name" value={f.name} onChange={(e) => set({ fields: embed.fields.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label="Field name" />
                <input className="input" maxLength={1024} placeholder="Text" value={f.value} onChange={(e) => set({ fields: embed.fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} aria-label="Field text" />
                <label className="check"><input type="checkbox" checked={f.inline} onChange={(e) => set({ fields: embed.fields.map((x, j) => (j === i ? { ...x, inline: e.target.checked } : x)) })} /> inline</label>
                <button className="btn btn-ghost btn-sm" onClick={() => set({ fields: embed.fields.filter((_, j) => j !== i) })} aria-label="Remove field">✕</button>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" disabled={embed.fields.length >= 25} onClick={() => set({ fields: [...embed.fields, { name: '', value: '', inline: false }] })}>Add field</button>
          </fieldset>

          <fieldset className="types"><legend>Dropdown / buttons ({items.length}/{max})</legend>
            <label>Style
              <select className="input" value={mode} onChange={(e) => { const m = e.target.value as 'dropdown' | 'buttons'; if (items.length > (m === 'dropdown' ? 25 : 10)) return; setMode(m); if (m === 'dropdown') setItems((xs) => xs.map((x) => ({ ...x, url: '' }))); }}>
                <option value="dropdown">Dropdown menu</option><option value="buttons">Buttons</option>
              </select>
            </label>
            <p className="muted small">Each option shows its own embed (privately) when a member clicks it{mode === 'buttons' ? ', or opens a link if you add one' : ''}.</p>
            {items.map((it, i) => (
              <div className="item-box" key={i}>
                <div className="type-row">
                  <input className="input emoji" maxLength={8} placeholder="✨" value={it.emoji} onChange={(e) => setItem(i, { emoji: e.target.value })} aria-label="Emoji" />
                  <input className="input" maxLength={80} placeholder="Label" value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} aria-label="Label" />
                  <button className="btn btn-ghost btn-sm" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove item">✕</button>
                </div>
                <input className="input" maxLength={256} placeholder="Embed title shown when clicked" value={it.responseTitle} onChange={(e) => setItem(i, { responseTitle: e.target.value })} />
                <textarea className="input" rows={3} maxLength={2000} placeholder="Embed text shown when clicked" value={it.responseDescription} onChange={(e) => setItem(i, { responseDescription: e.target.value })} />
                {mode === 'buttons' && <input className="input" maxLength={500} placeholder="OR a link (makes it a link button)" value={it.url} onChange={(e) => setItem(i, { url: e.target.value })} />}
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" disabled={items.length >= max} onClick={() => setItems([...items, { ...BLANK_ITEM }])}>Add {mode === 'dropdown' ? 'option' : 'button'}</button>
          </fieldset>
        </section>

        <aside className="builder-side">
          <section className="card pane">
            <h2>Live preview</h2>
            <EmbedPreview embed={embed} mode={mode} items={items} />
          </section>
          <section className="card pane form">
            <label>Send to channel
              <select className="input" value={channelId} onChange={(e) => setChannelId(e.target.value)}>
                <option value="">Choose a channel…</option>{channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
              </select>
            </label>
            <div className="row end">
              <button className="btn btn-ghost" onClick={resetAll} disabled={busy}>Reset</button>
              <button className="btn btn-primary" onClick={send} disabled={busy || !channelId}>{busy ? 'Working…' : 'Send embed'}</button>
            </div>
            <JobStatus ui={ui} doneText="The bot confirmed the embed was sent." />
          </section>
          <section className="card pane form">
            <h2>Saved embeds</h2>
            {!cloudReady && <p className="muted small">Saving needs the dashboard database.</p>}
            <div className="row"><input className="input" maxLength={60} placeholder="Name this embed" value={draftName} onChange={(e) => setDraftName(e.target.value)} /><button className="btn btn-ghost btn-sm" onClick={save} disabled={!cloudReady || !draftName.trim()}>Save</button></div>
            {note && <p className={`status ${note.ok ? 'status-ok' : 'status-fail'}`}>{note.text}</p>}
            <ul className="plain-list">
              {drafts.map((d) => (<li key={d.id}><strong>{d.name}</strong><div className="row"><button className="btn btn-ghost btn-sm" onClick={() => load(d)}>Load</button><button className="btn btn-ghost btn-sm" onClick={() => removeDraft(d.id)}>Delete</button></div></li>))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
