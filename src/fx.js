// GPU-drawn, CPU-simulated particles rendered half-res with soft depth; plus debris, beams, rings.
import * as T from '../lib/three.js';
import { FOG } from './engine.js';
import { uDay } from './dusk.js';
import { V, rnd, clamp } from './util.js';
const MAX = 2600, U = v => ({ value: v });
export const KIND = { smoke: 0, boom: 1, glow: 2, spark: 3 };

export class FX {
  constructor(eng, tex) {
    this.eng = eng; this.live = []; this.pool = []; this.shake = 0; this.temp = [];
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aP = A('iP', 4); this.aC = A('iC', 4); this.aM = A('iM', 4); this.aV = A('iV', 3); this.geo = g;
    const m = new T.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
      uniforms: { ...eng.depthU, uDay, tS: U(tex.smoke), tB: U(tex.boom) },
      vertexShader: `attribute vec4 iP,iC,iM;attribute vec3 iV;varying vec2 q;varying vec4 vC,vM;varying vec3 vV;varying float vS;
        void main(){vec4 mv=viewMatrix*vec4(iP.xyz,1.);vec2 p=position.xy;q=p;vC=iC;vM=iM;vS=iP.w;
        if(iM.y>2.5){vec3 v=(viewMatrix*vec4(iV,0.)).xyz;float l=length(v.xy);vec2 d=l>.001?v.xy/l:vec2(0,1);mv.xy+=d*p.y*(iP.w+l*.03)+vec2(-d.y,d.x)*p.x*iP.w;}
        else{float c=cos(iM.x),s=sin(iM.x);mv.xy+=mat2(c,s,-s,c)*p*iP.w;}
        vV=mv.xyz;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D tDepth,tS,tB;uniform vec2 uRes,uNF;varying vec2 q;varying vec4 vC,vM;varying vec3 vV;varying float vS;uniform vec2 uDay;
#define DAY uDay
${FOG}
        void main(){float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r*2.-1.;float sz=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));float pz=-vV.z;
        float soft=vM.y>1.5?clamp((sz-pz)/2.+.5,0.,1.):smoothstep(0.,1.,(sz-pz)/max(vS*.7,1.)+.12);soft*=smoothstep(1.,3.+vS*.45,pz);if(soft<=.002)discard;
        vec3 w=(vec4(vV,0.)*viewMatrix).xyz;float L=length(w);vec3 rd=w/L;float fg=airAmount(cameraPosition,rd,L);vec2 uv=q*.5+.5;
        if(vM.y<.5){float i=floor(vM.z);vec4 s=texture2D(tS,(vec2(mod(i,4.),3.-floor(i/4.))+clamp(uv,.01,.99))/4.);
          float sun=pow(max(dot(rd,sunDir()),0.),6.);vec3 lit=vC.rgb*(s.rgb*s.rgb*mix(vec3(1.05,.72,.55),vec3(.22,.17,.24),DAY.y)+mix(vec3(.05,.055,.075),vec3(.028,.034,.062),DAY.y))+mix(vec3(1.,.42,.14),vec3(.42,.10,.05),DAY.y)*sun*(1.-s.a)*.55*vC.rgb;
          lit+=vec3(1.5,.42,.07)*vM.w*s.r; float a=s.a*vC.a*soft;gl_FragColor=vec4(mix(lit,airColor(rd),fg)*a,a);}
        else if(vM.y<1.5){float f=clamp(vM.z,0.,1.)*63.;float i=floor(f);vec2 e=clamp(uv,.01,.99);
          vec4 a=texture2D(tB,(vec2(mod(i,8.),7.-floor(i/8.))+e)/8.);i=min(i+1.,63.);vec4 b=texture2D(tB,(vec2(mod(i,8.),7.-floor(i/8.))+e)/8.);vec4 s=mix(a,b,fract(f));
          vec3 c=pow(s.rgb,vec3(2.2));c=c*vC.rgb*(1.+vM.w*4.*max(c.r-c.b,0.));float al=s.a*vC.a*soft;gl_FragColor=vec4(mix(c,airColor(rd),fg*.8)*al,al);}
        else{float r=vM.y<2.5?length(q):length(vec2(q.x,q.y));float k=vM.y<2.5?pow(max(1.-r,0.),2.6):pow(max(1.-abs(q.x),0.),1.5)*max(1.-abs(q.y),0.);gl_FragColor=vec4(vC.rgb*vC.a*k*soft*(1.-fg),0.);}}`
    });
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; eng.fxScene.add(mesh); this.mat = m;
    // debris
    const rg = new T.IcosahedronGeometry(1, 1), pa = rg.attributes.position, seen = {}; for (let i = 0; i < pa.count; i++) { const k = [pa.getX(i), pa.getY(i), pa.getZ(i)].map(x => x.toFixed(3)).join(); const f = seen[k] ??= rnd(.55, 1.1); pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f * .8, pa.getZ(i) * f); } rg.computeVertexNormals();
    // explosions light the rubble from a few metres away: cap it so it stays rock instead of a white shape
    const rm = new T.MeshStandardMaterial({ map: tex.rock_d, normalMap: tex.rock_n, roughness: .95, color: 0xb0a8a0 }); rm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight/=max(1.,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b))/(diffuseColor.r*1.6+.1));\n#include <opaque_fragment>'); };
    this.rocks = new T.InstancedMesh(rg, rm, 260); this.rocks.castShadow = true; this.rocks.frustumCulled = false; eng.scene.add(this.rocks);
    this.rk = Array.from({ length: 260 }, () => ({ on: false, p: V(), v: V(), r: new T.Euler(), w: V(), s: 1 })); this.ri = 0; this._m = new T.Matrix4(); this._q = new T.Quaternion(); for (let i = 0; i < 260; i++) this.rocks.setMatrixAt(i, this._m.makeScale(0, 0, 0));
    // pooled shockwave rings
    this.rings = Array.from({ length: 8 }, () => {
      const m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, .5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: U(new T.Color()), a: U(0) }, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 u;uniform vec3 c;uniform float a;void main(){gl_FragColor=vec4(c*a*pow(1.-u.y,2.5),1.);}` }));
      m.visible = false; m.frustumCulled = false; eng.scene.add(m); return { m, t: 1, d: 1, r: 1, h: 1 };
    });
    // one big energy blast: a shell of torn light that sweeps outwards
    this.wv = { t: 1, d: 1, r: 1, R: 0, p: V() }; this.wu = { c: U(new T.Color()), a: U(0), t: U(0) }; this.wm = new T.Mesh(new T.IcosahedronGeometry(1, 24), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: this.wu, vertexShader: `varying vec3 n,v,o;void main(){o=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`, fragmentShader: `varying vec3 n,v,o;uniform vec3 c;uniform float a,t;float w(vec3 p){return sin(p.x+sin(p.y*1.7+t*5.))*sin(p.y*1.3+sin(p.z*1.9-t*4.))*sin(p.z*1.1+sin(p.x*1.5));}void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.2),k=w(o*9.)+.5*w(o*21.+3.),l=smoothstep(.16,.0,abs(k));gl_FragColor=vec4(c*a*(f*f*.8+l*(.035+f*.55)+.006),1.);}` }));
    this.wm.visible = false; this.wm.frustumCulled = false; eng.scene.add(this.wm);
    // muzzle/explosion lights
    this.lights = Array.from({ length: 3 }, () => { const l = new T.PointLight(0xff8840, 0, 420, 1.6); eng.scene.add(l); return { l, k: 0, d: 1 }; });
  }
  add(kind, p, v, o) {
    if (this.live.length >= MAX) { if (kind > 1) return null; this.pool.push(this.live.shift()); }
    const q = this.pool.pop() || { p: V(), v: V() }; q.k = kind; q.p.copy(p); v ? q.v.copy(v) : q.v.set(0, 0, 0);
    q.t = 0; q.L = o.life ?? 1; q.s0 = o.size ?? 1; q.s1 = o.grow ?? q.s0; q.r = o.r ?? 1; q.g = o.g ?? 1; q.b = o.b ?? 1; q.a = o.a ?? 1; q.drag = o.drag ?? 0; q.gy = o.gy ?? 0; q.h = o.heat ?? 0; q.rot = rnd(6.28); q.w = o.spin ?? rnd(-.15, .15); q.i = rnd(16) | 0; q.d = 0; this.live.push(q); return q;
  }
  smoke(p, s, n = 1, o = {}) { for (let i = 0; i < n; i++) { const c = (o.c ?? .55) * rnd(.8, 1.15); this.add(0, _p.copy(p).add(_r.set(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).multiplyScalar(s * (o.spread ?? .5))), _v.set(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).multiplyScalar(s * (o.vel ?? .35)), { life: rnd(.7, 1.2) * (o.life ?? 3.5), size: s * rnd(.35, .6), grow: s * rnd(1.1, 1.9), r: c, g: c * .93, b: c * .87, a: o.a ?? .75, drag: 1.1, gy: o.gy ?? .6, heat: o.heat ?? 0 }); } }
  sparks(p, n, sp, o = {}) { for (let i = 0; i < n; i++) { _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(sp * rnd(.25, 1)); if (o.dir) _v.addScaledVector(o.dir, sp * .7); this.add(3, p, _v, { life: rnd(.25, 1) * (o.life ?? .9), size: o.size ?? .35, r: o.r ?? 9, g: o.g ?? 3.6, b: o.b ?? .9, drag: 1.2, gy: o.gy ?? -30 }); } }
  glow(p, s, c, life = .15, v) { this.add(2, p, v, { life, size: s, grow: s * .6, r: c[0], g: c[1], b: c[2] }); }
  boom(p, s, o = {}) {
    this.add(1, p, null, { life: (o.life ?? .75) + s * .012, size: s * .75, grow: s * 1.35, r: 1.6, g: 1.6, b: 1.6, heat: o.heat ?? 1.4 }); if (s > 10) for (let i = 0; i < 3; i++) this.add(1, _p.copy(p).add(_r.set(rnd(-1, 1), rnd(-.5, 1), rnd(-1, 1)).multiplyScalar(s * .55)), null, { life: rnd(.7, 1.1) + s * .012, size: s * .4, grow: s * .9, r: 1.5, g: 1.5, b: 1.5, heat: 1.2 });
    this.glow(p, s * 3.2, [5, 2, .7], .22); this.sparks(p, Math.min(26, 5 + s * .8), 22 + s * 3, { size: .2 + s * .012 }); if (!o.nosmoke) this.smoke(p, s * .9, s > 10 ? 4 : 1, { c: .22, life: 2.4 + s * .04, a: .6, heat: .15 }); if (s > 8) this.light(p, s * 1.2e4 * (o.lit ?? 1), .5);
  }
  dust(p, s, n = 6) { this.smoke(p, s, n, { c: .62, life: 5, vel: .4, a: .7, gy: 1.5, spread: .9 }); }
  light(p, k, d = .4, c = 0xff8840) { const l = this.lights.reduce((a, b) => a.l.intensity < b.l.intensity ? a : b); l.l.position.copy(p); l.k = k; l.d = d; l.t = 0; l.l.color.set(c); l.l.intensity = k; }
  chunks(p, n, sp, size, up = 1) { for (let i = 0; i < n; i++) { const c = this.rk[this.ri = (this.ri + 1) % 260]; c.on = true; c.p.copy(p).add(_r.set(rnd(-1, 1), rnd(0, .5), rnd(-1, 1)).multiplyScalar(size * 3)); c.v.set(rnd(-1, 1), rnd(.4, 1.6) * up, rnd(-1, 1)).multiplyScalar(sp); c.w.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)); c.s = size * rnd(.25, 1.1); } }
  /** Expanding ring. Lies flat on the ground, or square to `axis` (unit vector) with its skirt trailing along it. */
  ring(p, r, h, d, col, axis = UP) { const x = this.rings.find(q => q.t >= q.d) || this.rings[0]; x.m.position.copy(p); x.m.quaternion.setFromUnitVectors(UP, axis); x.r = r; x.h = h; x.d = d; x.t = 0; x.m.material.uniforms.c.value.set(...col); x.m.visible = true; }
  /** Energy blast from p, out to r metres in d seconds. `wv.R` is how far its front has got while `wv.t < wv.d`. */
  blast(p, r, d, col) { const w = this.wv; w.p.copy(p); w.r = r; w.d = d; w.t = w.R = 0; this.wu.c.value.set(...col); this.wm.position.copy(p); this.wm.scale.setScalar(1); this.wm.visible = true; }
  quake(k, p) { const d = p ? p.distanceTo(this.eng.camera.position) : 0; this.shake = Math.min(3.2, Math.max(this.shake, k * clamp(1 - d / 2100, .08, 1))); }
  update(dt) {
    const L = this.live, cam = this.eng.camera.position, D = this.eng.camera.getWorldDirection(_d); this.shake *= Math.exp(-2.6 * dt);
    let n = 0; for (let i = 0; i < L.length; i++) { const q = L[i]; q.t += dt; if (q.t >= q.L) { this.pool.push(q); continue; } const f = Math.exp(-q.drag * dt); q.v.multiplyScalar(f); q.v.y += q.gy * dt; q.p.addScaledVector(q.v, dt); q.rot += q.w * dt; if (q.p.y < .3 && q.k === 3) { q.p.y = .3; q.v.y *= -.35; } q.d = (q.p.x - cam.x) * D.x + (q.p.y - cam.y) * D.y + (q.p.z - cam.z) * D.z; L[n++] = q; }
    L.length = n; L.sort((a, b) => b.d - a.d); let j = 0; const P = this.aP.array, C = this.aC.array, M = this.aM.array, W = this.aV.array;
    for (const q of L) { if (q.d < -q.s1) continue; const t = q.t / q.L, e = q.k < 2 ? 1 - (1 - t) ** 2.4 : t; let a = q.a; if (q.k === 0) a *= Math.min(1, t * 9) * (1 - t) ** 1.3; else if (q.k === 1) a *= t > .8 ? (1 - t) * 5 : 1; else a *= 1 - t; const i4 = j * 4, i3 = j * 3; P[i4] = q.p.x; P[i4 + 1] = q.p.y; P[i4 + 2] = q.p.z; P[i4 + 3] = q.s0 + (q.s1 - q.s0) * e; C[i4] = q.r; C[i4 + 1] = q.g; C[i4 + 2] = q.b; C[i4 + 3] = a; M[i4] = q.k === 3 ? 0 : q.rot; M[i4 + 1] = q.k; M[i4 + 2] = q.k === 1 ? t : q.i; M[i4 + 3] = q.h * (q.k === 0 ? 1 - t : 1); W[i3] = q.v.x; W[i3 + 1] = q.v.y; W[i3 + 2] = q.v.z; j++; }
    this.geo.instanceCount = j; for (const a of [this.aP, this.aC, this.aM, this.aV]) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
    let any = false; this.rk.forEach((c, i) => { if (!c.on) return; any = true; c.v.y -= 32 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; if (c.p.y < c.s * .3) { if (c.v.y < -14) { c.v.multiplyScalar(.35); c.v.y *= -.8; c.p.y = c.s * .3; if (c.s > 2.5) this.dust(c.p, c.s * 2.5, 1); } else { c.p.y -= dt * 2; if (c.p.y < -c.s) { c.on = false; } c.v.set(0, 0, 0); } } this.rocks.setMatrixAt(i, this._m.compose(c.p, this._q.setFromEuler(c.r), _r.setScalar(c.on ? c.s : 0))); }); if (any) this.rocks.instanceMatrix.needsUpdate = true;
    for (const x of this.rings) if (x.t < x.d) { x.t += dt; const t = x.t / x.d; if (t >= 1) { x.m.visible = false; continue; } const r = x.r * (1 - (1 - t) ** 1.6); x.m.scale.set(r, x.h * (1 - t * .6), r); x.m.material.uniforms.a.value = (1 - t) ** 1.5; }
    const w = this.wv; if (w.t < w.d) { w.t += dt; const t = Math.min(1, w.t / w.d); w.R = w.r * (1 - (1 - t) ** 2); this.wm.scale.setScalar(Math.max(1, w.R)); this.wu.t.value = w.t; this.wu.a.value = (1 - t) ** .8; if (t >= 1) this.wm.visible = false; }
    for (const l of this.lights) { l.t = (l.t ?? 0) + dt; l.l.intensity = l.k * Math.max(0, 1 - l.t / l.d) ** 2; }
  }
}
const UP = V(0, 1, 0), _p = V(), _r = V(), _v = V(), _d = V();
/** Volumetric-looking additive beam between two points. */
export class Beam {
  constructor(scene, col, core = [1, 1, 1]) {
    this.u = { t: U(0), a: U(0), c: U(new T.Color(...col)), k: U(new T.Color(...core)) };
    this.m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.u, vertexShader: `varying vec3 n,v;varying vec2 u;varying float l;void main(){u=uv;n=normalize(normalMatrix*vec3(position.xy,0.));vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;l=length((modelMatrix*vec4(0.,0.,1.,0.)).xyz)*position.z;gl_Position=projectionMatrix*p;}`, fragmentShader: `varying vec3 n,v;varying vec2 u;varying float l;uniform float t,a;uniform vec3 c,k;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.6);float w=.72+.28*sin(l*.11-t*46.+sin(u.x*25.)*1.3)*sin(l*.031-t*21.);gl_FragColor=vec4((c*f*w*7.+k*pow(f,7.)*16.)*a,1.);}` }));
    this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m);
  }
  set(a, b, r, al, t) { this.m.visible = al > .01; if (!this.m.visible) return; this.m.position.copy(a); this.m.lookAt(b); this.m.scale.set(r, r, a.distanceTo(b)); this.u.a.value = al; this.u.t.value = t; }
}
