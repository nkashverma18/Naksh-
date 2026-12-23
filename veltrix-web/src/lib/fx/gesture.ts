/** Touch/mouse gesture recognition for the visual effects. Pure functions, no DOM access. */
export interface Pt { x: number; y: number; t: number }
export type Gesture =
  | { type: 'none' }
  | { type: 'tap'; x: number; y: number }
  | { type: 'swipe'; x: number; y: number; angle: number; speed: number }
  | { type: 'circle'; x: number; y: number; radius: number; dir: 1 | -1 };

const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

export function classifyGesture(pts: Pt[]): Gesture {
  if (pts.length === 0) return { type: 'none' };
  const first = pts[0], last = pts[pts.length - 1];
  const duration = Math.max(1, last.t - first.t);
  let path = 0;
  for (let i = 1; i < pts.length; i++) path += dist(pts[i - 1], pts[i]);
  const disp = dist(first, last);

  if (path < 14 && duration < 350) return { type: 'tap', x: last.x, y: last.y };
  if (pts.length < 8 || path < 90) {
    return disp >= 55 && disp / Math.max(path, 1) >= 0.75 && disp / duration >= 0.25
      ? { type: 'swipe', x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, angle: Math.atan2(last.y - first.y, last.x - first.x), speed: disp / duration }
      : { type: 'none' };
  }

  // Circle: the path winds (almost) all the way around its own centre at a steady radius.
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  let total = 0;
  let prev = Math.atan2(pts[0].y - cy, pts[0].x - cx);
  const radii: number[] = [];
  for (const p of pts) {
    const a = Math.atan2(p.y - cy, p.x - cx);
    let d = a - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    total += d; prev = a;
    radii.push(Math.hypot(p.x - cx, p.y - cy));
  }
  const mean = radii.reduce((a, r) => a + r, 0) / radii.length;
  const sd = Math.sqrt(radii.reduce((a, r) => a + (r - mean) ** 2, 0) / radii.length);
  if (Math.abs(total) >= 5.2 && mean >= 18 && sd / mean < 0.45) {
    return { type: 'circle', x: cx, y: cy, radius: mean, dir: total > 0 ? 1 : -1 };
  }
  if (disp >= 70 && disp / path >= 0.7 && disp / duration >= 0.25) {
    return { type: 'swipe', x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, angle: Math.atan2(last.y - first.y, last.x - first.x), speed: disp / duration };
  }
  return { type: 'none' };
}
