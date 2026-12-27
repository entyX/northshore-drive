/** A folding bike rack on the back of any car: ride or push a bike of any kind up to it, load it, and drive it to the hills. */
import * as THREE from 'three';
export const ROOM = 3;
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), hyp = Math.hypot;
/** The point behind the bumper, `out` metres back. */
export function behind(v, out = 0.9) { const s = v.sim, d = v.spec.L / 2 + out; return [s.x - Math.sin(s.h) * d, s.z - Math.cos(s.h) * d]; }

export class Rack {
  constructor({ player, fleet, cycles, scene, say = () => {}, on = {} }) { Object.assign(this, { player, fleet, cycles, scene, say, on }); this.cars = new Set(); this.free = new Set(); }
  bikes(v) { return v.bikes || []; }
  /** The car whose back is within reach of (x, z). */
  near(x, z, y, full = false, r = 1.9) { let best = null, bd = r; for (const v of this.fleet.list) { if (v.locked || v.spec.bus || v.sim.speed > 0.6 || Math.abs(v.sim.y - y) > 1.6 || Math.abs(v.sim.roll || 0) > 0.6 || v.wear?.char) continue; if (full ? !this.bikes(v).length : this.bikes(v).length >= ROOM) continue; const [bx, bz] = behind(v, 0.5 + this.bikes(v).length * 0.2), d = hyp(bx - x, bz - z); if (d < bd) { bd = d; best = v; } } return best; }
  /** While riding slowly up to a car: what E would do. */
  riding() { const P = this.player; if (!P.riding || P.ride.craft || P.ride.sim.speed > 3 || P.ride.sim.air) return null; const s = P.ride.sim, v = this.near(s.x, s.z, s.y); return v && { v, q: P.ride }; }
  prompt() { const t = this.riding(); return t ? { key: 'E', text: `Put the ${this.cycles.title(t.q)} on the ${t.v.name}`, sub: `${this.bikes(t.v).length} of ${ROOM} on the rack` } : null; }
  /** E on a bike. True when it went onto a rack. */
  press() {
    const t = this.riding(); if (!t) return false; const P = this.player, s = t.q.sim; if (s.speed > 0.1) s.vf = 0; if (P.dismount()) { const [x, z] = behind(t.v, 1.9); this.cycles.park(t.q); P.ride = null; P.walker.place(x, z, t.v.sim.h, t.v.sim.y); P.set('walking'); } this.load(t.v, t.q); return true;
  }
  load(v, q) { this.cycles.still(q); (v.bikes ||= []).push(q); q.carried = v; q.rider = null; this.cars.add(v); this.frame(v); this.on.load?.(v, q); this.say(`On the rack: ${this.bikes(v).length} of ${ROOM}`); }
  /** What E does on foot behind a car, for interact.js. */
  offer(W) {
    const full = this.near(W.x, W.z, W.y, true); if (full) { const q = full.bikes[full.bikes.length - 1]; return { d: 0.15, text: `Take the ${this.cycles.title(q)} off the rack`, sub: full.name, run: () => this.unload(full) }; }
    const v = this.near(W.x, W.z, W.y); if (!v) return null; const [bx, bz] = behind(v); const q = this.cycles.rides.find((r) => !r.rider && !r.carried && !(r.slot?.shop && !r.slot.paid) && hyp(r.x - bx, r.z - bz) < 3 && Math.abs(r.y - W.y) < 1.4); return q ? { d: 0.15, text: `Put the ${this.cycles.title(q)} on the rack`, sub: v.name, run: () => this.load(v, q) } : null;
  }
  /** Down from the rack and straight onto it. */
  unload(v) { const q = v.bikes.pop(), [x, z] = behind(v, 1.5 + v.bikes.length * 0.2); q.carried = null; q.q = null; Object.assign(q, { x, z, y: this.cycles.ground.height(x, z, v.sim.y + 0.3), h: v.sim.h + Math.PI / 2, tilt: 0.1, roll: undefined, pitch: 0, age: 0, kept: true }); this.cycles.pose(q); if (!v.bikes.length) this.strip(v); this.player.mount({ ride: q, kind: q.kind }); this.on.unload?.(v, q); }
  /** Off they go in a bad crash. */
  shed(v, dv) { if (!v.bikes?.length || dv < 11) return; const s = v.sim, f = Math.sin(s.h), g = Math.cos(s.h); for (const q of v.bikes) { q.carried = null; q.q = null; q.sim.place(q.x, q.z, q.h, q.y); q.sim.y = q.y; this.cycles.spill(q, [f * s.vf * 0.6, 2 + Math.random(), g * s.vf * 0.6]); } v.bikes = []; this.strip(v); }
  strip(v) { this.cars.delete(v); if (v.rack) { this.scene?.remove(v.rack); v.rack.traverse((o) => o.geometry?.dispose()); v.rack = null; } }
  frame(v) {
    if (v.rack || !this.scene) return; const g = v.rack = new THREE.Group(), m = this.mat ||= new THREE.MeshStandardMaterial({ color: '#22262a', roughness: 0.5, metalness: 0.5 }), box = (w, h, d, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; g.add(q); };
    box(0.08, 0.08, 0.95, 0, 0.5, -0.4); box(0.07, 0.75, 0.07, 0, 0.86, -0.12); for (let i = 0; i < ROOM; i++) for (const x of [-0.56, 0.56]) box(0.3, 0.05, 0.12, x, 0.52, -0.3 - i * 0.24); for (let i = 0; i < ROOM; i++) box(1.35, 0.03, 0.05, 0, 0.49, -0.3 - i * 0.24); this.scene.add(g);
  }
  /** Every frame, after the cars have moved. */
  update() {
    for (const v of this.cars) {
      if (!this.fleet.list.includes(v)) { for (const q of v.bikes || []) { q.carried = null; this.cycles.back(q); } v.bikes = []; this.strip(v); continue; }
      const s = v.sim, back = -v.spec.L / 2; Q.setFromEuler(E.set(-s.pitch, s.h, -s.roll)); if (v.rack) { P.set(0, s.heave || 0, back).applyQuaternion(Q); v.rack.position.set(s.x + P.x, s.y + P.y, s.z + P.z); v.rack.quaternion.copy(Q); v.rack.visible = v.vis?.root.visible !== false; }
      v.bikes.forEach((q, i) => { const side = i % 2 ? -1 : 1; P.set(0, 0.55 + (s.heave || 0), back - 0.3 - i * 0.24).applyQuaternion(Q); q.x = s.x + P.x; q.y = s.y + P.y; q.z = s.z + P.z; q.h = s.h + side * Math.PI / 2; q.q = T.setFromAxisAngle(Y, side * Math.PI / 2).premultiply(Q).toArray(); q.age = 0; this.cycles.pose(q); if (q.model) q.model.root.visible = v.vis?.root.visible !== false; });
    }
  }
}
