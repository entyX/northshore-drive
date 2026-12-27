/**
 * Everyone who is off their feet: the player, people in the street, friends. A fall is a ragdoll until it lies still,
 * then a movement that starts from exactly how they landed and ends standing. Whoever is past getting up goes limp and stays there.
 */
import { Ragdoll, Rise, spread } from './rig.js';
export const DOWN = 1.1; // least seconds on the ground

export class Falls {
  /** ground: for where the feet go. most: ragdolls at once; the oldest gets up first when there are more. */
  constructor(rigid, ground, most = 10) { this.R = rigid; this.g = ground; this.most = most; this.list = []; }
  /**
   * who: { world: joints from spread(), v: speed so far, hits: [[part, ix, iy, iz]], owner, up(root) when standing again, wait: seconds to lie there, under: struck by a car, legs first }.
   * Returns the fall: { x, y, z, joints() for drawing, down, done }.
   */
  start({ world, v = [0, 0, 0], hits = [], owner, up, wait = 0, under = false, dead = false }) {
    const lying = this.list.filter((f) => f.doll); if (lying.length >= this.most) { const old = lying.filter((f) => f.t > 1.5 && !f.owner?.isPlayer).sort((a, b) => b.t - a.t)[0]; if (old) old.dead ? this.still(old) : this.rise(old); else if (!owner?.isPlayer) return null; }
    const p = world.p, k = this.g.hit(p[0], p[2], 0.3, p[1] - 0.9); if (k && k[2] < 0.5) for (let i = 0; i < 39; i += 3) { p[i] += k[0] * k[2]; p[i + 2] += k[1] * k[2]; } // never begin inside a wall
    this.R.ready(p[0], p[2], v[0], v[2], 12); this.R.patch(p[0], p[1], p[2]); const f = { owner, up, wait, t: 0, x: p[0], y: p[1], z: p[2], doll: new Ragdoll(this.R, world, v, owner, under), rising: null, done: false, dead }; if (dead) f.doll.limp = true; for (const [part, ...i] of hits) f.doll.hit(part, ...i); this.list.push(f); f.joints = () => (f.doll ? f.doll.world() : f.now); return f;
  }
  hit(f, part, ix, iy, iz, at) { if (f.doll) f.doll.hit(part, ix, iy, iz, at); }
  /** From lying to standing up. */
  rise(f) { const w = f.doll.world(); f.now = { p: w.p.slice(), q: w.q.slice() }; f.doll.remove(); f.doll = null; f.rising = new Rise(f.now, (x, z, y) => this.g.height(x, z, y)); }
  /** For good: the body stays as it came to rest and costs nothing more. */
  still(f) { const w = f.doll.world(); f.now = { p: w.p.slice(), q: w.q.slice() }; f.doll.remove(); f.doll = null; }
  kill(f) { f.dead = true; if (f.doll) f.doll.limp = true; else if (f.rising) { f.rising = null; } }
  /** Whoever wants to be up sooner. */
  hurry(f, s = 0.5) { if (f.doll) f.wait = Math.max(-0.75, f.wait - s); }
  update(dt) {
    for (const f of this.list) {
      f.t += dt; if (f.dead && !f.doll) continue; if (f.doll) { f.doll.update(dt); const h = f.doll.hips; f.x = h.x; f.y = h.y; f.z = h.z; const floor = this.g.height(h.x, h.z, h.y + 0.5); if (f.dead) { if (h.y < floor - 1.5 || f.doll.quiet > 1.2 || f.t > 14) this.still(f); } else if (h.y < floor - 1.5) this.rise(f); else if (f.t > DOWN + f.wait && f.doll.quiet > 0.35 || f.t > 9 + f.wait) this.rise(f); }
      else { const r = f.rising.update(dt), o = r.root; f.now = spread(r.q, r.hip, o, f.now); f.x = o.x; f.y = o.y; f.z = o.z; if (f.rising.done) { f.done = true; f.up?.(o); } }
    } this.list = this.list.filter((f) => !f.done);
  }
  /** Without getting up: the game moved on. */
  drop(f) { if (!f || f.done) return; f.done = true; if (f.doll) { const w = f.doll.world(); f.now = { p: w.p.slice(), q: w.q.slice() }; f.doll.remove(); } f.doll = null; this.list = this.list.filter((q) => q !== f); }
  clear() { for (const f of [...this.list]) { this.drop(f); f.up?.({ x: f.x, y: this.g.height(f.x, f.z, f.y + 0.5), z: f.z, h: 0 }); } }
}
