'use client';
import { useEffect, useRef } from 'react';
import { classifyGesture, type Pt } from '@/lib/fx/gesture';

/**
 * One overlay canvas for every pointer effect (replaces the old desktop-only cursor trail):
 *  - glowing trail that follows a mouse OR a finger (even while the page scrolls),
 *  - tap -> ripple, swipe -> light streak, circle -> vortex,
 *  - each gesture also fires "vx:fx" so the magnetic field reacts.
 * Touch listeners are passive, so scrolling is never blocked. The loop only runs while something is visible.
 */
interface Fx { kind: 'ripple' | 'streak' | 'vortex'; x: number; y: number; born: number; life: number; a: number; r: number; dir: number }

export function GestureFx() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { canvas.style.display = 'none'; return; }
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    const LIFE = coarse ? 520 : 420;
    const MAXPTS = coarse ? 26 : 36;
    const trail: Array<{ x: number; y: number; t: number }> = [];
    const fx: Fx[] = [];
    let path: Pt[] = [];
    let touching = false;
    let raf = 0;

    const resize = () => {
      canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const frame = (now: number) => {
      while (trail.length && now - trail[0].t > LIFE) trail.shift();
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].born > fx[i].life) fx.splice(i, 1);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      // trail: two cheap strokes (wide + soft, narrow + bright) instead of an expensive shadow blur
      for (let i = 1; i < trail.length; i++) {
        const age = 1 - (now - trail[i].t) / LIFE;
        if (age <= 0) continue;
        ctx.strokeStyle = `rgba(139, 92, 246, ${age * 0.22})`; ctx.lineWidth = 6 + age * 10;
        ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
        ctx.strokeStyle = `rgba(216, 180, 254, ${age * 0.7})`; ctx.lineWidth = 1 + age * 3;
        ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
      }

      for (const f of fx) {
        const p = (now - f.born) / f.life, e = 1 - Math.pow(1 - p, 3), alpha = 1 - p;
        if (f.kind === 'ripple') {
          for (let k = 0; k < 2; k++) {
            const rr = (f.r * (0.5 + k * 0.5)) * e;
            ctx.strokeStyle = `rgba(${k ? '216,180,254' : '168,85,247'}, ${alpha * 0.8})`; ctx.lineWidth = 3 - k;
            ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (f.kind === 'streak') {
          const len = f.r * e, cos = Math.cos(f.a), sin = Math.sin(f.a);
          const g = ctx.createLinearGradient(f.x - cos * len, f.y - sin * len, f.x + cos * len, f.y + sin * len);
          g.addColorStop(0, 'rgba(139,92,246,0)'); g.addColorStop(0.5, `rgba(216,180,254,${alpha})`); g.addColorStop(1, 'rgba(139,92,246,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 4 * alpha + 1;
          ctx.beginPath(); ctx.moveTo(f.x - cos * len, f.y - sin * len); ctx.lineTo(f.x + cos * len, f.y + sin * len); ctx.stroke();
        } else {
          // vortex: three arms spiralling outward from the circle's centre
          for (let arm = 0; arm < 3; arm++) {
            ctx.strokeStyle = `rgba(${arm ? '168,85,247' : '216,180,254'}, ${alpha * 0.85})`; ctx.lineWidth = 2.5 * alpha + 0.8;
            ctx.beginPath();
            for (let s = 0; s <= 24; s++) {
              const u = s / 24, ang = f.dir * (u * 5 + p * 4) + (arm * Math.PI * 2) / 3, rad = f.r * (0.15 + u * 0.85) * (0.4 + e * 0.8);
              const px = f.x + Math.cos(ang) * rad, py = f.y + Math.sin(ang) * rad;
              s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
            }
            ctx.stroke();
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      raf = trail.length || fx.length ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

    const emit = (detail: { type: string; x: number; y: number; dir?: number }) => {
      window.dispatchEvent(new CustomEvent('vx:fx', { detail }));
      if (navigator.vibrate && coarse && detail.type !== 'tap') navigator.vibrate(detail.type === 'circle' ? [12, 30, 12] : 10);
    };

    const finish = () => {
      const g = classifyGesture(path);
      const now = performance.now();
      if (g.type === 'tap') { fx.push({ kind: 'ripple', x: g.x, y: g.y, born: now, life: 650, a: 0, r: 70, dir: 1 }); emit({ type: 'tap', x: g.x, y: g.y }); }
      else if (g.type === 'swipe') { fx.push({ kind: 'streak', x: g.x, y: g.y, born: now, life: 520, a: g.angle, r: Math.min(220, 90 + g.speed * 90), dir: 1 }); emit({ type: 'swipe', x: g.x, y: g.y }); }
      else if (g.type === 'circle') { fx.push({ kind: 'vortex', x: g.x, y: g.y, born: now, life: 1100, a: 0, r: Math.max(60, g.radius * 1.8), dir: g.dir }); emit({ type: 'circle', x: g.x, y: g.y, dir: g.dir }); }
      path = []; wake();
    };

    const add = (x: number, y: number) => {
      const t = performance.now();
      trail.push({ x, y, t }); if (trail.length > MAXPTS) trail.shift();
      path.push({ x, y, t }); if (path.length > 160) path.shift();
      wake();
    };

    // mouse / pen
    const onPointerMove = (e: PointerEvent) => { if (e.pointerType !== 'touch') add(e.clientX, e.clientY); };
    const onPointerDown = (e: PointerEvent) => { if (e.pointerType !== 'touch') { const now = performance.now(); fx.push({ kind: 'ripple', x: e.clientX, y: e.clientY, born: now, life: 600, a: 0, r: 60, dir: 1 }); emit({ type: 'tap', x: e.clientX, y: e.clientY }); wake(); } };
    // touch (passive: the page keeps scrolling normally)
    const onTouchStart = (e: TouchEvent) => { const t = e.touches[0]; if (!t) return; touching = true; path = []; add(t.clientX, t.clientY); };
    const onTouchMove = (e: TouchEvent) => { const t = e.touches[0]; if (t && touching) add(t.clientX, t.clientY); };
    const onTouchEnd = () => { if (touching) { touching = false; finish(); } };

    resize();
    addEventListener('resize', resize);
    addEventListener('pointermove', onPointerMove, { passive: true });
    addEventListener('pointerdown', onPointerDown, { passive: true });
    addEventListener('touchstart', onTouchStart, { passive: true });
    addEventListener('touchmove', onTouchMove, { passive: true });
    addEventListener('touchend', onTouchEnd, { passive: true });
    addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onPointerMove);
      removeEventListener('pointerdown', onPointerDown);
      removeEventListener('touchstart', onTouchStart);
      removeEventListener('touchmove', onTouchMove);
      removeEventListener('touchend', onTouchEnd);
      removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  return <canvas ref={ref} className="trail-canvas" aria-hidden="true" />;
}
