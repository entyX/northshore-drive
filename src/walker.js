/** The player on foot: movement and collision only, no rendering. Runs in Node for tests. */
import { deckHeight, terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const WALK = 2.1, RUN = 5.8, RADIUS = 0.32;
const HOP = 4.3, G = 9.81, LATE = 0.11, EARLY = 0.14; // a jump still counts this long after leaving an edge, or this long before landing

/** Walls, trees and parked cars, then lamps, signs and signals: [nx, nz, depth] or null. */
export const touch = (g, x, z, r, y) => g.hit(x, z, r, y) || g.furniture?.hit(x, z, r, y) || null;

export class Walker {
  constructor(ground) { this.g = ground; this.spec = { L: 0.6, W: 0.6, mass: 80 }; this.x = this.y = this.z = this.h = 0; this.stop(); }
  stop() { this.vx = this.vz = this.vy = 0; this.air = false; this.wade = 0; this.swim = 0; this.landed = 0; this.off = 9; this.want = 9; this.held = false; this.jolt = 0; this.grade = 0; }
  /** Always inside the map, because outside it no step is allowed. */
  place(x, z, h = this.h, y) { this.stop(); const b = this.g.w.bounds; this.x = x = clamp(x, b[0] + 5.5, b[2] - 5.5); this.z = z = clamp(z, b[1] + 5.5, b[3] - 5.5); this.h = h; this.y = this.g.height(x, z, y ?? terrain(this.g.w, x, z)); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** mx, mz: wanted direction in the world, length 0 to 1. */
  step(dt, { mx = 0, mz = 0, run = false, jump = false }) {
    const wet = !this.air && this.g.kind(this.x, this.z, this.y) === 3, deep = wet ? this.g.waters?.depth(this.x, this.z) ?? 0.9 : 0; this.wade += ((wet ? clamp(deep / 0.9, 0.2, 1) : 0) - this.wade) * Math.min(1, dt * 5); this.swim += ((deep > 1.25 ? 1 : 0) - this.swim) * Math.min(1, dt * 4); if (this.swim > 0.5) { jump = false; const q = this.g.waters.flow(this.x, this.z); if (this.open(this.x + q[0] * dt, this.z + q[1] * dt)) { this.x += q[0] * dt; this.z += q[1] * dt; } }
    const l = Math.hypot(mx, mz), k = l > 1 ? 1 / l : 1, grip = this.g.grip ?? 1, soft = !this.air && this.g.kind(this.x, this.z, this.y) === 0, hill = this.slope(dt, mx, mz, l); this.jolt = Math.max(0, this.jolt - dt * 2.4);
    // Legs push with a limited force: walking starts at once, a run builds up, and snow gives less to push against.
    if (this.pep > 0) this.pep -= dt; const top = (run ? RUN : WALK) * (this.pep > 0 ? 1.12 : 1) * (1 - this.wade * 0.6) * hill * (1 - this.jolt * 0.6) * (soft ? 0.96 : 1), tx = mx * k * top - this.vx, tz = mz * k * top - this.vz, off = Math.hypot(tx, tz), fast = this.speed, hold = this.air ? 3.2 : (l < 0.05 ? 17 : 21 - Math.min(9, fast * 1.7)) * grip * grip * (1 - this.wade * 0.5), step = Math.min(off, Math.max(hold * dt, off * (1 - Math.exp(-dt * (this.air ? 0.4 : 5 * grip * grip))))); if (off > 1e-6) { this.vx += (tx / off) * step; this.vz += (tz / off) * step; }
    if (l > 0.05) this.h += wrap(Math.atan2(mx, mz) - this.h) * Math.min(1, dt * (this.air ? 3 : 13 - Math.min(5, fast))); this.landed = 0;
    this.off = this.air ? this.off + dt : 0; this.want = jump && !this.held ? 0 : this.want + dt; this.held = jump; if (this.want < EARLY && (!this.air || this.off < LATE && this.vy <= 0)) { this.vy = HOP * (1 - this.wade * 0.5); this.air = true; this.off = this.want = 9; }
    const n = Math.max(1, Math.ceil((this.speed * dt) / 0.12), Math.ceil(dt * 60)); for (let i = 0; i < n; i++) this.move(dt / n);
  }
  /** Uphill is slower and downhill a little faster; returns the factor for the top speed. */
  slope(dt, mx, mz, l) { let up = 0; if (!this.air && l > 0.05) { const x = mx / l, z = mz / l; up = clamp((this.g.height(this.x + x * 0.7, this.z + z * 0.7, this.y) - this.g.height(this.x - x * 0.7, this.z - z * 0.7, this.y)) / 1.4, -0.7, 0.7); } this.grade += (up - this.grade) * Math.min(1, dt * 8); return this.grade > 0 ? 1 - this.grade * 0.75 : 1 + Math.min(0.12, -this.grade * 0.3); }
  /** Railings, cliffs and the edge of the map stop a walker; a normal step or slope does not. */
  open(x, z) {
    const g = this.g, b = g.w.bounds; if (x < b[0] + 5 || x > b[2] - 5 || z < b[1] + 5 || z > b[3] - 5) return false;
    if (deckHeight(g.decks, this.x, this.z, this.y + 1.1) > this.y - 1.1 && !g.onDeck(x, z, this.y, 0) && terrain(g.w, x, z) < this.y - 1) return false; // roofs have no railing
    // Judge steepness over half a metre, so a kerb or a short ledge is a step and only a real bank is a wall.
    const d = Math.hypot(x - this.x, z - this.z); if (this.air || d < 1e-5 || g.onDeck(x, z, this.y, 0)) return true;
    const k = 0.5 / d; if (g.height(this.x + (x - this.x) * k, this.z + (z - this.z) * k, this.y) - this.y < 0.65) return true;
    // Some bridge paths run into ground that covers their deck. The path is real, so it stays walkable.
    const deck = deckHeight(g.decks, x, z, 1e4); return deck > -1e4 && deck < terrain(g.w, x, z);
  }
  move(dt) {
    let x = this.x + this.vx * dt, z = this.z + this.vz * dt;
    if (!this.open(x, z)) { if (this.open(x, this.z)) { z = this.z; this.vz = 0; } else if (this.open(this.x, z)) { x = this.x; this.vx = 0; } else { x = this.x; z = this.z; this.vx = this.vz = 0; } }
    let blocked = null; for (let i = 0; i < 4; i++) { const k = touch(this.g, x, z, RADIUS, this.y); blocked = k; if (!k) break; x += k[0] * (k[2] + 0.001); z += k[1] * (k[2] + 0.001); const v = this.vx * k[0] + this.vz * k[1]; if (v < 0) { this.vx -= k[0] * v; this.vz -= k[1] * v; } }
    if (blocked || !this.open(x, z)) { x = this.x; z = this.z; this.vx = this.vz = 0; } this.x = x; this.z = z;
    const t = this.g.height(x, z, this.y); if (this.air) { this.vy -= G * (this.vy < 0 ? 1.12 : this.held ? 1 : 1.25) * dt; this.y += this.vy * dt; if (this.y <= t && this.vy <= 0) { this.landed = -this.vy; this.y = t; this.vy = 0; this.air = false; if (this.landed > 5) { const j = Math.min(1, (this.landed - 5) / 6); this.jolt = j; this.vx *= 1 - j * 0.7; this.vz *= 1 - j * 0.7; } } }
    else if (this.y > t + 0.45) { this.air = true; this.vy = 0; this.off = 0; } else this.y += clamp(t - this.y, -5 * dt, 5 * dt);
  }
  /** Traffic calls this on contact. The walker is moved aside and never hurt. */
  bump(nx, nz, depth) { const x = this.x + nx * depth, z = this.z + nz * depth; if (!touch(this.g, x, z, RADIUS, this.y)) { this.x = x; this.z = z; } return 0; }
}
