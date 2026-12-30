// The Black Marlin: rigid-part mech, posed procedurally, with cloth coat-tails, thrusters and chain.
import * as T from '../lib/three.js';
import { V, clamp, lerp, damp, smooth, rnd } from './util.js';
import { Ragdoll } from './ragdoll.js';
import { metal, surroundings } from './metal.js';
import { Flames } from './flame.js';
const U = v => ({ value: v });
const JETS = [['pack', .72, 2.75, 11.4, .12, .45, -.9, .82], ['pack', -.72, 2.75, 11.4, -.12, .45, -.9, .82], ['pack', 1.78, 2.35, 12.1, .18, .35, -.92, .56], ['pack', -1.78, 2.35, 12.1, -.18, .35, -.92, .56], ['shinL', 1.68, 1, 2.9, 0, .75, -.65, .44], ['shinR', -1.68, 1, 2.9, 0, .75, -.65, .44], ['wingL', 3.2, 3.2, 13, .35, .55, -.76, .5], ['wingR', -3.2, 3.2, 13, -.35, .55, -.76, .5]];
const b2g = (x, y, z) => V(x, z, -y);
export class Mech {
  constructor(eng, fx, gltf, tex) {
    this.eng = eng; this.fx = fx; this.root = new T.Group(); this.body = new T.Group(); this.root.add(this.body); eng.scene.add(this.root); this.n = {}; this.rest = {};
    for (const k of ['mech_d', 'mech_n', 'mech_orm', 'mech_e']) tex[k].anisotropy = 8;
    this.u = { uB: U(0), uEm: U(tex.mech_e) };
    gltf.scene.updateMatrixWorld(true); const wp = {}; const os = []; gltf.scene.traverse(o => { if (o.isMesh) os.push(o); }); const m = this.mat = metal(tex, os, this.u); for (const o of os) { o.material = m; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.n[o.name] = o; wp[o.name] = o.getWorldPosition(V()); this.rest[o.name] = o.position.clone(); }
    this.body.add(gltf.scene); gltf.scene.position.y = -9.5; this.q = {};
    // the model carries the twin cannon on its back; hold it on the left fist, barrels in line with the forearm
    this.stow = this.rest.cannon.clone(); this.n.handL.add(this.n.cannon); this.n.cannon.position.copy(this.rest.cannon.set(0, -.9, .8)); this.n.cannon.rotation.set(Math.PI / 2, 0, 0); this.gunT = 0; this.gun = 0; this.rackT = 0; this.rack = 0; this.rackK = 0; this.jolt = V(); this.joltV = V();
    this.flames = new Flames(JETS.map(([k, x, y, z, dx, dy, dz, s]) => ({ o: this.n[k], p: b2g(x, y, z).sub(wp[k]), d: b2g(dx, dy, dz).normalize(), s })), this.root);
    this.jl = new T.PointLight(0xffb27a, 0, 60, 1.5); this.jl.position.set(0, 2, -6); this.body.add(this.jl);
    this.cloths = [this.cloth(1), this.cloth(-1)];
    // chain
    this.chain = new T.InstancedMesh(new T.TorusGeometry(.42, .13, 6, 10).scale(1, 1.7, 1), new T.MeshStandardMaterial({ color: 0x8a8f96, metalness: 1, roughness: .38 }), 560); this.chain.frustumCulled = false; this.chain.castShadow = true; this.chain.count = 0; eng.scene.add(this.chain); this.hookHome = this.n.foreL; this.t = 0; this.slash = 0; this.slashK = 0; this.recoil = 0; this.vis = { lean: 0, side: 0, sideV: 0, late: 0, boost: 0, att: 0 }; this.tw = 0; this.rag = new Ragdoll(this); this.claw(.2, 1);
    // blade trail
    this.trN = 56; const tg = new T.BufferGeometry(); this.tp = new Float32Array(this.trN * 6); this.ta = new Float32Array(this.trN * 2); tg.setAttribute('position', new T.BufferAttribute(this.tp, 3)); tg.setAttribute('al', new T.BufferAttribute(this.ta, 1)); const ix = []; for (let i = 0; i < this.trN - 1; i++)ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(ix); this.trail = new T.Mesh(tg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: `attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float a;void main(){gl_FragColor=vec4(vec3(.16,1.7,1.45)*a*a*a*.9,1.);}` })); this.trail.frustumCulled = false; eng.scene.add(this.trail); this.hist = [];
  }
  /** Take the reflections from `at`; call once the city stands. */
  reflect(at, others) { this.mat.envMap = this.chain.material.envMap = surroundings(this.eng, at, [this.root, ...this.cloths.map(c => c.m), ...others]); this.mat.needsUpdate = true; }
  cloth(side) {
    const W = 7, H = 11, g = new T.PlaneGeometry(1, 1, W - 1, H - 1), c = { W, H, side, p: [], o: [], g, first: true }; for (let i = 0; i < W * H; i++) { c.p.push(V()); c.o.push(V()); }
    const m = new T.MeshStandardMaterial({ color: 0x5a0a0c, roughness: .88, side: T.DoubleSide, alphaTest: .5 }); m.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vC;' + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=uv;'); s.fragmentShader = `varying vec2 vC;float hh(float x){return fract(sin(x*91.7)*4373.);}` + '\n' + s.fragmentShader.replace('#include <map_fragment>', `float x=vC.x*13.;float e=mix(hh(floor(x)),hh(floor(x)+1.),fract(x))*.2+.05*sin(vC.x*70.);if(vC.y<e)discard;float wv=.86+.14*sin(vC.x*420.)*sin(vC.y*620.);diffuseColor.rgb*=wv*(.65+.5*vC.y);if(vC.x<.045||vC.x>.955)diffuseColor.rgb=vec3(.42,.26,.07);`); }; c.m = new T.Mesh(g, m); c.m.frustumCulled = false; c.m.castShadow = c.m.receiveShadow = true; this.eng.scene.add(c.m); return c;
  }
  simCloth(c, dt, vel) {
    const { W, H, p, o } = c, L = 7.6, seg = L / (H - 1), h = this.n.hips; dt = Math.min(dt, 1 / 40);
    for (let i = 0; i < W; i++) { const u = i / (W - 1); _a.set(c.side * (.15 + u * 1.35), .55, -1.45 + u * u * .75); h.localToWorld(_a); if (c.first) for (let j = 0; j < H; j++) { p[j * W + i].copy(_a); p[j * W + i].y -= j * seg; o[j * W + i].copy(p[j * W + i]); } p[i].copy(_a); o[i].copy(_a); } c.first = false;
    for (let k = W; k < W * H; k++) { const q = p[k], r = o[k]; _b.subVectors(q, r).multiplyScalar(.955); const lim = 3; if (_b.length() > lim) _b.setLength(lim); r.copy(q); q.add(_b); q.y -= 26 * dt * dt; const w = Math.sin(this.t * 7 + k * .7) * .5 + .5; _b.copy(vel).multiplyScalar(-.55 * dt * dt * (.6 + w)); _b.x += Math.sin(this.t * 3.1 + k) * 5 * dt * dt; q.add(_b); }
    _c.set(0, 0, 1).applyQuaternion(h.getWorldQuaternion(_q)); h.getWorldPosition(_a);
    for (let it = 0; it < 7; it++) { for (let j = 1; j < H; j++)for (let i = 0; i < W; i++) { const k = j * W + i; this.con(p[k - W], p[k], seg, j === 1); if (i) this.con(p[k - 1], p[k], 1.75 / (W - 1) * (1 + j * .035), false); } for (let k = W; k < W * H; k++) { _b.subVectors(p[k], _a); const f = _b.dot(_c); if (f > -1.0) p[k].addScaledVector(_c, -1.0 - f); } }
    const a = c.g.attributes.position; for (let k = 0; k < W * H; k++)a.setXYZ(k, p[k].x, p[k].y, p[k].z); a.needsUpdate = true; c.g.computeVertexNormals();
  }
  con(a, b, l, pin) { _b.subVectors(b, a); const d = _b.length() || 1e-4, e = (d - l) / d; if (pin) b.addScaledVector(_b, -e); else { b.addScaledVector(_b, -e * .5); a.addScaledVector(_b, e * .5); } }
  rot(n, x, y, z, k, dt) { const q = this.q[n] ??= V(); q.x = damp(q.x, x, k, dt); q.y = damp(q.y, y, k, dt); q.z = damp(q.z, z, k, dt); this.n[n].rotation.set(q.x, q.y, q.z, 'YXZ'); }
  /** One cannon shot: the left arm comes up to aim, and kicks. */
  shoot() { this.recoil = 1; this.gunT = .5; this.joltV.y += .9; this.joltV.x -= .5; }
  /** Raise the right hand for a salvo of `n`. Returns the seconds until the arm is up. */
  launch(n) { const wait = (1 - this.rack) * .16; this.rackT = wait + n * .05 + .45; return wait; }
  /** One missile leaves the right fist: writes the launch point to o, kicks the arm and body. */
  rocket(o) { this.rackT = Math.max(this.rackT, .35); this.rackK = 1; this.joltV.x -= 1.1; this.joltV.y -= .8; return this.n.handR.localToWorld(o.set(0, -1.5, 0)); }
  /** One Broadside shell from side s (+1 left, -1 right). */
  broadside(s) { this.rackT = Math.max(this.rackT, .35); this.joltV.y += s * 3; this.joltV.x -= .5; }
  startSlash() { if (this.slash > 0) return false; this.slash = .001; this.slashK = (this.slashK + 1) % 3; return true; }
  /** s: {pos, yaw, pitch, vel, boost, grounded, attached, grapple, aim: world point the gun tracks, locking: missiles being aimed} */
  update(dt, s) {
    this.t += dt; const t = this.t, v = this.vis, r = this.root; r.position.copy(s.pos); r.rotation.set(0, s.yaw, 0); _a.copy(s.vel).applyAxisAngle(V(0, 1, 0), -s.yaw); const fwd = clamp(_a.z / 140, -1, 1), sd = clamp(_a.x / 110, -1, 1), vy = clamp(_a.y / 90, -1, 1);
    v.lean = damp(v.lean, s.grounded || s.attached ? fwd * .2 : fwd * (.55 + s.boost * .5), 5, dt); const yr = this.py === undefined ? 0 : clamp(Math.atan2(Math.sin(s.yaw - this.py), Math.cos(s.yaw - this.py)) / Math.max(dt, .004), -2.5, 2.5); this.py = s.yaw;
    // sideways motion (+ = left) on a loose spring, so the pose swings through and settles; `late` trails it for the spine and arms
    const want = clamp(sd * 1.15 + yr * .28, -1, 1) * (s.grounded || s.attached ? .25 : 1); for (let i = 0; i < 2; i++) { v.sideV += ((want - v.side) * 70 - v.sideV * 9.5) * dt * .5; v.side += v.sideV * dt * .5; } v.side = clamp(v.side, -1.35, 1.35); v.late = damp(v.late, v.side, 5, dt); const SL = Math.max(0, v.side), SR = Math.max(0, -v.side); v.boost = damp(v.boost, s.boost, 8, dt); v.att = damp(v.att, s.attached ? 1 : 0, 9, dt); this.body.rotation.set(v.lean - vy * .15 * (1 - v.att), 0, -v.side * .30 + (s.roll || 0)); this.body.position.y = Math.sin(t * 1.7) * .35 * (1 - v.att);
    const A = v.att, B = v.boost, ap = clamp(s.pitch, -1, 1), k = 9; this.recoil *= Math.exp(-14 * dt);
    this.gunT = s.attached ? 0 : this.gunT - dt; this.gun = damp(this.gun, this.gunT > 0 ? 1 : 0, this.gunT > 0 ? 26 : 6, dt); this.rackT = s.attached ? 0 : s.locking ? Math.max(this.rackT, .15) : this.rackT - dt; this.rack = damp(this.rack, this.rackT > 0 && !(this.slash > 0) ? 1 : 0, this.rackT > 0 ? 15 : 6, dt); this.rackK *= Math.exp(-13 * dt); const G = this.gun, R = this.rack;
    for (let i = 0; i < 2; i++) { this.joltV.addScaledVector(this.jolt, -190 * dt * .5).multiplyScalar(Math.exp(-15 * dt * .5)); this.jolt.addScaledVector(this.joltV, dt * .5); } // body kick from weapons, on a stiff spring
    let hy = 0, ty = 0, hx = 0, step = 0; if (this.slash > 0) { const e = this.slash, wd = smooth(0, .2, e), hc = smooth(.16, .46, e), tc = smooth(.24, .56, e), d = this.slashK === 1 ? -1 : 1; hy = d * lerp(-.62 * wd, .72, hc); ty = d * lerp(-.5 * wd, .6, tc); hx = this.slashK === 2 ? lerp(.3 * wd, -.22, hc) : lerp(-.12 * wd, .24, hc); step = d * hc; } const sk = this.slash > 0 ? 24 : 6; this.tw = damp(this.tw, hy + ty, sk, dt);
    this.rot('hips', hx, hy + v.side * .16, -v.side * .16, sk, dt);
    this.rot('torso', -v.lean * .45 - ap * .35 - hx * .5, ty + v.late * .14, -(v.late * 1.5 - v.side) * .22, this.slash > 0 ? 24 : 8, dt); this.rot('head', -v.lean * .4 - ap * .45, clamp(-this.tw * .8, -.8, .8) + v.side * .12, v.late * .42, 12, dt); this.n.torso.rotation.x += this.jolt.x; this.n.torso.rotation.y += this.jolt.y - G * .12 + R * .12; this.n.head.rotation.y += G * .1 - R * .1; this.n.cannon.position.copy(this.rest.cannon).y += this.recoil * .55;
    const w = Math.sin(t * 1.7) * .05; let ra = [-.35 + v.lean * .5 + w, .05, -.35 - B * .2 - SR * .1 - SL * .45], fa = [-.75, 0, 0], ha = [.3, 0, 0], kk = k;
    if (this.slash > 0) { this.slash += dt / .36; const e = this.slash; const wind = smooth(0, .28, e), cut = smooth(.26, .55, e), K = this.slashK; kk = 26; ra = K === 0 ? [lerp(-2.9, -.35, cut), lerp(-.5, .7, cut), -.4] : K === 1 ? [-1.35, lerp(1.1, -1.0, cut), lerp(.1, -.6, cut)] : [lerp(-.2, -2.6, cut), lerp(-.6, .5, cut), -.5]; ra = ra.map((q, i) => q * wind + (1 - wind) * [-.35, .05, -.35][i]); fa = [lerp(-1.2, -.15, cut), 0, 0]; ha = [lerp(-.5, .55, cut), 0, 0]; if (e >= 1) this.slash = 0; }
    if (R > .01) { const up = [-2.75, .1, -.22], fu = [-.3, 0, 0], hu = [1.25, 0, 0], mix = (a, b) => a.map((q, i) => lerp(q, b[i], R)); ra = mix(ra, up); fa = mix(fa, fu); ha = mix(ha, hu); kk = Math.max(kk, 24); }
    this.rot('armR', ...ra, kk, dt); this.n.armR.rotation.x += this.rackK * R * .22; this.rot('foreR', ...fa, kk, dt); this.rot('handR', ...ha, kk, dt); this.rot('cutlass', 0, 0, 0, k, dt); const gr = s.grapple ? 1 : 0; this.rot('armL', gr ? -1.45 - ap * .8 : -.15 + v.lean * .5 - w, 0, gr ? .05 : .3 + B * .2 + SL * .1 + SR * .45 - (this.slash > 0 ? this.tw * .3 : 0), 11, dt); this.rot('foreL', gr ? -.1 : -.6, 0, 0, 11, dt); if (G > .002 && s.aim) this.aimGun(s.aim, G);
    const sw = Math.sin(t * 1.3) * .04; const lg = s.grounded ? 0 : 1; this.rot('thighL', lerp(-.02, lerp(-.45, .28, clamp(fwd + .2)), lg) - A * .5 - SR * .85 + SL * .22 - step * .35, -hy * .55, .08 + SR * .22 - SL * .20, this.slash > 0 ? 16 : 7, dt); this.rot('thighR', lerp(.02, lerp(-.2, .42, clamp(fwd + .2)), lg) - A * .15 - SL * .95 + SR * .22 + step * .35, -hy * .55, -.08 - SL * .22 + SR * .20, this.slash > 0 ? 16 : 7, dt); this.rot('shinL', lg * (.55 + sw + B * .1 - SL * .3) + SR * .8, 0, 0, 6, dt); this.rot('shinR', lg * (.42 - sw + B * .15 - SR * .3) + A * .3 + SL * .95, 0, 0, 6, dt); this.rot('footL', lg * .35, 0, 0, 6, dt); this.rot('footR', lg * .4, 0, 0, 6, dt); this.rot('wingL', 0, .1 + B * .35 - .2 * sd + G * .9 /* clears the view of the gun */, -B * .22, 6, dt); this.rot('wingR', 0, -.1 - B * .35 - .2 * sd, B * .22, 6, dt);
    this.gait(dt, s, G, R); this.stance(dt, s.stand, A);
    this.rag.update(dt, s.vel, s.yaw); r.updateMatrixWorld(true); const th = this.rag.thrust(clamp(.22 + Math.abs(fwd) * .25 + Math.max(0, vy) * .5 + (s.dodging ? 1 : 0)) * (s.grounded || s.attached ? .15 : 1) + B * .8 * (1 + (s.kick || 0) * .7)); this.jl.intensity = Math.min(th, 1) * 70 * rnd(.85, 1.1);
    this.flames.update(dt, t, th, B, s.vel, this.jl);
    for (const c of this.cloths) this.simCloth(c, dt, s.vel); this.blade(dt); this.u.uB.value *= Math.exp(-8 * dt);
  }
  /** Swing the left elbow out above the shoulder, where the chase camera can see it, and point the forearm and gun at a world position. k blends from the pose already set. */
  aimGun(p, k) {
    const a = this.n.armL, f = this.n.foreL, r = this.recoil; this.n.torso.updateWorldMatrix(true, false); _q.setFromEuler(_e.set(0, -.2 + r * .3, 1.8 - r * .08, 'YXZ'));
    _b.copy(f.position).applyQuaternion(_q).add(a.position); this.n.torso.worldToLocal(_a.copy(p)).sub(_b).normalize();
    _q2.setFromEuler(_e.set(-Math.acos(clamp(-_a.y, -1, 1)) - r * .09, clamp(Math.atan2(_a.x, _a.z), -1.3, 1.3), 0, 'YXZ')); _q2.premultiply(_q3.copy(_q).invert()); a.quaternion.slerp(_q, k); f.quaternion.slerp(_q2, k);
  }
  /** How the mech stands at a footing (see Titan.footing): adds its up `u`, forward `g`, left `x`, root position and both soles. It stands straight out from the skin whichever way that faces, sideways on a wall or hanging from an overhang, leaning a little uphill into the cut. */
  stand(F) {
    const th = .2, c = Math.cos(th), s = Math.sin(th); F.u = (F.u || V()).copy(F.n).multiplyScalar(c).addScaledVector(F.f, s); F.g = (F.g || V()).copy(F.f).multiplyScalar(c).addScaledVector(F.n, -s); F.x = (F.x || V()).crossVectors(F.u, F.g);
    F.pos = (F.pos || V()).copy(F.c).addScaledVector(F.u, 6.3).addScaledVector(F.g, -1.2 * s); F.feet ||= [V(), V()]; F.feet.forEach((p, i) => F.on(p.copy(F.c).addScaledVector(F.x, i ? -5 : 5).addScaledVector(F.f, i ? -1.7 : 1.7))); return F;
  }
  /** Bend a two-bone limb so its end reaches `to` (in the limb's parent space) with the end turned to `qe`; the joint points along `pole`. bend: -1 elbow, 1 knee. */
  reach(up, lo, end, to, pole, qe, bend, k) {
    const R = this.rest, N = this.n, a = R[lo].length(), b = R[end].length(), d = _i1.subVectors(to, R[up]), L = clamp(d.length(), Math.abs(a - b) + .2, (a + b) * .997); d.normalize(); const ca = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), p = _i2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const d1 = _i3.copy(d).multiplyScalar(ca).addScaledVector(p, Math.sqrt(1 - ca * ca)), d2 = _i4.copy(d).multiplyScalar(L).addScaledVector(d1, -a).divideScalar(b), h = _i5.crossVectors(d1, d2).normalize().multiplyScalar(bend);
    const f = (dir, hx, q) => { _x1.copy(hx).addScaledVector(dir, -hx.dot(dir)).normalize(); _y1.copy(dir).negate(); return q.setFromRotationMatrix(_m.makeBasis(_x1, _y1, _z1.crossVectors(_x1, _y1))); };
    const qa = f(d1, h, _k1).multiply(f(_i6.copy(R[lo]).normalize(), XX, _k2).invert()), qb = f(d2, h, _k3).multiply(f(_i6.copy(R[end]).normalize(), XX, _k2).invert());
    N[end].quaternion.slerp(_k2.copy(qb).invert().multiply(qe), k); N[lo].quaternion.slerp(_k2.copy(qa).invert().multiply(qb), k); N[up].quaternion.slerp(qa, k);
  }
  /** Running or standing on a surface (see Game.running): the body turns to stand on it, the feet plant and push off, the arms swing. Blends in and out of the flying pose. */
  gait(dt, s, G, R) {
    const n = this.n, S = s.run, k = this.runK = damp(this.runK || 0, S ? 1 : 0, S ? 11 : 9, dt); if (S) this.runS = S; const Q = this.runS; if (k < .01 || !Q || s.attached) { this.body.position.x = 0; this.runF = null; return; }
    const v = S ? Q.sp : (this.runV || 0) * Math.exp(-4 * dt), go = clamp(v / 45), fast = clamp(v / 100); this.runV = v; const step = 9 + v * .155, duty = clamp(7 / (2 * step), .1, .62), dir = Q.back ? -1 : 1, was = this.ph || 0; this.ph = was + v * dt / (2 * step);
    const r = this.root, x = _g1.crossVectors(Q.u, Q.f); _k1.setFromRotationMatrix(_m.makeBasis(x, Q.u, Q.f)); r.quaternion.slerp(_k1, k);
    // `sw` swings -1 with the left leg out in front, +1 with the right; `late` follows it, so the shoulders trail the hips; `on` is +1 with the weight on the left foot, -1 on the right
    const T2 = Math.PI * 2, ph = this.ph - duty / 2, sw = Math.sin(ph * T2) * go * dir, late = Math.sin((ph - .06) * T2) * go * dir, on = Math.cos(ph * T2) * go, free = this.slash > 0 ? 0 : 1, calm = 1 - .65 * Math.max(G, R);
    // leans into the run and into turns, sinks on each landing, floats between them, and shifts over the foot it stands on
    const pf = this.runF ??= Q.f.clone(), turn = clamp(_g2.subVectors(Q.f, pf).dot(x) / Math.max(dt, .004) * .16, -.32, .32) * go; pf.copy(Q.f); this.bank = damp(this.bank || 0, turn, 7, dt);
    const b = this.body.rotation, P = this.body.position; b.x = lerp(b.x, dir * (.06 + .36 * fast), k); b.y = 0; b.z = lerp(b.z, -this.bank, k); P.y = lerp(P.y, Math.cos(ph * 2 * T2) * -.6 * go, k); P.x = on * .3 * k;
    // the hips reach forward with the leading leg and drop on the free side; the chest twists and tips the other way; the head stays on the target
    let tw = 0; if (s.aim) { _g2.copy(s.aim).sub(r.position); tw = clamp(Math.atan2(_g2.dot(x), _g2.dot(Q.f)), -1.15, 1.15) * Math.max(G, R, .35); } this.look = damp(this.look || 0, tw, 9, dt);
    const N = (o, X, Y_, Z_, j) => { const q = n[o].rotation; q.x = lerp(q.x, X, j); q.y = lerp(q.y, Y_, j); q.z = lerp(q.z, Z_, j); }, HIP = .44, CHEST = .4 * calm, kf = k * free;
    N('hips', .08 * fast, sw * HIP, on * .13, kf); N('torso', .05 + .1 * fast + this.jolt.x, this.look * .75 - sw * HIP - late * CHEST + this.jolt.y, on * -.21, kf); N('head', -.42 * fast, this.look * .3 + late * CHEST, on * .08, k);
    // the gun arm pumps, its elbow folding as the fist drives forward and across; the sword arm is swept back, blade trailing low, and only sways with the shoulders
    if (free) { const j = k * (1 - R); N('armR', lerp(.25, .8, go) + late * .22, 0, -.3 - .22 * go, j); N('foreR', -.4 + late * .12, 0, 0, j); N('handR', lerp(.3, 1.98, go) - late * .1, 0, 0, j); }
    if (!s.grapple && G < .98) { const fw = clamp(.5 + late * .5), j = k * (1 - G); N('armL', .25 - late * .85, -.35 * fw * go, .3 - .08 * go, j); N('foreL', -.45 - go * lerp(.4, 1, fw), 0, 0, j); }
    // legs: planted feet slide back under the body exactly as fast as it moves; the others swing through
    r.updateMatrixWorld(true); n.hips.getWorldQuaternion(_k5).invert(); const H = S ? Math.min(Q.d, 10.5) : 9.5, half = duty * step, foot = _g3;
    for (const [q, i] of [['L', 0], ['R', 1]]) {
      const c = ((this.ph + i * .5) % 1 + 1) % 1, side = i ? -1 : 1; let z, h = 0, tilt = 0; if (c < duty) { const u = c / duty; z = lerp(half, -half, u); tilt = smooth(.7, 1, u) * .5 * go; } else { const u = (c - duty) / (1 - duty), e = u * u * (3 - 2 * u); z = lerp(-half, half, e); z += half * .3 * Math.sin(Math.PI * smooth(.45, 1, u)); h = Math.sin(Math.PI * Math.pow(u, .75)) * (1.2 + 4.3 * fast) * go; tilt = lerp(1.35, -.35, smooth(.1, .8, u)) * go * Math.sin(Math.PI * Math.min(1, u + .25)); }
      z = z * go * dir + (1 - go) * (i ? -1 : 1.1); foot.copy(r.position).addScaledVector(Q.u, 1.35 - H + h).addScaledVector(Q.f, z).addScaledVector(x, side * lerp(2.5, 1.25, go));
      _k4.setFromAxisAngle(x, tilt * dir).multiply(_k1).premultiply(_k5); n.hips.worldToLocal(_c.copy(foot)); this.reach('thigh' + q, 'shin' + q, 'foot' + q, _c, _d.copy(Q.f).addScaledVector(x, side * .12).addScaledVector(Q.u, .1).applyQuaternion(_k5), _k4, 1, k);
      if (S && go > .3 && k > .6) { const a = was + i * .5, b = this.ph + i * .5; if (Math.floor(b) > Math.floor(a)) this.ontread?.(foot.addScaledVector(Q.u, -1.2), Q.u, .4 + .6 * fast); }
    }
  }
  /** Standing on the titan: feet planted on its skin, both hands on the sword. The blade is posed first and the arms follow it. `k` blends from the flying pose. */
  stance(dt, F, k) {
    const n = this.n, C = n.cannon, st = !!F; if (st !== this.stowed) { this.stowed = st; (st ? n.pack : n.handL).add(C); C.rotation.set(st ? -1.25 : Math.PI / 2, 0, 0); } if (st) C.position.copy(this.stow); if (!F && k < .01) { this.sw = null; n.cutlass.position.copy(this.rest.cutlass); return; } F = this.footed = F || this.footed; if (!F) return;
    const r = this.root, e = this.slash, cut = smooth(.2, .52, e), wd = smooth(0, .16, e), big = this.slashK === 2, on = e > 0;
    // sword: hand position, blade and edge directions in the torso's space
    const D = CUTS[this.slashK], u = cut * 2, i = Math.min(1, u | 0), w = this.sw ??= { h: GUARD[0].clone(), q: grip(GUARD, new T.Quaternion()) }; if (on) { _i1.lerpVectors(D[i][0], D[i + 1][0], u - i); _k4.slerpQuaternions(grip(D[i], _k1), grip(D[i + 1], _k2), u - i); } else { _i1.copy(GUARD[0]); _i1.y += Math.sin(this.t * 2.2) * .08; grip(GUARD, _k4); } const rate = 1 - Math.exp(-(on ? cut > 0 ? 60 : 30 : 9) * dt); w.h.lerp(_i1, rate); w.q.slerp(_k4, rate);
    // body: weight goes back on the wind-up and down through the cut
    this.crouch = damp(this.crouch || 0, on ? lerp(-.35 * wd, big ? 1.5 : .8, cut) : 0, on ? 22 : 7, dt); this.bow = damp(this.bow || 0, on ? lerp(-.24 * wd, big ? .42 : .26, cut) : .1, on ? 22 : 7, dt);
    _k1.setFromRotationMatrix(_m.makeBasis(F.x, F.u, F.g)); r.quaternion.slerp(_k1, k); r.position.addScaledVector(F.u, -this.crouch * k); this.body.rotation.set(this.body.rotation.x * (1 - k), 0, this.body.rotation.z * (1 - k)); n.hips.rotation.x *= 1 - k; n.torso.rotation.x = lerp(n.torso.rotation.x, this.bow + this.jolt.x, k); n.head.rotation.x = lerp(n.head.rotation.x, .3 - this.bow * .5, k);
    // legs
    n.hips.updateWorldMatrix(true, false); n.hips.getWorldQuaternion(_k5).invert(); for (const [s, j] of [['L', 0], ['R', 1]]) { const o = j ? -.75 : .6; _a.copy(F.f).multiplyScalar(Math.cos(o)).addScaledVector(F.x, Math.sin(o)); _b.crossVectors(F.n, _a); _k4.setFromRotationMatrix(_m.makeBasis(_b, F.n, _a)).premultiply(_k5); n.hips.worldToLocal(_c.copy(F.feet[j]).addScaledVector(F.n, 1.35)); this.reach('thigh' + s, 'shin' + s, 'foot' + s, _c, _d.set(j ? -1 : 1, .25, .75), _k4, 1, k); }
    // arms: right hand under the guard, left hand behind it on the grip
    n.cutlass.position.copy(this.rest.cutlass).z -= .3 * k; for (const [s, z, x] of [['R', 0, -1], ['L', -.86, 1]]) { _c.set(0, .4, z).applyQuaternion(w.q).add(w.h); this.reach('arm' + s, 'fore' + s, 'hand' + s, _c, _d.set(x * .9, -.8, -.35), w.q, -1, k); }
  }
  blade() {
    const c = this.n.cutlass, H = this.hist, on = this.slash > .2 && this.slash < .85 ? 1 : 0; _a.set(0, -.1, 13.8); c.localToWorld(_a); _b.set(0, 0, 4); c.localToWorld(_b);
    // the blade turns a long way in one frame: fill in the arc, so the trail curves
    const h = H[0]; if (h && on) { const da = _c.subVectors(h[0], h[1]), db = _d.subVectors(_a, _b), l = db.length(); for (let i = 1; i < 4; i++) { const u = i / 4, b = V().lerpVectors(h[1], _b, u); H.unshift([V().lerpVectors(da, db, u).setLength(l).add(b), b, on]); } }
    H.unshift([_a.clone(), _b.clone(), on]); if (H.length > this.trN) H.length = this.trN; for (let i = 0; i < this.trN; i++) { const h = H[Math.min(i, H.length - 1)]; this.tp.set([h[0].x, h[0].y, h[0].z, h[1].x, h[1].y, h[1].z], i * 6); const a = h[2] * (1 - i / this.trN); this.ta[i * 2] = a; this.ta[i * 2 + 1] = 0; } const g = this.trail.geometry; g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true; }
  muzzle(i, o) { return this.n.cannon.localToWorld(o.set(-.03, i ? .42 : 0, 6.6)); }
  /** Turn the four talons towards angle a (+ closes, - opens) by share k. */
  claw(a, k) { this.clawA = lerp(this.clawA ?? .2, a, k); for (let i = 0; i < 4; i++) { const h = Math.PI * (.25 + .5 * i); this.n['claw' + i].quaternion.setFromAxisAngle(_a2.set(-Math.sin(h), 0, -Math.cos(h)), this.clawA); } }
  setChain(a, t) { // a: harpoon world pos or null
    const n = this.n.hook, h = this.hookHome; if (!a) { this.chain.count = 0; if (n.parent !== h) { h.add(n); n.position.copy(this.rest.hook); n.rotation.set(0, 0, 0); n.scale.setScalar(1); this.claw(.2, 1); } return; }
    h.localToWorld(_a.copy(this.rest.hook)); if (n.parent !== this.eng.scene) this.eng.scene.add(n); n.position.copy(a); _b.subVectors(a, _a); const L = _b.length(); _b.normalize(); n.quaternion.setFromUnitVectors(V(0, -1, 0), _b); n.scale.setScalar(lerp(n.scale.x, 1.9, .12)); this.claw(t ? .3 : -.7, t ? .5 : .25); const N = Math.min(560, Math.max(2, L / 1.15 | 0)); _c.copy(_a); const sag = Math.min(14, L * .05) * (1 - (t || 0)); _q.setFromUnitVectors(V(0, 1, 0), _b); for (let i = 0; i < N; i++) { const u = (i + .5) / N; _d.copy(_a).addScaledVector(_b, L * u); _d.y -= Math.sin(u * Math.PI) * sag; _q2.copy(_q).multiply(_q3.setFromAxisAngle(V(0, 1, 0), i % 2 ? 0 : 1.57)); this.chain.setMatrixAt(i, _m.compose(_d, _q2, _s.set(1, L / N / 1.15, 1))); } this.chain.count = N; this.chain.instanceMatrix.needsUpdate = true;
  }
}
/** A sword pose: [right palm, blade direction, edge direction]. */
const grip = ([, b, e], q) => { _z1.copy(b).normalize(); _y1.copy(e).addScaledVector(_z1, -e.dot(_z1)).normalize().negate(); return q.setFromRotationMatrix(_m.makeBasis(_x1.crossVectors(_y1, _z1), _y1, _z1)); };
const GUARD = [V(-.4, 1.6, 3.2), V(.12, .8, .6), V(0, -.6, .8)];
/** Two-handed cuts, each wind-up, middle, end: down from the right, down from the left, and straight down from overhead. */
const cutDown = m => [[V(-1.5 * m, 5.2, 1.7), V(-.55 * m, .75, -.45), V(-.3 * m, .5, 1)], [V(-.3 * m, 3.5, 3.9), V(-.15 * m, .45, .9), V(.5 * m, -1, .4)], [V(.9 * m, 1, 3.3), V(.45 * m, -.6, .65), V(.5 * m, -.6, -.7)]];
const CUTS = [cutDown(1), cutDown(-1), [[V(0, 6.9, 1.1), V(0, .4, -.9), V(0, 1, .5)], [V(0, 5.1, 3.6), V(0, .8, .6), V(0, -.5, .9)], [V(0, .8, 3.6), V(0, -.55, .83), V(0, -.85, -.5)]]];
const _i1 = V(), _i2 = V(), _i3 = V(), _i4 = V(), _i5 = V(), _i6 = V(), _x1 = V(), _y1 = V(), _z1 = V(), XX = V(1, 0, 0), _k1 = new T.Quaternion(), _k2 = new T.Quaternion(), _k3 = new T.Quaternion(), _k4 = new T.Quaternion(), _k5 = new T.Quaternion();
const _g1 = V(), _g2 = V(), _g3 = V(), _a = V(), _a2 = V(), _b = V(), _c = V(), _d = V(), _s = V(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), _m = new T.Matrix4(), _e = new T.Euler();
