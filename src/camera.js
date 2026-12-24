/** Cameras for driving, walking and the menu. */
import * as THREE from 'three';
import { terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const CAR_VIEWS = ['Chase camera', 'Bumper camera', 'High camera', 'Overhead camera'], FOOT_VIEWS = ['Third person', 'First person'];

export class Cameras {
  constructor(cam, ground) { this.cam = cam; this.ground = ground; this.car = 0; this.foot = 0; this.a = 0; this.p = 0; this.hold = 0; this.yaw = 0; this.tilt = 0.12; this.rest = 0; this.dist = 3.4; this.pos = new THREE.Vector3(); this.want = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.pivot = new THREE.Vector3(); this.menu = 0.6; this.lift = 0; }
  next(driving) { if (driving) { this.car = (this.car + 1) % CAR_VIEWS.length; return CAR_VIEWS[this.car]; } this.foot = (this.foot + 1) % FOOT_VIEWS.length; return FOOT_VIEWS[this.foot]; }
  /** Mouse or stick movement in pixels. */
  turn(dx, dy, driving) { if (driving) { this.a -= dx * 0.006; this.p = clamp(this.p + dy * 0.004, -0.25, 1); this.hold = 1.6; } else { this.yaw = wrap(this.yaw - dx * 0.0032); this.tilt = clamp(this.tilt + dy * 0.0026, -1.1, 1.25); this.rest = 2.5; } }
  /** Jump straight behind whoever was just moved. */
  reset(b, driving) { this.a = this.p = 0; this.yaw = b.h; this.tilt = 0.12; const d = driving ? 8 : 3.4; this.dist = 3.4; this.pos.set(b.x - Math.sin(b.h) * d, b.y + (driving ? 4 : 1.8), b.z - Math.cos(b.h) * d); this.pivot.set(b.x, b.y + 1.5, b.z); }
  fov(v, dt) { const c = this.cam; if (Math.abs(c.fov - v) > 0.05) { c.fov += (v - c.fov) * Math.min(1, dt * 5); c.updateProjectionMatrix(); } }
  orbitMenu(dt, b, size) { this.menu += dt * 0.05; const c = this.cam, r = size, x = b.x + Math.sin(this.menu) * r, z = b.z + Math.cos(this.menu) * r; c.position.set(x, Math.max(b.y + r * 0.27, this.ground.height(x, z, 1e4) + 1.5), z); c.lookAt(b.x, b.y + 1, b.z); this.pos.copy(c.position); c.fov = 48; c.updateProjectionMatrix(); }
  drive(dt, sim, dragging) {
    const cam = this.cam, c = sim.spec, h = sim.h, fx = Math.sin(h), fz = Math.cos(h), big = c.L / 4.4, sp = Math.min(1, sim.speed / 45); let fov = 62 + sp * 13; if ((this.hold -= dt) < 0 && !dragging) { const k = Math.min(1, dt * 4); this.a += wrap(-this.a) * k; this.p -= this.p * k; }
    if (this.car === 1) { const y = sim.y + c.belt + (c.bus ? 0.9 : 0.18), o = c.bus ? c.L / 2 + 0.1 : c.g[3] + 0.45, a = h + this.a; cam.position.set(sim.x + fx * o, y + Math.sin(sim.pitch) * o, sim.z + fz * o); cam.lookAt(cam.position.x + Math.sin(a) * 10, cam.position.y + Math.sin(sim.pitch) * 9 - this.p * 6, cam.position.z + Math.cos(a) * 10); cam.rotateZ(sim.roll * 0.7); fov += 6; }
    else if (this.car === 3) { cam.position.set(sim.x, sim.y + 95 + sp * 60, sim.z + 0.1); cam.up.set(0, 0, -1); cam.lookAt(sim.x + fx * 12, sim.y, sim.z + fz * 12); cam.up.set(0, 1, 0); fov = 50; }
    else {
      const hi = this.car === 2, dist = (hi ? 14 : 6.1) * Math.max(0.95, big) + sp * 1.8, H = (hi ? 7 : 2.3) * (c.bus ? 1.75 : Math.max(1, c.roof / 1.45)), vd = Math.atan2(fx * sim.vf + fz * sim.vl, fz * sim.vf - fx * sim.vl), a = h + (sim.vf > 6 ? wrap(vd - h) * 0.45 : 0) + this.a, P = this.pos, W = this.want.set(sim.x - Math.sin(a) * dist, sim.y + H + this.p * dist * 0.8 - Math.sin(sim.pitch) * dist * 0.7, sim.z - Math.cos(a) * dist), k = 1 - Math.exp(-dt * (6 + sim.speed * 0.9));
      P.x += (W.x - P.x) * k; P.z += (W.z - P.z) * k; P.y += (W.y - P.y) * (1 - Math.exp(-dt * 7)); P.y = Math.max(P.y, this.ground.height(P.x, P.z, sim.y + 1) + 0.7); cam.position.copy(P); cam.lookAt(this.aim.set(sim.x + fx * 2.2, sim.y + c.roof * 0.72 + 0.25, sim.z + fz * 2.2));
    } this.fov(fov, dt);
  }
  /** Free distance from the shoulder outward before a wall, tree, car or the ground gets in the way. */
  clear(x, y, z, dx, dy, dz, max) { const g = this.ground; for (let d = 0.25; d <= max; d += 0.18) { const px = x + dx * d, py = y + dy * d, pz = z + dz * d; if (py < Math.max(g.height(px, pz, y - 1.4), terrain(g.w, px, pz)) + 0.22 || g.hit(px, pz, 0.24, py - 0.6)) return Math.max(0.2, d - 0.22); } return max; }
  walk(dt, W, moving, locked) {
    const cam = this.cam, P = this.pivot; if ((this.rest -= dt) < 0 && moving && !locked) this.yaw += clamp(wrap(W.h - this.yaw), -1.4, 1.4) * Math.min(1, dt * 1.6);
    const k = 1 - Math.exp(-dt * 16), eye = 1.6 - W.wade * 0.45; P.x = W.x; P.z = W.z; P.y += (W.y + eye - P.y) * k; if (Math.abs(P.y - W.y - eye) > 2) P.y = W.y + eye; const cp = Math.cos(this.tilt), sp = Math.sin(this.tilt), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    if (this.foot === 1) { cam.position.set(P.x + sy * 0.09, P.y + 0.03, P.z + cy * 0.09); cam.lookAt(P.x + sy * cp * 10, P.y - sp * 10, P.z + cy * cp * 10); this.pos.copy(cam.position); this.fov(70, dt); return; }
    // Look over the right shoulder, sliding back to the middle when a wall is there.
    const s = Math.min(0.42, this.clear(P.x, P.y, P.z, -cy, 0, sy, 0.42)), ox = P.x - cy * s, oz = P.z + sy * s, far = 3.4 + W.speed * 0.12, back = (t) => this.clear(ox, P.y, oz, -sy * Math.cos(t), Math.sin(t), -cy * Math.cos(t), far);
    // Something low behind, such as a parked car: rise over it before closing in.
    let up = 0; if (back(this.tilt) < 2.2) for (const u of [0.3, 0.55, 0.8]) if (this.tilt + u < 1.3 && back(this.tilt + u) > 2.6) { up = u; break; } this.lift += (up - this.lift) * Math.min(1, dt * 6); const T = this.tilt + this.lift, ct = Math.cos(T), st = Math.sin(T), d = back(T);
    this.dist = d < this.dist ? d : this.dist + (d - this.dist) * Math.min(1, dt * 5); cam.position.set(ox - sy * ct * this.dist, P.y + st * this.dist, oz - cy * ct * this.dist); cam.lookAt(ox + sy * ct * 6, P.y - st * 6, oz + cy * ct * 6); this.pos.copy(cam.position); this.fov(60 + W.speed * 0.9, dt);
  }
}
