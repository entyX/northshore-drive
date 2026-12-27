/** Helicopters and parachutes without the drawing. */
import { touch } from './walker.js';
import { REST } from './rig.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), G = 9.81;
const base = { spin: 0, turn: 0, steer: 0, effort: 0, stand: 0, breath: 1, gear: 1, slip: 0, slipF: 0, slipR: 0, kind: 2, lean: 0 };

/**
 * A light helicopter with a calm autopilot: hands off, it hovers. Tilting the disc is what moves it, so it gathers speed and coasts like
 * a real one, banks into turns when fast and pivots on the spot when slow. The rotor takes a few seconds to come up to speed.
 */
export class HeliSim {
  constructor(ground) { this.g = ground; this.fly = true; this.spec = { L: 9, W: 2.4, mass: 1300, belt: 1.4, roof: 2.6, wb: 3, r: 0.3, g: [-1, -0.5, 0.5, 1], bike: true, net: 0, small: true }; this.far = 9.5; this.eye = 1.1; this.x = this.y = this.z = this.h = 0; this.stop(); }
  stop() { Object.assign(this, base); this.vx = this.vy = this.vz = this.vf = this.vl = this.r = this.pitch = this.roll = 0; this.rev = 0; this.phase = 0; this.air = false; this.crash = null; this.impact = this.land = this.edge = 0; this.rpm = 0; this.push = 0; }
  place(x, z, h, y) { this.stop(); this.x = x; this.z = z; this.h = h; this.y = y ?? this.g.height(x, z, 1e4); this.floor = this.y; }
  get speed() { return hyp(this.vx, this.vz); }
  get up() { return this.y - (this.floor ?? this.y); }
  /** inp: throttle nose down, brake nose up, steer 1 left, hop climb, sprint descend */
  step(dt, inp, on = true) { const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n && !this.crash; i++) this.tick(dt / n, inp, on); }
  tick(dt, inp, on) {
    const lift = (inp.hop ? 1 : 0) - (inp.sprint ? 1 : 0); this.rev = clamp(this.rev + (on ? (this.air || lift > 0 || this.rev > 0.35 ? dt / 2.6 : dt / 6) : -dt / 5), 0, 1); this.phase = (this.phase + this.rev * 38 * dt) % 6.2832; this.rpm = this.rev * (0.7 + 0.3 * Math.min(1, Math.abs(this.vy) / 6)); const live = this.rev > 0.85, f = Math.sin(this.h), c = Math.cos(this.h), v = this.vx * f + this.vz * c, s = this.vx * c - this.vz * f;
    const fast = clamp((v - 6) / 14, 0, 1); let wantP = 0, wantR = 0, wantY = 0; if (live && this.air) { wantP = -(inp.throttle - inp.brake) * 0.4 + (inp.throttle || inp.brake ? 0 : clamp(v * 0.03, -0.24, 0.24)); wantR = clamp(inp.steer, -1, 1) * -0.62 * fast + clamp(s * 0.05, -0.3, 0.3); wantY = clamp(inp.steer, -1, 1) * 1.25 * (1 - fast) + (fast ? (G * Math.tan(-this.roll)) / Math.max(v, 8) * fast : 0); }
    this.pitch += (wantP - this.pitch) * Math.min(1, dt * 2.4); this.roll += (wantR - this.roll) * Math.min(1, dt * 2.8); this.r += (wantY - this.r) * Math.min(1, dt * 3.5); this.h += this.r * dt; this.push = Math.abs(inp.throttle - inp.brake) * 0.5 + (lift > 0 ? 0.5 : 0); this.steer = inp.steer * 0.3; this.lean = 0;
    if (this.air) { const ax = -Math.tan(this.pitch) * G, k = 0.055 + 0.0016 * Math.abs(v); let nv = v + (ax - v * k) * dt, ns = s * Math.exp(-dt * 0.9); this.vx = f * nv + c * ns; this.vz = c * nv - f * ns; const want = live ? (lift > 0 ? 8.5 : lift < 0 ? -7.5 : 0) + Math.sin((this.t = (this.t || 0) + dt) * 1.3) * 0.12 : -14; this.vy += (want - this.vy) * Math.min(1, dt * (live ? 1.7 : 0.8)); }
    else { this.vx *= Math.exp(-dt * 6); this.vz *= Math.exp(-dt * 6); this.vy = 0; if (live && lift > 0) { this.air = true; this.vy = 0.8; } }
    const b = this.g.w.bounds; let x = this.x + this.vx * dt, z = this.z + this.vz * dt; if (x < b[0] + 12 || x > b[2] - 12 || z < b[1] + 12 || z > b[3] - 12) { this.edge = 1; x = clamp(x, b[0] + 12, b[2] - 12); z = clamp(z, b[1] + 12, b[3] - 12); this.vx *= 0.5; this.vz *= 0.5; }
    if (this.air) for (const [o, r] of [[1.2, 1.7], [-3.4, 0.8]]) { const px = x + f * o, pz = z + c * o, k = touch(this.g, px, pz, r, this.y); if (!k) continue; const n = this.vx * k[0] + this.vz * k[1]; x += k[0] * k[2]; z += k[1] * k[2]; if (n < 0) { if (-n > 7) { this.crash = { v: -n, nx: k[0], nz: k[1] }; return; } this.impact = Math.max(this.impact, -n); this.vx -= k[0] * n * 1.3; this.vz -= k[1] * n * 1.3; } }
    this.x = x; this.z = z; this.y += this.vy * dt; const y = this.g.height(x, z, this.y + 0.6); this.floor = y; const ground = this.g.kind(x, z, y); this.y = Math.min(this.y, 620); if (this.y <= y) { const down = -this.vy; this.y = y; if (down > 8 || this.speed > 16 || ground === 3 && down > 0) { this.crash = { v: Math.max(down, 5), water: ground === 3 }; return; } if (this.air && down > 1) this.land = down; if (lift <= 0 || !live) { this.air = false; this.pitch *= 0.8; this.roll *= 0.8; } this.vy = Math.max(0, this.vy); } else if (this.y > y + 0.5) this.air = true;
    if (!this.air) { this.pitch *= Math.exp(-dt * 6); this.roll *= Math.exp(-dt * 6); } const F = Math.sin(this.h), C = Math.cos(this.h); this.vf = this.vx * F + this.vz * C; this.vl = this.vx * C - this.vz * F;
  }
  bump() { return 0; }
}

/** Falling free, then hanging under a wing. */
export class ChuteSim {
  constructor(ground) { this.g = ground; this.chute = true; this.spec = { L: 1, W: 1, mass: 90, belt: 1, roof: 1.8, wb: 1, r: 0.3, g: [-0.3, -0.2, 0.2, 0.3], bike: true, net: 0, small: true }; this.far = 4.6; this.eye = 0.6; this.x = this.y = this.z = this.h = 0; this.stop(); }
  stop() { Object.assign(this, base); this.vx = this.vy = this.vz = this.vf = this.vl = this.r = this.pitch = this.roll = 0; this.open = 0; this.out = false; this.t = 0; this.air = true; this.crash = null; this.impact = this.land = this.edge = 0; this.flare = 0; this.rpm = 0; this.push = 0; }
  get speed() { return hyp(this.vx, this.vz); }
  get up() { return this.y - this.g.height(this.x, this.z, this.y); }
  pull() { if (!this.out && this.t > 0.5) { this.out = true; return true; } return false; }
  step(dt, inp) { const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n && !this.crash && !this.down; i++) this.tick(dt / n, inp); }
  tick(dt, inp) {
    this.t += dt; if (inp.hop && !this.held) this.pull(); this.held = inp.hop; const up = this.up; if (!this.out && up < 58 && this.t > 0.5) this.out = this.auto = true; if (this.out) this.open = Math.min(1, this.open + dt / 0.9); const o = this.open, f = Math.sin(this.h), c = Math.cos(this.h), st = clamp(inp.steer, -1, 1);
    const calm = inp.brake ? 1 : 0; this.flare = clamp(this.flare + (calm ? dt / 0.4 : -dt / 0.8), 0, 1); this.tired = calm ? (this.tired || 0) + dt : Math.max(0, (this.tired || 0) - dt * 2); const lift = this.flare * (this.tired > 2.4 ? 0.1 : 1);
    const fwd = mix(inp.throttle * 14 - inp.brake * 5 + 3, 8.5 + inp.throttle * 4.5 - this.flare * 5, o), sink = mix(-54, -(4.6 + inp.throttle * 3 + Math.abs(this.roll) * 3.5) + lift * 3, o * o); this.r += (st * mix(1.1, 1.15, o) - this.r) * Math.min(1, dt * 3); this.h += this.r * dt; this.vy += (sink - this.vy) * Math.min(1, dt * mix(0.2, 2.6, o)); if (!this.out) this.vy = Math.max(sink, this.vy); const k = Math.min(1, dt * mix(0.7, 1.6, o)); this.vx += (f * fwd - this.vx) * k; this.vz += (c * fwd - this.vz) * k;
    this.roll += (-st * 0.42 * o - this.roll) * Math.min(1, dt * 2.6); this.pitch += (mix(0, (inp.throttle - this.flare) * -0.22, o) - this.pitch) * Math.min(1, dt * 3); this.steer = st; let x = this.x + this.vx * dt, z = this.z + this.vz * dt; const b = this.g.w.bounds; x = clamp(x, b[0] + 7, b[2] - 7); z = clamp(z, b[1] + 7, b[3] - 7); const q = touch(this.g, x, z, 0.4, this.y); if (q) { x += q[0] * q[2]; z += q[1] * q[2]; const n = this.vx * q[0] + this.vz * q[1]; if (n < 0) { this.impact = Math.max(this.impact, -n); this.vx -= q[0] * n * 1.2; this.vz -= q[1] * n * 1.2; } } this.x = x; this.z = z; this.y += this.vy * dt; const y = this.g.height(x, z, this.y + 0.5); if (this.y <= y) { this.y = y; this.down = { v: -this.vy, h: this.speed, water: this.g.kind(x, z, y) === 3 }; } this.vf = this.vx * f + this.vz * c; this.vl = 0;
  }
  bump() { return 0; }
}
/** Belly down with arms and legs out, then hanging in the harness with a hand on each toggle. */
export function chutePose(P, s, t) {
  P.set(REST); const o = s.open, w = Math.sin(t * 9) * 0.05 * (1 - o); P[1] = mix(0.9, 0.95, o); P[3] = mix(1.42, 0.08, o); P[5] = mix(-s.steer * 0.35, 0, o); P[6] = mix(-0.35, 0, o); P[9] = mix(-0.75, 0.15 + (s.flare || 0) * 0.2, o); for (const [i, k] of [[12, 1], [16, -1]]) { const pull = clamp(s.steer * k, 0, 1) * 0.9 + (s.flare || 0) * 1.2; P[i] = mix(1.1 + w, 2.85 - pull * 0.9, o); P[i + 1] = mix(1.15, 0.16, o); P[i + 3] = mix(1.15, 0.45 + pull, o); } for (const [i, k] of [[20, 1], [24, -1]]) { P[i] = mix(-0.25 + w * k, 0.35 + 0.08 * Math.sin(t * 1.3 + k), o); P[i + 1] = mix(0.38, 0.06, o); P[i + 2] = mix(0.85, 0.5, o); P[i + 3] = 0.4; } return P;
}
export { wrap };
