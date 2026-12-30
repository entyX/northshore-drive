/**
 * Riding a bicycle, e-bike or e-scooter: how it leans, pedals, brakes and falls, and how a body sits on it. No drawing here.
 *
 * A bike turns by leaning. The rider asks for a turn, the bike falls into it over about a third of a second, and only then
 * comes round; the bar first flicks the other way, as on a real one. Below walking pace it is steered like a trolley.
 */
import { SURFACES } from './physics.js';
import { Walker, touch } from './walker.js';
import { terrain } from './data.js';
import { N, REST } from './rig.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), G = 9.81, RIDER = 76, R = 0.27;
export const THROWN = 3.6; // speed into a wall that unseats a rider, m/s

export class BikeSim {
  constructor(ground, bike) { this.g = ground; this.bike = bike; this.spec = { L: 1.75, W: 0.6, mass: RIDER + bike.mass, belt: 1, roof: 1.75, wb: bike.wb, r: bike.r, g: [-0.4, -0.3, 0.3, 0.4], bike: true }; this.x = this.y = this.z = this.h = 0; this.breath = 1; this.stop(); }
  stop() { this.vf = this.vl = this.vy = this.r = this.lean = this.dl = this.steer = this.pitch = this.roll = this.spin = this.turn = 0; this.air = false; this.crash = null; this.land = 0; this.slide = 0; this.impact = 0; this.effort = 0; this.braking = false; this.hopped = false; this.kind = 1; this.stand = 0; this.slip = this.slipF = this.slipR = 0; this.rpm = 0; this.gear = 1; }
  place(x, z, h, y) { this.stop(); this.x = x; this.z = z; this.h = h; this.y = this.g.height(x, z, y ?? terrain(this.g.w, x, z)); }
  get speed() { return Math.hypot(this.vf, this.vl); }
  /** inp: { throttle, brake, steer: 1 is left, sprint, hop } */
  step(dt, inp, wet) { const n = Math.max(1, Math.ceil(dt * 120 - 1e-6)); for (let i = 0; i < n && !this.crash; i++) this.tick(dt / n, inp, wet); if (![this.x, this.y, this.z, this.h, this.vf, this.vl].every(Number.isFinite)) { this.place(...(this.good || [0, 0, 0])); } else this.good = [this.x, this.z, this.h, this.y]; }
  tick(dt, inp, wet) {
    const b = this.bike, m = this.spec.mass, v = Math.abs(this.vf), kind = (this.kind = this.g.kind(this.x, this.z, this.y)), S = SURFACES[kind] || SURFACES[1], soft = S.soft, mu = (this.g.grip ?? 1) * 0.95 * (soft ? (b.rough ? 0.78 : S.mu) : S.mu) * (wet ? S.wet : 1); this.braking = inp.brake > 0.05 && this.vf > 0.3;
    // legs and motor
    const sprint = inp.sprint && inp.throttle > 0.1 && !b.small && this.breath > 0.02; this.breath = clamp(this.breath + (sprint ? -dt / 11 : dt / 13), 0, 1); const legs = b.legs[sprint ? 1 : 0] * (sprint ? 0.6 + 0.4 * this.breath : 1) * (1 + 0.9 * clamp(1 - v / 7, 0, 1)), motor = b.power * clamp((b.fast - v) / 1.2, 0, 1); const steep = clamp(m * G * Math.sin(this.pitch), 0, 190) + (soft ? 40 : 0); let F = 0; if (!this.air && inp.throttle > 0 && this.vf > -0.5) F = Math.min((legs + motor) / Math.max(v, 1.3), (b.small ? b.push : sprint ? 270 : 200) + steep) * inp.throttle; this.push = F > 1 ? inp.throttle : 0; this.effort += ((inp.throttle > 0 && !b.small ? (sprint ? 1 : 0.55) : 0) - this.effort) * Math.min(1, dt * 6); this.stand += ((sprint ? 1 : 0) - this.stand) * Math.min(1, dt * 7);
    // turning by leaning; what is left of the grip goes to the brakes
    const most = Math.atan(Math.min(b.small ? 0.55 : 0.78, mu * 0.86)), side = clamp(inp.steer, -1, 1), slow = clamp((v - 1.6) / 2.2, 0, 1), rs = (side * Math.min(v, 3) * Math.tan(0.78)) / b.wb, rf = v > 0.5 ? (side * G * Math.tan(most)) / v : 0, rt = mix(rs, clamp(rf, -Math.abs(rs) - 2.4, Math.abs(rs) + 2.4), slow), want = this.air ? this.lean * 0.6 : clamp(Math.atan((v * rt) / G), -most, most);
    const w0 = b.small ? 9 : 7.2; this.dl += ((want - this.lean) * w0 * w0 - this.dl * 1.7 * w0) * dt; this.lean += this.dl * dt; const r = this.air ? this.r : mix(rt, (G * Math.tan(this.lean)) / Math.max(v, 0.6), slow); this.r += (r - this.r) * Math.min(1, dt * 22);
    const lat = Math.abs(v * this.r) / (mu * G), left = Math.sqrt(Math.max(0.12, 1 - Math.min(1, lat) ** 2)); let B = 0; if (inp.brake > 0 && this.vf > 0.05) B = Math.min(mu * left, b.small ? 0.52 : 0.62) * G * m * inp.brake; const over = this.air ? 0 : Math.max(0, lat - 1.02) + (inp.brake > 0.8 && lat > 0.8 && mu < 0.6 ? 0.25 : 0);
    const drag = 0.6 * b.cda * v * v + (b.roll + (soft ? (b.rough ? 0.022 : 0.045) : 0)) * m * G * (v > 0.05 ? 1 : 0) + (kind === 3 ? 260 + 90 * v : 0), hill = this.air ? 0 : m * G * Math.sin(this.pitch); let a = F / m - (Math.sign(this.vf) * drag) / m - hill / m; if (this.air) a = (-Math.sign(this.vf) * 0.6 * b.cda * v * v) / m;
    const was = this.vf; this.vf += a * dt; if (b.max && !this.air) this.vf = Math.min(this.vf, Math.max(b.max, was - 6 * dt)); if (B && !this.air) this.vf = Math.max(0, this.vf - (B / m) * dt); if (!inp.throttle && Math.abs(this.vf) < 0.35 && Math.abs(Math.sin(this.pitch)) < 0.12 && !(inp.brake > 0)) this.vf *= 1 - Math.min(1, dt * 6); if (inp.brake > 0 && this.vf <= 0.05 && !this.air) { this.back = (this.back || 0) + dt; if (this.back > 0.3) this.vf = Math.max(-1.1, this.vf - 2.4 * dt); } else { this.back = 0; if (this.vf < 0 && !this.air) this.vf = Math.min(0, this.vf + 3 * dt); } this.af = (this.vf - was) / dt;
    // the back wheel steps out when more is asked than the ground gives
    this.slide = clamp(this.slide + (over > 0 ? over * 2.6 * dt : -dt * 1.8), 0, 1); this.vl += (-Math.sign(this.r) * this.slide * Math.min(2.4, v * 0.32) - this.vl) * Math.min(1, dt * 6); this.slipR = this.slip = Math.min(1, this.slide * 1.6); if (this.slide >= 1 && v > 5) this.crash = { nx: 0, nz: 0, v: 2, low: true };
    const ds = Math.atan((b.wb * this.r) / Math.max(v, 1.2)); this.steer += (clamp(v < 1.2 ? side * 0.7 : ds, -0.8, 0.8) - this.dl * 0.05 - this.steer) * Math.min(1, dt * 14); this.h += this.r * Math.sign(this.vf || 1) * dt;
    this.spin = (this.spin + (this.vf / b.r) * dt) % 6.2832; if (!b.small && inp.throttle > 0 && this.vf > -0.1) this.turn = (this.turn + clamp(v / 1.02, 2.4, sprint ? 11 : 8.6) * dt) % 6.2832; this.roll = this.lean; this.rpm = clamp(v / (b.max || 14), 0, 1); this.move(dt, inp);
  }
  /** The same rule as for someone walking: no riding off bridges, up banks or out of the map. */
  open(x, z) { return Walker.prototype.open.call(this, x, z); }
  move(dt, inp) {
    const f = Math.sin(this.h), c = Math.cos(this.h), ox = this.x, oz = this.z, oy = this.y; let vx = f * this.vf + c * this.vl, vz = c * this.vf - f * this.vl; let x = ox + vx * dt, z = oz + vz * dt; if (!this.open(x, z)) { this.knock(-vx / (this.speed || 1), -vz / (this.speed || 1), this.speed, 0); return; }
    for (const o of [this.bike.wb * 0.55, -this.bike.wb * 0.36]) { const k = touch(this.g, x + f * o, z + c * o, R, this.y); if (!k) continue; const n = vx * k[0] + vz * k[1]; x += k[0] * (k[2] + 0.002); z += k[1] * (k[2] + 0.002); if (n < 0 && this.knock(k[0], k[1], -n, o)) return; vx = f * this.vf + c * this.vl; vz = c * this.vf - f * this.vl; } this.x = x; this.z = z;
    // up and down: wheels follow the ground until it falls away faster than they do
    const t = this.g.height(x, z, this.y); if (!this.air && inp.hop && !this.hopped) { this.vy = (this.bike.small ? 1.7 : 2.9) + Math.max(0, this.vy) * 0.6; this.air = true; this.hopped = true; this.land = 0; } if (!inp.hop) this.hopped = false;
    if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; this.pitch += (clamp(this.vy * 0.05, -0.35, 0.3) - this.pitch) * Math.min(1, dt * 2.5); if (this.y <= t) { this.land = -this.vy; this.y = t; this.air = false; if (this.land > 8.5) this.crash = { nx: 0, nz: 0, v: this.land * 0.5, low: true }; this.vy = 0; } }
    else { const rate = clamp((t - oy) / dt, -30, 30), free = this.vy - G * dt; if (t < oy + free * dt - 0.03 && this.vf > 3.5) { this.air = true; this.y = oy + free * dt; this.vy = free; } else { if (t - oy > 0.22 && this.speed > 5) this.impact = Math.max(this.impact, 1.5); this.vy = mix(this.vy, clamp(rate, -this.speed, this.speed * 0.5), Math.min(1, dt * 12)); this.y += clamp(t - oy, -7 * dt, 9 * dt); } const o = this.bike.wb / 2, p = Math.atan2(this.g.height(x + f * o, z + c * o, this.y) - this.g.height(x - f * o, z - c * o, this.y), this.bike.wb); this.pitch += (clamp(p, -0.6, 0.6) + (this.braking ? -0.02 : 0) - this.pitch) * Math.min(1, dt * 12); }
  }
  /** Ran into something: n points back at the bike. True when that ends the ride. */
  knock(nx, nz, n, arm) { if (n > THROWN) { this.crash = { nx, nz, v: n, vx: Math.sin(this.h) * this.vf, vz: Math.cos(this.h) * this.vf }; return true; } const f = Math.sin(this.h), c = Math.cos(this.h); if (n > 1) this.impact = Math.max(this.impact, n); const along = f * nx + c * nz; this.vf += -Math.min(0, this.vf * along) * along * 1.05; this.vf *= 1 - Math.min(0.25, n * 0.05); this.vl *= 0.3; const s = f * nz - c * nx; this.h += clamp(-s * Math.sign(arm || 1), -1, 1) * Math.min(0.05, 0.012 + n * 0.02); return false; }
  /** Traffic calls this on contact: a car that arrives with any speed throws the rider. */
  bump(nx, nz, depth) { const v = -(Math.sin(this.h) * this.vf * nx + Math.cos(this.h) * this.vf * nz); this.x += nx * depth; this.z += nz * depth; this.hit = { nx, nz, v }; if (v > THROWN) this.crash = { nx, nz, v, vx: Math.sin(this.h) * this.vf, vz: Math.cos(this.h) * this.vf }; return Math.max(0, v); }
}

// ------------------------------------------------------------ the rider
const THIGH = 0.43, SHIN = 0.41, UPPER = 0.275, LOWER = 0.3;
/** Two bones of length a and b reaching (dy, dz): how far the first turns forward from hanging down, and the bend between them. */
function reach(dy, dz, a, b, way) { const D = clamp(Math.hypot(dy, dz), Math.abs(a - b) + 0.01, a + b - 0.004), k = Math.acos(clamp((a * a + b * b - D * D) / (2 * a * b), -1, 1)), t = Math.acos(clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1)); return [Math.atan2(dz, -dy) + way * t, Math.PI - k]; }
/**
 * A body on a bike as a pose for rig.js. o: { turn: crank, steer, lean, stand 0..1 out of the saddle, effort, look, t clock, sway }.
 * The hips are measured from the bike's own origin, so the figure takes the place, heading and lean of the bike.
 */
export function ridePose(P, S, o = {}) {
  P.set(REST); const { turn = 0, steer = 0, stand = 0, effort = 0, look = 0, t = 0, air = 0, tall = 1 } = o, rock = Math.sin(turn) * (0.012 + 0.03 * stand) * Math.min(1, effort * 1.6), br = Math.sin(t * 1.9) * 0.006; let hy, hz, lean, tilt; const [gx, gy, gz] = S.grip;
  if (S.small) { hy = S.deck + 0.075 + 0.8 - air * 0.12; hz = -0.13; lean = S.lean; tilt = 0; } else { hy = mix(S.seat[0] + 0.075, S.seat[0] + 0.17 + Math.abs(Math.sin(turn)) * 0.02, Math.max(stand, air)); hz = mix(S.seat[1] - 0.03, S.crank[1] + 0.03 - air * 0.12, Math.max(stand, air)); lean = S.lean + 0.1 * stand; tilt = 0.12 + lean * 0.3; }
  P[0] = rock * (S.small ? 0 : 1); P[1] = hy / tall; P[2] = hz / tall; P[3] = tilt; P[5] = -rock * 1.2; P[6] = lean + br; P[8] = rock * 1.4; P[9] = -(lean + tilt) * 0.82; P[10] = clamp(look + steer * 0.5, -1, 1); const T = tilt + P[6];
  for (const [k, i] of [[1, 20], [-1, 24]]) {
    let ay, az, toe; if (S.small) { ay = S.deck + 0.075 + 0.012; az = k > 0 ? 0.13 : -0.16; toe = 0; } else { const l = S.crank[2]; ay = S.crank[0] - k * Math.cos(turn) * l + 0.093; az = S.crank[1] - k * Math.sin(turn) * l - 0.055; toe = 0.12 - 0.22 * k * Math.sin(turn); }
    const [A, K] = reach(ay - hy, az - hz, THIGH * tall, SHIN * tall, 1); P[i] = A + tilt; P[i + 1] = S.small ? 0.015 : 0.005; P[i + 2] = K; P[i + 3] = clamp(toe + A - K, -0.9, 0.9);
  }
  // hands go where the bar has turned to
  const sy = hy + (0.07 * Math.cos(tilt) + 0.372 * Math.cos(T)) * tall, sz = hz + (0.07 * Math.sin(tilt) + 0.372 * Math.sin(T)) * tall; for (const [k, i] of [[1, 12], [-1, 16]]) { const pz = gz - 0.02 - k * Math.sin(steer) * gx, px = Math.cos(steer) * gx + k * 0, dy = gy + 0.03 - sy, dz = pz - sz, D = Math.hypot(dy, dz), [A, K] = reach(dy, dz, UPPER * tall, LOWER * tall, -1); P[i] = A + T; P[i + 1] = clamp(Math.atan2(px - 0.176 * tall, D), -0.1, 0.5) + 0.06; P[i + 2] = 0; P[i + 3] = K; } return P;
}
/** Between two poses. */
export function blend(P, A, B, k) { for (let i = 0; i < N; i++) P[i] = A[i] + (B[i] - A[i]) * k; return P; }
export { wrap };
