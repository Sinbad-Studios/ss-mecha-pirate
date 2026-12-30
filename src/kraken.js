// DREADTIDE, the second boss: thirty tentacles under an armoured head. Every joint is placed directly in the world, so any tentacle can follow any curve.
// It answers to the same calls as the titan (nodes, wounds, ward, stag, ray, dist, footing...), so the rest of the game treats both alike.
import * as T from '../lib/three.js';
import { CRUISE, K, V, clamp, lerp, damp, smooth, rnd, angDiff, segDist, rayCapsule, dampV, pick } from './util.js';
import { Beam } from './fx.js';
import { smash } from './impact.js';
import { Titan, armour } from './titan.js';
const U = v => ({ value: v }), Y = V(0, 1, 0), WALK = 26; // m/s
/** Metres the body floats at: fighting, with its ward broken, dead, and before it has risen. */
const FLOAT = 460, SLUMP = 265, FALLEN = 120, BURIED = -760;
const STUMP = 4, KNOT = 6; // joints: where a tentacle comes off, and where its wardstone sits
/** Beams from the raised tentacles: how many each round, seconds to charge and fire, damage a second for one and at most for several at once (the titan's beam does 26), reach in metres, and how fast they turn after the mech in radians a second. */
/** Beams: `track` is how fast each one closes on the mech, as a share of its normal flying speed. A dodge roll shakes them all off: they hold still for `lose` seconds from its start. */
export const RAYS = { n: [3, 4, 5], charge: 1.7, fire: [3.6, 4.2, 4.8], dmg: 6, most: 10, reach: 1900, track: 1, lose: .7, hit: 13 };
/** A caught mech is hurt a little every second and thrown after `hold` seconds, unless the player presses roll, boost or slash `mash` times. */
/** Ink: seconds it is sprayed, seconds the cloud then hangs in the air, and its size in metres. It stays where it was sprayed. */
const INK = { spray: 1.6, stay: 8, r: 250 };
const GRAB = { chase: 3, speed: 235, hold: 4, dmg: 6, mash: 5 };
const ROUNDS = [{ nodes: 3, atk: ['smash', 'rays', 'lash'], cd: 2.6 }, { nodes: 4, atk: ['smash', 'rays', 'lash', 'grab', 'ink'], cd: 1.9 }, { nodes: 4, atk: ['smash', 'rays', 'rays', 'lash', 'grab', 'ink'], cd: 1.2 }];
/** Tentacle radius at `s` (0 root to 1 tip) as a share of its widest. */
const girth = s => (1 - s) ** .75 * .8;
export class Kraken {
  constructor(game, gltf, meta, tex) {
    this.g = game; this.fx = game.fx; this.city = game.city; this.time = 0; this.root = new T.Group(); this.pos = this.root.position; this.yaw = 0; this.vel = V(); this.q = new T.Quaternion(); this.c = V(0, FLOAT, 0); this.h = FLOAT; this.N = meta.joints;
    let m; gltf.scene.traverse(o => { if (o.isSkinnedMesh) m = o; }); this.mesh = m; m.removeFromParent(); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1); m.updateMatrixWorld(true); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    const sk = m.skeleton, at = {}; sk.bones.forEach((b, i) => { at[b.name] = i; b.matrixWorldAutoUpdate = false; }); m.bind(sk, new T.Matrix4()); this.body = sk.bones[at.body]; sk.boneInverses[at.body].identity();
    this.arms = meta.chains.map((c, n) => {
      const L = c.len * K, bones = Array.from({ length: this.N }, (_, i) => { const j = at[`t${n}_${i}`]; sk.boneInverses[j].makeTranslation(-c.root[0], -c.root[1] + c.len * i / this.N, -c.root[2]); return sk.bones[j]; });
      return { role: c.role, out: c.out, L, seg: L / this.N, r: c.r * K, root: V(...c.root).multiplyScalar(K), bones, p: Array.from({ length: this.N + 1 }, () => V()), q: Array.from({ length: this.N + 1 }, () => V()), a: V(), ph: n * 2.4, foot: V(), from: V(), to: V(), t: 1, lift: 0, act: null, cut: this.N, mid: V(), rad: 0, id: n, side: c.out < 0 ? -1 : 1 };
    });
    this.legs = this.arms.filter(a => a.role === 'leg'); this.free = this.arms.filter(a => a.role === 'free'); this.nodes = game.gravemaw.nodes; this.say = SAY; this.name = 'Dreadtide'; this.pl = V();
    this.material(tex); game.eng.scene.add(m); this.analyse(at); this.pieces(at); this.beams = Array.from({ length: 5 }, () => new Beam(game.eng.scene, [.10, .75, 1], [.7, 1, 1])); this.hand = { L: { wp: V(), v: V() }, R: { wp: V(), v: V() } }; this.beamA = 0; m.visible = false;
    // the very end of a tentacle, wound round a caught mech
    const P = Array.from({ length: 40 }, (_, i) => { const u = i / 39, an = u * Math.PI * 5.4, R = 7.6 - u * 1.2; return V(Math.cos(an) * R, -6 + u * 11, Math.sin(an) * R); }), cg = new T.TubeGeometry(new T.CatmullRomCurve3(P), 150, 1, 12), cp = cg.attributes.position, cu = cg.attributes.uv, cn = cg.attributes.normal; for (let i = 0; i < cp.count; i++) { const w = 1.9 * (1 - cu.getX(i)) ** .7 + .15; cp.setXYZ(i, cp.getX(i) + cn.getX(i) * (w - 1), cp.getY(i) + cn.getY(i) * (w - 1), cp.getZ(i) + cn.getZ(i) * (w - 1)); cu.setXY(i, cu.getX(i) * 9, cu.getY(i) * .5); }
    this.coil = new T.Mesh(cg, new T.MeshStandardMaterial({ color: 0x2b2531, roughness: .4, metalness: .15, normalMap: tex.rock_n, envMapIntensity: 1.5, emissive: 0x04201f, emissiveIntensity: .4 })); this.coil.castShadow = true; this.coil.visible = false; game.eng.scene.add(this.coil);
  }
  material(tex) {
    for (const k of ['rock_n', 'rock_d']) tex[k].wrapS = tex[k].wrapT = T.RepeatWrapping;
    const g = this.mesh.geometry; g.setAttribute('along', g.attributes.uv1); g.deleteAttribute('uv1'); this.u = { uT: U(0), uGlow: U(1), uWard: U(1), uDead: U(0), uClose: U(0), uHit: U(new T.Vector4()), uW: U(Array.from({ length: 6 }, () => new T.Vector4())), tRn: U(tex.rock_n) };
    const m = this.mesh.material = new T.MeshStandardMaterial({ map: tex.kraken_d, normalMap: tex.kraken_n, roughnessMap: tex.kraken_orm, metalnessMap: tex.kraken_orm, aoMap: tex.kraken_orm, emissiveMap: tex.kraken_e, emissive: 0xffffff, roughness: 1, metalness: 1, envMapIntensity: 1.5 }); m.normalScale.set(1.3, 1.3);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); s.vertexShader = 'attribute vec2 along;varying float vA;varying vec3 vR,vRn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=along.x;vR=position;vRn=normal;');
      s.fragmentShader = `varying float vA;varying vec3 vR,vRn;uniform float uT,uGlow,uWard,uDead,uClose;uniform vec4 uW[6],uHit;uniform sampler2D tRn;vec3 tri(vec3 p,vec3 b){return (texture2D(tRn,p.zy)*b.x+texture2D(tRn,p.xz)*b.y+texture2D(tRn,p.xy)*b.z).xyz*2.-1.;}\n` + s.fragmentShader
        // pores and creases, so the hide holds up from a few metres away
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {vec3 bw=pow(abs(vRn),vec3(4.));bw/=bw.x+bw.y+bw.z;vec2 dn=tri(vR*.05,bw).xy*.45+tri(vR*.26,bw).xy*.4;vec3 tx=normalize(cross(normal,vec3(.13,.99,.05)));vec3 ty=cross(normal,tx);normal=normalize(normal+(tx*dn.x+ty*dn.y)*faceDirection);}`)
        // light runs down each tentacle in waves; the head breathes slowly
        .replace('#include <emissivemap_fragment>', `vec3 em=texture2D(emissiveMap,vEmissiveMapUv).rgb;em*=em;float pl=vA<0.?.8+.3*sin(uT*1.3):.35+1.5*pow(.5+.5*sin(vA*9.-uT*2.4+floor(vR.x*.05)),4.);totalEmissiveRadiance=em*pl*uGlow*5.*(1.-uDead);
          if(vA<0.){for(int i=0;i<6;i++){float w=uW[i].w;if(w>.5){float r=distance(vR,uW[i].xyz)/w;if(r<2.){vec3 bq=pow(abs(vRn),vec3(4.));float n=tri(vR*.07,bq/(bq.x+bq.y+bq.z)).x*.5+.5;float k=smoothstep(1.,.45,r+n*.35);diffuseColor.rgb*=1.-smoothstep(1.7,.8,r)*.8;totalEmissiveRadiance=mix(totalEmissiveRadiance,mix(vec3(1.4,.12,.015),vec3(3.4,1.5,.45),k)*(k*3.2+smoothstep(1.7,.9,r)*(1.-smoothstep(.3,.6,n))*1.2)*(.75+.25*sin(uT*9.))*(1.-uClose*(.55+.37*k)),smoothstep(2.,1.2,r));}}}float hd=distance(vR,uHit.xyz);totalEmissiveRadiance+=vec3(1.6,.9,.5)*uHit.w*exp(-hd*hd*.004);}
          {float fr=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);totalEmissiveRadiance+=vec3(.30,.18,1.)*uWard*pow(fr,1.5)*(.14+.36*(.55+.45*sin(vR.y*.12-uT*5.)));}`);
    }; m.customProgramCacheKey = () => 'kraken';
  }
  /** The light it throws on the streets at dusk. */
  get glow() { return { pos: this.pos, color: [.07, .42, .85], heat: .7 * this.u.uGlow.value * (1 - this.u.uDead.value) }; }
  /** Spots on the head: wounds, and points other code asks for. Found by casting onto the armour from outside. */
  analyse() {
    const g = this.mesh.geometry, p = g.attributes.position, al = g.attributes.along, ix = g.index.array, ray = new T.Ray(), A = V(), B = V(), C = V(), h = V(), tri = []; for (let i = 0; i < ix.length; i += 3) if (al.getX(ix[i]) < -.5) tri.push(ix[i], ix[i + 1], ix[i + 2]);
    const spot = (at, d) => { d.normalize(); ray.origin.copy(at).addScaledVector(d, 400); ray.direction.copy(d).negate(); let L = 1e9; const s = { p: at.clone(), n: d.clone(), w: V(), wn: V() }; for (let i = 0; i < tri.length; i += 3) { A.fromBufferAttribute(p, tri[i]); B.fromBufferAttribute(p, tri[i + 1]); C.fromBufferAttribute(p, tri[i + 2]); if (ray.intersectTriangle(A, B, C, true, h)) { const l = h.distanceTo(ray.origin); if (l < L) { L = l; s.p.copy(h); s.n.subVectors(B, A).cross(C.sub(A)).normalize().lerp(d, .4).normalize(); } } } return s; };
    const brow = spot(V(0, 60, -5), V(0, 1, .75)); this.site = { chest: brow, wChest: brow, wL: spot(V(0, 34, 18), V(1, .25, .2)), wR: spot(V(0, 34, 18), V(-1, .25, .2)), wBack: spot(V(0, 80, -70), V(0, 1, -.1)), wUnder: spot(V(-2, -20, -27), V(0, -1, 0)) }; this.site.shL = this.site.wL; this.site.shR = this.site.wR;
    const at = V(); for (const k of ['wChest', 'wL', 'wR', 'wBack', 'wUnder']) { const s = this.site[k], id = new Map(), t = []; for (let i = 0; i < tri.length; i += 3) { if (!(at.fromBufferAttribute(p, tri[i]).distanceTo(s.p) < 19)) continue; for (let j = i; j < i + 3; j++) { if (!id.has(tri[j])) id.set(tri[j], id.size); t.push(id.get(tri[j])); } } const v = [...id.keys()]; s.skin = { mesh: this.mesh, v, w: v.map(() => V()), tri: t }; s.spine = { mesh: this.mesh, v: [], w: [], tri: [] }; }
    this.head = [[V(0, 18, 28), V(0, 88, -82), 60]].map(([a, b, r]) => ({ a: 'head', A: a, B: b, r: r * K, wa: V(), wb: V() })); for (const a of this.arms) a.caps = a.role === 'feeler' ? [] : Array.from({ length: 8 }, (_, i) => ({ a: 'tentacle', arm: a, i: i * 2, r: a.r * girth(i / 8 + .06), wa: V(), wb: V() })); this.caps = [];
  }
  /** Cut tentacles fall as separate meshes that borrow the same geometry, one tentacle's triangles each. */
  pieces(at) {
    const g = this.mesh.geometry, si = g.attributes.skinIndex, ix = g.index.array, own = {}, tris = {}; this.free.forEach(a => { tris[a.id] = []; for (let i = 0; i < this.N; i++) own[at[`t${a.id}_${i}`]] = a.id; }); for (let i = 0; i < ix.length; i += 3) { const o = own[si.getX(ix[i])]; if (o !== undefined) tris[o].push(ix[i], ix[i + 1], ix[i + 2]); }
    for (const a of this.free) a.index = new T.BufferAttribute(new Uint32Array(tris[a.id]), 1); const sk = this.mesh.skeleton; this.at = at;
    this.parts = Array.from({ length: 4 }, () => { const geo = new T.BufferGeometry(); for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]); geo.setIndex(this.free[0].index); const bones = sk.bones.map(() => { const b = new T.Bone(); b.matrixWorld.makeScale(0, 0, 0); return b; }), m = new T.SkinnedMesh(geo, this.mesh.material); m.bind(new T.Skeleton(bones, sk.boneInverses), new T.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; this.g.eng.scene.add(m); return { m, bones, t: -1, a: null, p: [], o: [] }; }); this.parti = 0;
  }
  /** The tentacle comes off at the stump: what is beyond it becomes a loose, falling chain. */
  sever(a) {
    if (a.cut <= KNOT) return; const P = this.parts[this.parti = (this.parti + 1) % this.parts.length]; a.act = null; a.cut = STUMP; a.back = 0; P.a = a; P.t = 0; P.hit = 0; P.m.geometry.setIndex(a.index); P.m.visible = true; for (const b of P.bones) b.matrixWorld.makeScale(0, 0, 0); this.way(a, _a);
    P.p = a.p.slice(STUMP).map(p => p.clone()); P.o = P.p.map((p, i) => p.clone().addScaledVector(_a, -.35 - i * .02)); const c = P.p[0]; this.fx.boom(c, 60); this.fx.glow(c, 300, [.6, 2.4, 3], .4); this.fx.sparks(c, 90, 130, { r: 1, g: 6, b: 7, size: 1.2, life: 1.6 }); this.fx.chunks(c, 10, 40, 2.4); this.fx.smoke(c, 60, 6, { c: .06, life: 4, a: .7 });
  }
  fall(P, dt) {
    if (P.t < 0) return; P.t += dt; const a = P.a, n = P.p.length, sink = Math.max(0, P.t - 7) * 16, h = Math.min(dt, 1 / 30); if (P.t > 14) { P.t = -1; P.m.visible = false; return; }
    if (dt > 0) { for (let i = 0; i < n; i++) { const p = P.p[i], o = P.o[i], lo = a.r * girth((i + STUMP) / this.N) - sink; _a.subVectors(p, o).multiplyScalar(p.y <= lo + 1 ? .86 : .996); o.copy(p); p.add(_a); p.y -= 42 * h * h; } for (let k = 0; k < 14; k++) { for (let i = 1; i < n; i++) { _a.subVectors(P.p[i], P.p[i - 1]); const e = (_a.length() - a.seg) / a.seg * .5; _a.setLength(a.seg * e); P.p[i - 1].add(_a); P.p[i].sub(_a); } for (let i = 1; i < n - 1; i++) { _a.addVectors(P.p[i - 1], P.p[i + 1]).multiplyScalar(.5); P.p[i].lerp(_a, .012); } for (let i = 0; i < n; i++) { const lo = a.r * girth((i + STUMP) / this.N) - sink; if (P.p[i].y < lo) P.p[i].y = lo; } } }
    for (let i = 0; i < n; i++) if (!(P.hit >> i & 1) && P.p[i].y < a.r + 14) { P.hit |= 1 << i; const q = _c.copy(P.p[i]).setY(3); this.city.crush(q.x, q.z, a.r + 14); this.fx.dust(q, 60, 4); if (i % 4 === 0) { this.fx.quake(1.6, q); this.g.audio.stomp(q.clone()); } }
    const s = _s.set(0, -1, 0); for (let i = 0; i < this.N; i++) { const j = i - STUMP, b = P.bones[this.at[`t${a.id}_${i}`]].matrixWorld; if (j < 0) { b.makeScale(0, 0, 0).setPosition(P.p[0]); continue; } const d = _d; if (j < n - 1) d.subVectors(P.p[j + 1], P.p[j]).normalize(); this.frame(b, P.p[j], d, s); }
  }
  /** Bone matrix at `o` pointing along `d`, suckers towards `s`, which is carried along to the next bone. */
  frame(m, o, d, s) { s.addScaledVector(d, -s.dot(d)); if (s.lengthSq() < 1e-4) s.set(d.y, d.z, d.x).addScaledVector(d, -(d.x * d.y + d.y * d.z + d.z * d.x)); s.normalize(); const x = _a.crossVectors(d, s), e = m.elements; e[0] = x.x * K; e[1] = x.y * K; e[2] = x.z * K; e[3] = 0; e[4] = -d.x * K; e[5] = -d.y * K; e[6] = -d.z * K; e[7] = 0; e[8] = -s.x * K; e[9] = -s.y * K; e[10] = -s.z * K; e[11] = 0; e[12] = o.x; e[13] = o.y; e[14] = o.z; e[15] = 1; }
  show(b) { this.mesh.visible = b; this.coil.visible = false; if (!b) { for (const P of this.parts) { P.t = -1; P.m.visible = false; } for (const q of this.beams) q.m.visible = false; } }
  /** `buried` leaves it under the city, to come up as `this.up` goes from 0 to 1. */
  reset(buried) {
    this.pos.set(0, 0, 0); this.vel.set(0, 0, 0); this.yaw = Math.atan2(this.g.start.x, this.g.start.z); this.up = buried ? 0 : 1; this.h = buried ? BURIED : FLOAT; this.atk = null; this.cloud = null; this.cd = 3; this.last = ''; this.stag = this.dead = this.jolt = this.roarT = this.roar = 0; this.dying = false; this.torn = null; this.wounds = []; this.round = 0; this.hp = 1700; this.ward = 1; this.u.uWard.value = 1; this.u.uDead.value = 0; for (const w of this.u.uW.value) w.w = 0;
    this.show(true); for (const P of this.parts) { P.t = -1; P.m.visible = false; } for (const n of this.nodes) { n.alive = false; n.o.visible = false; } for (const a of this.arms) { a.act = null; a.cut = this.N; a.back = 0; } for (const a of this.legs) { this.home(a, a.foot); a.t = 1; a.lift = 0; if (!buried) this.city.crush(a.foot.x, a.foot.z, a.r * .8); } this.fresh = true; this.update(0, this.g.start, false);
  }
  raiseWard(r, frac = 1) {
    this.round = r; this.ward = 1; this.stag = 0; this.wounds = []; for (const w of this.u.uW.value) w.w = 0; const n = Math.max(3, Math.ceil(ROUNDS[r].nodes * frac)), whole = () => this.free.filter(a => a.cut >= this.N || a.back);
    // lost tentacles grow back, but only as many as the round needs
    for (const a of this.free) if (whole().length < n + 3 && a.cut < this.N) a.back = 1;
    const front = whole().filter(a => a.L > 700).sort((a, b) => Math.abs(a.out) - Math.abs(b.out)); this.nodes.forEach((k, i) => { const a = i < n ? front[i] : null; k.alive = !!a; k.o.visible = !!a; k.arm = a; k.at = null; if (a) { k.site = a; k.max = k.hp = 230 + r * 45; k.grow = 0; } }); armour(this.nodes);
  }
  nodeDown(n) { if (n.arm) this.sever(n.arm); n.arm = null; }
  /** Heading of tentacle `a`, in world terms. */
  way(a, o) { const h = this.yaw + a.out; return o.set(Math.sin(h), 0, Math.cos(h)); }
  home(a, o) { const h = this.yaw; o.copy(a.root).setY(0).applyAxisAngle(Y, h); const k = a.L * (.42 + .05 * Math.sin(a.ph)); this.way(a, _a); return o.addScaledVector(_a, k).add(this.pos).addScaledVector(this.vel, 1.6); }
  // --- curves --------------------------------------------------------------
  /** From the root over an arch down to ground point `g`, then trailing along the ground. Fills `o`. */
  arch(a, g, lift, o) {
    const r = a.a, t = this.time, n = _n.subVectors(g, r).setY(0), D = n.length() || 1; n.divideScalar(D); const sd = _s.set(n.z, 0, -n.x), h = r.y - lift, sw = Math.sin(t * .7 + a.ph) * 16; const M = 22, E = 16, P = _poly;
    for (let i = 0; i <= M; i++) { const u = i / M, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u; const f = b1 * .42 * D + b2 * 1.02 * D + b3 * D, y = b0 * r.y + b1 * (r.y + 70 + sw * .6) + b2 * (lift + h * .42) + b3 * lift; P[i].set(r.x + n.x * f, y, r.z + n.z * f).addScaledVector(sd, (b1 + b2) * sw); }
    let hd = 0; for (let i = 1; i <= E; i++) { hd += a.side * (.015 + i * .012) * (1.2 + Math.sin(t * .5 + a.ph * 1.7)); const c = Math.cos(hd), s = Math.sin(hd), l = a.L * .035; P[M + i].copy(P[M + i - 1]).addScaledVector(n, c * l).addScaledVector(sd, s * l); P[M + i].y = lift * (1 - i / E * .8) + Math.max(0, i - 9) ** 2 * (.55 + .4 * Math.sin(t * .9 + a.ph)); }
    for (let k = 0; k < 5; k++)for (let i = 1; i < M + E; i++) P[i].lerp(_a.addVectors(P[i - 1], P[i + 1]).multiplyScalar(.5), .6);
    return this.along(a, P, M + E, o);
  }
  /** Lay the chain's joints at equal steps down polyline `P`, resting on the ground, not in it. */
  along(a, P, last, o) {
    let j = 0; o[0].copy(P[0]); for (let i = 1; i <= this.N; i++) { const q = o[i].copy(o[i - 1]); while (j < last && q.distanceTo(P[j + 1]) < a.seg) j++; if (j >= last) { q.addScaledVector(_d.subVectors(P[last], P[last - 1]).normalize(), a.seg); } else { const A = _a.copy(j ? P[j] : P[0]), B = P[j + 1]; let lo = 0, hi = 1; if (A.distanceTo(q) < a.seg) for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; _b.lerpVectors(A, B, m).distanceTo(q) < a.seg ? lo = m : hi = m; } q.lerpVectors(A, B, hi); } q.y = Math.max(q.y, a.r * girth(i / this.N)); } return o;
  }
  /** Free in the air: heading and rise change smoothly down the length, with waves running to the tip. */
  wave(a, o, up, pull) {
    const t = this.time, f = a.role === 'feeler', n = this.N, h0 = this.yaw + a.out; o[0].copy(a.a); const to = Math.atan2(this.pl.x - a.a.x, this.pl.z - a.a.z), turn = clamp(angDiff(h0, to), -.9, .9) * pull; const sway = Math.sin(t * .31 + a.ph * 1.3);
    for (let i = 0; i < n; i++) {
      const s = i / n, az = h0 + turn * smooth(0, .6, s) + Math.sin(t * .8 + a.ph - s * 4.2) * (.15 + s * .75) + a.side * sway * s * .7; let el;
      if (f) el = -1.2 + Math.sin(t * 1.1 + a.ph - s * 5) * (.15 + s * .55); else el = lerp(-.45, up + sway * .25, smooth(.02, .42, s)) + Math.sin(t * .95 + a.ph * 2 - s * 4.8) * (.1 + s * .5) - smooth(.45, 1, s) * (1.5 + .9 * Math.sin(t * .43 + a.ph));
      const c = Math.cos(el); o[i + 1].copy(o[i]).add(_a.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c).multiplyScalar(a.seg)); const lo = a.r * girth(s) + 4; if (o[i + 1].y < lo) o[i + 1].y = lo;
    } return o;
  }
  // --- per frame -----------------------------------------------------------
  update(dt, pl, active) {
    this.time += dt; const t = this.time, U_ = this.u, stag = this.stag > 0, dy = this.dying; this.pl.copy(pl); U_.uT.value = t; this.g.gravemaw.u.uT.value = t; U_.uHit.value.w *= Math.exp(-7 * dt); this.jolt *= Math.exp(-2.5 * dt); this.roarT = Math.max(0, this.roarT - dt); this.roar = damp(this.roar, this.roarT > 0 ? 1 : 0, 3.5, dt);
    U_.uWard.value = damp(U_.uWard.value, this.ward && this.up > .9 ? 1 : 0, 5, dt); U_.uClose.value = damp(U_.uClose.value, this.g.pl?.attached ? 1 : 0, 6, dt); U_.uGlow.value = damp(U_.uGlow.value, 1 + this.round * .2 + this.roar * .8 - (stag ? .55 : 0), 3, dt); if (dy) { this.dead = Math.min(1, this.dead + dt * .13); U_.uDead.value = smooth(.45, 1, this.dead); }
    const dx = pl.x - this.pos.x, dz = pl.z - this.pos.z, d = Math.hypot(dx, dz), ang = angDiff(this.yaw, Math.atan2(dx, dz)), free = active && !stag && !dy && this.up >= 1;
    // heading and walk
    if (free) this.yaw += clamp(ang, -.14, .14) * dt; const go = free && d > 780 && Math.hypot(this.pos.x, this.pos.z) < 700 ? WALK : 0; _a.set(dx, 0, dz).setLength(go || 1e-6); this.vel.lerp(_a, 1 - Math.exp(-.7 * dt)); this.pos.addScaledVector(this.vel, dt);
    const to = this.up < 1 ? lerp(BURIED, FLOAT, smooth(0, 1, this.up)) : dy ? FALLEN : stag ? SLUMP : FLOAT; this.h = this.up < 1 ? to : damp(this.h, to, dy ? .55 : stag ? 1.6 : .9, dt); const calm = stag || dy ? .3 : 1, j = this.jolt * Math.sin(t * 38);
    this.c.set(this.pos.x, this.h + (Math.sin(t * .6) * 13 + Math.sin(t * .23) * 9) * calm, this.pos.z); this.tilt = damp(this.tilt || 0, stag ? .16 : this.roar * -.3, 2, dt); this.q.setFromEuler(_e.set(.04 + this.tilt + Math.sin(t * .47) * .035 * calm + this.vel.length() * .003 + j * .01, this.yaw + Math.sin(t * .29) * .03 * calm, Math.sin(t * .37) * .04 * calm + j * .02 + this.dead * .4));
    this.body.matrixWorld.compose(this.c, this.q, _k.setScalar(K)); for (const a of this.arms) a.a.copy(a.root).applyQuaternion(this.q).add(this.c);
    if (stag) { this.stag -= dt; if (this.stag <= 0) this.g.onRecover(); }
    // walking tentacles
    let up = this.legs.filter(a => a.t < 1).length; this.legs.forEach((a, i) => {
      if (a.t >= 1) { this.home(a, _c); if (up < 3 && !stag && !dy && this.up >= 1 && this.legs[i ^ 1].t >= 1 && Math.hypot(_c.x - a.foot.x, _c.z - a.foot.z) > 75) { a.t = 0; a.from.copy(a.foot); up++; } }
      else { a.t = Math.min(1, a.t + dt / 1.9); this.home(a, a.to); a.foot.lerpVectors(a.from, a.to, smooth(.1, .85, a.t)); a.lift = Math.sin(Math.PI * a.t ** .8) * 130; if (a.t >= 1) { a.lift = 0; this.land(a.foot, a.r); } } this.arch(a, a.foot, a.lift, a.q);
    });
    if (free) { if (this.atk) this.run(dt, pl, d); else if ((this.cd -= dt) <= 0) this.choose(pl, d); }
    const held = this.g.pl?.held; this.coil.visible = !!held; if (held) { this.coil.position.copy(this.g.pl.pos); this.coil.rotation.set(.12, t * .5, .1); this.coil.scale.setScalar(1 + .7 * Math.exp(-held.held * 7) + .04 * Math.sin(t * 9)); }
    const dg = this.g.pl?.dodge || 0; this.lost = dg > (this.dg || 0) ? RAYS.lose : Math.max(0, (this.lost || 0) - dt); this.dg = dg;
    this.murk(dt); this.burn = RAYS.most * dt; for (const a of this.arms) {
      if (a.back) { a.cut = Math.min(this.N, a.cut + dt * 4.5); if (a.cut >= this.N) a.back = 0; }
      let rate = 5; if (a.act) { a.act.t += dt; rate = this[a.act.n](a, a.act, dt); } else if (a.role !== 'leg') { const limp = stag || dy; this.wave(a, a.q, limp ? -.95 : .55 + .35 * Math.sin(a.ph * 3.1) + this.roar * .45, limp ? 0 : Math.abs(a.out) < 1 ? .6 : .15); if (limp) rate = 2; if (this.g.pl?.attached) { this.part(a, this.g.pl.pos); rate = 6; } }
      this.settle(a, this.fresh || a.role === 'leg' ? 1 : 1 - Math.exp(-rate * dt)); this.shape(a);
    }
    for (const q of this.beams) if (q.a) { q.a = Math.max(0, q.a - dt * 5); q.set(q.from, q.end, 3 * q.a, .42 * q.a, t); } for (const P of this.parts) this.fall(P, dt); this.fresh = false;
    for (const c of this.head) { this.world(c.A, c.wa); this.world(c.B, c.wb); } for (const k in this.site) { const s = this.site[k]; this.world(s.p, s.w); s.wn.copy(s.n).applyQuaternion(this.q); } this.hand.L.wp.copy(this.legs[0].p[7]); this.hand.R.wp.copy(this.legs[1].p[7]);
    for (const n of this.nodes) if (n.o.visible && n.arm) { const a = n.arm, e = a.bones[KNOT].matrixWorld.elements; n.grow = Math.min(1, n.grow + dt * 1.4); n.wn.set(e[8], e[9], e[10]).normalize(); n.o.position.copy(a.p[KNOT]).addScaledVector(n.wn, a.r * girth(KNOT / this.N) * .55); n.w.copy(n.o.position).addScaledVector(n.wn, 24); n.o.quaternion.setFromUnitVectors(Y, n.wn); n.o.scale.setScalar(n.grow * K); n.u.h.value *= Math.exp(-9 * dt); }
  }
  world(p, o) { return o.copy(p).multiplyScalar(K).applyQuaternion(this.q).add(this.c); }
  // --- attacks -------------------------------------------------------------
  cancel() { this.atk = null; this.cd = 1.5; for (const a of this.arms) if (a.act) { if (a.act.held) this.letGo(a.act); a.act = null; } }
  /** Whole tentacles with nothing to do. */
  idle() { return this.free.filter(a => !a.act && a.cut >= this.N); }
  /** How far `a` would have to turn from the way it naturally points to face `p`: tentacles at the back cover what is behind. */
  off(a, p) { return angDiff(this.yaw + a.out, Math.atan2(p.x - a.a.x, p.z - a.a.z)); }
  choose(pl, d) {
    const R = ROUNDS[this.round], G = this.g; let o = R.atk.filter(n => n !== this.last); if (d > 900) o = o.filter(n => n === 'rays' || n === 'ink'); else if (d < 480) o.push('smash', 'lash'); if (!this.idle().some(a => this.canGrab(a, pl))) o = o.filter(n => n !== 'grab'); let n = this.force || pick(o.length ? o : ['rays']); this.force = null;
    const all = this.idle(), near = all.filter(a => a.L > 780 && Math.abs(this.off(a, pl)) < 1.3).sort((a, b) => Math.abs(this.off(a, pl)) - Math.abs(this.off(b, pl))); this.last = n; const T_ = this.atk = { n, t: 0, arms: [] }, add = (a, act) => { a.act = { t: 0, n, ...act }; T_.arms.push(a); };
    if (n === 'smash') { const k = 1 + this.round; for (let i = 0; i < k && near.length; i++) { const a = near.splice(Math.min(near.length - 1, Math.random() * 2 | 0), 1)[0]; add(a, { t: -i * .55, aim: i }); } }
    else if (n === 'lash') { // one from the side the player is on; later one from the back comes round the other way
      const L = all.filter(a => a.L > 780).sort((a, b) => Math.abs(this.off(a, pl)) - Math.abs(this.off(b, pl))), a = L[Math.min(L.length - 1, Math.random() * 3 | 0)]; if (a) add(a, { dir: -Math.sign(this.off(a, pl)) || 1 }); if (a && this.round > 0) { const b = L.filter(b => b !== a && Math.abs(b.out) > 1.6 && Math.sign(b.out) !== Math.sign(a.out))[0]; if (b) add(b, { t: -.9, dir: -Math.sign(this.off(b, pl)) || 1 }); } }
    else if (n === 'rays') { const u = all.sort((a, b) => b.p[this.N].y - a.p[this.N].y).slice(0, RAYS.n[this.round]); u.forEach((a, i) => { const f = u.length > 1 ? i / (u.length - 1) * 2 - 1 : 0; add(a, { t: -i * .12, beam: this.beams[i], miss: (f < 0 ? -.12 : .12) + f * .22, d: V(), go: 0 }); }); }
    else if (n === 'grab') { const a = all.filter(a => this.canGrab(a, pl)).sort((a, b) => Math.abs(this.off(a, pl)) - Math.abs(this.off(b, pl)))[0]; if (a) add(a, { at: a.p[this.N].clone(), held: 0, hits: 0 }); }
    if (n !== 'ink' && !T_.arms.length) { this.atk = null; this.cd = .5; return; } G.onTelegraph({ smash: 'smash', lash: 'lash', rays: 'rays', grab: 'grab', ink: 'ink' }[n]); if (n === 'rays') G.audio.charge(this.mouth(), RAYS.charge);
  }
  run(dt, pl) {
    const A = this.atk; A.t += dt; if (A.n === 'ink') { this.ink(A, pl, dt); if (A.t < .9 + INK.spray) return; } else if (A.arms.some(a => a.act)) return; this.atk = null; this.cd = ROUNDS[this.round].cd * rnd(.8, 1.2) * (A.n === 'ink' ? .3 : 1);
  }
  /** Raised high along heading `hd`, tip curled back by `curl`. */
  rear(a, hd, curl) { a.q[0].copy(a.a); for (let i = 0; i < this.N; i++) { const s = i / this.N, el = lerp(-.35, 1.15, smooth(0, .3, s)) + smooth(.45, 1, s) * curl, az = hd + Math.sin(this.time * 3 - s * 4) * .1 * s; this.step(a, i, az, el); } }
  step(a, i, az, el) { const c = Math.cos(el); a.q[i + 1].copy(a.q[i]).add(_a.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c).multiplyScalar(a.seg)); }
  /** Tentacles about to strike or striking, for the warnings: `k` runs 0 to 1 up to the blow, `near` is the joint closest to the mech. */
  threats() {
    const l = []; for (const a of this.arms) {
      const h = a.act, T_ = h && { smash: [1.5, .8], lash: [1.35, 1.05], grab: [.9, GRAB.chase] }[h.n]; if (!T_ || h.t < 0 || h.hit || h.done || h.held || h.t > T_[0] + T_[1]) continue;
      let near = a.p[7], d = 1e9; for (let i = 7; i <= this.N; i++) { const q = a.p[i].distanceTo(this.pl); if (q < d) { d = q; near = a.p[i]; } } l.push({ n: h.n, a, near, d, k: clamp(h.t / T_[0]), hit: h.n === 'smash' ? h.p : null, dir: h.n === 'lash' ? h.dir : 0 });
    } return l;
  }
  /** Hurt and throw the player if tentacle `a` is on them. Speed grows towards the tip, and so does the throw. */
  touch(a, v, dmg) {
    const G = this.g, p = this.pl; for (const c of a.caps) { if (segDist(p, c.wa, c.wb, _n) > c.r + 12) continue; const u = c.i / this.N; if (!(G.hurt(dmg, _s.set(0, 0, 0)) || G.god)) return true; const push = V().subVectors(p, _n).normalize().multiplyScalar(.5).add(v.clone().normalize()); push.y += .25; push.setLength(lerp(130, 430, u)); G.pl.vel.multiplyScalar(.15).add(push); smash(G, p, push, 1, true, u); return true; } return false;
  }
  /** Slam: rear up, whip down, lie there a moment, let go. */
  smash(a, h) {
    const W = 1.5; if (h.t < W) { if (!h.p || h.t < W - .25) { const lead = this.g.pl.vel, r = _b.copy(this.pl).addScaledVector(lead, h.aim ? 1.1 : .35).sub(a.a).setY(0), own = this.yaw + a.out, hd = own + clamp(angDiff(own, Math.atan2(r.x, r.z)), -1.3, 1.3), D = clamp(r.length(), 120, Math.sqrt(Math.max(1e4, (a.L * .7) ** 2 - a.a.y ** 2))); h.p = (h.p || V()).set(a.a.x + Math.sin(hd) * D, 0, a.a.z + Math.cos(hd) * D); h.hd = hd; } this.rear(a, h.hd, 1.5 * smooth(0, 1, h.t / W)); return 3.6; }
    this.arch(a, h.p, 0, a.q); const tip = a.p[this.N - 2]; if (!h.w) { h.w = 1; this.g.audio.whoosh(a.p[8], .9); } if (!h.hit && !h.done) h.hit = this.touch(a, _c.set(Math.sin(h.hd) * .4, -1, Math.cos(h.hd) * .4), 28);
    if (!h.done && (tip.y < a.r * .9 + 8 || h.t > W + .8)) { h.done = 1; for (let i = this.N - 7; i < this.N; i++) { const p = _c.copy(a.p[i]).setY(3); this.city.crush(p.x, p.z, a.r * girth(i / this.N) + 24); this.fx.dust(p, 70, 5); this.fx.chunks(p, 6, 46, 4); } this.fx.ring(_c.copy(h.p).setY(2), 420, 40, 1.5, [.25, .8, 1.5]); this.fx.quake(2.2, h.p); this.g.audio.slam(h.p.clone()); this.g.erupt(_c.copy(h.p).setY(10), 9 + this.round * 4, rnd(1)); if (!h.hit && this.pl.y < 60 && Math.hypot(this.pl.x - h.p.x, this.pl.z - h.p.z) < 150) this.g.hurt(14, _b.subVectors(this.pl, h.p).setY(60).setLength(110)); }
    if (h.t > W + 2.2) a.act = null; return h.t < W + .9 ? 11 : 6;
  }
  /** Sweep: drawn back, then all the way round at the height of the player. A tentacle at the back swings round the side of the body to reach the front. */
  lash(a, h, dt) {
    const W = 1.35, S = 1.05, at = Math.atan2(this.pl.x - a.a.x, this.pl.z - a.a.z); if (h.t < W - .2 || h.az === undefined) { h.az = at; h.y = clamp(this.pl.y, 50, 900); } const el = Math.asin(clamp((h.y - a.a.y) / (a.L * .8), -.62, .8)), k = h.dir; const e = h.t < W ? 0 : smooth(0, 1, (h.t - W) / S), hd = h.az - k * lerp(1.35, -1.15, e), n = this.N; a.q[0].copy(a.a);
    for (let i = 0; i < n; i++) { const s = i / n; this.step(a, i, hd - k * s * s * (h.t < W ? .8 * smooth(0, W, h.t) : .55 * (1 - e)), lerp(el * .5 - .1, el * 1.12, smooth(0, .4, s)) + Math.sin(s * 7 - this.time * 3) * .05); }
    if (h.t >= W) { if (!h.w) { h.w = 1; this.g.audio.whoosh(a.p[8], 1.4); } h.fast = h.t < W + S + .15; if (h.fast && !h.hit) h.hit = this.touch(a, _c.set(Math.cos(hd) * k, 0, -Math.sin(hd) * k), 28); if (h.fast) for (let i = 9; i < n; i += 2) if (Math.random() < dt * 14 && this.city.hit(a.p[i], 10)) { const p = _c.copy(a.p[i]); this.city.crush(p.x, p.z, a.r * girth(i / n) + 8, p.y - 30); } } else h.fast = false;
    if (h.t > W + S + .5) a.act = null; return h.t < W ? 3.6 : 13;
  }
  /** Beams from raised tentacles. Each charges at its tip, opens fire wide of the mech and swings after it at its own pace. */
  rays(a, h, dt) {
    const n = this.N, own = this.yaw + a.out, C = RAYS.charge, F = RAYS.fire[this.round], G = this.g, tip = a.p[n], hd = own + clamp(this.off(a, this.pl), -.7, .7); const want = _w.subVectors(this.pl, tip).normalize(); const at = h.at ??= V(); // the spot it aims at runs after the mech at its own pace, however the tentacle swings
    if (h.t < C) at.copy(want).applyAxisAngle(Y, h.miss).multiplyScalar(this.pl.distanceTo(tip)).add(tip); else if (h.t < C + F) at.add(_c.subVectors(this.pl, at).clampLength(0, this.lost > 0 ? 0 : RAYS.track * CRUISE * dt)); h.d.subVectors(at, tip).normalize();
    a.q[0].copy(a.a); for (let i = 0; i < n; i++) { const s = i / n, el = lerp(-.35, 1.12, smooth(0, .32, s)), c = Math.cos(el), az = hd + a.side * .25 * Math.sin(this.time * .9 + a.ph) * s; _b.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c).lerp(h.d, smooth(.5, .9, s)).normalize(); a.q[i + 1].copy(a.q[i]).addScaledVector(_b, a.seg); }
    if (h.t < 0) return 3.5; const q = h.beam, k = clamp(h.t / C); if (h.t < C) { this.fx.glow(tip, 16 + 60 * k * k, [.25, 1.3, 2.2], .1); if (Math.random() < dt * 40 * k) { _b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).setLength(rnd(40, 90)); this.fx.add(3, _c.copy(tip).add(_b), _b.multiplyScalar(-2.2), { life: .42, size: .8, r: 1, g: 6, b: 9 }); } return 5; }
    if (h.t < C + F) {
      if (!h.go) { h.go = 1; if (this.atk?.arms[0] === a) G.audio.beam(tip, F); this.fx.glow(tip, 150, [.5, 2, 3], .2); } let L = RAYS.reach; if (h.d.y < 0) L = Math.min(L, -tip.y / h.d.y); L = Math.min(L, this.city.ray(tip, h.d, L)); q.from = (q.from || V()).copy(tip); q.end = (q.end || V()).copy(tip).addScaledVector(h.d, L); q.a = Math.min(1, (q.a || 0) + dt * 12); q.set(q.from, q.end, 3 * q.a, .42 * q.a, this.time + a.ph); this.fx.glow(tip, 46, [.4, 1.7, 2.6], .07);
      if (segDist(this.pl, q.from, q.end, _c) < RAYS.hit) { const b = Math.min(RAYS.dmg * dt, this.burn); this.burn -= b; if (b > 0) G.hurt(b, null, true); if (Math.random() < dt * 20) this.fx.sparks(this.pl, 4, 40, { r: 1, g: 6, b: 9 }); }
      h.x = (h.x || 0) - dt; if (h.x <= 0 && L < RAYS.reach - 5) { h.x = .13; this.fx.boom(_c.copy(q.end).setY(q.end.y + 4), rnd(10, 18), { nosmoke: Math.random() < .5 }); if (Math.random() < .12) this.city.blast(q.end, h.d); } return 9;
    }
    if (h.t > C + F + .5) a.act = null; return 5;
  }
  canGrab(a, p) { return a.L > 780 && Math.abs(this.off(a, p)) < 1.3 && p.distanceTo(a.a) < a.L * .74 && p.y > 40; }
  /** Grab: the tip snakes after the mech, faster than it flies but slower than it boosts, coils round it and squeezes. */
  grab(a, h, dt) {
    const G = this.g, P = G.pl, W = .9; if (h.t < W) { this.rear(a, this.yaw + a.out + clamp(this.off(a, this.pl), -1.2, 1.2), 1.2 * h.t / W); h.at.copy(a.p[this.N]); return 4; }
    if (h.held) { h.held += dt; const f = _b.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _c.copy(this.mouth()).addScaledVector(f, 150).add(_d.set(Math.sin(this.time * 7) * 14, Math.sin(this.time * 9) * 12, 0)); h.at.add(_c.sub(h.at).clampLength(0, 120 * dt)); G.hurt(GRAB.dmg * dt, null, true); if (h.held > GRAB.hold) { this.letGo(h); G.hurt(12); P.vel.copy(f).multiplyScalar(300).setY(60); P.knock = 1; this.g.audio.whoosh(h.at, 1); a.act = null; } }
    else if (h.t < W + GRAB.chase) { const r = _b.subVectors(this.pl, h.at), L = r.length(); h.at.add(r.setLength(Math.min(L, (GRAB.speed + Math.max(0, L - 120) * 1.6) * dt) /* rushes in, then has to chase */)); if (this.pl.distanceTo(a.a) > a.L * .86) { a.act = null; return 4; } if (L < 14 && G.state === 'fight' && !P.held && !P.attached && P.dodge <= 0 && P.inv <= 0 && !G.ab.blocks()) { h.held = .01; P.held = h; h.arm = a; h.hits = 0; G.detach(); G.locks = []; this.fx.quake(1.2); G.audio.crush(null, .5); G.hud.message('CAUGHT', G.touch ? 'Tap Roll or Boost to break free' : 'Mash roll or boost to break free', GRAB.hold, 'ward'); } }
    else { a.act = null; return 4; }
    // from the root over to the mech
    const r = a.a, c = h.at, P_ = _poly, M = 20, side = _d.set(c.z - r.z, 0, r.x - c.x).normalize(); let lo = 0, hi = a.L; for (let k = 0; k < 9; k++) { const sag = (lo + hi) / 2; let len = 0; for (let i = 0; i <= M; i++) { const u = i / M; P_[i].lerpVectors(r, c, u).addScaledVector(side, Math.sin(u * 9 - this.time * 4) * 14 * Math.sin(u * Math.PI)); P_[i].y += Math.sin(u * Math.PI) * sag; if (i) len += P_[i].distanceTo(P_[i - 1]); } len < a.L * .94 ? lo = sag : hi = sag; } /* slack goes into the bow; the last joint lies against the mech and `coil` wraps it */
    this.along(a, P_, M, a.q); return h.held ? 40 : 14;
  }
  /** The player fights the grip. Returns true once free. */
  mash(h) { h.hits++; this.jolt = Math.max(this.jolt, .5); this.fx.sparks(h.at, 26, 60); this.g.audio.slash(true); if (h.hits < GRAB.mash) return false; const p = this.g.pl; this.letGo(h); h.arm.act = null; this.fx.boom(h.at, 22); this.g.audio.boom(h.at, 1); p.vel.subVectors(p.pos, h.arm.a).setY(30).setLength(190); p.inv = 1; this.g.hud.message('BROKE FREE', '', 1.2, 'small'); return true; }
  letGo(h) { h.held = 0; if (this.g.pl.held === h) this.g.pl.held = null; }
  /** Ink: a jet from the mouth that hangs in the air around the player and hides everything. The beams tend to follow. */
  /** Ink: a huge cloud sprayed where the mech is heading. It hangs there; see `murk`. */
  ink(A, pl, dt) {
    const m = this.mouth(), W = .9; if (A.t < W) { this.tilt = damp(this.tilt, -.25, 5, dt); this.fx.glow(m, 70 * A.t / W, [.2, .5, 1.4], .08); return; }
    if (!A.w) { A.w = 1; this.cloud = { p: pl.clone().addScaledVector(this.g.pl.vel, .8), t: 0, i: 0 }; this.cloud.p.y = Math.max(this.cloud.p.y, INK.r * .5); this.g.audio.whoosh(m, 1.4); this.fx.quake(1.4, m); }
  }
  /** The cloud: feeds it while it is sprayed, and blacks out the view of a mech inside it. */
  murk(dt) {
    const C = this.cloud, f = this.g.eng.fx, pl = this.g.pl; let in_ = 0;
    if (C) {
      C.t += dt; const m = this.mouth(), full = INK.spray + INK.stay;
      if (C.t < INK.spray) { C.i += dt * 72; while (C.i >= 1) { C.i--; _b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).setLength(Math.cbrt(Math.random()) * INK.r * .8); _b.y *= .65; _c.copy(C.p).add(_b); this.fx.add(0, _c, _b.multiplyScalar(.05), { life: full - C.t + rnd(-1, .6), size: 70, grow: rnd(150, 210), r: .012, g: .015, b: .032, a: .97, drag: .5, spin: rnd(-.08, .08) }); const k = Math.random(); this.fx.add(0, _d.lerpVectors(m, C.p, k), _b.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), { life: 1.8, size: lerp(18, 60, k), grow: lerp(45, 140, k), r: .012, g: .015, b: .032, a: .95 }); } }
      const R = INK.r * smooth(.2, INK.spray + .4, C.t); _b.subVectors(pl.pos, C.p); _b.y /= .72; in_ = R > 1 && !pl.attached ? smooth(R, R * .72, _b.length()) * (1 - smooth(full - 1.4, full, C.t)) : 0; if (C.t > full) this.cloud = null;
    }
    f.ink = this.g.state === 'fight' ? damp(f.ink, in_, in_ > f.ink ? 7 : 3.5, dt) : 0; if (f.ink < .003) f.ink = 0; f.inkAt = this.time;
  }
  /** Shock from the body: everything within `r` model units is thrown clear. */
  nova(pl, r) { r *= K * 1.5; const c = _b.copy(this.c); this.fx.ring(_a.copy(this.pos).setY(180), r * 1.6, 420, 1.1, [.4, 1.1, 3]); this.fx.glow(c, 800, [.5, 1.1, 3.4], .3); this.fx.quake(2, c); this.g.audio.slam(c.clone()); if (r && pl.distanceTo(c) < r + 120) this.g.hurt(18, _c.subVectors(pl, c).setY(20).setLength(230)); }
  /** Is helicopter `h` in the way of a swinging tentacle or a beam? Returns the velocity it is struck with, or null. */
  strikes(p, s) { for (const a of this.free) { const h = a.act; if (!h) continue; if (h.n === 'rays' && h.go && h.beam.a > .5 && segDist(p, h.beam.from, h.beam.end, _a) < s) return _c.set(0, 0, 0); if ((h.n === 'lash' && h.fast) || (h.n === 'smash' && h.t > 1.5 && !h.done)) for (const c of a.caps) if (segDist(p, c.wa, c.wb, _a) < c.r + s) return h.n === 'lash' ? _c.set(Math.cos(h.az) * h.dir * 260, 40, -Math.sin(h.az) * h.dir * 260) : _c.set(0, -200, 0); } return null; }
  land(p, r) { _b.set(p.x, 4, p.z); this.fx.dust(_b, 80, 8); this.fx.chunks(_b, 8, 30, 4); this.fx.quake(1.2, _b); this.city.crush(p.x, p.z, r * .8 + 16); this.g.audio.stomp(_b); }
  // --- skeleton ------------------------------------------------------------
  /** Bring the joints a share `k` of the way to the pose in `a.q`. Each segment turns towards its new heading, the tip lagging behind the root, so it swings and whips and never folds up. */
  settle(a, k) {
    const p = a.p, q = a.q, n = this.N, was = _b.copy(p[0]); p[0].copy(a.a);
    for (let i = 1; i <= n; i++) { _a.subVectors(p[i], was).normalize(); _d.subVectors(q[i], q[i - 1]).normalize(); was.copy(p[i]); const e = k === 1 ? 1 : k * (1.25 - .6 * i / n); if (_a.dot(_d) < -.95) _a.addScaledVector(this.way(a, _c), .3); p[i].copy(p[i - 1]).add(_a.lerp(_d, Math.min(1, e)).setLength(a.seg)); const lo = a.r * girth(i / n); if (p[i].y < lo && this.up >= 1) p[i].y = lo; }
    const s = a.role === 'feeler' ? this.way(a, _s).negate() : _s.set(0, -1, 0); for (let i = 0; i < n; i++) { const m = a.bones[i].matrixWorld; if (i >= a.cut) { m.makeScale(0, 0, 0).setPosition(p[Math.ceil(a.cut)]); continue; } this.frame(m, p[i], _d.subVectors(p[i + 1], p[i]).normalize(), s); }
  }
  /** Update the capsules round a tentacle, and a sphere round those. */
  /** Loose tentacles hang clear of a mech that is cutting. */
  part(a, m) { for (let i = 1; i <= this.N; i++) { const q = a.q[i], x = q.x - m.x, z = q.z - m.z, h = Math.hypot(x, z) || 1, R = 62 + a.r; if (h < R && Math.abs(q.y - m.y) < 160) { q.x = m.x + x / h * R; q.z = m.z + z / h * R; } } }
  /** Is a tentacle in the way between two points? For the camera while cutting. */
  blocked(s, a, b) { for (let k = 0; k <= 6; k++) { _k.lerpVectors(a, b, k / 6 * .85); for (const t of this.arms) for (let i = 0; i < Math.min(this.N, Math.ceil(t.cut)); i++) if (segDist(_k, t.p[i], t.p[i + 1], _w) < t.r * girth(i / this.N) + 2) return true; } return false; }
  shape(a) { if (!a.caps.length) return; const m = a.mid.copy(a.p[0]).add(a.p[8]).add(a.p[this.N]).divideScalar(3); let r = 0; for (const c of a.caps) { const e = Math.min(c.i + 2, Math.floor(a.cut)); c.off = c.i >= a.cut; if (c.off) continue; c.wa.copy(a.p[c.i]); c.wb.copy(a.p[e]); r = Math.max(r, c.wa.distanceTo(m), c.wb.distanceTo(m)); } a.rad = r + a.r; if (a.role !== 'leg') a.rad += 1; if (a === this.legs[0]) this.caps = this.head.concat(...this.legs.map(l => l.caps)); }
  ray(o, d, max) { let t = Infinity; for (const c of this.head) t = Math.min(t, rayCapsule(o, d, c.wa, c.wb, c.r, Math.min(max, t))); for (const a of this.arms) { if (!a.caps.length) continue; const b = _a.subVectors(a.mid, o).dot(d), h = _a.lengthSq() - b * b; if (h > a.rad * a.rad || b < -a.rad || b - a.rad > Math.min(max, t)) continue; for (const c of a.caps) if (!c.off) t = Math.min(t, rayCapsule(o, d, c.wa, c.wb, c.r, Math.min(max, t))); } return t; }
  dist(p) { let m = 1e9; const n = this.cn ??= V(), at = c => { const d = segDist(p, c.wa, c.wb, _a) - c.r; if (d < m) { m = d; n.subVectors(p, _a).normalize(); } }; this.head.forEach(at); for (const a of this.arms) if (a.caps.length && a.mid.distanceTo(p) - a.rad < m) for (const c of a.caps) if (!c.off) at(c); return m; }
  /** Where its face is, for cameras and sound. */
  mouth() { return (this.m_ ??= V()).set(0, -20, 90).multiplyScalar(K).applyQuaternion(this.q).add(this.c); }
}
// standing on it to cut works exactly as on the titan
for (const k of ['posed', 'strike', 'footing', 'sees', 'skin']) Kraken.prototype[k] = Titan.prototype[k];
const SAY = { start: ['CUT ITS REACH', 'IT GROWS THEM BACK', 'DROWN IT'], next: ['', 'It has learned to grab. Break free with roll or boost', 'Four wardstones. Finish it.'], sub: 'Shoot the purple wardstones. Cut the red one', stones: 'TENTACLES', stone: 'TENTACLE' };
const _a = V(), _b = V(), _c = V(), _d = V(), _n = V(), _s = V(), _k = V(), _w = V(), _e = new T.Euler(0, 0, 0, 'YXZ'), _poly = Array.from({ length: 40 }, () => V());
