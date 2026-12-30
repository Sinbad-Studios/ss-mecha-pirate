// The island city, built from a plan in layout.js: scanned-material ground, ocean, instanced towers with two detail levels, collapse simulation.
import { LITE, EXTRAS } from './device.js';
import { MOBILE } from './mobile.js';
import * as T from '../lib/three.js';
import { SUN } from './engine.js';
import { V, clamp, rnd } from './util.js';
import { makeLayout, roadDist, inside, PLAN } from './layout.js';
import { dice, dress, greyOf, SKIN_GLSL } from './skins.js';
import { Ads } from './ads.js';
const CRATER = PLAN.crater, CK = CRATER / 235, IDN = 1408, IDW = PLAN.cityR * 2 + 740; // road lookup texture: size in texels, width in metres
const U = v => ({ value: v });

const BLD_VERT = `attribute vec4 aSeed,aCol,aGls;varying vec4 vCol,vGls;varying vec3 vL,vLN;varying vec4 vSeed;varying vec2 vCls;varying vec3 vSc;`;
const BLD_FRAG = `varying vec3 vL,vLN;varying vec4 vSeed;varying vec2 vCls;varying vec3 vSc;uniform sampler2D tCon;uniform float uTime;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 gInfo;vec3 gEmit;float gAO,gCls,gRgh;${SKIN_GLSL}`;
function buildingMaterial(tex, far, near) {
  const m = new T.MeshStandardMaterial({ vertexColors: !far, map: far ? far.c : null, normalMap: far ? far.n : null, roughness: 1, metalness: 1 });
  m.onBeforeCompile = s => {
    s.uniforms.tCon = U(tex.concrete_d); s.uniforms.tSkin = U(tex.skins); s.uniforms.uTime = near;
    s.vertexShader = BLD_VERT + '\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*vSc;vLN=normal;vSeed=aSeed;vCls=uv;vCol=aCol;vGls=aGls;`);
    s.fragmentShader = BLD_FRAG + '\n' + s.fragmentShader
      .replace('#include <map_fragment>', far ? `vec4 tc=texture2D(map,vMapUv);vec3 nt=texture2D(normalMap,vNormalMapUv).xyz;gCls=nt.z*2.;diffuseColor.rgb=tc.rgb;gAO=1.;` : `gCls=vCls.x;gAO=1.;`)
      .replace('#include <color_fragment>', `${far ? '' : 'diffuseColor.rgb*=vColor.rgb;gAO=vColor.a;'}
        gEmit=vec3(0.);gRgh=.82;float met=0.;vec3 an=abs(vLN);bool roof=an.y>.7;
        vec2 f=an.x>an.z?vec2(vL.z,vL.y):vec2(vL.x,vL.y);if(roof)f=vL.xz;
        int lay=int(vCol.w+.5);gF=f/SZ[lay];gSkin=${EXTRAS ? 'texture(tSkin,vec3(gF.x,-gF.y,vCol.w)).xyz' : 'vec3(.5)'};float dt=gSkin.z*2.;gBump=BM[lay]*(1.-smoothstep(90.,300.,length(vViewPosition)));float dt2=dot(texture2D(tCon,f*.013+vSeed.xy).rgb,vec3(.333));
        float glass=step(.6,gCls)*step(gCls,1.4);
        /* paint over the grey the walls were modelled in, keeping their light and dark parts */
        float lum=dot(diffuseColor.rgb,vec3(.3,.59,.11))*vGls.w;vec3 paint=vCol.rgb*clamp(mix(1.,lum,.75),.45,1.6);if(roof)paint=mix(paint,vec3(.17,.165,.16),.75);
        diffuseColor.rgb=mix(paint,diffuseColor.rgb,glass);if(glass<.5&&!roof){met=MT[lay];gRgh=RG[lay];}
        if(gCls>2.5){ // procedural facade for the low-rise fabric
          vec2 cell=vec2(2.6+vSeed.x*1.6,3.3);vec2 g=f/cell;vec2 fr=fract(g);float w=step(.16+vSeed.y*.16,fr.x)*step(fr.x,.84-vSeed.x*.1)*step(.24,fr.y)*step(fr.y,.8);
          float aa=max(fwidth(g.x),fwidth(g.y));w=mix(w,.42,smoothstep(.25,.9,aa));glass=roof?0.:w*step(3.6,vL.y)*step(vL.y,vSc.y-1.8);
          
          if(!roof){/* bands under the windows, a shadow under each lintel, then shops along the pavement */
            float up=step(3.6,vL.y)*(1.-smoothstep(.25,.9,aa));float band=step(.5,vSeed.w)*(1.-step(.2,fr.y))*up;diffuseColor.rgb*=mix(vec3(1.),vSeed.x<.5?vec3(1.45):vec3(.55),band);diffuseColor.rgb*=1.-.45*smoothstep(.7,.8,fr.y)*step(fr.y,.86)*(1.-w)*up;
            if(vL.y<4.7&&vSc.y>9.){vec2 s=vec2(f.x/6.4,vL.y);float id=h21(vec2(floor(s.x),an.x>an.z?3.:7.)+vSeed.xy*37.),sx=abs(fract(s.x)-.5);vec3 hue=clamp(abs(fract(id*7.+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);float sign_=step(3.5,s.y)*step(sx,.46),win=step(.5,s.y)*step(s.y,3.2)*step(sx,.43);
              diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.5),hue,.7)*.5,sign_);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),win);float open_=step(.35,id);gEmit+=open_*(sign_*mix(mix(vec3(.8),hue,.75)*.4,vec3(1.1,1.05,.95),step(abs(s.y-4.1),.24)*step(sx,.14+.24*fract(id*13.))*step(.2,fract(f.x*2.6))*step(.18,h21(vec2(floor(f.x*2.6),id)))*(1.-smoothstep(.3,.9,fwidth(f.x)*2.6)))+win*mix(vec3(1.,.62,.3),vec3(.8,.9,1.),step(.7,id))*.5*smoothstep(.2,3.4,s.y)*(1.-.8*step(.93,fract(f.x*.9))));met=0.;}}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),glass);if(!roof&&vL.y<3.6)glass=.0;}
        else if(gCls>1.5){met=.75;gRgh=.38;}
        if(glass<.99)diffuseColor.rgb*=(mix(.25,1.,1.-met*.6)*dt*(.72+dt2*.85)+met*.45)*mix(1.,.82+.36*vSeed.w,1.);
        diffuseColor.rgb*=1.-.35*smoothstep(30.,0.,vL.y)*(1.-glass);
        vec2 pane=floor(f/vec2(1.55,3.4));float hp=h21(pane+vSeed.xy*91.);
        float fade=1.-smoothstep(.4,1.4,max(fwidth(f.x)/1.55,fwidth(f.y)/3.4));
        vec2 pf=fract(f/vec2(1.55,3.4));float mul=max(1.-smoothstep(.03,.07,min(pf.x,1.-pf.x)),1.-smoothstep(.015,.05,min(pf.y,1.-pf.y)))*fade;
        float flo=h21(vec2(pane.y,vSeed.x*31.));float occ=vSeed.z*(.16+.20*fogColor.y)+step(.86,flo)*.35*vSeed.z;float lit=step(1.-occ,h21(floor(f/vec2(3.1,3.4))+vSeed.yx*57.))*(1.-mul)*mix(.35,1.,smoothstep(.15,.95,pf.y))*(.75+.5*h21(pane*1.7+3.));lit=mix(occ*.6,lit,fade);
        if(glass>.01&&!roof){diffuseColor.rgb=mix(diffuseColor.rgb,vGls.rgb,glass)*(1.-mul*.72*step(gCls,1.4));met=mix(met,.88,glass);gRgh=mix(gRgh,.07+.1*hp*fade,glass);
          vec3 lc=mix(vec3(1.,.50,.18),vec3(.75,.85,1.),step(.82,hp));gEmit+=lc*lit*glass*(.25+1.0*hp*hp);}
        gInfo=vec4(hp,fade,glass,met);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRgh+(1.-dt)*.3*(1.-gInfo.z),.04,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>', `${far ? 'vec3 mn=vec3(nt.xy*2.-1.,0.);mn.z=sqrt(max(0.,1.-dot(mn.xy,mn.xy)));normal=normalize(tbn*mn);' : ''}
        ${LITE || !EXTRAS ? '' : 'if(gInfo.z<.5&&gBump>.01)normal=bend(normal,-vViewPosition,gF,(gSkin.xy*2.-1.)*gBump);'}
        if(gInfo.z>.5)normal=normalize(normal+(vec3(h21(vec2(gInfo.x,.3)),h21(vec2(gInfo.x,.7)),h21(vec2(.2,gInfo.x)))-.5)*.035*gInfo.y);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEmit*(1.+.8*fogColor.y);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO;reflectedLight.indirectSpecular*=mix(gAO,1.,.35);');
  };
  m.customProgramCacheKey = () => far ? 'bfar' : 'bnear'; return m;
}
const setCls = (g, cls, col, ao = 1) => { const n = g.attributes.position.count, c = new Float32Array(n * 4), u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { c.set([col[0], col[1], col[2], ao], i * 4); u[i * 2] = cls; u[i * 2 + 1] = .8; } g.setAttribute('color', new T.BufferAttribute(c, 4)); g.setAttribute('uv', new T.BufferAttribute(u, 2)); return g; };

export class City {
  constructor(eng, fx, gltf, meta, tex, seed) {
    this.eng = eng; this.fx = fx; this.list = []; this.grid = new Map(); this.falling = []; this.burn = []; this.uT = U(0); this.lost = 0;
    this.seed = seed; const S = eng.scene, geo = {}; for (const sc of gltf.scenes) sc.traverse(o => { if (o.isMesh) { sc.updateMatrixWorld(true); const g = o.geometry; g.applyMatrix4(o.matrixWorld); geo[o.name.replace('_data', '')] = g; } });
    const get = (k, id) => geo[k + '_' + id] || Object.entries(geo).find(([n]) => n.startsWith(k + '_' + id))[1];
    this.types = meta.map(m => ({ ...m, hi: get('hi', m.key), lo: get('lo', m.key), w: m.dim[0], d: m.dim[1], h: m.dim[2], items: [] }));
    const flr = { key: 'fill', items: [], fill: true };
    const plan = this.plan = makeLayout(seed, this.types), R = plan.rand, D = dice(seed); for (const t of this.types) t.grey = greyOf(t.hi);
    for (const p of plan.list) {
      const f = p.t < 0, t = f ? flr : this.types[p.t], b = { ...p, t, y: 0, sx: f ? p.hx * 2 : p.sc, sy: f ? p.h : p.sc, sz: f ? p.hz * 2 : p.sc, alive: true, tilt: 0, tz: 0, seed: [R(), R(), clamp(R() * 1.1 - .05), R()], near: false }; b.skin = dress(D, b.h > 60, f ? .39 : t.grey); t.items.push(b); this.list.push(b);
      const ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz; for (let i = Math.floor((b.x - ex) / 60); i <= Math.floor((b.x + ex) / 60); i++)for (let j = Math.floor((b.z - ez) / 60); j <= Math.floor((b.z + ez) / 60); j++) { const k = i * 4096 + j; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(b); }
    }
    // filler block geometry: body, parapet, rooftop plant
    const bx = (x0, x1, y0, y1, z0, z1, c, col, ao) => setCls(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed(), c, col, ao);
    const W = [.42, .38, .34], G = [.3, .3, .3]; flr.hi = flr.lo = T.mergeGeometries([bx(-.5, .5, 0, 1, -.5, .5, 3, W), bx(-.52, .52, .985, 1.025, -.52, -.47, 0, W), bx(-.52, .52, .985, 1.025, .47, .52, 0, W), bx(-.52, -.47, .985, 1.025, -.52, .52, 0, W), bx(.47, .52, .985, 1.025, -.52, .52, 0, W), bx(-.3, -.02, 1, 1.12, -.28, .05, 0, G), bx(.12, .3, 1, 1.07, .1, .34, 2, G), bx(.1, .2, 1, 1.05, -.3, -.12, 2, G)]);
    if (LITE) { flr.lo = flr.hi = T.mergeGeometries([bx(-.5, .5, 0, 1, -.5, .5, 3, W), bx(-.3, -.02, 1, 1.12, -.28, .05, 0, G)]); flr.sh = bx(-.5, .5, 0, 1, -.5, .5, 3, W); }
    const near = buildingMaterial(tex, null, this.uT); this.mats = [near]; this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler();
    const shadowMat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const t of [...this.types, flr]) {
      const n = t.items.length; if (!n) { t.dead = true; continue; } const mk = (g, m) => { const k = new T.InstancedMesh(g.clone(), m, n); k.geometry.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); if (m !== shadowMat) for (const a of ['aCol', 'aGls']) k.geometry.setAttribute(a, new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); k.frustumCulled = false; S.add(k); return k; };
      const fm = t.fill ? near : buildingMaterial(tex, { c: tex['b_' + t.key + '_c'], n: tex['b_' + t.key + '_n'] }, this.uT); if (!t.fill) this.mats.push(fm);
      t.mLo = mk(t.lo, fm); t.mLo.receiveShadow = true; if (!t.fill) { t.mHi = mk(t.hi, near); t.mHi.receiveShadow = true; }
      t.mS = mk(t.sh || t.lo, shadowMat); t.mS.castShadow = true; t.items.forEach((b, i) => { b.i = i; });
    }
    this.all = [...this.types, flr].filter(t => !t.dead); this.lod(V(9e9, 0, 0), true);
    this.ground(tex); this.ocean(tex); this.street(R); this.trees(R); this.ads = new Ads(this, this.uT);
  }
  /** How far from the centre the player may fly in this direction: a little past the shoreline. */
  limit(x, z) { return this.plan.coast(Math.atan2(z, x)) + PLAN.margin; }
  mat(b) { const s = b.alive ? 1 : 0; this.e.set(b.tilt, b.rot, b.tz); return this.m.compose(_p.set(b.x + (b.jx || 0), b.y, b.z), this.q.setFromEuler(this.e), _s.set(b.sx * s, b.sy * s, b.sz * s)); }
  lod(cam, force) {
    for (const t of this.all) {
      let hi = 0, lo = 0, sh = 0, sr = Math.hypot(t.w || 30, t.d || 30) / 2; for (const b of t.items) {
        if (!b.alive) continue; const d = Math.hypot(b.x - cam.x, b.z - cam.z), nr = t.mHi && d < (LITE ? 0 : b.near ? 330 : 300); b.near = nr; const m = this.mat(b), k = nr ? t.mHi : t.mLo, i = nr ? hi++ : lo++;
        k.setMatrixAt(i, m); const A = k.geometry.attributes; A.aSeed.setXYZW(i, ...b.seed); A.aCol.setXYZW(i, ...b.skin.col); A.aGls.setXYZW(i, ...b.skin.gls); if (this.casts(b, sr)) t.mS.setMatrixAt(sh++, m);
      }
      for (const [k, n] of [[t.mHi, hi], [t.mLo, lo], [t.mS, sh]]) if (k) { k.count = n; k.visible = n > 0; k.instanceMatrix.needsUpdate = true; for (const a of ['aSeed', 'aCol', 'aGls']) if (k.geometry.attributes[a]) k.geometry.attributes[a].needsUpdate = true; }
    }
  }
  /** Can this building's shadow fall inside the sun's shadow map before the next refresh? */
  casts(b, r) {
    const s = this.eng.sun, c = s.shadow.camera, t = s.target.position, L = Math.hypot(SUN.x, SUN.z), x = b.x - t.x, z = b.z - t.z, R = c.right + r + 160; if (Math.abs(x * SUN.z - z * SUN.x) / L > R) return false;
    const lo = -(x * SUN.x + z * SUN.z) / L * SUN.y - t.y * L; return lo < R && lo + b.h * L > -R;
  }
  ground(tex) {
    for (const k of ['asphalt_d', 'asphalt_n', 'asphalt_r', 'debris_d', 'debris_n', 'rock_h']) { tex[k].wrapS = tex[k].wrapT = T.RepeatWrapping; }
    const pl = this.plan, RD = pl.roads, rt = new Float32Array((RD.length + 1) * 8), id = new Float32Array(IDN * IDN * 4), best = new Float32Array(IDN * IDN * 2).fill(1e9), px = IDW / IDN; pl.roads.forEach((r, i) => rt.set([r.ax, r.az, r.bx, r.bz, r.hw, r.med, 0, 0], (i + 1) * 8));
    // For every texel: the nearest road, the nearest road of another chain (for junctions), and whether it is park.
    RD.forEach((r, n) => { const e = r.hw + 34, dx = r.bx - r.ax, dz = r.bz - r.az, l2 = dx * dx + dz * dz, g = v => clamp(Math.floor((v + IDW / 2) / px), 0, IDN - 1); for (let j = g(Math.min(r.az, r.bz) - e); j <= g(Math.max(r.az, r.bz) + e); j++)for (let i = g(Math.min(r.ax, r.bx) - e); i <= g(Math.max(r.ax, r.bx) + e); i++) { const x = (i + .5) * px - IDW / 2, z = (j + .5) * px - IDW / 2, t = clamp(((x - r.ax) * dx + (z - r.az) * dz) / l2), d = Math.hypot(x - r.ax - dx * t, z - r.az - dz * t) - r.hw, k = j * IDN + i, a = k * 4, b = k * 2; if (d > 34) continue; const same = id[a] && RD[id[a] - 1].chain === r.chain; if (d < best[b]) { if (!same) { id[a + 1] = id[a]; best[b + 1] = best[b]; } id[a] = n + 1; best[b] = d; } else if (!same && d < best[b + 1]) { id[a + 1] = n + 1; best[b + 1] = d; } } });
    for (const B of pl.blocks) if (B.park) { const g = v => Math.floor((v + IDW / 2) / px), X = B.poly.map(p => p.x), Z = B.poly.map(p => p.z); for (let j = g(Math.min(...Z)); j <= g(Math.max(...Z)); j++)for (let i = g(Math.min(...X)); i <= g(Math.max(...X)); i++) if (inside(B.poly, (i + .5) * px - IDW / 2, (j + .5) * px - IDW / 2)) id[(j * IDN + i) * 4 + 2] = 1; }
    const dt = (d, w, h) => { const t = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; }, tId = dt(id, IDN, IDN), tRd = dt(rt, 2, RD.length + 1);
    const m = new T.MeshStandardMaterial({ map: tex.asphalt_d, normalMap: tex.asphalt_n, roughness: 1, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tR: U(tex.asphalt_r), tD: U(tex.debris_d), tDN: U(tex.debris_n), tH: U(tex.rock_h), tId: U(tId), tRd: U(tRd) });
      s.vertexShader = 'varying vec3 vW;' + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = `varying vec3 vW;uniform sampler2D tR,tD,tDN,tH;uniform highp sampler2D tId,tRd;float gWet,gRub,gSide;${this.coastGLSL()}
        vec2 gN;float gAl,gMed,gL;vec4 seg(float i,vec2 p){vec4 s=texelFetch(tRd,ivec2(0,int(i)),0),q=texelFetch(tRd,ivec2(1,int(i)),0);vec2 d=s.zw-s.xy;float L=length(d);d/=L;float al=dot(p-s.xy,d);gN=vec2(-d.y,d.x);gAl=al;gMed=q.y;gL=L;return vec4(length(p-s.xy-d*clamp(al,0.,L))-q.x,abs(dot(p-s.xy,gN)),q.x,0.);}
        float ln(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}` + '\n' + s.fragmentShader
        .replace('#include <map_fragment>', `vec2 w=vW.xz,wx=dFdx(w),wy=dFdy(w);vec4 id=texelFetch(tId,ivec2(clamp((w/${IDW}.+.5)*${IDN}.,0.,${IDN - 1}.)),0);
          vec3 as=texture2D(map,w*.085).rgb*.6+texture2D(map,w*.021).rgb*.4;float n=texture2D(tH,w*.0031).r,n2=texture2D(tH,w*.011+.3).r;
          float ed=60.,ot=60.,oz=60.,off=0.,hw=8.,al=0.,med=0.;vec2 rn=vec2(1.,0.);if(id.x>.5){vec4 s=seg(id.x,w);ed=s.x;off=s.y;hw=s.z;al=gAl;med=gMed;rn=gN;}
          // oz: distance to the crossing road's straight edge, so crosswalks run straight across; side streets stop at a median
          if(id.y>.5){vec4 s=seg(id.y,w);ot=s.x;float over=max(-gAl,gAl-gL);oz=over<(med>.5?0.:hw+2.)?s.y-s.z:60.;}float road=min(ed,ot);
          float ax=abs(dot(wx,rn))+abs(dot(wy,rn)),ay=abs(dot(wx,rn.yx))+abs(dot(wy,rn.yx)),aw=length(wx)+length(wy);
          float side=smoothstep(-.1,.1,road);vec3 col=as*vec3(.62,.62,.66);float cross_=1.-smoothstep(5.9,6.1,oz);float dash=mix(step(.5,fract(al/9.)),.5,clamp(ay/9.,0.,1.));float worn=.35+.65*smoothstep(.25,.6,n2);
          float e=off-med,sp=(hw-med-.6)/max(1.,floor((hw-med-.6)/3.8)),q=floor(e/sp+.5);
          float ctr=ln(e-.35,.12,ax),lane=step(.5,q)*step(q*sp,hw-med-1.5)*ln(e-q*sp,.11,ax)*dash,edge=ln(off-hw+.6,.1,ax);
          float mk=max(ctr,max(lane,edge))*(1.-cross_)*(1.-side)*step(0.,e+.3);
          float zeb=step(1.2,oz)*step(oz,5.)*mix(step(.5,fract(off/1.6)),.5,clamp(ax/1.6,0.,1.))*(1.-side)*step(0.,e);col=mix(col,ctr>.01&&med<.5?vec3(.62,.42,.08):vec3(.62),clamp(mk+zeb,0.,1.)*worn*.8);
          vec2 pv=fract(w/2.4);float jt=max(ln(pv.x-.5,.012,aw/2.4),ln(pv.y-.5,.012,aw/2.4));vec3 sw=texture2D(tD,w*.02).rgb*.35+vec3(.075,.074,.076);sw*=1.-jt*.35*(1.-smoothstep(.1,.6,aw));
          float cd=coastR(w)-length(w),out_=smoothstep(-2.,2.,length(w)-cityR(w));vec3 grass=mix(vec3(.030,.042,.014),vec3(.075,.078,.028),n2)*(.6+.9*as.g/.2*.3);
          float gr=max(id.z,out_)*smoothstep(3.4,3.6,road);gr=max(gr,step(.5,med)*(1.-smoothstep(med-.5,med-.35,off))*step(3.,oz));sw=mix(sw,grass,gr);
          float bch=beach(w),sandy=out_*bch*smoothstep(50.,28.,cd+n*26.-8.);vec3 sand=mix(vec3(.34,.25,.16),vec3(.46,.35,.23),n2)*(.75+as.r);sand*=mix(.42,1.,smoothstep(-3.,.0,vW.y));sw=mix(sw,sand,sandy);
          float quay=out_*(1.-bch)*smoothstep(13.,12.5,cd);sw=mix(sw,texture2D(tD,w*.03).rgb*.35+vec3(.11,.105,.1),quay);
          side=max(side,step(.5,med)*(1.-smoothstep(med-.35,med-.2,off))*step(3.,oz));col=mix(col,sw,side);gSide=side;col*=1.-.4*smoothstep(.35,0.,road)*step(0.,road);
          float R=length(w);gRub=smoothstep(${(330 * CK).toFixed(1)},${(170 * CK).toFixed(1)},R+(n-.5)*170.+(n2-.5)*80.);vec3 rb=texture2D(tD,w*.045).rgb*mix(vec3(.62,.55,.5),vec3(.25,.22,.21),smoothstep(.35,.7,n2));col=mix(col,rb,gRub);
          gWet=smoothstep(.50,.36,n*.7+n2*.3)*(1.-gRub)*(1.-side*.7);diffuseColor.rgb=col*mix(1.,.42,gWet);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(texture2D(tR,vW.xz*.085).g*.95,.9,max(gRub,gSide*.6)),.045,gWet);')
        .replace('#include <normal_fragment_maps>', `vec3 an=texture2D(normalMap,vW.xz*.085).xyz*2.-1.;vec3 dn=texture2D(tDN,vW.xz*.045).xyz*2.-1.;vec3 gn=mix(an*vec3(.7,.7,1.),dn*vec3(1.8,1.8,1.),max(gRub,gSide*.1));gn.xy*=1.-gWet*.97;normal=normalize((viewMatrix*vec4(normalize(vec3(gn.x,gn.z,-gn.y)),0.)).xyz);`);
    };
    // Flat land out to the shore, then a sloping beach or a quay wall.
    const A = 720, rings = 6, pos = [0, 0, 0], ix = []; for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2, c = pl.coast(a), b = this.beach(a), q = (r, y) => pos.push(Math.cos(a) * r, y, Math.sin(a) * r); q(400, 0); q(pl.cityR(a), 0); q(c - 22 * b, 0); q(c, -2.6 * b); q(c + .3 + 9.7 * b, -4.2); q(c + 1 + 45 * b, -14); }
    const at = (i, k) => 1 + (i % A) * rings + k; for (let i = 0; i < A; i++) { ix.push(0, at(i + 1, 0), at(i, 0)); for (let k = 0; k < rings - 1; k++) ix.push(at(i, k), at(i + 1, k), at(i, k + 1), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); lg.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); lg.setIndex(ix);
    const g = new T.Mesh(lg, m); g.receiveShadow = true; g.frustumCulled = false; this.eng.scene.add(g);
  }
  /** 1 on beaches, 0 along the harbour quays. */
  beach(a) { return clamp(Math.cos(a * 3 + this.plan.beachP) * 4 + 1.4); }
  coastGLSL() {
    const p = this.plan, f = v => v.toFixed(5), sum = W => W.map(w => `+${f(w.a)}*cos(${f(w.n)}*a+${f(w.p)})`).join('');
    return `float cityR(vec2 p){float a=atan(p.y,p.x);return ${f(PLAN.cityR)}${sum(p.cityW)};}float coastR(vec2 p){float a=atan(p.y,p.x);return cityR(p)+${f(p.coastMin)}${sum(p.coastW)};}float beach(vec2 p){return clamp(cos(atan(p.y,p.x)*3.+${f(p.beachP)})*4.+1.4,0.,1.);}`;
  }
  ocean(tex) {
    const m = new T.MeshStandardMaterial({ color: 0x06141a, roughness: .16, metalness: 0, envMapIntensity: 1.5 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tH: U(tex.rock_h), uTime: this.uT }); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = `varying vec3 vW;uniform sampler2D tH;uniform float uTime;float gFoam;${this.coastGLSL()}
        float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        vec2 ng(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),du=6.*f*(1.-f);float a=hs(i),b=hs(i+vec2(1.,0.)),c=hs(i+vec2(0.,1.)),d=hs(i+1.);return du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx);}
        vec2 wv(vec2 p,vec2 d,float k,float sp){float f=dot(p,d)*k+uTime*sp;return d*cos(f);}\n` + s.fragmentShader
        .replace('#include <color_fragment>', `vec2 w=vW.xz;float cd=length(w)-coastR(w),b=beach(w);float n=texture2D(tH,w*.021+uTime*.006,2.5).r,n3=texture2D(tH,w*.006-uTime*.003).r;
          float sh=cd-b*4.;float surf=.5+.5*sin(sh*.42+uTime*.9+n3*7.);gFoam=smoothstep(26.,0.,sh)*smoothstep(.55,.95,surf*.6+n*.7)*b+smoothstep(3.5+n*3.,0.,sh)*.8;gFoam=clamp(gFoam,0.,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.13,.12),smoothstep(60.,0.,cd)*b);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62),gFoam);`)
        .replace('#include <roughnessmap_fragment>', 'float fd=length(vW-cameraPosition);float roughnessFactor=mix(mix(.13,.34,smoothstep(200.,3000.,fd)),.9,gFoam);')
        .replace('#include <normal_fragment_maps>', `vec2 g=wv(w,vec2(.8,.6),.055,.8)*.5+wv(w,vec2(-.35,.94),.09,1.1)*.4+wv(w,vec2(.97,-.24),.17,1.6)*.35;
          mat2 r1=mat2(.8,.6,-.6,.8),r2=mat2(.28,.96,-.96,.28),r3=mat2(-.55,.835,-.835,-.55);float nr=smoothstep(700.,60.,fd);
          g+=(ng(r1*w*.13+uTime*vec2(.35,.2))*r1*.45+ng(r2*w*.31-uTime*vec2(.5,.31))*r2*.5+ng(r3*w*.71+uTime*vec2(.7,.5))*r3*.55*nr+ng(r1*w*1.7-uTime*vec2(.9,1.1))*r1*.4*nr*nr);
          g*=.115*mix(1.,.12,smoothstep(150.,1800.,fd))*(.6+.8*n3);normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\n{vec3 q=vW-cameraPosition;float L=length(q);gl_FragColor.rgb=mix(gl_FragColor.rgb,airColor(q/L),smoothstep(1800.,7600.,L));}');
    };
    const o = new T.Mesh(new T.RingGeometry(PLAN.cityR * .92, 8600, 96, 6).rotateX(-Math.PI / 2), m); o.position.y = -2.6; o.receiveShadow = true; o.frustumCulled = false; this.eng.scene.add(o);
    // piers along the quays
    const at = []; for (let a = 0; a < 6.283; a += .075) if (this.beach(a) < .01) at.push(a); const pg = new T.BoxGeometry(1, 1, 1).translate(0, -.5, .5), pm = new T.InstancedMesh(pg, new T.MeshStandardMaterial({ map: tex.concrete_d, color: 0x8a857c, roughness: .95 }), at.length); this.piers = at;
    at.forEach((a, i) => { const c = this.plan.coast(a) - 6; this.e.set(0, Math.PI / 2 - a, 0); pm.setMatrixAt(i, this.m.compose(_p.set(Math.cos(a) * c, .4, Math.sin(a) * c), this.q.setFromEuler(this.e), _s.set(13, 6, 62 + (i * 37 % 40)))); }); pm.frustumCulled = false; pm.receiveShadow = true; this.eng.scene.add(pm);
  }
  /** Trees in parks, on the boulevard median and behind the beaches. */
  trees(R) {
    const pl = this.plan, at = [], ok = (x, z) => Math.hypot(x, z) > CRATER + 50; for (const B of pl.blocks) if (B.park) { const X = B.poly.map(p => p.x), Z = B.poly.map(p => p.z), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z); for (let i = (x1 - x0) * (z1 - z0) / 170; i > 0; i--) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (inside(B.poly, x, z) && roadDist(pl.roads, x, z) > 6 && ok(x, z)) at.push(x, z); } }
    for (const r of pl.roads) if (r.med) { const l = Math.hypot(r.bx - r.ax, r.bz - r.az); for (let t = 20; t < l - 20; t += 17) { const x = r.ax + (r.bx - r.ax) * t / l, z = r.az + (r.bz - r.az) * t / l; if (ok(x, z) && roadDist(pl.roads, x, z, r.chain) > 9) at.push(x, z); } }
    for (let i = 0; i < 2100; i++) { const a = R() * 6.283, c0 = pl.cityR(a) + 18, c1 = pl.coast(a) - 30, r = c0 + R() * (c1 - c0); if (c1 > c0) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (roadDist(pl.roads, x, z) > 5) at.push(x, z); } }
    const blob = (r, x, y, z) => { const q = new T.IcosahedronGeometry(r, 0); q.setAttribute('normal', new T.BufferAttribute(q.attributes.position.array.map(v => v / r), 3)); return q.translate(x, y, z); }, g = T.mergeGeometries([setCls(new T.CylinderGeometry(.25, .4, 4, LITE ? 3 : 5, 1, LITE).translate(0, 2, 0).toNonIndexed(), 0, [.16, .10, .06]), setCls(blob(3.1, 0, 6.4, 0), 0, [.10, .13, .045]), ...(LITE ? [] : [setCls(blob(2.3, 1.7, 5.3, .8), 0, [.075, .105, .035]), setCls(blob(2.1, -1.5, 5.5, -1.0), 0, [.12, .14, .05])])]), n = at.length / 2;
    const k = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), n); for (let i = 0; i < n; i++) { const s = .8 + R() * .7; this.e.set(0, R() * 6.28, 0); k.setMatrixAt(i, this.m.compose(_p.set(at[i * 2], 0, at[i * 2 + 1]), this.q.setFromEuler(this.e), _s.set(s, s * (.9 + R() * .4), s))); } k.castShadow = !LITE; k.receiveShadow = true; k.frustumCulled = false; this.eng.scene.add(k);
  }
  street(R) {
    // cars, streetlights and crater rubble: small, countless, scale-giving
    const cb = (w, h, l, y, z, cls, col) => setCls(new T.BoxGeometry(w, h, l).translate(0, y, z).toNonIndexed(), cls, col); const n = LITE ? MOBILE.cars : 4200, S = this.eng.scene;
    const cg = T.mergeGeometries([cb(1.85, .7, 4.5, .68, 0, 0, [1, 1, 1]), cb(1.6, .6, 2.4, 1.3, -.2, 1, [.05, .05, .05]), cb(1.9, .3, 4.0, .35, 0, 1, [.02, .02, .02])]);
    const cars = new T.InstancedMesh(cg, new T.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .5 }), n), lamps = [], C = new T.Color(); const pal = [0x101214, 0xd8d8d4, 0x7c8084, 0x30343a, 0x5a1414, 0x14284a, 0xb8a888];
    const RD = this.plan.roads, len = []; let tot = 0; for (const r of RD) len.push(tot += Math.hypot(r.bx - r.ax, r.bz - r.az) * r.hw); const pickRoad = () => { const v = R() * tot; let a = 0, b = len.length - 1; while (a < b) { const m = a + b >> 1; len[m] < v ? a = m + 1 : b = m; } return RD[a]; };
    for (let i = 0; i < n; i++) { let x, z, r, k = 0; do { const q = pickRoad(), l = Math.hypot(q.bx - q.ax, q.bz - q.az), ux = (q.bx - q.ax) / l, uz = (q.bz - q.az) / l, w = q.hw - q.med - .6, m = Math.max(1, Math.floor(w / 3.8)), s = R() < .5 ? 1 : -1, o = (q.med + (Math.floor(R() * m) + .5) * w / m) * s, t = R() * l; x = q.ax + ux * t - uz * o; z = q.az + uz * t + ux * o; r = Math.atan2(ux * s, uz * s); if (roadDist(RD, x, z, q.chain) < 3) x = 0, z = 0; } while (Math.hypot(x, z) < CRATER - 35 && k++ < 40); this.e.set(0, r + (R() < .12 ? R() * 3 : 0), 0); cars.setMatrixAt(i, this.m.compose(_p.set(x, 0, z), this.q.setFromEuler(this.e), _s.set(1, 1, 1))); cars.setColorAt(i, C.set(pal[R() * pal.length | 0])); }
    cars.receiveShadow = true; cars.frustumCulled = false; S.add(cars);
    for (const r of RD) { const l = Math.hypot(r.bx - r.ax, r.bz - r.az), ux = (r.bx - r.ax) / l, uz = (r.bz - r.az) / l; let k = 0; for (let t = Math.min(18, l / 2); t < l; t += 38) for (const s of r.hw > 11 ? [1, -1] : [k++ % 2 ? 1 : -1]) { const o = (r.hw + 1.2) * s, x = r.ax + ux * t - uz * o, z = r.az + uz * t + ux * o; if (Math.hypot(x, z) > CRATER + 40 && roadDist(RD, x, z, r.chain) > 1 && R() > .1) lamps.push(x, 9, z); } }
    for (const a of this.piers) for (const d of [14, 44]) { const c = this.plan.coast(a) + d; lamps.push(Math.cos(a) * c, 9, Math.sin(a) * c); }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(lamps, 3)); const pts = new T.Points(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `varying float k;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(2600./-p.z,1.5,70.);k=clamp(1.-(-p.z)/2600.,0.,1.)*min(1.,2600./-p.z/1.5);}`, fragmentShader: `varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;float g=pow(max(1.-r,0.),3.);gl_FragColor=vec4(vec3(1.,.55,.22)*g*k*(1.+smoothstep(.75,1.,1.-r)*8.),1.);}` })); pts.frustumCulled = false; S.add(pts);
    const pole = new T.InstancedMesh(new T.CylinderGeometry(.09, .14, 9, LITE ? 3 : 5, 1, LITE).translate(0, 4.5, 0), new T.MeshStandardMaterial({ color: 0x33363a, metalness: .8, roughness: .5 }), lamps.length / 3); for (let i = 0; i < lamps.length / 3; i++)pole.setMatrixAt(i, this.m.makeTranslation(lamps[i * 3], 0, lamps[i * 3 + 2])); pole.frustumCulled = false; S.add(pole);
    const rg = LITE ? new T.IcosahedronGeometry(1, 0) : this.fx.rocks.geometry, rm = this.fx.rocks.material, rk = this.rub = new T.InstancedMesh(rg, rm, 1500); this.rubN = 900; for (let i = 0; i < 900; i++) { const a = R() * 6.283, d = 60 + Math.sqrt(R()) * 270 * CK, s = .8 + R() ** 4 * 13; this.e.set(R() * 6, R() * 6, R() * 6); rk.setMatrixAt(i, this.m.compose(_p.set(Math.cos(a) * d, s * .1, Math.sin(a) * d), this.q.setFromEuler(this.e), _s.set(s, s * .8, s))); } rk.count = 900; rk.castShadow = rk.receiveShadow = true; rk.frustumCulled = false; S.add(rk);
    this.fires = Array.from({ length: 12 }, () => { const a = R() * 6.283, d = (130 + R() * 260) * CK; return V(Math.cos(a) * d, 4, Math.sin(a) * d); }); this.ft = 0;
  }
  near(x, z) { return this.grid.get(Math.floor(x / 60) * 4096 + Math.floor(z / 60)) || []; }
  /** Building containing p (padded by r), or null. */
  hit(p, r = 0) { if (p.y > 300 + r) return null; const seen = r > 25 ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]; for (const [a, b] of seen) for (const q of this.near(p.x + a, p.z + b)) if (q.alive && !q.fall && p.y < q.h + q.y + r) { const x = p.x - q.x, z = p.z - q.z; if (Math.abs(x * q.c - z * q.s) < q.hx + r && Math.abs(x * q.s + z * q.c) < q.hz + r) return q; } return null; }
  /** Nearest building skin to p within `far`: writes the way out of it to `n` and returns the distance, or Infinity. Round a corner the way out turns smoothly. */
  skin(p, far, n) {
    let m = far, hit = 0; for (const [i, j] of [[0, 0], [far, 0], [-far, 0], [0, far], [0, -far]]) for (const q of this.near(p.x + i, p.z + j)) {
      if (!q.alive || q.fall) continue; const x = p.x - q.x, z = p.z - q.z, lx = x * q.c - z * q.s, lz = x * q.s + z * q.c, ax = Math.max(0, Math.abs(lx) - q.hx) * Math.sign(lx), az = Math.max(0, Math.abs(lz) - q.hz) * Math.sign(lz), ay = Math.max(0, p.y - q.h - q.y), d = Math.hypot(ax, ay, az); if (d >= m || d < .01) continue;
      m = d; hit = 1; n.set((ax * q.c + az * q.s) / d, ay / d, (az * q.c - ax * q.s) / d);
    } return hit ? m : Infinity;
  }
  /** Push a sphere out of buildings and the ground. Returns impact normal or null. */
  collide(p, r) {
    let n = null; if (p.y < r) { p.y = r; n = _n.set(0, 1, 0); }
    for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const q of this.near(p.x + i, p.z + j)) { if (!q.alive || q.fall) continue; const x = p.x - q.x, z = p.z - q.z, lx = x * q.c - z * q.s, lz = x * q.s + z * q.c, dx = q.hx + r - Math.abs(lx), dz = q.hz + r - Math.abs(lz), dy = q.h + r - p.y; if (dx <= 0 || dz <= 0 || dy <= 0) continue; n = _n; if (dy < dx && dy < dz) { p.y += dy; n.set(0, 1, 0); } else if (dx < dz) { const s = Math.sign(lx) || 1; n.set(q.c * s, 0, -q.s * s); p.addScaledVector(n, dx); } else { const s = Math.sign(lz) || 1; n.set(q.s * s, 0, q.c * s); p.addScaledVector(n, dz); } }
    return n;
  }
  ray(o, d, max) { const p = _p2.copy(o); for (let t = 0; t < max; t += 6) { if (p.y < 0) return t; if (this.hit(p)) return t; p.addScaledVector(d, 6); } return Infinity; }
  collapse(b, dir) { if (b.fall || !b.alive) return; b.fall = .001; b.vy = 0; b.dx = dir ? clamp(dir.z / 40, -1, 1) : rnd(-1, 1); b.dz = dir ? clamp(-dir.x / 40, -1, 1) : rnd(-1, 1); b.dust = 0; this.falling.push(b); this.lost++; const w = Math.max(b.hx, b.hz); this.fx.dust(_p2.set(b.x, b.h * .4, b.z), w * 1.3, 5); this.fx.chunks(_p2, Math.min(14, 3 + b.h / 12 | 0), 26, w * .16); this.fx.quake(b.h / 160, _p2); this.onfall?.(b); }
  /** Back a point out of the building it struck, against its travel, so effects show on the face and not inside the walls. */
  surface(p, v) { const k = 1.5 / (v.length() || 1); for (let i = 0; i < 24 && this.hit(p, 1.5); i++) p.addScaledVector(v, -k); return p; }
  /** The player's explosives: low blocks fall to one hit, the tallest towers take four. Damaged buildings smoke until they go. */
  blast(p, dir) {
    const b = this.hit(p, 6); if (!b) return false; b.hurt = (b.hurt || 0) + 1; const need = b.h < 45 ? 1 : b.h < 90 ? 2 : b.h < 150 ? 3 : 4;
    this.fx.dust(p, 15, 4); this.fx.chunks(p, 7, 32, 2.6); if (b.hurt >= need) this.collapse(b, dir); else { this.burn.push({ b, p: p.clone(), t: 0 }); if (this.burn.length > 12) this.burn.shift(); } return true;
  }
  crush(x, z, r, y0 = 0, dir) { for (let i = Math.floor((x - r) / 60); i <= Math.floor((x + r) / 60); i++)for (let j = Math.floor((z - r) / 60); j <= Math.floor((z + r) / 60); j++)for (const b of this.grid.get(i * 4096 + j) || []) if (b.alive && !b.fall && b.h > y0 && Math.hypot(Math.max(Math.abs((x - b.x) * b.c - (z - b.z) * b.s) - b.hx, 0), Math.max(Math.abs((x - b.x) * b.s + (z - b.z) * b.c) - b.hz, 0)) < r) this.collapse(b, dir); }
  update(dt, cam) {
    this.uT.value += dt; this.lt = (this.lt || 0) - dt; const F = this.falling;
    for (let i = F.length - 1; i >= 0; i--) { const b = F[i]; b.fall += dt; b.vy -= 13 * dt * Math.min(1, b.fall); b.y += b.vy * dt; const k = Math.min(1, b.fall / 5); b.tilt = b.dx * .22 * k * k; b.tz = b.dz * .22 * k * k; b.jx = Math.sin(b.fall * 40) * .4; b.dust -= dt; const w = Math.max(b.hx, b.hz); if (b.dust <= 0) { b.dust = .16; this.fx.dust(_p2.set(b.x + rnd(-w, w), 8, b.z + rnd(-w, w)), w * 1.25, 2); } if (b.y < -b.h * .96) { b.alive = false; F.splice(i, 1); for (let j = 0; j < 14; j++) { const s = w * rnd(.08, .3), id = this.rubN = this.rubN + 1 >= 1500 ? 900 : this.rubN + 1; this.e.set(rnd(6), rnd(6), rnd(6)); this.rub.setMatrixAt(id, this.m.compose(_p.set(b.x + rnd(-b.hx, b.hx), s * .2, b.z + rnd(-b.hz, b.hz)), this.q.setFromEuler(this.e), _s.setScalar(s))); this.rub.count = Math.max(this.rub.count, id + 1); } this.rub.instanceMatrix.needsUpdate = true; if (this.fires.length < 22) this.fires.push(V(b.x, 6, b.z)); } }
    this.burn = this.burn.filter(q => q.b.alive && !q.b.fall); for (const q of this.burn) if ((q.t -= dt) <= 0) { q.t = .2; if (q.p.distanceTo(cam) < 1200) this.fx.smoke(q.p, 15, 1, { c: .1, life: 5, vel: .2, gy: 8, a: .7, heat: 1 }); }
    this.ads.update(F); if (F.length || this.lt <= 0) { this.lt = .4; this.lod(cam); }
    this.ft -= dt; if (this.ft <= 0) { this.ft = .16; const f = this.fires[Math.random() * this.fires.length | 0]; if (f.distanceTo(cam) < 1500) { this.fx.smoke(f, 26, 1, { c: .13, life: 9, vel: .2, gy: 5, a: .55, heat: .9 }); this.fx.add(1, _p2.copy(f).add(_n.set(rnd(-8, 8), 4, rnd(-8, 8))), _s.set(0, 9, 0), { life: 1.3, size: 8, grow: 15, heat: 1.6, a: .9 }); } }
  }
}
const _p = V(), _s = V(), _n = V(), _p2 = V();
