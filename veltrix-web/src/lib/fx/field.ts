/** Pure maths for the magnetic-field background (kept separate so it can be tested). */
export interface Pointer { x: number; y: number; active: boolean }

const SIGMA = 230;

/** Strength 0..1 of the cursor's influence on a needle at (x, y). */
export function fieldStrength(x: number, y: number, p: Pointer): number {
  if (!p.active) return 0;
  const dx = p.x - x;
  const dy = p.y - y;
  return Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA));
}

/** Needle angle: slow ambient flow far away, pointing at the cursor (with a slight swirl) up close. */
export function fieldAngle(x: number, y: number, p: Pointer, t: number, swirl = 0): number {
  const ambient = Math.sin(x * 0.0042 + t * 0.00035) * 1.4 + Math.cos(y * 0.0051 - t * 0.0003) * 1.4;
  const k = fieldStrength(x, y, p);
  if (k < 0.002) return ambient + swirl * 0.0;
  const toward = Math.atan2(p.y - y, p.x - x) + (1 - k) * 0.9 + swirl * k * 2.2;
  // blend on the unit circle so angles never jump
  const bx = Math.cos(ambient) * (1 - k) + Math.cos(toward) * k;
  const by = Math.sin(ambient) * (1 - k) + Math.sin(toward) * k;
  return Math.atan2(by, bx);
}
