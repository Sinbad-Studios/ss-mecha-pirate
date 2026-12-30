// City plan: coastline, roads, blocks and building lots from a seed. Pure data, no rendering, so tools/check-layout.mjs can test it.
import { SUN } from './sun.js';
/** Tuning. Distances in metres; `hw` is a road's half width. */
export const PLAN = { cityR: 1580, crater: 390, blvd: 28, median: 5, avenue: 16, walk: 4, block: [12000, 34000], minSide: 62, margin: 60, laneClear: 170, laneLen: 1560, laneMaxH: 100 };
const TAU = Math.PI * 2;
export function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// --- convex polygons: arrays of {x, z, w}, counter-clockwise; w is the half width of the road along the edge to the next point ---
/** Keep the part where x*nx + z*nz >= c. The new edge gets half width w. */
export function clip(P, nx, nz, c, w) {
  const out = []; for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], a = A.x * nx + A.z * nz - c, b = B.x * nx + B.z * nz - c; if (a >= 0) out.push(A);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, w: a >= 0 ? w : A.w }); }
  } return out;
}
export function area(P) { let s = 0; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; s += A.x * B.z - B.x * A.z; } return s / 2; }
/** Pull every edge in by its road's half width plus extra. */
export function inset(P, extra) { let Q = P.map(p => ({ ...p })); for (let i = 0; i < P.length && Q.length > 2; i++) { const A = P[i], B = P[(i + 1) % P.length], l = Math.hypot(B.x - A.x, B.z - A.z); if (l < 1e-4) continue; const nx = -(B.z - A.z) / l, nz = (B.x - A.x) / l; Q = clip(Q, nx, nz, A.x * nx + A.z * nz + A.w + extra, 0); } return Q.length > 2 ? Q : []; }
export function inside(P, x, z, pad = 0) { for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], l = Math.hypot(B.x - A.x, B.z - A.z); if (l > 1e-4 && ((B.x - A.x) * (z - A.z) - (B.z - A.z) * (x - A.x)) / l < pad) return false; } return P.length > 2; }
/** Smallest box around P: long axis (ux, uz), its length L, the other side S. */
function box(P) {
  let best = null; for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], l = Math.hypot(B.x - A.x, B.z - A.z); if (l < 1) continue; const x = (B.x - A.x) / l, z = (B.z - A.z) / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of P) { const a = p.x * x + p.z * z, b = -p.x * z + p.z * x; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const w = a1 - a0, d = b1 - b0; if (!best || w * d < best.k) best = w >= d ? { k: w * d, ux: x, uz: z, L: w, S: d, lo: a0, so: b0 } : { k: w * d, ux: -z, uz: x, L: d, S: w, lo: b0, so: -a1 };
  } return best;
}
// --- buildings: {x, z, c, s, hx, hz}; (c, -s) and (s, c) are the local x and z axes for a turn about Y ---
export const corners = (b, pad = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => { const u = i * (b.hx + pad), v = j * (b.hz + pad); return [b.x + u * b.c + v * b.s, b.z - u * b.s + v * b.c]; });
export function overlap(a, b, gap = 0) {
  const dx = b.x - a.x, dz = b.z - a.z; for (const q of [a, b]) for (const [x, z] of [[q.c, -q.s], [q.s, q.c]]) { const r = o => o.hx * Math.abs(o.c * x - o.s * z) + o.hz * Math.abs(o.s * x + o.c * z); if (Math.abs(dx * x + dz * z) > r(a) + r(b) + gap) return false; } return true;
}

/** types: [{w, d, h}] scanned buildings. Returned buildings use t = index into types, or -1 for a plain block. */
export function makeLayout(seed, types) {
  const R = seeded(seed), span = (a, b) => a + (b - a) * R(), pick = a => a[R() * a.length | 0], C = PLAN, L0 = Math.hypot(SUN.x, SUN.z), dir = { x: SUN.x / L0, z: SUN.z / L0 }, main = Math.atan2(dir.z, dir.x);
  // Outline of the built-up area stays convex (so blocks do too); beaches and headlands outside it carry the irregular coast.
  const cityW = [[2, .035], [3, .018], [4, .008]].map(([n, a]) => ({ n, a: C.cityR * a * span(.5, 1), p: R() * TAU })), coastW = [[2, 30], [3, 44], [5, 36], [7, 20], [11, 10], [17, 5]].map(([n, a]) => ({ n, a: a * span(.6, 1), p: R() * TAU })), sum = (W, a) => W.reduce((s, w) => s + w.a * Math.cos(w.n * a + w.p), 0);
  const cityR = a => C.cityR + sum(cityW, a), coastMin = 40 - Math.min(...Array.from({ length: 720 }, (_, i) => sum(coastW, i / 720 * TAU))), coast = a => cityR(a) + coastMin + sum(coastW, a);
  const roads = [], road = (a, b, hw, chain, med = 0) => { if (Math.hypot(a.x - b.x, a.z - b.z) > .5) roads.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, hw, chain, med }); };
  const K = 72, city = Array.from({ length: K }, (_, i) => { const a = i / K * TAU, r = cityR(a); return { x: Math.cos(a) * r, z: Math.sin(a) * r, w: 12 }; }); city.forEach((p, i) => road(p, city[(i + 1) % K], 12, 0)); let chain = 1;
  /** Cut P with a road along the line at angle `an` through (x, z). */
  const cut = (P, an, x, z, hw, id, med) => { const nx = -Math.sin(an), nz = Math.cos(an), c = x * nx + z * nz, A = clip(P, nx, nz, c, hw), B = clip(P, -nx, -nz, -c, hw); if (A.length < 3 || B.length < 3) return null; const on = A.filter(p => Math.abs(p.x * nx + p.z * nz - c) < 1e-6); return { A, B, on, go: () => { if (on.length > 1) road(on[0], on.at(-1), hw, id, med); } }; };
  // The boulevard from the player's start to the titan, then avenues at mixed angles. Some stop where they meet the boulevard.
  let cells = []; { const k = cut(city, main, 0, 0, C.blvd, chain++, C.median); k.go(); cells = [k.A, k.B]; }
  const nAv = 4 + (R() * 2 | 0), off = R() * .4; for (let i = 0; i < nAv; i++) {
    const an = main + .45 + (i + off) / nAv * (Math.PI - .7) + span(-.12, .12), far = (i % 2 ? 1 : -1) * span(130, 620), x = -Math.sin(an) * far, z = Math.cos(an) * far, side = R() < .4 ? (R() < .5 ? 1 : -1) : 0, id = chain++, next = [];
    for (const P of cells) { const mx = P.reduce((s, p) => s + p.x, 0), mz = P.reduce((s, p) => s + p.z, 0), sd = Math.sign(-mx * dir.z + mz * dir.x), k = side && sd !== side ? null : cut(P, an, x, z, C.avenue, id, 0); if (!k || Math.min(area(k.A), area(k.B)) < 7000 || Math.min(box(k.A).S, box(k.B).S) < 70) next.push(P); else { k.go(); next.push(k.A, k.B); } } cells = next;
  }
  // Split each district unevenly until its blocks reach their own random size.
  const blocks = [], split = P => {
    const a = area(P), b = box(P), goal = span(...C.block); if (a > goal) for (let t = 0; t < 6; t++) {
      const f = span(.34, .66), g = span(.3, .7), x = b.ux * (b.lo + b.L * f) - b.uz * (b.so + b.S * g), z = b.uz * (b.lo + b.L * f) + b.ux * (b.so + b.S * g), skew = R() < .4 ? span(-.26, .26) : span(-.04, .04), hw = a > 120000 ? 12 : a > 45000 ? 10 : 8;
      const k = cut(P, Math.atan2(b.uz, b.ux) + Math.PI / 2 + skew, x, z, hw, chain, 0); if (!k || Math.min(box(k.A).S, box(k.B).S) < C.minSide || Math.min(area(k.A), area(k.B)) < 5200) continue; chain++; k.go(); split(k.A); split(k.B); return;
    } blocks.push({ poly: P, park: false });
  }; cells.forEach(split);
  // A wide road can reach into a block that only touches it at a corner; trim those too.
  const wide = roads.filter(r => r.hw > 12), trim = (P, Q) => { const mx = P.reduce((s, p) => s + p.x, 0) / P.length, mz = P.reduce((s, p) => s + p.z, 0) / P.length; for (const r of wide) { if (!P.some(p => roadDist([r], p.x, p.z) < C.walk)) continue; const l = Math.hypot(r.bx - r.ax, r.bz - r.az); let nx = -(r.bz - r.az) / l, nz = (r.bx - r.ax) / l; if ((mx - r.ax) * nx + (mz - r.az) * nz < 0) { nx = -nx; nz = -nz; } Q = clip(Q, nx, nz, r.ax * nx + r.az * nz + r.hw + C.walk, 0); } return Q; };
  // Lots
  const list = [], big = [], mid = []; types.forEach((t, i) => (t.h > 140 ? big : mid).push(i));
  for (const B of blocks) {
    const P = B.poly, Q = trim(P, inset(P, C.walk)); if (Q.length < 3) { B.park = true; continue; } const cx = Q.reduce((s, p) => s + p.x, 0) / Q.length, cz = Q.reduce((s, p) => s + p.z, 0) / Q.length, D = Math.hypot(cx, cz), down = Math.exp(-(((D - C.crater - C.cityR * .2) / (C.cityR * .3)) ** 2)), A = area(Q), mine = []; B.count = 0;
    if (D > C.crater + 145 && R() < .055) { B.park = true; continue; }
    const E = Q.map((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q.x - p.x, q.z - p.z); return { x: p.x, z: p.z, ex: (q.x - p.x) / l, ez: (q.z - p.z) / l, l }; }).filter(e => e.l > 13);
    const add = (t, x, z, ang, w, d, h, sc) => {
      const b = { t, x, z, rot: ang, c: Math.cos(ang), s: Math.sin(ang), hx: w / 2, hz: d / 2, h, sc }, cs = corners(b); if (!cs.every(([i, j]) => inside(Q, i, j, -.01)) || mine.some(m => overlap(m, b, .8))) return false;
      if (Math.hypot(x, z) - Math.hypot(w, d) / 2 < C.crater - 25) return false; const u = x * dir.x + z * dir.z, v = Math.abs(x * dir.z - z * dir.x); if (h > C.laneMaxH && u < 0 && u > -C.laneLen && v < C.laneClear) return false; mine.push(b); return true;
    };
    /** Put a w x d footprint against street edge e, `at` metres along it. */
    const front = (e, at, t, w, d, h, sc, turn = 0) => { const fw = turn % 2 ? d : w, fd = turn % 2 ? w : d; return at + fw <= e.l + .01 && add(t, e.x + e.ex * (at + fw / 2) - e.ez * (fd / 2 + .05), e.z + e.ez * (at + fw / 2) + e.ex * (fd / 2 + .05), Math.atan2(-e.ez, e.ex) + turn * Math.PI / 2, w, d, h, sc); };
    const scan = (pool, n) => { for (let i = 0, t = 0; i < n && t < 14; t++) { const k = pick(pool), T = types[k], sc = span(.88, 1), e = pick(E), turn = R() * 4 | 0, w = T.w * sc, d = T.d * sc, room = e.l - (turn % 2 ? d : w); if (room < 0) continue; const at = R() < .55 ? (R() < .5 ? 0 : room) : R() * room; if (front(e, at, k, w, d, T.h * sc, sc, turn)) i++; } };
    if (E.length) {
      if (R() < .10 + down * .8) scan(big, A > 9000 && R() < down * .8 ? 2 : 1); scan(mid, Math.floor(R() * (1.4 + down * 3) * Math.min(1.8, A / 7000)));
      const hgt = () => 9 + R() ** 2 * 40 + down * 16; for (const e of E) for (let at = R() * 2; at < e.l - 12;) { const w = span(15, 30), d = span(14, 25), h = hgt(); let ok = false; for (const [i, j] of [[w, d], [w * .7, d], [13, 14]]) if (front(e, at, -1, i, j, h, 1)) { at += i + (R() < .2 ? span(3, 7) : 1); ok = true; break; } if (!ok) at += 4; }
      const b = box(Q), an = Math.atan2(-b.uz, b.ux); for (let i = 0; i < A / 130; i++) { const f = R() * b.L + b.lo, g = R() * b.S + b.so; add(-1, b.ux * f - b.uz * g, b.uz * f + b.ux * g, an, span(13, 24), span(13, 24), hgt() * .75, 1); }
    }
    B.count = mine.length; list.push(...mine);
  }
  return { seed, dir, roads, blocks, list, coast, cityR, cityW, coastW, coastMin, beachP: R() * TAU, rand: R };
}
/** Signed distance from (x, z) to the edge of the nearest road (negative = on the road), ignoring one chain. */
export function roadDist(roads, x, z, skip = -1) { let m = 1e9; for (const r of roads) { if (r.chain === skip) continue; const dx = r.bx - r.ax, dz = r.bz - r.az, t = Math.max(0, Math.min(1, ((x - r.ax) * dx + (z - r.az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - r.ax - dx * t, z - r.az - dz * t) - r.hw); } return m; }
