'use client';
import { useMemo, useState } from 'react';
import { JobStatus } from './JobStatus';
import { useJob } from './useJob';

export interface Cmd { name: string; description: string; category: string }

export function CommandsManager({ guildId, commands, disabledInitial, botOnline }: { guildId: string; commands: Cmd[]; disabledInitial: string[]; botOnline: boolean }) {
  const [baseline, setBaseline] = useState<string[]>(disabledInitial);
  const [disabled, setDisabled] = useState<string[]>(disabledInitial);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const { ui, run, reset } = useJob(guildId);
  const busy = ui.state === 'sending' || ui.state === 'waiting';
  const cats = useMemo(() => ['all', ...[...new Set(commands.map((c) => c.category))].sort()], [commands]);
  const shown = commands.filter((c) => (cat === 'all' || c.category === cat) && (c.name.includes(q.toLowerCase()) || c.description.toLowerCase().includes(q.toLowerCase())));
  const dirty = JSON.stringify([...disabled].sort()) !== JSON.stringify([...baseline].sort());
  const toggle = (n: string) => { setDisabled((d) => (d.includes(n) ? d.filter((x) => x !== n) : [...d, n])); if (ui.state !== 'idle') reset(); };

  return (
    <div className="manager">
      <p className={`bot-state ${botOnline ? 'on' : 'off'}`}>{botOnline ? 'Bot online' : 'Bot offline — changes wait until it is back'}</p>
      <section className="card pane">
        <div className="row"><input className="input" placeholder="Search commands…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search commands" /></div>
        <div className="row">{cats.map((c) => <button key={c} className={`chip-opt ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="cmd-grid">
          {shown.map((c) => {
            const off = disabled.includes(c.name);
            return (
              <div key={c.name} className={`cmd ${off ? 'off' : ''}`}>
                <div><code>/{c.name}</code><span>{c.description}</span></div>
                <input className="switch" type="checkbox" role="switch" checked={!off} disabled={c.name === 'help'} onChange={() => toggle(c.name)} aria-label={`${c.name} enabled`} />
              </div>
            );
          })}
          {shown.length === 0 && <p className="muted">No commands match.</p>}
        </div>
      </section>
      <div className="savebar">
        <span className="dirty">{dirty ? 'Unsaved changes' : `${disabled.length} command${disabled.length === 1 ? '' : 's'} disabled`}</span>
        <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => { setDisabled(baseline); reset(); }} disabled={!dirty || busy}>Reset</button>
          <button className="btn btn-primary btn-sm" disabled={!dirty || busy} onClick={async () => { const r = await run('settings_update', { section: 'commands', values: { disabled } }); if (r) setBaseline(disabled); }}>{busy ? 'Working…' : 'Save changes'}</button></div>
      </div>
      <JobStatus ui={ui} doneText="The bot confirmed the command list is updated." />
    </div>
  );
}
