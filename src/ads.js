// Billboards, video walls and neon blade signs. The adverts are for made-up companies and are drawn here at load; every sign in the city is one draw call.
import * as T from '../lib/three.js';
import { LITE } from './device.js';
import { MOBILE } from './mobile.js';
import { V } from './util.js';
import { roadDist } from './layout.js';
import { dice } from './skins.js';
/** How many buildings carry a sign, 0 to 1. tower: a big screen on a tower. roof, blade, wall: low blocks. swap: seconds a video wall shows one advert. glow: brightness by day, and what dusk adds. */
export const ADS = { tower: .55, roof: .07, blade: .16, wall: .07, swap: 7, glow: [.75, .75] };
const F1 = 'Orbitron', F2 = 'Oxanium', SER = 'Georgia,serif', FAT = 'Impact,"Arial Black",sans-serif', RND = '"Arial Rounded MT Bold","Trebuchet MS",sans-serif';
/** [name, line, background from, to, ink, accent, picture, font] */
const WIDE = [
  ['TENTACOLA', 'Eight arms. Zero sugar.', '#d8142a', '#7c0618', '#fff', '#ffd9c9', 'arms', SER], ['BLACK MARLIN', 'Walk to work.', '#0b1424', '#24507a', '#e9f6ff', '#4fe3ff', 'bolt', F1],
  ['NOODLE GALLEON', 'Open till the city falls', '#ffb400', '#f0641e', '#3a0d05', '#fff3c4', 'bowl', RND], ['BARNACLE BANK', 'Hard to shake off.', '#0f5a4c', '#0a2f33', '#eafff4', '#e6c25a', 'coin', SER],
  ['UNDERFOOT', 'Giant-monster insurance', '#f4f0e6', '#d8cfbb', '#16233c', '#e0442c', 'foot', F2], ['SEVEN SEAS AIR', 'Somewhere else, today.', '#3aa7e0', '#f7c9a0', '#fff', '#fff', 'sun', F2],
  ['GROG ZERO', 'All the yo-ho. No rum.', '#1b1036', '#6a1b9a', '#eaff57', '#ff4fb0', 'arms', FAT], ['PARROT MOBILE', 'Say it again. And again.', '#12b76a', '#0a7d6e', '#fff', '#ffe04a', 'bolt', RND],
  ['LAVA LATTE', 'Served at 900 degrees', '#2a0d08', '#b5320c', '#ffd9a0', '#ff7a1f', 'cup', SER], ['PEGLEG SHOES', 'Always half price', '#ff5fa2', '#ff9a5f', '#fff', '#4a103a', 'foot', FAT],
  ['CRATER VIEW', 'New homes. Dramatic outlook.', '#dfe9ee', '#9ab7c4', '#1c3444', '#c8733a', 'sun', SER], ['DAVY\'S LOCKER', 'Storage. We never open it.', '#08222e', '#0e5468', '#c8f4ff', '#ffb23e', 'anchor', F2],
  ['BROADSIDE FM', 'Loud on all sides', '#ffe600', '#ffb800', '#111', '#e3122f', 'bolt', FAT], ['SALT + CIRCUIT', 'Arcade. Floors 3 to 9', '#0a0620', '#28107a', '#7df9ff', '#ff3df0', 'bolt', F1],
  ['HARBOUR 9 NEWS', 'It is behind you.', '#b3101d', '#20060a', '#fff', '#fff', 'wave', F2], ['MERMAID SPA', 'Come up for air', '#f3c6d8', '#8fd0d4', '#3b3560', '#ffffff', 'wave', SER],
];
/** [letters down the sign, background, tube colour, second colour] */
const TALL = [['RAMEN', '#1c0508', '#ff3b30', '#ffd27a'], ['HOTEL', '#04121f', '#39c7ff', '#ffffff'], ['KARAOKE', '#14041f', '#ff48c4', '#63f3ff'], ['GROG', '#1a1002', '#ffb01f', '#ffe9b0'], ['ARCADE', '#050a24', '#7a6bff', '#4dffd2'], ['SUSHI', '#f2ece0', '#c81e2c', '#1c1c1c'], ['TATTOO', '#0a0a0a', '#ff2f55', '#f3f3f3'], ['CINEMA', '#210407', '#ffcf4a', '#ff5340'], ['DIVE BAR', '#03181a', '#2fffc3', '#ff7ad1'], ['PAWN', '#0b1e0c', '#ffe14a', '#8cff7a'], ['CRAB', '#c8321c', '#fff1d8', '#ffd05a'], ['BOWLING', '#08142e', '#ff8a2a', '#59c8ff'], ['24 HRS', '#04210f', '#54ff8b', '#ffffff'], ['DUMPLING', '#fff0cf', '#b3261a', '#2d1a10'], ['PARTS', '#101418', '#ffd000', '#e8eef2'], ['DISCO', '#1b0630', '#ff61f2', '#ffe75e']];
const PIC = {
  arms(x, r) { x.lineWidth = r * .17; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = -2.7 + i * .38; x.beginPath(); x.moveTo(0, r * .55); x.bezierCurveTo(Math.cos(a) * r * .5, r * .2, Math.cos(a) * r * 1.2, Math.sin(a) * r * .5, Math.cos(a) * r * .8, Math.sin(a) * r * .95); x.stroke(); } x.beginPath(); x.arc(0, r * .5, r * .34, 0, 7); x.fill(); },
  bolt(x, r) { x.beginPath(); for (const [a, b] of [[.25, -1], [-.6, .15], [-.05, .15], [-.3, 1], [.62, -.2], [.08, -.2]]) x.lineTo(a * r, b * r); x.fill(); },
  bowl(x, r) { x.beginPath(); x.arc(0, 0, r * .85, 0, Math.PI); x.fill(); x.lineWidth = r * .09; for (let i = -2; i < 3; i++) { x.beginPath(); x.moveTo(i * r * .28, -r * .1); x.bezierCurveTo(i * r * .28 + r * .2, -r * .4, i * r * .28 - r * .2, -r * .6, i * r * .28, -r * .9); x.stroke(); } },
  coin(x, r) { x.beginPath(); x.arc(0, 0, r * .85, 0, 7); x.arc(0, 0, r * .68, 7, 0, true); x.fill('evenodd'); x.fillRect(-r * .12, -r * .45, r * .24, r * .9); x.fillRect(-r * .34, -r * .45, r * .68, r * .16); x.fillRect(-r * .34, r * .29, r * .68, r * .16); },
  foot(x, r) { x.beginPath(); x.ellipse(0, r * .25, r * .5, r * .65, 0, 0, 7); x.fill(); for (let i = -1; i < 2; i++) { x.beginPath(); x.ellipse(i * r * .42, -r * .6 + Math.abs(i) * r * .14, r * .17, r * .3, i * .35, 0, 7); x.fill(); } },
  sun(x, r) { x.beginPath(); x.arc(0, r * .2, r * .6, Math.PI, 0); x.fill(); for (let i = 0; i < 3; i++) x.fillRect(-r * (.9 - i * .2), r * (.32 + i * .2), r * (1.8 - i * .4), r * .09); },
  cup(x, r) { x.fillRect(-r * .55, -r * .2, r * .95, r * .95); x.lineWidth = r * .13; x.beginPath(); x.arc(r * .42, r * .22, r * .26, -1.5, 1.5); x.stroke(); for (let i = -1; i < 1; i++) { x.beginPath(); x.moveTo(i * r * .4 + r * .12, -r * .35); x.quadraticCurveTo(i * r * .4 + r * .4, -r * .65, i * r * .4 + r * .12, -r * .95); x.stroke(); } },
  anchor(x, r) { x.lineWidth = r * .17; x.beginPath(); x.arc(0, -r * .7, r * .2, 0, 7); x.moveTo(0, -r * .5); x.lineTo(0, r * .8); x.moveTo(-r * .4, -r * .25); x.lineTo(r * .4, -r * .25); x.stroke(); x.beginPath(); x.arc(0, r * .15, r * .68, .25, Math.PI - .25); x.stroke(); },
  wave(x, r) { x.lineWidth = r * .15; for (let j = -1; j < 2; j++) { x.beginPath(); for (let i = 0; i <= 24; i++) x.lineTo((i / 12 - 1) * r, j * r * .45 + Math.sin(i * .78) * r * .15); x.stroke(); } },
};
/** 16 wide adverts (2 to 1) over 16 tall signs (1 to 2). */
function atlas() {
  const N = LITE ? 1024 : 2048, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.scale(N / 2048, N / 2048); x.textBaseline = 'middle';
  const fit = (s, w, h, f, wt = 900) => { x.font = `${wt} ${h}px ${f}`; const m = x.measureText(s).width; if (m > w) x.font = `${wt} ${h * w / m}px ${f}`; };
  WIDE.forEach(([a, b, c0, c1, ink, acc, pic, font], i) => {
    const X = i % 4 * 512, Y = (i >> 2) * 256; x.save(); x.beginPath(); x.rect(X, Y, 512, 256); x.clip(); x.translate(X, Y); const g = x.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    const big = i % 3 === 0; x.globalAlpha = .13; x.fillStyle = x.strokeStyle = acc; x.beginPath(); x.arc(big ? 256 : 430, 128, 210, 0, 7); x.fill(); x.globalAlpha = 1; x.save(); x.translate(big ? 256 : i % 2 ? 90 : 422, big ? 74 : 122); PIC[pic](x, big ? 56 : 74); x.restore();
    x.fillStyle = ink; x.textAlign = big ? 'center' : 'left'; const tx = big ? 256 : i % 2 ? 182 : 24, w = big ? 470 : 312; fit(a, w, big ? 74 : 78, font); x.fillText(a, tx, big ? 170 : 108); x.fillStyle = acc === ink ? ink : acc; fit(b, w, 32, F2, 700); x.fillText(b, tx, big ? 226 : 174); x.restore();
  });
  TALL.forEach(([s, bg, a, b], i) => {
    const X = i % 8 * 256, Y = 1024 + (i >> 3) * 512; x.save(); x.translate(X, Y); x.fillStyle = bg; x.fillRect(0, 0, 256, 512); x.lineWidth = 9; x.strokeStyle = b; x.strokeRect(17, 17, 222, 478); x.textAlign = 'center'; const L = [...s.replace(' ', '')], h = 440 / L.length; x.fillStyle = a; x.shadowColor = a; x.shadowBlur = 16;
    L.forEach((q, j) => { x.font = `900 ${Math.min(h * .98, 165)}px ${i % 2 ? F1 : FAT}`; x.fillText(q, 128, 40 + h * (j + .5), 190); }); x.restore();
  });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Flat patches on a tower where a screen can hang: how far out each side stands, sampled on a grid from the simple model. Returns [{ side, u, y, w, h, out }]. */
function patches(t) {
  const g = t.lo, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, P = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]), out = [], q = 2;
  for (let side = 0; side < 4; side++) {
    const s = side & 1 ? -1 : 1, D = side < 2 ? 0 : 2, U = 2 - D, W = (D ? t.w : t.d), nu = Math.ceil(W / q), ny = Math.ceil(t.h / q), z = new Float32Array(nu * ny).fill(-1);
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => P[ix ? ix.getX(i + k) : i + k]), [au, bu, cu] = [a, b, c].map(v => (v[U] + W / 2) / q - .5), [ay, by, cy] = [a, b, c].map(v => v[1] / q - .5), A = (bu - au) * (cy - ay) - (cu - au) * (by - ay); if (Math.abs(A) < 1e-6) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(ny - 1, Math.max(ay, by, cy)); y++) for (let u = Math.max(0, Math.ceil(Math.min(au, bu, cu))); u <= Math.min(nu - 1, Math.max(au, bu, cu)); u++) { const k = ((u - au) * (cy - ay) - (cu - au) * (y - ay)) / A, l = ((bu - au) * (y - ay) - (u - au) * (by - ay)) / A; if (k < -.001 || l < -.001 || k + l > 1.001) continue; const d = s * (a[D] + (b[D] - a[D]) * k + (c[D] - a[D]) * l), o = y * nu + u; if (d > z[o]) z[o] = d; }
    }
    for (const [w, h] of [[52, 26], [24, 48], [40, 20], [18, 36], [32, 16], [24, 12], [12, 24], [18, 9], [8, 16]]) for (let y = Math.max(14, t.h * .3); y + h < t.h * .96; y += 6) for (let u = 1; u + w < W - 1; u += 4) {
      let lo = 1e9, hi = -1; for (let j = Math.floor(y / q); j <= Math.min(ny - 1, (y + h) / q); j++) for (let i = Math.floor(u / q); i <= Math.min(nu - 1, (u + w) / q); i++) { const v = z[j * nu + i]; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (lo > 0 && hi - lo < 1.3) out.push({ side, u: u + w / 2 - W / 2, y: y + h / 2, w, h, out: hi });
    }
  }
  return out;
}
const TURN = [Math.PI / 2, -Math.PI / 2, 0, Math.PI]; // sides +x, -x, +z, -z
export class Ads {
  constructor(city, uT) {
    const R = dice(city.seed * 7 + 5), S = this.S = [], roads = city.plan.roads, k = LITE ? MOBILE.adverts : 1, at = V(), wide = () => R() * 16 | 0, tall = () => 16 + (R() * 16 | 0); this.city = city; this.moving = new Set();
    const world = (b, x, z) => at.set(b.x + x * b.c + z * b.s, 0, b.z - x * b.s + z * b.c), clear = (b, x, y, z) => { world(b, x, z).y = y; return !city.hit(at, 1); };
    // m: 0 painted board lit by lamps, 1 video wall, 2 neon blade (both faces), 3 bare metal
    const add = (b, x, y, z, turn, w, h, d, ad, m) => { (b.ads ||= []).push(S.length); S.push({ b, x, y, z, turn, w, h, d, ad, m, two: ad < 16 ? wide() : tall(), r: R() }); };
    for (const t of city.types) t.spots = t.items.length ? patches(t) : [];
    for (const b of city.list) {
      const t = b.t, r = R();
      if (!t.fill) { if (r > ADS.tower * k || !t.spots.length) continue; for (let n = 0; n < 8; n++) { let p; for (let i = 0; i < 4; i++) { const q = t.spots[R() * t.spots.length | 0]; if (!p || q.w * q.h > p.w * p.h) p = q; } const s = p.side & 1 ? -1 : 1, X = p.side < 2, o = p.out * b.sc + .5, q = 11; if (!clear(b, X ? s * (o + q) : p.u * b.sc, p.y * b.sc, X ? p.u * b.sc : s * (o + q))) continue; add(b, X ? s * o : p.u * b.sc, p.y * b.sc, X ? p.u * b.sc : s * o, TURN[p.side], p.w * b.sc, p.h * b.sc, 1.2, p.w > p.h ? wide() : tall(), 1); break; } continue; }
      const A = ADS.roof * k, B = A + ADS.blade * k, C = B + ADS.wall * k; if (r > C) continue; const side = R() * 4 | 0;
      for (let n = 0; n < 4; n++) {
        const e = side + n & 3, X = e < 2, s = e & 1 ? -1 : 1, face = X ? b.hx : b.hz, half = X ? b.hz : b.hx; world(b, X ? s * (face + 7) : 0, X ? 0 : s * (face + 7)); if (roadDist(roads, at.x, at.z) > 9) continue; // over a street, where it can be read
        const put = (u, y, o, turn, ...a) => add(b, X ? s * o : u, y, X ? u : s * o, turn, ...a);
        if (r < A) { const w = Math.min(20, half * 1.7), h = w / 2; if (w < 9) break; const y = b.h + 2.4 + h / 2; put(0, y, face - 1.6, TURN[e], w, h, .5, wide(), R() < .35 ? 1 : 0); for (const q of [-.34, .34]) put(q * w, b.h + 1 + h * .3, face - 2.2, TURN[e], .4, 4 + h * .6, .4, 0, 3); }
        else if (r < B) { const h = Math.min(b.h - 6, 6 + R() * 9), w = h / 2; if (h < 5) break; const y = 5 + h / 2 + R() * Math.max(0, b.h - 6 - h) * .6; if (!clear(b, X ? s * (face + w + 2) : 0, y, X ? 0 : s * (face + w + 2))) continue; put((R() - .5) * half * 1.7, y, face + w / 2 + .5, TURN[e] + Math.PI / 2, w, h, .5, tall(), 2); }
        else { const up = R() < .4, h = Math.min(b.h * .55, up ? 18 : 9, up ? half * 3 : half * .85), w = up ? h / 2 : h * 2; if (h < 4) break; put(0, b.h - h / 2 - 2.2, face + .35, TURN[e], w, h, .6, up ? tall() : wide(), R() < .3 ? 1 : 0); }
        break;
      }
    }
    const g = new T.BoxGeometry(1, 1, 1), n = S.length, a = new Float32Array(n * 4), z = new Float32Array(n * 2); S.forEach((s, i) => { a.set([s.ad, s.two, s.m, s.r], i * 4); z.set([s.w, s.h], i * 2); }); g.setAttribute('aAd', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('aSz', new T.InstancedBufferAttribute(z, 2));
    const m = new T.MeshStandardMaterial({ map: this.tex = atlas(), roughness: .5, metalness: 0 }); m.onBeforeCompile = s => {
      s.uniforms.uTime = uT; s.vertexShader = 'attribute vec4 aAd;attribute vec2 aSz;varying vec4 vAd;varying vec3 vB,vBN;varying vec2 vSz;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAd=aAd;vB=position+.5;vBN=normal;vSz=aSz;');
      s.fragmentShader = `varying vec4 vAd;varying vec3 vB,vBN;varying vec2 vSz;uniform float uTime;vec3 gAd;float gFrame;\n` + s.fragmentShader
        .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
vec4 cell(float i,vec2 p,vec2 dx,vec2 dy){i=floor(i+.5);p=clamp(p,.004,.996);bool w=i<15.5;vec2 k=w?vec2(.25,.125):vec2(.125,.25);float j=w?i:i-16.;vec2 o=w?vec2(mod(j,4.)*.25,1.-(floor(j/4.)+1.)*.125):vec2(mod(j,8.)*.125,.5-(floor(j/8.)+1.)*.25);return textureGrad(map,o+p*k,dx*k,dy*k);}`)
        .replace('#include <map_fragment>', `float mo=vAd.z;vec2 p=vB.xy,dx=dFdx(p),dy=dFdy(p);bool face=mo<2.5&&(vBN.z>.5||(mo>1.5&&vBN.z<-.5));if(vBN.z<0.)p.x=1.-p.x,dx.x=-dx.x,dy.x=-dy.x;
          vec2 e=min(p,1.-p)*vSz;gFrame=face?1.-smoothstep(.12,.2,min(e.x,e.y)):1.;gAd=vec3(0.);float led=step(.5,mo)*step(mo,1.5);
          if(face){vec3 a=cell(vAd.x,p,dx,dy).rgb;if(led>.5){float t=uTime/${ADS.swap.toFixed(1)}+vAd.w*9.,q=fract(t),wipe=smoothstep(0.,.07,q);float first=mod(floor(t),2.);vec3 b=cell(vAd.y,p,dx,dy).rgb;vec3 now=first<.5?a:b,was=first<.5?b:a;a=mix(was,now,step(p.x,wipe));
              vec2 c=p*vSz*7.;float f=1.-smoothstep(.25,.7,max(fwidth(c.x),fwidth(c.y)));vec2 r=abs(fract(c)-.5);a*=mix(1.,1.45*(1.-smoothstep(.32,.48,max(r.x,r.y))),f);}
            if(mo>1.5)a*=step(.03,fract(sin(floor(uTime*11.)*(1.+vAd.w)*7.)*43.))*.5+.5+.15*sin(uTime*3.+vAd.w*40.);gAd=a*(1.-gFrame);}
          diffuseColor.rgb=mix(gAd*(led>.5?.12:.55),vec3(.06,.065,.075),gFrame);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gFrame*.7;')
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=gAd*(vAd.z<.5?.22+.5*fogColor.y:vAd.z<1.5?${ADS.glow[0].toFixed(2)}+${ADS.glow[1].toFixed(2)}*fogColor.y:1.+1.1*fogColor.y);`);
    }; m.customProgramCacheKey = () => 'ads';
    this.m = new T.InstancedMesh(g, m, Math.max(1, n)); this.m.count = n; this.m.frustumCulled = false; this.m.receiveShadow = true; for (let i = 0; i < n; i++) this.set(i); city.eng.scene.add(this.m);
  }
  set(i) { const s = this.S[i], b = s.b, k = b.alive ? 1 : 0; _m.compose(_p.set(b.x + (b.jx || 0), b.y, b.z), _q.setFromEuler(_e.set(b.tilt, b.rot, b.tz)), _s.setScalar(1)); _n.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e.set(0, s.turn, 0)), _s.set(s.w * k, s.h * k, s.d * k)); this.m.setMatrixAt(i, _m.multiply(_n)); }
  /** Signs go down with their building. */
  update(falling) { for (const b of falling) if (b.ads) this.moving.add(b); if (!this.moving.size) return; for (const b of this.moving) { for (const i of b.ads) this.set(i); if (!b.alive) this.moving.delete(b); } this.m.instanceMatrix.needsUpdate = true; }
}
const _m = new T.Matrix4(), _n = new T.Matrix4(), _p = V(), _s = V(), _q = new T.Quaternion(), _e = new T.Euler();
