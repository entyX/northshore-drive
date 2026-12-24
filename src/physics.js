import { terrain, surface, buildDecks, deckHeight } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const G = 9.81;

export class Ground {
  constructor(w) {
    this.w = w; this.decks = buildDecks(w); this.cells = new Map(); this.solid = new Map();
    w.buildings.forEach((b, i) => { if (b[0] === 9 || b[2] > 35) return; const r = b[6]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); z0 = Math.min(z0, r[k + 1]); z1 = Math.max(z1, r[k + 1]); } for (let x = Math.floor(x0 / 400); x <= Math.floor(x1 / 400); x++) for (let z = Math.floor(z0 / 400); z <= Math.floor(z1 / 400); z++) { const k = `${x},${z}`; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(i); } });
    const add = (x, z, r, h) => { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`; (this.solid.get(k) || this.solid.set(k, []).get(k)).push([x, z, r, h]); };
    for (const s of w.stalls) if (s[3]) { const a = s[2] / 100; for (const d of [-1.35, 0, 1.35]) add(s[0] / 10 + Math.sin(a) * d, s[1] / 10 + Math.cos(a) * d, 0.92, 1.5); }
    const T = w.treeBytes; for (let i = 0; i < T.length; i += 5) if ((T[i + 4] & 3) !== 3) add(w.x0 + (T[i] | (T[i + 1] << 8)) / 4, w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4, 0.3, 9);
    // Buildings that a mapped road passes through (garages, canopies) stay drivable.
    this.pass = new Set(); const R = [0, 0]; for (const e of w.edges) if (e[2] < 10 && !(e[8] & 1)) { const p = e[9]; for (let k = 2; k < p.length; k += 2) { R[0] = (p[k] + p[k - 2]) / 20; R[1] = (p[k + 1] + p[k - 1]) / 20; for (const i of this.near(R[0], R[1])) if (!this.pass.has(i) && this.inside(w.buildings[i][6], R[0] * 10, R[1] * 10)) this.pass.add(i); } }
  }
  near(x, z) { return this.cells.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []; }
  inside(r, x, z) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
  height(x, z, y) { return Math.max(terrain(this.w, x, z), deckHeight(this.decks, x, z, y + 1.1)) + 0.07; }
  onDeck(x, z, y, inset) { return deckHeight(this.decks, x, z, y + 1.1, inset) > y - 1.1; }
  kind(x, z, y) { return this.onDeck(x, z, y, 0) ? 1 : surface(this.w, x, z); }
  /** Push a circle out of walls, trees and parked cars. Returns [nx, nz, depth] or null. */
  hit(x, z, r, y) {
    let best = null;
    for (const i of this.near(x, z)) { if (this.pass.has(i)) continue; const p = this.w.buildings[i][6]; let bd = 1e9, bx = 0, bz = 0;
      for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) { const ax = p[j] / 10, az = p[j + 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz); if (d < bd) { bd = d; bx = qx; bz = qz; } }
      const inn = this.inside(p, x * 10, z * 10); if (!inn && bd >= r) continue; if (y > terrain(this.w, bx, bz) + this.w.buildings[i][1] / 10) continue; const s = (inn ? -1 : 1) / (bd || 1), dep = inn ? r + bd : r - bd; if (!best || dep > best[2]) best = [(x - bx) * s, (z - bz) * s, dep]; }
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of this.solid.get(`${cx + a},${cz + b}`) || []) { const dx = x - s[0], dz = z - s[1], rr = r + s[2], d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue; if (y > terrain(this.w, s[0], s[1]) + Math.min(s[3], 2.6)) continue; const d = Math.sqrt(d2) || 0.01; if (!best || rr - d > best[2]) best = [dx / d, dz / d, rr - d]; }
    return best;
  }
}

/** Two-axle car model: slip-angle tyres, weight transfer, slopes and jumps. */
export class CarSim {
  constructor(ground) { this.g = ground; this.spec = null; this.x = this.z = this.y = this.h = 0; this.reset(); }
  reset() { this.vf = this.vl = this.r = this.vy = this.steer = 0; this.pitch = this.roll = this.sq = this.lean = 0; this.gear = 1; this.rpm = 0.15; this.air = false; this.slip = 0; this.impact = 0; this.sub = 0; this.kind = 1; this.af = 0; this.spin = 0; }
  place(x, z, h, y) { this.reset(); this.x = x; this.z = z; this.h = h; this.y = this.g.height(x, z, y ?? 1e4); }
  get speed() { return Math.hypot(this.vf, this.vl); }
  step(dt, inp, wet) { const n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n; i++) this.tick(dt / n, inp, wet); this.pose(dt); }
  tick(dt, inp, wet) {
    const c = this.spec, sp = Math.abs(this.vf), a = c.wb / 2, fx = Math.sin(this.h), fz = Math.cos(this.h);
    this.kind = this.g.kind(this.x, this.z, this.y); const soft = this.kind === 0, water = this.kind === 3 && !this.air;
    let mu = c.mu * (soft ? 0.62 + 0.25 * (c.offroad || 0) : 1) * (wet ? 0.76 : 1);
    const lim = Math.min(c.bus ? 0.72 : 0.6, 0.1 + 11 / (sp * sp * 0.12 + 14)); const want = inp.steer * lim, rate = (Math.abs(want) < Math.abs(this.steer) ? 5.5 : 2.6) * dt; this.steer += clamp(want - this.steer, -rate, rate);
    const slopeF = Math.sin(this.pitch); // + is uphill
    let drive = 0, brake = inp.brake; let thr = inp.throttle; this.rev = false;
    if (inp.brake > 0 && this.vf < 0.6 && !inp.throttle) { this.rev = true; thr = inp.brake; brake = 0; } else if (inp.throttle > 0 && this.vf < -0.6) { brake = inp.throttle; thr = 0; }
    const maxF = Math.min((c.power * 1000 * 0.74) / Math.max(sp, 4), c.mass * G * mu * (c.offroad ? 0.85 : 0.56));
    if (thr && !this.air) { if (this.rev) drive = this.vf > -9 ? -maxF * 0.55 * thr : 0; else drive = maxF * thr * clamp((c.top - this.vf) / 2, 0, 1); }
    const grip = this.air ? 0 : mu * c.mass * G, roll = this.air ? 0 : c.mass * (soft ? 0.62 - 0.35 * (c.offroad || 0) : 0.13) + (water ? c.mass * 1.6 : 0), drag = 0.42 * (c.bus ? 5 : c.roof > 1.7 ? 1.5 : 1) * this.vf * Math.abs(this.vf);
    const stop = this.air ? 0 : brake * grip * 0.92 + (inp.hand ? grip * 0.32 : 0) + roll + (!thr && !brake ? c.mass * 0.35 : 0);
    let F = drive - drag - (this.air ? 0 : c.mass * G * slopeF); const dvb = (stop / c.mass) * dt; this.vf += (F / c.mass) * dt; if (Math.abs(this.vf) <= dvb) this.vf = 0; else this.vf -= Math.sign(this.vf) * dvb;
    this.af += ((F - Math.sign(this.vf) * stop) / c.mass - this.af) * Math.min(1, dt * 8);
    if (!this.air) {
      if (sp < 3) { const k = (this.vf * Math.tan(this.steer)) / c.wb; this.r += (k - this.r) * Math.min(1, dt * 14); this.vl *= Math.exp(-dt * 9); this.slip = 0; }
      else {
        const s = Math.sign(this.vf) || 1, Cs = 9.5, tr = clamp(this.af / 26, -0.22, 0.22), ff = grip * (0.5 - tr), fr = grip * (0.5 + tr);
        const af = Math.atan2(this.vl + a * this.r, sp) - this.steer * s, ar = Math.atan2(this.vl - a * this.r, sp), power = c.bias < 0.3 && !c.bus ? clamp(Math.abs(drive) / (fr * 1.15 + 1), 0, 0.72) : 0;
        const rg = inp.hand ? 0.42 : Math.sqrt(1 - power * power), Ff = -ff * Math.tanh(Cs * af), Fr = -fr * rg * Math.tanh((Cs + 1.5) * ar), I = c.mass * a * a * (c.bus ? 1.1 : 1.28);
        this.vl += ((Ff * Math.cos(this.steer) + Fr) / c.mass - this.vf * this.r) * dt; this.r += ((a * Ff * Math.cos(this.steer) - a * Fr) / I) * dt - this.r * dt * 0.35; this.vf -= Math.min(Math.abs(Ff * Math.sin(this.steer)) / c.mass * dt, sp) * s * 0.6;
        this.slip = clamp(Math.max(Math.abs(af), Math.abs(ar)) * 5 - 0.6, 0, 1); if (inp.hand && sp > 5) this.slip = Math.max(this.slip, 0.7);
      }
    } else this.r *= 1 - dt * 0.3;
    this.h += this.r * dt; const ox = this.x, oz = this.z, oy = this.y; this.x += (fx * this.vf + fz * this.vl) * dt; this.z += (fz * this.vf - fx * this.vl) * dt;
    const b = this.g.w.bounds; if (this.x < b[0] + 25 || this.x > b[2] - 25 || this.z < b[1] + 25 || this.z > b[3] - 25) { this.x = clamp(this.x, b[0] + 25, b[2] - 25); this.z = clamp(this.z, b[1] + 25, b[3] - 25); this.vf *= 0.9; this.edge = 1; }
    // guard rails: a deck can only be left where the ground meets it
    if (!this.air && this.g.onDeck(ox, oz, oy, 0) && !this.g.onDeck(this.x, this.z, this.y, 1) && terrain(this.g.w, this.x, this.z) < oy - 1) { this.impact = Math.max(this.impact, Math.abs(this.vl) + Math.abs(this.vf) * 0.15); this.x = ox; this.z = oz; const e = this.rail(ox, oz, oy); if (e) { let vx = fx * this.vf + fz * this.vl, vz = fz * this.vf - fx * this.vl; const n = vx * e[0] + vz * e[1]; vx = e[0] * n * 0.985; vz = e[1] * n * 0.985; this.x += vx * dt - e[2] * 0.02; this.z += vz * dt - e[3] * 0.02; this.vf = vx * fx + vz * fz; this.vl = vx * fz - vz * fx; let d = Math.atan2(e[0] * Math.sign(n || 1), e[1] * Math.sign(n || 1)) - this.h; d = Math.atan2(Math.sin(d), Math.cos(d)); this.h += d * Math.min(1, dt * 6); this.r *= 0.8; } else { this.vf *= -0.2; this.vl = 0; } }
    const t = this.g.height(this.x, this.z, this.y); this.vy -= G * dt; this.y += this.vy * dt; const was = this.air;
    if (this.y <= t + (was ? 0 : 0.1 + sp * 0.002)) { if (was && this.vy < -3) this.impact = Math.max(this.impact, -this.vy * 0.7); const v = clamp((t - oy) / dt, -30, 14); this.vy = was ? Math.max(0, -this.vy * 0.08) : v * 0.35 + this.vy * 0.65; if (!was) this.vy = clamp(this.vy, v - 3, v + 0.3); this.y = t; this.air = false; } else this.air = true;
    const rad = c.W * 0.5, reach = c.L / 2 - rad, m = Math.max(2, Math.ceil((reach * 2) / (rad * 1.7)) + 1); for (let i = 0; i < m; i++) { const o = -reach + (2 * reach * i) / (m - 1), hx = this.x + Math.sin(this.h) * o, hz = this.z + Math.cos(this.h) * o, k = this.g.hit(hx, hz, rad, this.y); if (k) this.bump(k[0], k[1], k[2], o, 0.22); }
  }
  rail(x, z, y) { let b = null, bd = 1e9; for (const s of this.g.decks.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []) { const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1), px = x - s.ax - s.dx * t, pz = z - s.az - s.dz * t, d = Math.hypot(px, pz); if (Math.abs(s.ha + (s.hb - s.ha) * t - y) < 2 && d < bd) { const l = Math.sqrt(s.l2); bd = d; b = [s.dx / l, s.dz / l, px / (d || 1), pz / (d || 1)]; } } return b; }
  bump(nx, nz, depth, arm, rest) {
    this.x += nx * depth; this.z += nz * depth; const fx = Math.sin(this.h), fz = Math.cos(this.h); let vx = fx * this.vf + fz * this.vl, vz = fz * this.vf - fx * this.vl; const n = vx * nx + vz * nz; if (n >= 0) return 0;
    vx -= nx * n * (1 + rest); vz -= nz * n * (1 + rest); const f = 0.97; vx *= f; vz *= f; this.vf = vx * fx + vz * fz; this.vl = vx * fz - vz * fx; this.r += clamp((-n * arm * (fz * nx - fx * nz)) / (this.spec.wb * 5), -1.6, 1.6); this.impact = Math.max(this.impact, -n); return -n;
  }
  pose(dt) {
    const c = this.spec, fx = Math.sin(this.h), fz = Math.cos(this.h), a = c.wb / 2, b = c.W / 2, H = (o, s) => { const x = this.x + fx * o + fz * s, z = this.z + fz * o - fx * s, h = this.g.height(x, z, this.y); return Math.abs(h - this.y) > 1.3 ? this.y : h; };
    if (!this.air) { const fl = H(a, b), fr = H(a, -b), rl = H(-a, b), rr = H(-a, -b), p = Math.atan2((fl + fr - rl - rr) / 2, c.wb), q = Math.atan2((fl + rl - fr - rr) / 2, c.W), k = 1 - Math.exp(-dt * 14); this.pitch += (p - this.pitch) * k; this.roll += (q - this.roll) * k; } else this.pitch += (-0.12 - this.pitch) * dt * 0.5;
    const s = 1 - Math.exp(-dt * 7), soft = c.roof > 1.7 ? 1.5 : c.roof < 1.3 ? 0.5 : 1; this.sq += (clamp(this.af * 0.0065 * soft, -0.07, 0.05) - this.sq) * s; this.lean += (clamp(this.vf * this.r * 0.0065 * soft, -0.09, 0.09) - this.lean) * s; this.spin += (this.vf / c.r) * dt;
    const v = Math.abs(this.vf), top = c.top * 1.02; let g = 1; const at = (i) => top * (i / c.gears) ** 1.25; while (g < c.gears && v > at(g) * (g < this.gear ? 0.8 : 0.96)) g++; this.gear = g; const lo = g > 1 ? at(g - 1) * 0.55 : 0; this.rpm += (clamp(0.16 + 0.84 * ((v - lo) / (at(g) - lo)), 0.14, 1) - this.rpm) * Math.min(1, dt * 9);
  }
}
