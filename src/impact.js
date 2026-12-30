// The hit of an arm the size of a skyscraper: shock discs square to the swing, a blast cone of fire and rubble, and a jolt.
import { V, rnd, clamp } from './util.js';
const d = V(), q = V(), w = V(), r = V();
/** `p` where, `v` velocity of the arm, `k` strength (1 = full), `me` when it is the player who was hit, `u` how far out along the arm (1 = fingertips). */
export function smash(g, p, v, k = 1, me = false, u = 1) {
  const F = g.fx, L = v.length(); d.copy(v); if (L < 1) d.set(0, 0, 1); d.normalize(); p = q.copy(p).clone();
  // core flash
  if (me) { F.glow(p, 34, [6, 4.6, 3.2], .09); F.glow(r.copy(p).addScaledVector(d, 60), 90, [1.5, .42, .1], .35); }
  else { F.glow(p, 120 * k, [6, 4.4, 3], .12); F.glow(p, 240 * k, [2, .55, .15], .4); }
  // the light sits behind the blow and stays weak: a strong one bleaches the rubble flying past it
  F.light(r.copy(p).addScaledVector(d, -70), 4e4 * k, .7, 0xffa060); F.boom(me ? r.copy(p).addScaledVector(d, 45) : p, (me ? 24 : 34) * k, { lit: .06 });
  // shock discs: a fast white one, a slower burning one, and one lying flat
  F.ring(p, 210 * k, 5 * k, .38, me ? [1.8, 1.5, 1.3] : [5, 4.4, 3.8], d); F.ring(p, 340 * k, 26 * k, .85, [2.6, .8, .2], d); if (k > .7) F.ring(p, 260 * k, 9 * k, .7, [1.2, .9, .8]);
  // blast cone
  for (let i = 0; i < 110 * k; i++) { w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(.62).add(d).multiplyScalar(rnd(60, 330) * (.5 + k * .5)); F.add(3, p, w, { life: rnd(.4, 1.5), size: rnd(.4, 1.3) * (.5 + k * .5), r: 11, g: rnd(2.5, 6), b: 1, drag: 1.5, gy: -34 }); }
  for (let i = 0; i < 12 * k; i++) { const f = i / 12; w.set(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).multiplyScalar(45).addScaledVector(d, 60 + 230 * f); r.copy(p).addScaledVector(d, 12 * i * k); F.add(0, r, w, { life: rnd(2, 4.2), size: 14 * k, grow: rnd(44, 80) * k, r: .3, g: .27, b: .25, a: .62, drag: 1.9, gy: 2, heat: i < 5 ? 1.5 : .2 }); }
  // rubble thrown the way the arm was going
  const n = Math.round(26 * k), i0 = F.ri; F.chunks(p, n, 55, 3.4 * k); for (let i = 1; i <= n; i++) { const c = F.rk[(i0 + i) % F.rk.length]; c.v.addScaledVector(d, rnd(50, 190)); }
  F.quake(3.1 * k, me ? null : p); g.audio.crush(me ? null : p, k);
  if (me) { g.stop = .13; g.slow = .3; const e = g.eng.fx; e.flash = .16; e.boost = 1; e.damage = .7; g.pl.knock = 1.3; g.detach(); g.locks = []; g.pl.limp = .7 + .75 * u; g.pl.dodge = 0; g.pl.inv = Math.max(g.pl.inv, 1.3 + .8 * u); g.mech.slash = 0; g.mech.rag.start(d, g.pl.byaw ?? g.pl.yaw, .55 + .6 * u); } else if (k > .7 && p.distanceTo(g.eng.camera.position) < 700) g.stop = Math.max(g.stop, .06);
}
/** Fire and smoke streaming off the mech while it is still being thrown. */
export function thrown(g, dt) {
  const P = g.pl; if (!(P.knock > 0)) return; P.knock -= dt; const n = clamp(P.vel.length() / 120); if (Math.random() < dt * 60) { g.fx.smoke(P.pos, 9, 1, { c: .16, life: 1.8, a: .55 * n, heat: 1.3 }); g.fx.sparks(P.pos, 3, 38, { size: .4, life: .7 }); }
}
