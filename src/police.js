// Bothell Police: patrols hidden in ordinary traffic, pursuit, boxing in, roadblocks and the search.
// Units are real physics cars. This file has no drawing in it; police-view.js shows the units.
import { CarSim } from './physics.js';
import { CARS } from './vehicles.js';
import { overlap, shove } from './net.js';
import { terrain } from './data.js';
import { Planner } from './pursuit.js';

const G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), base = (id) => CARS.find((c) => c.id === id), punch = (c, k) => c.tq.map(([r, t]) => [r, Math.round(t * k)]);
/** Patrol vehicles. Real names in plain text on our own body shapes; figures marked in `source`. */
export const FLEET = [
  { ...base('cascade'), id: 'police-suv', name: 'Ford Police Interceptor Utility', maker: 'Ford', model: 'Police Interceptor Utility', year: 2021, mass: 2230, tq: punch(base('cascade'), 1.6), top: 61, mu: 1.0, roof: 1.77, L: 5.05, W: 2.0, sill: 0.34, cg: 0.62, police: true, source: 'All-wheel-drive utility with the 400 hp V6. Weight, torque curve, grip and top speed are estimates.' },
  { ...base('alder'), id: 'police-sedan', name: 'Dodge Charger Pursuit', maker: 'Dodge', model: 'Charger Pursuit', year: 2021, drivetrain: 'AWD', bias: 0.45, mass: 2000, tq: punch(base('alder'), 2.15), top: 64, mu: 1.03, L: 5.04, W: 1.9, police: true, source: 'All-wheel-drive sedan with the 370 hp V8. Weight, torque curve, grip and top speed are estimates.' },
];
const TRUCK = { rratio: 4, idling: 600, stall: 1800, final: 3.9, police: true };
/** For five stars. SWAT comes first; after ten minutes of it the National Guard does. seats: how many get out; coat: colour. */
export const HEAVY = [
  { ...base('cascade'), id: 'swat-suv', name: 'Chevrolet Tahoe PPV', maker: 'Chevrolet', model: 'Tahoe PPV, SWAT', year: 2022, corps: 'swat', seats: 2, coat: '#191b1e', mass: 2560, tq: punch(base('cascade'), 2.0), top: 60, mu: 1.02, L: 5.35, W: 2.06, wb: 3.07, roof: 1.93, sill: 0.38, g: [-2.55, -2.2, 0.55, 1.2], cg: 0.66, police: true, source: 'Full-size SUV with the 355 hp V8. Weight, size, torque curve, grip and top speed are estimates.' },
  { ...base('hauler'), ...TRUCK, id: 'swat-truck', name: 'Lenco BearCat', maker: 'Lenco', model: 'BearCat G3', year: 2020, corps: 'swat', seats: 4, coat: '#22262a', body: 'suv', bed: false, mass: 7800, tq: punch(base('hauler'), 3.6), top: 46, mu: 0.92, L: 6.1, W: 2.4, wb: 3.7, r: 0.5, sill: 0.62, belt: 1.62, hood: 1.5, deck: 1.66, roof: 2.62, g: [-3.0, -2.94, 1.02, 1.42], cg: 1.0, source: 'Armoured truck on a Ford F-550 frame. Every figure is an estimate, and it is quicker than the real one so that it can take part in a chase.' },
  { ...base('hauler'), ...TRUCK, id: 'guard-humvee', name: 'AM General HMMWV', maker: 'AM General', model: 'M1151', year: 2010, corps: 'guard', seats: 3, coat: '#5a5a41', body: 'suv', bed: false, turret: true, mass: 4900, tq: punch(base('hauler'), 2.6), top: 48, mu: 0.98, L: 4.93, W: 2.2, wb: 3.3, r: 0.47, sill: 0.6, belt: 1.3, hood: 1.24, deck: 1.3, roof: 1.95, g: [-2.3, -1.75, 0.62, 0.86], cg: 0.72, offroad: 1, source: 'Up-armoured four-door. Every figure is an estimate, and it is quicker than the real one so that it can take part in a chase.' },
  { ...base('hauler'), ...TRUCK, id: 'guard-truck', name: 'Oshkosh JLTV', maker: 'Oshkosh', model: 'JLTV', year: 2021, corps: 'guard', seats: 4, coat: '#6a6447', body: 'suv', bed: false, turret: true, mass: 7200, tq: punch(base('hauler'), 3.6), top: 48, mu: 0.96, L: 6.2, W: 2.5, wb: 3.9, r: 0.55, sill: 0.8, belt: 1.72, hood: 1.6, deck: 1.72, roof: 2.6, g: [-1.9, -1.6, 0.9, 1.3], cg: 1.0, offroad: 1, source: 'Light tactical vehicle. Every figure is an estimate, and it is quicker than the real one so that it can take part in a chase.' },
];
const RANK = { patrol: 0, swat: 1, guard: 2 }, corpsOf = (u) => u.sim.spec.corps || 'patrol';
export const GUARD_AFTER = 600; // seconds at five stars
const WANT = [0, 1, 3, 5, 8, 11], MOST = 11, PATROLS = 2, SKILL = [0.85, 0.92, 1.02, 1.1, 1.18, 1.28]; // more stars, more of them, and harder
const SLOTS = [[-5.6, 0], [0.5, 2.5], [6.4, 0.4], [0.5, -2.5], [-11, 1.2], [-11, -1.4], [-16.5, 0], [-22, 0.8]]; // behind, left, ahead, right, then a queue

const AROUND = [[-6.4, 0], [6.8, 0], [0.6, 3.2], [0.6, -3.2], [-7, 3.6], [7.4, -3.6], [-13, 0.4], [13.4, 0]]; // places around a stopped car

/** Smooth points every 4 m along a road polyline, keeping right, with a safe speed for each. */
export function smoothPath(pts, right = 1.7, mu = 1) {
  const P = []; let carry = 0; for (let i = 2; i < pts.length; i += 2) { const ax = pts[i - 2], az = pts[i - 1], dx = pts[i] - ax, dz = pts[i + 1] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue; for (let s = carry; s < l; s += 4) P.push([ax + (dx * s) / l - (dz / l) * right, az + (dz * s) / l + (dx / l) * right]); carry = (4 - ((l - carry) % 4)) % 4; }
  if (pts.length > 3) P.push([pts[pts.length - 2], pts[pts.length - 1]]); if (P.length < 2) return []; const out = P.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = -2; k <= 2; k++) { const q = P[clamp(i + k, 0, P.length - 1)]; x += q[0]; z += q[1]; n++; } return [x / n, z / n, 66]; });
  for (let i = 2; i < out.length - 2; i++) { const a = out[i - 2], b = out[i], c = out[i + 2], t = Math.abs(wrap(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))), l = Math.max(2, Math.hypot(c[0] - a[0], c[1] - a[1]) / 2); let k = t / l; if (t < 0.22 && i > 7 && i < out.length - 8) { const d = out[i - 7], e = out[i + 7]; k = Math.min(k, Math.abs(wrap(Math.atan2(e[0] - b[0], e[1] - b[1]) - Math.atan2(b[0] - d[0], b[1] - d[1]))) / 28 + 0.0008); } // a slight kink in the map is not a bend
    b[2] = Math.sqrt((0.72 * mu * G) / Math.max(k - 0.002, 0.0016)); }
  for (let i = out.length - 2; i >= 0; i--) out[i][2] = Math.min(out[i][2], Math.sqrt(out[i + 1][2] ** 2 + 2 * 5 * 4)); return out;
}

/** Drives a CarSim along points or straight at a target. Also used by the test driver. */
export class Driver {
  constructor(ground, spec) { this.sim = new CarSim(ground); this.sim.spec = spec; this.sim.setOptions({ smooth: false, help: 'full' }); this.inp = { throttle: 0, brake: 0, steer: 0, hand: false, analog: true }; this.path = []; this.i = 0; this.stuck = 0; this.back = 0; this.side = 1; }
  follow(path) { this.path = path; this.i = 0; }
  /** The nearest point on the path, searched a little ahead so loops do not confuse it. */
  seek() { const s = this.sim, P = this.path; let b = this.i, bd = 1e9; for (let i = this.i; i < Math.min(P.length, this.i + 14); i++) { const d = (P[i][0] - s.x) ** 2 + (P[i][1] - s.z) ** 2; if (d < bd) { bd = d; b = i; } } this.i = b; return Math.sqrt(bd); }
  /** Follow the path at up to `max` m/s. True at its end. */
  along(dt, max, wet) { const P = this.path; if (P.length < 2) { this.aim(dt, this.sim.x + Math.sin(this.sim.h) * 9, this.sim.z + Math.cos(this.sim.h) * 9, 0, wet); return true; } this.seek(); const s = this.sim, look = 5 + 0.55 * s.speed, q = P[Math.min(P.length - 1, this.i + Math.max(1, Math.round(look / 4)))], v = P[Math.min(P.length - 1, this.i + Math.round(s.speed * 0.12))][2]; let x = q[0], z = q[1]; if (this.off) { const a = P[Math.max(0, this.i)], h = Math.atan2(q[0] - a[0], q[1] - a[1]); x += Math.cos(h) * this.off; z -= Math.sin(h) * this.off; } this.aim(dt, x, z, Math.min(max, v), wet); return this.i >= P.length - 3; }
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
  /** trust: seconds after losing sight that everyone still knows where the player must be: longer on a freeway, which has few ways off. */
  constructor({ world, roads, ground, law, events, traffic, random = Math.random }) { Object.assign(this, { w: world, roads, ground, law, events, traffic, random }); this.brain = new Planner(world, roads); this.F = null; this.trust = 3.5; this.units = []; this.trail = []; this.tracks = []; this.id = 0; this.clock = 0; this.routeAt = 0; this.blockAt = 0; this.spikes = null; this.five = 0; }
  /** 0 patrol cars, 1 SWAT, 2 National Guard. */
  get tier() { return this.law.stars < 5 ? 0 : this.five >= GUARD_AFTER ? 2 : 1; }
  /** What the next car that is sent should be. */
  pick() { const t = this.tier; if (!t) return FLEET[this.id % 3 === 2 ? 1 : 0]; const k = t === 2 ? 'guard' : 'swat', mine = this.units.filter((u) => corpsOf(u) === k && u.mode !== 'down'), heavy = mine.filter((u) => u.sim.spec.mass > 7000).length; if (t === 1 && mine.length > 4) return FLEET[this.id % 2]; return HEAVY.find((c) => c.corps === k && c.mass > 7000 === (heavy < 2 && this.id % 3 === 0)); }
  clear() { this.five = 0; this.units = []; this.trail = []; this.tracks = []; this.spikes = null; this.F = null; this.trust = 3.5; this.thinkAt = this.pitAt = 0; for (const c of this.traffic?.list || []) c.police = null; }
  /** Everyone who can see the player: pursuit units and patrol cars still in traffic. */
  get officers() { const o = this.units.map((u) => u.sim); for (const c of this.traffic?.list || []) if (c.police) o.push(c); return o; }
  get chasing() { return this.units.filter((u) => u.mode !== 'return' && u.mode !== 'down'); }
  say(text) { this.events?.emit('radio', { text }); }

  add(x, z, h, mode, spec, v = 0, y = undefined) { const u = new Driver(this.ground, spec || this.pick()); u.sim.place(x, z, h, y); u.sim.vf = v; u.id = ++this.id; u.mode = mode; u.age = 0; u.lost = 0; this.units.push(u); return u; }
  /** Out of the player's sight, and never straight ahead of them. */
  hidden(x, z, p) { const b = this.w.bounds; if (b && (x < b[0] + 60 || x > b[2] - 60 || z < b[1] + 60 || z > b[3] - 60)) return false; const d = Math.hypot(x - p.x, z - p.z), a = Math.abs(wrap(Math.atan2(x - p.x, z - p.z) - (p.speed > 2 ? p.h : p.look ?? p.h))); return d > 150 && (a > 0.9 || d > 330) && (d > 400 || a > 1.9 && d > 230 || !this.law.sight(p.x, p.z, x, z)); }
  spawn(p, at = p) {
    const fast = this.fast(p, at); if (fast) return fast; this.goalAt = null; let best = null, tries = 0; for (let k = 0; k < 40 && tries < 5; k++) {
      const a = this.random() * Math.PI * 2, r = 170 + this.random() * 240, n = this.roads.nearest(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 5, 1); if (!n || !this.hidden(n.x, n.z, p) || this.units.some((u) => Math.hypot(u.sim.x - n.x, u.sim.z - n.z) < 15)) continue;
      const e = this.w.edges[n.e]; let h = n.h; if (this.ground.hit(n.x, n.z, 1.3, this.ground.height(n.x, n.z, 1e4))) continue; tries++; const T = this.F?.at || (this.goalAt ||= this.brain.locate(at.x, at.z)); if (!T) break; const E = this.w.edges[T.e], R = this.brain.reach({ x: n.x, z: n.z, h, speed: 0 }, 55, [E[0], E[1]]); if (!R) continue; const end = [E[0], E[1]].filter((q) => R.cost.has(q)).sort((a, b) => R.cost.get(a) - R.cost.get(b))[0], way = end !== undefined && R.way(end); if (!way) continue; if (!e[5] && way[0][1] < 0) h += Math.PI;
      const cost = R.cost.get(end); if (!best || cost < best.cost) best = { n, h, cost }; if (cost < 26) break; // close by road, not only as the crow flies
    }
    return best && this.add(best.n.x - Math.cos(best.h) * 1.7, best.n.z + Math.sin(best.h) * 1.7, best.h, 'pursue', undefined, 0, this.level(best.n));
  }
  /** On a freeway they come up from behind at speed, or wait on the next ramps ahead. */
  fast(p, at) {
    const F = this.F, w = this.w; if (!F || w.edges[F.at.e][2] > 1 || p.speed < 6) return null; const taken = (x, z) => this.units.some((u) => Math.hypot(u.sim.x - x, u.sim.z - z) < 18), put = (e, k, v) => { const q = w.edges[e][9], x = q[k] / 10, z = q[k + 1] / 10, j = k + 2 < q.length ? k : k - 2, h = Math.atan2(q[j + 2] - q[j], q[j + 3] - q[j + 1]); if (taken(x, z) || !this.hidden(x, z, p)) return null; return this.add(x, z, h, 'pursue', undefined, v, this.level({ e, k: Math.max(2, k), x, z })); };
    if (this.random() < 0.45) for (const s of F.steps) { if (s.m < 330 || s.m > 1500) continue; for (const i of this.intoNode(s.node)) if (w.edges[i][2] === 1 && i !== s.e) { const u = put(i, 0, 12); if (u) return u; } }
    let e = F.at.e, back = F.at.s; for (let k = 0; k < 30 && back < 700; k++) { const q = w.edges[e][9]; for (let j = q.length - 2; j >= 0; j -= 2) { const d = Math.hypot(q[j] / 10 - p.x, q[j + 1] / 10 - p.z); if (d > 235 && d < 420) { const u = put(e, j, p.speed + 6); if (u) return u; } } const prev = this.intoNode(w.edges[e][0]).filter((i) => w.edges[i][2] <= 1).sort((a, b) => w.edges[a][2] - w.edges[b][2])[0]; if (prev === undefined) break; e = prev; back += this.roads.len[e]; } return null;
  }
  intoNode(n) { if (!this.into) { this.into = this.w.nodes.map(() => []); this.w.edges.forEach((e, i) => { if (e[2] < 6) this.into[e[1]].push(i); }); } return this.into[n]; }
  /** Height of the road itself, so a car is never put on the bridge above it. */
  level(n) { const h = this.w.edges[n.e][10]; return (h ? h[Math.min(h.length - 1, n.k / 2)] / 100 : terrain(this.w, n.x, n.z)) + 0.6; }
  /** Turns a patrol car in traffic into a pursuit car where it stands. */
  dispatch(c) { const L = this.traffic.list, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); const u = this.add(c.x, c.z, c.h, 'pursue', c.police, c.v); u.sim.y = c.y; c.police = null; return u; }

  update(dt, p, { wet = false } = {}) {
    this.clock += dt; const law = this.law, stars = law.stars, last = this.trail[this.trail.length - 1]; if (!law.on) { if (this.units.length || this.spikes) this.clear(); return; }
    if (!last || Math.hypot(p.x - last[0], p.z - last[1]) > 4) { this.trail.push([p.x, p.z]); if (this.trail.length > 110) this.trail.shift(); this.tracks = smoothPath(this.trail.flat(), 0, 1); }
    if (stars && this.clock > (this.thinkAt || 0)) { this.thinkAt = this.clock + 0.35; this.F = law.seen || law.unseen < this.trust ? this.brain.future(p, p.speed > 24 ? 2600 : 1200) : null; this.trust = this.F && this.w.edges[this.F.at.e][2] <= 1 ? 20 : 3.5; } this.patrols(p); this.relieve(dt, p); const active = this.chasing;
    const along = p.onFoot ? 0 : (this.traffic?.ghosts || []).filter((c) => c.lights && Math.hypot(c.x - p.x, c.z - p.z) < 90).length; // police after a friend beside the player are after both
    if (stars) { if (active.length + along < WANT[stars] && (this.units.length < MOST || this.units.some((v) => v.mode === 'return' && RANK[corpsOf(v)] >= this.tier)) && this.clock > (this.next || 0)) { this.next = this.clock + (active.length ? (law.crimes && stars > 3 ? 0.9 : 2.5) : 0.4); const spot = law.last || p, near = (this.traffic?.list || []).filter((c) => c.police && Math.hypot(c.x - spot.x, c.z - spot.z) < 260).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))[0]; const u = this.units.find((v) => v.mode === 'return' && RANK[corpsOf(v)] >= this.tier && (this.units.length >= MOST || !near)) || (near && !this.tier ? this.dispatch(near) : this.units.length < MOST ? this.spawn(p, spot) : null); if (u) { u.mode = 'pursue'; u.age = 0; if (active.length === 0) this.say('Unit responding'); } } if (stars >= 3 && law.seen && !p.onFoot && this.clock > this.blockAt) this.roadblock(p, stars); }
    else for (const u of active) { u.mode = 'return'; u.path = []; }
    const chase = this.units.filter((u) => u.mode === 'pursue').sort((a, b) => Math.hypot(a.sim.x - p.x, a.sim.z - p.z) - Math.hypot(b.sim.x - p.x, b.sim.z - p.z)); chase.forEach((u, i) => { if (u.slot === undefined || u.slot >= chase.length || chase.some((o) => o !== u && o.slot === u.slot)) u.slot = i; });
    for (const u of this.units) { u.age += dt; if (u.mode !== 'pursue') u.place = undefined; this.steer(u, dt, p, stars, wet); } this.contact(p, dt); this.strip(p); if (this.traffic?.collide) for (const u of this.units) this.traffic.collide(u.sim);
    this.units = this.units.filter((u) => { const d = Math.hypot(u.sim.x - p.x, u.sim.z - p.z); u.lost = d > (p.speed > 22 ? 900 : 560) ? u.lost + dt : 0; u.out = u.sim.loose || u.sim.roll && Math.abs(u.sim.roll) > 1 ? (u.out || 0) + dt : 0; if (u.out > 5 && u.mode !== 'down') { u.mode = 'down'; u.lights = true; this.say('Unit down, sending another'); } return !(u.mode === 'return' && d > 160 && (this.hidden(u.sim.x, u.sim.z, p) || d > 420)) && u.lost < 7 && !(u.mode === 'down' && d > 140 && this.hidden(u.sim.x, u.sim.z, p)) && !(u.idle > 9 && this.hidden(u.sim.x, u.sim.z, p)) && Number.isFinite(u.sim.x); });
  }
  /** At five stars ordinary patrol cars hand over to SWAT one after another, and SWAT to the National Guard. */
  relieve(dt, p) {
    const was = this.tier; this.five = this.law.stars === 5 ? this.five + dt : 0; const t = this.tier; if (t !== this.told) { this.told = t; if (t === 2) this.say('The National Guard has been called in'); else if (t === 1) this.say('SWAT is on its way'); } if (!t || this.clock < (this.relieveAt || 0)) return; this.relieveAt = this.clock + (was === t ? 3 : 0.5);
    const same = this.units.filter((u) => RANK[corpsOf(u)] >= t).length; if (this.units.length < MOST - 1 || same >= (t === 2 ? MOST : 5)) return; const u = this.units.filter((v) => RANK[corpsOf(v)] < t && v.mode === 'pursue' && !v.men).sort((a, b) => Math.hypot(b.sim.x - p.x, b.sim.z - p.z) - Math.hypot(a.sim.x - p.x, a.sim.z - p.z))[0]; if (u) { u.mode = 'return'; u.path = []; }
  }
  /** A couple of ordinary traffic cars are patrol cars. They obey every rule until called. */
  patrols(p) { const L = this.traffic?.list; if (!L) return; let n = 0; for (const c of L) if (c.police) n++; if (n >= PATROLS || this.clock < (this.patrolAt || 0)) return; this.patrolAt = this.clock + 3; const c = L.find((q) => !q.police && !(q.hl > 2.9) && this.hidden(q.x, q.z, p)); if (c) c.police = FLEET[this.id++ % 3 === 2 ? 1 : 0]; }

  /** Would this car pass within three metres of a player on foot in the time it needs to stop? */
  brakesFor(s, p) { if (s.speed < 1.2 || p.down) return false; const f = Math.sin(s.h), g = Math.cos(s.h), dx = p.x - s.x, dz = p.z - s.z, vx = Math.sin(p.h) * p.speed - f * s.vf - g * s.vl, vz = Math.cos(p.h) * p.speed - g * s.vf + f * s.vl, t = clamp(-(dx * vx + dz * vz) / (vx * vx + vz * vz || 1), 0, 0.5 + s.speed / 6); return Math.hypot(dx + vx * t, dz + vz * t) < 3.6; }
  plan(u, x, z) { if (this.clock < this.routeAt) return false; this.routeAt = this.clock + 0.12; if (u.goal && u.path.length && u.i < u.path.length - 3 && u.seek() < 14 && Math.hypot(u.goal[0] - x, u.goal[1] - z) < 25) { u.planAt = this.clock + 1.5; return true; } const s = u.sim, r = this.roads.route({ x: s.x, z: s.z }, { x, z }); u.planAt = this.clock + 2.2 + this.random(); u.goal = [x, z]; if (!r) return false; const P = r.pts; u.follow(smoothPath([s.x, s.z, ...P.slice(P.length > 4 ? 2 : 0)], 1.6, s.spec.mu)); return true; }
  steer(u, dt, p, stars, wet) {
    const s = u.sim, law = this.law, skill = SKILL[stars], d = Math.hypot(p.x - s.x, p.z - s.z); u.lights = u.mode !== 'return'; if (u.mode === 'down' || u.crew) { u.inp.throttle = u.inp.steer = 0; u.inp.brake = 1; s.step(dt, u.inp, wet); return; } if (u.mode === 'block') { u.inp.throttle = u.inp.steer = 0; u.inp.brake = 0; u.inp.hand = true; s.step(dt, u.inp, wet); const past = Math.cos(Math.atan2(s.x - p.x, s.z - p.z) - p.h) < -0.2 && d > 12 && p.speed > 3; if (past || !law.seen || u.age > 45) { u.mode = 'pursue'; u.age = 0; } return; }
    if (u.mode === 'return') { if (u.path.length < 2 || u.i >= u.path.length - 3) { const a = Math.atan2(s.x - p.x, s.z - p.z) + (this.random() - 0.5) * 1.6; this.plan(u, s.x + Math.sin(a) * 500, s.z + Math.cos(a) * 500); } u.along(dt, 13, wet); return; }
    if (this.ram(u, dt, p, stars, d, wet)) return;
    if (p.onFoot && this.brakesFor(s, p)) { u.inp.throttle = u.inp.steer = 0; u.inp.brake = 1; u.inp.hand = false; s.step(dt, u.inp, wet); return; }
    let block = 1e9; for (const o of this.units) if (o !== u) { const dx = o.sim.x - s.x, dz = o.sim.z - s.z, f = dx * Math.sin(s.h) + dz * Math.cos(s.h), r = Math.abs(dx * Math.cos(s.h) - dz * Math.sin(s.h)); if (f > 0 && f < 6 + s.speed && r < 1.9) block = Math.min(block, Math.max(0, o.sim.vf) + (f - 7) * 0.8); }
    u.idle = s.speed < 1 && d > 40 ? (u.idle || 0) + dt : 0; if (u.idle > 2.5) block = 1e9; block = Math.min(block, this.ease?.(s, u) ?? 1e9); // near crowds and schools they ease off, whatever the player does
    // two units nose to nose: one of them has to push on
    const top = (s.spec.top - 2) * skill, seen = law.seen, T = this.tracks, goal = seen ? p : law.last || p;
    if (seen && d < 32 && (d < 14 || law.sight(s.x, s.z, p.x, p.z))) { // close: take a place around the car
      const fx = Math.sin(p.h), fz = Math.cos(p.h), slow = p.speed < 4 && stars > 1, q = stars <= 1 ? [-9 - 6.5 * u.slot, 0] : stars === 2 ? [-5.6 - 7 * u.slot, 0] : SLOTS[u.slot] || [-24, 0];
      if (p.onFoot) { const gap = d - 6.5 - 2.5 * u.slot; u.aim(dt, p.x, p.z, gap < 0 ? 0 : Math.min(Math.max(11, p.speed + 5), block, p.speed + gap * 0.5, Math.sqrt(8 * gap)), wet); return; }
      if (slow) { // stopped: take the nearest free place around the car
        const free = AROUND.map(([f, l], i) => ({ i, x: p.x + fx * f + fz * l, z: p.z + fz * f - fx * l })).filter((o) => !this.units.some((v) => v !== u && v.place === o.i)).map((o) => ({ ...o, d: Math.hypot(o.x - s.x, o.z - s.z) + (o.i === u.place ? -2 : 0) + (o.i > 3 ? 12 : 0) })).sort((m, n) => m.d - n.d)[0];
        u.place = free?.i; const e = free ? Math.hypot(free.x - s.x, free.z - s.z) : 0; if (!free || e < 1.6 || d < 5.2 && s.speed < 2) u.aim(dt, s.x + Math.sin(s.h) * 9, s.z + Math.cos(s.h) * 9, 0, wet); else u.aim(dt, free.x, free.z, Math.min(clamp(e * 0.6, 1.8, 9), Math.max(0, block - 0)), wet); u.path = []; return;
      }
      u.place = undefined; if (this.pit(u, dt, p, stars, d, wet)) return;
      const tx = p.x + fx * q[0] + fz * q[1], tz = p.z + fz * q[0] - fx * q[1], ahead = (tx - s.x) * fx + (tz - s.z) * fz, side = Math.abs((tx - s.x) * fz - (tz - s.z) * fx), lead = 4 + 0.5 * s.speed; let v = clamp(p.speed + ahead * 0.7, 0, Math.min(top, p.speed + 9)); if (stars >= 3 && q[0] > 2 && side < 1.4 && ahead < 3) v = Math.max(0, p.speed - 3.5); // in front and in line: brake gently and box them in
      if (q[0] < 0 && ahead < 0.5 && p.speed < 1) v = 0; if (side < 1.5 && Math.abs(ahead) < 1.2 && p.speed < 1) v = 0;
      u.aim(dt, tx + fx * lead, tz + fz * lead, Math.min(v, block), wet); u.path = []; return;
    }
    const know = seen || law.unseen < this.trust, F = this.F, loose = !F || F.at.off > 1.5; if (d > 60 && !s.air && !s.loose && u.inp.throttle > 0.85 && s.vf > 8 && s.vf < top && know) s.vf += 1.8 * dt; // they know these roads and their cars better than anyone
    if (know && (d < 48 || loose && d < 110) && this.clear4(u, p)) { // in the open: straight at where the player is about to be
      const t = Math.min(1.5, d / (s.speed + 8)), v = p.onFoot ? Math.min(9, 2 + d * 0.3) : p.speed + 5 + d * 0.3; this.swerve(u, dt, p); const x = p.x + Math.sin(p.h) * p.speed * t, z = p.z + Math.cos(p.h) * p.speed * t, h = Math.atan2(x - s.x, z - s.z); u.aim(dt, x + Math.cos(h) * u.off, z - Math.sin(h) * u.off, Math.min(top, v, block), wet); u.planAt = 0; u.path = []; u.search = false; return; }
    if (know && loose) { const T = this.tracks; let b = -1, bd = 20 * 20; for (let i = T.length - 1; i >= 0; i--) { const e = (T[i][0] - s.x) ** 2 + (T[i][1] - s.z) ** 2; if (e < bd) { bd = e; b = i; } } if (b >= 0 && b < T.length - 1) { u.path = T.slice(b); u.i = 0; u.along(dt, Math.min(top, p.speed + 6 + d * 0.16, block), wet); u.planAt = 0; return; } } // between buildings, off any road: the gap the player used is the one that is known to be wide enough
    if (know && F) {
      u.search = false; if (this.clock > (u.planAt || 0) && this.clock >= this.routeAt) this.think(u, p, stars); if (u.path.length > 1) { this.swerve(u, dt, p); const k = u.kind, want = k === 'lead' ? Math.max(3, p.speed - 4 - Math.max(0, d - 40) * 0.13) : k === 'cut' ? top : Math.min(top, p.speed + 9 + d * 0.22), end = u.i >= u.path.length - 4;
        if (end && k === 'cut') { const q = u.path[u.path.length - 1]; u.aim(dt, q[0] + Math.sin(s.h) * 4, q[1] + Math.cos(s.h) * 4, 0, wet); u.idle = 0; return; } if (!end) { u.along(dt, Math.min(want, block), wet); return; } u.planAt = Math.min(u.planAt, this.clock); } }
    if (!u.path.length || this.clock > (u.planAt || 0) && (seen || !u.search) || u.i >= u.path.length - 3) { if (!seen && Math.hypot(goal.x - s.x, goal.z - s.z) < 60 || u.search) { const a = this.random() * 6.283, r = Math.max(50, law.area) * Math.sqrt(this.random()); if (this.plan(u, goal.x + Math.sin(a) * r, goal.z + Math.cos(a) * r)) u.search = true; } else this.plan(u, goal.x, goal.z); } if (seen) u.search = false;
    u.along(dt, Math.min(u.search ? 15 : top, block), wet);
  }
  /** SWAT and the Guard drive straight into the player: from four stars in a car, at five on foot too. Bursts of a few seconds with a breather between. */
  ram(u, dt, p, stars, d, wet) {
    const s = u.sim, heavy = corpsOf(u) !== 'patrol'; if (!this.law.seen || d > 70 || stars < 4 || (!heavy && stars < 5) || (p.onFoot && (!heavy || stars < 5))) { u.ramT = 0; return false; }
    u.ramT = (u.ramT || 0) + dt; const cycle = u.ramT % 7; if (cycle > 4.2) return false; const t = Math.min(1.2, d / (s.speed + 6)), x = p.x + Math.sin(p.h) * p.speed * t, z = p.z + Math.cos(p.h) * p.speed * t;
    if (cycle < dt * 1.5 && d < 45) this.say(heavy ? 'Ramming!' : 'Taking them out!'); u.aim(dt, x, z, s.spec.top, wet); u.path = []; u.place = undefined; return true;
  }
  /** From three stars: a unit alongside the rear wheel turns in and spins the car round. */
  pit(u, dt, p, stars, d, wet) {
    if (!u.pit) { if (stars < 3 || u.slot > 1 || p.speed < 9 || p.speed > 34 || d > 14 || this.clock < (this.pitAt || 0) || this.units.some((o) => o.pit)) return false; const l = (u.sim.x - p.x) * Math.cos(p.h) - (u.sim.z - p.z) * Math.sin(p.h); u.pit = { t: 0, side: l >= 0 ? 1 : -1, on: 0 }; }
    const q = u.pit, s = u.sim, f = Math.sin(p.h), g = Math.cos(p.h), dx = s.x - p.x, dz = s.z - p.z, a = dx * f + dz * g, l = dx * g - dz * f; q.t += dt; if (q.t > 6 || p.speed < 6 || d > 18) { u.pit = null; this.pitAt = this.clock + 5; return false; } if (!q.on && a > -4.4 && a < -2.4 && Math.abs(l - q.side * 2.1) < 0.7) q.on = 1e-6; if (q.on && (q.on += dt) > 1.1) { u.pit = null; this.pitAt = this.clock + (stars > 4 ? 5 : 9); return false; }
    const tl = q.on ? -q.side * 0.6 : q.side * 2.1, ta = -3.3, lead = q.on ? 6 : 4 + s.speed * 0.45; u.aim(dt, p.x + f * (ta + lead) + g * tl, p.z + g * (ta + lead) - f * tl, clamp(p.speed + (ta - a) * 1.1 + (q.on ? 1.5 : 0), 0, s.spec.top), wet); u.path = []; return true;
  }
  /** Decides where a unit should go: the two nearest stay on the player's tail, the others try to get in front. */
  think(u, p, stars) {
    this.routeAt = this.clock + 0.1; const far = this.units.filter((o) => o.mode === 'pursue'), order = far.map((o) => [Math.hypot(o.sim.x - p.x, o.sim.z - p.z), o]).sort((a, b) => a[0] - b[0]).findIndex((q) => q[1] === u), taken = new Set(far.filter((o) => o !== u && o.kind === 'cut' && o.path.length).map((o) => o.node)), s = u.sim, r = this.brain.plan(s, p, this.F, { cut: stars > 1 && order > 0 && !p.onFoot && p.speed > 5, taken }) || this.brain.plan(s, p, this.F, { most: 200 }); u.planAt = this.clock + (r?.kind === 'cut' ? 1.8 : 1.1) + this.random() * 0.6; if (!r) { u.path = []; u.kind = ''; this.routeAt = 0; return; }
    if (r.kind === 'cut' && u.kind !== 'cut' && this.clock > (this.toldAt || 0)) { this.toldAt = this.clock + 14; const e = this.w.edges[this.F.steps.find((q) => q.node === r.node).e], n = this.w.names[e[3]]; this.say(n ? `Cutting them off on ${n}` : 'Cutting them off'); } u.kind = r.kind; u.node = r.node; const P = smoothPath(r.pts, 1.6, s.spec.mu * 1.15); let i = 0; while (i < P.length - 3 && Math.hypot(P[i][0] - s.x, P[i][1] - s.z) < 4 + s.speed * 0.3) i++; u.follow(i ? P.slice(i) : P); // the start is skipped: it is beside the car, not ahead of it
  }
  /** Can a car drive straight from this unit to the player? Looked at three times a second. */
  clear4(u, p) {
    if (this.clock < (u.lookAt || 0)) return u.open; u.lookAt = this.clock + 0.3; const s = u.sim, dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 4); u.open = false; if (Math.abs(p.y - s.y) > 2.5 + d * 0.16) return false; let y = s.y; for (let i = 1; i < n; i++) { const x = s.x + (dx * i) / n, z = s.z + (dz * i) / n, g = this.ground.height(x, z, y + 0.8); if (Math.abs(g - y) > 1.5 || this.ground.hit(x, z, 1.15, g)) return false; y = g; } return (u.open = Math.abs(p.y - y) < 2.5);
  }
  /** Round the cars in the way. off: metres to the left of the line the unit would otherwise drive. */
  swerve(u, dt, p) {
    const s = u.sim, f = Math.sin(s.h), g = Math.cos(s.h), far = 9 + s.speed * 1.5; let want = 0, near = far; for (const c of this.traffic?.list || []) { const dx = c.x - s.x, dz = c.z - s.z, a = dx * f + dz * g; if (a < 1 || a > near || Math.abs((c.y ?? s.y) - s.y) > 3) continue; const l = dx * g - dz * f, w = (c.hw || 1) + 1.5; if (Math.abs(l) > w + 0.6) continue; near = a; want = (u.off || 0) + (l > 0.2 ? l - w - 0.3 : l + w + 0.3); }
    u.off = (u.off || 0) + clamp(clamp(want, -4.5, 4.5) - (u.off || 0), -5 * dt, 5 * dt);
  }

  /** Cars push each other. Only a player who drives into a patrol car is blamed. */
  contact(p, dt) {
    for (const u of this.units) { u.cool = Math.max(0, (u.cool || 0) - dt); const dx = p.x - u.sim.x, dz = p.z - u.sim.z, l = Math.hypot(dx, dz) || 1, f = Math.sin(u.sim.h), g = Math.cos(u.sim.h), came = ((f * u.sim.vf + g * u.sim.vl) * dx + (g * u.sim.vf - f * u.sim.vl) * dz) / l; u.came = Math.max(came, (u.came || 0) - 12 * dt); } const hit = (a, A, b, B, blame) => { if (a.body && b.body) return; const o = overlap(a, A, b, B); if (!o) return; const [nx, nz, dep, arm, arm2] = o, ma = A.mass, mb = B.mass, k = mb / (ma + mb); a.x += nx * dep * k; a.z += nz * dep * k; b.x -= nx * dep * (1 - k); b.z -= nz * dep * (1 - k); const va = [Math.sin(a.h) * a.vf + Math.cos(a.h) * a.vl, Math.cos(a.h) * a.vf - Math.sin(a.h) * a.vl], vb = [Math.sin(b.h) * b.vf + Math.cos(b.h) * b.vl, Math.cos(b.h) * b.vf - Math.sin(b.h) * b.vl], rel = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (rel >= 0) return; const j = -rel * 1.15; shove(a, nx * j * k, nz * j * k, arm); shove(b, -nx * j * (1 - k), -nz * j * (1 - k), arm2); blame?.(-(va[0] * nx + va[1] * nz), vb[0] * nx + vb[1] * nz, -rel); };
    if (p.sim && !p.onFoot) for (const u of this.units) hit(p.sim, p.sim.spec, u.sim, u.sim.spec, (mine, theirs, rel) => { const cut = u.sim.vf < p.speed && Math.cos(u.sim.h - p.h) > 0.5; if (mine > 3 && mine > theirs + 1 && mine > u.came * 1.5 && rel > (cut ? 7 : 4) && !u.cool) { u.cool = 3; this.events?.emit('collision', { speed: rel, police: true, car: p.car }); } });
    for (let i = 0; i < this.units.length; i++) for (let j = i + 1; j < this.units.length; j++) hit(this.units[i].sim, this.units[i].sim.spec, this.units[j].sim, this.units[j].sim.spec);
  }

  /** The physics saw the player and a patrol car meet: mine and theirs are the speeds each closed at. */
  struck(u, p, mine, theirs, rel) { const cut = u.sim.vf < p.speed && Math.cos(u.sim.h - p.h) > 0.5; if (mine > 3 && mine > theirs + 1 && mine > (u.came || 0) * 1.5 && rel > (cut ? 7 : 4) && !u.cool) { u.cool = 3; this.events?.emit('collision', { speed: rel, police: true, car: p.car }); } }

  /** Two cars across the road well ahead, with a spike strip in front from four stars. */
  roadblock(p, stars) {
    this.blockAt = this.clock + 9; const n = this.roads.nearest(p.x, p.z, 4, 1, p.y); if (!n || p.speed < 6 || this.units.some((u) => u.mode === 'block')) return false; let e = n.e, dir = Math.cos(p.h - n.h) >= 0 ? 1 : -1, len = 0; const w = this.w;
    for (let k = 0; k < 40 && len < 330; k++) { const E = w.edges[e], node = dir > 0 ? E[1] : E[0], q = E[9], m = q.length, h = dir > 0 ? Math.atan2(q[m - 2] - q[m - 4], q[m - 1] - q[m - 3]) : Math.atan2(q[0] - q[2], q[1] - q[3]); let best = null, ba = 0.7; for (const [i, d] of this.roads.out[node]) { if (i === e || w.edges[i][2] > 4) continue; const r = w.edges[i][9], z = r.length, g = d > 0 ? Math.atan2(r[2] - r[0], r[3] - r[1]) : Math.atan2(r[z - 4] - r[z - 2], r[z - 3] - r[z - 1]), t = Math.abs(wrap(g - h)); if (t < ba) { ba = t; best = [i, d]; } } if (!best) return false; [e, dir] = best; len += this.roads.len[e]; }
    const E = w.edges[e]; if (len < 230 || E[8] & 1 || E[6] < 30) return false; const q = E[9], a = Math.floor(q.length / 4) * 2, b = Math.min(q.length - 2, a + 2), i0 = b === a ? a - 2 : a, x = (q[i0] + q[b]) / 20, z = (q[i0 + 1] + q[b + 1]) / 20, h = Math.atan2(q[b] - q[i0], q[b + 1] - q[i0 + 1]) + (dir > 0 ? 0 : Math.PI), d = Math.hypot(x - p.x, z - p.z); if (d < 170 || d < 300 && this.law.sight(p.x, p.z, x, z)) return false;
    const spare = this.units.filter((v) => v.mode !== 'block' && Math.hypot(v.sim.x - p.x, v.sim.z - p.z) > 220 && this.hidden(v.sim.x, v.sim.z, p)).slice(0, 2); if (this.units.length - spare.length + 2 > MOST) return false; this.units = this.units.filter((v) => !spare.includes(v));
    const hw = E[6] / 10, rx = -Math.cos(h), rz = Math.sin(h); for (const s of hw > 8 && this.units.length < MOST - 2 ? [-1, 0, 1] : [-1, 1]) { const o = s * Math.max(1.6, hw * 0.6); this.add(x + rx * o, z + rz * o, h + Math.PI / 2 + s * 0.25, 'block', undefined, 0, terrain(w, x, z) + 0.6); }
    if (stars >= 4) this.spikes = { x: x - Math.sin(h) * 16, z: z - Math.cos(h) * 16, h, half: hw * 0.8, t: 45, y: this.ground.height(x, z, 1e4) }; this.blockAt = this.clock + 40; this.say(stars >= 4 ? 'Roadblock and spike strip in place' : 'Roadblock in place'); return true;
  }
  strip(p) { const k = this.spikes; if (!k) return; if (!this.units.some((u) => u.mode === 'block')) { this.spikes = null; return; } if (p.onFoot) return; const dx = p.x - k.x, dz = p.z - k.z, along = dx * Math.sin(k.h) + dz * Math.cos(k.h), across = Math.abs(dx * Math.cos(k.h) - dz * Math.sin(k.h)); if (Math.abs(along) < 1.2 && across < k.half && Math.abs(p.y - k.y) < 3 && !p.car?.flat) this.events?.emit('spiked', { car: p.car }); }
}
