/** A tyre shop: loosen the nuts, take the wheel off, fit the size on the ticket, and tighten in a star, each to the right torque. */
import { Station, clamp } from './station.js';
const SIZES = ['195/65 R15', '205/55 R16', '215/60 R16', '225/45 R17', '235/55 R18', '245/40 R18', '265/70 R17'], HUB = [0.1, 0.46, -0.22], BAND = [0.62, 0.82];
export class Wheel extends Station {
  constructor(cfg, o) { super({ n: 4, limit: 150, ...cfg }, o); this.i = -1; this.view = { eye: [0.05, 1.25, 2.3], at: [0.05, 0.28, -0.3], half: 1.68 }; this.next(); }
  next() { this.i++; const l = this.mix(SIZES).slice(0, 3); this.want = l[0]; this.rack = this.mix(l); this.step_ = 'loosen'; this.nuts = [0, 1, 2, 3, 4].map(() => ({ on: true, t: 1 })); this.size = null; this.q = 1; this.last = null; this.hold = null; this.wait = 0; this.beep('bell'); }
  step(dt) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) return this.next(); if (this.hold === null) return; const n = this.nuts[this.hold]; n.t = Math.min(1, n.t + dt * (0.5 + this.rank * 0.05)); if (n.t >= 1) this.set(this.hold);
  }
  /** A nut is let go: judge its torque, and whether it was next to the one before. */
  set(k) { const n = this.nuts[k], w = ((BAND[1] - BAND[0]) / 2) * this.strict, off = Math.abs(n.t - (BAND[0] + BAND[1]) / 2); this.hold = null; n.done = true; if (off > w) { this.q -= 0.12; this.say(n.t > BAND[1] ? 'Too tight' : 'Too loose', 0.2); this.beep('bad'); } else this.beep('scan'); if (this.last !== null && [1, 4].includes((k - this.last + 5) % 5)) { this.q -= 0.1; this.say('Work across the wheel, not around it', 0.2); } this.last = k;
    if (this.nuts.every((q) => q.done)) { if (this.size !== this.want) this.q -= 0.4; this.mark(clamp(this.q), this.size !== this.want ? 'That was the wrong tire' : this.q > 0.95 ? 'On straight and tight' : 'It will hold'); this.wait = 1.4; } }
  act(id, phase) {
    if (phase === 'up') { if (this.hold !== null) this.set(this.hold); return; } if (phase !== 'down' || this.wait > 0) return; const n = /^nut(\d)$/.exec(id), t = /^tire(\d)$/.exec(id);
    if (n) { const k = this.nuts[+n[1]]; if (this.step_ === 'loosen') { k.on = false; this.beep('tap'); if (this.nuts.every((q) => !q.on)) this.step_ = 'pull'; } else if (this.step_ === 'tighten' && !k.done) { k.on = true; k.t = 0; this.hold = +n[1]; this.beep('tap'); } return; }
    if (id === 'wheel') { if (this.step_ === 'pull') { this.step_ = 'fit'; this.beep('drop'); } else if (this.step_ === 'loosen') this.say('Loosen the nuts first'); return; } if (t) { if (this.step_ === 'fit') { this.size = this.rack[+t[1]]; this.step_ = 'tighten'; this.nuts.forEach((q) => { q.on = false; q.t = 0; }); this.beep('drop'); } else if (this.step_ !== 'tighten') this.say('Take the old wheel off first'); }
  }
  things() {
    const l = [{ id: 'hub', kind: 'hub', x: HUB[0], y: HUB[1], z: HUB[2] - 0.12 }], on = this.step_ !== 'fit', T = this.step_ === 'tighten'; if (on) l.push({ id: 'wheel', kind: 'wheel', x: HUB[0], y: HUB[1], z: HUB[2], use: this.step_ === 'pull', color: this.size ? '#c9ced1' : '#8b8478', text: this.size || 'worn' });
    if (on) this.nuts.forEach((n, i) => { const a = (i / 5) * Math.PI * 2; l.push({ id: `nut${i}`, kind: 'nut', x: HUB[0] + Math.sin(a) * 0.105, y: HUB[1] + Math.cos(a) * 0.105, z: HUB[2] + (n.on || T ? 0.1 : 0.17), use: this.step_ === 'loosen' ? n.on : T && !n.done, lit: n.done ? 'ok' : this.hold === i ? 'sel' : '', gone: !n.on && !T, spin: this.hold === i, loud: this.hold === i, bar: this.hold === i ? { v: n.t, a: BAND[0], b: BAND[1] } : undefined, tagY: this.hold === i ? 0.09 : undefined }); });
    this.rack.forEach((s, i) => { if (s !== this.size) l.push({ id: `tire${i}`, kind: 'tire', x: 0.74 + i * 0.31, y: 0, z: -0.42 + i * 0.12, use: this.step_ === 'fit', text: s, tag: s }); }); if (this.step_ !== 'loosen' && this.step_ !== 'pull') l.push({ id: 'old', kind: 'tire', x: -0.8, y: 0, z: -0.1, text: 'worn', tag: 'Worn' }); return l;
  }
  tickets() { const s = this.step_, n = { loosen: 0, pull: 1, fit: 2, tighten: 3 }[s]; return [{ id: `w${this.i}`, title: `Tire ${Math.min(this.goal, this.i + 1)} of ${this.goal}`, mood: null, lines: [{ text: 'Loosen five nuts', done: n > 0 }, { text: 'Pull the old wheel off', done: n > 1 }, { text: `Fit ${this.want}`, done: n > 2 }, { text: 'Tighten in a star', done: this.wait > 0 }] }]; }
  hint() { return { loosen: 'Click each nut to loosen it', pull: 'Click the wheel to pull it off', fit: `Click the tire marked ${this.want}`, tighten: 'Hold a nut and let go in the green. Then one across from it, never the one beside it' }[this.step_]; }
}
