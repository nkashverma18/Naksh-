'use client';
import { useEffect, useState } from 'react';

/** One-time curtain opening on the first visit of a session. Skipped for reduced motion. */
export function CurtainIntro() {
  const [phase, setPhase] = useState<'idle' | 'closed' | 'open' | 'done'>('idle');

  useEffect(() => {
    const seen = document.documentElement.dataset.intro === 'seen';
    if (seen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPhase('done'); return; }
    setPhase('closed');
    try { sessionStorage.setItem('vx_intro', '1'); } catch { /* private mode */ }
    const a = setTimeout(() => setPhase('open'), 900);
    const b = setTimeout(() => setPhase('done'), 2100);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);

  if (phase === 'done') return null;
  return (
    <div className={`curtain ${phase === 'open' ? 'open' : ''}`} aria-hidden="true">
      <div className="curtain-panel left" />
      <div className="curtain-panel right" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="curtain-logo" src="/logo.png" alt="" width={96} height={96} />
    </div>
  );
}
