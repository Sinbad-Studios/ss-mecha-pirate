// Thruster exhaust: ragged tongues of fire that stream behind the mech and swell with the throttle. One draw call for every jet.
import * as T from '../lib/three.js';
import { V, damp, lerp, clamp, smooth, rnd } from './util.js';
/** Size at idle and at full throttle, as a multiple of the nozzle; `kick` is the extra burst when boost is first pressed. `drag`: how far speed bends the flame back. `calm` and `boost`: colours of the fire from the nozzle to the tips, and `lamp`, the light it throws on the armour. */
export const FLAME = { long: [3.4, 24], wide: [.62, 1.9], tongues: 3, splay: .2, drag: .0032, calm: { root: [2.5, 2.2, 1.3], mid: [2.4, 1.45, .2], tip: [2, .72, .05], lamp: 0xffc46a }, boost: { root: [1.5, 2.6, 3.4], mid: [.3, 1.15, 3], tip: [.1, .36, 2.2], lamp: 0x7fc4ff } };
const SEG = 14, _d = V(), _lo = new T.Color(FLAME.calm.lamp), _hi = new T.Color(FLAME.boost.lamp), vec = k => `mix(${[FLAME.calm, FLAME.boost].map(c => `vec3(${c[k].map(x => x.toFixed(3)).join()})`).join()},blue)`;
export class Flames {
  /** jets: [{o: part it hangs from, p: nozzle in that part's space, d: direction in that part's space, s: nozzle size}] */
  constructor(jets, parent) {
    const N = this.N = jets.length, K = FLAME.tongues, g = new T.InstancedBufferGeometry(), ps = [], ix = [], id = [], arr = () => Array.from({ length: N }, () => V());
    for (let i = 0; i <= SEG; i++) ps.push(-1, i / SEG, 0, 1, i / SEG, 0); for (let i = 0; i < SEG; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    for (let j = 0; j < N; j++) for (let k = 0; k < K; k++) id.push(j, k, Math.random() * 50);
    g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setIndex(ix); g.setAttribute('id', new T.InstancedBufferAttribute(new Float32Array(id), 3)); g.instanceCount = N * K;
    this.jets = jets.map(j => ({ ...j, a: 0, b: V(), first: true })); this.u = { t: { value: 0 }, blue: { value: 0 }, P: { value: arr() }, D: { value: arr() }, B: { value: arr() }, S: { value: arr() } };
    this.m = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true /* mostly covers what is behind instead of adding to it, or overlapping tongues burn out to white */, side: T.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec3 id;uniform float t;uniform vec3 P[${N}],D[${N}],B[${N}],S[${N}];varying vec4 u;varying float a;
void main(){int j=int(id.x+.5);vec3 s=S[j];float y=position.y,q=id.y*6.2832/${K}.+id.z;
  float L=s.x*(.86+.2*sin(t*23.+id.z*7.)+.12*sin(t*41.+id.z*3.))*(1.-.16*id.y);
  vec3 d=D[j],e=normalize(cross(d,vec3(.31,.2,.93))),f=cross(d,e);vec3 o=(e*cos(q+t*2.)+f*sin(q+t*2.))*${FLAME.splay.toFixed(3)};
  /* leaves the nozzle straight, then bends the way the air pulls it */
  vec3 b=normalize(B[j]+o),c=P[j]+L*(d*(y-.5*y*y)+b*.5*y*y),k=d*(1.-y)+b*y;
  c+=(e*sin(y*7.-t*19.+id.z)+f*cos(y*6.-t*17.+id.z))*s.y*.22*y;
  vec4 v=viewMatrix*vec4(c,1.);vec3 w=(viewMatrix*vec4(k,0.)).xyz,z=normalize(v.xyz);vec3 sd=cross(w,z);float l=length(sd);
  sd=l>1e-3?sd/l:vec3(1.,0.,0.);vec3 al=cross(z,sd);
  /* seen end on, a flat ribbon would vanish: push its ends out so it stays a ball of fire */
  float en=1.-smoothstep(.15,.75,l);v.xyz+=sd*position.x*s.y*1.5+al*(y-.5)*2.*s.y*en;
  u=vec4(position.x*1.5,y,y*L/s.z,id.z);a=s.z>0.?min(1.,s.x/s.z*.4):0.;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec4 u;varying float a;uniform float t,blue;
float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float y=u.y,z=u.z-t*17.;vec2 q=vec2(u.x*1.3+u.w,z*.55);
  float big=n(q),fine=n(q*vec2(2.3,2.1)+7.-vec2(0.,t*5.));float x=u.x+(big-.5)*1.5*y;
  /* a throat, a belly, then a point torn up by the noise */
  float w=mix(.5,1.,smoothstep(0.,.28,y))*pow(1.-y,.62);float f=1.-abs(x)/max(w,.02);f-=(big*.75+fine*.65)*smoothstep(.02,.9,y)*1.05;
  float m=smoothstep(0.,.42,f);if(m<=.002)discard;float hot=clamp(f*1.25,0.,1.)*(1.-y*.75);
  vec3 c=mix(${vec('tip')},${vec('mid')},1.-smoothstep(.18,.62,y+(fine-.5)*.3));c=mix(c,${vec('root')},smoothstep(.45,.95,hot)*(1.-smoothstep(.12,.5,y)));
  float o=m*(1.-y*.4)*a;gl_FragColor=vec4(c*(.55+.6*fine)*o,o*.72);}`
    })); this.m.frustumCulled = false; parent.add(this.m);
  }
  /** power: 0 off, about .4 cruising, 1 boosting, over 1 in the kick. boost: 0 to 1, turns the fire from yellow to blue. vel: the mech's velocity. lamp: the light to tint. Call once the parts' matrices are up to date. */
  update(dt, t, power, boost, vel, lamp) {
    const u = this.u; u.t.value = t % 600; u.blue.value = smooth(.1, .8, boost); lamp.color.lerpColors(_lo, _hi, u.blue.value);
    this.jets.forEach((j, i) => {
      j.a = damp(j.a, power, power > j.a ? 16 : 7, dt); const k = j.a * j.a * (j.a < 1 ? 1 : 1 / j.a), P = u.P.value[i], D = u.D.value[i]; j.o.localToWorld(P.copy(j.p)); D.copy(j.d).transformDirection(j.o.matrixWorld);
      _d.copy(D).addScaledVector(vel, -FLAME.drag).normalize(); if (j.first) { j.b.copy(_d); j.first = false; } j.b.lerp(_d, 1 - Math.exp(-9 * dt)); u.B.value[i].copy(j.b);
      u.S.value[i].set(j.s * lerp(...FLAME.long, k) * clamp(j.a * 8) * rnd(.95, 1.05), j.s * lerp(...FLAME.wide, k), j.s);
    });
  }
}
