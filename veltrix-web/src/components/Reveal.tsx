'use client';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** Fades/slides content in once when it scrolls into view. `curtain` uses a clip-path reveal instead. */
export function Reveal({ children, delay = 0, curtain = false, className = '' }: { children: ReactNode; delay?: number; curtain?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('in'); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`${curtain ? 'reveal-curtain' : 'reveal'} ${className}`} style={{ '--delay': `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
