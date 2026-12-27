/**
 * A game of American football as plain numbers: eleven a side, downs, passes, runs, kicks, a clock and a score. It plays itself, and one
 * person can take a place in it. No drawing and no real people here; arena.js gives the men bodies. Runs in Node for tests.
 * Field frame, metres: x across, z along, the middle of the field at 0, 0. A team attacks towards +z or -z and changes ends every quarter.
 */
export const YARD = 0.9144, HALF = 50 * YARD, END = 60 * YARD, SIDE = 80 / 3 * YARD, HASH = SIDE / 3, QUARTER = 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot, G = 9.81;
/** Where the offence stands: [metres to the right, metres behind the line]. Quarterback, runner, five linemen, two wide, slot, tight end. */
export const OFFENCE = [[0, 4.6], [1.9, 5], [0, 0.55], [-1.35, 0.75], [1.35, 0.75], [-2.75, 0.95], [2.75, 0.95], [-17, 0.7], [17, 0.7], [-9, 1.6], [4.3, 0.95]];
/** And the defence, across from them: two safeties, four linemen, three linebackers, two corners. */
export const DEFENCE = [[3, 13], [-7, 8], [-0.75, 1], [0.85, 1], [-3.3, 1.05], [3.5, 1.05], [-4.2, 4.6], [0.4, 5], [5, 4.8], [-17, 5], [17, 5]];
const COVERS = { 9: 7, 10: 8, 1: 9, 8: 10, 7: 1 }, BLOCKS = { 2: 2, 3: 2, 4: 3, 5: 4, 6: 5 }, CATCH = [7, 8, 9, 10, 1];
/** Routes: [metres towards the middle, metres up the field] from where each receiver starts. A play without routes is a run to `gap` metres right. */
export const PLAYS = [
  { name: 'Slants', routes: { 7: [[0, 4], [9, 11]], 8: [[0, 4], [9, 11]], 9: [[-2, 9], [-7, 10]], 10: [[0, 6], [0, 6]], 1: [[-7, 1], [-9, 6]] } }, { name: 'Four verticals', routes: { 7: [[0, 14], [1, 42]], 8: [[0, 14], [1, 42]], 9: [[1, 14], [2, 40]], 10: [[-2, 12], [-3, 38]], 1: [[-6, 2], [-8, 4]] } },
  { name: 'Curls', routes: { 7: [[0, 11], [1, 8.5]], 8: [[0, 11], [1, 8.5]], 9: [[0, 6], [6, 6.5]], 10: [[0, 5], [5, 5.5]], 1: [[-6, 0], [-8, 3]] } }, { name: 'Out and up', routes: { 7: [[0, 8], [-3, 10], [-3, 34]], 8: [[0, 16], [12, 22]], 9: [[0, 7], [-6, 7.5]], 10: [[0, 9], [8, 12]], 1: [[-5, 1], [-6, 8]] } },
  { name: 'Screen', routes: { 7: [[1, 6], [2, 14]], 8: [[1, 6], [2, 14]], 9: [[-2, 0.5], [-3, 1]], 10: [[0, 5], [0, 12]], 1: [[-6, -1], [-9, 0]] } }, { name: 'Inside run', gap: 1.8 }, { name: 'Off tackle', gap: -4.4 }, { name: 'Sweep right', gap: 11 },
];
const PASSES = PLAYS.filter((p) => p.routes), RUNS = PLAYS.filter((p) => !p.routes);

export class Gridiron {
  /** on(event, data): snap, throw, catch, drop, pick, sack, tackle, touchdown, kick, good, wide, punt, down, turnover, quarter, final. */
  constructor({ random = Math.random, on = () => {} } = {}) { this.random = random; this.on = on; this.user = null; this.men = [0, 1].map((t) => Array.from({ length: 11 }, (_, i) => ({ t, i, x: (t ? 5 : -5) + i * 0.6, z: (i - 5) * 2, h: 0, v: 0, down: 0, shed: 0, leg: 0, tx: 0, tz: 0, face: 0, fast: 5 }))); this.start(); }
  start() { this.score = [0, 0]; this.quarter = 1; this.clock = QUARTER; this.poss = this.random() < 0.5 ? 0 : 1; this.over = 0; this.say = ''; this.kickoff(this.poss); }
  /** Which way team t attacks this quarter. */
  dir(t = this.poss) { return (t === 0 ? 1 : -1) * (this.quarter % 2 ? 1 : -1); }
  /** Metres from the line to the end zone. */
  get togo() { return HALF - this.los * this.dir(); }
  get offence() { return this.men[this.poss]; } get defence() { return this.men[1 - this.poss]; }
  kickoff(t) { this.poss = t; this.first(-HALF * this.dir(t) + 25 * YARD * this.dir(t), 0); }
  first(z, x = 0) { this.los = z; this.at = clamp(x, -HASH, HASH); this.down = 1; this.mark = z + this.dir() * 10 * YARD; this.huddle(); }
  huddle(wait = 0) { this.phase = 'huddle'; this.t = -wait; this.ball = { x: this.at, y: 0.15, z: this.los, vx: 0, vy: 0, vz: 0, held: null, air: false }; this.play = null; this.carrier = null; }
  /** The place a man should stand before the snap. */
  spot(m) { const d = this.dir(), off = m.t === this.poss, [a, b] = off ? OFFENCE[m.i] : DEFENCE[m.i]; const x = clamp(this.at + a * d * (off ? -1 : -1), -SIDE + 0.8, SIDE - 0.8); return [x, clamp(this.los + (off ? -b : b) * d, -END + 0.6, END - 0.6)]; }
  call() {
    const r = this.random, far = this.togo, u = this.user && this.user.t === this.poss; if (this.down === 4 && !u) { if (far < 33 * YARD + 2) return { name: 'Field goal', kick: true }; if (this.need > 1.6 || far > 55) return { name: 'Punt', punt: true }; }
    return u || r() < (this.down > 2 && this.need > 4 ? 0.85 : 0.52) ? PASSES[Math.floor(r() * PASSES.length)] : RUNS[Math.floor(r() * RUNS.length)];
  }
  /** Metres still wanted for a first down. */
  get need() { return Math.max(0, (this.mark - this.los) * this.dir()); }
  /** The down as people say it. */
  get downText() { const n = ['1st', '2nd', '3rd', '4th'][this.down - 1], g = this.togo <= this.need + 0.5; return `${n} & ${g ? 'goal' : Math.max(1, Math.round(this.need / YARD))}`; }
  get spotText() { const y = Math.round(50 - Math.abs(this.los) / YARD); return y >= 50 ? 'the 50' : `${this.los * this.dir() < 0 ? 'own' : 'opp'} ${Math.max(1, y)}`; }

  // ---------------------------------------------------------- a play
  snap() {
    if (this.phase !== 'set') return false; this.phase = 'live'; this.t = 0; this.carrier = this.offence[0]; this.ball.held = this.carrier; this.live = { passed: false, crossed: false, wait: 1.5 + this.random() * 1.5, target: null }; for (const m of [...this.men[0], ...this.men[1]]) { m.leg = 0; m.shed = 0; m.from = [m.x, m.z]; m.beat = 0; } this.on('snap', { play: this.play }); if (this.play.kick || this.play.punt) this.boot(); return true;
  }
  /** Sends the ball to a point; it comes down there `secs` later. */
  loft(x, z, secs, y1 = 1.5, y0 = 1.95) { const b = this.ball, f = this.carrier || b; b.x = f.x; b.z = f.z; b.y = y0; b.vx = (x - b.x) / secs; b.vz = (z - b.z) / secs; b.vy = (y1 - y0) / secs + (G * secs) / 2; b.left = secs; b.held = null; b.air = true; this.carrier = null; }
  /** How far the nearest defender is from a point. */
  gap(x, z, of = this.defence) { let d = 99; for (const m of of) if (!m.down) d = Math.min(d, hyp(m.x - x, m.z - z)); return d; }
  /** Throws to receiver i, ahead of where he is running. */
  pass(i) {
    if (this.phase !== 'live' || !this.carrier || this.carrier.i !== 0 || this.carrier.t !== this.poss || this.live.passed) return false; const q = this.carrier, m = this.offence[i]; if (!m || m.down || i === 0) return false; if ((q.z - this.los) * this.dir() > 0.3) return false;
    let T = 0.8; for (let k = 0; k < 4; k++) T = clamp(hyp(m.x + (m.vx || 0) * T - q.x, m.z + (m.vz || 0) * T - q.z) / 19, 0.4, 2.7); const miss = Math.max(0, T - 0.7) * 0.55, r = () => this.random() - 0.5, x = clamp(m.x + (m.vx || 0) * T + r() * miss, -SIDE - 1, SIDE + 1), z = m.z + (m.vz || 0) * T + r() * miss; this.live.passed = true; this.live.target = m; m.tx = x; m.tz = z; q.act = 'throw'; q.actT = 0; this.loft(x, z, T); this.on('throw', { from: q, to: m, x, z }); return true;
  }
  boot() { const d = this.dir(), k = this.offence[0], r = this.random; this.live.kick = this.play.kick ? 'goal' : 'punt'; k.act = 'kick'; k.actT = 0; if (this.play.kick) { const far = hyp(this.at, this.togo + 10 * YARD), good = r() < clamp(1.25 - far / 52, 0.12, 0.96), T = 1.2 + far / 34; this.live.good = good; this.loft(good ? (r() - 0.5) * 3 : (r() < 0.5 ? -1 : 1) * (5 + r() * 3), d * (END + 1), T, good ? 5.5 : 5, 0.3); } else this.loft(clamp(this.at + (r() - 0.5) * 16, -SIDE + 3, SIDE - 3), this.los + d * (30 + r() * 14), 3.1, 1.2, 0.9); this.on('kick', { kind: this.live.kick }); }
  /** The ball is dead at a point. why: tackle, out, drop, sack. */
  dead(z, x, why, extra = {}) {
    const d = this.dir(), T = this.poss; this.phase = 'dead'; this.t = 0; this.ball.air = false; this.ball.held = why === 'drop' ? null : this.carrier; if (why !== 'drop') { if ((z + d * 0) * d <= -HALF) { this.score[1 - T] += 2; this.on('safety', { t: 1 - T }); this.after = () => this.kickoff(1 - T); return; } this.los = clamp(z, -HALF + 0.5, HALF - 0.5); this.at = clamp(x, -HASH, HASH); }
    const won = this.need <= 0.01; if (won) { this.on('down', { first: true, why, ...extra }); this.after = () => this.first(this.los, this.at); } else if (this.down === 4) { this.on('turnover', { why, ...extra }); this.after = () => { this.poss = 1 - T; this.first(this.los, this.at); }; } else { this.on('down', { why, ...extra }); this.after = () => { this.down++; this.huddle(); }; }
  }
  touchdown(m) { this.phase = 'score'; this.t = 0; this.score[m.t] += 6; const extra = this.random() < 0.93; this.hero = m; this.on('touchdown', { m, t: m.t }); this.after = () => { if (extra) { this.score[m.t]++; this.on('good', { t: m.t, extra: true }); } else this.on('wide', { t: m.t, extra: true }); this.kickoff(1 - m.t); }; }
  /** Someone else has the ball now: an interception. */
  pick(m) { this.poss = m.t; this.carrier = m; this.ball.held = m; this.ball.air = false; this.live.pick = true; this.los = m.z; this.mark = m.z + this.dir() * 10 * YARD; this.down = 1; this.on('pick', { m }); }
  tackle(m, by) { const sack = m.i === 0 && !this.live.pick && !this.live.passed && (m.z - this.los) * this.dir() < 0; m.down = Math.max(m.down, 2.2); if (by) by.down = Math.max(by.down, 1.6); const gain = (m.z - this.los) * this.dir(); this.on(sack ? 'sack' : 'tackle', { m, by, gain }); if (this.live.pick) { this.phase = 'dead'; this.t = 0; const z = clamp(m.z, -HALF + 1, HALF - 1), x = m.x; this.after = () => this.first(z, x); } else this.dead(m.z, m.x, sack ? 'sack' : 'tackle', { gain }); }
  land() {
    const b = this.ball, L = this.live, r = this.random; b.air = false; if (L.kick === 'goal') { if (L.good) { this.score[this.poss] += 3; this.on('good', { t: this.poss }); } else this.on('wide', { t: this.poss }); const t = this.poss; this.phase = 'dead'; this.t = 0; this.after = () => { if (L.good) this.kickoff(1 - t); else { this.poss = 1 - t; this.first(clamp(this.los, -HALF + 18, HALF - 18), 0); } }; return; }
    if (L.kick === 'punt') { this.poss = 1 - this.poss; let z = b.z; if (Math.abs(z) > HALF - 3) z = -this.dir() * (HALF - 20 * YARD); this.phase = 'dead'; this.t = 0; this.on('punt', {}); const x = b.x; this.after = () => this.first(z, x); return; }
    let m = null, d = 1.5; for (const q of this.offence) if (!q.down && q.i && !(q.i in BLOCKS)) { const e = hyp(q.x - b.x, q.z - b.z); if (e < d) { d = e; m = q; } } let f = null, fd = 1.35; for (const q of this.defence) if (!q.down) { const e = hyp(q.x - b.x, q.z - b.z); if (e < fd) { fd = e; f = q; } }
    if (Math.abs(b.x) > SIDE || Math.abs(b.z) > END) m = f = null; if (f && f.user && r() < 0.5) return this.pick(f); if (f && r() < (m ? 0.09 : 0.25)) return this.pick(f); const k = m ? 0.95 - d * 0.18 - (f ? (1.5 - fd) * 0.36 : 0) : 0; if (m && r() < k) { this.carrier = m; b.held = m; m.act = 'catch'; m.actT = 0; this.on('catch', { m }); return; } this.on('drop', { m, f }); this.dead(this.los, this.at, 'drop');
  }

  // ---------------------------------------------------------- moving
  steer(m, x, z, fast, dt, near = 0.12) {
    if (m.user) { m.vx = m.vx || 0; m.vz = m.vz || 0; return hyp(x - m.x, z - m.z); } const dx = x - m.x, dz = z - m.z, d = hyp(dx, dz), v = d < near ? 0 : Math.min(fast, d * 3.2), wx = d ? (dx / d) * v : 0, wz = d ? (dz / d) * v : 0, k = Math.min(1, dt * 6); m.vx = (m.vx || 0) + (wx - (m.vx || 0)) * k; m.vz = (m.vz || 0) + (wz - (m.vz || 0)) * k; m.x = clamp(m.x + m.vx * dt, -SIDE - 4, SIDE + 4); m.z = clamp(m.z + m.vz * dt, -END - 2.5, END + 2.5); m.v = hyp(m.vx, m.vz); if (m.v > 0.4) m.h = Math.atan2(m.vx, m.vz); else if (m.face !== null) m.h = m.face; return d;
  }
  /** The man with the ball: up the field, away from whoever is close. */
  run(m, dt) { const d = this.dir(m.t); let ax = 0, az = d * 1.15; const foes = this.men[1 - m.t]; for (const f of foes) { if (f.down) continue; const dx = m.x - f.x, dz = m.z - f.z, e = hyp(dx, dz); if (e < 7 && dz * d < 1.5) { const k = (1 - e / 7) ** 2 * 2.4; ax += (dx / (e || 1)) * k + (Math.abs(dx) < 0.4 ? (m.i % 2 ? k : -k) : 0); } } if (!this.live.crossed && this.play.gap !== undefined && (m.z - this.los) * d < 0.5 && !this.live.pick) ax += clamp(this.at - this.play.gap * d - m.x, -1.6, 1.6); const edge = SIDE - Math.abs(m.x); if (edge < 3) ax -= Math.sign(m.x) * (3 - edge) * 0.6; const l = hyp(ax, az); if ((m.z - this.los) * d > 0) this.live.crossed = true; this.steer(m, m.x + (ax / l) * 4, m.z + (az / l) * 4, m.act === 'catch' ? 4.6 : 6.4, dt); }
  chase(m, dt, fast) { const c = this.carrier, d = hyp(c.x - m.x, c.z - m.z), T = Math.min(1.1, d / 9); this.steer(m, c.x + (c.vx || 0) * T, c.z + (c.vz || 0) * T, fast, dt, 0.02); }
  live_(dt) {
    const d = this.dir(), O = this.offence, D = this.defence, L = this.live, b = this.ball, c = this.carrier;
    if (L.pick) { for (const m of D) if (m !== c && !m.down) { const f = this.offence; const q = this.men[1 - c.t].find((e) => e.i === m.i); this.steer(m, (q.x + c.x) / 2, (q.z + c.z) / 2, 5.4, dt); void f; } }
    for (const m of O) { if (m.down || m === c && L.pick) continue; if (m === c) { if (m.user) continue; if (m.i === 0 && !L.passed && this.play.routes) { // the quarterback drops back and looks
      const hot = this.gap(m.x, m.z); this.steer(m, this.at + (hot < 2.2 ? Math.sign(m.x - this.near(m).x || 1) * 5 : 0), this.los - d * 7, 4.2, dt, 0.3); m.face = d > 0 ? 0 : Math.PI; if (this.t > L.wait || hot < 1.5 && this.t > 1.1 && this.random() < dt * 5) { let best = 0, k = -9; for (const i of CATCH) { const r = O[i]; if (r.down) continue; const s = Math.min(4.5, this.gap(r.x + (r.vx || 0) * 0.7, r.z + (r.vz || 0) * 0.7)) + clamp((r.z - this.los) * d, -2, 16) * 0.11 + this.random() * 0.9; if (s > k) { k = s; best = i; } } if (k > 2.6 || this.t > L.wait + 1.4 || hot < 1.3) this.pass(best); } }
      else if (m.i === 0 && this.play.gap !== undefined && !L.given) { const r = O[1]; this.steer(m, r.x, r.z, 2.5, dt); if (hyp(r.x - m.x, r.z - m.z) < 1.15 || this.t > 0.75) { L.given = true; L.read = this.t + 1.0; r.vz = d * 4; this.carrier = r; b.held = r; this.on('handoff', { from: m, to: r }); } } else this.run(m, dt); continue; }
      if (L.kick) { if (m.i in BLOCKS) this.steer(m, m.from[0], m.from[1], 2, dt); continue; }
      if (m.i in BLOCKS) { const f = D[BLOCKS[m.i]], q = f.down || L.passed || L.given && this.t > 1.6 ? this.near(m) : f, guard = c || b; const gx = guard.x - q.x, gz = guard.z - q.z, l = hyp(gx, gz) || 1; this.steer(m, q.x + (gx / l) * 0.75, q.z + (gz / l) * 0.75, 4.6, dt, 0.05); if (this.phase !== 'live') return; m.face = Math.atan2(q.x - m.x, q.z - m.z); continue; }
      if (b.air && m === L.target) { this.steer(m, m.tx, m.tz, 7.6, dt, 0.02); if (b.left < 0.5) { m.act = 'catch'; m.actT = Math.max(0, 0.3 - b.left); } continue; }
      const R = this.play.routes?.[m.i]; if (R && !L.given && (!c || c.i === 0)) { const side = Math.sign(m.from[0] - this.at) || 1, q = R[Math.min(m.leg, R.length - 1)], x = clamp(m.from[0] - side * q[0], -SIDE + 1, SIDE - 1), z = clamp(this.los + d * q[1], -END + 1.2, END - 1.2); if (this.steer(m, x, z, m.i === 1 ? 5.6 : 6.9, dt, 0.4) < 0.9) { if (m.leg < R.length - 1) m.leg++; else m.face = Math.atan2((c || b).x - m.x, (c || b).z - m.z); } } else if (m.i === 1 && this.play.gap !== undefined && !L.given) this.steer(m, O[0].x, O[0].z - d * 0.3, 4.6, dt); else { const q = this.near(m); this.steer(m, q.x, q.z - d * 0.5, 5.2, dt); } }
    for (const m of L.pick ? this.men[1 - this.carrier?.t] || [] : D) { if (m.down || m.user || m === this.carrier) continue; const C = this.carrier; if (L.pick) { if (C) this.chase(m, dt, 6.2); continue; }
      if (L.kick) { this.steer(m, m.from[0], m.from[1] - d * 0.6, 2.5, dt); continue; }
      if (b.air && L.target) { this.steer(m, b.x + b.vx * b.left, b.z + b.vz * b.left + d * 0.5, m.i > 8 || m.i < 2 ? 6 : 5.2, dt); continue; } if (!C) continue;
      const loose = L.passed || L.given || L.crossed || (C.z - this.los) * d > 0; if (m.i >= 2 && m.i <= 5) { m.shed -= dt; let held = null; for (const i in BLOCKS) { const q = O[i]; if (!q.down && hyp(q.x - m.x, q.z - m.z) < 1.15) held = q; } if (held && m.shed <= 0) { if (this.random() < dt * (L.given ? 0.16 : loose ? 0.9 : 0.4)) m.shed = 1.1; this.chase(m, dt, 0.75); m.face = Math.atan2(C.x - m.x, C.z - m.z); } else this.chase(m, dt, C.user ? 5 : 5.7); continue; }
      if (loose && !(L.given && !L.passed && this.t < L.read + (m.i % 3) * 0.25)) { this.chase(m, dt, (C.user ? 5.7 : 6.3) + (m.i < 2 || m.i > 8 ? 0.4 : 0)); continue; } const who = COVERS[m.i]; if (who) { const r = O[who], lag = m.i > 8 ? -0.12 : 0.02; this.steer(m, r.x + (this.at - r.x) * 0.06 - (r.vx || 0) * lag, r.z + d * 1.1 - (r.vz || 0) * lag, 7.1, dt, 0.2); } else if (m.i === 0) { let deep = 13; for (const i of CATCH) deep = Math.max(deep, (O[i].z - this.los) * d + 4); this.steer(m, this.at * 0.6 + (O[7].x + O[8].x) * 0.2, this.los + d * Math.min(deep, HALF - this.los * d + 7), 6.8, dt); } else this.steer(m, this.at + (C.x - this.at) * 0.5, this.los + d * 3.4, 3.4, dt); }
    this.meet(dt);
  }
  near(m) { let q = null, d = 1e9; for (const f of this.men[1 - m.t]) { if (f.down) continue; const e = hyp(f.x - m.x, f.z - m.z); if (e < d) { d = e; q = f; } } return q || this.men[1 - m.t][0]; }
  /** Hands on the man with the ball, the sideline and the goal line. */
  meet(dt) {
    const c = this.carrier; if (!c) return; const d = this.dir(c.t); if (c.z * d > HALF && Math.abs(c.x) < SIDE) return this.touchdown(c); if (Math.abs(c.x) > SIDE || Math.abs(c.z) > END) { if (this.live.pick) { this.phase = 'dead'; this.t = 0; const z = clamp(c.z, -HALF + 1, HALF - 1), x = c.x; this.after = () => this.first(z, x); this.on('down', { why: 'out' }); } else this.dead(clamp(c.z, -END, END), c.x, 'out'); return; }
    for (const f of this.men[1 - c.t]) { f.beat = (f.beat || 0) - dt; if (f.down || f.beat > 0) continue; const e = hyp(f.x - c.x, f.z - c.z); if (e > (f.user ? (f.dive ? 1.9 : 1.05) : 0.92)) continue; if (this.random() < (f.user ? 0.92 : c.user ? 0.5 : 0.56)) return this.tackle(c, f); f.beat = 1; f.down = Math.max(f.down, f.user ? 0 : 0.9); this.on('missed', { m: c, by: f }); }
  }
  apart() { const all = [...this.men[0], ...this.men[1]]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz) || 0.01; if (d > 0.62 || a.down || b.down) continue; const k = (0.62 - d) / 2 / d; if (!a.user) { a.x -= dx * k; a.z -= dz * k; } if (!b.user) { b.x += dx * k; b.z += dz * k; } } }

  // ---------------------------------------------------------- the clock and the order of things
  update(dt) {
    this.t += dt; const all = [...this.men[0], ...this.men[1]]; for (const m of all) { if (m.down > 0) { m.down = Math.max(0, m.down - dt); m.vx = m.vz = m.v = 0; } if (m.act && (m.actT += dt) > 0.75) m.act = null; } const b = this.ball; if (this.over) { this.over -= dt; for (const m of all) if (!m.down) this.steer(m, (m.t ? 1 : -1) * (4 + (m.i % 4)), (m.i - 5) * 1.5, 2, dt); if (this.over <= 0) { this.over = 0; this.start(); } return; }
    if (this.phase !== 'score' && !(this.phase === 'huddle' && this.t < 0)) this.clock -= dt;
    if (this.phase === 'huddle' || this.phase === 'set') {
      let ready = true; const d = this.dir(); this.play ||= this.call(); for (const m of all) { const [x, z] = this.t < 2.4 && this.phase === 'huddle' ? [this.at + Math.cos(m.i * 0.571) * 2.1, this.los + d * (m.t === this.poss ? -7 : 6) + Math.sin(m.i * 0.571) * 2.1] : this.spot(m); m.face = this.t < 2.4 && this.phase === 'huddle' ? Math.atan2(this.at - m.x, this.los + d * (m.t === this.poss ? -7 : 6) - m.z) : m.t === this.poss ? (d > 0 ? 0 : Math.PI) : (d > 0 ? Math.PI : 0); const far = this.steer(m, x, z, this.t < 2.4 ? 5 : 4, dt); if (!m.user && far > 0.6 && !m.down) ready = false; if (m.user && m.t === this.poss && far > 3.5) ready = false; }
      if (this.phase === 'huddle' && this.t > 3.2 && (ready || this.t > 13)) { this.phase = 'set'; this.t = 0; this.hold = 1 + this.random() * 1.2; } else if (this.phase === 'set' && this.t > (this.user && this.user.t === this.poss ? 14 : this.hold)) this.snap();
    } else if (this.phase === 'live') { if (b.air) { b.left -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt - 0.5 * G * dt * dt; b.vy -= G * dt; if (b.left <= 0) this.land(); } if (this.phase === 'live') this.live_(dt); if (this.phase === 'live' && this.t > 16 && this.carrier && !this.carrier.user) this.tackle(this.carrier, null); }
    else if (this.phase === 'dead' || this.phase === 'score') { for (const m of all) if (!m.down && !m.user) { if (this.phase === 'score' && m.t === this.hero.t) this.steer(m, this.hero.x + Math.cos(m.i) * 1.6, this.hero.z + Math.sin(m.i) * 1.6, 5.5, dt); else this.steer(m, m.x + (m.vx || 0) * 0.2, m.z + (m.vz || 0) * 0.2, 1.4, dt); } if (this.t > (this.phase === 'score' ? 6 : 2.6)) { const go = this.after; this.after = null; if (this.clock <= 0) this.period(go); else go?.(); } }
    if (b.held) { b.x = b.held.x; b.z = b.held.z; b.y = 1.1; } this.apart();
  }
  period(go) { go?.(); if (this.quarter === 4) { this.over = 18; this.on('final', { score: [...this.score] }); return; } const was = this.dir(); this.quarter++; this.clock = QUARTER; if (this.quarter === 3) { this.kickoff(1 - this.poss); } else if (was !== this.dir()) { this.los = -this.los; this.mark = -this.mark; this.huddle(2); } this.on('quarter', { q: this.quarter }); }
  get time() { const s = Math.max(0, Math.ceil(this.clock)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  // ---------------------------------------------------------- a person in the game
  /** Takes the first man's place in team t: quarterback with the ball, deep safety without. */
  join(t = 0) { const m = this.men[t][0]; m.user = true; m.down = 0; this.user = m; return m; }
  leave() { if (!this.user) return; this.user.user = false; this.user.dive = false; this.user = null; }
  /** Kick on fourth down instead of playing on. */
  kickNow() { if (this.phase !== 'set' && this.phase !== 'huddle' || this.down !== 4) return false; this.play = this.togo < 45 * YARD ? { name: 'Field goal', kick: true } : { name: 'Punt', punt: true }; this.phase = 'set'; return this.snap(); }
}
