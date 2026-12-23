/** Horizontal bar chart (CSS only). Bars grow with a transform animation. */
export function Bars({ rows, empty, format }: { rows: Array<{ label: string; value: number }>; empty: string; format?: (n: number) => string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar-row" key={r.label}>
          <span title={r.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} /></div>
          <span className="muted">{format ? format(r.value) : r.value.toLocaleString('en-US')}</span>
        </div>
      ))}
    </div>
  );
}
