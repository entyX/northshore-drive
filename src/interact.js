/** What E does: get in, try a parked car, and hand a car over at a garage bay. */
import { Lock, Alarms } from './theft.js';
import { title } from './cars.js';
import { priceOf } from './andy.js';
const HOLD = 0.6;
/** In the campaign nothing is lent out: a car is yours, or it is locked and somebody else's, or you have already taken it. */
const allowed = (v, slot) => !v || v.locked || v.stolen || slot.owned.includes(v.spec.id);
export class Interact {
  constructor({ player, fleet, events, sound, save, toast, el }) { Object.assign(this, { player, fleet, events, save, toast }); this.lock = new Lock(el); this.alarms = new Alarms(sound); this.hold = 0; this.held = false; this.target = null; this.still = 0; this.also = []; }
  get busy() { return this.lock.on; }
  /** The car being tried, so the fleet leaves it alone. */
  get car() { return this.lock.car; }
  down() { if (this.lock.on) return this.lock.press(); this.held = true; const t = this.target; if (t?.act) { this.held = false; t.act.run(); return; } if (t?.bike) { this.held = false; const l = this.crime?.locked(t.bike); if (l) l.run(); else this.player.mount(t.bike); return; } if (t?.v && !t.v.locked) { this.held = false; this.player.enter(t.v); } }
  up() { this.held = false; this.hold = 0; }
  cancel() { this.up(); if (this.lock.on) this.lock.end('left'); }
  prompt() {
    const t = this.target; if (!t || this.lock.on || !this.player.walking) return null; if (t.act) return { key: 'E', text: t.act.text, sub: t.act.sub }; if (t.bike) { const l = this.crime?.locked(t.bike); if (l) return { key: 'E', text: l.text, sub: l.sub }; const s = t.bike.slot || t.bike.ride?.slot, name = this.player.cycles.title(t.bike); return s?.shop && !s.paid ? { key: 'E', text: `Try the ${name}`, sub: `Not paid for: $${priceOf(t.bike.kind).toLocaleString('en-US')}` } : { key: 'E', text: `Ride the ${name}` }; } const v = t.v, name = v ? v.name : title(this.fleet.specAt(t.s)); if (v && !v.locked) return { key: 'E', text: `Get in the ${name}` };
    return v?.alarm > 0 ? { key: 'E', text: `${name}`, sub: 'Wait for the alarm to stop' } : { key: 'E', text: `Hold to try the ${name}`, sub: this.save.mode === 'campaign' ? (this.crime?.c ? `This is theft. ${this.crime.count('theft', this.player.body.x, this.player.body.z)}` : 'This is theft') : 'Parked and empty', hold: this.hold / HOLD };
  }
  begin(t) { const v = t.v || this.fleet.wake(t.s), P = this.player; this.up(); this.lock.start(v, (result) => { if (result === 'open') { v.locked = false; v.stolen = true; this.events.emit('theft', { car: v, tier: v.tier, x: v.sim.x, z: v.sim.z, mode: this.save.mode }); P.enter(v); } else if (result === 'failed') { this.alarms.ring(v); this.toast('That set off the alarm'); this.events.emit('alarm', { car: v, tier: v.tier, x: v.sim.x, z: v.sim.z, mode: this.save.mode }); } }); }
  update(dt, live) {
    const P = this.player, W = P.walker, at = P.body; this.alarms.update(dt, this.fleet, at.x, at.z, live); if (!live) return;
    this.target = P.walking && !W.air ? this.fleet.closest(W.x, W.z, W.y, W.h) : null; if (this.target && this.save.mode === 'campaign' && !allowed(this.target.v, this.save.slot)) this.target = null; if (P.walking && !W.air && P.cycles) { const b = P.cycles.closest(W.x, W.z, W.y, W.h); if (b && (!this.target || b.d < this.target.d + 0.4)) this.target = { bike: b }; } if (P.walking && !W.air) for (const f of this.also) { const a = f(W); if (a && (!this.target || a.d < (this.target.d ?? this.target.bike?.d ?? 9) + 0.2)) this.target = { act: a, d: a.d }; } if (this.lock.on) { this.lock.update(dt); return; } const t = this.target, shut = t && !t.act && !t.bike && (!t.v || (t.v.locked && t.v.alarm <= 0)); if (this.held && shut) { this.hold += dt; if (this.hold >= HOLD) this.begin(t); } else this.hold = 0;
    if (P.driving) this.deliver(dt, P.car);
  }
  /** Stop a taken car in a garage bay and it is yours. */
  deliver(dt, v) {
    const s = v.sim, b = v.stolen && s.speed < 0.6 && this.fleet.bays.find((q) => Math.hypot(q.keep.x - s.x, q.keep.z - s.z) < 3.4); this.still = b ? this.still + dt : 0; if (this.still < 0.7) return; this.still = 0; if (this.wanted?.()) { this.toast('Lose the police first'); this.still = -5; return; } const slot = this.save.slot; v.stolen = false; if (!slot.owned.includes(v.spec.id)) slot.owned.push(v.spec.id); if (v.stall && this.fleet.rare.has(v.stall)) { slot.taken.push(v.stall); this.fleet.gone.add(v.stall); } slot.paint[v.spec.id] = v.color; slot.car = v.spec.id; v.stall = null; this.save.write(); this.toast(`${v.name} is now in your garage`); this.events.emit('keepCar', { car: v, bay: b.name });
  }
}
