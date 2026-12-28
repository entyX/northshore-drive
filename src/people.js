/**
 * People on foot and on bikes near the player: where they are, what they do and how they stay out of the way of cars.
 * With `falls` (see falls.js) they can be knocked down by fists, feet and cars, and get up again. Without it, as in a game
 * that could not load its physics, they step back or jump clear and a car goes past them.
 * No drawing here; walkers.js shows them.
 */
import { walkState, WALK } from './walk-time.js';
import { terrain } from './data.js';
import { FootNet, schoolHours, SHOP } from './footpaths.js';
import { ridePose } from './riding.js';
import { CTL } from './traffic.js';
import { BIKES, pickKind } from './bikeshapes.js';
import { MOVES } from './punch.js';
import { harmOf } from './vitals.js';
import { CLIPS, gait, overlay, turns, spread as joints, N, stride } from './rig.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), BODY = 0.28;
/** Most people shown at once for each graphics setting. */
export const CROWD = { low: 45, middle: 170, high: 170 };
/** How much somebody can take: most people 75 to 125, police more. */
export const vigour = (p) => (p.cop ? p.cop.hp || 130 : 75 + ((p.tag * 13) % 51));
const FOE = [['haymaker', 0.3], ['hook', 0.3], ['kick', 0.16], ['uppercut', 0.12], ['shove', 0.12]], LIES = 150; // what angry people throw, and how long the dead are left lying, s
const WHEELS = { day: 1, golden: 0.9, rain: 0.35, night: 0.12 }, RANGE = 175, GONE = 215, TOPS = 14, WAITS = 40;

export class People {
  constructor({ w, ground, roads, life, random = Math.random }) {
    Object.assign(this, { w, ground, roads, random }); this.net = new FootNet(w, ground, roads); this.list = []; this.max = 110; this.time = 'day'; this.scale = 1; this.wanted = 0; this.pool = []; this.seats = []; this.id = 0; this.clock = 0; this.at = null; this.fill = 0; this.cars = []; this.q = [0, 0, 0]; this.walkers = []; this.falls = null; this.on = {}; if (life) this.setLife(life);
    this.schools = w.areas.filter((a) => a[0] === 3).map((a) => { const p = a[1]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return { p, x0: x0 / 10, z0: z0 / 10, x1: x1 / 10, z1: z1 / 10 }; });
  }
  /** Places to sit and wait. */
  setLife(life) {
    const seat = (x, z, h, kind) => this.seats.push({ x, z, h, kind, used: false }); this.seats = [];
    for (const [x, z, h] of life.benches) { const a = h / 100; for (const s of [-0.42, 0.42]) seat(x / 10 + Math.cos(a) * s, z / 10 - Math.sin(a) * s, a, 'bench'); } for (const [x, z, h] of life.tables) { const a = h / 100; for (const [s, l] of [[0.35, 0.62], [-0.35, -0.62], [-0.4, 0.62]]) seat(x / 10 + Math.sin(a) * s + Math.cos(a) * l, z / 10 + Math.cos(a) * s - Math.sin(a) * l, a - Math.sign(l) * Math.PI / 2, 'table'); }
    for (const [x, z, h] of this.w.bus) { const a = h / 100; for (const [s, l] of [[-0.9, -0.9], [0.4, -1.1], [2.6, -0.8]]) { const px = x / 10 + Math.cos(a) * s + Math.sin(a) * l, pz = z / 10 - Math.sin(a) * s + Math.cos(a) * l; if (!this.ground.hit(px, pz, 0.35, terrain(this.w, px, pz))) seat(px, pz, a, 'bus'); } }
    this.seatAt = new Map(); for (const s of this.seats) { const k = `${Math.floor(s.x / 100)},${Math.floor(s.z / 100)}`; (this.seatAt.get(k) || this.seatAt.set(k, []).get(k)).push(s); }
  }
  clear() { for (const p of this.list) { p.gone = true; if (p.seat) p.seat.used = false; this.falls?.drop(p.fall); } this.list = []; this.pool = []; this.at = null; }

  // ---------------------------------------------------------- who is about
  /** Paths near the viewer with the number of people each should have. Spread over frames, so no frame waits for all of them. */
  survey(x, z) {
    if (!this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 25 || this.at[2] !== this.time) { const far = !this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 150; this.at = [x, z, this.time]; this.todo = [...this.net.near(x, z, RANGE)]; this.next = []; this.sum = 0; if (far) this.pool = []; }
    if (!this.todo) return; const w = this.w; for (let n = this.pool.length ? 60 : 1e9; n > 0 && this.todo.length; n--) { const i = this.todo.pop(), p = w.edges[i][9], m = Math.floor(p.length / 4) * 2, d = Math.hypot(p[m] / 10 - x, p[m + 1] / 10 - z); if (d > RANGE + 30) continue; let l = 0; for (let k = 2; k < p.length; k += 2) l += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 1000; const v = l * this.net.density(i, this.time) * (w.edges[i][2] === 14 ? 0.15 : 1); this.sum += v; this.next.push([v, i]); }
    if (!this.todo.length) { this.todo = null; this.pool = this.next; this.total = this.sum; this.wanted = Math.min(this.max, Math.round(this.sum * this.scale)); }
  }
  add(o) { const r = this.random, p = { id: ++this.id, x: 0, y: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, kind: 'walk', I: null, d: 1, s: 0, side: 0, shift: 0, dodge: 0, road: false, to: null, cross: null, wait: 0, flee: 0, fx: 0, fz: 0, hop: 0, fall: null, clip: null, mad: 0, sore: 0, vy: 0, watch: 0, scare: 0, rest: 0, stuck: 0, phase: r(), look: 0, act: 0, move: 0, run: 0, tag: Math.floor(r() * 1e6), mind: null, stance: null, boned: false, ...o }; p.as ||= { bike: p.kind === 'bike', jog: p.kind !== 'bike' && p.pace > 2.2, seated: p.kind === 'sit', stand: p.kind === 'stand', rain: this.time === 'rain' }; this.list.push(p); return p; }
  /** People around the viewer. In a shared game this player may also look after some who are only near a friend. */
  get size() { return this.list.length - (this.apart || 0); }
  /** Takes over somebody a friend was looking after, right where they are. */
  adopt(o) {
    const a = this.net.attach(o.x, o.z, 25), base = { x: o.x, y: o.y, z: o.z, h: o.h, v: o.v, tag: o.tag, as: o.as, wear: o.wear, paint: o.paint, phase: o.phase, move: o.move, run: o.run, pace: Math.max(1.1, o.v) }; if (o.fall || o.kind === 'sit' || o.kind === 'stand') return this.add({ ...base, kind: o.kind === 'sit' ? 'sit' : 'stand', rest: o.fall ? 1 : 40 + this.random() * 60, talk: o.talk }); if (!a) return null;
    const I = this.net.info(a.i), d = Math.cos(this.net.at(I, 1, a.s, 0, [0, 0, 0])[2] - o.h) > 0 ? 1 : -1, bike = o.kind === 'bike'; if (!I.ok) return null; return this.add({ ...base, I, d, s: d > 0 ? a.s : I.len - a.s, side: Math.max(0.2, I.hw - 0.35) * (bike ? 0.75 : 0.5), kind: bike ? 'bike' : 'walk', ride: o.ride, pace: bike ? Math.max(3.4, o.v) : base.pace });
  }
  /** Out of the viewer's sight, or too far away to notice. */
  unseen(x, z, eye) { return this.hiddenFrom(x, z, eye) && (!this.eyes || this.eyes.every((e) => this.hiddenFrom(x, z, e))); }
  hiddenFrom(x, z, eye) { const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); return d > 125 || d > 18 && (dx * Math.sin(eye.h) + dz * Math.cos(eye.h)) / d < 0.35; }
  spawn(eye, first) {
    const r = this.random; if (!this.pool.length) return false; let k = r() * this.total, i = this.pool[0][1]; for (const [v, e] of this.pool) if ((k -= v) <= 0) { i = e; break; }
    if (r() < 0.05 && this.sit(eye, first)) return true; const I = this.net.info(i); if (!I.ok || I.len < 1) return false; const q = this.q, d = r() < 0.5 ? 1 : -1, s = r() * I.len; if (I.cross.some((c) => this.along(I, d, c, s) < 1.5)) return false; this.net.at(I, d, s, 0, q); const [x, z, h] = q, far = Math.hypot(x - eye.x, z - eye.z); if (far > RANGE || far < 9 || !first && !this.unseen(x, z, eye) || this.list.some((p) => Math.abs(p.x - x) < 1.5 && Math.abs(p.z - z) < 1.5)) return false;
    const trail = this.net.isTrail(i), bike = this.w.edges[i][2] !== 13 && r() < this.net.wheels(i) * (WHEELS[this.time] ?? 1), kind = bike ? pickKind(r(), trail ? 0.2 : 0.42, 0.3) : null, jog = !bike && r() < (trail ? 0.3 : 0.04), y = this.net.deck(I, d, s) ?? terrain(this.w, x, z), wide = Math.max(0.2, I.hw - 0.35), base = { x, z, h, y: this.ground.height(x, z, y), I, d, s, side: bike ? wide * 0.75 : 0.1 + r() * wide, ride: kind, trail, pace: bike ? (trail ? 4.8 : 3.7) + r() * 1.8 + (kind === 'ebike' ? 1.4 : 0) : jog ? 2.6 + r() * 0.7 : 1.05 + r() * 0.5, kind: bike ? 'bike' : 'walk' }; base.v = base.pace;
    if (!bike && !jog && !I.bridge && r() < 0.13 && this.size + 1 < this.wanted) { // two people who stopped to talk beside the path
      const off = I.hw + 0.35, a = this.net.at(I, d, s, off, [0, 0, 0]), m = [Math.sin(h) * 0.48, Math.cos(h) * 0.48]; if (!this.ground.hit(a[0], a[1], 0.9, base.y) && !this.ground.furniture?.hit(a[0], a[1], 0.9, base.y) && Math.abs(terrain(this.w, a[0], a[1]) - base.y) < 0.35) { for (const k of [1, -1]) this.add({ x: a[0] + m[0] * k, z: a[1] + m[1] * k, y: base.y, h: h + (k > 0 ? Math.PI : 0), kind: 'stand', rest: 60 + r() * 180, pace: base.pace, talk: true }); return true; } }
    const p = this.add(base); if (!bike && !jog && r() < 0.22 && I.hw > 0.8 && this.size < this.wanted) this.add({ ...base, side: base.side > wide / 2 + 0.1 ? base.side - 0.62 : base.side + 0.62, s: Math.max(0, s - 0.15), with: p }); return true;
  }
  /** Someone on a bench, at a picnic table or waiting for a bus. */
  sit(eye, first) {
    const a = Math.floor(eye.x / 100), b = Math.floor(eye.z / 100), o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.seatAt?.get(`${a + i},${b + j}`) || []) { const d = Math.hypot(s.x - eye.x, s.z - eye.z); if (!s.used && d > 9 && !(this.eyes?.length && this.list.some((p) => p.ghost && Math.abs(p.x - s.x) < 0.6 && Math.abs(p.z - s.z) < 0.6)) && (first || this.unseen(s.x, s.z, eye)) && !(this.time === 'rain' && s.kind !== 'bus') && !(this.time === 'night' && s.kind !== 'bus')) o.push(s); }
    if (!o.length) return false; const s = o[Math.floor(this.random() * o.length)]; s.used = true; this.add({ x: s.x, z: s.z, y: this.ground.height(s.x, s.z, terrain(this.w, s.x, s.z)), h: s.h, kind: s.kind === 'bus' ? 'stand' : 'sit', seat: s, pace: 1.1 + this.random() * 0.4, rest: 1e9, act: this.random() < 0.45 ? 1 : 0 }); return true;
  }
  /** People whose place is indoors, such as the crew of the bike shop. They come back to it. */
  staff(eye) { for (const q of this.posts || []) if (q.open && !q.open()) { if (q.who) q.who.gone = true; q.who = null; } else if (Math.hypot(q.x - eye.x, q.z - eye.z) < 90) { if (this.eyes?.length && this.list.some((p) => p.ghost && p.posted && (p.peer < this.my || !q.who) && Math.hypot(p.x - q.x, p.z - q.z) < 4)) { if (q.who) q.who.gone = true; q.who = null; continue; } if (!q.who || q.who.gone || !this.list.includes(q.who)) q.who = this.add({ x: q.x, y: q.y, z: q.z, h: q.h, kind: 'stand', rest: 1e9, pace: 1.2, post: q, ...(q.tag ? { tag: q.tag } : {}) }); } }
  leave(p) { if (p.post) { p.kind = 'stand'; p.rest = 1e9; return; } if (p.seat) { p.seat.used = false; p.seat = null; } if (p.kind === 'walk' || p.kind === 'bike') return; const a = this.net.attach(p.x, p.z); p.kind = 'walk'; p.talk = false; p.act = 0; if (!a) { p.gone = true; return; } p.I = this.net.info(a.i); p.d = this.random() < 0.5 ? 1 : -1; p.s = p.d > 0 ? a.s : p.I.len - a.s; p.side = 0.1 + this.random() * Math.max(0.2, p.I.hw - 0.35); p.to = null; p.cross = null; }

  // ---------------------------------------------------------- crossing a road
  /** Metres from `s` to the start of a road crossing, going in direction `d`; negative while on it. */
  along(I, d, c, s) { const a = d > 0 ? c.a : I.len - c.b, b = d > 0 ? c.b : I.len - c.a; return s > b ? 1e9 : a - s; }
  /** The next crossing ahead of this person: [crossing, metres to the kerb]. */
  ahead(p) { let c = null, m = 9; for (const q of p.I.cross) { const g = this.along(p.I, p.d, q, p.s); if (g < m) { m = g; c = q; } } if (!c && p.I.len - p.s < 6) { const n = this.onward(p); if (n) for (const q of n.I.cross) { const g = this.along(n.I, n.d, q, 0) + p.I.len - p.s; if (g < m) { m = g; c = q; } } } return c ? [c, m] : null; }
  onward(p) { return (p.to ||= this.net.next(p.I, p.d, this.random, p.kind === 'bike' ? (i) => (this.net.isTrail(i) ? (p.trail ? 1 : 0.8) : this.w.edges[i][2] === 13 ? 0 : p.trail ? 0.004 : 0.5) : (i) => 0.25 + Math.min(3, this.net.density(i, this.time)))) || null; }
  /** `firm`: walk round a car that has stopped on the crossing. Is it safe to walk out now? The light must hold cars back, and no moving car may arrive before we are across. */
  safe(c, need, firm = false, t = this.t) {
    if (c.light !== null && walkState(this.roads, c.light, c.h, c.len, t)[0] !== WALK) return false; const s = Math.sin(c.h), q = Math.cos(c.h);
    for (const a of this.cars) { if (Math.abs(a.y - c.y) > 3.5) continue; const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d > 90) continue; const l = Math.abs(dx * q - dz * s), f = Math.abs(dx * s + dz * q); if (l < c.hw + 1 && f < a.L / 2 + 1.6) { if (firm && a.v < 0.3) continue; return false; } if (a.v < 0.6) continue; const on = (dx * a.ux + dz * a.uz) / (d || 1); if (on < 0.35 || (d - a.L / 2 - 3) / a.v > need + 0.8) continue; return false; } return true;
  }

  // ---------------------------------------------------------- cars
  /** One record per car: position, true direction of travel, and size as seen along it. */
  car(s, spec, own, slow, mate = null) { let ux = Math.sin(s.h), uz = Math.cos(s.h), v = s.vf ?? s.v ?? 0; const l = s.vl || 0; if (l || v < 0) { const vx = ux * v + uz * l, vz = uz * v - ux * l; v = Math.hypot(vx, vz); if (v > 0.05) { ux = vx / v; uz = vz / v; } } const c = Math.abs(Math.sin(s.h) * ux + Math.cos(s.h) * uz), q = Math.sqrt(Math.max(0, 1 - c * c)); return { x: s.x, y: s.y, z: s.z, h: s.h, v, ux, uz, r: clamp(s.r || 0, -1.5, 1.5), L: spec.L, W: spec.W, hl: (c * spec.L + q * spec.W) / 2, hw: (c * spec.W + q * spec.L) / 2, kg: spec.mass || 1500, sim: own ? s : null, slow, mate }; }
  /** People who see a car coming at them move, later for other drivers, who brake for them; `p` is safe once this returns false. */
  notice(p) {
    let worst = null, wt = this.falls ? 1.25 : 1.7; for (const a of this.cars) {
      const live = a.sim || a.mate; if (a.v < 0.7 || p.lane && !live) continue; const dx = p.x - a.x, dz = p.z - a.z; if (Math.abs(dx) > 55 || Math.abs(dz) > 55 || Math.abs(p.y - a.y) > 2.6) continue; const f = dx * a.ux + dz * a.uz; if (f < -a.hl) continue; const g = Math.max(0, f - a.hl), t = g / a.v; if (t > wt || !live && t > 0.6) continue; const left = dx * a.uz - dz * a.ux - clamp((a.r / Math.max(a.v, 2)) * f * f * 0.5, -6, 6), need = a.hw + BODY + 0.3 - Math.abs(left); if (need <= 0) continue; wt = t; worst = [a, left, need, t];
    }
    if (!worst) return false; const [a, left, need, t] = worst, spot = (k) => { const m = k > 0 ? need : need + 2 * Math.abs(left), s = (left >= 0 ? 1 : -1) * k, x = p.x + a.uz * s * m, z = p.z - a.ux * s * m; return { s, m, free: !this.ground.hit(x, z, 0.22, p.y) }; }; let to = spot(1); if (!to.free && t > 0.35) { const o = spot(-1); if (o.free) to = o; }
    const who = a.sim || a.mate; if (this.falls && who) { if (p.saw !== who) { p.saw = who; p.quick = this.random() < 0.6 ? 0.25 + this.random() * 0.3 : 9; } if ((p.quick -= this.dt) > 0) return false; } // not everybody looks up in time
    const v = clamp((to.m + 0.25) / Math.max(t - 0.15, 0.1), 1.6, this.falls ? 4.6 : 7.5); p.fx = a.uz * to.s * v; p.fz = -a.ux * to.s * v; p.flee = 0.22; p.watch = 1.1; p.from = a; if (v > 2.6 && p.hop <= 0) { p.vy = clamp(v * 0.45, 1.4, 2.6); p.hop = 0.001; }
    if (a.sim && !this.falls && t < 0.55 && to.m > 0.25) a.sim.crowd = Math.max(a.sim.crowd || 0, 1 - t); return true;
  }
  /** Bodies never overlap: whoever is still inside a car's outline is moved to its side. Returns true if moved. */
  part(p, a, dt) {
    if (p.ghost ? !a.sim : a.mate) return false; /* whoever drives the car decides whom it hits */ const s = Math.sin(a.h), c = Math.cos(a.h), dx = p.x - a.x, dz = p.z - a.z; if (Math.abs(p.y - a.y) > 2.2 || dx * dx + dz * dz > (a.L / 2 + 1) ** 2) return false; const f = dx * s + dz * c, l = dx * c - dz * s, ol = a.W / 2 + BODY + 0.04 - Math.abs(l), of = a.L / 2 + BODY + 0.04 - Math.abs(f); if (ol <= 0 || of <= 0) return false;
    if (this.falls && a.v > (a.sim ? 1.8 : 3) && p.kind !== 'sit') return this.runDown(p, a, f, l, ol, of);
    if (a.v > 1.5 || ol < of) { const k = (l >= 0 ? 1 : -1) * ol; p.x += c * k; p.z -= s * k; } else { const k = (f >= 0 ? 1 : -1) * of; p.x += s * k; p.z += c * k; } if (a.sim && a.v > 0.5) a.sim.crowd = 1; if (a.v > 0.7) p.watch = 1.2; else if (p.kind === 'bike') { p.v = Math.min(p.v, 0.6); p.held = Math.min(6, (p.held || 0) + dt * 3); if ((p.butt = (p.butt || 0) + dt) > 8) { p.butt = 0; if (p.lane) this.offStreet(p); else if (p.I) this.about(p); } /* no way round: leave the street or turn back, or both wait for ever */ } return true; // held: a rider nose to nose with a standing car, who then steers round it
  }

  // ---------------------------------------------------------- blows and falls
  /** Joints of someone standing, walking or being hit, in the world: for drawing and for the start of a fall. */
  joints(p) {
    if (p.kind === 'bike') { const S = BIKES[p.ride], P = ridePose((this.P ||= new Float32Array(N)), S, { turn: p.phase * 6.2832, effort: 0.5, t: this.clock + p.id }); return joints(turns(P, (this.Q ||= new Float32Array(52))), P, { x: p.x, y: p.y - 0.03, z: p.z, h: p.h }, p.at ||= { p: new Float32Array(39), q: new Float32Array(52) }); }
    const P = gait((this.P ||= new Float32Array(N)), { phase: p.phase, M: p.kind === 'bike' ? 0 : p.move, R: p.run, A: Math.min(1, p.hop * 8), S: p.kind === 'sit' ? 1 : 0, low: 0.55, t: this.clock + p.id, br: Math.sin(this.clock * 1.7 + p.id) }); if (p.stance) overlay(P, p.stance.name, p.stance.t, p.stance.side || -1, p.move); if (p.clip) overlay(P, p.clip.name, p.clip.t, p.clip.side, p.move);
    return joints(turns(P, (this.Q ||= new Float32Array(52))), P, { x: p.x, y: p.y - 0.05 + p.hop, z: p.z, h: p.h }, p.at ||= { p: new Float32Array(39), q: new Float32Array(52) });
  }
  /** Takes a blow from `by`: { v, hit, side, down, harm }. Returns true when they go down. */
  strike(p, b, by) {
    const v = b.v; this.fright(p, by); if (p.ghost) { const down = !!this.falls && (this.random() < b.down || p.kind === 'bike'); this.shared.struck(p, { v, hits: [b.hit], side: b.side, down }); if (down) this.tumble(p, v, [b.hit]); else if (this.falls) p.clip = { name: 'flinch', t: 0, side: b.side }; return down; } const foe = by.tag !== undefined ? by : null; p.mate = by.mate; if (!this.falls) { this.shove(p, v[0] / 3, v[2] / 3, by); return false; } if (p.fall) { this.falls.hit(p.fall, ...b.hit); this.wound(p, (b.harm || 0) * 0.7, by); return true; }
    if (p.mad > 0 && b.harm && !p.clip && this.random() < 0.2) { p.clip = { name: 'guard', t: 0.3, side: 1 }; p.wind = Math.min(p.wind || 0, 0.25); p.foe = foe; this.wound(p, b.harm * 0.2, by); return false; } // somebody who is ready for it gets an arm in the way
    this.leave(p); p.sore += 1; p.scare = 9; p.with = null; p.struck?.(by, b); const over = this.wound(p, b.harm || 0, by);
    if (over || this.random() < b.down || p.sore > 1.5 || p.hp < 20 || p.kind === 'bike') { const went = this.knock(p, over ? [v[0] * 1.2, v[1] + 0.4, v[2] * 1.2] : v, [b.hit], by); if (over && !went) p.gone = true; return went; }
    p.clip = { name: 'flinch', t: 0, side: b.side }; p.fx = v[0] * 0.7; p.fz = v[2] * 0.7; p.flee = 0.3; p.watch = 0.9; p.from = { x: by.x, z: by.z }; this.temper(p, foe); return false;
  }
  /** Takes health off somebody. True when that was the end of them. People the story needs are only ever knocked out. */
  wound(p, n, by) {
    if (by) p.lastBy = by; if (p.dead) return true; if (!(n > 0)) return false; p.hp = (p.hp ?? vigour(p)) - n; if (p.hp > 0) return false; if (p.mind || p.post) { p.hp = 15; return false; } p.dead = true; p.died = this.clock; p.mad = 0; p.foe = null; p.clip = p.stance = null; if (p.fall) this.falls.kill(p.fall); for (const q of this.list) { if (q.with === p) q.with = null; if (q.foe === p) { q.foe = null; q.mad = 0; } } this.on.die?.(p, by); return true;
  }
  /** Off their feet. v: speed given to the whole body, on top of their own. */
  knock(p, v, hits = [], by = null, wait = this.random() * 1.6, under = false) {
    if (p.ghost) { if (p.fall || this.clock < p.held) return false; this.shared.struck(p, { v, hits, car: 1 }); return this.tumble(p, v, hits); }
    const own = [Math.sin(p.h) * p.v, 0, Math.cos(p.h) * p.v], f = this.falls?.start({ world: this.joints(p), v: v.map((k, i) => k + own[i] * 0.6), hits, owner: p, wait, under, dead: !!p.dead, up: (o) => { p.x = o.x; p.y = o.y; p.z = o.z; p.h = o.h; p.fall = null; p.v = p.hop = p.vy = 0; p.move = p.run = 0; p.watch = 0.6; p.scare = 12; if (!p.gone) { if (p.kind === 'walk') p.kind = 'stand'; this.leave(p); if (by) this.away(p, by); } } });
    if (!f) return false; if (p.kind === 'bike') { this.on.spill?.(p, [own[0] * 0.6 + v[0] * 0.8, 0.8 + v[1] * 0.4, own[2] * 0.6 + v[2] * 0.8]); p.kind = 'walk'; p.pace = 1.2 + this.random() * 0.4; p.tip = 0; p.side = 0.3; } this.leave(p); p.fall = f; this.shared?.fell(p, v, hits); p.mate = by?.mate; p.clip = null; p.flee = p.watch = 0; p.cross = p.ask = null; if (by) { p.from = { x: by.x, z: by.z }; if (!p.dead) this.temper(p, by.tag !== undefined ? by : null); } return true;
  }
  /** Somebody a friend looks after goes down on this screen too, and gets up when they do there. */
  tumble(p, v, hits) { const s = [Math.sin(p.h) * p.v * 0.6, 0, Math.cos(p.h) * p.v * 0.6], f = this.falls?.start({ world: this.joints(p), v: v.map((k, i) => k + s[i]), hits, owner: p, wait: 5, up: () => { p.fall = null; p.held = this.clock + 1.5; p.move = p.run = 0; } }); if (!f) return false; p.fall = f; p.clip = null; p.held = this.clock + 1.2; return true; }
  /** Moves somebody a friend looks after to where that friend says they are. */
  follow(p, dt, foot) {
    const o = p.net; if (p.clip && (p.clip.t += dt) >= CLIPS[p.clip.name].len) p.clip = null; if (p.fall) { p.x = p.fall.x; p.y = p.fall.y; p.z = p.fall.z; if (!o.down && p.fall.doll && this.clock > p.held) this.falls.rise(p.fall); return; } if (o.down && this.clock > p.held && this.tumble(p, [-Math.sin(p.h) * 1.4, 0.4, -Math.cos(p.h) * 1.4], [])) return;
    const s = Math.min(0.6, this.clock - o.at), v = o.down ? 0 : o.v, x = o.x + Math.sin(o.h) * v * s, z = o.z + Math.cos(o.h) * v * s, k = 1 - Math.exp(-dt * 7); p.v = v; if (Math.hypot(x - p.x, z - p.z) > 7) { p.x = x; p.z = z; p.y = o.y; p.h = o.h; } p.x += Math.sin(o.h) * v * dt + (x - p.x) * k; p.z += Math.cos(o.h) * v * dt + (z - p.z) * k; p.y += (o.y - p.y) * k; this.turn(p, o.h, dt * 7);
    p.phase = (p.phase + (v * dt) / (p.kind === 'bike' ? 2.4 : stride(Math.min(1, Math.max(p.move, 0.3)), p.run))) % 1; const q = Math.min(1, dt * 9); p.move += (clamp(v / 1.3, 0, 1) - p.move) * q; p.run += (clamp((v - 2) / 2, 0, 1) * (p.kind !== 'bike' && v > 2.2 ? 1 : 0) - p.run) * q; p.watch = o.busy ? 1 : 0; this.gaze(p, foot, dt);
  }
  /** Some people do not take it lying down, and now and then somebody beside them will not either. foe: another person, or null for the player. */
  temper(p, foe = null) {
    if (p.cop || p.mind || p.dead) return; if (!p.mad && (p.tag * 7) % 100 < 24) p.mad = 22; if (p.mad > 0) p.foe = foe; if (foe) return; let n = 0; for (const q of this.list) if (q.mad > 0 && !q.foe) n++;
    for (const q of this.list) { if (n > 2) break; if (q === p || q.fall || q.cop || q.mind || q.post || q.mad > 0 || q.kind === 'bike' || (q.tag * 11) % 100 > 13 || Math.hypot(q.x - p.x, q.z - p.z) > 9) continue; this.leave(q); q.mad = 18; q.foe = null; q.watch = 0; q.clip = null; n++; }
  }
  /** Two people who stopped to talk fall out. Rare, and never beside the player. */
  quarrel(eye) { if (!this.falls || this.list.some((p) => p.foe)) return; const a = this.list.find((p) => p.talk && !p.mind && !p.post && Math.hypot(p.x - eye.x, p.z - eye.z) > 14); if (!a) return; const b = this.list.find((p) => p !== a && p.talk && Math.hypot(p.x - a.x, p.z - a.z) < 1.6); if (!b) return; for (const [p, q] of [[a, b], [b, a]]) { this.leave(p); p.mad = 16 + this.random() * 14; p.foe = q; p.wind = this.random(); } }
  /** A car has caught someone: bumper, bonnet and doors do the rest, as bodies in the physics world. */
  runDown(p, a, f, l, ol, of) {
    const s = Math.sin(a.h), c = Math.cos(a.h), front = of < ol || a.v > 5 && Math.abs(l) < a.W / 2 - 0.1, k = front ? (f >= 0 ? 1 : -1) * of : (l >= 0 ? 1 : -1) * ol, nx = front ? s : c, nz = front ? c : -s; p.x += nx * k; p.z += nz * k; const heavy = a.kg / (a.kg + 75), over = this.wound(p, harmOf(a.v * heavy, 3.2) * (front ? 1 : 0.35) * (a.L < 2.5 ? 0.35 : 1), a), g = (front ? 0.8 : 0.25) * Math.min(1, heavy * 1.05), v = a.v * g, up = Math.min(3.4, a.v * (front ? 0.2 : 0.05));
    const leg = Math.min(110, a.v * 9) * (front ? 1 : 0.3), hits = [[8, a.ux * leg * 0.5, 0, a.uz * leg * 0.5], [11, a.ux * leg * 0.5, 0, a.uz * leg * 0.5]]; if (!this.knock(p, [a.ux * v + (front ? 0 : nx * Math.sign(k) * 1.2), up, a.uz * v + (front ? 0 : nz * Math.sign(k) * 1.2)], hits, a, 0.5 + this.random() * 2 + Math.min(2, a.v * 0.07), front && !a.sim?.bike && p.kind !== 'bike' && a.L > 2.5)) { if (over) p.gone = true; return false; } this.fright(p, a); p.mad = 0; this.on.runDown?.(p, a, front); return true;
  }
  /** Everyone near a fight or a crash: some freeze with their arms up, then all hurry away. */
  fright(p, by, r = 12) { for (const q of this.list) { if (q === p || q.ghost || q.fall || q.cop || q.mind || q.mad > 0 || q.kind === 'bike' || Math.hypot(q.x - by.x, q.z - by.z) > r || Math.abs(q.y - by.y) > 3) continue; if (q.with === p) q.with = null; if (q.kind !== 'walk') this.leave(q); q.from = { x: by.x, z: by.z }; q.scare = 7; if (this.falls && !q.clip && Math.hypot(q.x - by.x, q.z - by.z) < 5 && this.random() < 0.4) { q.clip = { name: 'cower', t: 0, side: 1 }; q.watch = 1.3; } else q.watch = 0.4 + this.random() * 0.8; this.away(q, by); } }
  /** Someone angry goes for the player, or for another person, and swings back. Badly hurt, they think better of it. True while they are busy with that. */
  fight(p, dt, foot) {
    if (p.mad <= 0) return false; p.mad -= dt; const T = p.foe ? (p.foe.gone || p.foe.dead ? null : p.foe) : foot, dx = T ? T.x - p.x : 0, dz = T ? T.z - p.z : 0, d = Math.hypot(dx, dz), weak = p.hp < vigour(p) * 0.3, low = !!(T?.down || T?.fall);
    if (!T || d > 18 || p.mad <= 0 || weak) { p.mad = 0; p.foe = null; p.stance = null; if (p.kind === 'walk') p.kind = 'stand'; this.leave(p); if (weak && T) { p.scare = 14; this.away(p, T); } return false; }
    this.turn(p, Math.atan2(dx, dz), dt * 9); const near = low ? 1.9 : 1.08, want = d > near ? (d > 4 ? 4.8 : 3.2) : d < near - 0.4 ? -1.2 : 0; p.v += clamp(want - p.v, -14 * dt, 8 * dt); p.around = (p.around || 0) + dt; const side = !low && d < 2.4 ? Math.sin(p.around * 0.9 + p.id) * 0.55 : 0; // they circle a little instead of standing face to face
    if (Math.abs(p.v) > 0.02 || side) { const x = p.x + ((dx / (d || 1)) * p.v + (dz / (d || 1)) * side) * dt, z = p.z + ((dz / (d || 1)) * p.v - (dx / (d || 1)) * side) * dt; if (!this.ground.hit(x, z, 0.24, p.y)) { p.x = x; p.z = z; } }
    p.wind = (p.wind || 0) - dt; if (d < 1.4 && p.wind <= 0 && !p.clip && !low) { let k = this.random(), name = 'hook'; for (const [n, w] of FOE) if ((k -= w) <= 0) { name = n; break; } p.clip = { name, t: 0, side: this.random() < 0.7 ? -1 : 1, foe: true }; p.wind = this.random() < 0.35 ? CLIPS[name].len * 0.8 : 1 + this.random() * 0.9; } this.stand(p, dt); return true; // some follow one swing with another
  }
  /** One of their blows arrives. */
  land(p, c, foot) {
    const T = p.foe || foot; if (!T || T.gone || T.fall) return; const dx = T.x - p.x, dz = T.z - p.z, d = Math.hypot(dx, dz) || 1, m = MOVES[c.name]; if (d > 1.55 || Math.abs(wrap(Math.atan2(dx, dz) - p.h)) > 0.9) return; if (!p.foe) { if (T.mate !== undefined) this.shared?.mate(T.mate, p, dx / d, dz / d); else this.on.hitPlayer?.(p, dx / d, dz / d, c); return; }
    this.strike(T, { v: [(dx / d) * m.v, m.lift, (dz / d) * m.v], hit: [m.part, (dx / d) * m.hit, m.hit * 0.15, (dz / d) * m.hit], side: c.side, down: m.down * 0.5, harm: m.harm * 0.7 }, p); this.on.thump?.(p, m.thud);
  }

  // ---------------------------------------------------------- riding in the street
  /** Starts somebody riding along the right-hand edge of a street that suits bikes: most of them round the bike shop. */
  joinStreet(eye, first) {
    const r = this.random, a = r() * 6.283, far = 30 + r() * 170, n = this.roads.nearest(eye.x + Math.sin(a) * far, eye.z + Math.cos(a) * far, 5, 1); if (!n || !first && !this.unseen(n.x, n.z, eye)) return; const e = this.w.edges[n.e]; if (e[2] < 3 || e[8] & 1 || e[7] > 36 || this.roads.len[n.e] < 25) return;
    const d = e[5] || r() < 0.5 ? 1 : -1, s = 4 + r() * (this.roads.len[n.e] - 12), kind = pickKind(r(), 0.36, 0.3), q = this.lay(n.e, d, s, [0, 0, 0]); if (this.list.some((p) => Math.hypot(p.x - q[0], p.z - q[1]) < 12) || this.cars.some((c) => Math.hypot(c.x - q[0], c.z - q[1]) < 8)) return; const v = (kind === 'road' ? 6.4 : kind === 'ebike' ? 6.6 : kind === 'scooter' ? 5.4 : 4.9) + r() * 1.2;
    this.add({ x: q[0], z: q[1], y: this.ground.height(q[0], q[1], terrain(this.w, q[0], q[1])), h: q[2], v, pace: v, kind: 'bike', ride: kind, lane: { e: n.e, d, s, halt: 0 } });
  }
  /** A point of the riding line: just inside the right-hand edge, `s` metres along. */
  lay(i, d, s, o) { const e = this.w.edges[i], p = e[9], n = p.length / 2; for (let k = 1; k < n; k++) { const a = d > 0 ? k - 1 : n - k, b = d > 0 ? k : n - 1 - k, ax = p[2 * a] / 10, az = p[2 * a + 1] / 10, dx = p[2 * b] / 10 - ax, dz = p[2 * b + 1] / 10 - az, l = Math.hypot(dx, dz) || 1e-6; if (s > l && k < n - 1) { s -= l; continue; } const w = e[6] / 10 - 0.35, t = s / l; o[0] = ax + dx * t - (dz / l) * w; o[1] = az + dz * t + (dx / l) * w; o[2] = Math.atan2(dx, dz); return o; } return o; }
  street(p, dt, foot) {
    const L = p.lane, len = this.roads.len[L.e], left = len - L.s, e = this.w.edges[L.e], end = L.d > 0 ? e[1] : e[0], c = this.roads.control(L.e, L.d); if (L.next === undefined && left < 40) { const from = this.lay(L.e, L.d, len, [0, 0, 0])[2], o = this.roads.out[end].filter(([i, d]) => { const f = this.w.edges[i]; return i !== L.e && f[2] > 2 && f[2] < 6 && !(f[8] & 1) && f[7] < 37 && this.roads.len[i] > 3; }).map(([i, d]) => { const h = this.lay(i, d, 0, [0, 0, 0])[2], t = wrap(h - from); return { e: i, d, t, k: Math.max(0.02, 1.1 - Math.abs(t)) * (0.4 + this.random()) }; }).filter((q) => Math.abs(q.t) < 2.4).sort((a, b) => b.k - a.k); L.next = o[0] || null; }
    let want = p.pace; const bend = L.next ? Math.abs(L.next.t) : 0; if (left < 14 && bend > 0.6) want = Math.min(want, 3.4); const line = left - (c?.back || 0) - 1.2; if (c && line > -0.5 && line < 24) { const go = c.kind === CTL.SIGNAL ? this.roads.phase(c.j, c.phase, this.t) === 2 || line < 2 && p.v > 3 : c.kind === CTL.STOP ? L.halt > 1.1 : true; if (!go) want = Math.min(want, Math.sqrt(Math.max(0, 2 * 1.9 * (line - 0.4)))); if (c.kind === CTL.STOP && p.v < 0.7 && line < 3) L.halt += dt; }
    const s = Math.sin(p.h), q = Math.cos(p.h); for (const a of this.cars) { const dx = a.x - p.x, dz = a.z - p.z, f = dx * s + dz * q, l = Math.abs(dx * q - dz * s), g = f - a.L / 2 - 1.2; if (f > 0 && f < 14 && l < a.hw + 0.4 && Math.abs(a.y - p.y) < 2) want = Math.min(want, Math.max(0, a.v * Math.max(0, a.ux * s + a.uz * q)) + Math.max(0, g - 0.8) * 0.6); } if (foot) { const dx = foot.x - p.x, dz = foot.z - p.z, f = dx * s + dz * q; if (f > 0 && f < 8 && Math.abs(dx * q - dz * s) < 0.8) want = Math.min(want, Math.max(0, f - 2) * 0.7); }
    p.v += clamp(want - p.v, -4.5 * dt, 1.4 * dt); const T = (this.q3 ||= [0, 0, 0]), ahead = L.s + 2.2 + p.v * 0.45; if (ahead < len || !L.next) this.lay(L.e, L.d, Math.min(ahead, len + 3), T); else this.lay(L.next.e, L.next.d, ahead - len, T); if (p.v > 0.1) { this.turn(p, Math.atan2(T[0] - p.x, T[1] - p.z), dt * 4.5); const m = p.v * dt, S = Math.sin(p.h), C = Math.cos(p.h), at = this.lay(L.e, L.d, Math.min(L.s, len), (this.q4 ||= [0, 0, 0])); p.x += S * m; p.z += C * m; L.s += Math.max(m * 0.35, m * Math.cos(wrap(p.h - at[2]))) + clamp((p.x - at[0]) * Math.sin(at[2]) + (p.z - at[1]) * Math.cos(at[2]), 0, 3) * dt; } else p.tip = (p.tip || 0) * 0.9;
    if (L.s >= len) { if (L.next) p.lane = { e: L.next.e, d: L.next.d, s: L.s - len, halt: 0 }; else this.offStreet(p); } this.stand(p, dt);
  }

  // ---------------------------------------------------------- one person, one frame
  step(p, dt, eye, foot) {
    if (p.fall) { p.x = p.fall.x; p.y = p.fall.y; p.z = p.fall.z; return; } p.sore = Math.max(0, p.sore - dt * 0.12);
    if (p.clip) { const c = p.clip, was = c.t, k = CLIPS[c.name]; c.t += dt; if (c.foe && was < k.hit && c.t >= k.hit) this.land(p, c, foot); if (c.t >= k.len) p.clip = null; }
    if (p.stance) { const s = p.stance, k = CLIPS[s.name]; s.t = k.held ? Math.min(0.5, s.t + dt) : s.t + dt > k.len - 0.17 ? 0.08 : s.t + dt; }
    p.phase = (p.phase + (p.v * dt) / (p.kind === 'bike' ? 2.4 : stride(Math.min(1, Math.max(p.move, 0.3)), p.run))) % 1; const near = Math.abs(p.x - eye.x) < 60 && Math.abs(p.z - eye.z) < 60; const ran = this.notice(p); if (ran && (p.kind === 'sit' || p.kind === 'stand')) this.leave(p);
    if (p.hop > 0 || p.vy > 0) { p.hop += p.vy * dt; p.vy -= 9.81 * dt; if (p.hop <= 0) { p.hop = 0; p.vy = 0; } }
    if (p.flee > 0) { p.flee -= dt; const x = p.x + p.fx * dt, z = p.z + p.fz * dt; if (!this.ground.hit(x, z, 0.2, p.y)) { p.x = x; p.z = z; } p.v = Math.hypot(p.fx, p.fz); if (p.from) this.turn(p, Math.atan2(p.fx, p.fz), dt * 9); this.stand(p, dt); return; }
    if (p.watch > 0) { p.watch -= dt; p.v = Math.max(0, p.v - 9 * dt); if (p.from) { this.turn(p, Math.atan2(p.from.x - p.x, p.from.z - p.z), dt * 6); } this.stand(p, dt); return; }
    if (p.cop && this.cop) { this.cop(p, dt, foot); return; }
    if (p.mad > 0 && this.fight(p, dt, foot)) return;
    if (p.mind) { p.mind(p, dt, foot); return; } // someone with a head of their own: a footballer, Andy
    if (p.lane) return this.street(p, dt, foot); if (p.kind === 'sit' || p.kind === 'stand') { p.v = 0; if ((p.rest -= dt) < 0) this.leave(p); else if (foot && p.kind === 'stand' && Math.hypot(foot.x - p.x, foot.z - p.z) < 0.6) this.aside(p, foot); this.gaze(p, foot, dt); this.stand(p, dt); return; }
    const bike = p.kind === 'bike'; if (p.held > 0) p.held -= dt; if (p.butt > 0) p.butt -= dt * 0.3; if (p.scare > 0) p.scare -= dt; let want = p.scare > 0 && !bike ? Math.max(p.pace, 3.3) : p.pace, r = this.ahead(p); if (p.cross && (!r || r[0] !== p.cross) && this.over(p)) p.cross = null;
    if (r && r[0] !== p.cross) { const [c, m] = r, stop = bike ? 1.1 : 0.5; if (m < stop + (bike ? 7 : 1.2)) { const need = (c.len + Math.max(0, m)) / (bike ? 3.5 : Math.max(1.3, p.pace) * 1.1); if (this.safe(c, need, p.road || p.wait > 6)) { p.cross = c; p.wait = 0; } else { p.ask = c; want = m < stop ? 0 : Math.min(want, 0.35 + (m - stop) * (bike ? 0.7 : 1.4)); if (m < stop + 0.4) { p.wait += dt; if (p.wait > WAITS && !bike) { this.about(p); p.wait = 0; } } } } }
    if (p.cross) want = bike ? Math.max(3.4, want * 0.8) : Math.max(1.35, want * 1.12);
    if ((this.tick + p.id) % 5 === 0) this.room(p, foot, bike); if (p.hold > 0) { p.hold -= dt; want = Math.min(want, bike ? 1.6 : 0.5); }
    const q = this.q, look = bike ? 2.2 : 0.75; let I = p.I, d = p.d, s = p.s + look; if (s > I.len) { const n = this.onward(p); if (n) { s = Math.min(s - I.len, n.I.len); I = n.I; d = n.d; } else s = I.len; } const off = clamp(p.side + p.shift, -I.room[d > 0 ? 1 : 0], I.room[d > 0 ? 0 : 1]) + p.dodge; this.net.at(I, d, s, off, q); const dx = q[0] - p.x, dz = q[1] - p.z, l = Math.hypot(dx, dz); if (bike) want = Math.min(want, 1.6 + 5 * Math.max(0, Math.cos(wrap(Math.atan2(dx, dz) - p.h))));
    p.v += clamp(want - p.v, -(bike ? 4 : 5) * dt, (bike ? 1.6 : 3) * dt); let gone = 0; if (l > 0.05 && p.v > 0.02) { const m = Math.min(p.v * dt, l); let nx = p.x + (dx / l) * m, nz = p.z + (dz / l) * m; if (near && (this.tick + p.id) % 3 === 0) { const b = this.ground.furniture?.hit(nx, nz, 0.26, p.y); if (b) { nx += b[0] * b[2]; nz += b[1] * b[2]; } } gone = m; p.x = nx; p.z = nz; this.turn(p, Math.atan2(dx, dz), dt * (bike ? 3.2 : 6)); }
    this.net.at(p.I, p.d, p.s, 0, q); p.s += clamp((p.x - q[0]) * Math.sin(q[2]) + (p.z - q[1]) * Math.cos(q[2]), 0, gone * 1.6 + (l > look * 2 ? 0 : 0.02)); if (l < look * 0.3 && want > 0.3) p.s += Math.max(0.6, p.v) * dt; /* in a hairpin the point ahead can lie right here: move on past it */ if (want > 0.4 && l > 3.5) { p.stuck += dt; if (p.stuck > 9) p.gone = !near || p.stuck > 25; } else p.stuck = 0;
    if (p.s >= p.I.len - 0.05) { const n = this.onward(p); if (n) { p.I = n.I; p.d = n.d; p.s = 0; p.to = null; if (!bike) p.side = clamp(p.side, 0.1, Math.max(0.2, n.I.hw - 0.3)); } else this.about(p); } this.gaze(p, foot, dt); this.stand(p, dt);
  }
  over(p) { const c = p.cross; return !p.I.cross.includes(c) && !(p.to && p.to.I.cross.includes(c)) || p.I.cross.includes(c) && this.along(p.I, p.d, c, p.s) > 1e8; }
  /** A rider leaves the street for the nearest path. */
  offStreet(p) { p.lane = null; const a = this.net.attach(p.x, p.z); if (!a) { p.gone = true; return; } p.I = this.net.info(a.i); p.d = Math.cos(this.net.at(p.I, 1, a.s, 0, [0, 0, 0])[2] - p.h) > 0 ? 1 : -1; p.s = p.d > 0 ? a.s : p.I.len - a.s; p.side = Math.max(0.2, p.I.hw - 0.35) * 0.75; p.to = null; }
  about(p) { p.d = -p.d; p.s = p.I.len - p.s; p.to = null; p.cross = null; }
  turn(p, h, k) { if (p.kind === 'bike') { const d = wrap(h - p.h) * Math.min(1, k); p.tip = (p.tip || 0) + (clamp(Math.atan((p.v * d) / Math.max(this.dt, 0.004) / 9.81), -0.45, 0.45) - (p.tip || 0)) * Math.min(1, this.dt * 6); } p.h = wrap(p.h + wrap(h - p.h) * Math.min(1, k)); }
  stand(p, dt) { const I = p.I, deck = I?.bridge && p.kind !== 'sit' ? this.net.deck(I, p.d, p.s) : undefined, y = this.ground.height(p.x, p.z, deck ?? p.y), up = y - p.y; p.y += Math.abs(up) > 1.5 ? up : up * Math.min(1, dt * 14); const k = Math.min(1, dt * 9), run = p.kind !== 'bike' && p.v > 2.2; p.move += (clamp(p.v / 1.3, 0, 1) - p.move) * k; p.run += (clamp((p.v - 2) / 2, 0, 1) * (run ? 1 : 0) - p.run) * k; }
  /** Heads turn to someone on foot who comes close. */
  gaze(p, foot, dt) { let g = p.talk ? Math.sin(this.clock * 0.6 + p.id) * 0.2 : 0; if (foot) { const dx = foot.x - p.x, dz = foot.z - p.z, d = Math.hypot(dx, dz); if (d < 4.5) { const a = wrap(Math.atan2(dx, dz) - p.h); if (Math.abs(a) < 1.9) g = clamp(a, -1.1, 1.1); } } p.look += (g - p.look) * Math.min(1, dt * 4); }
  /** Keep to one side of people coming the other way, slower people and the player. */
  room(p, foot, bike) {
    const s = Math.sin(p.h), c = Math.cos(p.h), reach = bike ? 7 : 2.4; let k = 0, slow = false; const see = (x, z, v, h, w) => { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > reach || Math.abs(dz) > reach) return; const f = dx * s + dz * c, l = dz * s - dx * c; if (f < 0.05 || f > reach || Math.abs(l) > w) return; if (Math.cos(h - p.h) > 0.5 && v > p.v - 0.15) { if (f < (bike ? 2.2 : 0.7) && Math.abs(l) < 0.4) slow = true; return; } k = l > 0.02 || l > -0.02 && !bike && Math.cos(h - p.h) < 0 ? -1 : 1; if (bike && f < 3) slow = true; };
    if (p.with && !p.with.gone) { const o = p.with, f = (o.x - p.x) * s + (o.z - p.z) * c; if (Math.abs(f) < 6) p.pace = clamp(o.pace + f * 0.35, 0.8, 1.9); } for (const o of this.list) if (o !== p && o !== p.with && o.with !== p) see(o.x, o.z, o.v, o.h, 0.62); if (foot) see(foot.x, foot.z, foot.speed, foot.h, 0.8); const to = k * (bike ? 0.9 : 0.5); p.shift += clamp(to - p.shift, -0.22, 0.22) * (k ? 1 : 0.4); if (slow) p.hold = 0.35; if (!bike || p.held > 1 || p.dodge) this.round(p);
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
    for (const q of this.list) { if (q === p || q.ghost || q.cop || q.mind || q.kind === 'bike' || Math.hypot(q.x - by.x, q.z - by.z) > 8 || Math.abs(q.y - by.y) > 3) continue; if (q.with === p) q.with = null; if (q.kind !== 'walk') this.leave(q); q.watch = 0.9 + this.random() * 0.8; q.scare = 5; q.from = from; this.away(q, by); }
  }
  /** Turn round if their way leads past `by`. */
  away(p, by) { if (!p.I || p.cross) return; const q = this.net.at(p.I, p.d, p.s, 0, this.q); if ((by.x - p.x) * Math.sin(q[2]) + (by.z - p.z) * Math.cos(q[2]) > 0) this.about(p); }
  /** Run into at full tilt: they stagger or go over. */
  barge(p, foot) { const dx = p.x - foot.x, dz = p.z - foot.z, d = Math.hypot(dx, dz) || 0.01; if (!this.falls || d > 0.66 || p.cop || p.mind || p.fall || p.bumped > this.clock || Math.abs(p.y - foot.y) > 1 || Math.cos(Math.atan2(dx, dz) - foot.h) < 0.4) return; p.bumped = this.clock + 2; const s = Math.sin(foot.h), c = Math.cos(foot.h); this.on.barge?.(p); if (this.random() < 0.55 || p.kind === 'bike') this.knock(p, [s * 2.6 + (dx / d) * 0.8, 0.6, c * 2.6 + (dz / d) * 0.8], [[1, s * 14, 0, c * 14]], foot, 0); else { this.leave(p); p.clip = { name: 'flinch', t: 0, side: 1 }; p.fx = s * 2 + dx / d; p.fz = c * 2 + dz / d; p.flee = 0.3; p.watch = 1; p.from = { x: foot.x, z: foot.z }; this.temper(p); } }
  aside(p, foot) { const dx = p.x - foot.x, dz = p.z - foot.z, d = Math.hypot(dx, dz) || 0.01, m = 0.62 - d; if (m <= 0) return; const x = p.x + (dx / d) * m, z = p.z + (dz / d) * m; if (!this.ground.hit(x, z, 0.2, p.y)) { p.x = x; p.z = z; } }

  /**
   * eye: { x, z, h } the camera. foot: the player when walking, or null.
   * cars: [{ sim, spec, own }]; `own` cars are real physics cars that ease off when they are about to touch someone.
   */
  update(dt, { eye, foot = null, cars = [], t = 0, first = false }) {
    this.dt = dt; this.clock += dt; this.t = t; this.tick = (this.tick || 0) + 1; const L = this.list; if (first || this.last && Math.hypot(eye.x - this.last[0], eye.z - this.last[1]) > 70) { this.shared?.leaving(); this.clear(); this.fill = 1.2; } this.last = [eye.x, eye.z];
    const eyes = this.eyes?.length ? this.eyes : null, feet = this.feet?.length ? this.feet : null; this.apart = eyes ? L.reduce((n, p) => n + (Math.abs(p.x - eye.x) > RANGE || Math.abs(p.z - eye.z) > RANGE ? 1 : 0), 0) : 0;
    this.survey(eye.x, eye.z); this.fill -= dt; let own = 0; for (const p of L) if (p.mind || p.dead) own++; this.row = (this.row ?? 90) - dt; if (this.row < 0) { this.row = 120 + this.random() * 200; this.quarrel(eye); } if (this.tick % 30 === 0) { const l = L.filter((p) => p.dead); for (const p of l) if (this.clock - p.died > (this.unseen(p.x, p.z, eye) ? 25 : LIES)) p.gone = true; if (l.length > 16) l[0].gone = true; } if (this.size - own < this.wanted) for (let k = this.fill > 0 ? TOPS : 2; k > 0 && this.size - own < this.wanted; k--) this.spawn(eye, this.fill > 0);
    this.cars.length = 0; for (const c of cars) if (Math.abs(c.sim.x - eye.x) < 330 && Math.abs(c.sim.z - eye.z) < 330) this.cars.push(this.car(c.sim, c.spec, c.own, undefined, c.mate)); let far = this.size - own - this.wanted;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; if (p.ghost && !p.gone) continue; let d = Math.hypot(p.x - eye.x, p.z - eye.z); if (eyes) for (const e of eyes) d = Math.min(d, Math.hypot(p.x - e.x, p.z - e.z)); if (p.gone || d > GONE || !p.cop && !p.lane && !p.post && far > this.wanted * 0.15 && d > 60 && this.unseen(p.x, p.z, eye)) { if (p.seat) p.seat.used = false; this.falls?.drop(p.fall); p.gone = true; L.splice(i, 1); far--; } }
    this.staff(eye); if ((this.tick % 9 === 0 || first || this.fill > 0) && this.max) { const near = Math.max(0, 1 - Math.hypot(eye.x - SHOP[0], eye.z - SHOP[1]) / 900), want = Math.round((4 + 8 * near) * (WHEELS[this.time] ?? 1) * Math.min(1, this.max / 110)); let n = 0; for (const p of L) if (p.lane) n++; if (n < want) this.joinStreet(eye, this.fill > 0 || first); } for (const p of L) { p.ask = null; if (p.ghost) this.follow(p, dt, foot); else this.step(p, dt, eye, feet && !p.cop ? this.nearest(p, foot, feet) : foot); if (p.fall) continue; if (!p.ghost && p.kind !== 'sit') { if (foot && !foot.down) { if (foot.speed > 5.2) this.barge(p, foot); this.aside(p, foot); } if (feet) for (const f of feet) if (!f.down) this.aside(p, f); } for (let k = 0; k < 2 && !p.fall; k++) { let moved = false; for (const a of this.cars) if (this.part(p, a, dt)) moved = true; if (!moved) break; } }
    for (const a of this.cars) if (a.sim?.crowd) { const k = Math.exp(-dt * 5.5 * a.sim.crowd); if (a.v > 2.2) { a.sim.vf *= k; a.sim.vl *= k; } a.sim.crowd = 0; } // the car is slowed, not struck
    const W = this.walkers; W.length = 0; for (const p of L) { if (p.ghost) { const o = p.net, c = p.crossAt; if (o.on || c && o.wait) W.push({ narrow: 0, x: p.x, z: p.z, y: p.y, h: p.h, speed: p.v, crossing: o.on, waiting: !o.on, at: c }); continue; } if (p.dead && this.clock - p.died > 14) continue; if (p.kind !== 'sit' && (this.tick + p.id) % 6 === 0) { const m = this.roads.nearest(p.x, p.z, 8, 1, p.y); p.road = !!m && m.d < this.w.edges[m.e][6] / 10 - 0.15; } const c = p.cross || p.ask, s = p.cross && this.onRoad(p) || p.road && (p.v > 0.3 || p.fall || p.mad > 0); p.onRoad = !!s; p.waits = !!c && !p.cross && !s; if (!c && !s) continue; W.push({ narrow: p.lane ? 0.2 : 0, x: p.x, z: p.z, y: p.y, h: p.h, speed: p.v, crossing: s, waiting: !p.cross && !s, at: c }); }
  }
  /** Who this person looks at or is angry with: this player or a friend. */
  nearest(p, foot, feet) { if (p.mad > 0) return p.mate === undefined ? foot : feet.find((f) => f.mate === p.mate) || null; let b = foot, d = foot ? Math.hypot(foot.x - p.x, foot.z - p.z) : 1e9; for (const f of feet) { const e = Math.hypot(f.x - p.x, f.z - p.z); if (e < d) { d = e; b = f; } } return b; }
  onRoad(p) { const c = p.cross; if (!p.I.cross.includes(c)) return false; const g = this.along(p.I, p.d, c, p.s); return g < 0.3 && g > -1e8; }

  // ---------------------------------------------------------- police
  /** People within `r` metres of a point. */
  count(x, z, r) { let n = 0; for (const p of this.list) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && Math.hypot(p.x - x, p.z - z) < r) n++; return n; }
  bySchool(x, z, m = 45) { return this.schools.some((s) => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && (this.ground.inside(s.p, x * 10, z * 10) || this.rim(s.p, x, z) < m)); }
  rim(p, x, z) { let b = 1e9; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) { const ax = p[j] / 10, az = p[j + 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; }
  /** The most a police car should do here, m/s: 25 mph by a school in school hours, less among people. */
  limit(s) { let v = 99; if (schoolHours(this.time) && this.bySchool(s.x, s.z)) v = 11.2; const a = 10 + s.speed * 0.8, n = this.count(s.x + Math.sin(s.h) * a, s.z + Math.cos(s.h) * a, 16 + s.speed * 0.5); if (n >= 10) v = Math.min(v, 6.7); else if (n >= 4) v = Math.min(v, 9); return v; }
}
