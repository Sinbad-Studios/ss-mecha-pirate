// On-screen controls for phones and tablets: left thumb flies, right thumb looks and fights.
import { ABIL } from './abilities.js';
import { angDiff, clamp } from './util.js';
const $ = id => document.getElementById(id), REACH = 52, LOOK = .0062;
const ICON = {
  fire: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6"/><circle cx="12" cy="12" r="5"/>',
  cut: '<path d="M20 3C13 5 7 10 5 16l3 3c6-2 11-8 12-16zM4 15l5 5M3 21l3-3"/>',
  nos: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7"/>', roll: '<path d="M4 12a8 8 0 1 1 3 6.2M4 20v-5h5"/>',
  missile: '<path d="M12 2c3 3 4 6 4 10v5H8v-5c0-4 1-7 4-10zM8 14l-3 4h3M16 14l3 4h-3M12 19v3"/>',
  grapple: '<path d="M12 8v13M5 13c0 5 3 8 7 8s7-3 7-8M3 15l2-3 3 2M21 15l-2-3-3 2"/><circle cx="12" cy="5" r="2.5"/>',
  broadside: '<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><circle cx="12" cy="16" r="3"/>',
  bind: '<rect x="2" y="9" width="10" height="6" rx="3"/><rect x="12" y="9" width="10" height="6" rx="3"/><path d="M9 12h6"/>',
  mirror: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z"/><path d="M8 13l7-7"/>',
  flag: '<path d="M5 22V3h14l-3 5 3 5H5"/>', pause: '<path d="M8 5v14M16 5v14"/>',
};
const NAMES = { fire: 'Fire', nos: 'Boost', roll: 'Roll', missile: 'Missiles', grapple: 'Grapple', broadside: 'Broadside', bind: 'Chain Bind', mirror: 'Mirror Tide', flag: 'Black Flag', pause: 'Pause' };
const DRAG = new Set(['fire', 'missile', 'nos']); // these also aim when the thumb slides
export class Touch {
  constructor(g) {
    this.g = g; this.at = new Map(); this.held = {}; this.hits = new Set(); this.lx = this.ly = this.mx = this.my = 0; this.quiet = 9; this.cache = {};
    document.body.classList.add('touch'); const el = this.el = document.createElement('div'); el.id = 'touch';
    el.innerHTML = '<div id="stick"><i></i></div>' + Object.entries(NAMES).map(([k, n]) => `<div class="tb" id="t-${k}" data-k="${k}" role="button" aria-label="${n}"><svg viewBox="0 0 24 24">${ICON[k]}</svg><b></b><span>${n}</span></div>`).join('');
    document.body.append(el); this.stick = $('stick'); this.nub = this.stick.firstChild;
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => this.up(e));
    for (const n of ['touchstart', 'touchmove', 'contextmenu']) el.addEventListener(n, e => e.preventDefault(), { passive: false });
    const halt = () => { this.clear(); if (g.state === 'fight') g.pause(true); }; document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
    const mq = matchMedia('(orientation: portrait)'), turn = () => { if (mq.matches) halt(); }; mq.addEventListener('change', turn);
  }
  clear() { this.at.clear(); this.held = {}; this.hits.clear(); this.lx = this.ly = this.mx = this.my = 0; this.rest(); this.el.querySelectorAll('.on').forEach(b => b.classList.remove('on')); }
  rest() { this.stick.classList.remove('on'); this.stick.style.left = this.stick.style.top = this.nub.style.transform = ''; }
  down(e) {
    e.preventDefault(); const b = e.target.closest('.tb'), k = b?.dataset.k; try { this.el.setPointerCapture(e.pointerId); } catch { }
    if (k === 'pause') { this.clear(); this.g.pause(true); return; }
    const t = { x: e.clientX, y: e.clientY, k, b }; if (k) { b.classList.add('on'); this.held[k] = (this.held[k] || 0) + 1; this.hits.add(k); navigator.vibrate?.(8); }
    else if (e.clientX < innerWidth * .42 && ![...this.at.values()].some(q => q.stick)) { t.stick = true; const m = REACH + 14; t.x = clamp(e.clientX, m, innerWidth); t.y = clamp(e.clientY, m, innerHeight - m); this.stick.classList.add('on'); this.stick.style.left = t.x + 'px'; this.stick.style.top = t.y + 'px'; }
    this.at.set(e.pointerId, t); if (t.stick) this.move(e);
  }
  move(e) {
    const t = this.at.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (t.stick) { const L = Math.hypot(dx, dy), k = Math.min(1, L / REACH), f = k < .14 ? 0 : (k - .14) / .86; this.mx = L ? dx / L * f : 0; this.my = L ? -dy / L * f : 0; this.nub.style.transform = `translate(${L ? dx / L * k * REACH : 0}px,${L ? dy / L * k * REACH : 0}px)`; }
    else if (!t.k || DRAG.has(t.k)) { this.lx += dx; this.ly += dy; t.x = e.clientX; t.y = e.clientY; if (Math.hypot(dx, dy) > .6) this.quiet = 0; }
  }
  up(e) { const t = this.at.get(e.pointerId); if (!t) return; this.at.delete(e.pointerId); if (t.stick) { this.mx = this.my = 0; this.rest(); } if (t.k) { this.held[t.k] = Math.max(0, (this.held[t.k] || 0) - 1); if (!this.held[t.k]) t.b.classList.remove('on'); } }
  /** Merge thumbs into the frame's input. */
  poll(a, dt) {
    const g = this.g, p = g.pl, H = k => this.hits.has(k), D = k => this.held[k] > 0 || H(k), s = LOOK * g.inp.sens; this.quiet += dt;
    if (this.mx || this.my) { a.mx = this.mx; a.my = this.my; } a.lx += this.lx * s; a.ly += this.ly * s; this.lx = this.ly = 0;
    if (D('fire')) { a.fire = true; if (H('fire')) a.fireHit = true; if (g.ab?.rage > 0 || (g.titan && !p.attached && g.titan.dist(p.pos) < 24)) a.slash = true; }
    if (D('nos')) a.nos = true; if (H('nos')) a.nosHit = true; if (D('missile')) a.missile = true; if (H('grapple')) a.grapple = true; for (const k of ['broadside', 'bind', 'mirror', 'flag']) if (H(k)) a[k] = true;
    if (H('roll')) { if (Math.abs(a.mx) > .2) this.side = Math.sign(a.mx); else this.side = -(this.side || -1); a.dodge = this.side; } this.hits.clear();
  }
  /** Ease the view onto the target nearest the reticle whenever the look thumb is still. */
  assist(raw) {
    const g = this.g, p = g.pl, t = g.titan; if (p.attached || g.inp.pad || this.quiet < .22 || g.foc) return; const c = g.eng.camera.position; let best = null, bs = this.held.fire ? .7 : .26; /* narrow when not firing, so looking up to climb is never fought */
    for (const n of t.stag > 0 ? t.wounds : t.nodes) { if (n.alive === false) continue; const x = n.w.x - c.x, y = n.w.y - c.y, z = n.w.z - c.z, yaw = angDiff(p.yaw, Math.atan2(x, z)), pit = Math.atan2(y, Math.hypot(x, z)) - p.pitch, s = Math.hypot(yaw, pit); if (s < bs) { bs = s; best = [yaw, pit]; } }
    if (best) { const k = 1 - Math.exp(-(this.held.fire ? 3.4 : 1.3) * raw); p.yaw += best[0] * k; p.pitch += best[1] * k; }
  }
  set(k, c, v) { const id = k + c; if (this.cache[id] === v) return; this.cache[id] = v; const b = $('t-' + k); if (c === 't') b.children[1].textContent = v; else if (c[0] === '.') b.classList.toggle(c.slice(1), v); else b.style.setProperty(c, v); }
  draw() {
    const g = this.g, p = g.pl, ab = g.ab; for (const k of ['broadside', 'bind', 'mirror']) { const c = ab.cd[k]; this.set(k, '--v', (c / ABIL[k].cd).toFixed(2)); this.set(k, 't', c > 0 ? String(Math.ceil(c)) : ''); this.set(k, '.off', c > 0); }
    const rage = ab.rage > 0, full = ab.ult >= 100; this.set('flag', '--v', rage ? '0' : (1 - ab.ult / 100).toFixed(2)); this.set('flag', '.hot', full || rage); this.set('flag', '.off', !full && !rage); this.set('flag', 't', rage ? String(Math.ceil(ab.rage)) : full ? '' : Math.floor(ab.ult) + '%');
    this.set('nos', '--v', (1 - p.nos / 100).toFixed(2)); this.set('nos', '.off', !!p.nosLock); this.set('missile', '--v', (1 - p.mis / 8).toFixed(2)); this.set('missile', 't', String(g.locks.length || Math.floor(p.mis))); this.set('missile', '.hot', g.locks.length > 0); this.set('grapple', '.hot', !!g.gt && !p.attached); this.set('roll', '--v', (clamp(p.dcd / .85)).toFixed(2)); this.set('roll', '.hot', p.attached && p.zap > 0);
    const cut = !!p.attached; if (this.cut !== cut) { this.cut = cut; $('t-fire').firstChild.innerHTML = ICON[cut ? 'cut' : 'fire']; $('t-fire').lastChild.textContent = cut ? 'Cut' : 'Fire'; }
  }
}
