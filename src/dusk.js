// Time of day. The sun sinks as the hunt goes on: one number, 0 (golden hour) to 1 (dusk), drives every light, the sky and the haze.
import * as T from '../lib/three.js';
import { lerp, clamp } from './util.js';
/** Tuning. `at`: time of day for each stage (Gravemaw's three rounds, then Dreadtide's). `secs`: how long the sky takes to go from 0 to 1. */
export const DUSK = { at: [0, .55, .95, 1, 1, 1], secs: 22 };
/** Looks at 0, .5 and 1. sky: height of the sun's disc (sine; the horizon is 0). key: height, strength and colour of the sunlight. fill and env: light in the shade. metal: reflections. boss: his own light on the city. */
const LOOK = [
  { sky: .037, y: .2447, key: 6.4, r: 1, g: .50, b: .22, fill: .22, fr: .212, fg: .287, fb: .604, env: .62, metal: 1, exp: 1.35, ray: 1, boss: 0 },
  { sky: .010, y: .175, key: 4.2, r: 1, g: .33, b: .11, fill: .30, fr: .200, fg: .240, fb: .620, env: .42, metal: .8, exp: 1.42, ray: .95, boss: .35 },
  { sky: -.055, y: .150, key: 1.1, r: .95, g: .30, b: .26, fill: .80, fr: .130, fg: .190, fb: .560, env: .13, metal: .5, exp: 1.65, ray: .12, boss: 1 },
];
/** Shared with every custom shader: x = height of the sun's disc, y = time of day. Built-in materials read the same pair out of the fog colour. */
export const uDay = { value: new T.Vector2(LOOK[0].sky, 0) };

export class Dusk {
  /** sky and sun: the live direction vectors of the disc and of the key light. */
  constructor(eng, sky, sun) { this.eng = eng; this.sky = sky; this.sun = sun; this.flat = Math.hypot(sun.x, sun.z); this.sx = sun.x / this.flat; this.sz = sun.z / this.flat; this.shiny = []; this.k = 0; this.to = 0; eng.scene.add(this.lamp = new T.PointLight(0xff5a14, 0, 1500, 2)); this.set(0); }
  /** Metal and glass with their own reflections, to dim along with the sky. */
  reflects(...mats) { for (const m of mats) this.shiny.push([m, m.envMapIntensity]); this.set(this.k); }
  /** Head for a stage; `now` jumps there. */
  stage(i, now) { this.to = DUSK.at[i]; if (now) this.set(this.to); }
  /** boss: { pos, heat, color } for the glow he throws on the streets. */
  update(raw, boss) {
    if (this.k !== this.to) { const d = raw / DUSK.secs; this.set(this.k < this.to ? Math.min(this.to, this.k + d) : Math.max(this.to, this.k - d)); }
    this.lamp.position.set(boss.pos.x, 330, boss.pos.z); this.lamp.color.setRGB(...boss.color); this.lamp.intensity = 2.6e5 * this.look.boss * boss.heat;
  }
  set(k) {
    this.k = k; const i = k < .5 ? 0 : 1, t = clamp(k * 2 - i), A = LOOK[i], B = LOOK[i + 1], L = this.look = {}; for (const n in A) L[n] = lerp(A[n], B[n], t); const e = this.eng, h = Math.hypot(1, L.y);
    this.sky.set(this.sx, L.sky, this.sz).normalize(); this.sun.set(this.sx / h, L.y / h, this.sz / h); uDay.value.set(L.sky, k); e.scene.fog.color.setRGB(L.sky, k, 0);
    e.sun.color.setRGB(L.r, L.g, L.b); e.sun.intensity = L.key; e.hemi.color.setRGB(L.fr, L.fg, L.fb); e.hemi.intensity = L.fill; e.scene.environmentIntensity = L.env; e.mFinal.uniforms.expo.value = L.exp; e.rays = L.ray;
    for (const [m, v] of this.shiny) m.envMapIntensity = v * L.metal;
  }
}
