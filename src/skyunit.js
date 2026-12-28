/** Helicopters over a five-star chase: one from the police, two from the National Guard. They circle, keep the player in sight and shoot from the door. */
import { Gun } from './arms.js';
const hyp = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class SkyUnits {
  /** on: { shot(shot), say(text) } */
  constructor({ ground, on = {}, random = Math.random }) { this.g = ground; this.on = on; this.random = random; this.list = []; this.n = 0; }
  clear() { this.list = []; }
  get eyes() { return this.list.filter((q) => !q.leaving && q.near < 170); }
  /** Setting down at q.land { x, z, y, t } for a while, then up again. True while it is busy with that. */
  settle(q, dt) { const L = q.land; L.t -= dt; if (L.t < 0) { q.land = null; return false; } const dx = L.x - q.x, dz = L.z - q.z, d = hyp(dx, dz), sp = Math.min(30, d * 0.6); q.vx = d > 0.5 ? (dx / d) * sp : 0; q.vz = d > 0.5 ? (dz / d) * sp : 0; q.x += q.vx * dt; q.z += q.vz * dt; const want = d < 12 ? L.y + 0.2 : L.y + 25; q.y += clamp(want - q.y, -9 * dt, 9 * dt); q.pitch *= 0.9; q.roll *= 0.9; return true; }
  /** tier: 0 none, 1 SWAT, 2 National Guard. */
  update(dt, tier, p, seen, last) {
    const want = tier === 2 ? 2 : tier === 1 ? 1 : 0; for (const q of this.list) if (!want || q.guard !== (tier === 2)) q.leaving = true;
    const here = this.list.filter((q) => !q.leaving); if (p && here.length < want && (this.next = (this.next ?? 4) - dt) < 0) { this.next = 9; const a = this.random() * 6.283, x = p.x + Math.sin(a) * 650, z = p.z + Math.cos(a) * 650; this.list.push({ id: ++this.n, x, z, y: this.g.height(x, z, 1e4) + 80, h: a + Math.PI, pitch: 0, roll: 0, vx: 0, vz: 0, vy: 0, rev: 1, phaseNow: 0, sky: true, guard: tier === 2, big: tier === 2, paint: tier === 2 ? '#4c5238' : '#15181c', turn: this.n % 2 ? 1 : -1, t: 0, near: 650, gun: new Gun(tier === 2 ? 'door' : 'sniper', this.random) }); this.on.say?.(tier === 2 ? 'Guard helicopter on its way' : 'Air support on its way'); }
    for (const q of this.list) {
      q.t += dt; q.phaseNow = (q.phaseNow + dt * 34) % 6.2832; if (q.land && this.settle(q, dt)) continue; const T = q.leaving ? { x: q.x + Math.sin(q.h) * 400, z: q.z + Math.cos(q.h) * 400, speed: 0, y: p?.y || 0 } : seen ? p : last || p; if (!T) continue; const dx = T.x - q.x, dz = T.z - q.z, d = hyp(dx, dz) || 1, R = (seen ? 42 : 60) + (q.id % 2) * 16; q.near = hyp((p?.x ?? T.x) - q.x, (p?.z ?? T.z) - q.z);
      const ux = dx / d, uz = dz / d, out = clamp((d - R) * 0.5, -14, 52), round = q.leaving || d > R * 2.4 ? 0 : 13, tv = T.speed || 0, th = T.h || 0, gx = ux * out - uz * round * q.turn + (seen && d < 220 ? Math.sin(th) * tv : 0), gz = uz * out + ux * round * q.turn + (seen && d < 220 ? Math.cos(th) * tv : 0), k = Math.min(1, dt * 0.9), ax = (gx - q.vx) * k, az = (gz - q.vz) * k; q.vx += ax; q.vz += az; const x = q.x + q.vx * dt, z = q.z + q.vz * dt, b = this.g.w?.bounds; q.x = b ? clamp(x, b[0], b[2]) : x; q.z = b ? clamp(z, b[1], b[3]) : z;
      const floor = Math.max(this.g.height(q.x, q.z, 1e4), this.g.height(q.x + q.vx * 1.5, q.z + q.vz * 1.5, 1e4)), alt = Math.max(floor + (q.leaving ? 90 : 34) + (q.id % 2) * 9, (p && !q.leaving ? p.y : -1e9) + 24); q.vy += (clamp((alt - q.y) * 0.6, -9, 16) - q.vy) * Math.min(1, dt * 1.6); q.y += q.vy * dt; if (q.y < floor + 14) q.y = floor + 14; // roofs and trees are well below that
      const sp = hyp(q.vx, q.vz), face = !q.leaving && seen && d < 120 ? Math.atan2(ux, uz) + q.turn * 1.25 : Math.atan2(q.vx, q.vz); q.h += clamp(wrap(face - q.h), -1.3 * dt, 1.3 * dt); const f = Math.sin(q.h), g = Math.cos(q.h), fw = q.vx * f + q.vz * g, lt = q.vx * g - q.vz * f, e = Math.min(1, dt * 2); q.pitch += (clamp(-fw * 0.007 , -0.32, 0.2) - q.pitch) * e; q.roll += (clamp(-lt * 0.012, -0.35, 0.35) - q.roll) * e; if (sp < 0.01) q.roll *= 0.9;
      if (!q.leaving && seen && p) q.gun.update(dt, [q.x + ux * 1.4, q.y + 0.9, q.z + uz * 1.4], p, () => q.near < q.gun.A.reach, (s) => this.on.shot?.(s, q));
    } this.list = this.list.filter((q) => !(q.leaving && (q.near > 800 || q.t > 900)) && Number.isFinite(q.x + q.y + q.z));
  }
}
