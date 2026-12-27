/**
 * Fists and feet. Swings are thrown from the hips with the whole body behind them, chain into one another, and what they
 * land on takes the blow: people go down and get up again, alarms go off, light things fly.
 */
import { touch } from './walker.js';
import { CLIPS } from './rig.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
/**
 * reach in metres and arc in radians: what it can land on. v and lift: the speed it gives a whole body, m/s. part and hit: where it lands
 * (a joint of rig.js) and how hard, newton seconds. harm: health it costs, of the 75 to 125 most people have. down: chance that someone fresh goes to the ground at once. step: how far the player lunges.
 */
export const MOVES = {
  haymaker: { harm: 17, reach: 1.5, arc: 0.95, v: 2.3, lift: 0.9, part: 2, hit: 24, down: 1, step: 1.6, aim: 1.45, thud: 5 }, hook: { harm: 14, reach: 1.4, arc: 1.05, v: 1.9, lift: 0.5, part: 2, hit: 20, down: 0.45, step: 1.1, aim: 1.45, turn: 0.9, thud: 4 }, uppercut: { harm: 21, reach: 1.35, arc: 0.8, v: 1.3, lift: 2.7, part: 2, hit: 26, down: 1, step: 1.2, aim: 1.4, thud: 6 },
  kick: { harm: 23, reach: 1.65, arc: 0.75, v: 3.7, lift: 0.9, part: 1, hit: 55, down: 1, step: 1.4, aim: 1.0, thud: 6 }, roundhouse: { harm: 27, reach: 1.65, arc: 1.25, v: 3.1, lift: 1.1, part: 1, hit: 60, down: 1, step: 0.9, aim: 1.15, turn: 1, thud: 7 }, dropkick: { harm: 34, reach: 1.9, arc: 0.8, v: 5.6, lift: 1.5, part: 1, hit: 90, down: 1, step: 3, aim: 0.95, thud: 9, fall: true }, shove: { harm: 3, reach: 1.3, arc: 0.9, v: 2.4, lift: 0.3, part: 1, hit: 30, down: 0.6, step: 1, aim: 1.2, thud: 2 },
};
const FISTS = [['haymaker', -1], ['hook', 1], ['uppercut', -1]], FEET = [['kick', -1], ['roundhouse', -1]], CHAIN = 0.13, AGAIN = 0.75;

export class Punch {
  /** on: { person(p, move, down), friend(f, move), car(v, move), thing(o, move), wall(move), swing(move) } are told what was hit, for sound, shaking and rules. */
  constructor({ player, people, fleet, ground, friends = () => [], on = {} }) { Object.assign(this, { player, people, fleet, ground, friends, on }); this.t = 9; this.name = 'haymaker'; this.side = -1; this.done = true; this.rocking = []; this.combo = 0; this.next = null; this.since = 9; this.held = 0; }
  get move() { return MOVES[this.name]; }
  get busy() { return this.t < CLIPS[this.name].len; }
  /** The clip being played: what the figure and friends need. */
  get pose() { return this.busy ? { name: this.name, t: this.t, side: this.side } : null; }
  /** Arms up. held: seconds the guard has been there; a blow in the first moments of it is turned aside. */
  block(on, dt) { this.held = on && !this.busy && this.player.walking ? this.held + dt : 0; }
  get shield() { return this.held ? { name: 'guard', t: Math.min(0.5, this.held), side: -1 } : null; }
  /** kind: 'fist' or 'foot'. A press during a swing is kept and follows on. */
  start(kind = 'fist') {
    const P = this.player, W = P.walker; if (!P.walking || W.wade > 0.5) return false; if (this.busy && this.t < CLIPS[this.name].hit + CHAIN) { if (this.t > 0.08) this.next = kind; return false; }
    this.next = null; const run = W.speed > 4.2, set = kind === 'foot' ? FEET : FISTS; this.combo = this.since < AGAIN && this.kind === kind ? this.combo + 1 : 0; this.kind = kind; [this.name, this.side] = kind === 'foot' && run ? ['dropkick', -1] : set[this.combo % set.length]; if (W.air && this.name !== 'dropkick') { this.name = kind === 'foot' ? 'kick' : 'haymaker'; this.side = -1; }
    this.t = 0; this.done = false; this.since = 0; this.target = this.aim(); if (this.name === 'dropkick' && !W.air) { W.vy = 2.6; W.air = true; } this.on.swing?.(this.name); return true;
  }
  /** Who the swing is meant for: turning a little towards them is what makes blows land. */
  aim() { const W = this.player.walker; let best = null, b = 1e9; for (const p of this.all()) { const dx = p.x - W.x, dz = p.z - W.z, d = hyp(dx, dz), a = Math.abs(wrap(Math.atan2(dx, dz) - W.h)); if (d > 3 || Math.abs(p.y - W.y) > 1.3 || a > 1.3 && d > 0.6) continue; const s = d + a * 1.1 + (p.fall ? 0.8 : 0); if (s < b) { b = s; best = p; } } return best; }
  *all() { const low = this.kind === 'foot'; for (const p of this.people?.list || []) if (!p.gone && !p.dead && (!p.fall || low && p.fall.doll)) yield p; yield* this.friends(); }
  update(dt) {
    const was = this.t; this.t += dt; if (!this.busy) this.since += dt; const W = this.player.walker, C = CLIPS[this.name]; for (const r of this.rocking) { r.t += dt; const b = r.v.vis?.body; if (b) b.rotation.z = r.t > 0.9 ? 0 : Math.sin(r.t * 17) * 0.03 * r.k * Math.exp(-r.t * 4) * r.side; } this.rocking = this.rocking.filter((r) => r.t < 0.95);
    if (!this.player.walking) { this.done = true; this.next = null; return; }
    if (!this.done) { const q = this.target, m = this.move; if (q && !q.fall) { const dx = q.x - W.x, dz = q.z - W.z, d = hyp(dx, dz); W.h = wrap(W.h + wrap(Math.atan2(dx, dz) - W.h) * Math.min(1, dt * 16)); if (d < 0.75) { W.vx -= (dx / (d || 1)) * dt * 8; W.vz -= (dz / (d || 1)) * dt * 8; } else if (d > 1.05 && was > 0.06) this.push(m.step * dt * 9); } else if (was > 0.06) this.push(m.step * dt * 4); }
    if (!this.done && this.t >= C.hit) { this.done = true; this.hit(); if (this.move.fall) this.player.fall?.({ v: [Math.sin(W.h) * 1.6, 0.6, Math.cos(W.h) * 1.6], wait: -0.6 }); }
    if (this.next && this.t >= C.hit + CHAIN) this.start(this.next);
  }
  push(v) { const W = this.player.walker; W.vx += Math.sin(W.h) * v; W.vz += Math.cos(W.h) * v; }
  hit() {
    const W = this.player.walker, s = Math.sin(W.h), c = Math.cos(W.h), m = this.move; let best = null, bd = m.reach;
    for (const p of this.all()) { const dx = p.x - W.x, dz = p.z - W.z, d = hyp(dx, dz); if (d > bd || Math.abs(p.y - W.y) > 1.2 || d > 0.35 && Math.abs(wrap(Math.atan2(dx, dz) - W.h)) > m.arc) continue; bd = d; best = p; }
    if (best) { const b = this.blow(best); if (best.friend) this.on.friend?.(best, b, this.name); else { const down = this.people.strike(best, b, W); this.on.person?.(best, this.name, down); } return 'person'; }
    for (const f of [0.5, 0.8, 1.05]) { // the first thing in the way of the blow
      const x = W.x + s * f, z = W.z + c * f, o = this.ground.furniture?.hit(x, z, 0.12, W.y + 0.9)?.[3]; if (o) { if (o.kind === 'snowman') this.ground.furniture.strike(o, s * 4, c * 4, 300); this.on.thing?.(o, this.name); return o.kind; }
      const v = this.carAt(x, z, W.y); if (v) { const q = v.sim, side = (W.x - q.x) * Math.cos(q.h) - (W.z - q.z) * Math.sin(q.h) >= 0 ? 1 : -1; this.rocking = this.rocking.filter((r) => r.v !== v); this.rocking.push({ v, t: 0, side, k: m.hit / 25 }); this.on.car?.(v, this.name); return 'car'; } const t = touch(this.ground, x, z, 0.1, W.y + 0.4); if (t) { const o = t[3], v = [s * m.hit * 0.085, 0, c * m.hit * 0.085]; if (o?.site && o.mass < 35 && /kick|round/.test(this.name) && this.ground.furniture.strike(o, v[0] * 2, v[2] * 2, 80)) { o.loose({ v }); this.on.thing?.(o, this.name); return o.kind; } // a kick sends a bin or a letter box over
        this.on.wall?.(this.name); return 'wall'; }
    } return null;
  }
  /** What a move does to a body: { v speed of all of it, hit [joint, impulse], down }. A hook or a roundhouse comes from the side. */
  blow(p) { const W = this.player.walker, m = this.move, a = p ? Math.atan2(p.x - W.x, p.z - W.z) : W.h, t = a + (m.turn || 0) * 0.6 * -this.side * -1, s = Math.sin(a), c = Math.cos(a), k = this.name === 'uppercut' ? 1 : 0.15; return { v: [s * m.v, m.lift, c * m.v], hit: [m.part, Math.sin(t) * m.hit * (k === 1 ? 0.3 : 1), m.hit * k, Math.cos(t) * m.hit * (k === 1 ? 0.3 : 1)], side: this.side, down: m.down, harm: m.harm * (this.combo > 1 ? 1.2 : 1) * (W.speed > 4 ? 1.15 : 1), move: this.name }; }
  /** The car whose bodywork is at a point: a real one, or a parked one that is woken for it. */
  carAt(x, z, y) {
    const F = this.fleet; if (!F) return null; const inside = (px, pz, h, L, W) => { const dx = x - px, dz = z - pz, f = dx * Math.sin(h) + dz * Math.cos(h), l = dx * Math.cos(h) - dz * Math.sin(h); return Math.abs(f) < L / 2 + 0.1 && Math.abs(l) < W / 2 + 0.1; }; for (const v of F.list) if (Math.abs(v.sim.y - y) < 1.6 && inside(v.sim.x, v.sim.z, v.sim.h, v.spec.L, v.spec.W)) return v;
    const t = F.closest?.(this.player.walker.x, this.player.walker.z, y, this.player.walker.h); if (t?.s && inside(t.s[0] / 10, t.s[1] / 10, t.s[2] / 100, 4.9, 1.95)) return F.wake(t.s); return t?.v && inside(t.v.sim.x, t.v.sim.z, t.v.sim.h, t.v.spec.L, t.v.spec.W) ? t.v : null;
  }
}
