// Renderer, sky, fog, sun and the HDR post pipeline.
import { LITE, MAX_SCALE, texUrl } from './device.js';
import { MOBILE } from './mobile.js';
import * as T from '../lib/three.js';

export const SKY_SUN = new T.Vector3(Math.cos(.658), Math.tan(.037), Math.sin(.658)).normalize(); // where the sun's disc is now; dusk.js lowers it
import { SUN as K } from './sun.js';
import { Dusk, uDay } from './dusk.js';
export const SUN = new T.Vector3(K.x, K.y, K.z); // key light now, raised a little so streets catch light

const v3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
const AZ = v3(new T.Vector3(SKY_SUN.x, 0, SKY_SUN.z).normalize());
// Exponential height fog with warm in-scatter toward the sun. Shared by every material. DAY is dusk.js's uDay: sun height, time of day.
export const FOG = /* glsl */`
vec3 sunDir(){return normalize(${AZ}+vec3(0.,DAY.x,0.));}
vec3 airColor(vec3 rd){
  float s=max(dot(rd,sunDir()),0.),k=DAY.y,low=exp(-max(rd.y,0.)*5.*k);
  vec3 c=mix(mix(vec3(.050,.056,.088),vec3(.016,.022,.054),k),mix(vec3(.17,.085,.060),vec3(.085,.036,.066),k),pow(s,2.));
  c+=mix(vec3(.55,.187,.044),vec3(.42,.085,.030),k)*pow(s,mix(12.,7.,k))*low+vec3(1.4,.58,.16)*pow(s,120.)*(1.-.93*k);
  return c*mix(1.,.62,smoothstep(0.,.5,rd.y));
}
float airAmount(vec3 ro,vec3 rd,float L){
  const float k=.0062; const float d=.00115;
  float ky=k*rd.y; float od=d*exp(-k*max(ro.y,0.))*(abs(ky)<1e-5?L:(1.-exp(-clamp(ky*L,-30.,30.)))/ky);
  return 1.-exp(-(od+L*.000085));
}`;
T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif`;
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG\nvFogP=mvPosition.xyz;\n#endif`;
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vFogP;\n#define DAY fogColor.xy\n${FOG}\n#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ vec3 w=(vec4(vFogP,0.)*viewMatrix).xyz; float L=length(w); vec3 rd=w/L;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,airColor(rd),airAmount(cameraPosition,rd,L)); }
#endif`;

const FS = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const pass = (frag, uniforms, extra = {}) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
const U = v => ({ value: v });

export class Engine {
  constructor(canvas) {
    const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.toneMapping = T.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene(); this.scene.fog = new T.FogExp2(0x887788, .0005);
    this.fxScene = new T.Scene();
    this.camera = new T.PerspectiveCamera(60, 1, 1, 9000);
    this.scale = MAX_SCALE; this.time = 0;
    const s = this.sun = new T.DirectionalLight(new T.Color(1, .50, .22), 6.4);
    s.castShadow = true; s.shadow.mapSize.setScalar(LITE ? MOBILE.shadows : 4096); s.shadow.bias = -.0004; s.shadow.normalBias = .9; s.shadow.radius = 2.2;
    const c = s.shadow.camera; c.left = c.bottom = -1000; c.right = c.top = 1000; c.near = 100; c.far = 4200; c.updateProjectionMatrix();
    this.scene.add(s, s.target);
    this.scene.add(this.hemi = new T.HemisphereLight(0x7f92cc, 0x4a3626, .22));
    this.quad = new T.FullScreenQuad();
    this.fx = { damage: 0, speed: 0, boost: 0, flash: 0, sat: 1, fade: 1, ink: 0, inkAt: 0 };
    this.initPost(); this.dusk = new Dusk(this, SKY_SUN, SUN);
    addEventListener('resize', () => this.resize()); this.resize();
  }
  async loadSky(tl, hdr) {
    const [tex, env] = await Promise.all([tl.loadAsync(texUrl('sky')), hdr.loadAsync('assets/sky_1k.hdr')]);
    env.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(this.renderer); this.scene.environment = pm.fromEquirectangular(env).texture; env.dispose(); pm.dispose();
    tex.wrapS = T.RepeatWrapping; tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    const sky = new T.Mesh(new T.SphereGeometry(8000, 64, 32), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: U(tex), uDay },
      vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.99999;}`,
      fragmentShader: `uniform sampler2D t;uniform vec2 uDay;varying vec3 d;
#define DAY uDay
${FOG}
        float sh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
        void main(){vec3 r=normalize(d);float u=atan(r.z,r.x)/6.2831853+.5;float v=(.5-asin(clamp(r.y+(.037-DAY.x)*exp(-max(r.y,0.)*2.),-.05,1.))/3.14159265)/.53; /* the whole glow goes down with the sun */
        vec3 c=textureGrad(t,vec2(u,1.-v),vec2(0.),vec2(0.)).rgb;c=c*c;c=c/max(1.-c,.012);
        c=pow(c,vec3(1.30))*.50;{float l=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(l),c,1.75),0.);c*=mix(vec3(.80,.88,1.12),vec3(1.25,.92,.66),pow(max(dot(r,sunDir()),0.),3.));} float s=max(dot(r,sunDir()),0.),k=DAY.y,hz=smoothstep(-.012,.002,r.y);
        {float l=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(l),smoothstep(.5,3.,l)*min(1.,k*2.));c/=1.+l*1.6*k;} /* the picture is blown out round the sun: flatten it before tinting */ c*=mix(vec3(1.),mix(vec3(.11,.15,.36),vec3(1.05,.30,.20),pow(s,4.)*exp(-max(r.y,0.)*3.2)),smoothstep(-.05,.95,k)); /* blue hour, still red where the sun went */
        c+=(mix(vec3(26.,9.5,2.6),vec3(22.,4.6,.8),k)*smoothstep(.99988,.99995,s)+mix(vec3(1.3,.55,.18),vec3(1.1,.26,.05),k)*pow(s,300.)*(1.-.8*k))*hz;
        {vec3 q=r*210.,i=floor(q);float n=sh(i);if(n>.9965){float l=length(fract(q)-.5);c+=vec3(.75,.85,1.)*smoothstep(.22,0.,l)*(n-.9965)*330.*smoothstep(.65,1.,k)*smoothstep(.10,.35,r.y);}}
        c=mix(c,airColor(r),exp(-max(r.y,0.)*13.)*mix(.93,1.,smoothstep(0.,-.02,r.y))); gl_FragColor=vec4(c,1.);}`
    }));
    sky.frustumCulled = false; sky.renderOrder = 100; this.scene.add(sky);
  }
  initPost() {
    const hf = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.rt = new T.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: true, samples: LITE ? 2 : 4 });
    this.rt.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    this.fxrt = new T.WebGLRenderTarget(4, 4, hf); this.comp = new T.WebGLRenderTarget(4, 4, hf);
    this.ray = new T.WebGLRenderTarget(4, 4, hf); this.ray2 = new T.WebGLRenderTarget(4, 4, hf);
    this.mips = []; for (let i = 0; i < 6; i++) this.mips.push({ d: new T.WebGLRenderTarget(4, 4, hf), u: new T.WebGLRenderTarget(4, 4, hf) });
    this.depthU = { tDepth: U(this.rt.depthTexture), uRes: U(new T.Vector2()), uNF: U(new T.Vector2(1, 9000)) };
    this.mComp = pass(`varying vec2 vUv;uniform sampler2D a,b;void main(){vec4 f=texture2D(b,vUv);vec3 c=min(texture2D(a,vUv).rgb,vec3(60.));gl_FragColor=vec4(max(c*(1.-clamp(f.a,0.,1.))+f.rgb,0.),1.);}`, { a: U(this.rt.texture), b: U(this.fxrt.texture) });
    this.mDown = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;
      vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,2.6,l);c/=1.+max(c.r,max(c.g,c.b))*.06;}return c;}
      void main(){vec3 c=s(vec2(0.))*.125+(s(vec2(-2,2))+s(vec2(2,2))+s(vec2(-2,-2))+s(vec2(2,-2)))*.03125+(s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2)))*.0625+(s(vec2(-1,1))+s(vec2(1,1))+s(vec2(-1,-1))+s(vec2(1,-1)))*.125;gl_FragColor=vec4(c,1.);}`, { t: U(null), px: U(new T.Vector2()), first: U(0) });
    this.mUp = pass(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,vUv).rgb*4.;
      c+=(texture2D(t,vUv+px*vec2(1,0)).rgb+texture2D(t,vUv-px*vec2(1,0)).rgb+texture2D(t,vUv+px*vec2(0,1)).rgb+texture2D(t,vUv-px*vec2(0,1)).rgb)*2.;
      c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb;gl_FragColor=vec4(c/16.*k+texture2D(b,vUv).rgb,1.);}`, { t: U(null), b: U(null), px: U(new T.Vector2()), k: U(1) });
    // sun shafts: march toward the sun over sky pixels
    this.mRay = pass(`varying vec2 vUv;uniform sampler2D tDepth,t;uniform vec2 s;uniform float k,step1,asp;
      void main(){vec2 d=(s-vUv)*step1/20.;vec2 p=vUv;float w=1.;vec3 a=vec3(0.);
      for(int i=0;i<20;i++){vec3 c;if(k<.5){float z=texture2D(tDepth,p).r;vec2 q=(p-s)*vec2(asp,1.);c=step(.99999,z)*vec3(1.)*exp(-dot(q,q)*5.);}else c=texture2D(t,p).rgb;a+=c*w;w*=.94;p+=d;}
      gl_FragColor=vec4(a/12.,1.);}`, { tDepth: U(this.rt.depthTexture), t: U(null), s: U(new T.Vector2()), k: U(0), step1: U(.25), asp: U(1) });
    this.mFinal = pass(`varying vec2 vUv;uniform sampler2D t,bl,ry;uniform float expo,time,ray,dmg,spd,bst,flash,sat,fade,ink,inkAt;uniform vec2 px,s;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      /* inside an ink cloud: slow black swirls, with thin gaps that let a little through */
      float murk(vec2 u){vec2 p=vec2(u.x*s.x/s.y,u.y)*2.2;float a=inkAt*.22;p+=vec2(vn(p*1.3+a),vn(p*1.3-a+7.))*1.3;float n=vn(p+vec2(a,-a*.6))*.6+vn(p*2.4-a)*.28+vn(p*5.+a)*.12;return smoothstep(.22,.62,n);}
      void main(){vec2 q=vUv-.5;float r2=dot(q,q);vec3 c=vec3(0.);
        float ca=.0016+spd*.004+bst*.008+dmg*.006; /* boost: zoom streaks, sharp around the reticle and the mech */ float bl_=spd*.05*smoothstep(.02,.3,r2)+bst*.24*smoothstep(.13,.62,length((q-vec2(-.05,-.06))*vec2(1.,1.12)));
        if(bl_>.0005){float j=h(vUv+time);for(int i=0;i<16;i++){float f=1.-bl_*(float(i)+j)/16.;c+=vec3(texture2D(t,q*f*(1.+ca*r2*4.)+.5).r,texture2D(t,q*f+.5).g,texture2D(t,q*f*(1.-ca*r2*4.)+.5).b);}c/=16.;}
        else c=vec3(texture2D(t,q*(1.+ca*r2*3.)+.5).r,texture2D(t,vUv).g,texture2D(t,q*(1.-ca*r2*3.)+.5).b);
        c+=texture2D(bl,vUv).rgb*.17; c+=texture2D(ry,vUv).rgb*vec3(1.,.44,.15)*ray*.34;
        c=aces(c*expo); c=pow(c,vec3(1./2.2));
        float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,sat*1.06);
        c=mix(c,c*vec3(.90,.98,1.10),(1.-smoothstep(0.,.55,l))*.55); c=mix(c,smoothstep(0.,1.,c),.22);
        c*=1.-r2*(.75+dmg*.8); c=mix(c,vec3(.75,.05,.02)*(.35+l),clamp(dmg*r2*3.,0.,.8));
        c+=(h(vUv*937.+fract(time))-.5)*.030; if(ink>.002){float k=murk(vUv);c=mix(c,vec3(.012,.014,.026)+(1.-k)*vec3(.010,.016,.034),min(1.,ink*1.15)*mix(.80,.985,k));} c=mix(c,vec3(1.),flash); gl_FragColor=vec4(c*fade,1.);}`,
      { t: U(this.comp.texture), bl: U(null), ry: U(this.ray2.texture), expo: U(1.35), time: U(0), ray: U(0), dmg: U(0), spd: U(0), bst: U(0), flash: U(0), sat: U(1), fade: U(1), ink: U(0), inkAt: U(0), px: U(new T.Vector2()), s: U(new T.Vector2()) });
  }
  resize() {
    const w = innerWidth, h = innerHeight, W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.rt.setSize(W, H); this.comp.setSize(W, H); const w2 = W >> 1, h2 = H >> 1;
    this.fxrt.setSize(w2, h2); this.ray.setSize(w2 >> 1, h2 >> 1); this.ray2.setSize(w2 >> 1, h2 >> 1);
    this.mips.forEach((m, i) => { const a = Math.max(2, W >> (i + 1)), b = Math.max(2, H >> (i + 1)); m.d.setSize(a, b); m.u.setSize(a, b); });
    this.depthU.uRes.value.set(w2, h2); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  /** Drop or raise internal resolution to hold frame rate. */
  adapt(ms) {
    this._acc = (this._acc || 0) + ms; this._n = (this._n || 0) + 1; if (this._n < 90) return;
    const avg = this._acc / this._n; this._acc = this._n = 0; const max = MAX_SCALE, slow = LITE ? 30 : 21; /* phones aim for a steady 30+ */
    let s = this.scale; if (avg > slow) s *= .86; else if (avg < 14 && s < max && !this._dropped) s *= 1.1;
    s = Math.max(.55, Math.min(max, s)); if (avg > slow) this._dropped = true;
    if (Math.abs(s - this.scale) > .02) { this.scale = s; this.resize(); }
    if (avg > 26 && s <= .7 && this.sun.shadow.mapSize.x > 2048) { this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  blit(m, rt) { this.quad.material = m; this.renderer.setRenderTarget(rt); this.quad.render(this.renderer); }
  render(dt, focus) {
    const r = this.renderer, cam = this.camera; this.time += dt; r.info.reset();
    const t = this.sun.target.position, k = 2000 / this.sun.shadow.mapSize.x * 8; t.set(Math.round(focus.x / k) * k, 260, Math.round(focus.z / k) * k); this.sun.position.copy(t).addScaledVector(SUN, 2100);
    if (LITE) { r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = (this.odd = !this.odd); } r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, cam);
    r.setRenderTarget(this.fxrt); r.setClearColor(0, 0); r.clear(); r.shadowMap.autoUpdate = false; r.render(this.fxScene, cam); r.shadowMap.autoUpdate = !LITE;
    this.blit(this.mComp, this.comp);
    let src = this.comp; const D = this.mDown.uniforms;
    this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.blit(this.mDown, m.d); src = m.d; });
    const P = this.mUp.uniforms; let up = this.mips[5].d;
    for (let i = 4; i >= 0; i--) { P.t.value = up.texture; P.b.value = this.mips[i].d.texture; P.px.value.set(1 / up.width, 1 / up.height); P.k.value = 1.0; this.blit(this.mUp, this.mips[i].u); up = this.mips[i].u; }
    const s = new T.Vector3().copy(SKY_SUN).multiplyScalar(4000).add(cam.position).project(cam), F = this.mFinal.uniforms;
    const fwd = cam.getWorldDirection(new T.Vector3()).dot(SKY_SUN); const ray = Math.max(0, Math.min(1, (fwd - .35) * 2.2)) * this.rays; F.ray.value = ray;
    if (ray > .01) {
      const R = this.mRay.uniforms; R.s.value.set(s.x * .5 + .5, s.y * .5 + .5); R.asp.value = cam.aspect;
      R.k.value = 0; R.step1.value = .9; R.t.value = null; this.blit(this.mRay, this.ray); R.k.value = 1; R.step1.value = .07; R.t.value = this.ray.texture; this.blit(this.mRay, this.ray2);
    }
    const f = this.fx; F.bl.value = up.texture; F.time.value = this.time % 100; F.dmg.value = f.damage; F.spd.value = f.speed; F.bst.value = f.boost; F.flash.value = f.flash; F.sat.value = f.sat; F.fade.value = f.fade; F.ink.value = f.ink; F.s.value.set(innerWidth, innerHeight); F.inkAt.value = f.inkAt;
    this.blit(this.mFinal, null);
  }
}
