'use client';
import { useEffect } from 'react';

/** Cards glow under the pointer / finger. One delegated listener, throttled to animation frames. */
export function Spotlight() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0, x = 0, y = 0, el: HTMLElement | null = null;
    const apply = () => {
      raf = 0;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${x - r.left}px`); el.style.setProperty('--my', `${y - r.top}px`);
    };
    const target = (e: Event) => ((e.target as HTMLElement | null)?.closest?.('.card') as HTMLElement | null);
    const move = (cx: number, cy: number, e: Event) => { el = target(e); x = cx; y = cy; if (el && !raf) raf = requestAnimationFrame(apply); };
    const onPointer = (e: PointerEvent) => { if (e.pointerType !== 'touch') move(e.clientX, e.clientY, e); };
    const onTouch = (e: TouchEvent) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY, e); };
    addEventListener('pointermove', onPointer, { passive: true });
    addEventListener('touchstart', onTouch, { passive: true });
    addEventListener('touchmove', onTouch, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', onPointer); removeEventListener('touchstart', onTouch); removeEventListener('touchmove', onTouch); };
  }, []);
  return null;
}
