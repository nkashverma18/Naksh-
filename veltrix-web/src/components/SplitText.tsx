'use client';
import { useEffect, useRef, type CSSProperties } from 'react';

/**
 * Split-text reveal: words (or characters) rise into place one after another when the
 * text scrolls into view. Server-rendered, so the text is present without JavaScript.
 */
export function SplitText({
  text, as: Tag = 'span', mode = 'words', className = '', delay = 0,
}: { text: string; as?: 'h1' | 'h2' | 'h3' | 'p' | 'span'; mode?: 'words' | 'chars'; className?: string; delay?: number }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('in'); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  let i = 0;
  const words = text.split(' ');
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={`split ${className}`} aria-label={text} style={{ '--delay': `${delay}ms` } as CSSProperties}>
      {words.map((w, wi) => (
        <span className="split-w" key={wi} aria-hidden="true">
          {mode === 'chars'
            ? w.split('').map((c, ci) => (
                <span className="split-c" key={ci} style={{ '--i': i++ } as CSSProperties}>{c}</span>
              ))
            : <span className="split-c" style={{ '--i': i++ } as CSSProperties}>{w}</span>}
          {wi < words.length - 1 ? '\u00A0' : ''}
        </span>
      ))}
    </Tag>
  );
}
