/**
 * Boats without the drawing: how each one floats, is driven and tips over, and how a body sits in it.
 *
 * Paddled craft move stroke by stroke. Every stroke pushes the boat on and turns it away from the side it is made on, so going
 * straight means changing sides (kayak) or finishing each stroke with a twist (canoe, board). Speed is measured against the water,
 * so the river carries everything. Motors plane, a jet ski only steers while it pushes water, and a sail boat cannot point at the wind.
 */
import { touch } from './walker.js';
import { ridePose, wrap } from './riding.js';
import { REST } from './rig.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, hyp = Math.hypot, G = 9.81, RIDER = 78;
/** Where the wind goes, m/s: a south-westerly, as on most days here. */
export const WIND = [3.6, -4.4];
/**
 * how: paddle, oars, pedal, motor, jet, sail. pull: peak of a stroke, N. beat: seconds a stroke takes. k1, k2: drag per kg against speed and its
 * square; side: how firmly the hull resists sliding sideways; track: how soon a turn dies. tip: stiffness against rolling; over: the roll that ends it.
 * power W, top m/s. draft: water it needs. seat: where the hips are [up, forward, to the left].
 */
export const BOATS = {
  kayak: { name: 'kayak', how: 'paddle', L: 4.1, W: 0.66, mass: 24, pull: 330, beat: 0.74, k1: 0.13, k2: 0.075, side: 2.2, track: 1.8, sweep: 1.25, tip: 15, over: 0.72, draft: 0.14, seat: [0.1, -0.15, 0], both: true, rolls: true, paints: ['#d8352a', '#f2b01e', '#1e7fc2', '#3fa34d', '#ef7d1a'] },
  canoe: { name: 'canoe', how: 'paddle', L: 4.9, W: 0.92, mass: 32, pull: 330, beat: 0.98, k1: 0.12, k2: 0.095, side: 1.9, track: 1.5, sweep: 1.25, tip: 19, over: 0.62, draft: 0.16, seat: [0.33, -1.05, 0], keep: 4, paints: ['#8c2f1f', '#2d5a3a', '#b98a4a', '#27506e'] },
  sup: { name: 'paddleboard', how: 'paddle', L: 3.35, W: 0.82, mass: 12, pull: 240, beat: 1.05, k1: 0.2, k2: 0.12, side: 1.3, track: 1.3, sweep: 1.2, tip: 13, over: 0.42, draft: 0.12, stand: true, keep: 4, deck: 0.09, paints: ['#e9f1ef', '#35b6b4', '#ff8d5c', '#f4d35e', '#7fc8f8'] },
  rowboat: { name: 'rowing boat', how: 'oars', L: 3.7, W: 1.42, mass: 78, pull: 640, beat: 1.5, k1: 0.12, k2: 0.1, side: 2, track: 1.8, sweep: 0.75, tip: 34, over: 0.8, draft: 0.2, seat: [0.36, 0.1, 0], paints: ['#f0ece0', '#2e6f8e', '#7a4a2a'] },
  pedalo: { name: 'pedal boat', how: 'pedal', L: 2.5, W: 1.65, mass: 95, pull: 190, k1: 0.3, k2: 0.28, side: 2.4, track: 2, tip: 60, over: 2, draft: 0.2, seat: [0.42, -0.25, 0.38], paints: ['#f4c430', '#e5484d', '#36a3d9'] },
  raft: { name: 'white-water raft', how: 'paddle', L: 4.2, W: 2.05, mass: 95, pull: 620, beat: 0.95, k1: 0.24, k2: 0.17, side: 1.1, track: 2, sweep: 1.15, tip: 46, over: 1.05, draft: 0.12, seat: [0.52, -1.1, 0.72], keep: 3, paints: ['#e4572e', '#2374ab', '#f2b01e'] },
  jetski: { name: 'jet ski', how: 'jet', L: 3.3, W: 1.2, mass: 340, power: 125e3, push: 5200, top: 29, k1: 0.12, side: 1.7, track: 2.6, turn: 1.75, tip: 30, over: 1.35, draft: 0.4, seat: [0.72, -0.32, 0], motor: 'high', paints: ['#e5282f', '#1fa9a3', '#f2f2ef', '#ff8a00', '#3a53c9'] },
  speedboat: { name: 'motor boat', how: 'motor', L: 6.1, W: 2.3, mass: 1150, power: 150e3, push: 7600, top: 21, k1: 0.07, side: 1.5, track: 2.1, turn: 0.95, tip: 40, over: 2, draft: 0.55, seat: [0.55, -0.35, -0.5], motor: 'low', paints: ['#f2f2ef', '#1f3f6d', '#a8202a'] },
  yacht: { name: 'yacht', how: 'motor', L: 14.2, W: 4.3, mass: 15500, power: 900e3, push: 38000, top: 13.5, k1: 0.045, side: 1.2, track: 1.1, turn: 0.42, tip: 14, over: 2, draft: 1.15, deck: 2.62, helm: [2.62, 0.35, 0.7], stand: true, motor: 'deep', far: 13, eye: 4.4, paints: ['#f7f7f4', '#f7f7f4', '#1d2f4a'] },
  sailboat: { name: 'sail boat', how: 'sail', L: 5.6, W: 2.1, mass: 420, k1: 0.06, k2: 0.045, side: 3.4, track: 1.6, turn: 0.75, tip: 9, over: 1.15, draft: 0.8, seat: [0.52, -1.35, 0.62], far: 4, eye: 0.8, paints: ['#f2f2ef', '#27506e', '#9c2b2b'] },
};
export const CRAFT = Object.keys(BOATS);

export class BoatSim {
  constructor(waters, ground, kind) { this.wa = waters; this.g = ground; this.kindOf = kind; const B = (this.B = BOATS[kind]); this.boat = true; this.spec = { L: B.L, W: B.W, mass: B.mass + RIDER, belt: 1, roof: 1.6, wb: B.L * 0.6, r: 0.3, g: [-0.4, -0.3, 0.3, 0.4], bike: true, net: 0, small: true }; this.far = B.far || clamp(B.L * 0.5, 1.2, 4); this.eye = B.eye || 0; this.x = this.y = this.z = this.h = 0; this.breath = 1; this.last = 1; this.count = 0; this.seed = Math.random() * 99; this.stop(); }
  stop() { this.vx = this.vz = this.vy = this.vf = this.vl = this.r = this.pitch = this.roll = this.dr = this.lean = this.dp = 0; this.u = 0; this.thrust = 0; this.stroke = null; this.over = 0; this.crash = null; this.impact = this.land = this.edge = 0; this.air = false; this.rpm = 0; this.push = 0; this.kind = 3; this.steer = 0; this.turn = 0; this.stand = 0; this.effort = 0; this.gear = 1; this.slip = this.slipF = this.slipR = 0; this.boom = 0; this.splash = 0; this.wash = 0; }
  place(x, z, h, y) { this.stop(); this.x = x; this.z = z; this.h = h; this.y = y ?? this.wa.level(x, z); }
  get speed() { return hyp(this.vx, this.vz); }
  step(dt, inp) { const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n && !this.crash; i++) this.tick(dt / n, inp); if (![this.x, this.y, this.z, this.h, this.vx, this.vz, this.roll].every(Number.isFinite)) this.place(...(this.good || [0, 0, 0])); else this.good = [this.x, this.z, this.h, this.y]; }
  /** One stroke: chosen when the last one ends, pulled through the water in its first half. Returns [push, turning]. */
  paddle(dt, inp) {
    const B = this.B, go = inp.throttle - inp.brake, turn = clamp(inp.steer, -1, 1), oars = B.how === 'oars'; let S = this.stroke;
    if (!S) { if (Math.abs(go) < 0.1 && Math.abs(turn) < 0.2) { this.effort *= Math.exp(-dt * 4); return [0, 0]; } const hard = inp.sprint && this.breath > 0.05; let side = this.last; if (Math.abs(turn) > 0.2) side = turn > 0 ? -1 : 1; else if (B.both) side = -this.last; else if (++this.count > (B.keep || 99)) { side = -this.last; this.count = 0; } const swap = !B.both && !oars && side !== this.last ? 0.28 : 0; this.last = side; S = this.stroke = { side, t: -swap, len: B.beat * (hard ? 0.76 : 1), hard, back: go < -0.1, turn: Math.abs(turn) > 0.2, go: Math.abs(go) > 0.1 }; this.wetted = false; }
    S.t += dt; this.effort = S.hard ? 1 : 0.6; if (S.hard) this.breath = Math.max(0, this.breath - dt / 14); const p = S.t / (S.len * 0.56); if (S.t >= S.len) this.stroke = null; if (p <= 0 || p >= 1) return [0, 0]; if (!this.wetted) { this.wetted = true; this.splash = S.hard ? 1 : 0.6; }
    const f = B.pull * Math.sin(Math.PI * p) * (S.hard ? 1.45 : 1) * (S.back ? -0.75 : 1), wide = S.turn; if (oars) return S.turn ? [f * (S.go ? 0.7 : 0.3), -S.side * Math.abs(f) * B.sweep * (S.back ? -1 : 1)] : [f, 0]; // two oars pull straight, one turns
    return [f * (wide && !S.go ? 0.28 : wide ? 0.8 : 1), -S.side * f * (wide ? B.sweep : B.both ? 0.26 : 0.1)];
  }
  tick(dt, inp) {
    const B = this.B, wa = this.wa, m = this.spec.mass, f = Math.sin(this.h), c = Math.cos(this.h), [cx, cz] = wa.flow(this.x, this.z), wx = this.vx - cx, wz = this.vz - cz; let u = wx * f + wz * c, s = wx * c - wz * f, F = 0, T = 0, lean = 0, trim = 0; const way = Math.abs(u), rowed = B.how === 'paddle' || B.how === 'oars'; this.t = (this.t || 0) + dt; if (!inp.sprint) this.breath = Math.min(1, this.breath + dt / 11); this.splash *= Math.exp(-dt * 6);
    if (this.over) { this.swim(dt, inp); inp = { throttle: 0, brake: 0, steer: 0 }; }
    if (rowed) { [F, T] = this.paddle(dt, inp); this.push = Math.abs(F) / (B.pull || 1); T /= m; T += clamp(inp.steer, -1, 1) * way * 0.05; }
    else if (B.how === 'pedal') { const go = inp.throttle - inp.brake * 0.6; F = B.pull * go * (inp.sprint ? 1.5 : 1); this.turn = (this.turn + go * 5.2 * dt) % 6.2832; T = inp.steer * (0.35 + way * 0.75); this.push = Math.abs(go); this.effort = 0.5 * this.push; }
    else if (B.how === 'sail') {
      const ax = WIND[0] - this.vx, az = WIND[1] - this.vz, aw = hyp(ax, az), from = wrap(Math.atan2(-ax, -az) - this.h), off = Math.abs(from), pull = inp.brake > 0.1 ? 0 : 1; const power = off < 0.62 ? -0.12 : Math.sin(clamp((off - 0.5) * 0.72, 0, 1.95)) ** 0.8; this.boom += (Math.sign(from || 1) * -clamp(off * 0.52 - 0.12, 0.06, 1.35) * (pull ? 1 : 1.5) - this.boom) * Math.min(1, dt * 2.6); this.irons = off < 0.62; F = 74 * aw * power * pull * (off < 0.62 ? 0.4 : 1.15) + (inp.throttle && way < 0.7 ? 130 : 0); lean = -Math.sign(from || 1) * Math.sin(Math.min(off, Math.PI - 0.2)) * aw * 0.06 * pull * (inp.sprint ? 0.45 : 1); T = inp.steer * (0.22 + way * 0.42) * (u < 0 ? -1 : 1); this.push = pull * Math.max(0, power); }
    else { // propeller or jet
      const go = inp.throttle - inp.brake * (u > 1 ? 0.8 : 0.4); this.thrust += (go - this.thrust) * Math.min(1, dt * (B.L > 9 ? 0.9 : 3)); this.push = Math.abs(this.thrust); F = Math.min(B.push, B.power / Math.max(way, 3)) * this.thrust; const steerage = B.how === 'jet' ? 0.12 + 0.88 * this.push : B.L > 9 ? 0.35 + 0.65 * Math.min(1, way / 5) : 0.4 + 0.6 * this.push; T = clamp(inp.steer, -1, 1) * B.turn * B.track * steerage * clamp(way / (B.L > 9 ? 3.5 : 4), B.L > 9 ? 0.25 : 0.12, 1) * (u < -0.2 ? -1 : 1) / (1 + way * (B.how === 'jet' ? 0.014 : 0.022)); lean = clamp(this.r * way * (B.L > 9 ? 0.012 : B.how === 'jet' ? 0.034 : 0.022), -0.62, 0.62); const plane = clamp(way / (B.top * 0.42), 0, 1); trim = B.L > 9 ? 0.035 * plane : 0.17 * Math.sin(Math.min(1, plane) * Math.PI * 0.78) * (0.3 + this.push * 0.7); this.rpm = clamp(0.12 + this.push * 0.5 + way / B.top * 0.42, 0, 1); }
    const motor = B.power ? Math.min(B.push, B.power / B.top) / m : 0, drag = B.power ? B.k1 * u + Math.sign(u) * Math.max(0, (motor - B.k1 * B.top) / (B.top * B.top)) * u * u : B.k1 * u + B.k2 * u * way;
    u += (F / m - drag) * dt; s *= Math.exp(-dt * B.side * (1 + way * 0.12)); this.r += (T - this.r * B.track) * dt; this.h += this.r * dt; if (B.how === 'jet' || B.how === 'motor') this.steer += (inp.steer * 0.6 - this.steer) * Math.min(1, dt * 9); else this.steer += (inp.steer * 0.5 - this.steer) * Math.min(1, dt * 5);
    const f2 = Math.sin(this.h), c2 = Math.cos(this.h); this.vx = f2 * u + c2 * s + cx; this.vz = c2 * u - f2 * s + cz; this.u = u; this.wash = clamp(way / 9 + this.push * 0.15, 0, 1); this.float(dt, lean, trim, s, inp); this.move(dt); this.vf = this.vx * f2 + this.vz * c2; this.vl = this.vx * c2 - this.vz * f2;
  }
  /** Up and down, bow to stern and side to side on the waves. */
  float(dt, lean, trim, s, inp) {
    const B = this.B, wa = this.wa, f = Math.sin(this.h), c = Math.cos(this.h), a = B.L * 0.36, b = B.W * 0.4, at = (x, z) => wa.level(x, z) + wa.wave(x, z), bow = at(this.x + f * a, this.z + c * a), aft = at(this.x - f * a, this.z - c * a), left = at(this.x + c * b, this.z - f * b), right = at(this.x - c * b, this.z + f * b), big = B.L > 9 ? 0.3 : 1, want = (bow + aft + left + right) / 4 + (B.power && B.L < 9 ? 0.09 * this.wash : 0), v = this.speed;
    const k = B.L > 9 ? 9 : 42, up = this.y - want; if (up > 0.16 && this.vy > -9) { this.vy -= G * dt; this.air = up > 0.3; } else { if (this.air) { this.land = Math.max(0, -this.vy); this.air = false; if (this.land > 1.6) this.splash = 1; } this.vy += (-k * up - this.vy * (B.L > 9 ? 4 : 8)) * dt; const rise = (at(this.x + this.vx * 0.05, this.z + this.vz * 0.05) - at(this.x, this.z)) / 0.05; if (v > 8 && rise > this.vy) this.vy += (rise - this.vy) * Math.min(1, dt * 14); } this.y += this.vy * dt; if (Math.abs(this.y - want) > 6) { this.y = want; this.vy = 0; }
    const slope = Math.atan2(bow - aft, a * 2) * big + trim; this.dp += ((slope - this.pitch) * 40 - this.dp * 9) * dt; this.pitch = clamp(this.pitch + this.dp * dt, -0.7, 0.7);
    if (this.over) return; const swell = -Math.atan2(left - right, b * 2) * big * 0.9, tipsy = B.tip < 25 && !B.power ? 1 : 0, st = this.stroke, weight = tipsy && st && st.t > 0 ? st.side * -0.05 * (st.hard ? 1.7 : 1) : 0, rough = this.wa.rapid?.(this.x, this.z)?.fall || 0; let to = swell + (rowish(B) ? this.r * Math.abs(this.u) * -0.05 : lean) + weight + s * -0.075 * (B.tip < 60 ? 1 : 0.3) * (1 + rough * 0.5); if (B.how === 'sail') to = lean + swell * 0.5; to += tipsy * (Math.sin(this.t * 1.9 + this.seed) + Math.sin(this.t * 3.1)) * (B.stand ? 0.016 + 0.01 * Math.abs(this.u) : 0.008) * (1 + rough * 4.5); if (inp.hop) to *= 0.4; // a brace: the paddle flat on the water
    this.dr += ((to - this.roll) * B.tip - this.dr * Math.sqrt(B.tip) * (inp.hop ? 1.7 : 0.62)) * dt; this.roll += this.dr * dt; this.lean = this.roll; if (Math.abs(this.roll) > B.over) this.capsize();
  }
  capsize() { if (this.over) return; if (this.B.over >= 2) { this.roll = clamp(this.roll, -0.6, 0.6); this.dr = 0; return; } this.over = 0.001; this.side = Math.sign(this.roll) || 1; this.splash = 1; this.stroke = null; this.rolled = 0; if (!this.B.rolls) this.crash = { v: 1, water: true }; }
  /** Upside down in a kayak: hold on for a few seconds, and a press of the brace rolls it up again. */
  swim(dt, inp) { this.over += dt; const deep = Math.PI * this.side; if (inp.hop && !this.rolled && this.over > 0.7) this.rolled = 0.001; if (this.rolled) { this.rolled += dt; this.roll += (0 - this.roll) * Math.min(1, dt * 5.5); if (this.rolled > 0.85) { this.over = 0; this.dr = 0; this.rolled = 0; this.saved = true; this.breath = Math.max(0, this.breath - 0.35); } } else this.roll += (deep - this.roll) * Math.min(1, dt * 5); this.lean = 0; if (this.over > 5.5) this.crash = { v: 1, water: true }; }
  move(dt) {
    const B = this.B, w = this.g.w, f = Math.sin(this.h), c = Math.cos(this.h); let x = this.x + this.vx * dt, z = this.z + this.vz * dt; const b = w.bounds; if (x < b[0] + 8 || x > b[2] - 8 || z < b[1] + 8 || z > b[3] - 8) { this.edge = 1; x = clamp(x, b[0] + 8, b[2] - 8); z = clamp(z, b[1] + 8, b[3] - 8); this.vx *= 0.9; this.vz *= 0.9; }
    for (const [o, l] of [[0.46, 0], [0.2, 0.42], [0.2, -0.42], [-0.25, 0.42], [-0.25, -0.42], [-0.46, 0]]) { const px = x + f * B.L * o + c * B.W * l, pz = z + c * B.L * o - f * B.W * l, n = this.blocked(px, pz); if (!n) continue; const v = this.vx * n[0] + this.vz * n[1]; x += n[0] * n[2]; z += n[1] * n[2]; if (v < 0) { this.vx -= n[0] * v * (1 + n[3]); this.vz -= n[1] * v * (1 + n[3]); if (n[4]) { this.vx *= Math.exp(-dt * 5); this.vz *= Math.exp(-dt * 5); } if (-v > 0.7) this.impact = Math.max(this.impact, -v); this.r += clamp((f * n[1] - c * n[0]) * -Math.sign(o || 1) * v * -0.25, -0.5, 0.5); this.dr += -v * (n[0] * c - n[1] * f) * 0.5; if (-v > (B.L > 9 ? 9 : B.how === 'jet' ? 7 : 8)) this.crash = { nx: n[0], nz: n[1], v: -v }; } }
    this.x = x; this.z = z;
  }
  /** What stops a hull at a point: [nx, nz, push out, bounce, sticky] or null. */
  blocked(x, z) {
    const wa = this.wa, g = this.g, d = wa.depth(x, z); if (d < this.B.draft) { const e = 2.5, q = (a, b) => wa.depth(x + a, z + b), nx = q(e, 0) - q(-e, 0), nz = q(0, e) - q(0, -e), l = hyp(nx, nz); const run = wa.rapid(x, z) !== null; if (l > 1e-4) return [nx / l, nz / l, 0.03, run ? 0.25 : 0.05, !run]; return [-Math.sin(this.h), -Math.cos(this.h), 0.05, 0, true]; }
    for (const r of this.rocks?.(x, z) || []) { const dx = x - r[0], dz = z - r[1], l = hyp(dx, dz) || 0.01; if (l < r[2]) return [dx / l, dz / l, (r[2] - l) * 0.6, 0.35, false]; }
    const lv = this.y; if (g.floor && g.floor(x, z, lv + 0.7) > lv + 0.2 && g.floor(x, z, lv + 0.7) < lv + 1.4) { const e = 0.6, q = (a, b) => (g.floor(x + a, z + b, lv + 0.7) > lv + 0.2 ? 1 : 0); for (const m of [e, 1.2, 1.8, 2.6]) { const nx = q(-m, 0) - q(m, 0), nz = q(0, -m) - q(0, m), l = hyp(nx, nz); if (l) return [nx / l, nz / l, 0.06, 0.15, false]; } }
    const k = touch(g, x, z, 0.15, lv); return k ? [k[0], k[1], Math.min(0.2, k[2]), 0.2, false] : null;
  }
  bump(nx, nz, depth) { this.x += nx * depth; this.z += nz * depth; return 0; }
}
const rowish = (B) => B.how === 'paddle' || B.how === 'oars' || B.how === 'pedal';

// ------------------------------------------------------------ bodies
const SEAT = { crank: [0.32, 0.42, 0], lean: 0.32, seat: [0.72, -0.3], grip: [0.34, 1.02, 0.34], small: false };
/** Sitting with the legs out in front. knee: how far they bend. */
function seated(P, B, knee, lean) { P.set(REST); P[0] = B.seat[2]; P[1] = B.seat[0]; P[2] = B.seat[1]; P[3] = 0; P[6] = lean; P[9] = -lean * 0.5; for (const i of [20, 24]) { P[i] = 1.5 + knee * 0.32; P[i + 1] = 0.1; P[i + 2] = knee; P[i + 3] = 0.1; } return P; }
/** A body in a boat as a pose for rig.js; hips are measured from the boat's own origin, at the waterline. */
export function boatPose(P, sim, t = 0) {
  const B = sim.B, S = sim.stroke; if (B.how === 'jet') { ridePose(P, SEAT, { steer: sim.steer * 0.6, lean: 0, stand: clamp((sim.speed - 13) / 8, 0, 0.75), t }); P[20] = P[24] = 1.25 - P[1] * 0.35; P[21] = P[25] = 0.38; P[22] = P[26] = 1.5; return P; }
  if (B.stand) { const y = B.deck + 0.075 + 0.83, h = B.helm; P.set(REST); P[1] = y; P[2] = h ? h[1] : -0.12; P[0] = h ? h[2] : 0; for (const [i, k] of [[20, 1], [24, -1]]) { P[i] = 0.26; P[i + 1] = 0.1; P[i + 2] = 0.42; P[i + 3] = 0.16; } P[6] = 0.12; P[5] = -sim.roll * 0.6; P[8] = -sim.roll * 0.7; if (h) { for (const i of [12, 16]) { P[i] = 0.95; P[i + 3] = 0.75; P[i + 1] = 0.05; } P[13] += sim.steer * 0.2; P[17] -= sim.steer * 0.2; return P; } P[1] -= 0.04 + Math.abs(sim.roll) * 0.25; }
  else if (B.how === 'pedal') { seated(P, B, 1, -0.05); for (const [i, k] of [[20, 1], [24, -1]]) { const a = Math.sin(sim.turn + (k > 0 ? 0 : Math.PI)); P[i] = 1.45 + a * 0.22; P[i + 2] = 0.95 + a * 0.45; } P[12] = 0.75; P[15] = 0.9; P[16] = 0.6; P[19] = 1; return P; }
  else if (B.how === 'motor' || B.how === 'sail') { seated(P, B, B.how === 'sail' ? 1.25 : 1.35, 0.05); if (B.how === 'sail') { P[4] = -1.1; P[10] = 0.8; P[8] = clamp(sim.roll * 0.9, -0.5, 0.5); P[16] = 0.55; P[17] = 0.6; P[19] = 0.4; P[12] = 0.9; P[15] = 0.7; } else { P[12] = P[16] = 1.05; P[15] = P[19] = 0.55; P[13] += sim.steer * 0.3; P[17] -= sim.steer * 0.3; } return P; }
  else seated(P, B, sim.kindOf === 'kayak' ? 0.3 : sim.kindOf === 'raft' ? 1.3 : 1.15, 0.12);
  if (B.how === 'oars') { const p = S ? S.t / S.len : 0.8, q = p < 0.56 ? p / 0.56 : 1 - (p - 0.56) / 0.44, back = mix(0.5, -0.32, q); P[4] = Math.PI; P[3] = 0; P[6] = back; P[9] = -back * 0.6; P[2] = B.seat[1]; for (const i of [12, 16]) { P[i] = mix(1.45, 0.75, q) + back * 0.4; P[i + 1] = 0.12; P[i + 3] = mix(0.1, 1.45, q); } return P; }
  // a stroke: the shoulders wind up, the low hand draws back along the hull, the high hand pushes over it
  const side = S ? S.side : sim.last, raw = S ? S.t / S.len : 0, p = !S ? 0 : raw < 0.56 ? Math.max(0, raw) / 0.56 : 1 - (raw - 0.56) / 0.44, wet = !!S && raw > 0 && raw < 0.56, k = S ? 1 : 0.35, rev = S?.back ? 1 - p : p, lo = side > 0 ? 12 : 16, hi = side > 0 ? 16 : 12; P[7] = -side * mix(0.42, -0.42, rev) * k; P[10] = -P[7] * 0.8; P[6] += (wet ? 0.14 : 0.04) * k + (B.stand ? 0.12 * k : 0); P[8] = side * (wet ? -0.1 : 0) * -1;
  P[lo] = mix(1.12, 0.12, rev) * k + 0.5 * (1 - k); P[lo + 1] = 0.28; P[lo + 3] = mix(0.18, 0.72, rev) + 0.4 * (1 - k); P[hi] = (B.stand ? 1.75 : 1.4) * k + 0.6 * (1 - k); P[hi + 1] = -0.12; P[hi + 3] = mix(1.25, 0.5, rev) * k + 0.9 * (1 - k); if (!wet && S) { P[lo] += 0.25; P[lo + 1] += 0.12; } P[9] = -0.05; if (B.stand) P[1] -= wet ? 0.05 : 0; return P;
}
/** In deep water: treading it, or a crawl when going somewhere. phase in strokes, go 0..1. */
export function swimPose(P, phase, go, t) {
  P.set(REST); const a = phase * 6.2832, up = 1 - go, tread = Math.sin(t * 2.6); P[1] = mix(-0.5 + tread * 0.03, -0.17, go); P[2] = 0; P[3] = mix(0.12, 1.34, go); P[5] = Math.sin(a) * 0.32 * go; P[6] = mix(0.05, 0.02, go); P[9] = mix(-0.1, -0.75, go); P[10] = Math.sin(a) * 0.5 * go;
  for (const [i, o] of [[12, 0], [16, Math.PI]]) { const q = a + o, crawl = Math.PI - (((q % 6.2832) + 6.2832) % 6.2832); P[i] = mix(0.9 + 0.35 * Math.sin(t * 2.6 + o * 0.4), crawl, go); P[i + 1] = mix(0.75 + 0.3 * Math.cos(t * 2.6), 0.12, go); P[i + 3] = mix(0.5, crawl < 0 ? 1.1 : 0.25, go); } for (const [i, o] of [[20, 0], [24, Math.PI]]) { P[i] = mix(0.45 + 0.35 * Math.sin(t * 3 + o), 0.26 * Math.sin(a * 3 + o), go); P[i + 2] = mix(0.8 + 0.35 * Math.cos(t * 3 + o), 0.22, go); P[i + 3] = mix(0.2, 0.9, go); P[i + 1] = 0.08 * up + 0.03; } return P;
}
