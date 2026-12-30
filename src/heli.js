// Helicopters circling the fight: army Chinooks (model) and news crews (built here, livery painted on a canvas).
import * as T from '../lib/three.js';
import { V, clamp, lerp, damp, smooth, rnd, pick, angDiff, segDist } from './util.js';
import { LITE, EXTRAS } from './device.js';
import { smash } from './impact.js';
const U = v => ({ value: v }), Q1 = new T.Quaternion(), E1 = new T.Euler(0, 0, 0, 'YXZ'), M0 = new T.Matrix4(), M1 = new T.Matrix4(), M2 = new T.Matrix4(), a_ = V(), b_ = V(), c_ = V(), one = V(1, 1, 1);
const REACH = 400; // how close, in metres, the titan's hand can still get to one
const ARMY = 1.75, NEWS = 1.9; // drawn a little over life size so they read against an 800 m titan
const GUNS = { rest: [4, 8], burst: [14, 22], gap: .055, long: 20, speed: 750, reach: 950, spread: .011 }; // army door guns, for show only: seconds between bursts, rounds in one, seconds between rounds, tracer length, m/s, metres
const LAMP = { lights: EXTRAS ? 4 : 0, wide: .09, reach: 1100, power: [2, 34], mech: .2, beam: [.2, .8] }; // searchlights: how many really light what they hit (EXTRAS in device.js turns them off), radius per metre, metres, strength at golden hour and at night (the bosses' hides are very dark), and the share of it for the bright mech
const Z0 = -7.4, Z1 = 3.1, Y0 = -1.1, Y1 = 1.7; // extent of the news hull in metres, and of its livery

/** Hull lofted through superellipse sections [z, centre y, half width, half height]. */
function loft(secs, n = 18) {
  const p = [], ix = []; secs.forEach(([z, y, w, h], j) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = Math.cos(a), s = Math.sin(a), e = .8; p.push(Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * h, z); if (j) { const k = (i + 1) % n, A = (j - 1) * n; ix.push(A + i, A + n + i, A + k, A + k, A + n + i, A + n + k); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g.toNonIndexed();
}
/** Project the livery from the side: left half of the canvas is the port side, right half starboard. `flat` pins a part to one swatch. */
function livery(g, flat) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, u = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) { const port = p.getX(i) + p.getX(i + 1) + p.getX(i + 2) > 0; for (let k = i; k < i + 3; k++) { const t = clamp((p.getZ(k) - Z0) / (Z1 - Z0), .002, .998); u[k * 2] = flat ? flat[0] : port ? .5 - .5 * t : .5 + .5 * t; u[k * 2 + 1] = flat ? flat[1] : clamp((p.getY(k) - Y0) / (Y1 - Y0), .07, .995); } }
  g.setAttribute('uv', new T.BufferAttribute(u, 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g;
}
const DARK = [.02, .02], RED = [.10, .02];
const rod = (a, b, r) => { const d = V(...b).sub(V(...a)), g = new T.CylinderGeometry(r, r, d.length(), 6).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const box = (w, h, l, x, y, z) => new T.BoxGeometry(w, h, l).translate(x, y, z);
function newsHull() {
  const L = [livery(loft([[3.08, -.36, .02, .02], [2.98, -.34, .3, .24], [2.6, -.24, .62, .5], [2.0, -.06, .86, .76], [1.2, .06, .98, .92], [.2, .08, 1.02, .95], [-.8, .1, .98, .9], [-1.7, .18, .78, .72], [-2.5, .32, .48, .48], [-3.2, .42, .3, .3], [-5, .5, .21, .21], [-7.1, .6, .14, .14], [-7.3, .6, .01, .01]])),
    livery(loft([[.9, 1.0, .1, .06], [.5, 1.12, .42, .3], [-.6, 1.18, .5, .38], [-1.7, 1.05, .4, .32], [-2.3, .9, .12, .1]], 12)), livery(box(.09, 1.5, .75, 0, 1.0, -6.95), RED), livery(box(.07, .7, .5, 0, .15, -6.95), RED), livery(box(2.3, .06, .5, 0, .55, -5.5), RED), livery(rod([0, 1.4, 0], [0, 2.05, 0], .09), DARK)];
  for (const s of [-1, 1]) { L.push(livery(rod([s * 1.05, -1.35, 1.9], [s * 1.05, -1.35, -1.9], .06), DARK), livery(rod([s * 1.05, -1.35, 1.9], [s * 1.05, -1.1, 2.3], .06), DARK)); for (const z of [1, -1]) L.push(livery(rod([s * .55, -.7, z], [s * 1.05, -1.35, z], .05), DARK)); }
  L.push(livery(new T.SphereGeometry(.3, 10, 8).translate(0, -.95, 2.15), DARK), livery(rod([0, -.6, 2.15], [0, -.95, 2.15], .1), DARK)); return T.mergeGeometries(L);
}
function paint() {
  const c = document.createElement('canvas'); c.width = LITE ? 1024 : 2048; c.height = c.width / 4; const x = c.getContext('2d'), w = c.width / 2, h = c.height, m = w / (Z1 - Z0), mv = h / (Y1 - Y0);
  for (const side of [0, 1]) {
    x.save(); x.beginPath(); x.rect(side * w, 0, w, h); x.clip(); const X = z => side ? w + (z - Z0) * m : (Z1 - z) * m, Yc = y => (Y1 - y) * mv, poly = (col, ...p) => { x.fillStyle = col; x.beginPath(); p.forEach(([z, y], i) => x[i ? 'lineTo' : 'moveTo'](X(z), Yc(y))); x.fill(); };
    x.fillStyle = '#e4e6e8'; x.fillRect(side * w, 0, w, h); poly('#b3121b', [3.1, -.3], [1.2, -.36], [-2.4, .16], [-7.4, .5], [-7.4, .9], [-2.2, .5], [-7.4, -1.1], [3.1, -1.1]); poly('#e4e6e8', [3.1, -.72], [.8, -.8], [-1.6, -.72], [-2.6, -1.1], [3.1, -1.1]); poly('#15233f', [3.1, -.36], [1.1, -.43], [-2.3, .07], [-7.4, .44], [-7.4, .5], [-2.4, .16], [1.2, -.36], [3.1, -.3]);
    const glass = '#0b1118'; poly(glass, [2.95, -.2], [2.5, .32], [1.75, .86], [1.28, .9], [1.28, -.16]); poly(glass, [1.16, -.14], [1.16, .82], [.2, .82], [.2, -.06]); poly(glass, [.08, -.04], [.08, .82], [-.85, .74], [-.85, .1]); poly('#3d4650', [-.1, 1.02], [-.1, 1.34], [-.7, 1.34], [-.7, 1.02]);
    x.fillStyle = '#15233f'; x.textAlign = 'center'; x.textBaseline = 'middle'; const say = (s, z, y, px, col) => { x.save(); x.translate(X(z), Yc(y)); x.scale(m / mv, 1); x.fillStyle = col; x.font = `700 ${px * mv}px "Oxanium"`; x.fillText(s, 0, 0); x.restore(); }; say('ISLAND NEWS', .1, -.53, .34, '#fff'); say('LIVE', -1.5, .5, .34, '#b3121b');
    x.restore();
  }
  x.fillStyle = '#101317'; x.fillRect(0, h * .94, c.width * .06, h * .06); x.fillStyle = '#b3121b'; x.fillRect(c.width * .06, h * .94, c.width * .08, h * .06); // swatches for DARK and RED
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const blades = (n, r, w) => T.mergeGeometries([new T.CylinderGeometry(.16, .2, .26, 8), ...Array.from({ length: n }, (_, i) => new T.BoxGeometry(w, .04, r).translate(0, .06, r / 2).rotateY(i / n * 6.2832))].map(g => g.toNonIndexed()));

export class Helis {
  constructor(eng, gltf, tex, start) {
    this.S = eng.scene; this.t = 0; this.near = 1e9; this.boldT = rnd(9, 14); this.c = V();
    for (const k of ['heli_d', 'heli_n', 'heli_orm']) tex[k].wrapS = tex[k].wrapT = T.RepeatWrapping;
    const na = LITE ? 2 : 2 + (Math.random() * 2 | 0), nn = LITE ? 2 : 2 + (Math.random() * 2 | 0), list = this.list = []; for (let i = 0; i < na + nn; i++) list.push({ army: i < na, i: i < na ? i : i - na });
    // height bands keep them apart; the lowest clears every rooftop
    const n = list.length, slots = list.map((_, i) => i).sort(() => Math.random() - .5); for (const [i, v] of [[0, 0], [na, 1]]) { const j = slots.indexOf(v); [slots[i], slots[j]] = [slots[j], slots[i]]; } // the two in the opening view fly lowest
    list.forEach((h, i) => { const s = slots[i]; Object.assign(h, { y0: 335 + s * 330 / n, a: s / n * 6.2832 + rnd(-.35, .35), dir: Math.random() < .5 ? -1 : 1, r: rnd(470, 640), y: 0, sp: 34, p: V(), v: V(), off: V(), yaw: 0, roll: 0, pit: 0, spin: rnd(6), next: 0, aim: V(0, 400, 0), ph: rnd(3), m: new T.Matrix4() }); h.y = h.y0; this.plan(h); });
    const sa = Math.atan2(start.x, start.z); for (const [h, s] of [[list[0], 1], [list[na], -1]]) { h.a = sa + s * .42; h.dir = -s; h.r = h.rT = 600; } // one of each crosses the opening view
    const inst = (g, m, k, shadow) => { const q = new T.InstancedMesh(g, m, k); q.frustumCulled = false; q.castShadow = !!shadow && !LITE; q.receiveShadow = true; q.instanceMatrix.setUsage(T.DynamicDrawUsage); this.S.add(q); return q; };
    // army: hull, glass and two spinning rotors from the model
    const parts = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) { const k = ['body', 'glass', 'rotF', 'rotR'].find(k => o.name.startsWith(k) || o.parent.name.startsWith(k)); parts[k] = { g: o.geometry, at: o.getWorldPosition(V()) }; } });
    const am = new T.MeshStandardMaterial({ map: tex.heli_d, normalMap: tex.heli_n, aoMap: tex.heli_orm, roughnessMap: tex.heli_orm, metalnessMap: tex.heli_orm, roughness: 1, metalness: 1, color: 0x9aa088 }), gl = new T.MeshStandardMaterial({ color: 0x0a1016, roughness: .08, metalness: .6 });
    // the smear a turning rotor leaves on camera
    const disc = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 q;void main(){float r=length(q);gl_FragColor=vec4(vec3(.035,.035,.04),smoothstep(1.,.97,r)*(.16+.16*smoothstep(.86,.92,r)));}` });
    const flat = r => new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2);
    this.army = { n: na, sc: ARMY, draw: [[inst(parts.body.g, am, na, 1), parts.body.at], [inst(parts.glass.g, gl, na), parts.glass.at], [inst(parts.rotF.g, am, na, 1), parts.rotF.at, 21], [inst(parts.rotR.g, am, na, 1), parts.rotR.at, -21], [inst(flat(6.9), disc, na), parts.rotF.at], [inst(flat(6.9), disc, na), parts.rotR.at]], nav: [[1.4, 1.2, 0], [-1.4, 1.2, 0], [0, .3, -2], [0, 4.2, -5.4]], lamp: V(0, .4, 4.6) };
    const nm = new T.MeshStandardMaterial({ map: paint(), roughness: .32, metalness: .15, envMapIntensity: 1.1 }), bm = new T.MeshStandardMaterial({ color: 0x15171a, roughness: .5 });
    this.news = { n: nn, sc: NEWS, draw: [[inst(newsHull(), nm, nn, 1), V()], [inst(blades(3, 5.3, .3), bm, nn, 1), V(0, 2, 0), 30], [inst(flat(5.35), disc, nn), V(0, 2.06, 0)], [inst(blades(2, .9, .14).rotateZ(Math.PI / 2), bm, nn), V(.24, .62, -7), 60, 1]], nav: [[1.1, -.2, .2], [-1.1, -.2, .2], [0, -1, -1], [0, 1.8, -7]], lamp: V(0, -1, 2.3) };
    // searchlights
    const cg = new T.CylinderGeometry(1, .02, 1, 28, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2); this.beams = new T.InstancedMesh(cg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: this.glare = U(.4) }, vertexShader: `varying float z,f;void main(){z=position.z;vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*vec3(normalize(position.xy+1e-5),0.));vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);f=abs(dot(n,normalize(-p.xyz)));gl_Position=projectionMatrix*p;}`, fragmentShader: `uniform float k;varying float z,f;void main(){float a=pow(clamp(1.-z,0.,1.),1.1)*pow(clamp(f,0.,1.),2.4);gl_FragColor=vec4(vec3(1.,.93,.78)*a*k,1.);}` }), n); this.beams.frustumCulled = false; this.S.add(this.beams);
    this.spots = list.slice(0, LAMP.lights).map(h => { const l = new T.SpotLight(0xfff0d2, 0, 0, Math.atan(LAMP.wide * 1.05), .55, 0); h.spot = l; this.S.add(l, l.target); return l; });
    // tracer rounds
    this.rounds = []; this.tracer = new T.InstancedMesh(new T.CapsuleGeometry(.26, 20, 2, 6).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(7, 2.9, .65), fog: false }), LITE ? 60 : 110); this.tracer.frustumCulled = false; this.tracer.count = 0; this.S.add(this.tracer);
    // navigation lights and strobes
    this.np = new Float32Array(n * 15); this.nc = new Float32Array(n * 15); const pg = this.pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(this.np, 3)); pg.setAttribute('col', new T.BufferAttribute(this.nc, 3));
    const pts = new T.Points(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: U(LITE ? .7 : 1) }, vertexShader: `attribute vec3 col;varying vec3 c;uniform float k;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(5200./-p.z,5.,46.)*k;}`, fragmentShader: `varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*(pow(max(1.-r,0.),3.)+smoothstep(.75,1.,1.-r)*5.),1.);}` })); pts.frustumCulled = false; this.S.add(pts);
  }
  /** Pick a new distance, height and pace; crews sometimes hang still to film. */
  plan(h) { h.next = rnd(7, 15); h.rT = h.army ? rnd(500, 740) : rnd(430, 640); h.yT = h.y0 + rnd(-22, 22); h.spT = !h.army && Math.random() < .35 ? 7 : rnd(30, 52); h.on = pick(['titan', 'titan', 'player']); }
  /** Where a helicopter sits in the titan's own frame: angle off its nose, distance and height, in metres. */
  rel(h, t) { const x = h.p.x - t.pos.x, z = h.p.z - t.pos.z; return { an: angDiff(t.yaw, Math.atan2(x, z)), r: Math.hypot(x, z), y: h.p.y }; }
  /** One the titan could reach right now, or null. */
  prey(t) { return this.list.find(h => { if (h.down || h.away || !h.live) return false; const q = this.rel(h, t); return q.r < REACH && Math.abs(q.an) < 1.35; }) || null; }
  /** Knock one out of the sky. `v` is the velocity of whatever hit it. */
  kill(h, g, v) {
    if (h.down) return; h.down = 1; h.fall = 0; h.bold = 0; h.v.addScaledVector(v, .5).clampLength(0, 190); h.v.y += 18; h.tum = [rnd(-3, 3), rnd(3, 6) * (Math.random() < .5 ? -1 : 1), rnd(-3, 3)];
    const F = g.fx, s = h.army ? 1.3 : 1; F.boom(h.p, 26 * s); F.chunks(h.p, 14, 70, 2.2); F.sparks(h.p, 60, 90, { size: .8, life: 1.2 }); F.light(h.p, 6e4, .5); if (v.lengthSq() > 1) smash(g, h.p, v, .85); else { F.quake(.8, h.p); g.audio.boom(h.p, 1.6); } if (g.state === 'fight' && !(g.hud.msgT > 0)) g.hud.message(h.army ? 'CHINOOK DOWN' : 'NEWS CREW DOWN', '', 1.6, 'small');
  }
  /** A wreck tumbles, burns, hits the city, and after a while a replacement flies in from the sea. */
  wreck(h, dt, g) {
    const F = g.fx; if (h.down === 1) {
      h.fall += dt; h.v.y -= 30 * dt; h.v.multiplyScalar(Math.exp(-.12 * dt)); h.p.addScaledVector(h.v, dt); h.pit += h.tum[0] * dt; h.yaw += h.tum[1] * dt; h.roll += h.tum[2] * dt; h.sm = (h.sm || 0) - dt; if (h.sm <= 0) { h.sm = .035; F.smoke(h.p, 9, 1, { c: .1, life: 3.2, a: .7, heat: 1.2 }); F.glow(h.p, 13, [4, 1.3, .3], .08); }
      if (h.p.y < 3 || g.city.hit(h.p) || h.fall > 14) { h.down = 2; h.fall = rnd(12, 20); g.city.surface(h.p, h.v); F.boom(h.p, h.army ? 44 : 34); F.dust(h.p, 26, 6); F.chunks(h.p, 16, 55, 3); F.light(h.p, 8e4, .6); F.quake(1, h.p); g.audio.boom(h.p, 1.8); g.city.blast(h.p, h.v); }
    } else if ((h.fall -= dt) <= 0) { h.down = 0; h.live = 0; h.away = 1; h.off.set(0, 0, 0); h.v.set(0, 0, 0); h.roll = h.pit = 0; h.r = 1750; h.a = rnd(6.28); h.y = h.y0; this.plan(h); }
  }
  /** Anything caught by a swinging arm or the beam goes down. */
  hazard(h, g) {
    const t = g.titan, a = t.atk; if (h.dodge > 0) return; const s = h.army ? 22 : 15; if (t.strikes) { const v = t.strikes(h.p, s); if (v) this.kill(h, g, v); return; } if (t.beamA > .5 && t.be && segDist(h.p, t.mouth(), t.be, a_) < 22 + s) return this.kill(h, g, c_.set(0, 0, 0));
    if (a?.fast && /swat|sweep|slam/.test(a.n)) for (const c of t.caps) if (/arm|hand/.test(c.a) && (a.n === 'slam' || c.a.endsWith(a.s)) && segDist(h.p, c.wa, c.wb, a_) < c.r + s) return this.kill(h, g, t.hand[c.a.slice(-1)].v);
  }
  /** Army door gunners fire a burst at the titan now and then. Only for show: nothing is ever hurt. */
  guns(dt, g) {
    const t = g.titan, F = g.fx;
    if (g.state === 'fight' && !t.dying) for (const h of this.list) {
      if (!h.army || h.down || h.away || !h.live || h.dodge > 0) { h.burst = 0; continue; } h.wait ??= rnd(1, 6);
      if (!(h.burst > 0)) { if ((h.wait -= dt) > 0) continue; h.wait = rnd(...GUNS.rest); h.burst = Math.round(rnd(...GUNS.burst)); h.gun = 0; (h.mark ||= V()).set(rnd(-70, 70), rnd(-110, 60), rnd(-70, 70)); }
      h.gun -= dt; if (h.gun > 0) continue; h.gun = GUNS.gap; h.burst--;
      a_.copy(t.site.chest.w).add(h.mark); const left = Math.cos(h.yaw) * (a_.x - h.p.x) - Math.sin(h.yaw) * (a_.z - h.p.z) > 0 ? 1 : -1, p = V(left * 1.7, .3, 3).applyMatrix4(h.m), d = a_.sub(p).normalize().clone();
      d.x += rnd(-1, 1) * GUNS.spread; d.y += rnd(-1, 1) * GUNS.spread; d.z += rnd(-1, 1) * GUNS.spread; d.normalize(); const L = t.ray(p, d, GUNS.reach); if (this.rounds.length < this.tracer.instanceMatrix.count) this.rounds.push({ p: p.clone(), d, go: 0, L: Math.min(L, GUNS.reach), hit: L < GUNS.reach });
      F.glow(p, 6 * clamp(p.distanceTo(g.eng.camera.position) / 220, 1, 3), [5, 2.4, .7], .05, h.v); g.audio.doorgun(p);
    }
    this.rounds = this.rounds.filter(r => { const s = GUNS.speed * dt; r.L -= s; r.go += s; if (r.L > 0) { r.p.addScaledVector(r.d, s); return true; } if (r.hit) { r.p.addScaledVector(r.d, s + r.L); if (Math.random() < .35) F.smoke(r.p, 5, 1, { c: .4, life: 1.1, a: .35 }); } /* a puff of dust, no flash: sparks made the boss glitter */ return false; });
    const eye = g.eng.camera.position; this.tracer.count = this.rounds.length; this.rounds.forEach((r, i) => { const w = clamp(r.p.distanceTo(eye) / 170, 1, 6); /* thicker far off, so a burst still shows across the city */ const l = Math.min(r.go, GUNS.long * (1 + w * .11)); /* trails behind the round, never back through the helicopter */ this.tracer.setMatrixAt(i, M0.compose(c_.copy(r.p).addScaledVector(r.d, -l / 2), Q1.setFromUnitVectors(b_.set(0, 0, 1), r.d), a_.set(w, w, l / 21 + .01))); }); this.tracer.instanceMatrix.needsUpdate = true;
  }
  update(dt, g) {
    const titan = g.titan, player = g.pl.pos;
    if (dt <= 0) return; this.t += dt; this.eye = g.eng.camera.position; const n = this.night = g.eng.dusk.k ** 1.5; this.glare.value = lerp(...LAMP.beam, n); this.c.x = damp(this.c.x, titan.pos.x, .6, dt); this.c.z = damp(this.c.z, titan.pos.z, .6, dt); this.near = 1e9;
    // now and then a crew pushes in close for a better shot
    if (g.state === 'fight' && !(titan.stag > 0) && (this.boldT -= dt) < 0) { const c = this.list.filter(h => !h.down && !h.away && Math.abs(this.rel(h, titan).an) < 1.1).sort((x, y) => x.r - y.r)[0]; this.boldT = c ? rnd(20, 32) : 2; if (c) { c.bold = 16; c.rT = 335; c.yT = clamp(c.y0, 430, 560); c.spT = 9; c.next = 16; } }
    this.list.forEach((h, k) => {
      const G = h.army ? this.army : this.news; if (h.down) this.wreck(h, dt, g); else this.fly(h, dt, titan, player, g.grap?.reel && g.grap.h === h ? g.grap : null);
      if (!h.down) this.hazard(h, g); this.place(h, k, G, h.down === 2 ? 0 : G.sc, dt, titan, player);
    });
    this.guns(dt, g); for (const G of [this.army, this.news]) for (const [m] of G.draw) m.instanceMatrix.needsUpdate = true; this.beams.instanceMatrix.needsUpdate = true; this.pg.attributes.position.needsUpdate = this.pg.attributes.col.needsUpdate = true;
  }
  /** Let go after being hauled in: it lurches off sideways, then finds its way back to its orbit. */
  fling(h, from) { h.dodge = 1.1; h.jink = V().subVectors(h.p, from).setY(0).normalize().multiplyScalar(70); h.jink.y = -25; h.roll += (Math.random() < .5 ? -1 : 1) * .7; h.pit += .3; }
  /** `tow` is the player's grapple while it has hold of this one. */
  fly(h, dt, titan, player, tow) {
      if ((h.next -= dt) < 0) this.plan(h); h.bold = Math.max(0, (h.bold || 0) - dt); h.dodge = Math.max(0, (h.dodge || 0) - dt); if (h.away && h.r < 800) h.away = 0; h.r = damp(h.r, h.rT, h.bold > 0 ? .4 : h.away ? .16 : .12, dt); h.y = damp(h.y, h.yT, .25, dt); h.sp = damp(h.sp, h.spT, .5, dt); h.a += h.dir * h.sp / h.r * dt;
      const t = this.t + h.ph * 9; b_.set(this.c.x + Math.sin(h.a) * h.r, h.y + Math.sin(t * .7) * 3, this.c.z + Math.cos(h.a) * h.r);
      const d = a_.copy(b_).add(h.off).sub(player).length(); if (d < 85 && !tow) h.off.addScaledVector(a_.normalize(), (85 - d) * dt * 4); if (h.dodge > 0) h.off.addScaledVector(h.jink, dt); h.off.multiplyScalar(Math.exp(-.5 * dt)); c_.copy(b_); b_.add(h.off); // give way to the mech
      if (tow) { tow.half = Math.min(tow.half, player.distanceTo(tow.mid)); b_.copy(tow.mid).addScaledVector(tow.dir, tow.half); h.off.subVectors(b_, c_); }
      if (h.live) h.v.lerp(a_.subVectors(b_, h.p).divideScalar(dt).clampLength(0, 130), 1 - Math.exp(-3 * dt)); h.p.copy(b_);
      const face = Math.atan2(titan.pos.x - h.p.x, titan.pos.z - h.p.z), go = h.v.lengthSq() > 4 ? Math.atan2(h.v.x, h.v.z) : face, want = h.army ? go + angDiff(go, face) * .12 : go + angDiff(go, face) * (h.sp < 20 ? 1 : .6);
      if (!h.live) { h.yaw = want; h.live = 1; } const dy = tow ? 0 : clamp(angDiff(h.yaw, want), -.7, .7) * (1 - Math.exp(-1.6 * dt)); h.yaw += dy; const f = Math.sin(h.yaw) * h.v.x + Math.cos(h.yaw) * h.v.z, s = Math.cos(h.yaw) * h.v.x - Math.sin(h.yaw) * h.v.z;
      h.pit = damp(h.pit, clamp(f * .0032, -.2, .2), 1.5, dt); h.roll = damp(h.roll, clamp(-s * .0045 - dy / dt * .35, -.4, .4) + Math.sin(t * 1.3) * .012, 1.5, dt); if (tow) { h.roll += Math.sin(t * 23) * 1.6 * dt; h.pit += Math.sin(t * 17) * 1.2 * dt; }
      this.near = Math.min(this.near, d);
  }
  place(h, k, G, sc, dt, titan, player) {
      const t = this.t + h.ph * 9, lit = h.down ? 0 : 1; h.m.compose(h.p, Q1.setFromEuler(E1.set(h.pit, h.yaw, h.roll)), a_.setScalar(sc || 1e-4)); h.spin += dt * (h.down ? .3 : 1);
      for (const [mesh, at, w, side] of G.draw) { M1.makeTranslation(at.x, at.y, at.z); if (w) M1.multiply(side ? M2.makeRotationX(h.spin * w) : M2.makeRotationY(h.spin * w)); mesh.setMatrixAt(h.i, M0.multiplyMatrices(h.m, M1)); }
      // searchlight
      const me = h.on === 'player', w = t * .23; c_.copy(me ? player : titan.site.chest.w); if (!me) { c_.x += Math.sin(w * 1.3 + k * 2) * 75; c_.y += Math.sin(w + k * 1.7) * 130 - 20; c_.z += Math.cos(w * 1.1 + k) * 75; } /* roams over the body */ h.aim.lerp(c_, 1 - Math.exp(-1.1 * dt)); a_.copy(G.lamp).applyMatrix4(h.m); c_.subVectors(h.aim, a_); c_.normalize(); const hit = lit ? titan.ray(a_, c_, LAMP.reach) : 1, L = Math.min(LAMP.reach, hit + 120 /* the rough shape it is tested against stands well off the skin */, c_.y < -.02 ? a_.y / -c_.y + 10 : 1e9); Q1.setFromUnitVectors(b_.set(0, 0, 1), c_); this.beams.setMatrixAt(k, M0.compose(a_, Q1, b_.set(L * LAMP.wide, L * LAMP.wide, L * 1.25).multiplyScalar(lit || 1e-4)));
      if (h.spot) { h.spot.position.copy(a_); h.spot.target.position.copy(a_).addScaledVector(c_, 100); h.spot.target.updateMatrixWorld(); h.spot.distance = L * 1.3 + 160; h.hot = damp(h.hot ?? 1, me ? LAMP.mech : 1, me ? 6 : 1.2, dt); h.spot.intensity = lit * h.hot * lerp(...LAMP.power, this.night); }
      // red to port, green to starboard, white strobe, red beacon, lamp face
      const st = (t * .9) % 1, S = st < .05 || (st > .12 && st < .17) ? 7 : 0, B = Math.max(0, Math.sin(t * 5)) ** 6 * 4; [[2.6, .12, .05], [.05, 2.0, .35], [S, S, S], [B, B * .06, B * .03]].forEach((c, i) => { b_.set(...G.nav[i]).applyMatrix4(h.m).toArray(this.np, (k * 5 + i) * 3); this.nc.set(c.map(q => q * lit), (k * 5 + i) * 3); }); a_.toArray(this.np, (k * 5 + 4) * 3); const F = lit * (1 + this.night) * (1 + 6 * this.night * smooth(.985, 1, b_.subVectors(this.eye, a_).normalize().dot(c_))); /* glares when it points at you */ this.nc.set([2.2 * F, 2 * F, 1.6 * F], (k * 5 + 4) * 3);
  }
}
