// Exact line of sight against a skinned body. The mesh is split into small patches that each follow one bone;
// the ray is moved into each bone's rest space, so nothing has to be re-posed on the CPU.
import * as T from '../lib/three.js';
const _m = new T.Matrix4(), _o = new T.Vector3(), _d = new T.Vector3(), _e = new T.Vector3();
export class Sight {
  constructor(mesh, cell = 16) {
    this.mesh = mesh; const g = mesh.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index.array, bones = new Map();
    const main = v => { let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(v, j) > sw.getComponent(v, k)) k = j; return si.getComponent(v, k); };
    for (let i = 0; i < ix.length; i += 3) { const b = main(ix[i]), key = ((p.getX(ix[i]) / cell | 0) + 500) * 1e6 + ((p.getY(ix[i]) / cell | 0) + 500) * 1e3 + (p.getZ(ix[i]) / cell | 0) + 500; let B = bones.get(b); if (!B) bones.set(b, B = new Map()); let c = B.get(key); if (!c) B.set(key, c = []); for (let j = 0; j < 3; j++) c.push(p.getX(ix[i + j]), p.getY(ix[i + j]), p.getZ(ix[i + j])); }
    this.parts = [...bones].map(([b, B]) => { const cells = [...B.values()].map(t => this.ball(new Float32Array(t))); const all = this.ball(new Float32Array(cells.flatMap(c => [c.x, c.y, c.z]))); return { b, cells, x: all.x, y: all.y, z: all.z, r: all.r + Math.max(...cells.map(c => c.r)) }; });
  }
  ball(t) { let x = 0, y = 0, z = 0, r = 0; const n = t.length / 3; for (let i = 0; i < t.length; i += 3) { x += t[i]; y += t[i + 1]; z += t[i + 2]; } x /= n; y /= n; z /= n; for (let i = 0; i < t.length; i += 3) r = Math.max(r, Math.hypot(t[i] - x, t[i + 1] - y, t[i + 2] - z)); return { t, x, y, z, r }; }
  /** Does the body cross the straight line from a to b? */
  crosses(a, b) { return !!this.cast(a, b, true); }
  /** The first spot on the skin along the line from a to b, or null. `at` later tells where that spot has moved to. */
  hit(a, b) { return this.cast(a, b, false); }
  cast(a, b, any) {
    let best = 1, spot = null;
    for (const P of this.parts) {
      if (!this.pose(P.b)) continue; _m.invert(); _o.copy(a).applyMatrix4(_m); _d.copy(b).applyMatrix4(_m).sub(_o); const L = _d.length(); _d.divideScalar(L);
      if (!near(P, L * best)) continue; for (const c of P.cells) if (near(c, L * best)) { const k = meets(c.t, L * best); if (k) { if (any) return true; best = k / L; spot = { b: P.b, p: (spot?.p || new T.Vector3()).copy(_o).addScaledVector(_d, k) }; } }
    }
    return spot;
  }
  /** Where a spot from `hit` is now. False when that part has been cut off. */
  at(s, o) { if (!this.pose(s.b)) return false; o.copy(s.p).applyMatrix4(_m); return true; }
  pose(b) { const s = this.mesh.skeleton; _m.multiplyMatrices(s.bones[b].matrixWorld, s.boneInverses[b]).multiply(this.mesh.bindMatrix); return Math.abs(_m.determinant()) > 1e-6; }
}
function near(c, L) { _e.set(c.x - _o.x, c.y - _o.y, c.z - _o.z); const k = Math.max(0, Math.min(L, _e.dot(_d))); return _e.addScaledVector(_d, -k).lengthSq() < c.r * c.r; }
/** Distance to the nearest of these triangles within L, or 0. */
function meets(t, L) {
  let r = 0;
  const dx = _d.x, dy = _d.y, dz = _d.z;
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, vx = t[i + 6] - ax, vy = t[i + 7] - ay, vz = t[i + 8] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, D = ux * px + uy * py + uz * pz; if (Math.abs(D) < 1e-9) continue;
    const sx = _o.x - ax, sy = _o.y - ay, sz = _o.z - az, u = (sx * px + sy * py + sz * pz) / D; if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) continue;
    const k = (vx * qx + vy * qy + vz * qz) / D; if (k > 0 && k < L) L = r = k;
  }
  return r;
}
