// Keyboard + mouse (pointer lock, with drag fallback) + gamepad, flattened into one state object.
import { TOUCH } from './device.js';
export class Input {
  constructor(el) {
    this.k = new Set(); this.hit = new Set(); this.dx = this.dy = 0; this.mx = this.my = this.up = 0; this.sens = 1; this.pad = false; this.last = {}; this.locked = false; this.active = false; this.el = el;
    const code = e => 'KeyA KeyS KeyD KeyW KeyQ KeyE KeyF KeyC KeyR Space ShiftLeft Tab ControlLeft Digit1 Digit2 Digit3 Digit4'.split(' ').includes(e.code);
    addEventListener('keydown', e => { if (code(e) && this.active) e.preventDefault(); if (!e.repeat) { this.k.add(e.code); this.hit.add(e.code); } });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    el.addEventListener('mousedown', e => { if (this.active && !this.locked) this.lock(); this.k.add('M' + e.button); this.hit.add('M' + e.button); });
    addEventListener('mouseup', e => this.k.delete('M' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.locked || this.free) { this.dx += Math.max(-250, Math.min(250, e.movementX)); this.dy += Math.max(-250, Math.min(250, e.movementY)); } });
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === el; if (this.locked && !l && this.active) this.onunlock?.(); this.locked = l; });
    document.addEventListener('pointerlockerror', () => { this.free = true; });
  }
  lock() { if (TOUCH) return; try { const p = this.el.requestPointerLock?.(); p?.catch?.(() => { this.free = true; }); } catch { this.free = true; } }
  unlock() { this.locked = false; if (document.pointerLockElement) document.exitPointerLock(); }
  poll(dt) {
    const K = c => this.k.has(c), H = c => this.hit.has(c), a = { mx: (K('KeyD') ? 1 : 0) - (K('KeyA') ? 1 : 0), my: (K('KeyW') ? 1 : 0) - (K('KeyS') ? 1 : 0), up: (K('ShiftLeft') ? 1 : 0) - (K('KeyC') || K('ControlLeft') ? 1 : 0), nos: K('Space'), nosHit: H('Space'), broadside: H('Digit1'), bind: H('Digit2'), mirror: H('Digit3'), flag: H('Digit4'), dodge: (H('KeyE') ? 1 : 0) - (H('KeyQ') ? 1 : 0), fire: K('M0'), fireHit: H('M0'), missile: K('M2'), grapple: H('KeyR'), slash: H('KeyF'), focus: H('Tab'), pause: H('Escape'), skip: H('Space') || H('Enter') || H('M0'), lx: this.dx * .0021 * this.sens, ly: this.dy * .0021 * this.sens };
    if (this.dx || this.dy || this.hit.size) this.pad = false; this.dx = this.dy = 0; this.hit.clear();
    const g = navigator.getGamepads?.()?.find?.(x => x?.connected && x.mapping === 'standard');
    if (g) {
      const b = i => g.buttons[i]?.pressed, e = i => b(i) && !this.last[i], z = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, x = g.axes.map(z); if (x.some(v => v) || g.buttons.some(q => q.pressed)) this.pad = true;
      if (x[0] || x[1]) { a.mx = x[0]; a.my = -x[1]; } a.lx += x[2] * Math.abs(x[2]) * 2.7 * dt * this.sens; a.ly += x[3] * Math.abs(x[3]) * 1.9 * dt * this.sens;
      if (b(4)) a.up = 1; if (b(1)) a.up = -1; a.nos ||= b(0); a.nosHit ||= e(0); a.broadside ||= e(12); a.bind ||= e(15); a.mirror ||= e(14); a.flag ||= e(13); if (e(5)) a.dodge = a.mx < -.1 ? -1 : 1; a.fire ||= b(7); a.fireHit ||= e(7); a.missile ||= b(6); a.grapple ||= e(3); a.slash ||= e(2); a.focus ||= e(11); a.pause ||= e(9); a.skip ||= e(0);
      g.buttons.forEach((q, i) => this.last[i] = q.pressed);
    }
    this.touch?.poll(a, dt); return a;
  }
}
