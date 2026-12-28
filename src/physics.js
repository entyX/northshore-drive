import { icy } from './weather.js';
import { terrain, surface, buildDecks, deckHeight } from './data.js';
import { furnitureOf } from './furniture.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const G = 9.81;

export class Ground {
  constructor(w) {
    this.w = w; this.furniture = w.poles ? furnitureOf(w) : null; this.decks = buildDecks(w); this.cells = new Map(); this.solid = new Map();
    w.buildings.forEach((b, i) => { if (b[0] === 9 || b[2] > 35) return; const r = b[6]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); z0 = Math.min(z0, r[k + 1]); z1 = Math.max(z1, r[k + 1]); } for (let x = Math.floor(x0 / 400); x <= Math.floor(x1 / 400); x++) for (let z = Math.floor(z0 / 400); z <= Math.floor(z1 / 400); z++) { const k = `${x},${z}`; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(i); } });
    const add = (x, z, r, h) => { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`; (this.solid.get(k) || this.solid.set(k, []).get(k)).push([x, z, r, h]); };
    for (const s of w.stalls) if (s[3]) { const a = s[2] / 100; for (const d of [-1.35, 0, 1.35]) add(s[0] / 10 + Math.sin(a) * d, s[1] / 10 + Math.cos(a) * d, 0.92, 1.5); }
    const T = w.treeBytes; for (let i = 0; i < T.length; i += 5) if ((T[i + 4] & 3) !== 3) add(w.x0 + (T[i] | (T[i + 1] << 8)) / 4, w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4, 0.3, 9);
    // Buildings that a mapped road passes through (garages, canopies) stay drivable.
    this.pass = new Set(); const R = [0, 0]; for (const e of w.edges) if (e[2] < 10 && !(e[8] & 1)) { const p = e[9]; for (let k = 2; k < p.length; k += 2) { R[0] = (p[k] + p[k - 2]) / 20; R[1] = (p[k + 1] + p[k - 1]) / 20; for (const i of this.near(R[0], R[1])) if (!this.pass.has(i) && this.inside(w.buildings[i][6], R[0] * 10, R[1] * 10)) this.pass.add(i); } }
  }
  near(x, z) { return this.cells.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []; }
  inside(r, x, z) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
  height(x, z, y) { const h = Math.max(terrain(this.w, x, z), deckHeight(this.decks, x, z, y + 1.1)); return (this.floor ? Math.max(h + this.ramp(x, z), this.floor(x, z, y)) : h) + 0.07; }
  onDeck(x, z, y, inset) { return deckHeight(this.decks, x, z, y + 1.1, inset) > y - 1.1 || !!this.floor && this.floor(x, z, y) > y - 1.1; }
  kind(x, z, y) { return this.onDeck(x, z, y, 0) ? 1 : surface(this.w, x, z); }
  /** Push a circle out of walls, trees and parked cars. Returns [nx, nz, depth] or null. */
  hit(x, z, r, y) {
    let best = null;
    for (const i of this.near(x, z)) { if (this.pass.has(i)) continue; const p = this.rings?.get(i) || this.w.buildings[i][6]; let bd = 1e9, bx = 0, bz = 0;
      for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) { const ax = p[j] / 10, az = p[j + 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz); if (d < bd) { bd = d; bx = qx; bz = qz; } }
      const inn = this.inside(p, x * 10, z * 10); if (!inn && bd >= r) continue; if (y > terrain(this.w, bx, bz) + this.w.buildings[i][1] / 10) continue; const s = (inn ? -1 : 1) / (bd || 1), dep = inn ? r + bd : r - bd; if (!best || dep > best[2]) best = [(x - bx) * s, (z - bz) * s, dep]; }
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of this.solid.get(`${cx + a},${cz + b}`) || []) { const dx = x - s[0], dz = z - s[1], rr = r + s[2], d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue; if (s.length > 4 ? y > s[4] || y + 1.7 < s[5] : y > terrain(this.w, s[0], s[1]) + Math.min(s[3], 2.6)) continue; const d = Math.sqrt(d2) || 0.01; if (!best || rr - d > best[2]) best = [dx / d, dz / d, rr - d, s.item]; }
    for (const f of this.extra || []) { const q = f(x, z, r, y); if (q && (!best || q[2] > best[2])) best = q; } return best;
  }
}

/**
 * Surfaces, indexed by Ground.kind(). mu and wet scale tyre grip, roll is rolling drag in m/s^2, peak
 * stretches the slip angle where grip peaks. The map only stores kinds 0 to 3 today; the rest are ready for it.
 */
export const SURFACES = [
  { name: 'grass', mu: 0.62, wet: 0.72, roll: 0.62, peak: 1.6, soft: true },
  { name: 'asphalt', mu: 1, wet: 0.76, roll: 0.13, peak: 1 },
  { name: 'concrete', mu: 0.97, wet: 0.78, roll: 0.13, peak: 1 },
  { name: 'water', mu: 0.5, wet: 1, roll: 1.75, peak: 1.6, soft: true },
  { name: 'gravel', mu: 0.68, wet: 0.88, roll: 0.35, peak: 1.8, soft: true },
  { name: 'mud', mu: 0.45, wet: 0.75, roll: 1.1, peak: 2, soft: true },
  { name: 'painted line', mu: 0.92, wet: 0.55, roll: 0.13, peak: 1 },
];
const SHAPE = 1.42, STIFF = Math.tan(Math.PI / 2 / SHAPE), PEAK_F = 0.128, PEAK_R = 0.115; // peak grip at 7.3 and 6.6 degrees
/** Tyre grip against slip, both normalised to the peak: rises to 1 at s = 1, then falls towards 0.79. */
export const tyreCurve = (s) => Math.sin(SHAPE * Math.atan(STIFF * s));
const REV_LIMIT = 8, HELP = { off: 0, light: 0.5, full: 1 };
const toward = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/**
 * Turns on/off keys into pedal and wheel movement. Fractional values are taken as an analogue pad and pass
 * straight through; `input.analog = true` or false overrides the guess. Reads { throttle, brake, steer, hand },
 * writes the same names on itself.
 */
export class InputFilter {
  constructor() { this.reset(); }
  reset() { this.throttle = this.brake = this.steer = this.hand = 0; this.raw = { throttle: 0, brake: 0, steer: 0 }; this.pad = { throttle: false, brake: false, steer: false }; }
  axis(k, v, up, down, dt, analog) {
    const m = Math.abs(v), last = this.raw[k]; this.raw[k] = v;
    if (v !== last) this.pad[k] = (m > 0 && m < 1) || (this.pad[k] && Math.abs(v - last) < 0.35);
    if (analog ?? this.pad[k]) { this[k] = v; return; }
    const now = this[k], releasing = now * v < 0 || m < Math.abs(now); this[k] = toward(now, v, (releasing ? down : up) * dt);
  }
  update(dt, inp, speed = 0) {
    this.axis('throttle', inp.throttle, 1 / 0.35, 1 / 0.12, dt, inp.analog); this.axis('brake', inp.brake, 1 / 0.2, 1 / 0.1, dt, inp.analog);
    this.axis('steer', inp.steer, 1 / (0.2 + Math.min(speed, 40) * 0.009), 1 / (0.12 + Math.min(speed, 40) * 0.002), dt, inp.analog); this.hand = toward(this.hand, inp.hand ? 1 : 0, dt / 0.08);
  }
}

/**
 * Two-axle car with real gearing. Each axle has its own wheel speed and one combined slip, so driving, braking and
 * cornering share the same grip. Tyre forces are solved implicitly: without throttle they can only remove energy,
 * and the same equations hold from a standstill to top speed.
 *
 * Options (setOptions): help 'off' | 'light' | 'full' counter-steer; abs, tc, esc, manual, smooth booleans.
 * In manual mode call shift(1) and shift(-1). Pulling the handbrake suspends tc and esc until the slide ends
 * or swings to the other side; until then, with help on, steering in opens the slide and counter-steer closes it.
 * For effects: slipF and slipR (0 to 1), skidF and skidR (tyre sliding speed, m/s), loadF and loadR (N), lockR, spinR,
 * heave (m), susp (wheel travel, m: front left, front right, rear left, rear right), braking, shifting, engineRpm, load.
 */
export class CarSim {
  constructor(ground) { this.g = ground; this.car = null; this.good = [0, 0, 0, 0]; this.opts = { help: 'light', abs: true, tc: true, esc: true, manual: false, smooth: true }; this.ctl = new InputFilter(); this.susp = [0, 0, 0, 0]; this.sus = { v: [0, 0, 0], g: null }; this.x = this.z = this.y = this.h = 0; this.ice = this.onIce = 0; this.reset(); }
  get spec() { return this.car; }
  /** Fastest in reverse, m/s. */
  get back() { return Math.min(REV_LIMIT, this.car.top); }
  /** Changing car keeps the position and speed, and picks a gear the new gearbox has. */
  set spec(c) { this.car = c; this.cut = this.hold = 0; let g = 1; while (g < c.ratios.length && (Math.abs(this.vf) / c.r) * c.ratios[g - 1] * c.final * 9.549 > c.redline * 0.55) g++; this.gear = g; }
  setOptions(o) { Object.assign(this.opts, o); return this; }
  /** Stops the car where it is. A position that is not a number goes back to the last good one. */
  reset() {
    if (!Number.isFinite(this.x + this.y + this.z + this.h)) [this.x, this.y, this.z, this.h] = this.good; this.vf = this.vl = this.r = this.vy = this.steer = 0; this.pitch = this.roll = this.sq = this.lean = this.heave = 0; this.gear = 1; this.rpm = 0.13; this.air = this.loose = false; this.slip = 0; this.impact = 0; this.sub = 0; this.kind = 1; this.af = this.al = 0; this.spin = this.spinR = 0; this.rev = false; this.edge = 0;
    this.wf = this.wr = this.lastVf = 0; this.dir = 1; this.pause = 0; this.cut = 0; this.hold = 0; this.braking = false; this.shifting = false; this.engineRpm = 0; this.load = 0; this.drift = this.bend = this.side = 0;
    this.slipF = this.slipR = this.skidF = this.skidR = this.loadF = this.loadR = 0; this.fyF = this.fyR = 0; this.sF = this.sR = 0; this.lockR = false; this.ctl.reset(); this.susp.fill(0); this.sus.v.fill(0); this.sus.g = null;
  }
  place(x, z, h, y) { this.reset(); if (!Number.isFinite(x + z + h)) return; this.x = x; this.z = z; this.h = h; this.y = this.g.height(x, z, y ?? 1e4); this.good = [x, this.y, z, h]; }
  get speed() { return Math.hypot(this.vf, this.vl); }
  /** Yaw inertia, kg m^2. */
  get inertia() { const c = this.spec; return c.mass * c.wb * c.wb * c.cgf * (1 - c.cgf) * (c.bus ? 1.35 : 1.12); }
  /** `body`: a physics body deals with walls, posts and other cars. `loose`: it has taken over altogether, as in a tumble. */
  step(dt, inp, wet) { if (this.loose) return; const n = Math.max(1, Math.ceil(dt * 120 - 1e-6)); for (let i = 0; i < n; i++) this.tick(dt / n, inp, wet); this.pose(dt); this.check(); }
  /** One bad number would spread to everything and never clear, so stop at the last good position instead. */
  check() {
    if (Number.isFinite(this.x + this.y + this.z + this.h + this.vf + this.vl + this.r + this.vy + this.steer + this.wf + this.wr + this.af + this.al + this.engineRpm + this.gear + this.pitch + this.roll + this.sq + this.lean + this.heave + this.spin + this.spinR)) { const q = this.good; q[0] = this.x; q[1] = this.y; q[2] = this.z; q[3] = this.h; return; }
    [this.x, this.y, this.z, this.h] = this.good; this.reset();
  }

  /** Engine torque in Nm at full throttle. */
  torque(rpm) { const t = this.spec.tq; if (rpm <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (rpm < t[i][0]) { const a = t[i - 1], b = t[i]; return a[1] + ((b[1] - a[1]) * (rpm - a[0])) / (b[0] - a[0]); } return 0; }
  shift(d) { const n = clamp(this.gear + d, 1, this.spec.ratios.length); if (n === this.gear || this.cut > 0 || this.dir < 0) return false; const c = this.spec; if (d < 0 && (Math.abs(this.vf) / c.r) * c.ratios[n - 1] * c.final * 9.549 > c.redline) return false; this.gear = n; this.cut = c.shift; this.hold = 0.5; return true; }
  autoShift(dt, thr) {
    const c = this.spec; this.cut = Math.max(0, this.cut - dt); this.hold = Math.max(0, this.hold - dt); if (this.opts.manual || this.dir < 0 || this.cut || this.hold || this.air) return;
    const at = (g) => (Math.max(0, this.vf) / c.r) * c.ratios[g - 1] * c.final * 9.549, up = c.redline * (0.42 + 0.53 * thr), g = this.gear, sliding = this.sR > 1.5 || this.sF > 1.5;
    if (g < c.ratios.length && at(g) > up && !sliding) this.shift(1); else if (g > 1 && at(g - 1) < up * 0.8 && at(g) < c.redline * (0.24 + 0.36 * thr)) this.shift(-1);
  }

  tick(dt, inp, wet) {
    const c = this.spec, o = this.opts, ctl = this.ctl, sp = this.speed; if (this.vf !== this.lastVf) { this.wf += this.vf - this.lastVf; this.wr += this.vf - this.lastVf; } // something outside set the speed: bring the wheels along
    if (o.smooth) ctl.update(dt, inp, sp); else { ctl.throttle = inp.throttle; ctl.brake = inp.brake; ctl.steer = inp.steer; ctl.hand = inp.hand ? 1 : 0; }
    this.kind = this.g.kind(this.x, this.z, this.y); const surf = SURFACES[this.kind] || SURFACES[1], off = c.offroad || 0, air = this.air;
    const mu = (this.g.grip ?? 1) * c.mu * (surf.soft ? surf.mu + 0.25 * off : surf.mu) * (wet ? surf.wet * (surf.soft ? 1 : 1 - clamp((sp - 25) * 0.02, 0, 0.35)) : 1), arm = c.wb * (1 - c.cgf), brm = c.wb * c.cgf, mg = c.mass * G;

    this.onIce = this.ice && !air && !surf.soft && sp > 4 ? this.ice * icy(this.x, this.z) * Math.min(1, (sp - 4) / 6) : 0; // a hint of a skid in bends and under power, gone again in a car length
    // Direction: S brakes to a stop, waits, then selects reverse. W does the same the other way.
    let thr = ctl.throttle, brk = ctl.brake; const wantR = inp.brake > 0 && !inp.throttle, wantF = inp.throttle > 0;
    if (this.dir > 0) { if (wantR && (sp < 0.4 || (this.vf < 0 && sp < this.back * 0.5))) { this.pause += dt; if (this.pause > 0.25) { this.dir = -1; this.pause = 0; } } else this.pause = 0; }
    else if (sp < 0.4 && !wantR) { this.pause += dt; if (this.pause > 0.2) { this.dir = 1; this.pause = 0; } } else this.pause = 0;
    this.hot = Math.max(0, (this.hot || 0) + (brk * sp * c.mass * 2.2e-5 - this.hot * (0.03 + sp * 0.0012)) * dt); if (this.hot > 1) brk *= 1 - Math.min(0.45, (this.hot - 1) * 0.6); // brakes that were used hard for long fade until they have cooled
    if (this.dir < 0) { const t = thr; thr = wantF ? 0 : brk; brk = t; } this.rev = this.dir < 0; this.braking = brk > 0.05; this.autoShift(dt, thr);

    // Steering: full input asks for about peak grip at any speed; in a slide the wheels can follow the car's path.
    const slideR = sp > 3 && this.vf > 1 ? Math.atan2(this.vl - brm * this.r, this.vf) : 0, dead = 0.02 + 0.055 * Math.min(1, Math.abs(ctl.steer) * 2), slide = Math.sign(slideR) * Math.max(0, Math.abs(slideR) - dead) * Math.min(1, (sp - 3) / 4), lock = c.bus ? 0.72 : 0.6;
    const lim = Math.min(lock, Math.atan((c.wb * mu * G) / (this.vf * this.vf + 4)) + PEAK_F * surf.peak), counter = ctl.steer * slide > 0 ? Math.min(Math.abs(slide), lock) : 0;
    const want = clamp(ctl.steer * (lim + counter * (1 - HELP[o.help])) + slide * HELP[o.help] + (this.ail && sp > 1 ? this.ail.pull : 0), -lock, lock); this.steer = toward(this.steer, want, 4.5 * dt);
    if (ctl.hand > 0.3 && sp > 5) { this.drift = 0.6; if (Math.abs(slideR) > 0.05) this.side = -Math.sign(slideR); } else if (slideR * this.side > 0.03) this.drift = 0; else if (Math.abs(slideR) < 0.12 || sp < 4) this.drift = Math.max(0, this.drift - dt); const tc = o.tc && !this.drift, esc = o.esc && !this.drift;

    // Loads on each axle, then the engine.
    const tr = clamp((this.af * c.cg) / (c.wb * G), -0.3, 0.3), Nf = air ? 0 : mg * Math.max(0.05, c.cgf - tr), Nr = air ? 0 : mg * Math.max(0.05, 1 - c.cgf + tr);
    const ratio = (this.dir < 0 ? c.rratio : c.ratios[this.gear - 1]) * c.final, wd = c.bias * this.wf + (1 - c.bias) * this.wr, wheelRpm = Math.max(0, (this.dir * wd) / c.r) * ratio * 9.549, stall = c.idling + (c.stall - c.idling) * thr;
    const er = Math.max(stall, wheelRpm), slipping = clamp(1 - wheelRpm / stall, 0, 1); this.engineRpm += ((this.cut ? er * 0.85 : er) - this.engineRpm) * Math.min(1, dt * 18); this.shifting = this.cut > 0;
    let Fd = 0, Fe = 0, me = 0; const taper = clamp((c.redline * 1.02 - er) / (c.redline * 0.03), 0, 1);
    if (thr > 0.01 && !this.cut) { Fd = ((this.torque(er) * (1 + 0.7 * slipping) * ratio * (c.bias % 1 ? 0.86 : 0.92)) / c.r) * thr * taper * (this.ail ? this.ail.power : 1); Fd *= this.dir < 0 ? clamp((this.back - 0.3 - Math.max(sp, -wd)) / 0.8, 0, 1) : clamp((c.top - this.vf) / 2, 0, 1); me = (c.ei * ratio * ratio) / (c.r * c.r); }
    else if (thr <= 0.01) Fe = ((c.tq[1][1] * 0.16 * (0.3 + wheelRpm / c.redline) * ratio) / c.r) * Math.min(1, Math.abs(wd) / 2);
    this.load = this.cut ? 0 : thr;
    let Df = Fd * c.bias, Dr = Fd * (1 - c.bias);
    if (tc) { const cap = (N, fy, s) => Math.sqrt(Math.max(0.04, 1 - (fy / (mu * N + 1)) ** 2)) * mu * N * clamp(1.9 - s, 0.1, 0.97); Df = Math.min(Df, cap(Nf * 0.94, this.fyF, this.sF) + me * 0.5 * c.bias); Dr = Math.min(Dr, cap(Nr * (c.rear || 1), this.fyR, this.sR) + me * 0.5 * (1 - c.bias)); }
    else if (o.tc && this.drift && this.dir > 0) { const spin = (w) => clamp((0.75 - (w - this.vf) / Math.max(5, sp)) / 0.35, 0, 1); Df *= spin(this.wf); Dr *= spin(this.wr); } // in a drift some wheelspin is wanted, but not all of it
    Df *= this.dir; Dr *= this.dir;

    // Everything that only resists: brakes, handbrake, engine braking, rolling drag, and a parking hold.
    let Bf = brk * mg * 1.25 * 0.66, Br = brk * mg * 1.25 * 0.34;
    if (o.abs && sp > 1.5) { const cap = (N, fy, s) => Math.sqrt(Math.max(0.05, 1 - (fy / (mu * N + 1)) ** 2)) * mu * N * clamp(2.6 - 1.6 * s, 0.15, 0.97); Bf = Math.min(Bf, cap(Nf * 0.94, this.fyF, this.sF)); Br = Math.min(Br, cap(Nr * (c.rear || 1), this.fyR, this.sR)); }
    const rest = thr < 0.02 && sp < 0.4 ? mg : 0, rr = surf.roll * (surf.soft ? 1 - 0.55 * off : 1); Bf += Fe * c.bias + rr * Nf / G + rest; Br += Fe * (1 - c.bias) + rr * Nr / G + rest + ctl.hand * mg * 1.2;

    if (this.dir < 0 && this.vf < 0 && sp > this.back) { const hold = c.mass * Math.min(6, (sp - this.back) * 6); Bf += hold * 0.5; Br += hold * 0.5; } // reverse gear also holds the car back downhill
    this.solve(dt, mu, surf.peak, Nf, Nr, arm, brm, Df, Dr, Bf, Br, me, esc, thr);
    if (rest && this.speed < 0.03 && Math.abs(this.r) < 0.03) this.vf = this.vl = this.r = this.wf = this.wr = 0;
    const max = c.top * 1.3; if (this.speed > max) { if (import.meta.env?.DEV && !this.warned) { this.warned = true; console.warn('CarSim speed limit hit', this.speed); } const k = max / this.speed; this.vf *= k; this.vl *= k; }
    this.move(dt, sp);
  }

  /** One implicit step of body and wheel speeds. Wheel speeds are kept as rim speed in m/s. */
  solve(dt, mu, peak, Nf, Nr, a, b, Df, Dr, Bf, Br, me, esc, thr) {
    const c = this.spec, md = c.mass / dt, J = this.inertia, cs = Math.cos(this.steer), sn = Math.sin(this.steer), mw = c.mass * 0.012, mf = (mw + me * c.bias) / dt, mr = (mw + me * (1 - c.bias)) / dt, wf0 = this.wf + Df / mf, wr0 = this.wr + Dr / mr, v0 = this.vf, l0 = this.vl;
    const drag = 0.42 * (c.haul ? c.haul : c.rider ? 0.55 : c.bus ? 5 : c.roof > 1.7 ? 1.5 : 1) * this.speed; // air drag acts along the path
    const gf = this.air ? 0 : -c.mass * G * Math.sin(this.pitch), gl = this.air ? 0 : c.mass * G * Math.sin(clamp(this.roll, -0.3, 0.3)); let vf = this.vf, vl = this.vl, r = this.r, wf = this.wf, wr = this.wr, gr = (1 + ((c.rear || 1) - 1) / (1 + this.sR * this.sR * 0.3)) * (1 - 0.12 * this.onIce), Kf = 0, Kr = 0, lockR = false;
    for (let pass = 0; pass < 2; pass++) {
      const fl = vl + a * r, fx = vf * cs + fl * sn, fy = fl * cs - vf * sn, rl = vl - b * r;
      const slF = Math.hypot(wf - fx, fy), slR = Math.hypot(wr - vf, rl), rf = Math.max(Math.abs(fx), Math.abs(wf), 0.6) * PEAK_F * peak, rq = Math.max(Math.abs(vf), Math.abs(wr), 0.6) * PEAK_R * peak, sF = Math.max(slF / rf, 1e-4), sR = Math.max(slR / rq, 1e-4);
      const kf = (mu * (0.94 - 0.02 * this.onIce) * Nf * tyreCurve(sF)) / (sF * rf), kr = (mu * gr * Nr * tyreCurve(sR)) / (sR * rq); Kf = pass ? (Kf + kf) / 2 : kf; Kr = pass ? (Kr + kr) / 2 : kr;
      // wheels: friction torque can stop a wheel but never turn it backwards
      const qf = mf * wf0 + Kf * fx, qr = mr * wr0 + Kr * vf, lf = Math.abs(qf) <= Bf, lr = Math.abs(qr) <= Br, tf = lf ? 0 : wf0 - (Math.sign(qf) * Bf) / mf, tr = lr ? 0 : wr0 - (Math.sign(qr) * Br) / mr, Lf = lf ? Kf : (Kf * mf) / (mf + Kf), Lr = lr ? Kr : (Kr * mr) / (mr + Kr); lockR = lr;
      // body: symmetric 3x3 for forward, sideways and yaw speed
      const A11 = Lf * cs * cs + Kf * sn * sn, A12 = (Lf - Kf) * cs * sn, A22 = Lf * sn * sn + Kf * cs * cs, M11 = md + drag + A11 + Lr, M12 = A12, M13 = a * A12, M22 = md + drag + A22 + Kr, M23 = a * A22 - b * Kr, M33 = J / dt + a * a * A22 + b * b * Kr;
      const b1 = md * v0 + gf + Lf * tf * cs + Lr * tr, b2 = md * l0 + gl + Lf * tf * sn, b3 = (J / dt) * this.r + a * Lf * tf * sn;
      const u = M12 / M11, v = M13 / M11, D2 = M22 - u * M12, e = M23 - u * M13, w = e / D2, D3 = M33 - v * M13 - w * e, y2 = b2 - u * b1, y3 = b3 - v * b1 - w * y2; r = y3 / D3; vl = y2 / D2 - w * r; vf = b1 / M11 - u * vl - v * r;
      const nx = vf * cs + (vl + a * r) * sn; wf = lf ? 0 : (mf * tf + Kf * nx) / (mf + Kf); wr = lr ? 0 : (mr * tr + Kr * vf) / (mr + Kr);
    }
    const fl = vl + a * r, sx = wf - (vf * cs + fl * sn), sy = fl * cs - vf * sn, rx = wr - vf, ry = vl - b * r, ok = !this.air; this.skidF = ok ? Math.hypot(sx, sy) : 0; this.skidR = ok ? Math.hypot(rx, ry) : 0; this.fyF = -Kf * sy; this.fyR = -Kr * ry; this.loadF = Nf; this.loadR = Nr; this.lockR = lockR && this.speed > 1;
    this.sF = ok ? this.skidF / (Math.max(Math.abs(vf), Math.abs(wf), 0.6) * PEAK_F * peak) : 0; this.sR = ok ? this.skidR / (Math.max(Math.abs(vf), Math.abs(wr), 0.6) * PEAK_R * peak) : 0;
    const out = (s, k) => clamp((s - 0.85) / 1.6, 0, 1) * clamp((k - 0.4) / 1.6, 0, 1); this.slipF = out(this.sF, this.skidF); this.slipR = out(this.sR, this.skidR); this.slip = Math.max(this.slipF, this.slipR);
    // stability control: yaw beyond what the steering asks for is braked away, never added
    if (esc && !this.air && vf > 5) { const ask = (vf * Math.tan(this.steer)) / (c.wb * (1 + vf * vf * 0.0016)), top = Math.min(Math.abs(ask), (mu * G) / vf) + 0.06, over = ask * r < 0 ? Math.abs(r) - 0.06 : Math.abs(r) - top; if (over > 0) r -= Math.sign(r) * Math.min(over, 5 * dt); }
    // Help in a drift started with the handbrake. On the throttle it steers the slide angle at a rate the driver picks: steering
    // in opens it, counter-steer closes it, neutral lets it close slowly. Off the throttle it only slows a slide swinging out.
    const help = HELP[this.opts.help], out2 = vl - b * r, power = Math.min(1, 2 * (1 - c.bias)); let bend = (Math.atan2(vl, vf) - Math.atan2(l0, v0)) / dt; this.bend += (clamp(bend, -3, 3) - this.bend) * Math.min(1, dt * 20);
    const side = this.side, ang = Math.atan2(-side * vl, vf);
    if (help && this.drift && side && power && thr > 0.3 && this.ctl.hand < 0.3 && !this.air && vf > 4 && ang > 0.1) {
      const into = side * this.ctl.steer, open = into > 0 ? 0.45 * into * clamp((0.66 - ang) / 0.2, -1.5, 1) : 0.7 * into, goal = side * this.bend + open - 0.04 - Math.max(0, ang - 0.72) * 3, limit = (help > 0.5 ? 12 : 8) * power * clamp((ang - 0.1) / 0.08, 0, 1) * dt; r += side * clamp(goal - side * r, -limit, limit);
    } else if (help && !this.air && vf > 3 && out2 * r < 0) { const a2 = Math.atan2(Math.abs(out2), vf), over = Math.abs(r) - (mu * G * 0.85) / Math.max(vf, 6); if (a2 > 0.2 && over > 0) r -= Math.sign(r) * Math.min(over, help * 14 * Math.min(1, (a2 - 0.2) * 3) * dt); }
    const k = Math.min(1, dt * 9); this.af += ((vf - v0) / dt - this.af) * k; this.al += ((vl - l0) / dt - this.al) * k; this.vf = vf; this.vl = vl; this.r = r; this.wf = wf; this.wr = wr;
  }

  move(dt, sp) {
    const c = this.spec, fx = Math.sin(this.h), fz = Math.cos(this.h), ox = this.x, oz = this.z, oy = this.y; this.x += (fx * this.vf + fz * this.vl) * dt; this.z += (fz * this.vf - fx * this.vl) * dt; const v0 = this.vf;
    const b = this.g.w.bounds; if (this.x < b[0] + 25 || this.x > b[2] - 25 || this.z < b[1] + 25 || this.z > b[3] - 25) { this.x = clamp(this.x, b[0] + 25, b[2] - 25); this.z = clamp(this.z, b[1] + 25, b[3] - 25); this.vf *= 0.9; this.edge = 1; }
    // guard rails: a deck can only be left where the ground meets it
    if (!this.air && this.g.onDeck(ox, oz, oy, 0) && !this.g.onDeck(this.x, this.z, this.y, 1) && terrain(this.g.w, this.x, this.z) < oy - 1) { this.impact = Math.max(this.impact, Math.abs(this.vl) + Math.abs(this.vf) * 0.15); this.x = ox; this.z = oz; const e = this.rail(ox, oz, oy); if (e) { let vx = fx * this.vf + fz * this.vl, vz = fz * this.vf - fx * this.vl; const n = vx * e[0] + vz * e[1]; vx = e[0] * n * 0.985; vz = e[1] * n * 0.985; this.x += vx * dt - e[2] * 0.02; this.z += vz * dt - e[3] * 0.02; this.vf = vx * fx + vz * fz; this.vl = vx * fz - vz * fx; let d = Math.atan2(e[0] * Math.sign(n || 1), e[1] * Math.sign(n || 1)) - this.h; d = Math.atan2(Math.sin(d), Math.cos(d)); this.h += d * Math.min(1, dt * 6); this.r *= 0.8; } else { this.vf *= -0.2; this.vl = 0; } }
    // The car turns under its own velocity. Rotating the pair exactly keeps the speed unchanged; doing half of this was bug B1.
    const q = this.r * dt, cq = Math.cos(q), sq = Math.sin(q), f = this.vf; this.h += q; this.vf = f * cq + this.vl * sq; this.vl = this.vl * cq - f * sq;
    const t = this.g.height(this.x, this.z, this.y); this.vy -= G * dt; this.y += this.vy * dt; const was = this.air;
    if (this.y <= t + (was ? 0 : 0.1 + sp * 0.002)) { if (was && this.vy < -3) this.impact = Math.max(this.impact, -this.vy * 0.7); const v = clamp((t - oy) / dt, -30, 14); this.vy = was ? Math.max(0, -this.vy * 0.08) : v * 0.35 + this.vy * 0.65; if (!was) this.vy = clamp(this.vy, v - 3, v + 0.3); this.y = t; this.air = false; } else this.air = true; if (this.body) { this.spin += (this.wf / c.r) * dt; this.spinR += (this.wr / c.r) * dt; this.lastVf = this.vf; return; }
    const rad = c.W * 0.5, reach = c.L / 2 - rad, m = Math.max(2, Math.ceil((reach * 2) / (rad * 1.7)) + 1); for (let i = 0; i < m; i++) { const o = (c.mid || 0) - reach + (2 * reach * i) / (m - 1), hx = this.x + Math.sin(this.h) * o, hz = this.z + Math.cos(this.h) * o, k = this.g.hit(hx, hz, rad, this.y); if (k && !this.smash(k[3])) this.bump(k[0], k[1], k[2], o, 0.22); this.knock(hx, hz, rad, o); }
    this.spin += (this.wf / c.r) * dt; this.spinR += (this.wr / c.r) * dt; this.lastVf = this.vf;
  }
  rail(x, z, y) { let b = null, bd = 1e9; for (const s of this.g.decks.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []) { const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1), px = x - s.ax - s.dx * t, pz = z - s.az - s.dz * t, d = Math.hypot(px, pz); if (Math.abs(s.ha + (s.hb - s.ha) * t - y) < 2 && d < bd) { const l = Math.sqrt(s.l2); bd = d; b = [s.dx / l, s.dz / l, px / (d || 1), pz / (d || 1)]; } } return b; }
  /** Without the physics world a bench or a fence still gives way. */
  smash(o) { if (!o || !this.g.furniture) return false; const s = Math.sin(this.h), c = Math.cos(this.h), v = [s * this.vf + c * this.vl, 0, c * this.vf - s * this.vl], k = this.g.furniture.strike(o, v[0], v[2], this.spec.mass); if (!k) return false; this.vf *= k; this.vl *= k; this.impact = Math.max(this.impact, this.speed * (1 - k), 2); return true; }
  /** Lamps, signs and signals: light ones snap off and take some speed with them, sturdy ones stop the car. */
  knock(x, z, rad, o) {
    const f = this.g.furniture?.hit(x, z, rad, this.y); if (!f) return; const s = Math.sin(this.h), c = Math.cos(this.h), k = this.g.furniture.strike(f[3], s * this.vf + c * this.vl, c * this.vf - s * this.vl, this.spec.mass);
    if (k) { this.impact = Math.max(this.impact, this.speed * (1 - k), 2); this.blow = Math.max(this.blow || 0, this.speed * (1 - k)); this.vf *= k; this.vl *= k; } else this.bump(f[0], f[1], f[2], o, 0.2);
  }
  bump(nx, nz, depth, arm, rest) {
    this.x += nx * depth; this.z += nz * depth; const fx = Math.sin(this.h), fz = Math.cos(this.h); let vx = fx * this.vf + fz * this.vl, vz = fz * this.vf - fx * this.vl; const n = vx * nx + vz * nz; if (n >= 0) return 0;
    vx -= nx * n * (1 + rest); vz -= nz * n * (1 + rest); const f = 0.97; vx *= f; vz *= f; this.vf = vx * fx + vz * fz; this.vl = vx * fz - vz * fx; this.r += clamp((-n * arm * (fz * nx - fx * nz)) / (this.spec.wb * 5), -1.6, 1.6); this.impact = Math.max(this.impact, -n); this.blow = Math.max(this.blow || 0, -n); return -n; // blow: what the car drove into by itself
  }
  /** Ground slope under the wheels, and a body on four springs above it. */
  /** Two wheels: it leans into a bend, dips and rises on its fork, and lifts its front under hard power. */
  poseTwo(dt) {
    const c = this.spec, a = c.wb / 2, fx = Math.sin(this.h), fz = Math.cos(this.h), at = (o) => { const h = this.g.height(this.x + fx * o, this.z + fz * o, this.y); return Math.abs(h - this.y) > 1.3 ? this.y : h; }, k = 1 - Math.exp(-dt * 14);
    if (!this.air) this.pitch += (Math.atan2(at(a) - at(-a), c.wb) - this.pitch) * k; else this.pitch += (-0.1 - this.pitch) * dt * 0.5; this.roll += (0 - this.roll) * k;
    const go = this.air ? 0 : clamp(this.af, -12, 12), up = go > 5.2 ? Math.min(0.24, (go - 5.2) * 0.07) : clamp(go * 0.0045, -0.045, 0.03), want = this.speed < 0.7 && this.ctl.throttle < 0.05 ? (this.stand ? 0.2 : 0.03) : -clamp(Math.atan2(this.vf * this.r, G), -0.92, 0.92);
    this.lean += (want - this.lean) * (1 - Math.exp(-dt * 8)); this.sq += (up - this.sq) * (1 - Math.exp(-dt * 6)); this.heave = Math.max(0, this.sq) * a - 0.01 * Math.min(1, Math.abs(this.lean)); this.susp.fill(0); this.rpm = clamp(this.engineRpm / c.redline, 0.1, 1);
  }
  pose(dt) {
    if (this.spec.class === 'moto') { this.poseTwo(dt); return; } const c = this.spec, S = this.sus, fx = Math.sin(this.h), fz = Math.cos(this.h), a = c.wb / 2, b = c.W / 2, g = [0, 0, 0, 0]; let p = this.pitch, q = this.roll;
    if (!this.air) {
      for (let i = 0; i < 4; i++) { const o = i < 2 ? a : -a, s = i & 1 ? -b : b, h = this.g.height(this.x + fx * o + fz * s, this.z + fz * o - fx * s, this.y); g[i] = Math.abs(h - this.y) > 1.3 ? this.y : h; }
      p = Math.atan2((g[0] + g[1] - g[2] - g[3]) / 2, c.wb); q = Math.atan2((g[1] + g[3] - g[0] - g[2]) / 2, c.W); const k = 1 - Math.exp(-dt * 14); this.pitch += (p - this.pitch) * k; this.roll += (q - this.roll) * k;
    } else this.pitch += (-0.12 - this.pitch) * dt * 0.5;
    // heave, pitch and roll of the body, sprung at each corner; positive roll and lean match main.js
    const hz = c.body === 'coupe' ? 2.3 : c.roof > 1.7 ? 1.45 : 1.75, w0 = 2 * Math.PI * hz, k1 = w0 * w0, d1 = 2 * 0.42 * w0, n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n, soft = c.cg, sp = Math.tan(this.pitch), sr = Math.tan(this.roll), road = [0, 0, 0, 0];
    if (!this.air) for (let i = 0; i < 4; i++) road[i] = clamp(g[i] - this.y - (i < 2 ? a : -a) * sp + (i & 1 ? -b : b) * sr, -0.12, 0.12);
    const last = S.g || road, ax = this.air ? 0 : clamp(this.af, -12, 12), ay = this.air ? 0 : clamp(this.vf * this.r, -12, 12);
    for (let j = 0; j < n; j++) {
      let fh = 0, fp = 0, fr = 0; for (let i = 0; i < 4; i++) { const zo = i < 2 ? 1 : -1, xo = i & 1 ? -1 : 1, u = road[i] - (this.heave + zo * a * this.sq + xo * b * this.lean), v = clamp((road[i] - last[i]) / dt, -2, 2) - (S.v[0] + zo * a * S.v[1] + xo * b * S.v[2]), f = (k1 * u + d1 * v) / 4; fh += f; fp += (zo * f) / a; fr += (xo * f) / b; }
      S.v[0] += fh * h; S.v[1] += (fp + ax * soft * 0.95) * h; S.v[2] += (fr + ay * soft * 1.05) * h; this.heave = clamp(this.heave + S.v[0] * h, -0.12, 0.12); this.sq = clamp(this.sq + S.v[1] * h, -0.09, 0.09); this.lean = clamp(this.lean + S.v[2] * h, -0.1, 0.1);
    }
    for (let i = 0; i < 4; i++) this.susp[i] = road[i] - (this.heave + (i < 2 ? a : -a) * this.sq + (i & 1 ? -b : b) * this.lean); S.g = road; this.rpm = clamp(this.engineRpm / c.redline, 0.1, 1);
  }
}
