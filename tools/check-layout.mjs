// Checks city plans over many seeds: node tools/check-layout.mjs [seeds, or from-to] [svg-out-path svg-seed]. Ranges can run side by side.
import { readFileSync, writeFileSync } from 'node:fs';
import { makeLayout, corners, overlap, roadDist, area, PLAN } from '../src/layout.js';
const types = JSON.parse(readFileSync(new URL('../assets/city.json', import.meta.url))).map(m => ({ w: m.dim[0], d: m.dim[1], h: m.dim[2] }));
const [from, n] = (process.argv[2] || '100').includes('-') ? process.argv[2].split('-').map(Number) : [1, +process.argv[2] || 100], bad = {}, S = { b: [], per: [], blocks: [], ms: [], coast: [], single: [], towers: [], ar: [] }; const fail = (k, s) => { (bad[k] ||= new Set()).add(s); };
for (let s = from; s <= n; s++) {
  const t0 = performance.now(), L = makeLayout(s, types); S.ms.push(performance.now() - t0); const g = new Map();
  for (const b of L.list) {
    const cs = corners(b); for (const [x, z] of [...cs, [b.x, b.z]]) { if (roadDist(L.roads, x, z) < 2) fail('on road', s); if (Math.hypot(x, z) > L.coast(Math.atan2(z, x)) - 10) fail('in water', s); }
    for (let i = 0; i < 4; i++) { const p = cs[i], q = cs[(i + 1) % 4]; for (const f of [.25, .5, .75]) if (roadDist(L.roads, p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f) < 2) fail('on road', s); }
    const i = Math.floor(b.x / 110), j = Math.floor(b.z / 110); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const o of g.get((i + a) + ',' + (j + c)) || []) if (overlap(o, b)) fail('overlap', s); const k = i + ',' + j; (g.get(k) || g.set(k, []).get(k)).push(b);
  }
  for (let a = 0; a < 6.28; a += .05) S.coast.push(L.coast(a)); if (Math.min(...S.coast) < PLAN.cityR - 40) fail('small island', s);
  for (let a = 0; a < 6.28; a += .02) if (L.coast(a) < L.cityR(a) + 24) fail('road in water', s); const total = L.blocks.reduce((q, b) => q + area(b.poly), 0), ref = Math.abs(area(Array.from({ length: 72 }, (_, i) => { const a = i / 72 * Math.PI * 2; return { x: Math.cos(a) * L.cityR(a), z: Math.sin(a) * L.cityR(a) }; }))); if (Math.abs(total / ref - 1) > 1e-6) fail('blocks do not tile the city', s);
  const live = L.blocks.filter(b => !b.park && Math.hypot(b.poly.reduce((q, p) => q + p.x, 0), b.poly.reduce((q, p) => q + p.z, 0)) / b.poly.length > PLAN.crater + 145); S.b.push(L.list.length); S.blocks.push(L.blocks.length); S.per.push(...live.map(b => b.count)); S.single.push(live.filter(b => b.count < 2).length); S.towers.push(L.list.filter(b => b.t >= 0).length); S.ar.push(...L.blocks.map(b => area(b.poly)));
}
for (const [k, v] of Object.entries(S)) { v.sort((a, b) => a - b); console.log(k.padEnd(8), 'min', v[0].toFixed(0), 'median', v[v.length >> 1].toFixed(0), 'max', v.at(-1).toFixed(0)); }
const out = Object.entries(bad); console.log(out.length ? 'FAILED ' + out.map(([k, v]) => `${k}: ${v.size} seeds (${[...v].slice(0, 5)})`).join('; ') : `OK: seeds ${from}-${n}`);
if (process.argv[3]) {
  const L = makeLayout(+process.argv[4] || 1, types), pts = P => P.map(p => (p.x ?? p[0]).toFixed(1) + ',' + (p.z ?? p[1]).toFixed(1)).join(' '), c = Array.from({ length: 400 }, (_, i) => { const a = i / 400 * Math.PI * 2; return [Math.cos(a) * L.coast(a), Math.sin(a) * L.coast(a)]; });
  writeFileSync(process.argv[3], `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" viewBox="-1950 -1950 3900 3900"><rect x="-1950" y="-1950" width="3900" height="3900" fill="#16384a"/><polygon points="${pts(c)}" fill="#c9b284"/>${L.blocks.map(b => `<polygon points="${pts(b.poly)}" fill="${b.park ? '#5a7a45' : '#8d8a84'}"/>`).join('')}${L.roads.map(r => `<line x1="${r.ax}" y1="${r.az}" x2="${r.bx}" y2="${r.bz}" stroke="#26272b" stroke-width="${r.hw * 2}" stroke-linecap="round"/>`).join('')}${L.list.map(b => `<polygon points="${pts(corners(b))}" fill="${b.t < 0 ? '#e6dccb' : b.h > 140 ? '#d2572f' : '#e9a13b'}"/>`).join('')}<circle r="${PLAN.crater}" fill="none" stroke="#f33" stroke-width="4"/></svg>`);
}
process.exit(out.length ? 1 : 0);
