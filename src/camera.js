/** Cameras for driving, walking and the menu. */
import * as THREE from 'three';
import { terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const CAR_VIEWS = ['Chase camera', 'Bumper camera', 'High camera', 'Overhead camera', 'Driver\'s seat'], ORDER = [0, 4, 1, 2, 3], FOOT_VIEWS = ['Third person', 'First person'];

/** Ways to see past something close behind, best first: [turn aside, look down more]. */
const PAST = [[0, 0], [0, 0.16], [0.35, 0], [-0.35, 0], [0.35, 0.16], [-0.35, 0.16], [0, 0.32], [0.7, 0.05], [-0.7, 0.05], [0.7, 0.25], [-0.7, 0.25], [1.1, 0.15], [-1.1, 0.15], [0, 0.45]];

export class Cameras {
  constructor(cam, ground) { this.cam = cam; this.ground = ground; this.car = 0; this.foot = 0; this.a = 0; this.p = 0; this.hold = 0; this.yaw = 0; this.tilt = 0.12; this.rest = 0; this.dist = 3.4; this.pos = new THREE.Vector3(); this.want = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.pivot = new THREE.Vector3(); this.menu = 0.6; this.sway = 0; this.lift = 0; this.swing = 0; this.past = PAST[0]; this.calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; }
  /** Where the walking camera looks: the wanted direction plus any turn to see past an obstacle. */
  get view() { return wrap(this.yaw + this.swing); }
  next(driving) { if (driving) { this.car = ORDER[(ORDER.indexOf(this.car) + 1) % ORDER.length]; return CAR_VIEWS[this.car]; } this.foot = (this.foot + 1) % FOOT_VIEWS.length; return FOOT_VIEWS[this.foot]; }
  /** Mouse or stick movement in pixels. */
  turn(dx, dy, driving) { if (driving) { this.a -= dx * 0.006; this.p = clamp(this.p + dy * 0.004, -0.25, 1); this.hold = 1.6; } else { this.yaw = wrap(this.yaw - dx * 0.0032); this.tilt = clamp(this.tilt + dy * 0.0026, -1.1, 1.25); this.rest = 2.5; } }
  /** Jump straight behind whoever was just moved. */
  reset(b, driving) { this.a = this.p = 0; this.lift = this.swing = 0; this.past = PAST[0]; this.yaw = b.h; this.tilt = 0.12; const d = driving ? 8 : 3.4; this.dist = 3.4; this.pos.set(b.x - Math.sin(b.h) * d, b.y + (driving ? 4 : 1.8), b.z - Math.cos(b.h) * d); this.pivot.set(b.x, b.y + 1.5, b.z); }
  /** A knock to the camera that dies away: metres. Left out for people who ask their system for less motion. */
  shake(m) { if (!this.calm) this.jolt = Math.min(0.35, Math.max(this.jolt || 0, m)); }
  tremble(dt) { const j = this.jolt; if (!(j > 0.0015)) return; const t = (this.beat = (this.beat || 0) + dt) * 40, c = this.cam; c.position.x += Math.sin(t * 1.1) * j; c.position.y += Math.sin(t * 1.37 + 1) * j; c.position.z += Math.cos(t * 0.93) * j; c.rotateZ(Math.sin(t * 0.8) * j * 0.25); this.jolt = j * Math.exp(-dt * 9); }
  fov(v, dt) { const c = this.cam; if (Math.abs(c.fov - v) > 0.05) { c.fov += (v - c.fov) * Math.min(1, dt * 5); c.updateProjectionMatrix(); } }
  /** Metres to the nearest tree trunk; crowns reach about 3 m out from it. */
  leaves(x, z) { let best = 99; const S = this.ground.solid, cx = Math.floor(x / 20), cz = Math.floor(z / 20); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of S.get(`${cx + a},${cz + b}`) || []) if (s[3] === 9) best = Math.min(best, Math.hypot(x - s[0], z - s[1])); return best; }
  /** Choose the most open side to show the player or their car from, with their front in view if possible. */
  frame(b, r) {
    this.face = false; let best = -1e9; for (let i = 0; i < 24; i++) {
      const a = b.h + (i * Math.PI) / 12, sx = Math.sin(a), sz = Math.cos(a), free = this.clear(b.x, b.y + 1.2, b.z, sx, 0.12, sz, r), behind = this.clear(b.x, b.y + 2, b.z, -sx, 0, -sz, 30); let leaf = 99; for (let d = r * 0.35; d <= r + 1; d += 1) leaf = Math.min(leaf, this.leaves(b.x + sx * d, b.z + sz * d)); let back = 0; for (let d = 4; d < 24; d += 4) back += Math.min(this.leaves(b.x - sx * d, b.z - sz * d), 6);
      const score = (free >= r ? 0 : (free - r) * 40) + Math.min(0, leaf - 5) * 12 + behind * 0.3 + back * 0.2 + Math.cos(a - b.h) * 8; if (score > best) { best = score; this.menu = a; }
    } this.sway = 0;
  }
  orbitMenu(dt, b, r) { const face = this.face; if (face) r = 1.6; this.sway += dt; const c = this.cam, a = this.menu + Math.sin(this.sway * 0.25) * 0.07, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; c.position.set(x, Math.max(b.y + (face ? 1.62 : 1.2 + r * 0.12), this.ground.height(x, z, b.y + 2) + 0.9), z); c.lookAt(b.x, b.y + (face ? 1.5 : 0.95), b.z); this.pos.copy(c.position); c.fov = 40; c.updateProjectionMatrix(); }
  drive(dt, sim, dragging, vis) {
    const seat = this.car === 4 && !!vis?.cabin, near = seat ? 0.07 : 0.25; if (this.cam.near !== near) { this.cam.near = near; this.cam.updateProjectionMatrix(); }
    const cam = this.cam, c = sim.spec, h = sim.h, fx = Math.sin(h), fz = Math.cos(h), big = (c.L + (c.haul ? (c.haul > 5 ? 13 : 5) : 0)) / 4.4, sp = Math.min(1, sim.speed / 45); let fov = 62 + sp * 13; if ((this.hold -= dt) < 0 && !dragging) { const k = Math.min(1, dt * 4); this.a += wrap(-this.a) * k; this.p -= this.p * k; }
    if (seat) { // eyes in the driver's head, looking a little into the turn
      vis.root.updateWorldMatrix(true, true); this.lookIn = (this.lookIn || 0) + (clamp(sim.steer * 0.35, -0.16, 0.16) - (this.lookIn || 0)) * Math.min(1, dt * 5); cam.position.set(...vis.cabin.eye).applyMatrix4(vis.body.matrixWorld); vis.body.getWorldQuaternion(cam.quaternion); cam.rotateY(Math.PI + this.a + this.lookIn); if (c.rider) cam.rotateZ(sim.lean * 0.5); cam.rotateX(-0.05 - this.p * 0.6); fov = 68 + sp * 6; }
    else if (this.car === 1) { const y = sim.y + c.belt + (c.bus ? 0.9 : 0.18), o = c.bus || c.box ? (c.mid || 0) + c.L / 2 + 0.1 : c.g[3] + 0.45, a = h + this.a; cam.position.set(sim.x + fx * o, y + Math.sin(sim.pitch) * o, sim.z + fz * o); cam.lookAt(cam.position.x + Math.sin(a) * 10, cam.position.y + Math.sin(sim.pitch) * 9 - this.p * 6, cam.position.z + Math.cos(a) * 10); cam.rotateZ(sim.roll * 0.7); fov += 6; }
    else if (this.car === 3) { cam.position.set(sim.x, sim.y + 95 + sp * 60, sim.z + 0.1); cam.up.set(0, 0, -1); cam.lookAt(sim.x + fx * 12, sim.y, sim.z + fz * 12); cam.up.set(0, 1, 0); fov = 50; }
    else {
      const hi = this.car === 2, dist = (hi ? 14 : c.rider ? 4.1 : 6.1) * Math.max(0.95, big) + sp * 1.8, H = (hi ? 7 : c.rider ? 1.95 : 2.3) * (c.bus ? 1.75 : c.rider ? 1 : Math.max(1, c.roof / 1.45)), vd = Math.atan2(fx * sim.vf + fz * sim.vl, fz * sim.vf - fx * sim.vl), a = h + (sim.vf > 6 ? wrap(vd - h) * 0.45 : 0) + this.a, P = this.pos, W = this.want.set(sim.x - Math.sin(a) * dist, sim.y + H + this.p * dist * 0.8 - Math.sin(sim.pitch) * dist * 0.7, sim.z - Math.cos(a) * dist), k = 1 - Math.exp(-dt * (6 + sim.speed * 0.9));
      P.x += (W.x - P.x) * k; P.z += (W.z - P.z) * k; P.y += (W.y - P.y) * (1 - Math.exp(-dt * 7)); P.y = Math.max(P.y, this.ground.height(P.x, P.z, sim.y + 1) + 0.7); cam.position.copy(P); cam.lookAt(this.aim.set(sim.x + fx * 2.2, sim.y + c.roof * 0.72 + 0.25, sim.z + fz * 2.2));
    } this.fov(fov, dt);
  }
  /** Free distance from the shoulder outward before a wall, tree, car or the ground gets in the way. */
  clear(x, y, z, dx, dy, dz, max) { const g = this.ground; for (let d = Math.min(0.2, max); ; d = Math.min(d + 0.18, max)) { const px = x + dx * d, py = y + dy * d, pz = z + dz * d; if (py < (g.flat ? 0 : Math.max(g.height(px, pz, y - 1.4), terrain(g.w, px, pz))) + 0.22 || g.hit(px, pz, 0.24, py - 0.45) || g.ceiling && py > g.ceiling(px, pz) - 0.3 && py < g.ceiling(px, pz) + 1) return Math.max(0, d - 0.22); if (d >= max) return max; } }
  walk(dt, W, moving, locked, bike = null) {
    const cam = this.cam, P = this.pivot; if ((this.rest -= dt) < (bike ? 1.3 : 0) && moving && !locked) this.yaw += clamp(wrap(W.h - this.yaw), -1.4, 1.4) * Math.min(1, dt * (bike ? 2.6 : 1.6));
    const k = 1 - Math.exp(-dt * 16), eye = 1.6 - W.wade * 0.45 - (W.swim || 0) * 0.4 + (bike?.eye || 0); P.x = W.x; P.z = W.z; P.y += (W.y + eye - P.y) * k; if (Math.abs(P.y - W.y - eye) > 2) P.y = W.y + eye; const cp = Math.cos(this.tilt), sp = Math.sin(this.tilt), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    if (this.foot === 1) { this.swing = 0; const on = bike ? 0.16 : 0.09; cam.position.set(P.x + (bike ? Math.sin(W.h) : sy) * on + (bike ? Math.cos(W.h) * bike.lean : 0) * 1.4, P.y + 0.03, P.z + (bike ? Math.cos(W.h) : cy) * on - (bike ? Math.sin(W.h) * bike.lean : 0) * 1.4); cam.lookAt(cam.position.x + sy * cp * 10, cam.position.y - sp * 10, cam.position.z + cy * cp * 10); if (bike) cam.rotateZ(bike.lean * 0.6); this.pos.copy(cam.position); this.fov(70, dt); return; }
    // Look over the right shoulder, sliding back to the middle when a wall is there.
    if (moving && Math.abs(this.swing) > 0.02) { this.yaw = this.view; this.swing = 0; this.past = PAST[0]; }
    const far = (W.fly ? 4.4 + Math.min(W.speed, 160) * 0.012 : 3.4 + W.speed * 0.12) + (bike ? 0.7 + (bike.far || 0) : 0), back = (turn, t) => { const v = this.yaw + turn, s = Math.sin(v), c = Math.cos(v), o = Math.min(0.42, this.clear(P.x, P.y, P.z, -c, 0, s, 0.42)); return this.clear(P.x - c * o, P.y, P.z + s * o, -s * Math.cos(t), Math.sin(t), -c * Math.cos(t), far); };
    // Something close behind, such as a parked car: turn a little aside or look down over it. Stay with a choice while it works.
    const near = this.ground.flat ? 0.6 : 1, fits = ([a, b]) => back(a, Math.min(1.25, this.tilt + b)); if (this.past !== PAST[0] || fits(PAST[0]) < 2.4 * near) { let best = -1; const now = this.past; if (now === PAST[0] || fits(now) < 2.2 * near || fits(PAST[0]) > 2.9 * near) for (const q of PAST) { const d = fits(q); if (d > best + 0.05) { best = d; this.past = q; } if (d >= 2.6 * near) break; } }
    const e = 1 - Math.exp(-dt * 7); this.swing += (this.past[0] - this.swing) * e; this.lift += (this.past[1] - this.lift) * e; const V = this.view, sv = Math.sin(V), cv = Math.cos(V), s = Math.min(0.42, this.clear(P.x, P.y, P.z, -cv, 0, sv, 0.42)), ox = P.x - cv * s, oz = P.z + sv * s, T = Math.min(1.25, this.tilt + this.lift), ct = Math.cos(T), st = Math.sin(T), d = Math.max(0.2, this.clear(ox, P.y, oz, -sv * ct, st, -cv * ct, far));
    this.dist = d < this.dist ? d : this.dist + (d - this.dist) * Math.min(1, dt * 5); cam.position.set(ox - sv * ct * this.dist, P.y + st * this.dist, oz - cv * ct * this.dist); cam.lookAt(ox + sv * ct * 6, P.y - st * 6, oz + cv * ct * 6); this.pos.copy(cam.position); if (bike) cam.rotateZ(bike.lean * 0.12); this.fov(60 + Math.min(14, W.speed * 0.9), dt);
  }
}
