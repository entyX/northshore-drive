/**
 * People on foot and on bikes near the player: where they are, what they do and how they stay out of the way of cars.
 * Nobody can be hit. People step back or jump clear, the car is slowed, and in the last resort it goes past them.
 * No drawing here; walkers.js shows them.
 */
import { walkState, WALK } from './walk-time.js';
import { terrain } from './data.js';
import { FootNet, schoolHours } from './footpaths.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), BODY = 0.28;
/** Most people shown at once for each graphics setting. */
export const CROWD = { low: 24, medium: 60, high: 110, ultra: 170 };
const RANGE = 175, GONE = 215, TOPS = 14, WAITS = 40;

export class People {
  constructor({ w, ground, roads, life, random = Math.random }) {
    Object.assign(this, { w, ground, roads, random }); this.net = new FootNet(w, ground, roads); this.list = []; this.max = CROWD.high; this.time = 'day'; this.scale = 1; this.wanted = 0; this.pool = []; this.seats = []; this.id = 0; this.clock = 0; this.at = null; this.fill = 0; this.cars = []; this.q = [0, 0, 0]; this.walkers = []; if (life) this.setLife(life);
    this.schools = w.areas.filter((a) => a[0] === 3).map((a) => { const p = a[1]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return { p, x0: x0 / 10, z0: z0 / 10, x1: x1 / 10, z1: z1 / 10 }; });
  }
  /** Places to sit and wait. */
  setLife(life) {
    const seat = (x, z, h, kind) => this.seats.push({ x, z, h, kind, used: false }); this.seats = [];
    for (const [x, z, h] of life.benches) { const a = h / 100; for (const s of [-0.42, 0.42]) seat(x / 10 + Math.cos(a) * s, z / 10 - Math.sin(a) * s, a, 'bench'); } for (const [x, z, h] of life.tables) { const a = h / 100; for (const [s, l] of [[0.35, 0.62], [-0.35, -0.62], [-0.4, 0.62]]) seat(x / 10 + Math.sin(a) * s + Math.cos(a) * l, z / 10 + Math.cos(a) * s - Math.sin(a) * l, a - Math.sign(l) * Math.PI / 2, 'table'); }
    for (const [x, z, h] of this.w.bus) { const a = h / 100; for (const [s, l] of [[-0.9, -0.9], [0.4, -1.1], [2.6, -0.8]]) { const px = x / 10 + Math.cos(a) * s + Math.sin(a) * l, pz = z / 10 - Math.sin(a) * s + Math.cos(a) * l; if (!this.ground.hit(px, pz, 0.35, terrain(this.w, px, pz))) seat(px, pz, a, 'bus'); } }
    this.seatAt = new Map(); for (const s of this.seats) { const k = `${Math.floor(s.x / 100)},${Math.floor(s.z / 100)}`; (this.seatAt.get(k) || this.seatAt.set(k, []).get(k)).push(s); }
  }
  clear() { for (const p of this.list) if (p.seat) p.seat.used = false; this.list = []; this.pool = []; this.at = null; }

  // ---------------------------------------------------------- who is about
  /** Paths near the viewer with the number of people each should have. Spread over frames, so no frame waits for all of them. */
  survey(x, z) {
    if (!this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 25 || this.at[2] !== this.time) { const far = !this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 150; this.at = [x, z, this.time]; this.todo = [...this.net.near(x, z, RANGE)]; this.next = []; this.sum = 0; if (far) this.pool = []; }
    if (!this.todo) return; const w = this.w; for (let n = this.pool.length ? 60 : 1e9; n > 0 && this.todo.length; n--) { const i = this.todo.pop(), p = w.edges[i][9], m = Math.floor(p.length / 4) * 2, d = Math.hypot(p[m] / 10 - x, p[m + 1] / 10 - z); if (d > RANGE + 30) continue; let l = 0; for (let k = 2; k < p.length; k += 2) l += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 1000; const v = l * this.net.density(i, this.time) * (w.edges[i][2] === 14 ? 0.15 : 1); this.sum += v; this.next.push([v, i]); }
    if (!this.todo.length) { this.todo = null; this.pool = this.next; this.total = this.sum; this.wanted = Math.min(this.max, Math.round(this.sum * this.scale)); }
  }
  add(o) { const r = this.random, p = { id: ++this.id, x: 0, y: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, kind: 'walk', I: null, d: 1, s: 0, side: 0, shift: 0, dodge: 0, road: false, to: null, cross: null, wait: 0, flee: 0, fx: 0, fz: 0, hop: 0, vy: 0, watch: 0, scare: 0, rest: 0, stuck: 0, phase: r(), look: 0, act: 0, move: 0, run: 0, tag: Math.floor(r() * 1e6), ...o }; this.list.push(p); return p; }
  /** Out of the viewer's sight, or too far away to notice. */
  unseen(x, z, eye) { const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); return d > 125 || d > 18 && (dx * Math.sin(eye.h) + dz * Math.cos(eye.h)) / d < 0.35; }
  spawn(eye, first) {
    const r = this.random; if (!this.pool.length) return false; let k = r() * this.total, i = this.pool[0][1]; for (const [v, e] of this.pool) if ((k -= v) <= 0) { i = e; break; }
    if (r() < 0.05 && this.sit(eye, first)) return true; const I = this.net.info(i); if (!I.ok || I.len < 1) return false; const q = this.q, d = r() < 0.5 ? 1 : -1, s = r() * I.len; if (I.cross.some((c) => this.along(I, d, c, s) < 1.5)) return false; this.net.at(I, d, s, 0, q); const [x, z, h] = q, far = Math.hypot(x - eye.x, z - eye.z); if (far > RANGE || far < 9 || !first && !this.unseen(x, z, eye) || this.list.some((p) => Math.abs(p.x - x) < 1.5 && Math.abs(p.z - z) < 1.5)) return false;
    const trail = this.net.isTrail(i), bike = trail && this.time !== 'night' && r() < (this.time === 'rain' ? 0.2 : 0.45), jog = !bike && r() < (trail ? 0.3 : 0.04), y = this.net.deck(I, d, s) ?? terrain(this.w, x, z), wide = Math.max(0.2, I.hw - 0.35), base = { x, z, h, y: this.ground.height(x, z, y), I, d, s, side: bike ? wide * 0.75 : 0.1 + r() * wide, pace: bike ? 4.6 + r() * 2 : jog ? 2.6 + r() * 0.7 : 1.05 + r() * 0.5, kind: bike ? 'bike' : 'walk' }; base.v = base.pace;
    if (!bike && !jog && !I.bridge && r() < 0.13 && this.list.length + 1 < this.wanted) { // two people who stopped to talk beside the path
      const off = I.hw + 0.35, a = this.net.at(I, d, s, off, [0, 0, 0]), m = [Math.sin(h) * 0.48, Math.cos(h) * 0.48]; if (!this.ground.hit(a[0], a[1], 0.9, base.y) && !this.ground.furniture?.hit(a[0], a[1], 0.9, base.y) && Math.abs(terrain(this.w, a[0], a[1]) - base.y) < 0.35) { for (const k of [1, -1]) this.add({ x: a[0] + m[0] * k, z: a[1] + m[1] * k, y: base.y, h: h + (k > 0 ? Math.PI : 0), kind: 'stand', rest: 60 + r() * 180, pace: base.pace, talk: true }); return true; } }
    const p = this.add(base); if (!bike && !jog && r() < 0.22 && I.hw > 0.8 && this.list.length < this.wanted) this.add({ ...base, side: base.side > wide / 2 + 0.1 ? base.side - 0.62 : base.side + 0.62, s: Math.max(0, s - 0.15), with: p }); return true;
  }
  /** Someone on a bench, at a picnic table or waiting for a bus. */
  sit(eye, first) {
    const a = Math.floor(eye.x / 100), b = Math.floor(eye.z / 100), o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.seatAt?.get(`${a + i},${b + j}`) || []) { const d = Math.hypot(s.x - eye.x, s.z - eye.z); if (!s.used && d > 9 && (first || this.unseen(s.x, s.z, eye)) && !(this.time === 'rain' && s.kind !== 'bus') && !(this.time === 'night' && s.kind !== 'bus')) o.push(s); }
    if (!o.length) return false; const s = o[Math.floor(this.random() * o.length)]; s.used = true; this.add({ x: s.x, z: s.z, y: this.ground.height(s.x, s.z, terrain(this.w, s.x, s.z)), h: s.h, kind: s.kind === 'bus' ? 'stand' : 'sit', seat: s, pace: 1.1 + this.random() * 0.4, rest: 1e9, act: this.random() < 0.45 ? 1 : 0 }); return true;
  }
  leave(p) { if (p.seat) { p.seat.used = false; p.seat = null; } if (p.kind === 'walk' || p.kind === 'bike') return; const a = this.net.attach(p.x, p.z); p.kind = 'walk'; p.talk = false; p.act = 0; if (!a) { p.gone = true; return; } p.I = this.net.info(a.i); p.d = this.random() < 0.5 ? 1 : -1; p.s = p.d > 0 ? a.s : p.I.len - a.s; p.side = 0.1 + this.random() * Math.max(0.2, p.I.hw - 0.35); p.to = null; p.cross = null; }

  // ---------------------------------------------------------- crossing a road
  /** Metres from `s` to the start of a road crossing, going in direction `d`; negative while on it. */
  along(I, d, c, s) { const a = d > 0 ? c.a : I.len - c.b, b = d > 0 ? c.b : I.len - c.a; return s > b ? 1e9 : a - s; }
  /** The next crossing ahead of this person: [crossing, metres to the kerb]. */
  ahead(p) { let c = null, m = 9; for (const q of p.I.cross) { const g = this.along(p.I, p.d, q, p.s); if (g < m) { m = g; c = q; } } if (!c && p.I.len - p.s < 6) { const n = this.onward(p); if (n) for (const q of n.I.cross) { const g = this.along(n.I, n.d, q, 0) + p.I.len - p.s; if (g < m) { m = g; c = q; } } } return c ? [c, m] : null; }
  onward(p) { return (p.to ||= this.net.next(p.I, p.d, this.random, p.kind === 'bike' ? (i) => (this.net.isTrail(i) ? 1 : 0.004) : (i) => 0.25 + Math.min(3, this.net.density(i, this.time)))) || null; }
  /** `firm`: walk round a car that has stopped on the crossing. Is it safe to walk out now? The light must hold cars back, and no moving car may arrive before we are across. */
  safe(c, need, firm = false, t = this.t) {
    if (c.light !== null && walkState(this.roads, c.light, c.h, c.len, t)[0] !== WALK) return false; const s = Math.sin(c.h), q = Math.cos(c.h);
    for (const a of this.cars) { if (Math.abs(a.y - c.y) > 3.5) continue; const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d > 90) continue; const l = Math.abs(dx * q - dz * s), f = Math.abs(dx * s + dz * q); if (l < c.hw + 1 && f < a.L / 2 + 1.6) { if (firm && a.v < 0.3) continue; return false; } if (a.v < 0.6) continue; const on = (dx * a.ux + dz * a.uz) / (d || 1); if (on < 0.35 || (d - a.L / 2 - 3) / a.v > need + 0.8) continue; return false; } return true;
  }

  // ---------------------------------------------------------- cars
  /** One record per car: position, true direction of travel, and size as seen along it. */
  car(s, spec, own, slow) { let ux = Math.sin(s.h), uz = Math.cos(s.h), v = s.vf ?? s.v ?? 0; const l = s.vl || 0; if (l || v < 0) { const vx = ux * v + uz * l, vz = uz * v - ux * l; v = Math.hypot(vx, vz); if (v > 0.05) { ux = vx / v; uz = vz / v; } } const c = Math.abs(Math.sin(s.h) * ux + Math.cos(s.h) * uz), q = Math.sqrt(Math.max(0, 1 - c * c)); return { x: s.x, y: s.y, z: s.z, h: s.h, v, ux, uz, r: clamp(s.r || 0, -1.5, 1.5), L: spec.L, W: spec.W, hl: (c * spec.L + q * spec.W) / 2, hw: (c * spec.W + q * spec.L) / 2, sim: own ? s : null, slow }; }
  /** People who see a car coming at them move, later for other drivers, who brake for them; `p` is safe once this returns false. */
  notice(p) {
    let worst = null, wt = 1.7; for (const a of this.cars) {
      if (a.v < 0.7) continue; const dx = p.x - a.x, dz = p.z - a.z; if (Math.abs(dx) > 55 || Math.abs(dz) > 55 || Math.abs(p.y - a.y) > 2.6) continue; const f = dx * a.ux + dz * a.uz; if (f < -a.hl) continue; const g = Math.max(0, f - a.hl), t = g / a.v; if (t > wt || !a.sim && t > 0.6) continue; const left = dx * a.uz - dz * a.ux - clamp((a.r / Math.max(a.v, 2)) * f * f * 0.5, -6, 6), need = a.hw + BODY + 0.3 - Math.abs(left); if (need <= 0) continue; wt = t; worst = [a, left, need, t];
    }
    if (!worst) return false; const [a, left, need, t] = worst, spot = (k) => { const m = k > 0 ? need : need + 2 * Math.abs(left), s = (left >= 0 ? 1 : -1) * k, x = p.x + a.uz * s * m, z = p.z - a.ux * s * m; return { s, m, free: !this.ground.hit(x, z, 0.22, p.y) }; }; let to = spot(1); if (!to.free && t > 0.35) { const o = spot(-1); if (o.free) to = o; }
    const v = clamp((to.m + 0.25) / Math.max(t - 0.15, 0.1), 1.6, 7.5); p.fx = a.uz * to.s * v; p.fz = -a.ux * to.s * v; p.flee = 0.22; p.watch = 1.1; p.from = a; if (v > 2.6 && p.hop <= 0) { p.vy = clamp(v * 0.45, 1.4, 2.6); p.hop = 0.001; }
    if (a.sim && t < 0.55 && to.m > 0.25) a.sim.crowd = Math.max(a.sim.crowd || 0, 1 - t); return true;
  }
  /** Bodies never overlap: whoever is still inside a car's outline is moved to its side. Returns true if moved. */
  part(p, a, dt) {
    const s = Math.sin(a.h), c = Math.cos(a.h), dx = p.x - a.x, dz = p.z - a.z; if (Math.abs(p.y - a.y) > 2.2 || dx * dx + dz * dz > (a.L / 2 + 1) ** 2) return false; const f = dx * s + dz * c, l = dx * c - dz * s, ol = a.W / 2 + BODY + 0.04 - Math.abs(l), of = a.L / 2 + BODY + 0.04 - Math.abs(f); if (ol <= 0 || of <= 0) return false;
    if (a.v > 1.5 || ol < of) { const k = (l >= 0 ? 1 : -1) * ol; p.x += c * k; p.z -= s * k; } else { const k = (f >= 0 ? 1 : -1) * of; p.x += s * k; p.z += c * k; } if (a.sim && a.v > 0.5) a.sim.crowd = 1; if (a.v > 0.7) p.watch = 1.2; return true;
  }

  // ---------------------------------------------------------- one person, one frame
  step(p, dt, eye, foot) {
    p.phase = (p.phase + (p.v * dt) / (p.kind === 'bike' ? 2.4 : p.v > 2.3 ? 2.75 : 1.45)) % 1; const near = Math.abs(p.x - eye.x) < 60 && Math.abs(p.z - eye.z) < 60; const ran = this.notice(p); if (ran && (p.kind === 'sit' || p.kind === 'stand')) this.leave(p);
    if (p.hop > 0 || p.vy > 0) { p.hop += p.vy * dt; p.vy -= 9.81 * dt; if (p.hop <= 0) { p.hop = 0; p.vy = 0; } }
    if (p.flee > 0) { p.flee -= dt; const x = p.x + p.fx * dt, z = p.z + p.fz * dt; if (!this.ground.hit(x, z, 0.2, p.y)) { p.x = x; p.z = z; } p.v = Math.hypot(p.fx, p.fz); if (p.from) this.turn(p, Math.atan2(p.fx, p.fz), dt * 9); this.stand(p, dt); return; }
    if (p.watch > 0) { p.watch -= dt; p.v = Math.max(0, p.v - 9 * dt); if (p.from) { this.turn(p, Math.atan2(p.from.x - p.x, p.from.z - p.z), dt * 6); } this.stand(p, dt); return; }
    if (p.kind === 'sit' || p.kind === 'stand') { p.v = 0; if ((p.rest -= dt) < 0) this.leave(p); else if (foot && p.kind === 'stand' && Math.hypot(foot.x - p.x, foot.z - p.z) < 0.6) this.aside(p, foot); this.gaze(p, foot, dt); this.stand(p, dt); return; }
    const bike = p.kind === 'bike'; if (p.scare > 0) p.scare -= dt; let want = p.scare > 0 && !bike ? Math.max(p.pace, 3.3) : p.pace, r = this.ahead(p); if (p.cross && (!r || r[0] !== p.cross) && this.over(p)) p.cross = null;
    if (r && r[0] !== p.cross) { const [c, m] = r, stop = bike ? 1.1 : 0.5; if (m < stop + (bike ? 7 : 1.2)) { const need = (c.len + Math.max(0, m)) / (bike ? 3.5 : Math.max(1.3, p.pace) * 1.1); if (this.safe(c, need, p.road || p.wait > 6)) { p.cross = c; p.wait = 0; } else { p.ask = c; want = m < stop ? 0 : Math.min(want, 0.35 + (m - stop) * (bike ? 0.7 : 1.4)); if (m < stop + 0.4) { p.wait += dt; if (p.wait > WAITS && !bike) { this.about(p); p.wait = 0; } } } } }
    if (p.cross) want = bike ? Math.max(3.4, want * 0.8) : Math.max(1.35, want * 1.12);
    if ((this.tick + p.id) % 5 === 0) this.room(p, foot, bike); if (p.hold > 0) { p.hold -= dt; want = Math.min(want, bike ? 1.6 : 0.5); }
    const q = this.q, look = bike ? 2.2 : 0.75; let I = p.I, d = p.d, s = p.s + look; if (s > I.len) { const n = this.onward(p); if (n) { s = Math.min(s - I.len, n.I.len); I = n.I; d = n.d; } else s = I.len; } const off = clamp(p.side + p.shift, -I.room[d > 0 ? 1 : 0], I.room[d > 0 ? 0 : 1]) + p.dodge; this.net.at(I, d, s, off, q); const dx = q[0] - p.x, dz = q[1] - p.z, l = Math.hypot(dx, dz); if (bike) want = Math.min(want, 1.6 + 5 * Math.max(0, Math.cos(wrap(Math.atan2(dx, dz) - p.h))));
    p.v += clamp(want - p.v, -(bike ? 4 : 5) * dt, (bike ? 1.6 : 3) * dt); let gone = 0; if (l > 0.05 && p.v > 0.02) { const m = Math.min(p.v * dt, l); let nx = p.x + (dx / l) * m, nz = p.z + (dz / l) * m; if (near && (this.tick + p.id) % 3 === 0) { const b = this.ground.furniture?.hit(nx, nz, 0.26, p.y); if (b) { nx += b[0] * b[2]; nz += b[1] * b[2]; } } gone = m; p.x = nx; p.z = nz; this.turn(p, Math.atan2(dx, dz), dt * (bike ? 3.2 : 6)); }
    this.net.at(p.I, p.d, p.s, 0, q); p.s += clamp((p.x - q[0]) * Math.sin(q[2]) + (p.z - q[1]) * Math.cos(q[2]), 0, gone * 1.6 + (l > look * 2 ? 0 : 0.02)); if (want > 0.4 && l > 3.5) { p.stuck += dt; if (p.stuck > 9) p.gone = !near || p.stuck > 25; } else p.stuck = 0;
    if (p.s >= p.I.len - 0.05) { const n = this.onward(p); if (n) { p.I = n.I; p.d = n.d; p.s = 0; p.to = null; if (!bike) p.side = clamp(p.side, 0.1, Math.max(0.2, n.I.hw - 0.3)); } else this.about(p); } this.gaze(p, foot, dt); this.stand(p, dt);
  }
  over(p) { const c = p.cross; return !p.I.cross.includes(c) && !(p.to && p.to.I.cross.includes(c)) || p.I.cross.includes(c) && this.along(p.I, p.d, c, p.s) > 1e8; }
  about(p) { p.d = -p.d; p.s = p.I.len - p.s; p.to = null; p.cross = null; }
  turn(p, h, k) { p.h = wrap(p.h + wrap(h - p.h) * Math.min(1, k)); }
  stand(p, dt) { const I = p.I, deck = I?.bridge && p.kind !== 'sit' ? this.net.deck(I, p.d, p.s) : undefined, y = this.ground.height(p.x, p.z, deck ?? p.y), up = y - p.y; p.y += Math.abs(up) > 1.5 ? up : up * Math.min(1, dt * 14); const k = Math.min(1, dt * 9), run = p.kind !== 'bike' && p.v > 2.2; p.move += (clamp(p.v / 1.3, 0, 1) - p.move) * k; p.run += (clamp((p.v - 2) / 2, 0, 1) * (run ? 1 : 0) - p.run) * k; }
  /** Heads turn to someone on foot who comes close. */
  gaze(p, foot, dt) { let g = p.talk ? Math.sin(this.clock * 0.6 + p.id) * 0.2 : 0; if (foot) { const dx = foot.x - p.x, dz = foot.z - p.z, d = Math.hypot(dx, dz); if (d < 4.5) { const a = wrap(Math.atan2(dx, dz) - p.h); if (Math.abs(a) < 1.9) g = clamp(a, -1.1, 1.1); } } p.look += (g - p.look) * Math.min(1, dt * 4); }
  /** Keep to one side of people coming the other way, slower people and the player. */
  room(p, foot, bike) {
    const s = Math.sin(p.h), c = Math.cos(p.h), reach = bike ? 7 : 2.4; let k = 0, slow = false; const see = (x, z, v, h, w) => { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > reach || Math.abs(dz) > reach) return; const f = dx * s + dz * c, l = dz * s - dx * c; if (f < 0.05 || f > reach || Math.abs(l) > w) return; if (Math.cos(h - p.h) > 0.5 && v > p.v - 0.15) { if (f < (bike ? 2.2 : 0.7) && Math.abs(l) < 0.4) slow = true; return; } k = l > 0.02 || l > -0.02 && !bike && Math.cos(h - p.h) < 0 ? -1 : 1; if (bike && f < 3) slow = true; };
    if (p.with && !p.with.gone) { const o = p.with, f = (o.x - p.x) * s + (o.z - p.z) * c; if (Math.abs(f) < 6) p.pace = clamp(o.pace + f * 0.35, 0.8, 1.9); } for (const o of this.list) if (o !== p && o !== p.with && o.with !== p) see(o.x, o.z, o.v, o.h, 0.62); if (foot) see(foot.x, foot.z, foot.speed, foot.h, 0.8); const to = k * (bike ? 0.9 : 0.5); p.shift += clamp(to - p.shift, -0.22, 0.22) * (k ? 1 : 0.4); if (slow) p.hold = 0.35; if (!bike) this.round(p);
  }
  /** Walk round a stopped car that stands on the path. */
  round(p) {
    const q = this.net.at(p.I, p.d, p.s, 0, this.q), s = Math.sin(q[2]), c = Math.cos(q[2]), own = p.side + p.shift; let to = 0;
    for (const a of this.cars) {
      const dx = a.x - q[0], dz = a.z - q[1]; if (a.v > 0.6 || Math.abs(dx) > 9 || Math.abs(dz) > 9 || Math.abs(a.y - p.y) > 2.2) continue; const f = dx * s + dz * c, l = dz * s - dx * c, t = a.h - q[2], C = Math.abs(Math.cos(t)), S = Math.abs(Math.sin(t)), F = (C * a.L + S * a.W) / 2, E = (S * a.L + C * a.W) / 2 + BODY + 0.15;
      if (f < -F - 0.3 || f > F + 2.4 || Math.abs(own - l) > E) continue; const free = [l - E, l + E].filter((o) => !this.ground.hit(q[0] - c * o + s * f, q[1] + s * o + c * f, 0.22, p.y)).sort((A, B) => Math.abs(A - own - p.dodge) - Math.abs(B - own - p.dodge)); if (free.length && Math.abs(free[0] - own) < 5) to = free[0] - own;
    }
    p.dodge += clamp(to - p.dodge, -0.25, 0.25);
  }
  /** Someone is pushed by the player: they stumble back, look round, and hurry off the other way. People close by do the same. */
  shove(p, dx, dz, by) {
    const from = { x: by.x, z: by.z }; this.leave(p); p.fx = dx * 2.9; p.fz = dz * 2.9; p.flee = 0.34; p.watch = 0.7; p.scare = 9; p.from = from; p.vy = 1.1; p.hop = 0.001; this.away(p, by); p.with = null;
    for (const q of this.list) { if (q === p || q.kind === 'bike' || Math.hypot(q.x - by.x, q.z - by.z) > 8 || Math.abs(q.y - by.y) > 3) continue; if (q.with === p) q.with = null; if (q.kind !== 'walk') this.leave(q); q.watch = 0.9 + this.random() * 0.8; q.scare = 5; q.from = from; this.away(q, by); }
  }
  /** Turn round if their way leads past `by`. */
  away(p, by) { if (!p.I || p.cross) return; const q = this.net.at(p.I, p.d, p.s, 0, this.q); if ((by.x - p.x) * Math.sin(q[2]) + (by.z - p.z) * Math.cos(q[2]) > 0) this.about(p); }
  aside(p, foot) { const dx = p.x - foot.x, dz = p.z - foot.z, d = Math.hypot(dx, dz) || 0.01, m = 0.62 - d; if (m <= 0) return; const x = p.x + (dx / d) * m, z = p.z + (dz / d) * m; if (!this.ground.hit(x, z, 0.2, p.y)) { p.x = x; p.z = z; } }

  /**
   * eye: { x, z, h } the camera. foot: the player when walking, or null.
   * cars: [{ sim, spec, own }]; `own` cars are real physics cars that ease off when they are about to touch someone.
   */
  update(dt, { eye, foot = null, cars = [], t = 0, first = false }) {
    this.dt = dt; this.clock += dt; this.t = t; this.tick = (this.tick || 0) + 1; const L = this.list; if (first || this.last && Math.hypot(eye.x - this.last[0], eye.z - this.last[1]) > 70) { this.clear(); this.fill = 1.2; } this.last = [eye.x, eye.z];
    this.survey(eye.x, eye.z); this.fill -= dt; if (L.length < this.wanted) for (let k = this.fill > 0 ? TOPS : 2; k > 0 && L.length < this.wanted; k--) this.spawn(eye, this.fill > 0);
    this.cars.length = 0; for (const c of cars) if (Math.abs(c.sim.x - eye.x) < 330 && Math.abs(c.sim.z - eye.z) < 330) this.cars.push(this.car(c.sim, c.spec, c.own)); let far = L.length - this.wanted;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i], d = Math.hypot(p.x - eye.x, p.z - eye.z); if (p.gone || d > GONE || far > this.wanted * 0.15 && d > 60 && this.unseen(p.x, p.z, eye)) { if (p.seat) p.seat.used = false; p.gone = true; L.splice(i, 1); far--; } }
    for (const p of L) { p.ask = null; this.step(p, dt, eye, foot); if (foot && p.kind !== 'sit') this.aside(p, foot); for (let k = 0; k < 2; k++) { let moved = false; for (const a of this.cars) if (this.part(p, a, dt)) moved = true; if (!moved) break; } }
    for (const a of this.cars) if (a.sim?.crowd) { const k = Math.exp(-dt * 5.5 * a.sim.crowd); if (a.v > 2.2) { a.sim.vf *= k; a.sim.vl *= k; } a.sim.crowd = 0; } // the car is slowed, not struck
    const W = this.walkers; W.length = 0; for (const p of L) { if (p.kind !== 'sit' && (this.tick + p.id) % 6 === 0) { const m = this.roads.nearest(p.x, p.z, 8, 1, p.y); p.road = !!m && m.d < this.w.edges[m.e][6] / 10 - 0.15; } const c = p.cross || p.ask, s = p.cross && this.onRoad(p) || p.road && p.v > 0.3; if (!c && !s) continue; W.push({ x: p.x, z: p.z, y: p.y, h: p.h, speed: p.v, crossing: s, waiting: !p.cross && !s, at: c }); }
  }
  onRoad(p) { const c = p.cross; if (!p.I.cross.includes(c)) return false; const g = this.along(p.I, p.d, c, p.s); return g < 0.3 && g > -1e8; }

  // ---------------------------------------------------------- police
  /** People within `r` metres of a point. */
  count(x, z, r) { let n = 0; for (const p of this.list) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && Math.hypot(p.x - x, p.z - z) < r) n++; return n; }
  bySchool(x, z, m = 45) { return this.schools.some((s) => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && (this.ground.inside(s.p, x * 10, z * 10) || this.rim(s.p, x, z) < m)); }
  rim(p, x, z) { let b = 1e9; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) { const ax = p[j] / 10, az = p[j + 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; }
  /** The most a police car should do here, m/s: 25 mph by a school in school hours, less among people. */
  limit(s) { let v = 99; if (schoolHours(this.time) && this.bySchool(s.x, s.z)) v = 11.2; const a = 10 + s.speed * 0.8, n = this.count(s.x + Math.sin(s.h) * a, s.z + Math.cos(s.h) * a, 16 + s.speed * 0.5); if (n >= 10) v = Math.min(v, 6.7); else if (n >= 4) v = Math.min(v, 9); return v; }
}
