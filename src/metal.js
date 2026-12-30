// The mech's metal: which plates are polished, how each paint and metal shades, and what they reflect.
import * as T from '../lib/three.js';
import { LITE } from './device.js';
import { SKY_SUN } from './engine.js';
/** Tuning. `polished`: share of large armour plates left as bare steel (small trim always is). `warp`: how far plates bend reflections. `env`: reflection brightness. */
export const METAL = { polished: .45, trim: 1.5, warp: .05, env: 1.15 };

/** Tag every vertex with its armour plate: x = 1 for bare steel where the paint is white, y = a random number per plate. Left and right match. */
function plates(mesh) {
  const g = mesh.geometry, P = g.attributes.position, ix = g.index.array, n = P.count, up = new Int32Array(n), at = new Map(), v = new T.Vector3();
  const root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); const k = Math.round(v.x * 500) + ',' + Math.round(v.y * 500) + ',' + Math.round(v.z * 500), j = at.get(k); up[i] = j === undefined ? i : root(j); if (j === undefined) at.set(k, i); }
  for (let i = 0; i < ix.length; i += 3) { const a = root(ix[i]); up[root(ix[i + 1])] = a; up[root(ix[i + 2])] = a; }
  const box = new Map(); for (let i = 0; i < n; i++) { const r = root(i); let b = box.get(r); if (!b) box.set(r, b = new T.Box3()); b.expandByPoint(v.fromBufferAttribute(P, i)); }
  let salt = 0; for (const c of mesh.name.replace(/[LR]$/, '')) salt = salt * 31 + c.charCodeAt(0) & 1023;
  const rnd = s => { const q = Math.sin(s) * 43758.5453; return q - Math.floor(q); }, tag = new Map();
  for (const [r, b] of box) { b.getCenter(v); const h = rnd(Math.round(Math.abs(v.x) * 50) * 12.99 + Math.round(v.y * 50) * 78.23 + Math.round(v.z * 50) * 37.72 + salt), size = b.getSize(v).length(); tag.set(r, [size < METAL.trim || h < METAL.polished ? 1 : 0, rnd(h * 91.7)]); }
  const o = new Float32Array(n * 2); for (let i = 0; i < n; i++) o.set(tag.get(root(i)), i * 2); g.setAttribute('plate', new T.BufferAttribute(o, 2));
}

const VERT = 'attribute vec2 plate;varying vec2 vPl;varying vec3 vMp;\n';
const FRAG = /* glsl */`varying vec2 vPl;varying vec3 vMp;uniform sampler2D uEm;uniform float uB,uWarp;uniform mat3 normalMatrix;float coat,coatR;
float mh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float mn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
// The baked maps say which material a texel is by its metalness: white .12, red .35, black .55, frame .9, gold and steel 1.
const SURFACE = /* glsl */`#include <metalnessmap_fragment>
{ float m=metalnessFactor,glow=texture2D(uEm,vRoughnessMapUv).r,L=dot(diffuseColor.rgb,vec3(.3,.59,.11)); vec3 al=diffuseColor.rgb;
  float white=(1.-smoothstep(.2,.28,m))*(1.-glow),red=smoothstep(.2,.28,m)*(1.-smoothstep(.41,.47,m)),dark=smoothstep(.41,.47,m)*(1.-smoothstep(.62,.8,m)),bare=smoothstep(.62,.8,m);
  float steel=white*vPl.x,paint=white-steel,wear=clamp(L/.74,0.,1.);
  float far=1.-smoothstep(.02,.12,length(fwidth(vMp))); /* the finest grain fades out before it can shimmer */
  float grain=mix(.5,mn(vMp*vec3(34.,1.6,34.)),far),smudge=mn(vMp*1.7+vPl.y*9.),tone=.88+.2*vPl.y;
  vec3 c=al; float r=roughnessFactor;
  c=mix(c,mix(vec3(.50,.53,.58),vec3(.76,.77,.79),vPl.y)*mix(.35,1.,wear),steel); r=mix(r,.10+.20*(1.-wear)+.13*smudge+.16*(grain-.5),steel);
  c=mix(c,al*vec3(.62,.67,.74)*tone,paint); r=mix(r,r+.04+.14*(smudge-.5)+.06*(grain-.5),paint);
  c=mix(c,al*vec3(1.75,1.7,1.35)*tone,dark); r=mix(r,r*.85+.10*(smudge-.5),dark); c=mix(c,al*1.7,red);
  c=mix(c,min(al*1.25,1.),bare); r=mix(r,r*.62+.10*(grain-.5),bare);
  metalnessFactor=mix(m,steel+paint*.88+red*.85+dark*.9+bare,1.-glow);
  diffuseColor.rgb=c; roughnessFactor=clamp(r,.07,1.); coat=(paint+red+dark*.7)*mix(.3,1.,wear+red+dark); coatR=.05+.10*smudge; }`;
const BEND = /* glsl */`#include <normal_fragment_maps>
{ vec3 q=vMp*.9+vPl.y*13.; float a=mn(q); vec3 b=vec3(mn(q+vec3(.35,0,0)),mn(q+vec3(0,.35,0)),mn(q+vec3(0,0,.35)))-a; normal=normalize(normal-normalMatrix*b*uWarp/.35*3.); }`;

/** Build the material and tag the meshes that will wear it. `u` holds the live uniforms: uB (hit flash) and uEm (glow mask). */
export function metal(tex, meshes, u) {
  meshes.forEach(plates); u.uWarp = { value: METAL.warp };
  const p = { map: tex.mech_d, normalMap: tex.mech_n, aoMap: tex.mech_orm, roughnessMap: tex.mech_orm, metalnessMap: tex.mech_orm, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveMap: tex.mech_d, emissiveIntensity: 5, envMapIntensity: METAL.env };
  const m = LITE ? new T.MeshStandardMaterial(p) : new T.MeshPhysicalMaterial({ ...p, clearcoat: 1, clearcoatRoughness: .08 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPl=plate;vMp=position;');
    s.fragmentShader = FRAG + s.fragmentShader.replace('#include <metalnessmap_fragment>', SURFACE).replace('#include <normal_fragment_maps>', BEND)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=texture2D(emissiveMap,vEmissiveMapUv).rgb*texture2D(uEm,vEmissiveMapUv).r;totalEmissiveRadiance+=diffuseColor.rgb*uB;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat=coat;material.clearcoatRoughness=coatR;\n#endif');
  }; return m;
}

/** Photograph the sky and city from `at` for the metal to reflect. Soft light panels, seen only in reflections, give the shaded side something bright. `hide`: objects to leave out. */
export function surroundings(eng, at, hide) {
  const S = eng.scene, was = hide.map(o => o.visible), cards = new T.Group(), sun = new T.Vector3(SKY_SUN.x, 0, SKY_SUN.z).normalize(), side = new T.Vector3(-sun.z, 0, sun.x); hide.forEach(o => { o.visible = false; });
  const card = (dir, y, w, h, c) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide, fog: false })); o.position.copy(at).addScaledVector(dir, 40); o.position.y += y; o.lookAt(at); cards.add(o); };
  const back = sun.clone().negate(); card(back, 26, 46, 7, [2.6, 2.9, 3.6]); card(back.clone().addScaledVector(side, 1.1).normalize(), 4, 5, 34, [2.2, 2.5, 3.2]); card(back.clone().addScaledVector(side, -1.1).normalize(), 4, 5, 34, [2.4, 2.1, 1.9]); card(side, 34, 10, 30, [1.6, 1.7, 2]); card(side.clone().negate(), 34, 10, 30, [2, 1.6, 1.3]);
  S.add(cards); const pm = new T.PMREMGenerator(eng.renderer), t = pm.fromScene(S, 0, 1, 9000, { size: LITE ? 256 : 512, position: at }).texture; pm.dispose(); S.remove(cards); cards.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); }); hide.forEach((o, i) => { o.visible = was[i]; }); return t;
}
