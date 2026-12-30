// Synthesised, except the titan's arm hit and the cutlass hit (assets/audio/*.m4a), which load when sound starts.
import { clamp } from './util.js';
export class Audio {
  constructor(cam) { this.cam = cam; this.vol = +(localStorage.mp_vol ?? .8); this.last = {}; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nz = n; const br = this.br = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), e = br.getChannelData(0); for (let i = 0; i < e.length; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; e[i] = b * 3.5; }
    for (const [k, f] of [['arm', 'arm-hit'], ['cut', 'sword-hit'], ['siren', 'alarm']]) fetch(`assets/audio/${f}.m4a`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => c.decodeAudioData(b)).then(b => { this[k] = b; }).catch(e => console.warn('sound', f, e));
    this.master = c.createGain(); this.master.gain.value = this.vol; const k = c.createDynamicsCompressor(); k.threshold.value = -13; k.ratio.value = 3.5; k.attack.value = .022; k.release.value = .2; const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .09; this.master.connect(k).connect(lim).connect(c.destination);
    this.bed = c.createGain(); this.bed.connect(this.master); // music, wind, engine and rotors: `duck` pulls these down under a heavy blow
    const ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate); for (let q = 0; q < 2; q++) { const a = ir.getChannelData(q); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3.2; } this.rv = c.createConvolver(); this.rv.buffer = ir; const rg = c.createGain(); rg.gain.value = .32; this.rv.connect(rg).connect(this.master);
    const loop = (buf, type, f, g) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; const a = c.createGain(); a.gain.value = g; s.connect(l).connect(a).connect(this.bed); s.start(); return { l, a }; };
    { const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain(); s.buffer = this.br; s.loop = true; l.frequency.value = 520; g.gain.value = .45; o.type = 'sawtooth'; o.frequency.value = 12.5; og.gain.value = .5; this.rot = c.createGain(); this.rot.gain.value = 0; o.connect(og).connect(g.gain); s.connect(l).connect(g).connect(this.rot).connect(this.bed); s.start(); o.start(); }
    this.wind = loop(this.nz, 'bandpass', 420, .02); this.eng = loop(this.br, 'lowpass', 260, .12); this.rum = loop(this.br, 'lowpass', 90, .22); this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 58; const hf = this.hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; const hg = this.hg = c.createGain(); hg.gain.value = .03; this.hum.connect(hf).connect(hg).connect(this.bed); this.hum.start(); this.music();
  }
  setVol(v) { this.vol = v; localStorage.mp_vol = v; if (this.master) this.master.gain.value = v; }
  music() {
    const c = this.c, g = this.mg = c.createGain(); g.gain.value = 0; g.connect(this.bed); g.connect(this.rv); this.beat = 0; this.nt = c.currentTime + .1; this.inten = 0; const roots = [36.7, 36.7, 43.65, 34.65]; // D drone, F, C#
    this.mt = setInterval(() => { if (c.state !== 'running') return; while (this.nt < c.currentTime + .25) { const s = 60 / 92 / 2, b = this.beat++, t = this.nt; this.nt += s; if (this.inten <= 0) continue; const r = roots[(b >> 5) % 4]; if (b % 32 === 0) for (const [m, a] of [[1, .10], [1.5, .05], [2, .045], [2.378, .03]]) this.tone(r * m * 2, s * 34, a, 'sawtooth', t, 420, g, 1.2); if (b % 8 === 0 || b % 8 === 3 || (b % 16 === 14)) this.taiko(t, .55 * this.inten); if (this.inten > .6 && b % 2) this.taiko(t, .16, 150); if (this.inten > .6 && b % 4 !== 3) this.tone(r * [4, 4, 4.756, 4, 6, 5.34, 4.756, 4][b % 8], .16, .045, 'sawtooth', t, 1100, g, .01); } }, 60);
  }
  taiko(t, a, f = 82) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .45, t + .22); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(this.mg); o.start(t); o.stop(t + .55); }
  tone(f, d, a, type = 'sine', t = this.c.currentTime, lp = 8000, out = this.master, at = .005, f2) { const c = this.c, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); l.frequency.value = lp; o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(a, t + at); g.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(l).connect(g).connect(out); o.start(t); o.stop(t + d + .05); }
  noise(d, a, f, f2, type = 'lowpass', q = .7, rev = 0, buf = this.nz, at = .004, t = this.c.currentTime) { const c = this.c, s = c.createBufferSource(); s.buffer = buf; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(a, t + at); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(l).connect(g); g.connect(this.master); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rv); } s.start(t, Math.random() * 2); s.stop(t + d + .05); }
  at(p, ref = 260) { return p ? clamp(ref / (ref + p.distanceTo(this.cam.position)), .05, 1) : 1; }
  ok(k, ms) { if (!this.c) return false; const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true; }
  cannon() { if (!this.ok('c', 50)) return; const r = .92 + Math.random() * .16; this.noise(.12, .4, 2600 * r, 260, 'lowpass', .8, .25); this.noise(.22, .6, 700 * r, 90, 'lowpass', .8, .2, this.br, .002); this.thud(.42, 44 * r, .16); }
  /** Weight under a blow: a kick falling to `f` Hz, and the same an octave and a bit up, rough enough for phone speakers to carry. */
  thud(a, f = 34, d = .5, t = this.c.currentTime) { this.tone(f * 3.4, d, a, 'sine', t, 400, undefined, .003, f); this.tone(f * 5, d * .45, a * .42, 'square', t, 480, undefined, .002, f * 1.7); }
  /** Pull music, wind and engine down to `to` for `d` seconds so a blow stands alone. */
  duck(to, d) { const g = this.bed.gain, t = this.c.currentTime; if (t < (this.dk || 0) && to >= this.dt) return; this.dk = t + d; this.dt = to; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .012); g.setTargetAtTime(1, t + d, .28); }
  /** `n` rockets leaving the racks 50 ms apart: each a kick, a punch that small speakers can carry, and a burning motor; under them one long low roar. */
  missile(n = 1) {
    if (!this.ok('m', 40)) return; const t0 = this.c.currentTime, a = .95 / Math.sqrt(n);
    for (let i = 0; i < n; i++) { const t = t0 + i * .05, r = .92 + Math.random() * .16; this.tone(125 * r, .42, 1.1 * a, 'sine', t, 400, undefined, .003, 36); this.tone(170 * r, .2, .5 * a, 'square', t, 520, undefined, .002, 55); this.noise(.09, .55 * a, 1900, 260, 'lowpass', .8, .15, this.nz, .002, t); this.noise(.85, 1.1 * a, 850 * r, 110, 'lowpass', .9, .35, this.br, .012, t); }
    this.tone(52, .9 + n * .05, .55, 'sine', t0, 200, undefined, .01, 30); this.noise(1.3 + n * .05, .8, 420, 60, 'lowpass', .7, .5, this.br, .03);
  }
  /** A cannon shell striking the titan: a heavy thud in stone and flesh with a crack on top, or, on the ward, a dull thump with a burst of static. Never the same twice, as it repeats ten times a second. */
  /** Two whoops of the siren (0.64 s), cut from the middle of the clip. The game asks again for as long as the armour is low. */
  alarm() { if (!this.c || !this.siren) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), v = .3; s.buffer = this.siren; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.setValueAtTime(v, t + .63); g.gain.linearRampToValueAtTime(0, t + .65); s.connect(g).connect(this.master); s.start(t, .32, .66); }
  /** Critical cut: the blade goes in deep. */
  crit() { if (!this.c) return; const t = this.c.currentTime; this.thud(1.2, 26, .9); this.steel(.5, t, .9, .62); this.noise(.9, 1.5, 1300, 50, 'lowpass', .8, .5, this.br, .002); this.duck(.35, .4); }
  /** One running step of an 18 m mech: weight, then plates knocking. */
  /** A helicopter's door gun: low and distant. */
  doorgun(p) { if (!this.ok('dg', 50)) return; const k = this.at(p, 200), r = .92 + Math.random() * .16; this.noise(.12, .3 * k, 900 * r, 90, 'lowpass', .8, .3, this.br, .002); this.thud(.16 * k, 40 * r, .1); }
  tread(k) { if (!this.ok('td', 90)) return; const r = .9 + Math.random() * .2; this.thud(.34 * k, 38 * r, .2); this.noise(.13, .34 * k, 620 * r, 90, 'lowpass', .8, .15, this.br, .002); this.noise(.05, .08 * k, 2100 * r, 900, 'bandpass', 2.4, .1); }
  /** Repair crate: a clamp locking on, then a rising hiss. */
  repair() { if (!this.c) return; const t = this.c.currentTime; this.thud(.7, 44, .3); this.noise(.12, .6, 1500, 200, 'lowpass', .9, .2); this.noise(.7, .5, 320, 3200, 'bandpass', 1.1, .4, this.nz, .12, t + .08); this.tone(98, .8, .3, 'sawtooth', t + .08, 700, this.rv, .15, 196); }
  geiger() { if (!this.c || !this.ok('gg', 25)) return; this.noise(.014, .16 + Math.random() * .12, 3800, 2200, 'bandpass', 1.6, 0, this.nz, .001); }
  hit(ward) {
    if (!this.ok('h', 55)) return; const R = (x, y) => x + Math.random() * (y - x), r = R(.8, 1.2), a = R(.75, 1);
    if (ward) { this.thud(.42 * a, 40 * r, .26); this.noise(.24, .8 * a, 800 * r, 160, 'lowpass', 1.1, .3, this.br, .002); this.noise(.07, .1 * a, 2600 * r, 900, 'bandpass', .7, .25); return; }
    this.thud(.62 * a, 34 * r, .3); this.noise(.34, 1.3 * a, 620 * r, 110, 'lowpass', .8, .2, this.br, .002);
    this.noise(.045, .3 * a, 2300 * r, 500, 'lowpass', .7, .15, this.nz, .001); if (Math.random() < .35) this.noise(R(.1, .22), .12 * a, 1100 * r, 380, 'bandpass', 1.2, .2, this.nz, .02);
  }
  /** A rocket or an ability locking into place: a low mechanical clunk. */
  lock() { if (!this.ok('l', 40)) return; this.tone(165, .08, .3, 'square', undefined, 620, undefined, .002, 85); this.noise(.035, .16, 1300, 400, 'lowpass', .9); }
  ui() { if (this.ok('u', 40)) this.tone(520, .09, .08, 'triangle', undefined, 3000, undefined, .002, 780); }
  boom(p, k = 1) { if (!this.ok('b', 70)) return; const a = this.at(p, 420) * k; this.noise(2, 1.5 * a, 900, 45, 'lowpass', .7, .6, this.br); this.noise(.12, .5 * a, 2400, 300); this.thud(.85 * a, 28, .8); if (a > .6) this.duck(.55, .25); }
  /** One footstep of an 800 m animal: the ground cracks, drops, then rolls on for seconds. Carries across the whole island. */
  stomp(p, k = 1) { if (!this.ok('s', 100)) return; const a = this.at(p, 1100) * k, t = this.c.currentTime; this.thud(1.15 * a, 24, 1.3); this.tone(41, 1.7, .6 * a, 'sine', t + .05, 160, undefined, .03, 21); this.noise(.16, .5 * a, 1500, 160, 'lowpass', .8, .4); this.noise(3, 1.7 * a, 420, 36, 'lowpass', .7, .8, this.br, .006); this.noise(1.6, .5 * a, 900, 240, 'lowpass', .6, .5, this.br, .3, t + .18); this.duck(1 - .6 * Math.min(1, a), .4); }
  slam(p) { if (!this.ok('sl', 100)) return; this.last.s = 0; const a = this.at(p, 1300), t = this.c.currentTime; this.stomp(p, 1.25); this.thud(.9 * a, 21, 1.8, t + .09); this.noise(4.6, 1.6 * a, 750, 28, 'lowpass', .7, 1, this.br); this.duck(.22, .9); }
  collapse(p) { if (!this.ok('co', 250)) return; const a = this.at(p, 480), t = this.c.currentTime; this.noise(5, 1.4 * a, 620, 50, 'lowpass', .6, .6, this.br, .2); this.thud(.6 * a, 30, .9); for (let i = 1; i < 5; i++) { const u = t + i * .34 + Math.random() * .2; this.thud(.38 * a, 32 + Math.random() * 14, .45, u); this.noise(.3, .4 * a, 1300, 200, 'lowpass', .8, .3, this.nz, .004, u); } }
  /** Struck steel: a noise burst rung through a few narrow, unrelated bands, which sounds like a real blade where pure tones sound like a toy. */
  steel(a, t, d = .6, r = 1) { for (const [f, g] of [[640, 1], [1130, .9], [1790, .6], [2870, .35]]) this.noise(d * (1.1 - f / 5000), a * g * 5, f * r, f * r * .985, 'bandpass', 34, .5, this.nz, .001, t); }
  /** The cutlass, longer than a bus. A swing: weight, then air torn downwards in pitch. A hit is the recorded cut over a deep thud and rumble (until it has loaded: a synthesised crack and grind). */
  slash(hit) {
    if (!this.ok('sw', 60)) return; const t = this.c.currentTime, R = (x, y) => x + Math.random() * (y - x), r = R(.88, 1.12), a = hit ? .55 : .75;
    this.noise(.42, 2.6 * a, 520 * r, 70, 'lowpass', .8, .25, this.br, .05); this.noise(.3, .85 * a, 1500 * r, 260, 'bandpass', .5, .2, this.nz, .045); this.thud(.5 * a, 38 * r, .34, t + .03); this.steel(.1 * a, t + .05, .5, r);
    if (!hit) return; const u = t + .02; this.duck(.35, .35);
    this.thud(1.25, 27 * r, .8, u); this.noise(1.7, 1.2, 380, 40, 'lowpass', .7, .8, this.br, .02, u + .04);
    if (this.cut) { const c = this.c, s = c.createBufferSource(), g = c.createGain(), w = c.createGain(); s.buffer = this.cut; s.playbackRate.value = R(.8, .94); g.gain.value = 1.35; w.gain.value = .35; s.connect(g).connect(this.master); g.connect(w).connect(this.rv); s.start(t); return; }
    this.noise(.06, 1.3, 4200, 700, 'lowpass', .7, .3, this.nz, .001, u); this.steel(.2, u, .7, r * .8);
    for (let i = 0; i < 9; i++) this.noise(R(.04, .09), R(.7, 1.3) * (1 - i * .07), R(500, 1500), R(180, 320), 'lowpass', 1.6, .2, this.nz, .002, u + .03 + i * .034 + R(0, .014)); // teeth of the grind
    this.noise(.5, 1.9, 900 * r, 90, 'lowpass', .9, .4, this.br, .004, u);
  }
  whoosh(p, d) { if (!this.c) return; const a = this.at(p, 800); this.noise(d, 2 * a, 60, 340, 'bandpass', .7, .7, this.br, d * .5); this.noise(d, .28 * a, 180, 900, 'bandpass', .8, .5, this.nz, d * .55); this.tone(30, d, .5 * a, 'sine', undefined, 160, undefined, d * .5, 58); this.duck(.6, d * .7); }
  grapple() { if (!this.c) return; this.thud(.55, 48, .22); this.noise(.35, .4, 2600, 400, 'bandpass', 1.2, .2); this.noise(.3, .6, 700, 120, 'lowpass', .8, .2, this.br, .003); }
  clank() { if (!this.c) return; for (const f of [146, 233, 412, 688]) this.tone(f, .55, .09, 'triangle', undefined, 2600, this.rv); this.thud(.75, 40, .32); this.noise(.16, .7, 1700, 160); this.noise(.4, .7, 600, 80, 'lowpass', .8, .3, this.br, .002); }
  nos() { if (!this.ok('nos', 120)) return; this.noise(.9, .7, 220, 2400, 'bandpass', .7, .5, this.nz, .03); this.tone(48, .8, .55, 'sawtooth', undefined, 420, undefined, .01, 120); this.thud(.8, 34, .5); this.noise(1, 1, 600, 90, 'lowpass', .8, .3, this.br, .01); }
  broadside() { if (!this.ok('bs', 40)) return; const r = .9 + Math.random() * .2; this.noise(.8, 1.7, 1100 * r, 55, 'lowpass', .8, .6, this.br); this.noise(.1, .5, 3000 * r, 400); this.thud(.8, 30 * r, .4); this.duck(.55, .2); }
  mirror() { if (!this.c) return; for (const [f, d] of [[392, 0], [588, .05], [784, .1]]) this.tone(f, 1.1, .08, 'triangle', this.c.currentTime + d, 5000, this.rv, .03); this.noise(.6, .2, 900, 5000, 'bandpass', 2, .5); }
  reflect() { if (!this.ok('rf', 50)) return; this.tone(1200, .3, .1, 'triangle', undefined, 7000, this.rv, .002, 2300); this.noise(.12, .3, 5000, 1200, 'bandpass', 2, .4); }
  deny() { if (this.ok('dn', 150)) this.tone(170, .14, .1, 'square', undefined, 700, undefined, .002, 120); }
  dodge() { if (this.c) { this.noise(.45, .4, 320, 1700, 'bandpass', .8, .2); this.noise(.4, .7, 420, 90, 'lowpass', .8, .1, this.br, .02); } }
  /** The shield taking a hit, giving out, and coming back. */
  shield() { if (!this.ok('sh', 160)) return false; this.tone(520, .28, .22, 'triangle', undefined, 5000, this.rv, .002, 210); this.noise(.16, .5, 3600, 700, 'bandpass', 1.6, .3); this.thud(.5, 40, .25); return true; }
  shieldDown() { if (!this.c) return; this.tone(900, .55, .3, 'sawtooth', undefined, 3200, this.rv, .002, 70); this.noise(.5, 1, 6000, 400, 'bandpass', 1.2, .5); this.thud(.9, 34, .4); }
  shieldUp() { if (!this.c) return; const t = this.c.currentTime; this.tone(260, .6, .16, 'triangle', t, 4000, this.rv, .08, 780); this.tone(1040, .4, .08, 'sine', t + .3, 7000, this.rv, .02); }
  hurt() { if (!this.ok('hu', 160)) return; this.thud(1, 34, .5); this.noise(.5, 1.4, 900, 70, 'lowpass', .8, .4, this.br, .002); this.noise(.14, .6, 2000, 240); this.duck(.35, .35); }
  charge(p, d) { if (!this.c) return; const a = this.at(p, 700); this.tone(60, d, .3 * a, 'sawtooth', undefined, 900, this.rv, d * .8, 420); this.noise(d, .4 * a, 200, 3200, 'bandpass', 2, .6, this.nz, d * .8); }
  beam(p, d) { if (!this.c) return; const a = this.at(p, 700); this.noise(d + .6, 1.1 * a, 1500, 700, 'lowpass', 1, .8, this.br, .05); this.tone(88, d + .3, .4 * a, 'sawtooth', undefined, 700, undefined, .03, 74); this.tone(131, d + .3, .16 * a, 'square', undefined, 900, this.rv, .03, 112); }
  /** The ward bursting: a deep blast with an electric tail falling away under it. */
  wardBlast() { if (!this.c) return; this.thud(1.2, 22, 1.7); this.noise(2.6, 1.7, 1900, 45, 'lowpass', .8, .7, this.br); this.noise(1.5, .5, 5200, 260, 'bandpass', 1.1, .8, this.nz, .01); this.tone(150, 1.9, .3, 'sawtooth', undefined, 900, this.rv, .01, 26); }
  shatter() { if (!this.c) return; for (let i = 0; i < 9; i++)this.tone(900 + Math.random() * 3600, .5 + Math.random() * .6, .05, 'triangle', this.c.currentTime + Math.random() * .16, 9000, this.rv); this.noise(.6, .5, 6000, 500, 'highpass', .7, .5); this.boom(null, .7); }
  roar(p, big = 1) {
    if (!this.ok('r', 700)) return; const c = this.c, t = c.currentTime, d = 3.4 * big, a = this.at(p, 1300) * .85; this.tone(27, d, .75 * a, 'sine', t, 140, undefined, .3, 22); this.tone(54, d * .9, .3 * a, 'square', t, 210, undefined, .3, 34); this.noise(d, 1.3 * a, 130, 60, 'lowpass', .8, .6, this.br, .3); this.duck(.35, d * .6); const out = c.createGain(); out.gain.setValueAtTime(.0001, t); out.gain.linearRampToValueAtTime(a, t + .25); out.gain.setValueAtTime(a, t + d * .5); out.gain.exponentialRampToValueAtTime(.001, t + d); const ws = c.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 5); } ws.curve = cv; const F = [260, 620, 1250].map((f, i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 2.4; b.frequency.setValueAtTime(f * .8, t); b.frequency.linearRampToValueAtTime(f * 1.35, t + d * .3); b.frequency.linearRampToValueAtTime(f * .6, t + d); const g = c.createGain(); g.gain.value = [1.2, .7, .3][i]; ws.connect(b).connect(g).connect(out); return b; }); out.connect(this.master); out.connect(this.rv);
    for (const [f, m] of [[46, 11], [69, 17], [31, 7]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .8, t); o.frequency.linearRampToValueAtTime(f * 1.7, t + d * .25); o.frequency.exponentialRampToValueAtTime(f * .55, t + d); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = m * 2.3; lg.gain.value = f * .5; l.connect(lg).connect(o.frequency); const g = c.createGain(); g.gain.value = .3; o.connect(g).connect(ws); o.start(t); l.start(t); o.stop(t + d); l.stop(t + d); } const s = c.createBufferSource(); s.buffer = this.br; s.loop = true; const sg = c.createGain(); sg.gain.value = .5; s.connect(sg).connect(ws); s.start(t); s.stop(t + d);
  }
  /** A titan's arm landing: explosion and body impact in one recording. `k` below 1 (buildings, helicopters) is quieter, higher and shorter. */
  crush(p, k = 1) {
    if (!this.arm) return this.crash(p, k); const full = k >= 1; if (!this.ok(full ? 'cr' : 'cr2', full ? 90 : 260)) return;
    const c = this.c, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), a = this.at(p, 520) * (full ? 1.4 : .8 * k + .15); if (full) { this.thud(1.1, 24, 1.1); this.duck(.12, 1); } else this.thud(.5 * a, 30, .6); s.buffer = this.arm; s.playbackRate.value = (full ? .94 : 1.12) + Math.random() * .12;
    g.gain.setValueAtTime(a, t); if (!full) { g.gain.setValueAtTime(a, t + .5); g.gain.exponentialRampToValueAtTime(.001, t + 1.9); } s.connect(g).connect(this.master); s.start(t); if (!full) s.stop(t + 1.95);
  }
  /** Synthesised stand-in for `crush` until the recording has loaded, as a car crash: a crack, sheet metal folding, a tyre-like screech, then glass and loose parts raining down. */
  crash(p, k = 1) {
    if (!this.ok('cr', 90)) return; const c = this.c, t0 = c.currentTime, a = this.at(p, 520) * (.7 + .8 * k), R = (x, y) => x + Math.random() * (y - x);
    const hit = (t, d, g0, f, q, type = 'bandpass', wet = .25) => { const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nz; l.type = type; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(f * .55, t + d); l.Q.value = q; g.gain.setValueAtTime(g0 * a, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(l).connect(g); g.connect(this.master); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rv); } s.start(t, Math.random() * 2); s.stop(t + d + .02); };
    hit(t0, .07, 1.5, 1800, .4, 'highpass'); hit(t0, .2, 1.5, 1300, .7); hit(t0, .34, 3.2, 420, .9); hit(t0 + .09, .3, 2.2, 300, 1.1); this.tone(150, .14, .35 * a, 'square', t0, 900, undefined, .002, 80); // crack
    for (let i = 0; i < 18 * k + 5; i++) { const u = Math.random() ** 1.5; hit(t0 + .02 + u * .6, R(.03, .11), R(1.1, 2.6) * (1 - u * .6), R(650, 3600), R(3, 8)); } // panels crumpling
    for (const f of [337, 521, 793, 1187, 1741, 2590]) this.tone(f * R(.94, 1.06), R(.25, .7), .10 * a, 'square', t0 + R(0, .05), 6500, this.rv, .001, f * .82); // ringing sheet metal
    for (const f of [1450, 1530]) this.tone(f, .5, .045 * a, 'sawtooth', t0 + .06, 5200, undefined, .04, f * .5); // screech
    hit(t0 + .05, .95, .4, 6200, .5, 'highpass', .4); for (let i = 0; i < 22 * k; i++) this.tone(R(2800, 8200), R(.05, .2), R(.02, .05) * a, 'triangle', t0 + .08 + Math.random() ** 1.6 * 1.3, 12000, undefined, .001); // glass
    for (let i = 0; i < 6 * k; i++) { const t = t0 + .5 + Math.random() * 1.1; hit(t, .06, R(.3, .8), R(900, 2600), 7); this.tone(R(420, 1300), R(.1, .3), .05 * a, 'square', t, 4500, this.rv, .001); } // loose parts landing
  }
  /** Rotor beat of the nearest helicopter, d metres away. */
  chop(d) { if (this.rot) this.rot.gain.setTargetAtTime(.5 * clamp(1 - d / 520) ** 2, this.c.currentTime, .2); }
  frame(sp, boost, inten) { if (!this.c) return; const t = this.c.currentTime; this.wind.a.gain.setTargetAtTime(.012 + sp * .10, t, .15); this.wind.l.frequency.setTargetAtTime(300 + sp * 900, t, .15); this.eng.a.gain.setTargetAtTime(.10 + boost * .42, t, .08); this.eng.l.frequency.setTargetAtTime(220 + boost * 900, t, .1); this.hum.frequency.setTargetAtTime(52 + sp * 34 + boost * 22, t, .15); this.inten = inten; this.mg.gain.setTargetAtTime(inten > 0 ? .85 : 0, t, .8); }
}
