// The titan model ships without a jaw bone. This adds one at load and moves the lower face onto it.
import * as T from '../lib/three.js';
import { V, smooth } from './util.js';
const HINGE = V(0, 310, 40); // model space, level with the corners of the mouth

/** Shortest distance along the mesh surface from any seed, for the welded points in `near`. */
function geodesic(pts, near, seeds) {
  const d = new Float64Array(pts.length).fill(Infinity), heap = [];
  const push = (k, i) => { let c = heap.length; heap.push([k, i]); while (c) { const p = c - 1 >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let p = 0; ;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
  for (const i of seeds) { d[i] = 0; push(0, i); }
  while (heap.length) { const [k, i] = pop(); if (k > d[i]) continue; for (const j of near[i]) { const e = k + pts[i].distanceTo(pts[j]); if (e < d[j]) { d[j] = e; push(e, j); } } }
  return d;
}

/** Call with the model in its rest pose, before anything reads the skeleton. */
export function addJaw(body) {
  const g = body.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index.array, sk = body.skeleton;
  const hi = sk.bones.findIndex(b => b.name === 'head'), head = sk.bones[hi], jaw = new T.Bone(); jaw.name = 'jaw'; jaw.position.copy(head.worldToLocal(HINGE.clone())); head.add(jaw); jaw.updateMatrixWorld(true);
  // weld UV seams, face only
  const at = new Int32Array(p.count).fill(-1), pts = [], near = [], key = new Map();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z < 30 || y < 240 || y > 350 || Math.abs(x) > 60) continue; const k = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`; let j = key.get(k); if (j === undefined) { j = pts.length; key.set(k, j); pts.push(V(x, y, z)); near.push(new Set()); } at[i] = j; }
  for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = at[ix[i + e]], b = at[ix[i + (e + 1) % 3]]; if (a >= 0 && b >= 0 && a !== b) { near[a].add(b); near[b].add(a); } }
  // The teeth interlock, so height cannot split them: compare surface distance to the upper and the lower lip instead.
  const pick = f => pts.map((q, i) => f(q) ? i : -1).filter(i => i >= 0), up = geodesic(pts, near, pick(q => q.y > 322 && q.z > 55)), lo = geodesic(pts, near, pick(q => q.y < 296 && q.z > 66));
  const w = pts.map((q, i) => { const s = up[i] + lo[i]; return Number.isFinite(s) && s > 0 ? smooth(.3, .7, up[i] / s) * smooth(46, 66, q.z) : 0; });
  const I = new Uint8Array(p.count * 4), W = new Float32Array(p.count * 4), J = sk.bones.length;
  for (let i = 0; i < p.count; i++) {
    const k = at[i] < 0 ? 0 : w[at[i]]; let l = []; for (let j = 0; j < 4; j++) l.push([si.getComponent(i, j), sw.getComponent(i, j) * (1 - k)]);
    if (k > 0) { l.push([J, k]); l = l.sort((a, b) => b[1] - a[1]).slice(0, 4); } const s = l.reduce((a, b) => a + b[1], 0) || 1; l.forEach(([b, v], j) => { I[i * 4 + j] = b; W[i * 4 + j] = v / s; });
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4));
  const inv = new T.Matrix4().makeTranslation(-jaw.position.x, -jaw.position.y, -jaw.position.z).multiply(sk.boneInverses[hi]);
  body.bind(new T.Skeleton([...sk.bones, jaw], [...sk.boneInverses, inv]), body.bindMatrix);
}
