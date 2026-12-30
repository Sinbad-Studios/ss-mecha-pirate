// Measure how sheltered and how sharp every vertex of the titan is, for its crease shading. Rerun after rebuilding assets/titan.glb.
// node tools/titan-ao.mjs   ->  assets/titan_ao.bin: 4 bytes per vertex (open sky within reach, open close by, edge sharpness, 0), body then spires
import fs from 'fs';
globalThis.self = globalThis; const A = new URL('../assets/', import.meta.url), T = await import('../lib/three.js');
const FAR = 95, NEAR = 16, RAYS = 56, buf = fs.readFileSync(new URL('titan.glb', A));
const { scene } = await new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
const ms = []; scene.traverse(o => { if (o.isMesh) ms.push(o); }); ms.sort((a, b) => b.name.startsWith('Body') - a.name.startsWith('Body')); console.log(ms.map(m => m.name));
// triangles of both meshes in one bounding-volume tree
const N = ms.reduce((s, m) => s + m.geometry.index.count / 3, 0), tr = new Float32Array(N * 9), v = new T.Vector3(); let k = 0;
for (const m of ms) { const p = m.geometry.attributes.position, ix = m.geometry.index.array; for (let i = 0; i < ix.length; i++) { v.fromBufferAttribute(p, ix[i]); tr[k++] = v.x; tr[k++] = v.y; tr[k++] = v.z; } }
const id = Uint32Array.from({ length: N }, (_, i) => i), box = [], left = [], from = [], count = [];
const build = (a, n) => {
  const me = box.length / 6, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = a; i < a + n; i++) for (let j = 0; j < 9; j++) { const q = tr[id[i] * 9 + j], c = j % 3; if (q < b[c]) b[c] = q; if (q > b[c + 3]) b[c + 3] = q; }
  box.push(...b); left.push(0); from.push(a); count.push(n); if (n <= 4) return me; const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], x = d.indexOf(Math.max(...d)), mid = i => tr[i * 9 + x] + tr[i * 9 + 3 + x] + tr[i * 9 + 6 + x];
  id.subarray(a, a + n).sort((i, j) => mid(i) - mid(j)); const h = n >> 1; count[me] = 0; build(a, h); left[me] = build(a + h, n - h); return me;
}; build(0, N); const B = Float32Array.from(box), S = new Int32Array(64);
const cast = (ox, oy, oz, dx, dy, dz) => { // distance to the nearest surface, up to FAR
  let t = FAR, n = 0; S[n++] = 0; const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  while (n) {
    const q = S[--n], o = q * 6, x0 = (B[o] - ox) * ix, x1 = (B[o + 3] - ox) * ix, y0 = (B[o + 1] - oy) * iy, y1 = (B[o + 4] - oy) * iy, z0 = (B[o + 2] - oz) * iz, z1 = (B[o + 5] - oz) * iz;
    if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), t)) continue;
    if (!count[q]) { S[n++] = q + 1; S[n++] = left[q]; continue; }
    for (let i = from[q]; i < from[q] + count[q]; i++) {
      const c = id[i] * 9, ax = tr[c], ay = tr[c + 1], az = tr[c + 2], e1x = tr[c + 3] - ax, e1y = tr[c + 4] - ay, e1z = tr[c + 5] - az, e2x = tr[c + 6] - ax, e2y = tr[c + 7] - ay, e2z = tr[c + 8] - az;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, D = e1x * px + e1y * py + e1z * pz; if (Math.abs(D) < 1e-9) continue; const f = 1 / D, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (dx * qx + dy * qy + dz * qz); if (w < 0 || u + w > 1) continue; const h = f * (e2x * qx + e2y * qy + e2z * qz); if (h > .01 && h < t) t = h;
    }
  } return t;
};
const out = [], nn = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), t0 = Date.now();
for (const m of ms) {
  const g = m.geometry, P = g.attributes.position, M = g.attributes.normal, ix = g.index.array, key = new Map(), at = new Int32Array(P.count), pts = [], nrm = [];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); nn.fromBufferAttribute(M, i); const s = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`; let j = key.get(s); if (j === undefined) { key.set(s, j = pts.length); pts.push(v.clone()); nrm.push(new T.Vector3()); } nrm[j].add(nn); at[i] = j; }
  const near = pts.map(() => new Set()); for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const p = at[ix[i + e]], q = at[ix[i + (e + 1) % 3]]; if (p !== q) { near[p].add(q); near[q].add(p); } }
  const far = new Float32Array(pts.length), cl = far.slice(); let cv = far.slice();
  pts.forEach((p, i) => {
    const n = nrm[i].normalize(); a.set(n.y, n.z, n.x).cross(n).normalize(); if (!a.lengthSq()) a.set(1, 0, 0); b.crossVectors(n, a); const spin = i * 2.399963; let F = 0, C = 0;
    for (let r = 0; r < RAYS; r++) { const u = (r + .5) / RAYS, s = Math.sqrt(u), h = spin + r * 2.399963; d.copy(n).multiplyScalar(Math.sqrt(1 - u)).addScaledVector(a, Math.cos(h) * s).addScaledVector(b, Math.sin(h) * s); const l = cast(p.x + n.x * .5, p.y + n.y * .5, p.z + n.z * .5, d.x || 1e-7, d.y || 1e-7, d.z || 1e-7); F += Math.sqrt(l / FAR); C += Math.min(1, l / NEAR); }
    far[i] = F / RAYS; cl[i] = C / RAYS; let c = 0; for (const j of near[i]) { v.subVectors(p, pts[j]); c += v.dot(n) / (v.length() || 1); } cv[i] = c / (near[i].size || 1);
  });
  for (let z = 0; z < 2; z++) for (const f of [far, cl, cv]) { const o = f.slice(); near.forEach((s, i) => { let c = 0; for (const j of s) c += o[j]; if (s.size) f[i] = o[i] * .5 + c / s.size * .5; }); }
  const o = new Uint8Array(P.count * 4), by = x => Math.max(0, Math.min(255, Math.round(x * 255))); for (let i = 0; i < P.count; i++) { const j = at[i]; o[i * 4] = by(far[j]); o[i * 4 + 1] = by(cl[j]); o[i * 4 + 2] = by(.5 + cv[j] * 1.6); } out.push(Buffer.from(o));
  const pc = (f, q) => [...f].sort((x, y) => x - y)[f.length * q | 0].toFixed(2); console.log(m.name, P.count, 'far', [.05, .25, .5, .75, .95].map(q => pc(far, q)).join(' '), 'near', [.05, .25, .5, .75, .95].map(q => pc(cl, q)).join(' '), 'edge', [.05, .5, .95].map(q => pc(cv, q)).join(' '), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
fs.writeFileSync(new URL('titan_ao.bin', A), Buffer.concat(out)); console.log('titan_ao.bin', Buffer.concat(out).length);
