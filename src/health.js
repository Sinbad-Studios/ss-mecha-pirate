// Repair crates: three lie in the streets each round, spread round the island. Fly down to one to get armour back.
import * as T from '../lib/three.js';
import { PLAN } from './layout.js';
import { V, rnd } from './util.js';
/** The mech's two layers. Damage drains the shield first and the rest goes to the armour. `wait`: seconds without a hit before the shield starts to refill, `regen`: how much a second. Armour never refills by itself. */
export const VITAL = { armour: 50, shield: 50, wait: 4, regen: 2.5 };
/** Tuning. `from` and `to` are how far from the island's centre they land, `reach` how near the mech has to come, in metres. */
export const PACK = { n: 3, heal: 25, reach: 24, from: PLAN.crater + 150, to: PLAN.cityR - 110, boss: 260 };
const SIZE = 10, GREEN = [.12, 2.6, .7], _p = V();
function face() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#8f9691'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3b4247'; x.lineWidth = 12; x.strokeRect(6, 6, 116, 116); x.fillStyle = '#04803a'; x.fillRect(50, 26, 28, 76); x.fillRect(26, 50, 76, 28);
  const e = document.createElement('canvas'); e.width = e.height = 128; const y = e.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, 128, 128); y.fillStyle = '#19ff7c'; y.fillRect(50, 26, 28, 76); y.fillRect(26, 50, 76, 28);
  const t = new T.CanvasTexture(c), g = new T.CanvasTexture(e); t.colorSpace = g.colorSpace = T.SRGBColorSpace; return { map: t, emissiveMap: g };
}
export class Packs {
  constructor(g) {
    this.g = g; const box = new T.BoxGeometry(SIZE, SIZE, SIZE), mat = new T.MeshStandardMaterial({ ...face(), roughness: .5, metalness: .15, emissive: 0xffffff, emissiveIntensity: .5 }), tube = new T.CylinderGeometry(3, 5, 170, 20, 1, true).translate(0, 85, 0);
    const glow = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: this.u = { t: { value: 0 } }, vertexShader: 'varying float h;varying vec3 n,v;void main(){h=position.y/170.;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float h;varying vec3 n,v;uniform float t;void main(){float e=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(.08,1.,.42)*e*pow(1.-h,1.6)*(.34+.07*sin(t*3.-h*14.)),1.);}' });
    this.list = Array.from({ length: PACK.n }, () => { const o = new T.Group(), m = new T.Mesh(box, mat); m.position.y = SIZE / 2; m.castShadow = m.receiveShadow = true; o.add(m, new T.Mesh(tube, glow)); o.visible = false; g.eng.scene.add(o); return { o, p: o.position, w: V(), on: false }; });
  }
  /** A clear spot in a street, in slice `i` of the island. */
  spot(i, turn) {
    const { roads } = this.g.city.plan, t = this.g.titan.pos; let best = null;
    for (let k = 0; k < 900; k++) {
      const r = roads[Math.random() * roads.length | 0], f = Math.random(), x = r.ax + (r.bx - r.ax) * f, z = r.az + (r.bz - r.az) * f, R = Math.hypot(x, z); if (r.med || R < PACK.from || R > PACK.to || Math.hypot(x - t.x, z - t.z) < PACK.boss || this.g.city.hit(_p.set(x, 1, z), SIZE * .75)) continue;
      const a = ((Math.atan2(z, x) - turn) / (Math.PI * 2) % 1 + 1) % 1 * PACK.n; if (Math.floor(a) === i && Math.abs(a - i - .5) < .32) return [x, z]; best ||= [x, z];
    } return best;
  }
  scatter() { const turn = rnd(Math.PI * 2); this.list.forEach((k, i) => { const s = this.spot(i, turn); k.on = k.o.visible = !!s; if (!s) return; k.p.set(s[0], 0, s[1]); k.w.set(s[0], SIZE, s[1]); k.o.rotation.y = rnd(Math.PI); }); }
  update(dt) {
    const g = this.g, p = g.pl; this.u.t.value = g.time; if (g.state !== 'fight' || p.hp <= 0) return;
    for (const k of this.list) if (k.on && k.w.distanceTo(p.pos) < PACK.reach) {
      if (p.hp >= VITAL.armour) { if (g.time - (this.full ?? -9) > 4) { this.full = g.time; g.hud.message('ARMOUR FULL', 'Come back when you are damaged', 1.6, 'small'); } continue; }
      const h = Math.min(PACK.heal, VITAL.armour - p.hp); p.hp += h; k.on = k.o.visible = false; g.audio.repair(); g.hud.message(`ARMOUR +${Math.max(1, Math.round(h))}`, '', 1.6, 'small'); g.fx.ring(k.p, 60, 10, .6, [.1, 1.5, .5]); g.fx.glow(p.pos, 34, GREEN, .25); g.fx.sparks(k.w, 34, 60, { r: .4, g: 6, b: 1.8 });
    }
  }
}
