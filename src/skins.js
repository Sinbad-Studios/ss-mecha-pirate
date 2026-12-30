// What the buildings are made of: scanned wall materials (tools/skins.mjs) under paint picked per building, and tinted glass.
import * as T from '../lib/three.js';
import { LITE, EXTRAS, texUrl } from './device.js';
/** Order of the scans in assets/tex/skins.webp. */
const LAYERS = ['plaster', 'brick', 'tile', 'panel', 'concrete'];
/** size: metres one scan covers. metal, rough, bump: how it takes the light. low and tall: how often low blocks and towers wear it. paint: colours, any of which a building may get. */
export const SKINS = {
  plaster: { size: 5, metal: 0, rough: .86, bump: .8, low: 34, tall: 8, paint: [0xe8b7a2, 0xd98f73, 0xe6c98a, 0xd9a24e, 0xa9c4b4, 0x7fa9a3, 0x9db7cf, 0x6f8fb3, 0xefe3cc, 0xc9b7d0, 0xc4574a, 0xf0d9d2] },
  brick: { size: 3.2, metal: 0, rough: .9, bump: 1.1, low: 26, tall: 10, paint: [0x9c4a35, 0x7d3529, 0xb0684a, 0x8a5a44, 0xc08a62, 0x5e3a34, 0xd8cdbd, 0x6b5a52] },
  tile: { size: 3.4, metal: 0, rough: .26, bump: .7, low: 24, tall: 20, paint: [0xe3a9a6, 0xf1e6d6, 0x9fc3bd, 0xb9cfe0, 0x3f7d7a, 0xd9b36c, 0x9a5a4c, 0xc7d3b4, 0x39597d, 0xffffff] },
  panel: { size: 4.2, metal: .72, rough: .36, bump: .9, low: 6, tall: 34, paint: [0xb08a5c, 0x8c5f42, 0xc9b48a, 0x6d8597, 0x47596b, 0x8f9aa1, 0x5a7a72, 0x3a3d44, 0xd9dde0, 0x7a3b34] },
  concrete: { size: 12, metal: 0, rough: .84, bump: 1, low: 10, tall: 28, paint: [0xd6c6ad, 0xb9b0a3, 0xd8b89a, 0xa8adb0, 0xe4ddd0, 0xb58f78, 0x8f8a86] },
};
/** Window glass, as the colour it gives to what it reflects. */
export const GLASS = [0x9ab4c6, 0x7ba0bd, 0x5c82a6, 0x86b0a6, 0x628c80, 0xae9680, 0x8a7462, 0xbfae86, 0x6b7078, 0xa8b0b8];
/** Same generator for skins and ads, apart from the one that lays out the city, so a seed still builds the same streets. */
export const dice = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (a, R) => a[R() * a.length | 0], C = new T.Color();
/** Paint and glass for one building. grey: average brightness of the walls it was modelled with, to paint over. */
export function dress(R, tall, grey) {
  const w = LAYERS.map(k => SKINS[k][tall ? 'tall' : 'low']); let r = R() * w.reduce((a, b) => a + b), i = 0; while ((r -= w[i]) > 0) i++;
  C.set(pick(SKINS[LAYERS[i]].paint, R)).offsetHSL((R() - .5) * .025, (R() - .5) * .12, (R() - .5) * .1); const col = [C.r * .82, C.g * .82, C.b * .82, i]; C.set(pick(GLASS, R)); return { col, gls: [C.r, C.g, C.b, 1 / grey] };
}
/** Area-weighted brightness of a tower's own walls. */
export function greyOf(g) {
  const p = g.attributes.position, c = g.attributes.color, u = g.attributes.uv, x = g.index, n = x ? x.count : p.count, a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(); let A = 0, S = 0;
  for (let i = 0; i < n; i += 9) { const [q, r, s] = [0, 1, 2].map(k => x ? x.getX(i + k) : i + k), k = u.getX(q); if (k > .6 && k < 1.4) continue; a.fromBufferAttribute(p, q); b.fromBufferAttribute(p, r).sub(a); d.fromBufferAttribute(p, s).sub(a); const w = b.cross(d).length(); A += w; S += w * (c.getX(q) * .3 + c.getY(q) * .59 + c.getZ(q) * .11); }
  return Math.max(.08, S / A);
}
/** The scans as one array texture, or null when they are switched off. */
export async function loadSkins() {
  if (!EXTRAS) return null;
  const img = new Image(); img.src = texUrl('skins'); await img.decode(); const N = LITE ? 256 : 512, L = LAYERS.length, cv = document.createElement('canvas'); cv.width = N * 3; cv.height = N * L; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N * 3, N * L);
  const s = x.getImageData(0, 0, N * 3, N * L).data, d = new Uint8Array(N * N * L * 4); for (let y = 0, o = 0; y < N * L; y++) for (let i = 0; i < N; i++, o += 4) { const q = (y * N * 3 + i) * 4; d[o] = s[q]; d[o + 1] = s[q + N * 4]; d[o + 2] = s[q + N * 8]; d[o + 3] = 255; }
  const t = new T.DataArrayTexture(d, N, N, L); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LITE ? 2 : 8; t.needsUpdate = true; return t;
}
const S = Object.values(SKINS), list = f => `float[${S.length}](${S.map(s => f(s).toFixed(3)).join()})`;
/** GLSL: tables indexed by layer, and the bump. Rows of the scan run down, wall height runs up. */
export const SKIN_GLSL = `uniform highp sampler2DArray tSkin;varying vec4 vCol,vGls;
const float SZ[${S.length}]=${list(s => s.size)},MT[${S.length}]=${list(s => s.metal)},RG[${S.length}]=${list(s => s.rough)},BM[${S.length}]=${list(s => s.bump)};
vec3 gSkin;vec2 gF;float gBump;
/* bend the normal by a wall-space slope, from how the wall's own metres change across the screen */
vec3 bend(vec3 n,vec3 p,vec2 uv,vec2 s){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(uv),d=dFdy(uv);vec3 q=cross(b,n),r=cross(n,a);vec3 t=q*c.x+r*d.x,v=q*c.y+r*d.y;float m=max(dot(t,t),dot(v,v));return m<=0.?n:normalize(n+(t*s.x+v*s.y)*inversesqrt(m));}`;
