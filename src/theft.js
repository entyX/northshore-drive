/** Opening someone's empty parked car: a timing challenge, and an alarm when it goes wrong. */
import { lockOf, lockRank } from './cars.js';
export class Lock {
  constructor(el) { this.el = el; this.car = null; this.pins = el.querySelector('#lock-pins'); this.gap = el.querySelector('#lock-gap'); this.mark = el.querySelector('#lock-mark'); this.title = el.querySelector('#lock-title'); }
  get on() { return !!this.car; }
  /** Name the buttons of whatever the player is holding. */
  keys(press, leave) { const k = this.el.querySelectorAll?.('kbd'); if (k?.length && k[0].textContent !== press) { k[0].textContent = press; k[1].textContent = leave; } }
  start(v, done) { const L = lockOf(lockRank(v.spec)); Object.assign(this, { car: v, L, done, n: 0, t: 0 }); this.title.textContent = v.name; this.pins.replaceChildren(...Array.from({ length: L.pins }, () => document.createElement('i'))); this.next(); this.el.hidden = false; }
  next() { const g = this.L.gap; this.g = 0.12 + Math.random() * (0.76 - g); this.t = Math.random() < 0.5 ? 0 : 1; this.gap.style.left = `${this.g * 100}%`; this.gap.style.width = `${g * 100}%`; [...this.pins.children].forEach((e, i) => e.classList.toggle('done', i < this.n)); }
  /** 0 to 1 position of the sweeping marker. */
  get at() { const q = this.t % 2; return q < 1 ? q : 2 - q; }
  update(dt) { if (!this.car) return; this.t += dt * this.L.speed * (1 + this.n * 0.12); this.mark.style.left = `${this.at * 100}%`; }
  press() { if (!this.car) return; const a = this.at; if (a < this.g - 0.008 || a > this.g + this.L.gap + 0.008) return this.end('failed'); if (++this.n >= this.L.pins) return this.end('open'); this.next(); }
  end(result) { const { car, done } = this; this.car = null; this.el.hidden = true; if (car) done(result, car); }
}

/** Flashing lights and a synthesised two-tone alarm, quieter with distance. */
export class Alarms {
  constructor(sound) { this.sound = sound; this.t = 0; }
  ring(v, seconds = 14) { v.alarm = seconds; }
  update(dt, fleet, x, z, live) {
    this.t += dt; const on = this.t % 0.7 < 0.36; let near = 1e9; for (const v of fleet.list) { if (v.alarm <= 0) { if (v.flash) { v.flash = false; for (const k of ['amber', 'tail', 'head']) v.vis.mats[k].emissiveIntensity = k === 'head' ? 0.15 : 0.1; } continue; } v.alarm -= dt; v.flash = true; near = Math.min(near, Math.hypot(v.sim.x - x, v.sim.z - z)); v.vis.mats.amber.emissiveIntensity = v.vis.mats.tail.emissiveIntensity = on ? 4 : 0.1; v.vis.mats.head.emissiveIntensity = on ? 3 : 0.15; }
    const c = this.sound.ctx; if (!c) return; if (!this.gain) { this.gain = c.createGain(); this.gain.gain.value = 0; this.gain.connect(this.sound.comp); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8; f.connect(this.gain); this.osc = [0, 1].map((i) => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 520 + i * 7; o.connect(f); o.start(); return o; }); }
    const v = live && near < 160 && on ? 0.16 / (1 + (near / 14) ** 2) : 0; this.gain.gain.setTargetAtTime(v, c.currentTime, 0.012); this.osc.forEach((o, i) => o.frequency.setTargetAtTime((this.t % 1.4 < 0.7 ? 520 : 660) + i * 7, c.currentTime, 0.01));
  }
}
