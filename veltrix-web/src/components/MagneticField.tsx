'use client';
import { useEffect, useRef } from 'react';
import { fieldAngle, fieldStrength, type Pointer } from '@/lib/fx/field';

/**
 * "Iron filings" magnetic field. Needles drift on a slow ambient flow and swing toward the cursor
 * or finger. On phones there is no hover, so an idle "ghost pointer" wanders on its own and
 * taps / swipes / circles (see GestureFx) kick the field. Pauses off-screen, hidden or reduced motion.
 */
export function MagneticField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    const frameMs = coarse ? 42 : 33; // ~24fps on phones, ~30fps on desktop
    const pointer: Pointer = { x: 0, y: 0, active: false };
    const target = { x: 0, y: 0 };
    let w = 0, h = 0, spacing = 36, raf = 0, visible = true, last = 0;
    let lastInput = 0, swirl = 0, swirlUntil = 0, boost = 0, boostUntil = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // keep the needle count bounded so low-end phones stay smooth
      const maxNeedles = coarse ? 520 : 1500;
      spacing = Math.max(coarse ? 40 : 34, Math.sqrt((w * h) / maxNeedles));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      const sw = t < swirlUntil ? swirl : 0;
      const bo = t < boostUntil ? boost : 0;
      for (let y = spacing / 2; y < h; y += spacing) {
        for (let x = spacing / 2; x < w; x += spacing) {
          const k = Math.min(1, fieldStrength(x, y, pointer) * (1 + bo));
          const a = fieldAngle(x, y, pointer, t, sw);
          const len = 5 + k * 14;
          const dx = Math.cos(a) * len * 0.5, dy = Math.sin(a) * len * 0.5;
          ctx.strokeStyle = `rgba(${150 + k * 50 | 0}, ${85 + k * 40 | 0}, 247, ${0.12 + k * 0.7})`;
          ctx.lineWidth = 1 + k * 1.4;
          ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke();
        }
      }
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden || t - last < frameMs) return;
      last = t;
      // Phones: when nobody is touching, a ghost pointer wanders so the animation is always visible.
      if (coarse && t - lastInput > 1600) {
        const r = canvas.getBoundingClientRect();
        target.x = w * (0.5 + 0.38 * Math.sin(t * 0.00031));
        target.y = Math.min(h, Math.max(0, -r.top + window.innerHeight * 0.45)) + h * 0.12 * Math.cos(t * 0.00047);
        pointer.active = true;
      }
      pointer.x += (target.x - pointer.x) * 0.16;
      pointer.y += (target.y - pointer.y) * 0.16;
      draw(t);
    };

    const setFrom = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      target.x = cx - r.left; target.y = cy - r.top;
      if (!pointer.active) { pointer.x = target.x; pointer.y = target.y; }
      pointer.active = true; lastInput = performance.now();
    };
    const onPointer = (e: PointerEvent) => { if (e.pointerType !== 'touch') setFrom(e.clientX, e.clientY); };
    const onTouch = (e: TouchEvent) => { const t = e.touches[0]; if (t) setFrom(t.clientX, t.clientY); };
    const onLeave = () => { if (!coarse) pointer.active = false; };
    const onFx = (e: Event) => {
      const d = (e as CustomEvent<{ type: string; x: number; y: number; dir?: number }>).detail;
      const now = performance.now();
      setFrom(d.x, d.y);
      if (d.type === 'circle') { swirl = (d.dir ?? 1) * 1.6; swirlUntil = now + 1400; boost = 1.2; boostUntil = now + 1400; }
      else if (d.type === 'swipe') { boost = 0.9; boostUntil = now + 700; }
      else { boost = 0.7; boostUntil = now + 500; }
    };

    resize(); draw(0);
    window.addEventListener('resize', resize);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    if (!reduce) {
      window.addEventListener('pointermove', onPointer, { passive: true });
      window.addEventListener('touchstart', onTouch, { passive: true });
      window.addEventListener('touchmove', onTouch, { passive: true });
      document.addEventListener('pointerleave', onLeave);
      window.addEventListener('vx:fx', onFx);
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf); io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchmove', onTouch);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('vx:fx', onFx);
    };
  }, []);

  return <canvas ref={ref} className="field-canvas" aria-hidden="true" />;
}
