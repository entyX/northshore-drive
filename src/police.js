// Bothell Police: patrols hidden in ordinary traffic, pursuit, boxing in, roadblocks and the search.
// Units are real physics cars. This file has no drawing in it; police-view.js shows the units.
import { CarSim } from './physics.js';
import { CARS } from './vehicles.js';
import { overlap, shove } from './net.js';
import { terrain } from './data.js';

const G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), base = (id) => CARS.find((c) => c.id === id), punch = (c, k) => c.tq.map(([r, t]) => [r, Math.round(t * k)]);
/** Patrol vehicles. Real names in plain text on our own body shapes; figures marked in `source`. */
export const FLEET = [
  { ...base('cascade'), id: 'police-suv', name: 'Ford Police Interceptor Utility', maker: 'Ford', model: 'Police Interceptor Utility', year: 2021, mass: 2230, tq: punch(base('cascade'), 1.6), top: 61, mu: 1.0, roof: 1.77, L: 5.05, W: 2.0, sill: 0.34, cg: 0.62, police: true, source: 'All-wheel-drive utility with the 400 hp V6. Weight, torque curve, grip and top speed are estimates.' },
  { ...base('alder'), id: 'police-sedan', name: 'Dodge Charger Pursuit', maker: 'Dodge', model: 'Charger Pursuit', year: 2021, drivetrain: 'AWD', bias: 0.45, mass: 2000, tq: punch(base('alder'), 2.15), top: 64, mu: 1.03, L: 5.04, W: 1.9, police: true, source: 'All-wheel-drive sedan with the 370 hp V8. Weight, torque curve, grip and top speed are estimates.' },
];
const WANT = [0, 1, 2, 4, 6, 8], MOST = 8, PATROLS = 2, SKILL = [0.8, 0.85, 0.92, 1, 1.06, 1.12];
const SLOTS = [[-5.6, 0], [0.5, 2.5], [6.4, 0.4], [0.5, -2.5], [-11, 1.2], [-11, -1.4], [-16.5, 0], [-22, 0.8]]; // behind, left, ahead, right, then a queue

const AROUND = [[-6.4, 0], [6.8, 0], [0.6, 3.2], [0.6, -3.2], [-7, 3.6], [7.4, -3.6], [-13, 0.4], [13.4, 0]]; // places around a stopped car

/** Smooth points every 4 m along a road polyline, keeping right, with a safe speed for each. */
export function smoothPath(pts, right = 1.7, mu = 1) {
  const P = []; let carry = 0; for (let i = 2; i < pts.length; i += 2) { const ax = pts[i - 2], az = pts[i - 1], dx = pts[i] - ax, dz = pts[i + 1] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue; for (let s = carry; s < l; s += 4) P.push([ax + (dx * s) / l - (dz / l) * right, az + (dz * s) / l + (dx / l) * right]); carry = (4 - ((l - carry) % 4)) % 4; }
  if (pts.length > 3) P.push([pts[pts.length - 2], pts[pts.length - 1]]); if (P.length < 2) return []; const out = P.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = -2; k <= 2; k++) { const q = P[clamp(i + k, 0, P.length - 1)]; x += q[0]; z += q[1]; n++; } return [x / n, z / n, 60]; });
  for (let i = 2; i < out.length - 2; i++) { const a = out[i - 2], b = out[i], c = out[i + 2], t = Math.abs(wrap(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))), k = t / Math.max(2, Math.hypot(c[0] - a[0], c[1] - a[1]) / 2); b[2] = Math.sqrt((0.72 * mu * G) / Math.max(k, 0.004)); }
  for (let i = out.length - 2; i >= 0; i--) out[i][2] = Math.min(out[i][2], Math.sqrt(out[i + 1][2] ** 2 + 2 * 5 * 4)); return out;
}

/** Drives a CarSim along points or straight at a target. Also used by the test driver. */
export class Driver {
  constructor(ground, spec) { this.sim = new CarSim(ground); this.sim.spec = spec; this.sim.setOptions({ smooth: false, help: 'full' }); this.inp = { throttle: 0, brake: 0, steer: 0, hand: false, analog: true }; this.path = []; this.i = 0; this.stuck = 0; this.back = 0; this.side = 1; }
  follow(path) { this.path = path; this.i = 0; }
  /** The nearest point on the path, searched a little ahead so loops do not confuse it. */
  seek() { const s = this.sim, P = this.path; let b = this.i, bd = 1e9; for (let i = this.i; i < Math.min(P.length, this.i + 14); i++) { const d = (P[i][0] - s.x) ** 2 + (P[i][1] - s.z) ** 2; if (d < bd) { bd = d; b = i; } } this.i = b; return Math.sqrt(bd); }
  /** Follow the path at up to `max` m/s. True at its end. */
  along(dt, max, wet) { const P = this.path; if (P.length < 2) { this.aim(dt, this.sim.x + Math.sin(this.sim.h) * 9, this.sim.z + Math.cos(this.sim.h) * 9, 0, wet); return true; } this.seek(); const s = this.sim, look = 5 + 0.55 * s.speed, q = P[Math.min(P.length - 1, this.i + Math.max(1, Math.round(look / 4)))], v = P[Math.min(P.length - 1, this.i + Math.round(s.speed * 0.12))][2]; this.aim(dt, q[0], q[1], Math.min(max, v), wet); return this.i >= P.length - 3; }
  aim(dt, x, z, want, wet) {
    const s = this.sim, dx = x - s.x, dz = z - s.z, d = Math.max(3, Math.hypot(dx, dz)), a = wrap(Math.atan2(dx, dz) - s.h), I = this.inp; I.hand = false;
    if (this.back > 0) { this.back -= dt; I.throttle = 0; I.brake = 1; I.steer = -Math.sign(a || this.side); s.step(dt, I, wet); return; }
    if (Math.abs(a) > 2.1 && s.speed < 6 && want > 1 && !(this.turn > 0)) { this.turn = 9; this.phase = 1.5; }
    if (this.turn > 0) { // three-point turn: back up, then forward on full lock
      this.turn -= dt; this.phase -= dt; if (Math.abs(a) < 1 || want < 0.3) this.turn = 0; const rear = this.phase > 0; if (this.phase < -1.7) this.phase = 1.5;
      I.throttle = rear ? 0 : s.vf < 4 ? 0.6 : 0; I.brake = rear && s.vf > -4 ? 1 : 0; I.steer = Math.sign(a) * (rear ? -1 : 1); s.step(dt, I, wet); return;
    }
    const lim = Math.min(0.6, Math.atan((s.spec.wb * s.spec.mu * G) / (s.speed ** 2 + 4)) + 0.11); I.steer = clamp(Math.atan((2 * s.spec.wb * Math.sin(clamp(a, -1.5, 1.5))) / d) / lim, -1, 1); if (Math.abs(a) > 1.2) want = Math.min(want, 5);
    const e = want - s.vf; I.throttle = want > 0.3 ? clamp(e * 0.5 + 0.12, 0, 1) : 0; I.brake = s.vf > 0.4 && (want < 0.3 || e < -0.8) ? clamp(-e * 0.28 + (want < 0.3 ? 0.35 : 0), 0, 1) : 0; if (I.brake) I.throttle = 0; s.step(dt, I, wet);
    if (want > 3 && s.speed < 0.8) { this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; this.back = 1.5; this.side = -this.side; } } else this.stuck = Math.max(0, this.stuck - dt * 2);
  }
}

export class Police {
  constructor({ world, roads, ground, law, events, traffic, random = Math.random }) { Object.assign(this, { w: world, roads, ground, law, events, traffic, random }); this.units = []; this.trail = []; this.tracks = []; this.id = 0; this.clock = 0; this.routeAt = 0; this.blockAt = 0; this.spikes = null; }
  clear() { this.units = []; this.trail = []; this.tracks = []; this.spikes = null; for (const c of this.traffic?.list || []) c.police = null; }
  /** Everyone who can see the player: pursuit units and patrol cars still in traffic. */
  get officers() { const o = this.units.map((u) => u.sim); for (const c of this.traffic?.list || []) if (c.police) o.push(c); return o; }
  get chasing() { return this.units.filter((u) => u.mode !== 'return'); }
  say(text) { this.events?.emit('radio', { text }); }

  add(x, z, h, mode, spec, v = 0, y = undefined) { const u = new Driver(this.ground, spec || FLEET[this.id % 3 === 2 ? 1 : 0]); u.sim.place(x, z, h, y); u.sim.vf = v; u.id = ++this.id; u.mode = mode; u.age = 0; u.lost = 0; this.units.push(u); return u; }
  /** Out of the player's sight, and never straight ahead of them. */
  hidden(x, z, p) { const d = Math.hypot(x - p.x, z - p.z), a = Math.abs(wrap(Math.atan2(x - p.x, z - p.z) - (p.speed > 2 ? p.h : p.look ?? p.h))); return d > 150 && (a > 0.9 || d > 330) && (d > 400 || !this.law.sight(p.x, p.z, x, z)); }
  spawn(p, at = p) {
    let best = null, tries = 0; for (let k = 0; k < 40 && tries < 5; k++) {
      const a = this.random() * Math.PI * 2, r = 170 + this.random() * 240, n = this.roads.nearest(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 5, 1); if (!n || !this.hidden(n.x, n.z, p) || this.units.some((u) => Math.hypot(u.sim.x - n.x, u.sim.z - n.z) < 15)) continue;
      const e = this.w.edges[n.e]; let h = n.h; if (this.ground.hit(n.x, n.z, 1.3, this.ground.height(n.x, n.z, 1e4))) continue; tries++; const way = this.roads.route(n, at); if (!way) continue; const q = way.pts; if (!e[5] && Math.cos(Math.atan2(q[4] - n.x, q[5] - n.z) - h) < 0) h += Math.PI;
      const cost = way.len; if (!best || cost < best.cost) best = { n, h, cost }; if (cost < 550) break; // close by road, not only as the crow flies
    }
    return best && this.add(best.n.x - Math.cos(best.h) * 1.7, best.n.z + Math.sin(best.h) * 1.7, best.h, 'pursue', undefined, 0, this.level(best.n));
  }
  /** Height of the road itself, so a car is never put on the bridge above it. */
  level(n) { const h = this.w.edges[n.e][10]; return (h ? h[Math.min(h.length - 1, n.k / 2)] / 100 : terrain(this.w, n.x, n.z)) + 0.6; }
  /** Turns a patrol car in traffic into a pursuit car where it stands. */
  dispatch(c) { const L = this.traffic.list, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); const u = this.add(c.x, c.z, c.h, 'pursue', c.police, c.v); u.sim.y = c.y; c.police = null; return u; }

  update(dt, p, { wet = false } = {}) {
    this.clock += dt; const law = this.law, stars = law.stars, last = this.trail[this.trail.length - 1]; if (!law.on) { if (this.units.length || this.spikes) this.clear(); return; }
    if (!last || Math.hypot(p.x - last[0], p.z - last[1]) > 4) { this.trail.push([p.x, p.z]); if (this.trail.length > 110) this.trail.shift(); this.tracks = smoothPath(this.trail.flat(), 0, 1); }
    this.patrols(p); const active = this.chasing;
    if (stars) { if (active.length < WANT[stars] && (this.units.length < MOST || this.units.some((v) => v.mode === 'return')) && this.clock > (this.next || 0)) { this.next = this.clock + (active.length ? 2.5 : 0.5); const spot = law.last || p, near = (this.traffic?.list || []).filter((c) => c.police && Math.hypot(c.x - spot.x, c.z - spot.z) < 260).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))[0]; const u = this.units.find((v) => v.mode === 'return' && (this.units.length >= MOST || !near)) || (near ? this.dispatch(near) : this.spawn(p, spot)); if (u) { u.mode = 'pursue'; u.age = 0; if (active.length === 0) this.say('Unit responding'); } } if (stars >= 3 && law.seen && !p.onFoot && this.clock > this.blockAt) this.roadblock(p, stars); }
    else for (const u of active) { u.mode = 'return'; u.path = []; }
    const chase = this.units.filter((u) => u.mode === 'pursue').sort((a, b) => Math.hypot(a.sim.x - p.x, a.sim.z - p.z) - Math.hypot(b.sim.x - p.x, b.sim.z - p.z)); chase.forEach((u, i) => { if (u.slot === undefined || u.slot >= chase.length || chase.some((o) => o !== u && o.slot === u.slot)) u.slot = i; });
    for (const u of this.units) { u.age += dt; if (u.mode !== 'pursue') u.place = undefined; this.steer(u, dt, p, stars, wet); } this.contact(p, dt); this.strip(p); if (this.traffic?.collide) for (const u of this.units) this.traffic.collide(u.sim);
    this.units = this.units.filter((u) => { const d = Math.hypot(u.sim.x - p.x, u.sim.z - p.z); u.lost = d > 520 ? u.lost + dt : 0; return !(u.mode === 'return' && d > 160 && (this.hidden(u.sim.x, u.sim.z, p) || d > 420)) && u.lost < 6 && !(u.idle > 9 && this.hidden(u.sim.x, u.sim.z, p)) && Number.isFinite(u.sim.x); });
  }
  /** A couple of ordinary traffic cars are patrol cars. They obey every rule until called. */
  patrols(p) { const L = this.traffic?.list; if (!L) return; let n = 0; for (const c of L) if (c.police) n++; if (n >= PATROLS || this.clock < (this.patrolAt || 0)) return; this.patrolAt = this.clock + 3; const c = L.find((q) => !q.police && !(q.hl > 2.9) && this.hidden(q.x, q.z, p)); if (c) c.police = FLEET[this.id++ % 3 === 2 ? 1 : 0]; }

  plan(u, x, z) { if (this.clock < this.routeAt) return false; this.routeAt = this.clock + 0.12; if (u.goal && u.path.length && u.i < u.path.length - 3 && u.seek() < 14 && Math.hypot(u.goal[0] - x, u.goal[1] - z) < 25) { u.planAt = this.clock + 1.5; return true; } const s = u.sim, r = this.roads.route({ x: s.x, z: s.z }, { x, z }); u.planAt = this.clock + 2.2 + this.random(); u.goal = [x, z]; if (!r) return false; const P = r.pts; u.follow(smoothPath([s.x, s.z, ...P.slice(P.length > 4 ? 2 : 0)], 1.6, s.spec.mu)); return true; }
  steer(u, dt, p, stars, wet) {
    const s = u.sim, law = this.law, skill = SKILL[stars], d = Math.hypot(p.x - s.x, p.z - s.z); u.lights = u.mode !== 'return'; if (u.mode === 'block') { u.inp.throttle = u.inp.steer = 0; u.inp.brake = 0; u.inp.hand = true; s.step(dt, u.inp, wet); const past = Math.cos(Math.atan2(s.x - p.x, s.z - p.z) - p.h) < -0.2 && d > 12 && p.speed > 3; if (past || !law.seen || u.age > 45) { u.mode = 'pursue'; u.age = 0; } return; }
    if (u.mode === 'return') { if (u.path.length < 2 || u.i >= u.path.length - 3) { const a = Math.atan2(s.x - p.x, s.z - p.z) + (this.random() - 0.5) * 1.6; this.plan(u, s.x + Math.sin(a) * 500, s.z + Math.cos(a) * 500); } u.along(dt, 13, wet); return; }
    let block = 1e9; for (const o of this.units) if (o !== u) { const dx = o.sim.x - s.x, dz = o.sim.z - s.z, f = dx * Math.sin(s.h) + dz * Math.cos(s.h), r = Math.abs(dx * Math.cos(s.h) - dz * Math.sin(s.h)); if (f > 0 && f < 6 + s.speed && r < 1.9) block = Math.min(block, Math.max(0, o.sim.vf) + (f - 7) * 0.8); }
    u.idle = s.speed < 1 && d > 40 ? (u.idle || 0) + dt : 0; if (u.idle > 2.5) block = 1e9; block = Math.min(block, this.ease?.(s, u) ?? 1e9); // near crowds and schools they ease off, whatever the player does
    // two units nose to nose: one of them has to push on
    const top = (s.spec.top - 2) * skill, seen = law.seen, T = this.tracks, goal = seen ? p : law.last || p;
    if (seen && d < 32 && (d < 14 || law.sight(s.x, s.z, p.x, p.z))) { // close: take a place around the car
      const fx = Math.sin(p.h), fz = Math.cos(p.h), slow = p.speed < 4 && stars > 1, q = stars <= 1 ? [-9 - 6.5 * u.slot, 0] : stars === 2 ? [-5.6 - 7 * u.slot, 0] : SLOTS[u.slot] || [-24, 0];
      if (p.onFoot) { const gap = d - 6.5 - 2.5 * u.slot; u.aim(dt, p.x, p.z, gap < 0 ? 0 : Math.min(11, block, p.speed + gap * 0.5, Math.sqrt(8 * gap)), wet); return; }
      if (slow) { // stopped: take the nearest free place around the car
        const free = AROUND.map(([f, l], i) => ({ i, x: p.x + fx * f + fz * l, z: p.z + fz * f - fx * l })).filter((o) => !this.units.some((v) => v !== u && v.place === o.i)).map((o) => ({ ...o, d: Math.hypot(o.x - s.x, o.z - s.z) + (o.i === u.place ? -2 : 0) + (o.i > 3 ? 12 : 0) })).sort((m, n) => m.d - n.d)[0];
        u.place = free?.i; const e = free ? Math.hypot(free.x - s.x, free.z - s.z) : 0; if (!free || e < 1.6 || d < 5.2 && s.speed < 2) u.aim(dt, s.x + Math.sin(s.h) * 9, s.z + Math.cos(s.h) * 9, 0, wet); else u.aim(dt, free.x, free.z, Math.min(clamp(e * 0.6, 1.8, 9), Math.max(0, block - 0)), wet); u.path = []; return;
      }
      u.place = undefined;
      const tx = p.x + fx * q[0] + fz * q[1], tz = p.z + fz * q[0] - fx * q[1], ahead = (tx - s.x) * fx + (tz - s.z) * fz, side = Math.abs((tx - s.x) * fz - (tz - s.z) * fx), lead = 4 + 0.5 * s.speed; let v = clamp(p.speed + ahead * 0.7, 0, Math.min(top, p.speed + 9)); if (stars >= 3 && q[0] > 2 && side < 1.4 && ahead < 3) v = Math.max(0, p.speed - 3.5); // in front and in line: brake gently and box them in
      if (q[0] < 0 && ahead < 0.5 && p.speed < 1) v = 0; if (side < 1.5 && Math.abs(ahead) < 1.2 && p.speed < 1) v = 0;
      u.aim(dt, tx + fx * lead, tz + fz * lead, Math.min(v, block), wet); u.path = []; return;
    }
    if (seen || law.unseen < 3) { let b = -1, bd = 26 * 26; for (let i = T.length - 1; i >= 0; i--) { const e = (T[i][0] - s.x) ** 2 + (T[i][1] - s.z) ** 2; if (e < bd) { bd = e; b = i; } } if (b >= 0 && b < T.length - 1) { u.path = T.slice(b); u.i = 0; u.along(dt, Math.min(top, p.speed + 6 + d * 0.16, block), wet); u.planAt = 0; return; } }
    if (!u.path.length || this.clock > (u.planAt || 0) && (seen || !u.search) || u.i >= u.path.length - 3) { if (!seen && Math.hypot(goal.x - s.x, goal.z - s.z) < 60 || u.search) { const a = this.random() * 6.283, r = Math.max(50, law.area) * Math.sqrt(this.random()); if (this.plan(u, goal.x + Math.sin(a) * r, goal.z + Math.cos(a) * r)) u.search = true; } else this.plan(u, goal.x, goal.z); } if (seen) u.search = false;
    u.along(dt, Math.min(u.search ? 15 : top, block), wet);
  }

  /** Cars push each other. Only a player who drives into a patrol car is blamed. */
  contact(p, dt) {
    for (const u of this.units) { u.cool = Math.max(0, (u.cool || 0) - dt); const dx = p.x - u.sim.x, dz = p.z - u.sim.z, l = Math.hypot(dx, dz) || 1, f = Math.sin(u.sim.h), g = Math.cos(u.sim.h), came = ((f * u.sim.vf + g * u.sim.vl) * dx + (g * u.sim.vf - f * u.sim.vl) * dz) / l; u.came = Math.max(came, (u.came || 0) - 12 * dt); } const hit = (a, A, b, B, blame) => { const o = overlap(a, A, b, B); if (!o) return; const [nx, nz, dep, arm, arm2] = o, ma = A.mass, mb = B.mass, k = mb / (ma + mb); a.x += nx * dep * k; a.z += nz * dep * k; b.x -= nx * dep * (1 - k); b.z -= nz * dep * (1 - k); const va = [Math.sin(a.h) * a.vf + Math.cos(a.h) * a.vl, Math.cos(a.h) * a.vf - Math.sin(a.h) * a.vl], vb = [Math.sin(b.h) * b.vf + Math.cos(b.h) * b.vl, Math.cos(b.h) * b.vf - Math.sin(b.h) * b.vl], rel = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (rel >= 0) return; const j = -rel * 1.15; shove(a, nx * j * k, nz * j * k, arm); shove(b, -nx * j * (1 - k), -nz * j * (1 - k), arm2); blame?.(-(va[0] * nx + va[1] * nz), vb[0] * nx + vb[1] * nz, -rel); };
    if (p.sim && !p.onFoot) for (const u of this.units) hit(p.sim, p.sim.spec, u.sim, u.sim.spec, (mine, theirs, rel) => { const cut = u.sim.vf < p.speed && Math.cos(u.sim.h - p.h) > 0.5; if (mine > 3 && mine > theirs + 1 && mine > u.came * 1.5 && rel > (cut ? 7 : 4) && !u.cool) { u.cool = 3; this.events?.emit('collision', { speed: rel, police: true, car: p.car }); } });
    for (let i = 0; i < this.units.length; i++) for (let j = i + 1; j < this.units.length; j++) hit(this.units[i].sim, this.units[i].sim.spec, this.units[j].sim, this.units[j].sim.spec);
  }

  /** Two cars across the road well ahead, with a spike strip in front from four stars. */
  roadblock(p, stars) {
    this.blockAt = this.clock + 9; const n = this.roads.nearest(p.x, p.z, 4, 1, p.y); if (!n || p.speed < 6 || this.units.some((u) => u.mode === 'block')) return false; let e = n.e, dir = Math.cos(p.h - n.h) >= 0 ? 1 : -1, len = 0; const w = this.w;
    for (let k = 0; k < 40 && len < 330; k++) { const E = w.edges[e], node = dir > 0 ? E[1] : E[0], q = E[9], m = q.length, h = dir > 0 ? Math.atan2(q[m - 2] - q[m - 4], q[m - 1] - q[m - 3]) : Math.atan2(q[0] - q[2], q[1] - q[3]); let best = null, ba = 0.7; for (const [i, d] of this.roads.out[node]) { if (i === e || w.edges[i][2] > 4) continue; const r = w.edges[i][9], z = r.length, g = d > 0 ? Math.atan2(r[2] - r[0], r[3] - r[1]) : Math.atan2(r[z - 4] - r[z - 2], r[z - 3] - r[z - 1]), t = Math.abs(wrap(g - h)); if (t < ba) { ba = t; best = [i, d]; } } if (!best) return false; [e, dir] = best; len += this.roads.len[e]; }
    const E = w.edges[e]; if (len < 230 || E[8] & 1 || E[6] < 30) return false; const q = E[9], a = Math.floor(q.length / 4) * 2, b = Math.min(q.length - 2, a + 2), i0 = b === a ? a - 2 : a, x = (q[i0] + q[b]) / 20, z = (q[i0 + 1] + q[b + 1]) / 20, h = Math.atan2(q[b] - q[i0], q[b + 1] - q[i0 + 1]) + (dir > 0 ? 0 : Math.PI), d = Math.hypot(x - p.x, z - p.z); if (d < 170 || d < 300 && this.law.sight(p.x, p.z, x, z)) return false;
    const spare = this.units.filter((v) => v.mode !== 'block' && Math.hypot(v.sim.x - p.x, v.sim.z - p.z) > 220 && this.hidden(v.sim.x, v.sim.z, p)).slice(0, 2); if (this.units.length - spare.length + 2 > MOST) return false; this.units = this.units.filter((v) => !spare.includes(v));
    const hw = E[6] / 10, rx = -Math.cos(h), rz = Math.sin(h); for (const s of [-1, 1]) { const o = s * Math.max(1.6, hw * 0.55); this.add(x + rx * o, z + rz * o, h + Math.PI / 2 + s * 0.25, 'block', undefined, 0, terrain(w, x, z) + 0.6); }
    if (stars >= 4) this.spikes = { x: x - Math.sin(h) * 16, z: z - Math.cos(h) * 16, h, half: hw * 0.8, t: 45, y: this.ground.height(x, z, 1e4) }; this.blockAt = this.clock + 40; this.say(stars >= 4 ? 'Roadblock and spike strip in place' : 'Roadblock in place'); return true;
  }
  strip(p) { const k = this.spikes; if (!k) return; if (!this.units.some((u) => u.mode === 'block')) { this.spikes = null; return; } if (p.onFoot) return; const dx = p.x - k.x, dz = p.z - k.z, along = dx * Math.sin(k.h) + dz * Math.cos(k.h), across = Math.abs(dx * Math.cos(k.h) - dz * Math.sin(k.h)); if (Math.abs(along) < 1.2 && across < k.half && Math.abs(p.y - k.y) < 3 && !p.car?.flat) this.events?.emit('spiked', { car: p.car }); }
}
