/**
 * What a crash does to the machine under the paint. Everything is worked out from the change of speed the car itself went
 * through, which is where the masses come in: a bus that meets a hatchback hardly slows down, the hatchback does.
 * The engine loses power, the front wheels no longer point quite straight, and a wreck can catch fire.
 */
import { harmOf } from './vitals.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ONE = 0.6, FUSE = 9;
/** Engine left after change of speed dv (m/s). side: how much of it the engine felt: 1 in front, less elsewhere. */
export const engineLoss = (dv, side = 1) => (Math.max(0, dv * dv - 36) / 560) * side;
/** Power left at engine health e: a small knock does nothing, then every blow costs some, and a dead one is dead. */
export const powerOf = (e) => (e <= 0 ? 0 : e > 0.94 ? 1 : 0.3 + (e / 0.94) * 0.68);

export class Wear {
  /** on: { driver(n, dv) health the player loses, dead(v), fire(v), boom(v), bag(v) } */
  constructor(on = {}) { this.on = on; this.t = 0; this.all = new Set(); }
  of(v) { return (v.wear ||= { engine: 1, pull: 0, burn: 0, last: -9, dv: 0, bags: false }); }
  /** v: the car; dv: its change of speed; n: the way the blow went, in car space; at: where, in car space; mine: the player is driving it. */
  hit(v, dv, n = [0, 0, -1], at = [0, 0.5, 2], mine = false) {
    if (!(dv > 3)) return 0; const w = this.of(v), c = v.spec || v.sim.spec; if (w.last < this.t - ONE) w.dv = 0; if (dv <= w.dv) return 0; const was = w.dv; w.dv = dv; w.last = this.t; this.all.add(v); // one crash is many touches: only the hardest counts
    const front = n[2] < -0.5, side = front ? 1 : Math.abs(n[0]) > 0.6 ? 0.42 : 0.3, tough = c.electric ? 0.7 : c.bus || c.box ? 0.8 : 1, loss = (engineLoss(dv, side) - engineLoss(was, side)) * tough, before = w.engine; w.engine = clamp(w.engine - loss, 0, 1); if (w.engine < 0.07) w.engine = 0;
    if (dv > 6 && at[2] > 0) w.pull = clamp(w.pull + Math.sign(at[0] || 1) * Math.min(0.05, (dv - 6) * 0.0055) * (Math.abs(n[0]) > 0.6 ? 1.4 : Math.min(1, Math.abs(at[0]))), -0.085, 0.085);
    this.tell(v); if (before > 0 && !w.engine) { this.on.dead?.(v, mine); if (dv > 18 && !w.burn && Math.random() < (c.electric ? 0.25 : 0.45)) this.light(v, mine); } if (dv > 8 && front && !w.bags && c.year > 1995) { w.bags = true; this.on.bag?.(v, mine); }
    if (mine) { const k = 0.6 * (c.year < 1990 ? 1.5 : 1), h = (harmOf(dv, 6.5) - harmOf(was, 6.5)) * k; if (h > 0) this.on.driver?.(h, dv); } return loss;
  }
  /** What the driving model needs to know. */
  tell(v) { const w = v.wear, s = v.sim; if (s) s.ail = w && (w.engine <= 0.94 || w.pull) ? { power: powerOf(w.engine), pull: w.pull } : null; }
  light(v, mine) { const w = this.of(v); if (w.burn) return; w.burn = FUSE; this.all.add(v); this.on.fire?.(v, mine); }
  fix(v) { if (!v?.wear) return; v.wear = null; if (v.sim) v.sim.ail = null; this.all.delete(v); }
  /** fx: Effects. there(v): the car still exists. */
  update(dt, fx, there = () => true) {
    this.t += dt; for (const v of this.all) {
      const w = v.wear, s = v.sim; if (!w || !there(v)) { this.all.delete(v); continue; } const over = Math.abs(s.roll || 0) > 1.9 && s.speed < 1; w.over = over ? (w.over || 0) + dt : 0; if (w.over > 5 && w.engine < 0.6 && !w.burn && !w.char) this.light(v, false); const L = s.spec.L, x = s.x + Math.sin(s.h) * L * 0.36, z = s.z + Math.cos(s.h) * L * 0.36, hood = s.y + (s.spec.hood || 1);
      if (w.char) { w.char += dt; if (w.char < 40 && Math.random() < dt * 5) fx?.smoke(x, hood, z, 1, 0.6, '#2b2927'); if (w.char < 26 && Math.random() < dt * 12) fx?.puff(s.x + (Math.random() - 0.5) * 1.4, hood, s.z + (Math.random() - 0.5) * 1.4, { r: 0.3, grow: 0.5, life: 0.5, vy: 2.2, c: '#ff8a2c', glow: true }); continue; }
      if (w.burn > 0) { w.burn -= dt; const big = 1 - w.burn / FUSE; if (Math.random() < dt * (10 + big * 26)) fx?.puff(x + (Math.random() - 0.5) * (0.5 + big), hood, z + (Math.random() - 0.5) * (0.5 + big), { r: 0.16 + big * 0.35, grow: 0.5, life: 0.45, vy: 2 + big * 1.5, c: Math.random() < 0.5 ? '#ffb347' : '#ff7a22', glow: true }); if (Math.random() < dt * 7) fx?.smoke(x, hood + 0.5, z, 1, 0.5 + big * 0.5, '#262422'); if (w.burn <= 0) { w.burn = 0; w.char = 0.01; w.engine = 0; this.tell(v); this.on.boom?.(v); } continue; }
      if (w.engine < 0.45 && Math.random() < dt * (w.engine < 0.2 ? 5 : 2.2)) fx?.smoke(x, hood, z, 1, 0.35, w.engine < 0.2 ? '#3a3836' : '#8b8b89');
    }
  }
  clear() { for (const v of this.all) this.fix(v); this.all.clear(); }
}
