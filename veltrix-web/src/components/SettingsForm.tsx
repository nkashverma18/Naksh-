'use client';
import { useMemo, useState } from 'react';
import type { Field, SectionDef } from '@/lib/settingsSchema';
import { JobStatus } from './JobStatus';
import type { Opt } from './TicketManager';
import { useJob } from './useJob';

type Values = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Generic setup panel built from the section schema. "Save" sends only what changed; the page
 * reports success only after the bot confirmed it applied the settings.
 */
export function SettingsForm({ guildId, def, initial, textChannels, roles, botOnline, onlyKeys }: {
  guildId: string; def: SectionDef; initial: Values; textChannels: Opt[]; roles: Opt[]; botOnline: boolean; onlyKeys?: string[];
}) {
  const [baseline, setBaseline] = useState<Values>(initial);
  const [values, setValues] = useState<Values>(initial);
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(initial).filter(([, v]) => Array.isArray(v) && v.every((x) => typeof x === 'string')).map(([k, v]) => [k, (v as string[]).join('\n')])));
  const { ui, run, reset } = useJob(guildId);
  const busy = ui.state === 'sending' || ui.state === 'waiting';

  const keys = useMemo(() => def.groups.flatMap((g) => g.fields).filter((f) => !onlyKeys || onlyKeys.includes(f.key)).map((f) => f.key), [def, onlyKeys]);
  const changed = useMemo(() => Object.fromEntries(keys.filter((k) => !same(values[k], baseline[k])).map((k) => [k, values[k]])), [keys, values, baseline]);
  const dirty = Object.keys(changed).length > 0;
  const set = (k: string, v: unknown) => { setValues((x) => ({ ...x, [k]: v })); if (ui.state !== 'idle') reset(); };

  async function save() {
    const result = await run('settings_update', { section: def.id, values: def.id === 'logging' ? { channels: changed } : changed });
    if (result) setBaseline((b) => ({ ...b, ...changed }));
  }
  function discard() { setValues(baseline); setTexts(Object.fromEntries(Object.entries(baseline).filter(([, v]) => Array.isArray(v) && v.every((x) => typeof x === 'string')).map(([k, v]) => [k, (v as string[]).join('\n')]))); reset(); }

  const control = (f: Field) => {
    const v = values[f.key];
    switch (f.type) {
      case 'bool': return <input className="switch" type="checkbox" role="switch" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} aria-label={f.label} />;
      case 'int': return (
        <>
          <input type="range" min={f.min} max={f.max} value={Number(v ?? f.min)} onChange={(e) => set(f.key, Number(e.target.value))} aria-label={f.label} />
          <input className="input" type="number" min={f.min} max={f.max} value={Number(v ?? f.min)} onChange={(e) => set(f.key, Math.min(f.max, Math.max(f.min, Math.round(Number(e.target.value) || f.min))))} />{f.unit && <span className="muted small">{f.unit}</span>}
        </>
      );
      case 'enum': return <select className="input" style={{ width: 'auto', minWidth: 150 }} value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} aria-label={f.label}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
      case 'channel': return <select className="input" style={{ width: 'auto', minWidth: 170 }} value={typeof v === 'string' ? v : ''} onChange={(e) => set(f.key, e.target.value || null)} aria-label={f.label}><option value="">Off (no channel)</option>{textChannels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}</select>;
      case 'text': return <input className="input" style={{ width: 90 }} maxLength={f.max} value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} aria-label={f.label} />;
      default: return null;
    }
  };

  const wide = (f: Field) => {
    const v = (values[f.key] as string[] | undefined) ?? [];
    if (f.type === 'words') return <textarea className="input" rows={5} value={texts[f.key] ?? ''} onChange={(e) => { setTexts({ ...texts, [f.key]: e.target.value }); set(f.key, [...new Set(e.target.value.split('\n').map((w) => w.trim().toLowerCase()).filter(Boolean))].slice(0, f.max)); }} placeholder="one word or phrase per line" />;
    if (f.type === 'channels' || f.type === 'roles') {
      const list = f.type === 'channels' ? textChannels : roles;
      return (
        <div className="scroll-box">
          {list.length === 0 && <span className="muted small">Nothing to choose from.</span>}
          {list.map((o) => { const on = v.includes(o.id); return <label key={o.id} className={`chip-opt ${on ? 'on' : ''}`}><input type="checkbox" checked={on} disabled={!on && v.length >= f.max} onChange={() => set(f.key, on ? v.filter((x) => x !== o.id) : [...v, o.id])} />{f.type === 'channels' ? '#' : '@'}{o.name}</label>; })}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="manager">
      <p className={`bot-state ${botOnline ? 'on' : 'off'}`}>{botOnline ? 'Bot online' : 'Bot offline — changes wait until it is back (requests expire after 10 minutes)'}</p>
      {def.groups.map((g) => {
        const fields = g.fields.filter((f) => !onlyKeys || onlyKeys.includes(f.key));
        if (fields.length === 0) return null;
        return (
          <section className="card pane" key={g.title}>
            <h2>{g.title}</h2>
            {fields.map((f) => (
              <div key={f.key} className={`setting ${f.type === 'words' || f.type === 'channels' || f.type === 'roles' ? 'stack' : ''}`}>
                <div className="meta"><strong>{f.label}</strong><span>{f.help}</span></div>
                {f.type === 'words' || f.type === 'channels' || f.type === 'roles' ? wide(f) : <div className="ctl">{control(f)}</div>}
              </div>
            ))}
          </section>
        );
      })}
      <div className="savebar">
        <span className="dirty">{dirty ? `${Object.keys(changed).length} unsaved change${Object.keys(changed).length === 1 ? '' : 's'}` : 'All changes saved'}</span>
        <div className="row"><button className="btn btn-ghost btn-sm" onClick={discard} disabled={!dirty || busy}>Reset</button><button className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || busy}>{busy ? 'Working…' : 'Save changes'}</button></div>
      </div>
      <JobStatus ui={ui} doneText="The bot confirmed your settings are saved." />
    </div>
  );
}
