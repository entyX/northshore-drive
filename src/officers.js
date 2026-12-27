// Officers who leave their cars: they run after someone on foot, bring them down, and stand by the door of a car that
// has been boxed in. Each is one of the people (people.js draws them and knocks them over), with the running done here.
import { uniform, AIM } from './uniform.js';
import { ARMS, Gun } from './arms.js';
const hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MOST = [4, 4, 4, 4, 5, 9], SPRINT = 6.75, REACH = 1.55;

export class Officers {
  /** on: { tackle(officer, dx, dz) -> did the player go down, radio(text), shot(shot, officer) } */
  constructor({ ground, people, law, police, on = {}, random = Math.random }) { Object.assign(this, { g: ground, people, law, police, on, random }); this.list = []; this.wait = 0; law.hands = true; people.cop = (p, dt, foot) => this.step(p, dt, foot); }
  clear() { for (const o of this.list) { o.p.gone = true; o.unit.crew = null; o.unit.men = 0; } this.list = []; }
  /** Everyone who can see the player, on foot. */
  get eyes() { return this.list.filter((o) => !o.p.fall && !o.p.gone).map((o) => o.p); }
  /** Beside the driver's door, or the other one when that is against a wall. */
  door(s, spec) { for (const k of [1, -1]) { const w = spec.W / 2 + 0.55, x = s.x + Math.cos(s.h) * k * w + Math.sin(s.h) * 0.3, z = s.z - Math.sin(s.h) * k * w + Math.cos(s.h) * 0.3; if (!this.g.hit(x, z, 0.3, s.y)) return [x, z]; } return null; }
  update(dt, p) {
    this.p = p; this.wait -= dt; const L = this.law; if (!L.on) { if (this.list.length) this.clear(); return; } const slow = p.onFoot || p.speed < 1.5;
    if (L.stars && slow && (L.stars > 1 || p.onFoot || p.stolen) && L.seen && this.wait <= 0 && this.list.length < MOST[L.stars]) for (const u of this.police.units) { const s = u.sim, d = hyp(s.x - p.x, s.z - p.z); const corps = s.spec.corps || 'patrol', seats = s.spec.seats || ARMS[corps].seats; if (u.mode !== 'pursue' || (u.men || 0) >= seats || (u.sent || 0) >= seats * 2 || s.speed > 1.6 || s.loose || d > (p.onFoot ? (corps === 'patrol' ? 34 : 55) : corps === 'patrol' ? 17 : 40) || Math.abs(s.y - p.y) > 3) continue; const at = this.door(s, s.spec); if (!at) continue; const o = { unit: u, p: null, hold: 0, t: 0, corps, id: u.id * 5 + (u.sent || 0), hp: ARMS[corps].hp, gun: new Gun(corps, this.random), drawn: false }; u.men = (u.men || 0) + 1; u.sent = (u.sent || 0) + 1; at[0] += (u.men - 1) * 0.5 * Math.sin(s.h); at[1] += (u.men - 1) * 0.5 * Math.cos(s.h); o.p = this.people.add({ x: at[0], z: at[1], y: s.y, h: s.h + 1.5, kind: 'stand', cop: o, pace: 2, rest: 1e9 }); o.p.wear = uniform(o.id, corps === 'patrol' && L.stars >= 4 ? 'vest' : corps); u.crew = o; this.list.push(o); this.wait = 0.4; if (p.onFoot && !this.told) { this.told = true; this.on.radio?.('Officer on foot, stop running'); } break; }
    if (!L.stars) this.told = false; this.list = this.list.filter((o) => { if (this.police.units.includes(o.unit) && !o.p.gone && !o.back) return true; if (!o.back && !o.p.gone) o.p.gone = true; o.unit.men = Math.max(0, (o.unit.men || 1) - 1); if (!o.unit.men) o.unit.crew = null; return false; });
  }
  /** Straight there, or round whatever is in the way. */
  run(p, x, z, want, dt) {
    const a = Math.atan2(x - p.x, z - p.z), d = hyp(x - p.x, z - p.z); let best = null; const free = (h) => { for (const r of [0.6, 1.5, 2.6]) { if (r > d + 0.3) break; const nx = p.x + Math.sin(h) * r, nz = p.z + Math.cos(h) * r; if (this.g.hit(nx, nz, 0.28, p.y) || Math.abs(this.g.height(nx, nz, p.y + 0.5) - p.y) > 1.3) return false; for (const c of this.people.cars) { if (Math.abs(c.y - p.y) > 2) continue; const qx = nx - c.x, qz = nz - c.z, s = Math.sin(c.h), g = Math.cos(c.h); if (Math.abs(qx * s + qz * g) < c.L / 2 + 0.3 && Math.abs(qx * g - qz * s) < c.W / 2 + 0.3) return false; } } return true; };
    for (const k of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2]) { const h = a + k * (p.turnTo || 1); if (free(h)) { best = h; if (k) p.turnTo = Math.sign(k) * (p.turnTo || 1) || 1; break; } }
    if (best === null) { p.v = Math.max(0, p.v - 9 * dt); return d; } this.people.turn(p, best, dt * 9); want *= clamp(Math.cos(wrap(best - p.h)) + 0.2, 0.2, 1); p.v += clamp(want - p.v, -10 * dt, 6.5 * dt); p.x += Math.sin(best) * p.v * dt; p.z += Math.cos(best) * p.v * dt; return d;
  }
  /** Patrol officers draw their pistols from four stars; SWAT and soldiers always carry. True while this one keeps their distance and shoots. */
  shoot(p, o, q, d, dt) {
    const L = this.law, own = o.corps === 'patrol', armed = !own || L.stars >= 4, A = o.gun.A, draw = armed && !q.down && d < A.reach && d > (own ? A.near : 2.4); if (own && draw !== o.drawn) { o.drawn = draw; p.wear = uniform(o.id, L.stars >= 4 ? 'vest' : 'patrol', draw); } p.aim = draw ? (own ? AIM.pistol : AIM.rifle) : 0; if (!draw || Math.abs(q.y - p.y) > 12) return false;
    if ((o.look = (o.look || 0) - dt) <= 0) { o.look = 0.4; o.open = L.sight(p.x, p.z, q.x, q.z); } if (!o.open || d > A.reach * 0.72) { this.run(p, q.x, q.z, 5.2, dt); this.people.stand(p, dt); return true; }
    this.people.turn(p, Math.atan2(q.x - p.x, q.z - p.z), dt * 7); if (d < A.near) { p.v = 0; const x = p.x - Math.sin(p.h) * 1.4 * dt, z = p.z - Math.cos(p.h) * 1.4 * dt; if (!this.g.hit(x, z, 0.28, p.y)) { p.x = x; p.z = z; } } else { p.v = Math.max(0, p.v - 9 * dt); const k = Math.sin(o.t * 0.7 + o.id) * 0.8 * dt, x = p.x + Math.cos(p.h) * k, z = p.z - Math.sin(p.h) * k; if (!this.g.hit(x, z, 0.28, p.y)) { p.x = x; p.z = z; } }
    if (Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.h) > 0.94) o.gun.update(dt, [p.x + Math.sin(p.h) * 0.8 - Math.cos(p.h) * 0.05, p.y + 1.38, p.z + Math.cos(p.h) * 0.8 + Math.sin(p.h) * 0.05], q, () => o.open, (s) => this.on.shot?.(s, p)); this.people.stand(p, dt); return true;
  }
  /** One officer, one frame. Called by people.js in place of an ordinary walk. */
  step(p, dt, foot) {
    const o = p.cop, q = this.p, u = o.unit.sim; o.t += dt; if (!q) return; const d = hyp(q.x - p.x, q.z - p.z), chase = this.law.stars && (q.onFoot ? d < 90 : o.corps !== 'patrol' && d < 60 || q.speed < 4 && d < 26) && Math.abs(q.y - p.y) < 6;
    if (chase && this.shoot(p, o, q, d, dt)) return; p.aim = 0;
    if (!chase) { // back to the car
      const at = this.door(u, u.spec) || [u.x, u.z], r = this.run(p, at[0], at[1], 4.6, dt); if (r < 0.7 || o.t > 6 && r > 60) { p.gone = true; o.back = true; } this.people.stand(p, dt); return; }
    if (q.onFoot) { const v = q.speed, lead = clamp(d / 7, 0, 0.9), x = q.x + Math.sin(q.h) * v * lead, z = q.z + Math.cos(q.h) * v * lead; o.hold -= dt;
      if (q.down) { this.run(p, q.x, q.z, d > 1.5 ? 3 : 0, dt); if (d < 1.6) { p.v = 0; this.law.boxed += dt * 0.8; this.people.turn(p, Math.atan2(q.x - p.x, q.z - p.z), dt * 8); } }
      else { this.run(p, x, z, d > 1 ? Math.min(SPRINT, 2.4 + d * 1.6 + v * 0.7) : 0, dt); if (d < REACH && o.hold <= 0 && !p.clip && Math.abs(q.y - p.y) < 1) { if (v > 1.2) { p.clip = { name: 'tackle', t: 0, side: 1 }; o.hold = 2.2; const dx = (q.x - p.x) / (d || 1), dz = (q.z - p.z) / (d || 1); if (this.on.tackle?.(p, dx, dz)) { this.law.boxed += 1.6; p.v = 2; } } else this.law.boxed += dt * 0.6; } } }
    else { const s = Math.sin(q.h), g = Math.cos(q.h), l = (p.x - q.x) * g - (p.z - q.z) * s >= 0 ? 1 : -1, x = q.x + g * l * 1.75 + s * 0.2, z = q.z - s * l * 1.75 + g * 0.2, r = hyp(x - p.x, z - p.z); if (r > 0.45) this.run(p, x, z, r > 1.5 ? 4.4 : 1.6, dt); else { p.v = 0; this.people.turn(p, Math.atan2(q.x - p.x, q.z - p.z), dt * 8); if (q.speed < 1) this.law.boxed += dt * 0.5; } }
    this.people.stand(p, dt);
  }
}
