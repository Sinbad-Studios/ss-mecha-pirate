// Player abilities: Broadside, Chain Bind, Mirror Tide. Owns their cooldowns, projectiles and visuals.
import * as T from '../lib/three.js';
import { V, clamp, rnd, segDist, smooth } from './util.js';
const U = v => ({ value: v }), Y = V(0, 1, 0);
export const ABIL = {
  broadside: { cd: 13, name: 'Broadside', shots: 12, node: 25, titan: 26, radius: 62 },
  bind: { cd: 26, name: 'Chain Bind', time: 5, extend: 4 },
  mirror: { cd: 16, name: 'Mirror Tide', time: 2.8, back: 34 },
};
export class Abilities {
  constructor(g) {
    this.g = g; const S = g.eng.scene;
    this.shellMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1.1, 1), new T.MeshBasicMaterial({ color: new T.Color(7, 3, .9), fog: false }), 40); this.shellMesh.frustumCulled = false; S.add(this.shellMesh);
    this.links = new T.InstancedMesh(g.mech.chain.geometry, g.mech.chain.material, 540); this.links.frustumCulled = false; this.links.castShadow = true; this.links.count = 0; S.add(this.links);
    // mirror shield: hex-cell fresnel shell
    this.su = { a: U(0), t: U(0), h: U(0) }; this.shell = new T.Mesh(new T.IcosahedronGeometry(15, 5), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: this.su, vertexShader: `varying vec3 n,v,o;void main(){o=normalize(position);n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`, fragmentShader: `varying vec3 n,v,o;uniform float a,t,h;float hx(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.8660254)),p.x);}float cell(vec2 u){vec2 r=vec2(1.,1.7320508),k=r*.5;vec2 a1=mod(u,r)-k,b1=mod(u-k,r)-k;vec2 g=dot(a1,a1)<dot(b1,b1)?a1:b1;return .5-hx(g);}
      void main(){float f=pow(1.-abs(dot(normalize(n),v)),2.4);float e=1.-smoothstep(.0,.06,cell(vec2(atan(o.z,o.x)*5.5,o.y*9.)));float w=.5+.5*sin(o.y*9.-t*7.);vec3 c=vec3(.25,1.5,1.3);gl_FragColor=vec4(c*(f*1.5+e*(.10+.35*w*f+h*.8)+h*.25)*a,1.);}` })); this.shell.visible = false; this.shell.frustumCulled = false; S.add(this.shell);
    this.step = 0; this.reset();
  }
  reset() { this.cd = { broadside: 0, bind: 0, mirror: 0 }; this.guard = 0; this.volley = 0; this.shells = []; this.pins = null; this.links.count = 0; this.shellMesh.count = 0; this.shell.visible = false; if (this.g.titan) this.g.titan.bound = 0; }
  /** Full cooldown in seconds: always 1 in god mode. */
  max(k) { return this.g.god ? 1 : ABIL[k].cd; }
  /** God mode: every ability is ready 1 real second after use. */
  refill(raw) { this.step = raw; for (const k in this.cd) this.cd[k] = Math.min(this.cd[k], 1); }
  use(a) {
    const g = this.g, t = g.titan, p = g.pl; const ok = k => { if (this.cd[k] > 0) { g.audio.deny(); g.hud.deny(k); return false; } this.cd[k] = this.max(k); return true; };
    if (a.broadside && !p.attached && ok('broadside')) { this.volley = ABIL.broadside.shots; this.vt = 0; }
    if (a.bind) { if (t.dying) return; if (t.root.position.distanceTo(p.pos) > 1500) { g.audio.deny(); g.hud.deny('bind'); } else if (ok('bind')) this.bind(); }
    if (a.mirror && !p.attached && ok('mirror')) { this.guard = ABIL.mirror.time; g.audio.mirror(); g.fx.glow(p.pos, 40, [.6, 3, 2.6], .25); }
  }
  bind() {
    const g = this.g, t = g.titan, stag = t.stag > 0; if (stag) { t.stag += ABIL.bind.extend; g.stagMax = Math.max(g.stagMax, t.stag); } else t.bound = ABIL.bind.time; const ends = [() => t.hand.L.wp, () => t.hand.R.wp, () => t.hand.L.wp, () => t.hand.R.wp, () => t.site.shL.w, () => t.site.shR.w];
    this.pins = { t: 0, d: stag ? ABIL.bind.extend : ABIL.bind.time, l: ends.map((e, i) => { const w = e(), k = i % 2 ? -1 : 1; const s = _a.set(k * rnd(140, 260), 0, i < 2 ? 260 : i < 4 ? -220 : -340).applyAxisAngle(Y, t.yaw); const o = V(w.x + s.x, 0, w.z + s.z); g.fx.boom(_b.copy(o).setY(8), 24); g.fx.dust(o, 28, 3); g.fx.chunks(o, 5, 32, 2.4); return { e, o }; }) }; g.audio.chains(); g.fx.quake(1.5); t.jolt = 1.4; t.roarT = 1.2; g.audio.roar(t.mouth(), .7); g.hud.message(stag ? 'HELD DOWN' : 'CHAINED', stag ? 'More time to cut' : 'It cannot attack', 1.6, 'small');
  }
  /** True when the shield eats a hit. */
  blocks() { if (this.guard <= 0) return false; this.su.h.value = 1; return true; }
  reflect(b) { const g = this.g, t = g.titan, o = t.stag > 0 ? t.wounds[0] : t.nodes.filter(n => n.alive).sort((x, y) => x.w.distanceTo(b.p) - y.w.distanceTo(b.p))[0]; b.dead = b.gone = 1; this.su.h.value = 1; g.audio.reflect(); g.fx.glow(b.p, 26, [.6, 3, 2.6], .2); if (o) g.miss.push({ p: b.p.clone(), v: b.v.clone().multiplyScalar(-1.4), o, t: .15, dmg: ABIL.mirror.back, hot: 1 }); }
  update(dt) {
    const g = this.g, p = g.pl, t = g.titan, F = g.fx, B = ABIL.broadside; for (const k in this.cd) { const b = this.cd[k]; this.cd[k] = Math.max(0, b - (g.god ? this.step : dt)); if (b > 0 && !this.cd[k]) { g.hud.pulse(k); g.audio.lock(); } }
    if (this.volley > 0 && !p.attached) { this.vt -= dt; while (this.vt <= 0 && this.volley > 0) { this.vt += .055; const i = this.volley--, s = i % 2 ? 1 : -1; const m = g.mech.root.localToWorld(_a.set(s * (5 + (i % 3) * 1.6), 3 - (i % 3) * 1.8, 3)); const d = _b.subVectors(g.aimP, m); const L = d.length(); d.normalize(); d.x += rnd(-.022, .022); d.y += rnd(-.022, .022) + Math.min(.03, L * 26e-6); d.z += rnd(-.022, .022); this.shells.push({ p: m.clone(), v: d.setLength(430).clone(), t: 0, r: 0 }); F.glow(m, 7, [3, 1.5, .5], .07, p.vel); F.sparks(m, 4, 60, { size: .35, life: .3 }); F.smoke(m, 5, 1, { c: .55, life: 1, a: .3 }); p.vel.addScaledVector(g.ad, -5); g.mech.broadside(s); F.quake(.55); g.audio.broadside(); } }
    const marks = t.ward ? t.nodes.filter(n => n.alive) : t.stag > 0 ? t.wounds : [];
    for (const s of this.shells) { s.t += dt; s.v.y -= 22 * dt; let bn = null, bc = .9; for (const n of marks) { _f.subVectors(n.w, s.p).normalize(); const c = _f.dot(_d.copy(s.v).normalize()); if (c > bc) { bc = c; bn = n; } } if (bn) { const V0 = s.v.length(); _f.subVectors(bn.w, s.p).setLength(V0); s.v.lerp(_f, 1 - Math.exp(-3.5 * dt)).setLength(V0); } const L = s.v.length() * dt, d = _d.copy(s.v).normalize(); let hit = !(bn && bn.w.distanceTo(s.p) > 50) && t.ray(s.p, d, L) <= L; /* guided shells slip past limbs */ _e.copy(s.p).addScaledVector(s.v, dt); for (const n of t.nodes) if (n.alive && segDist(n.w, s.p, _e, _f) < 30) hit = true; if (this.g.city.hit(_e) || _e.y < 1) hit = true; s.p.copy(_e); s.r -= dt; if (s.r <= 0) { s.r = .025; F.add(0, s.p, null, { life: .8, size: 1.2, grow: 4, r: .5, g: .48, b: .46, a: .4 }); F.glow(s.p, 8, [4, 1.6, .4], .07); } if (hit || s.t > 4) { s.dead = 1; g.city.surface(s.p, s.v); F.boom(s.p, 12, { nosmoke: 0 }); g.city.blast(s.p, s.v); F.light(s.p, 2.2e4, .3); g.audio.boom(s.p, .8); for (const n of t.nodes) if (n.alive && n.w.distanceTo(s.p) < B.radius) g.hitNode(n, B.node); if (!t.ward && t.dist(s.p) < 22) g.dmgTitan(B.titan, s.p); for (const b of g.bolts) if (b.p.distanceTo(s.p) < B.radius) b.dead = 1; } }
    this.shells = this.shells.filter(s => !s.dead); this.shellMesh.count = Math.min(40, this.shells.length); for (let i = 0; i < this.shellMesh.count; i++)this.shellMesh.setMatrixAt(i, _m.makeTranslation(this.shells[i].p)); this.shellMesh.instanceMatrix.needsUpdate = true;
    if (this.guard > 0) this.guard -= dt; const ga = clamp(this.guard * 4) * (this.guard > 0 ? 1 : 0); this.shell.visible = ga > .01; this.su.a.value = ga; this.su.t.value = g.time; this.su.h.value *= Math.exp(-6 * dt); if (this.shell.visible) { this.shell.position.copy(p.pos); this.shell.scale.setScalar(1 + (1 - ga) * .3); }
    if (this.pins) { const q = this.pins; q.t += dt; let n = 0; if (q.t > q.d || t.dying) { for (const l of q.l) F.sparks(l.e(), 16, 40); g.audio.clank(); this.pins = null; } else for (const l of q.l) { const e = l.e(), k = smooth(0, .3, q.t), end = _a.lerpVectors(l.o, e, k), L = l.o.distanceTo(end), N = Math.min(90, L / 9 | 0); _b.subVectors(end, l.o).normalize(); _q.setFromUnitVectors(Y, _b); for (let i = 0; i < N && n < 540; i++) { _d.copy(l.o).addScaledVector(_b, (i + .5) * L / N); _d.y -= Math.sin((i + .5) / N * Math.PI) * 6 * (1 + Math.sin(g.time * 30 + i) * .15); this.links.setMatrixAt(n++, _m.compose(_d, _q2.copy(_q).multiply(_q3.setFromAxisAngle(Y, i % 2 ? 0 : 1.57)), _s.setScalar(8))); } } this.links.count = n; this.links.instanceMatrix.needsUpdate = true; }
  }
}
const _a = V(), _b = V(), _d = V(), _e = V(), _f = V(), _s = V(), _m = new T.Matrix4(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
