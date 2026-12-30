import * as T from '../lib/three.js';
/** Titan size multiplier. The rig animates in its own 400 m space; everything it does in the world is scaled by this. */
export const K = 2;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * Math.max(0, dt)));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
/** Normal flying speed of the mech, metres a second. */
export const CRUISE = 105;
export const pick = a => a[Math.random() * a.length | 0];
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampV = (a, b, k, dt) => a.lerp(b, 1 - Math.exp(-k * dt));
const _ab = V(), _ap = V();
/** Distance from p to segment ab; writes the closest point to out. */
export function segDist(p, a, b, out) { _ab.subVectors(b, a); const t = clamp(_ap.subVectors(p, a).dot(_ab) / Math.max(_ab.lengthSq(), 1e-6)); out.copy(a).addScaledVector(_ab, t); return out.distanceTo(p); }
/** Ray (o, unit d) vs sphere-swept segment, marched. Returns distance or Infinity. */
export function rayCapsule(o, d, a, b, r, max) {
  const p = _ap.clone().copy(o), q = V(); let t = 0;
  for (let i = 0; i < 28 && t < max; i++) { const e = segDist(p, a, b, q) - r; if (e < .4) return t; t += e; p.copy(o).addScaledVector(d, t); }
  return Infinity;
}
