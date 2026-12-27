/** Turn signals: the player's own, with their tick and the way they switch themselves off after the bend, and those of traffic. */
import * as THREE from 'three';
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), ONE = new THREE.Vector3(1, 1, 1), S = new THREE.Vector3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), BEAT = 0.72;
/** Lit half of the time, on first. */
export const lit = (t) => t % BEAT < BEAT * 0.52;
/** Where the four lamps of a car are, in car space: [x, y, z] for the left side. +x is left. */
export function lampsOf(c) { const y = c.sill + (c.hood - c.sill) * 0.74, x = c.W / 2 - 0.17; return c.bus || c.box ? [[x, y, c.L / 2 - 0.06], [x, y, -c.L / 2 - 0.02]] : [[x, y, c.L / 2 - 0.3], [x, c.sill + (c.deck - c.sill) * 0.78, -c.L / 2 + 0.16]]; }
/** Which way a car of the traffic is about to turn: 1 left, -1 right, 0 straight on. */
export function turning(c) { const a = c.legs?.[0], b = c.legs?.[1]; if (!a || !b || !(b.turn > 0.6) || a.len - c.s > 30) return 0; return b.turn === 3 ? 1 : b.side > 0 ? 1 : -1; }

export class Signals {
  /** on: { tick(on) for the sound } */
  constructor(scene, on = {}) {
    this.on = on; this.side = 0; this.t = 0; this.far = 0; if (!scene) return;
    const mk = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; scene.add(q); return q; }; this.bulbs = mk(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff9d12', toneMapped: false }), 120); this.glow = mk(new THREE.IcosahedronGeometry(0.15, 2), new THREE.MeshBasicMaterial({ color: '#ff7a00', toneMapped: false, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 120);
  }
  /** 1 left, -1 right; the same key again switches it off, 2 is both. */
  set(d) { this.side = this.side === d ? 0 : d; this.t = 0; this.bent = 0; this.h = undefined; this.shown = false; return this.side; }
  off() { this.side = 0; this.shown = false; }
  /** sim: the car being driven, or null. True when the arrow in the dashboard is lit. */
  drive(dt, sim) {
    if (!sim) { if (this.side !== 2) this.off(); return false; } if (!this.side) return false; this.t += dt; const now = lit(this.t); if (now !== this.shown) { this.shown = now; this.on.tick?.(now); } if (this.side === 2) return now;
    const turn = this.h === undefined ? 0 : wrap(sim.h - this.h); this.h = sim.h; if (sim.steer * this.side > 0.05 && turn * this.side > 0) this.bent += turn * this.side; else if (this.bent > 0.55 && sim.steer * this.side < 0.04) { this.off(); return false; } return now; // like the cam on a real steering column
  }
  lamps(s, c, side) { if (!this.bulbs) return; for (const k of side === 2 ? [1, -1] : [side]) for (const [x, y, z] of lampsOf(c)) { if (this.n >= 120) return; Q.setFromEuler(E.set(-(s.pitch ?? s.p ?? 0), s.h, -(s.roll || 0))); P.set(x * k, y, z).applyQuaternion(Q).add(S.set(s.x, s.y, s.z)); M.compose(P, Q, ONE); this.bulbs.setMatrixAt(this.n, M); this.glow.setMatrixAt(this.n++, M); } }
  /** own: { sim, spec } being driven; traffic: the Traffic; cam: where the picture is taken from. */
  draw(dt, own, traffic, cam) {
    if (!this.bulbs) return; this.n = 0; this.far += dt; if (own && this.side && this.shown) this.lamps(own.sim, own.spec, this.side);
    if (traffic) for (const c of traffic.list) { if (c.police || Math.abs(c.x - cam.x) > 90 || Math.abs(c.z - cam.z) > 90) continue; const d = turning(c); if (d && lit(this.far + c.id * 0.37)) this.lamps(c, traffic.kinds[c.kind].spec, d); }
    for (const m of [this.bulbs, this.glow]) { m.count = this.n; m.visible = this.n > 0; if (this.n) m.instanceMatrix.needsUpdate = true; }
  }
}
