/** The player's punch: a quick jab that shoves people back, sets off car alarms and knocks snowmen to bits. Nobody is hurt. */
import { touch } from './walker.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const JAB = 0.44, LAND = 0.15, REACH = 1.45, WAIT = 0.12;
export class Punch {
  /** on: { person(p), car(v), thing(o), wall(), swing() } are told what was hit, for sound and rules. */
  constructor({ player, people, fleet, ground, on = {} }) { Object.assign(this, { player, people, fleet, ground, on }); this.t = 9; this.side = -1; this.done = true; this.rocking = []; }
  get busy() { return this.t < JAB; }
  /** 0 to 1 through the movement, and the arm that does it: what the figure needs. */
  get pose() { return this.busy ? { k: this.t / JAB, side: this.side } : null; }
  start() { const P = this.player; if (!P.walking || this.t < JAB + WAIT || P.walker.wade > 0.5) return false; this.t = 0; this.done = false; this.side = -this.side; this.on.swing?.(); return true; }
  update(dt) {
    this.t += dt; for (const r of this.rocking) { r.t += dt; const b = r.v.vis?.body; if (b) b.rotation.z = r.t > 0.9 ? 0 : Math.sin(r.t * 17) * 0.03 * Math.exp(-r.t * 4) * r.side; } this.rocking = this.rocking.filter((r) => r.t < 0.95);
    if (!this.done && this.t >= LAND) { this.done = true; if (this.player.walking) this.hit(); }
  }
  hit() {
    const W = this.player.walker, s = Math.sin(W.h), c = Math.cos(W.h); W.vx += s * 0.7; W.vz += c * 0.7; let best = null, bd = REACH;
    for (const p of this.people?.list || []) { const dx = p.x - W.x, dz = p.z - W.z, d = Math.hypot(dx, dz); if (d > bd || Math.abs(p.y - W.y) > 1.2 || p.kind === 'bike' || d > 0.35 && Math.abs(wrap(Math.atan2(dx, dz) - W.h)) > 0.85) continue; bd = d; best = p; }
    if (best) { this.people.shove(best, s, c, W); this.on.person?.(best); return 'person'; }
    for (const f of [0.5, 0.8, 1.05]) { // the first thing in the way of the fist
      const x = W.x + s * f, z = W.z + c * f, o = this.ground.furniture?.hit(x, z, 0.12, W.y + 0.9)?.[3]; if (o) { if (o.kind === 'snowman') this.ground.furniture.strike(o, s * 4, c * 4, 300); this.on.thing?.(o); return o.kind; }
      const v = this.carAt(x, z, W.y); if (v) { const q = v.sim, side = (W.x - q.x) * Math.cos(q.h) - (W.z - q.z) * Math.sin(q.h) >= 0 ? 1 : -1; this.rocking = this.rocking.filter((r) => r.v !== v); this.rocking.push({ v, t: 0, side }); this.on.car?.(v); return 'car'; } if (touch(this.ground, x, z, 0.1, W.y + 0.4)) { this.on.wall?.(); return 'wall'; }
    } return null;
  }
  /** The car whose bodywork is at a point: a real one, or a parked one that is woken for it. */
  carAt(x, z, y) {
    const F = this.fleet; if (!F) return null; const inside = (px, pz, h, L, W) => { const dx = x - px, dz = z - pz, f = dx * Math.sin(h) + dz * Math.cos(h), l = dx * Math.cos(h) - dz * Math.sin(h); return Math.abs(f) < L / 2 + 0.1 && Math.abs(l) < W / 2 + 0.1; }; for (const v of F.list) if (Math.abs(v.sim.y - y) < 1.6 && inside(v.sim.x, v.sim.z, v.sim.h, v.spec.L, v.spec.W)) return v;
    const t = F.closest?.(this.player.walker.x, this.player.walker.z, y, this.player.walker.h); if (t?.s && inside(t.s[0] / 10, t.s[1] / 10, t.s[2] / 100, 4.9, 1.95)) return F.wake(t.s); return t?.v && inside(t.v.sim.x, t.v.sim.z, t.v.sim.h, t.v.spec.L, t.v.spec.W) ? t.v : null;
  }
}
