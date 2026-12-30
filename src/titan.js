// GRAVEMAW. Procedural animation: planted feet and reaching hands by IK over an axis-aligned rig.
import * as T from '../lib/three.js';
import { K, V, clamp, lerp, damp, smooth, rnd, angDiff, segDist, rayCapsule, dampV, pick } from './util.js';
import { Beam } from './fx.js';
const Q = () => new T.Quaternion(), U = v => ({ value: v }), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const euler = (q, x, y, z) => q.setFromEuler(_e.set(x, y, z)); const _e = new T.Euler(0, 0, 0, 'YXZ');
export const ROUNDS = [
  { nodes: ['shL', 'shR', 'belly'], atk: ['volley', 'slam', 'sweep'], cd: 2.6 },
  { nodes: ['faL', 'faR', 'back', 'thigh'], atk: ['volley', 'slam', 'sweep', 'beam'], cd: 1.9 },
  { nodes: ['crown', 'shL', 'shR', 'chest', 'back'], atk: ['volley', 'slam', 'sweep', 'beam', 'beam'], cd: 1.2 },
];
const SITES = { shL: [V(100, 200, -18), V(0, 1, 0)], shR: [V(-100, 200, -18), V(0, 1, 0)], belly: [V(0, 175, 0), V(0, 0, 1)], faL: [V(140, 215, -14), V(.5, .5, -.7)], faR: [V(-140, 215, -14), V(-.5, .5, -.7)], back: [V(18, 225, 0), V(0, 0, -1)], thigh: [V(-66, 125, 0), V(-.35, 0, 1)], crown: [V(0, 250, 0), V(0, 1, .1)], chest: [V(0, 232, 0), V(0, 0, 1)], wChest: [V(0, 222, 0), V(0, 0, 1)], wL: [V(72, 262, 0), V(.2, .1, 1)], wR: [V(-72, 262, 0), V(-.2, .1, 1)], wBack: [V(-22, 262, 0), V(0, .1, -1)], mouth: [V(0, 296, 0), V(0, 0, 1)] };

export class Titan {
  constructor(game, gltf, tex) {
    this.g = game; this.fx = game.fx; this.city = game.city; this.root = new T.Group(); this.root.add(gltf.scene); game.eng.scene.add(this.root); this.root.updateMatrixWorld(true);
    this.pos = this.root.position; this.yaw = 0; this.b = {}; this.time = 0;
    gltf.scene.traverse(o => { if (o.isBone) { this.b[o.name] = { o, name: o.name, P: o.getWorldPosition(V()), C: o.getWorldQuaternion(Q()), D: Q(), p: V(), parent: o.parent.isBone ? o.parent.name : null, pc: o.parent.getWorldQuaternion(Q()), lp: o.position.clone() }; } if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; if (o.name.startsWith('Body')) this.body = o; else this.spires = o; } });
    this.order = Object.values(this.b).sort((a, c) => this.depth(a) - this.depth(c));
    this.materials(tex); this.analyse();
    this.hand = {}; this.foot = {}; for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; this.hand[s] = { p: V(k * 170, 150, 50), t: V(k * 170, 150, 50), k: 2.2, wp: V(), pw: V(), v: V() }; this.foot[s] = { home: this.b['foot' + s].P.clone(), w: V(), from: V(), to: V(), t: 1, yaw: 0, lift: 0 }; }
    this.beam = new Beam(game.eng.scene, [1, .30, .06], [1, .8, .5]); this.bd = V(0, 0, 1);
    this.crystals(); this.root.scale.setScalar(K); this.reset();
  }
  depth(b) { let d = 0; while (b.parent) { b = this.b[b.parent]; d++; } return d; }
  materials(tex) {
    for (const k of ['rock_d', 'rock_n', 'rock_h']) tex[k].wrapS = tex[k].wrapT = T.RepeatWrapping;
    // tileable crack map: R = distance to voronoi edge, G = cell value
    const n = 512, G = 9, pt = Array.from({ length: G * G }, () => [Math.random(), Math.random(), Math.random()]), d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)for (let x = 0; x < n; x++) { const u = x / n * G, v = y / n * G, i = u | 0, j = v | 0; let a = 9, b = 9, id = 0; for (let q = -1; q < 2; q++)for (let w = -1; w < 2; w++) { const c = pt[((i + q + G) % G) * G + (j + w + G) % G], e = Math.hypot(i + q + c[0] - u, j + w + c[1] - v); if (e < a) { b = a; a = e; id = c[2]; } else if (e < b) b = e; } const o = (y * n + x) * 4; d[o] = clamp((b - a) * 1.6) * 255; d[o + 1] = id * 255; d[o + 3] = 255; }
    const ck = new T.DataTexture(d, n, n); ck.wrapS = ck.wrapT = T.RepeatWrapping; ck.magFilter = T.LinearFilter; ck.minFilter = T.LinearMipmapLinearFilter; ck.generateMipmaps = true; ck.anisotropy = 4; ck.needsUpdate = true;
    this.u = { tCk: U(ck), tRk: U(tex.rock_d), tRn: U(tex.rock_n), uT: U(0), uHeat: U(.35), uWard: U(1), uW: U(Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0))), uHit: U(new T.Vector4()), uSpire: U(0), uDead: U(0) };
    const mk = spire => {
      const m = new T.MeshStandardMaterial({ map: spire ? null : tex.titan_d, normalMap: spire ? null : tex.titan_n, roughnessMap: spire ? null : tex.titan_r, roughness: 1, metalness: 0, color: 0xffffff }); if (!spire) m.normalScale.set(1.5, 1.5);
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.u); s.vertexShader = 'varying vec3 vR,vRn;varying float vTip;' + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vRn=normal;vTip=1.-uv.y;');
        s.fragmentShader = `varying vec3 vR,vRn;varying float vTip;uniform sampler2D tCk,tRk,tRn;uniform float uT,uHeat,uWard,uSpire,uDead;uniform vec4 uW[6],uHit;
          vec4 tri(sampler2D t,vec3 p,vec3 b){return texture2D(t,p.zy)*b.x+texture2D(t,p.xz)*b.y+texture2D(t,p.xy)*b.z;}vec3 gE;float gK;` + '\n' + s.fragmentShader
          .replace('#include <map_fragment>', `vec3 bw=pow(abs(vRn),vec3(4.));bw/=bw.x+bw.y+bw.z;vec3 rk=tri(tRk,vR*.040,bw).rgb;vec3 rk2=tri(tRk,vR*.20,bw).rgb;
            float big=tri(tRk,vR*.0045,bw).g;float hgt=smoothstep(0.,400.,vR.y);gE=vec3(0.);
            ${spire ? `vec3 col=mix(vec3(.030,.030,.036),vec3(.16,.14,.13),smoothstep(.1,.9,vTip))*(.5+rk*1.8)*(.6+rk2);float ck=tri(tCk,vR*vec3(.03,.012,.03),bw).r;float cr=1.-smoothstep(0.,.10+uSpire*.12,ck);
              gE+=vec3(1.,.26,.04)*cr*(1.-vTip)*(.5+uHeat*2.+uSpire*9.)+vec3(1.,.22,.03)*uSpire*2.2*(1.-smoothstep(0.,.7,vTip));gK=.38;`
            : `vec3 sk=texture2D(map,vMapUv).rgb;float lm=dot(sk,vec3(.3,.59,.11));vec3 col=mix(sk,vec3(lm),.45);col=col*col*1.25+col*.06;col*=mix(vec3(.42,.40,.42),vec3(.62,.55,.50),hgt);
              float shell=smoothstep(.12,.42,big+(.5-lm)*.4+max(-vRn.z,0.)*.28+max(vRn.y,0.)*.16);col=mix(col,(rk*.34+rk2*.12)*vec3(.62,.60,.66),shell*.88);col*=.55+rk2*.95;
              vec4 c1=tri(tCk,vR*.0052,bw);vec4 c2=tri(tCk,vR*.021+.3,bw);float cr=(1.-smoothstep(.0,.085,c1.r+c2.r*.05));float fine=(1.-smoothstep(0.,.06,c2.r))*.45;
              float pul=.65+.35*sin(uT*1.7+vR.y*.03+c1.g*6.);float reg=smoothstep(.20,.50,big+shell*.10);float hot=(cr+fine*smoothstep(.35,1.,uHeat))*reg*shell;col*=1.-hot*.9;gE+=mix(vec3(1.,.13,.012),vec3(1.,.55,.14),hot*pul)*hot*pul*(uHeat*9.+.8);gK=1.;`}
            for(int i=0;i<6;i++){float w=uW[i].w;if(w>.5){float r=distance(vR,uW[i].xyz)/w;if(r<2.){float n=tri(tCk,vR*.05,bw).r;float q=smoothstep(1.,.45,r+n*.35);col=mix(col,vec3(.02,.008,.006),smoothstep(1.7,.8,r));gE+=mix(vec3(1.4,.12,.015),vec3(3.4,1.5,.45),q)*(q*3.2+smoothstep(1.7,.9,r)*(1.-smoothstep(0.,.13,n))*2.)*(.75+.25*sin(uT*9.));}}}
            float hd=distance(vR,uHit.xyz);gE+=vec3(1.6,.9,.5)*uHit.w*exp(-hd*hd*.004);diffuseColor.rgb=col*(1.-uDead*.55);gE*=1.-uDead;`)
          .replace('#include <roughnessmap_fragment>', spire ? 'float roughnessFactor=.34+rk.g*.6;' : 'float roughnessFactor=clamp(texture2D(roughnessMap,vRoughnessMapUv).g*.7+shell*.34+rk2.g*.35+.08,.42,1.);')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            {vec3 na=tri(tRn,vR*.040,bw).xyz*2.-1.;vec3 nb=tri(tRn,vR*.22,bw).xyz*2.-1.;vec2 dn=na.xy*${spire ? '.55' : '(.35+shell*.8)'}+nb.xy*.45;vec3 tx=normalize(cross(normal,vec3(.13,.99,.05)));vec3 ty=cross(normal,tx);normal=normalize(normal+(tx*dn.x+ty*dn.y)*faceDirection);}`)
          .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=gE;{float fr=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);float bnd=.55+.45*sin(vR.y*.12-uT*5.);totalEmissiveRadiance+=vec3(.30,.18,1.)*uWard*pow(fr,1.5)*(.12+.34*bnd);}`);
      }; m.customProgramCacheKey = () => 'titan' + spire; return m;
    };
    this.body.material = mk(false); this.spires.material = mk(true);
  }
  analyse() {
    // fit hit capsules and surface sites from the skin weights
    const g = this.body.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, nm = g.attributes.normal, bn = this.body.skeleton.bones; const n = p.count, vs = this.vs = [];
    for (let i = 0; i < n; i += 2) { let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j; vs.push({ p: V(p.getX(i), p.getY(i), p.getZ(i)), n: V(nm.getX(i), nm.getY(i), nm.getZ(i)), b: bn[si.getComponent(i, k)].name }); }
    const segs = [['hips', 'spine2'], ['spine2', 'chest'], ['chest', 'head'], ['head', null, V(0, 330, 25)]]; for (const s of ['L', 'R']) segs.push(['upperarm' + s, 'forearm' + s], ['forearm' + s, 'hand' + s], ['hand' + s, 'middleB' + s], ['thigh' + s, 'shin' + s], ['shin' + s, 'foot' + s], ['foot' + s, 'toe' + s]);
    const own = { hips: ['hips', 'spine1'], spine2: ['spine2', 'spine3'], chest: ['chest', 'shoulderL', 'shoulderR', 'neck'], head: ['head'] }; const q = V();
    this.caps = segs.map(([a, b, end]) => { const A = this.b[a].P.clone(), B = end || this.b[b].P.clone(); if (a !== 'head' && !a.match(/[LR]$/)) { A.z += 12; B.z += 12; } const ds = vs.filter(v => (own[a] || [a]).includes(v.b)).map(v => segDist(v.p, A, B, q)).sort((x, y) => x - y); return { a, A, B, r: (ds[ds.length * .62 | 0] || 20) * K, wa: V(), wb: V() }; });
    this.site = {}; for (let [k, [o, d]] of Object.entries(SITES)) { d = d.clone().normalize(); let best = null, bs = -1e9; for (const v of vs) { q.subVectors(v.p, o); const t = q.dot(d); const off = q.addScaledVector(d, -t).length(); const s = t - off * 3; if (t > 0 && off < 26 && s > bs) { bs = s; best = v; } } best ||= vs[0]; this.site[k] = { b: best.b, p: best.p.clone(), n: best.n.clone().lerp(d, .55).normalize(), w: V(), wn: V() }; } this.vs = null;
  }
  crystals() {
    // wardstones: clusters of dark-rooted crystal
    const gs = []; const sh = (h, r, t, a) => { const c = new T.CylinderGeometry(r * .72, r, h * .7, 6, 1).translate(0, h * .35, 0), k = new T.ConeGeometry(r * .72, h * .3, 6).translate(0, h * .85, 0); for (const q of [c.toNonIndexed(), k.toNonIndexed()]) gs.push(q.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(t, a, 0, 'YXZ')))); }; sh(30, 5.2, 0, 0); for (let i = 0; i < 7; i++)sh(rnd(12, 22), rnd(2, 3.8), rnd(.4, .95), i * .9 + rnd(.3)); const g = T.mergeGeometries(gs); g.computeVertexNormals();
    this.nodeGeo = g; this.nodes = Array.from({ length: 5 }, () => { const u = { h: U(0), t: this.u.uT }; const m = new T.MeshStandardMaterial({ color: 0x2a1f66, roughness: .12, metalness: .1, envMapIntensity: 1.6 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uH: u.h, uTm: u.t }); s.vertexShader = 'varying vec3 vO;' + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = 'varying vec3 vO;uniform float uH,uTm;' + '\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `float fr=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.);totalEmissiveRadiance+=vec3(.30,.16,1.)*(.5+1.7*fr+1.3*pow(.5+.5*sin(vO.y*.4-uTm*4.),6.))*1.5+vec3(3.,2.4,3.4)*uH;`); }; const o = new T.Mesh(g, m); o.castShadow = true; o.visible = false; this.g.eng.scene.add(o); return { o, u, hp: 0, max: 1, alive: false, site: null, w: V(), wn: V() }; });
  }
  reset() { this.pos.set(0, 0, 0); this.yaw = this.root.rotation.y = Math.atan2(this.g.start.x, this.g.start.z); this.vel = 0; this.crouch = 0; this.lean = 0; this.twist = 0; this.look = V(); this.ly = this.lp = 0; this.roar = 0; this.atk = null; this.cd = 3; this.last = ''; this.stag = 0; this.bound = 0; this.dead = 0; this.beamA = 0; this.wounds = []; this.round = 0; this.hp = 1700; this.ward = 1; this.u.uWard.value = 1; this.u.uHeat.value = .3; this.u.uDead.value = 0; this.u.uSpire.value = 0; this.jolt = 0; for (const w of this.u.uW.value) w.w = 0; for (const s of ['L', 'R']) { const f = this.foot[s]; f.w.copy(f.home).multiplyScalar(K).applyAxisAngle(Y, this.yaw).add(this.pos); f.t = 1; f.yaw = this.yaw; } this.nodes.forEach(n => { n.alive = false; n.o.visible = false; }); this.pose(0); }
  raiseWard(r, frac = 1) { this.round = r; this.ward = 1; this.stag = 0; this.bound = 0; this.wounds = []; for (const w of this.u.uW.value) w.w = 0; const ks = ROUNDS[r].nodes.slice(0, Math.max(2, Math.ceil(ROUNDS[r].nodes.length * frac))); this.nodes.forEach((n, i) => { const k = ks[i]; n.alive = !!k; n.o.visible = !!k; if (k) { n.site = this.site[k]; n.max = n.hp = 250 + r * 45; n.grow = 0; } }); }
  // --- kinematics ----------------------------------------------------------
  P(b) { return this.b[b].p; }
  toModel(w, o) { return o.copy(w).sub(this.pos).applyAxisAngle(Y, -this.yaw).divideScalar(K); }
  toWorld(m, o) { return o.copy(m).multiplyScalar(K).applyAxisAngle(Y, this.yaw).add(this.pos); }
  fk(n) { const b = this.b[n], p = this.b[b.parent]; b.p.copy(b.P).sub(p.P).applyQuaternion(p.D).add(p.p); return b.p; }
  basis(q, d, pole) { _z.copy(d).normalize(); _x.crossVectors(pole, _z).normalize(); _y.crossVectors(_z, _x); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
  ik(a, b, c, target, pole) {
    const A = this.b[a], B = this.b[b], C = this.b[c], r = A.p, l1 = A.P.distanceTo(B.P), l2 = B.P.distanceTo(C.P); _t.copy(target).sub(r); const L = clamp(_t.length(), Math.abs(l1 - l2) + 2, (l1 + l2) * .995); _t.normalize(); const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1);
    _pl.copy(pole).addScaledVector(_t, -pole.dot(_t)).normalize(); _mid.copy(r).addScaledVector(_t, l1 * ca).addScaledVector(_pl, l1 * Math.sqrt(1 - ca * ca)); const end = _end.copy(r).addScaledVector(_t, L);
    // rest frame uses the rest elbow direction as pole
    _t2.subVectors(C.P, A.P).normalize(); _rp.subVectors(B.P, A.P); _rp.addScaledVector(_t2, -_rp.dot(_t2)).normalize();
    this.basis(_q1, _d1.subVectors(B.P, A.P), _rp).invert(); this.basis(A.D, _d2.subVectors(_mid, r), _pl).multiply(_q1); this.basis(_q1, _d1.subVectors(C.P, B.P), _rp).invert(); this.basis(B.D, _d2.subVectors(end, _mid), _pl).multiply(_q1); B.p.copy(_mid); C.p.copy(end);
  }
  pose(dt) {
    const b = this.b, t = this.time, br = Math.sin(t * .9), c = this.crouch, j = this.jolt * Math.sin(t * 38); this.root.rotation.y = this.yaw;
    const sw = (this.foot.L.lift - this.foot.R.lift); const H = b.hips; H.p.copy(H.P); H.p.y += -6 - c * 58 + br * 1.6 - Math.max(this.foot.L.lift, this.foot.R.lift) * -.08 - this.dead * 62; H.p.x += -sw * .32; H.p.z += c * -14 + this.lean * 10; euler(H.D, .05 + c * .28 + this.lean * .22 + this.dead * .35, this.twist * .3, sw * .0022 + j * .02);
    const L = { spine1: [.03 + c * .10, .18, 0], spine2: [.03 + c * .12 + br * .008, .18, 0], spine3: [.02 + c * .12 + br * .012, .18, 0], chest: [c * .10 + br * .012 + this.dead * .2, .16, 0] }; for (const k in L) { const [x, y] = L[k]; this.fk(k); b[k].D.copy(b[b[k].parent].D).multiply(euler(_q, x + this.lean * .14 - this.roar * .11, this.twist * y, j * .012)); }
    this.fk('neck'); b.neck.D.copy(b.chest.D).multiply(euler(_q, -c * .1 + this.lp * .4 - this.roar * .22, this.ly * .4, 0)); this.fk('head'); b.head.D.copy(b.neck.D).multiply(euler(_q, this.lp * .6 + c * .15 - this.roar * .3 + this.dead * .3 + Math.sin(t * 23) * this.roar * .02, this.ly * .6, Math.sin(t * .7) * .03 + Math.sin(t * 31) * this.roar * .03));
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1, h = this.hand[s]; this.fk('shoulder' + s); const lift = clamp((h.p.y - 260) / 160); b['shoulder' + s].D.copy(b.chest.D).multiply(euler(_q, 0, -k * clamp((h.p.z - 60) / 260) * .3, k * lift * .45)); this.fk('upperarm' + s);
      this.ik('upperarm' + s, 'forearm' + s, 'hand' + s, h.p, _pv.set(k * .75, .15, -.8)); const Hn = b['hand' + s]; Hn.D.copy(b['forearm' + s].D).multiply(euler(_q, h.curl ?? 0, 0, 0)); for (const f of ['pinky', 'ring', 'middle', 'thumb']) { this.fk(f + 'A' + s); const cu = .12 + .1 * Math.sin(t * .8 + k) + (h.grip ?? 0); b[f + 'A' + s].D.copy(Hn.D).multiply(euler(_q, f === 'thumb' ? -cu * .4 : cu * .5, 0, k * -cu * .35)); this.fk(f + 'B' + s); b[f + 'B' + s].D.copy(b[f + 'A' + s].D).multiply(euler(_q, f === 'thumb' ? -cu * .3 : cu * .7, 0, 0)); }
      const f = this.foot[s]; this.fk('thigh' + s); this.toModel(f.w, _a); _a.y = f.home.y + f.lift; this.ik('thigh' + s, 'shin' + s, 'foot' + s, _a, _pv.set(k * .35, .1, 1)); euler(b['foot' + s].D, f.lift * .006, f.yaw - this.yaw, 0); this.fk('toe' + s); b['toe' + s].D.copy(b['foot' + s].D).multiply(euler(_q, -f.lift * .008, 0, 0));
    }
    for (const x of this.order) { const p = x.parent ? this.b[x.parent] : null; if (p) _q.copy(p.D).multiply(p.C).invert(); else _q.copy(x.pc).invert(); x.o.quaternion.copy(_q).multiply(x.D).multiply(x.C); if (!p) x.o.position.copy(x.lp).add(_a.copy(x.p).sub(x.P).applyQuaternion(_q)); }
    this.root.updateMatrixWorld(true);
    for (const x of this.caps) { this.at(x.a, x.A, x.wa); this.at(x.a, x.B, x.wb); } for (const k in this.site) { const s = this.site[k]; this.at(s.b, s.p, s.w); s.wn.copy(s.n).applyQuaternion(this.b[s.b].D).applyAxisAngle(Y, this.yaw); }
    for (const s of ['L', 'R']) { const h = this.hand[s]; h.pw.copy(h.wp); this.toWorld(this.b['hand' + s].p, h.wp); if (dt) h.v.subVectors(h.wp, h.pw).divideScalar(dt); }
    for (const n of this.nodes) if (n.o.visible) { n.grow = Math.min(1, n.grow + dt * 1.4); n.w.copy(n.site.w).addScaledVector(n.site.wn, 9 * K); n.wn.copy(n.site.wn); n.o.position.copy(n.site.w).addScaledVector(n.site.wn, -4 * K); n.o.quaternion.setFromUnitVectors(Y, n.site.wn); n.o.scale.setScalar(n.grow * K); n.u.h.value *= Math.exp(-9 * dt); }
  }
  at(bn, rest, o) { const b = this.b[bn]; return this.toWorld(o.copy(rest).sub(b.P).applyQuaternion(b.D).add(b.p), o); }
  // --- queries -------------------------------------------------------------
  ray(o, d, max) { let t = Infinity; for (const c of this.caps) t = Math.min(t, rayCapsule(o, d, c.wa, c.wb, c.r, Math.min(max, t))); return t; }
  dist(p) { let m = 1e9; for (const c of this.caps) { const d = segDist(p, c.wa, c.wb, _a) - c.r; if (d < m) { m = d; this.cn = this.cn || V(); this.cn.subVectors(p, _a).normalize(); } } return m; }
  // --- brain ---------------------------------------------------------------
  update(dt, pl, active) {
    this.time += dt; this.u.uT.value = this.time; this.u.uHit.value.w *= Math.exp(-7 * dt); this.jolt *= Math.exp(-2.5 * dt); this.roar = damp(this.roar, this.roarT > 0 ? 1 : 0, 3.5, dt); this.roarT = Math.max(0, (this.roarT || 0) - dt);
    const stag = this.stag > 0; this.crouch = damp(this.crouch, stag && !this.dying ? 1 : 0, stag ? 2.4 : 1.2, dt); this.u.uWard.value = damp(this.u.uWard.value, this.ward, 5, dt); this.u.uHeat.value = damp(this.u.uHeat.value, .28 + this.round * .28 + (stag ? .35 : 0) + (this.atk ? .2 : 0), 2, dt);
    if (this.dying) { this.dead = Math.min(1, this.dead + dt * .13); this.u.uDead.value = smooth(.55, 1, this.dead); }
    this.toModel(pl, _pm); const d = Math.hypot(_pm.x, _pm.z), ang = Math.atan2(_pm.x, _pm.z);
    // heading and walk
    const bound = this.bound > 0; if (bound) { this.bound -= dt; if (this.atk) this.cancel(); this.jolt = Math.max(this.jolt, .45); }
    let turn = 0, sp = 0; if (active && !stag && !bound && !this.dying) { const busy = this.atk && (this.atk.n === 'beam' || (this.atk.n === 'sweep' && this.atk.t > 1.1) || this.atk.n === 'slam'); turn = clamp(ang, -.30, .30) * (busy ? .25 : .55); sp = !busy && Math.abs(ang) < 1 ? (d > 330 ? 30 : d > 210 ? 14 : 0) : 0; const out = Math.hypot(this.pos.x, this.pos.z); if (out > 420) { const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); if (hx * this.pos.x + hz * this.pos.z > 0) sp = 0; } }
    this.vel = damp(this.vel, sp, .8, dt); this.yaw += turn * dt; this.pos.x += Math.sin(this.yaw) * this.vel * dt; this.pos.z += Math.cos(this.yaw) * this.vel * dt;
    const look = stag || this.dying ? 0 : 1; this.ly = damp(this.ly, clamp(ang, -.9, .9) * look, 2, dt); const hd = this.b.head.p, pitch = -Math.atan2(_pm.y - hd.y, Math.max(60, d)); this.lp = damp(this.lp, clamp(pitch, -.6, .7) * look, 2, dt);
    for (const s of ['L', 'R']) this.step(this.foot[s], this.foot[s === 'L' ? 'R' : 'L'], dt);
    // rest hands
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1, h = this.hand[s], o = this.foot[s === 'L' ? 'R' : 'L']; if (stag || this.dying) { h.t.set(k * 120, 42 + Math.sin(this.time * 1.3 + k) * 5, 110); h.k = 2.4; } else if (bound) { h.t.set(k * 138, 92 + Math.sin(this.time * 9 + k) * 5, 78); h.k = 5; } else { h.t.set(k * 172, 146 + Math.sin(this.time * .9 + k) * 6, 48 + o.lift * 1.4 - this.foot[s].lift * 1.1); h.k = 1.7; } h.curlT = 0; h.gripT = 0; }
    let tw = 0, ln = 0; if (stag) { this.stag -= dt; if (this.stag <= 0) this.g.onRecover(); } if (active && !stag && !bound && !this.dying) { if (this.atk) { const r = this.run(dt, pl, d, ang); tw = r[0]; ln = r[1]; } else if ((this.cd -= dt) <= 0) this.choose(d); } else if (this.atk) this.cancel();
    this.twist = damp(this.twist, tw, this.atk?.fast ? 7 : 2.2, dt); this.lean = damp(this.lean, ln, this.atk?.fast ? 8 : 2.4, dt);
    for (const s of ['L', 'R']) { const h = this.hand[s]; dampV(h.p, h.t, h.k, dt); h.curl = damp(h.curl || 0, h.curlT, 4, dt); h.grip = damp(h.grip || 0, h.gripT, 5, dt); }
    this.pose(dt); if (this.beamA > .01 && this.atk?.n !== 'beam') { this.beamA = Math.max(0, this.beamA - dt * 4); this.beam.set(this.mouth(), this.be, 16 * this.beamA, this.beamA, this.time); }
  }
  step(f, o, dt) {
    _a.copy(f.home).multiplyScalar(K); _a.z += this.vel * 1.5; _a.applyAxisAngle(Y, this.yaw).add(this.pos); _a.y = 0;
    if (f.t >= 1) { if (o.t >= 1 && (Math.hypot(f.w.x - _a.x, f.w.z - _a.z) > (this.vel > 2 ? 30 : 16) * K || Math.abs(angDiff(f.yaw, this.yaw)) > .3) && (this.wait = (this.wait || 0) - dt) <= 0) { f.t = 0; f.from.copy(f.w); f.fy = f.yaw; } }
    else { f.t = Math.min(1, f.t + dt / 1.45); const e = smooth(.08, .92, f.t); f.to.copy(_a); f.w.lerpVectors(f.from, f.to, e); f.yaw = lerp(f.fy, f.fy + angDiff(f.fy, this.yaw), e); f.lift = Math.sin(Math.PI * clamp((f.t - .05) / .95) ** .85) * 40; if (f.t >= 1) { f.lift = 0; this.wait = .12; this.stomp(f.w); } }
  }
  stomp(p) { _b.set(p.x, 4, p.z); this.fx.dust(_b, 84, 10); this.fx.chunks(_b, 12, 34, 4.2); this.fx.quake(1.5, _b); this.city.crush(p.x, p.z, 72); this.g.audio.stomp(_b); }
  mouth() { return this.site.mouth.w; }
  cancel() { this.atk = null; this.u.uSpire.value = 0; this.cd = 1.5; }
  choose(d) {
    const R = ROUNDS[this.round]; let o = R.atk.filter(a => a !== this.last); if (d > 250) o = o.filter(a => a !== 'sweep'); else o.push('sweep', 'sweep'); if (d < 150) o.push('pulse', 'pulse'); if (d > 700) o = o.filter(a => a !== 'slam'); const n = this.force || pick(o); this.force = null; this.last = n; this.atk = { n, t: 0, s: _pm.x > 0 ? 'L' : 'R', i: 0 }; this.g.onTelegraph(n);
  }
  /** Advance the current attack; returns [torso twist, lean]. */
  run(dt, pl, d, ang) {
    const a = this.atk, t = a.t += dt, G = this.g, hs = this.hand[a.s], k = a.s === 'L' ? 1 : -1; const done = c => { this.atk = null; this.u.uSpire.value = 0; this.cd = ROUNDS[this.round].cd * rnd(.8, 1.2) + (c || 0); };
    if (a.n === 'sweep') {
      const y = clamp(_pm.y, 60, 350), W = 1.35, S = .95; if (t < W) { a.y = y; hs.t.set(k * 235, y + 30, -60); hs.k = 3; hs.gripT = -.5; return [k * .75, .15]; }
      a.fast = true; if (t < W + S) { const e = (t - W) / S, an = lerp(1.9, -1.15, smooth(0, 1, e)) * k; if (!a.w) { a.w = 1; G.audio.whoosh(hs.wp, 1.4); } hs.t.set(Math.sin(an) * 215, a.y, Math.cos(an) * 215 + 20); hs.k = 13; if (!a.hit) for (const c of this.caps) if (c.a.endsWith(a.s) && /arm|hand/.test(c.a) && segDist(pl, c.wa, c.wb, _a) < c.r + 15) { a.hit = 1; G.hurt(34, _b.copy(hs.v).setLength(210)); break; } this.city.crush(hs.wp.x, hs.wp.z, 26 * K, hs.wp.y - 30 * K, hs.v); if (Math.random() < .7) this.fx.smoke(hs.wp, 44, 1, { c: .5, life: 1.8, a: .3 }); return [lerp(.75, -.8, e) * k, .5]; }
      if (t > W + S + .7) done(); return [-k * .5, .2];
    }
    if (a.n === 'slam') {
      const W = 1.5; for (const s of ['L', 'R']) { const q = s === 'L' ? 1 : -1, h = this.hand[s]; if (t < W) { h.t.set(q * 95, 400, 30); h.k = 3.2; h.gripT = .6; } else { h.t.set(q * 52, 22, 175); h.k = 12; h.gripT = .8; } } if (t < W) return [0, -.75]; a.fast = true;
      if (t > W + .34 && !a.w) { a.w = 1; const p = _b.addVectors(this.hand.L.wp, this.hand.R.wp).multiplyScalar(.5).setY(2).clone(); a.p = p; a.r = 0; this.fx.dust(p, 115, 16); this.fx.boom(_a.copy(p).setY(24), 76); this.fx.ring(p, 1050, 74, 2.8, [1.9, .75, .25]); this.fx.chunks(p, 40, 88, 8, 1.5); this.fx.quake(2.6, p); G.audio.slam(p); this.city.crush(p.x, p.z, 120); for (let i = 0; i < 7 + this.round * 3; i++) G.lob(_a.copy(p).setY(10), pl, i); }
      if (a.w) { const o = a.r; a.r = 1050 * (1 - (1 - Math.min(1, (t - W - .34) / 2.8)) ** 1.6); const r = Math.hypot(pl.x - a.p.x, pl.z - a.p.z); if (!a.hit && pl.y < 66 && r > o - 14 && r < a.r + 14) { a.hit = 1; G.hurt(20, _b.set(pl.x - a.p.x, r, pl.z - a.p.z).setLength(95)); } } if (t > W + 3.1) done(); return [0, t < W + 1 ? 1.5 : .5];
    }
    if (a.n === 'volley') {
      const W = 1.25; this.u.uSpire.value = t < W ? smooth(0, W, t) : Math.max(0, 1 - (t - W) / 2.2); if (t < W) return [0, .7]; const n = [14, 20, 28][this.round]; if (a.i < n && t > W + a.i * .075) { const s = this.site[a.i % 2 ? 'back' : 'wBack']; _a.copy(s.w).addScaledVector(s.wn, 40 * K).add(_c.set(rnd(-60, 60), rnd(-20, 70), rnd(-60, 60)).multiplyScalar(K)); G.bolt(_a, _b.set(rnd(-1, 1), rnd(1.2, 2), rnd(-1, 1)).addScaledVector(s.wn, .8).setLength(rnd(120, 190))); a.i++; } if (t > W + 3.2) done(); return [0, .5];
    }
    if (a.n === 'beam') {
      const W = 1.9, B = 3.4 + this.round * .5, m = this.mouth(); _c.subVectors(pl, m).normalize(); if (t < W) { this.roarT = .1; if (Math.random() < .8) { _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).setLength(rnd(80, 170)); this.fx.add(3, _b.copy(m).add(_a), _a.multiplyScalar(-2), { life: .5, size: 1.6, r: 9, g: 2.4, b: .5 }); } this.fx.glow(m, (26 * smooth(0, W, t) + 4) * K, [2.4, .7, .15], .1); this.bd.copy(_c); this.bd.y -= .16; this.bd.normalize(); if (!a.c) { a.c = 1; G.audio.charge(m, W); } return [0, -.4]; }
      if (t < W + B) { if (!a.w) { a.w = 1; G.audio.beam(m, B); this.fx.quake(1.2, m); } this.beamA = Math.min(1, this.beamA + dt * 6) * (t > W + B - .25 ? .8 : 1); const an = this.bd.angleTo(_c), mx = (.20 + this.round * .05) * dt; if (an > 1e-4) this.bd.lerp(_c, Math.min(1, mx / an)).normalize(); let L = 3200; if (this.bd.y < 0) L = Math.min(L, -m.y / this.bd.y); const b = this.city.ray(m, this.bd, L); if (b < L) L = b; this.be = (this.be || V()).copy(m).addScaledVector(this.bd, L); this.beam.set(m, this.be, 19 + Math.sin(t * 50) * 1.5, this.beamA, this.time); this.fx.glow(m, 110, [3, .9, .2], .06); this.fx.shake = Math.max(this.fx.shake, .5);
        if (segDist(pl, m, this.be, _a) < 25) G.hurt(26 * dt, null, true); a.x = (a.x || 0) - dt; if (a.x <= 0 && L < 3100) { a.x = .07; this.fx.boom(_a.copy(this.be).add(_b.set(rnd(-8, 8), rnd(4, 12), rnd(-8, 8))), rnd(24, 44)); this.city.crush(this.be.x, this.be.z, 24); } return [0, .55]; }
      if (t > W + B + .8) done(.5); return [0, .1];
    }
    if (a.n === 'pulse') { const W = 1.5; if (t < W) { this.fx.glow(this.site.wChest.w, 90 * K * smooth(0, W, t), [.5, .3, 2.2], .1); return [0, .95]; } if (!a.w) { a.w = 1; this.nova(pl, 165); } if (t > W + 1.2) done(); return [0, -.8]; }
    done(); return [0, 0];
  }
  nova(pl, r) { r *= K; const c = _b.copy(this.pos).setY(200 * K); this.fx.ring(_a.copy(this.pos).setY(90 * K), r * 1.7, 240 * K, 1.1, [.8, .5, 3]); this.fx.glow(c, 420 * K, [1.2, .7, 3.5], .3); this.fx.quake(2, c); this.g.audio.slam(c); if (Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z) < r + 40 && pl.y < 460 * K) this.g.hurt(18, _c.subVectors(pl, c).setY(20).setLength(210)); }
}
const _q = Q(), _q1 = Q(), _m = new T.Matrix4(), _x = V(), _y = V(), _z = V(), _t = V(), _t2 = V(), _pl = V(), _mid = V(), _end = V(), _rp = V(), _d1 = V(), _d2 = V(), _pv = V(), _a = V(), _b = V(), _c = V(), _pm = V();
