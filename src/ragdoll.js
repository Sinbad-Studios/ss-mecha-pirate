// The mech knocked limp: the body tumbles freely while the limbs swing as pendulums on limited joints, then the thrusters right it.
import * as T from '../lib/three.js';
import { V, clamp, rnd, smooth } from './util.js';
/** Per joint: parent whose swing adds to it, swing limits about x, and outward limits about z (mirrored for the right side). */
const J = { armL: [null, -3, 1.2, -.25, 2.3], armR: [null, -3, 1.2, -.25, 2.3], foreL: ['armL', -2.3, 0, 0, 0], foreR: ['armR', -2.3, 0, 0, 0], thighL: [null, -1.9, 1, -.2, .9], thighR: [null, -1.9, 1, -.2, .9], shinL: ['thighL', 0, 2.1, 0, 0], shinR: ['thighR', 0, 2.1, 0, 0] };
const SOFT = { hips: .35, torso: .55, head: .75 }, RIGHTING = .55;
const f = V(), u = V(), q1 = new T.Quaternion(), qi = new T.Quaternion(), e = new T.Euler();
export class Ragdoll {
  constructor(mech) { this.m = mech; this.on = false; this.k = 0; this.back = 0; this.w = V(); this.q = new T.Quaternion(); this.s = {}; for (const n of [...Object.keys(J), ...Object.keys(SOFT)]) this.s[n] = { x: 0, z: 0, vx: 0, vz: 0 }; }
  /** Struck along world direction `d` while facing `yaw`. */
  start(d, yaw, k = 1) {
    this.on = true; this.back = 0; this.q.copy(this.m.body.quaternion); u.copy(d).applyAxisAngle(T.Object3D.DEFAULT_UP, -yaw);
    this.w.set(u.z, 0, -u.x).multiplyScalar(6.4 * k).add(f.set(rnd(-1, 1), rnd(-3, 3), rnd(-1, 1))); // over in the direction of the blow, with some twist
    for (const n in this.s) { const s = this.s[n], r = this.m.n[n].rotation; s.x = r.x; s.z = r.z; s.vx = u.z * 5 + rnd(-6, 6); s.vz = -u.x * 5 + rnd(-6, 6); }
  }
  /** Struck again in passing (a wall): new spin, limbs jerk. */
  bump(n, yaw) { if (!this.on || this.back) return; u.copy(n).applyAxisAngle(T.Object3D.DEFAULT_UP, -yaw); this.w.multiplyScalar(-.4).add(f.set(u.z, rnd(-.6, .6), -u.x).multiplyScalar(4)); for (const k in this.s) { this.s[k].vx += rnd(-7, 7); this.s[k].vz += rnd(-5, 5); } }
  /** Thrusters catch: swing back into the flying pose. */
  end() { if (this.on && !this.back) this.back = 1e-6; }
  stop() { this.on = false; this.k = 0; this.back = 0; }
  /** Thruster output while limp: dead with sputters; a hard burst while righting. */
  thrust(x) { return !this.on ? x : this.back ? Math.max(x, 1.25 * (1 - this.back / RIGHTING)) : Math.random() < .14 ? rnd(.3, .8) : .02; }
  /** Laid over the pose the mech has just been given. */
  update(dt, vel, yaw) {
    if (!this.on) return; if (this.back) { this.back += dt; if (this.back >= RIGHTING) return this.stop(); } this.k = this.back ? 1 - smooth(0, RIGHTING, this.back) : 1; const b = this.m.body, n = this.m.n;
    const h = Math.min(dt, .05) / 3; for (let i = 0; i < 3; i++) {
      const L = this.w.length(); if (L > 1e-4) this.q.premultiply(q1.setFromAxisAngle(u.copy(this.w).divideScalar(L), L * h)); this.w.multiplyScalar(Math.exp(-(this.back ? 5 : .7) * h));
      f.copy(vel).multiplyScalar(-.5).applyAxisAngle(T.Object3D.DEFAULT_UP, -yaw); f.y -= 34; f.applyQuaternion(qi.copy(this.q).invert()); // air drag and weight, in the body's frame
      for (const k in J) {
        const [par, x0, x1, z0, z1] = J[k], s = this.s[k], sg = k.endsWith('L') ? 1 : -1, leg = k[0] === 't' || k[0] === 's', a = s.x + (par ? this.s[par].x : 0), c = L * L * (leg ? .5 : .35); // c: spin flings limbs outwards
        s.vx += ((Math.sin(a) * (f.y - (leg ? c : 0)) - Math.cos(a) * f.z) * .5 - s.vx * 2.2 + rnd(-30, 30)) * h; s.x += s.vx * h; if (s.x < x0 || s.x > x1) { s.x = clamp(s.x, x0, x1); s.vx *= -.35; }
        if (z1) { let o = s.z * sg, vo = s.vz * sg; vo += ((f.x * sg * Math.cos(o) + Math.sin(o) * f.y) * .5 + c * .6 - vo * 2.2 + rnd(-24, 24)) * h; o += vo * h; if (o < z0 || o > z1) { o = clamp(o, z0, z1); vo *= -.35; } s.z = o * sg; s.vz = vo * sg; } else s.z = 0;
      }
      for (const k in SOFT) { const s = this.s[k], m = SOFT[k]; for (const [p, v] of [['x', 'vx'], ['z', 'vz']]) { s[v] += (-s[p] * 45 - s[v] * 4) * h; s[p] += s[v] * h; if (Math.abs(s[p]) > m) { s[p] = clamp(s[p], -m, m); s[v] *= -.3; } } }
    }
    b.quaternion.slerp(this.q, this.k); for (const k in this.s) { const s = this.s[k]; n[k].quaternion.slerp(q1.setFromEuler(e.set(s.x, 0, s.z, 'YXZ')), this.k); }
  }
}
