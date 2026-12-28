/**
 * Joins the game to the physics world: every frame it tells Jolt where cars and people are and how they move, lets it
 * work out what touches what, and passes the outcome back.
 *
 * A car is held here in one of three ways. `drive`: a driving model moves it and contacts only correct it. `lane`: traffic on
 * its rails, until something hits it. `free`: nobody is driving, so it slides, spins and rolls over like any other body.
 * A hard enough blow frees any car; one that lands on its wheels goes back to its driver.
 */
import * as THREE from 'three';
import { Rigid, LAYER } from './rigid.js';
import { Falls } from './falls.js';
import { Bits } from './bits.js';
import { Crumple } from './crumple.js';
import { ready } from './vehicles.js';
import { harmOf } from './vitals.js';
import { stallKey } from './cars.js';
import { terrain } from './data.js';
import { overlap, shove } from './net.js';
const NEAR = 60, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;
const FREE = 6.5, TIP = 2.4, BUMP = 0.9; // change of speed that throws a car, roll that tips it, and what takes traffic off its lane, m/s and rad/s
const qa = new THREE.Quaternion(), ea = new THREE.Euler(0, 0, 0, 'YXZ'), va = new THREE.Vector3(), vb = new THREE.Vector3(), mb = new THREE.Matrix4();
/** The turn of a car: heading, then nose up, then lean, as fleet.pose draws it. */
export function carTurn(h, pitch, roll) { return qa.setFromEuler(ea.set(-pitch, h, -roll)).toArray(); }

/** Body, cabin and four wheels, with the origin on the ground under the middle, like the drawn car. */
export function carShape(R, c) {
  if (c.class === 'moto') { const flat = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; return R.weighted([[R.box(0.15, 0.27, c.wb * 0.42, 0.05), 0, 0.62, -0.05], [R.box(0.36, 0.04, 0.05, 0.02), 0, Math.min(1.1, c.roof - 0.2), c.wb * 0.25], ...[1, -1].map((z) => [R.cylinder(0.08, c.r), 0, c.r, (z * c.wb) / 2, flat])], 0.45, `moto${c.scan}${c.L}`); }
  if (c.tow?.[0] === 'fifth') { const y = c.belt, side = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; return R.weighted([[R.box(c.W / 2, (c.roof - 0.7) / 2, c.L / 2 - 1.45, 0.08), 0, (c.roof + 0.7) / 2, -1.45], [R.box(c.W / 2, Math.max(0.12, (c.roof - y) / 2 - 0.05), 1.5, 0.08), 0, (c.roof + y) / 2 + 0.05, c.L / 2 - 1.52], ...[1, -1].flatMap((x) => [[R.cylinder(0.2, c.r), x * (c.W / 2 - 0.25), c.r, -c.tow[2], side], [R.box(0.06, 0.35, 0.06), x * 0.8, 0.36, c.L / 2 - 3.2]])], 1.1, `trailer${c.id}`); } // open under its nose, on its legs
  const low = clamp(c.sill || 0.28, 0.2, 0.5), top = Math.max(c.belt, low + 0.3), g = c.g || [-c.L * 0.3, -c.L * 0.2, c.L * 0.1, c.L * 0.2], parts = [], tall = c.bus || c.box, m = c.mid || 0, cab0 = tall ? m - c.L / 2 + 0.05 : (g[0] + g[1]) / 2, cab1 = tall ? m + c.L / 2 - 0.05 : (g[2] + g[3]) / 2, side = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  parts.push([R.box(c.W / 2, (top - low) / 2, c.L / 2, 0.08), 0, (top + low) / 2, m]); if (cab1 - cab0 > 0.4 && c.roof > top + 0.1) parts.push([R.box(c.W * 0.4, (c.roof - top) / 2, (cab1 - cab0) / 2, 0.08), 0, (c.roof + top) / 2, (cab0 + cab1) / 2]);
  for (const x of [1, -1]) for (const z of [1, -1]) parts.push([R.cylinder(0.11, c.r), x * (c.W / 2 - 0.13), c.r, z * c.wb / 2, side]); return R.weighted(parts, clamp(c.cg || 0.55, 0.4, 1.1), `car${c.id}`);
}
/** Skin that can tear off: [name, change of speed it takes, which corners belong to it]. */
const TEAR = [['front', 6, (c) => (x, y, z) => z > c.L / 2 - 0.36 && y < 0.62 && y > 0.2], ['rear', 6, (c) => (x, y, z) => z < -c.L / 2 + 0.34 && y < 0.62 && y > 0.2], ['bonnet', 13, (c) => (x, y, z) => c.g && !c.bus && z > c.g[3] + 0.12 && z < c.L / 2 - 0.3 && y > c.hood - 0.14 && Math.abs(x) < c.W / 2 - 0.16]];

export class Impact {
  /** on: { crash({ x, y, z, power, mine, kind }), hurt(walker hit by a car), alarm(v), snap(o) } for sound, shaking and rules. */
  constructor({ J, scene, ground, world, player, people, fleet, traffic, police = null, marks = null, on = {}, R = null }) {
    Object.assign(this, { ground, world, player, people, fleet, traffic, police, marks, on }); this.R = R || new Rigid(J, ground); this.falls = new Falls(this.R, ground); this.bits = scene ? new Bits(scene, this.R, ground) : null; player.falls = people.falls = this.falls; this.cars = new Map(); this.stamp = 0; this.wrecks = []; this.jobs = []; this.stallAt = null; this.t = 0;
    this.R.onHit((h) => this.jobs.push(h)); this.R.snapped = (o, s) => this.snap(o, s); ground.furniture?.on((o) => { if (!o.broken) { o.taken = false; for (const [x, z] of o.circles?.length ? o.circles : [[o.x, o.z]]) { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`, c = this.R.cells.get(k); if (c) this.R.drop(k, c); } } });
  }

  // ---------------------------------------------------------- which cars have a body
  /** o: the CarSim, traffic car or stall that this body stands for. */
  body(o, spec, x, y, z, h, pitch, roll, how, extra = {}) {
    const still = how === 'free' && extra.asleep, t = this.R.add({ shape: carShape(this.R, spec), x, y, z, q: carTurn(h, pitch, roll), mass: spec.mass, gravity: how === 'free' ? 1 : 0, sweep: true, friction: 0.55, bounce: 0.16, spin: 0.25, asleep: still, layer: how === 'free' ? LAYER.loose : how === 'lane' ? LAYER.lane : LAYER.puppet, tag: { kind: 'car', o, spec, how, puppet: how !== 'free', hear: true, wide: spec.W * 0.45, age: 0, ...extra } }); if (t) this.cars.set(o, t); return t;
  }
  drop(o) { const t = this.cars.get(o); if (!t) return; this.R.remove(t); this.cars.delete(o); if (o.body) o.body = o.loose = false; }
  close(b, x, z, r = NEAR) { return Math.abs(x - b.x) < r && Math.abs(z - b.z) < r; }
  /** Moves a driven or lane car to where it was a frame ago, on its way to where it is now. A move its speed does not explain is a jump across the map, not a push. */
  aim(t, x, y, z, h, pitch, roll, dt) {
    const w = t.was, o = t.o; if (!w || hyp(x - w[0], z - w[2]) > 0.7 + (Math.abs(o.speed ?? o.v ?? 90) * 1.5 + 6) * dt || Math.abs(y - w[1]) > 3) { t.was = [x, y, z, h, pitch, roll]; this.R.steer(t, x, y, z, carTurn(h, pitch, roll), [0, 0, 0], [0, 0, 0]); t.go = [x, y, z, h]; return; }
    this.R.steer(t, w[0], w[1], w[2], carTurn(w[3], w[4], w[5]), [(x - w[0]) / dt, (y - w[1]) / dt, (z - w[2]) / dt], [0, wrap(h - w[3]) / dt, 0]); t.go = [x, y, z, h]; t.was = [x, y, z, h, pitch, roll];
  }
  gather(b, dt) {
    const mark = ++this.stamp, own = this.player.driving ? this.player.car : null, held = new Set(); for (let v = own; v && held.size < 4; v = v.towing) held.add(v); const wake = this.active, keep = (t) => { t.seen = mark; t.rig = held.size > 1 && t.v && held.has(t.v) ? 1 : 0; };
    for (const v of this.fleet.list) {
      const s = v.sim; let t = this.cars.get(s); if (!this.close(b, s.x, s.z) && !held.has(v)) continue; if (held.has(v)) { if (t && t.how === 'free' && !s.loose) { this.drop(s); t = null; } t ||= this.body(s, v.spec, s.x, s.y, s.z, s.h, s.pitch, s.roll, 'drive', { v }); if (!t) continue; if (t.how === 'drive') { s.body = true; this.aim(t, s.x, s.y, s.z, s.h, s.pitch, s.roll, dt); } }
      else { if (t?.how === 'drive') { this.drop(s); t = null; } if (!t) { if (!wake) continue; t = this.body(s, v.spec, s.x, s.y, s.z, s.h, s.pitch, s.roll, 'free', { v, asleep: true }); } if (!t) continue; if (!t.body.IsActive() && hyp(t.x - s.x, t.z - s.z) > 0.3) this.R.place(t, s.x, s.y, s.z, carTurn(s.h, s.pitch, s.roll), false); } keep(t);
    }
    for (const u of this.police?.units || []) { const s = u.sim; if (!this.close(b, s.x, s.z)) continue; const t = this.cars.get(s) || this.body(s, s.spec, s.x, s.y, s.z, s.h, s.pitch, s.roll, 'drive', { u }); if (!t) continue; if (t.how === 'drive') { s.body = true; this.aim(t, s.x, s.y, s.z, s.h, s.pitch, s.roll, dt); } keep(t); }
    if (wake) for (const c of [...this.traffic.list, ...(this.traffic.ghosts || [])]) { if (!this.close(b, c.x, c.z)) continue; const S = c.ghost ? c.spec : this.traffic.kinds[c.kind].spec, t = this.cars.get(c) || this.body(c, S, c.x, c.y, c.z, c.h, c.p || 0, 0, 'lane', { c }); if (!t) continue; this.aim(t, c.x, c.y, c.z, c.h, c.p || 0, 0, dt); if (this.close(b, c.x, c.z, 35)) ready(S); keep(t); }
    if (wake) this.stalls(b, mark); for (const [o, t] of this.cars) if (t.seen !== mark) this.drop(o);
  }
  /** Cars standing in their stalls near anything fast: bodies that sleep until they are touched. */
  stalls(b, mark) {
    const F = this.fleet, near = [[b.x, b.z]]; if (b.speed > 8) near.push([b.x + Math.sin(b.h) * b.speed * 0.8, b.z + Math.cos(b.h) * b.speed * 0.8]); for (const t of this.cars.values()) if (t.how === 'free' && t.body.IsActive()) near.push([t.x, t.z]);
    for (const [o, t] of this.cars) if (t.s && near.some((n) => hyp(n[0] - t.x, n[1] - t.z) < 26)) t.seen = mark;
    for (const [x, z] of near.slice(0, 5)) { const i = Math.floor(x / 40), j = Math.floor(z / 40); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const s of F.lot.get(`${i + a},${j + c}`) || []) { if (hyp(s[0] / 10 - x, s[1] / 10 - z) > 18 || this.cars.has(s) || !F.parked(stallKey(s))) continue; const S = F.specAt(s), y = terrain(this.fleet.w, s[0] / 10, s[1] / 10), t = this.body(s, S, s[0] / 10, y + 0.02, s[1] / 10, s[2] / 100, 0, 0, 'free', { s, asleep: true }); if (t) t.seen = mark; } }
  }
  /** Anything going on that parked cars and traffic could be drawn into. */
  get active() { const P = this.player; return P.driving && P.car.sim.speed > 1 || this.falls.list.some((f) => f.doll) || this.chasing || this.busy > 0; }

  // ---------------------------------------------------------- after the step
  settle(dt) {
    let busy = 0; for (const [o, t] of [...this.cars]) {
      if (t.gone) continue; if (t.how === 'free') { if (t.body.IsActive()) { busy++; this.follow(t, dt); } else if (t.moved) { t.moved = false; this.rest(t); } continue; }
      const v = this.R.speed(t), a = t.asked, dx = v[0] - a[0], dy = v[1] - a[1], dz = v[2] - a[2], wx = v[3], wy = v[4] - a[4], wz = v[5], blow = hyp(dx, dz); if (blow < 0.02 && Math.abs(wy) < 0.02) continue;
      if (t.how === 'lane') { if (blow > BUMP || Math.abs(wy) > 0.8) this.release(t, v); continue; }
      const s = o; if (blow > FREE || hyp(wx, wz) > TIP || Math.abs(dy) > 4) { this.free(t, v); s.impact = Math.max(s.impact, blow); continue; }
      const f = Math.sin(s.h), g = Math.cos(s.h); s.x += t.x - t.go[0]; s.z += t.z - t.go[2]; const q = va.set(0, 0, 1).applyQuaternion(qa.fromArray(t.q)); s.h += clamp(wrap(Math.atan2(q.x, q.z) - s.h), -0.3, 0.3); s.vf += dx * f + dz * g; s.vl += dx * g - dz * f; s.r += clamp(wy, -4, 4); t.was = [s.x, s.y, s.z, s.h, s.pitch, s.roll]; if (blow > 1) { s.impact = Math.max(s.impact, blow); s.blow = Math.max(s.blow || 0, blow); }
    } this.busy = busy; this.apart(dt);
  }
  /** Two cars with drivers that are inside each other: neither gives way in the physics, so they are moved apart here. */
  apart(dt) {
    const l = [...this.cars.values()].filter((t) => t.how === 'drive' && !t.gone); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const A = l[i], B = l[j]; if (A.rig && A.rig === B.rig) continue; const a = A.o, b = B.o, o = overlap(a, A.spec, b, B.spec); if (!o || o[2] < 0.1) continue; const [nx, nz, deep, p, q] = o, k = B.spec.mass / (A.spec.mass + B.spec.mass), m = Math.min(deep - 0.08, 5 * dt), go = (t, s, d) => { s.x += nx * d; s.z += nz * d; if (t.was) { t.was[0] += nx * d; t.was[2] += nz * d; } }; go(A, a, m * k); go(B, b, -m * (1 - k)); const v = (s) => [Math.sin(s.h) * s.vf + Math.cos(s.h) * s.vl, Math.cos(s.h) * s.vf - Math.sin(s.h) * s.vl], va = v(a), vb = v(b), rel = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (rel < 0) { shove(a, -nx * rel * k, -nz * rel * k, p); shove(b, nx * rel * (1 - k), nz * rel * (1 - k), q); } }
  }
  /** Out of the driver's hands. */
  free(t, v = this.R.speed(t)) { const s = t.o; t.how = 'free'; t.puppet = false; t.age = 0; this.R.gravity(t, 1); this.R.layer(t, LAYER.loose); this.R.push(t, v.slice(0, 3), v.slice(3)); s.loose = true; s.body = true; s.braking = true; const f = Math.sin(s.h), g = Math.cos(s.h); s.x = t.x; s.y = t.y; s.z = t.z; s.vf = v[0] * f + v[2] * g; s.vl = v[0] * g - v[2] * f; s.r = v[4]; }
  /** A driver, or a stall, no longer decides where this one is: it becomes a car like the player's, only empty. */
  release(t, v) {
    if (t.c.ghost && t.c.police) return; if (t.c.ghost && t.c.kept) { this.on.nudge?.(t.c, v); return; } // a patrol car after somebody else stays theirs, and so does a friend's own car
    if (t.c.police && this.police) { const u = this.police.dispatch(t.c); this.cars.delete(t.o); t.o = u.sim; t.u = u; t.c = null; this.cars.set(u.sim, t); u.sim.x = t.x; u.sim.z = t.z; this.free(t, v); return; }
    const c = t.c, guest = c.ghost && c, made = this.traffic.release(c), car = this.fleet.add(made.spec, made.color, t.x, t.z, c.h, { y: c.y, wreck: true }); car.col = c.col; this.adopt(t, car); this.free(t, v); this.wrecks.push(car); car.sim.vf = c.v; if (guest) this.on.inherit?.(guest, car);
  }
  adopt(t, car) { const old = this.cars.get(car.sim); if (old && old !== t) this.R.remove(old); this.fleet.unpark(car); this.cars.delete(t.o); t.o = car.sim; t.v = car; t.c = t.s = null; t.seen = this.stamp; this.cars.set(car.sim, t); }
  /** A free car moves its model along; one that is back on its wheels returns to whoever drives it. */
  follow(t, dt) {
    if (t.s) { const v = this.R.speed(t); if (hyp(v[0], v[2]) < 0.15 && Math.abs(v[4]) < 0.1) return; const car = this.fleet.wake(t.s); this.adopt(t, car); if (car.locked && !(car.alarm > 0)) this.on.alarm?.(car); }
    t.age += dt; t.moved = true; const s = t.o, v = this.R.speed(t), q = qa.fromArray(t.q), e = ea.setFromQuaternion(q, 'YXZ'), up = va.set(0, 1, 0).applyQuaternion(q).y; if (t.v?.solid) this.fleet.unpark(t.v); s.x = t.x; s.y = t.y; s.z = t.z; s.h = e.y; s.pitch = -e.x; s.roll = -e.z; const f = Math.sin(s.h), g = Math.cos(s.h); s.vf = v[0] * f + v[2] * g; s.vl = v[0] * g - v[2] * f; s.r = v[4]; s.vy = v[1]; s.sq *= 0.9; s.lean *= 0.9; s.heave *= 0.9; const k = up > 0.7 ? s.vf : 0; s.spin += (k / s.spec.r) * dt; s.spinR += (k / s.spec.r) * dt; if (t.v) this.fleet.pose(t.v, s.steer * 0.98);
    const mine = t.u || t.v && this.player.driving && this.player.car === t.v; if (!mine) return; const floor = this.ground.height(s.x, s.z, s.y + 0.5), on = s.y - floor < 0.22;
    if (t.age > 0.22 && up > 0.93 && on && hyp(v[3], v[5]) < 1.1 && Math.abs(v[1]) < 1.6) { t.how = 'drive'; t.puppet = true; t.moved = false; this.R.gravity(t, 0); this.R.layer(t, LAYER.puppet); s.loose = false; s.air = false; s.vy = Math.min(0, v[1]); s.wf = s.wr = s.vf; s.lastVf = s.vf; t.was = [s.x, s.y, s.z, s.h, s.pitch, s.roll]; }
  }
  /** Lying still again: solid for walkers and other drivers. */
  rest(t) { const v = t.v; if (!v || this.player.driving && this.player.car === v) return; const s = v.sim; s.loose = s.body = false; this.R.grip(t, 0.55); s.vf = s.vl = s.r = 0; v.settled = true; this.fleet.park(v); this.fleet.pose(v, s.steer); }

  // ---------------------------------------------------------- damage
  /** Contacts of the last step, hardest first. */
  damage() {
    const l = this.jobs.sort((a, b) => b.rel - a.rel); this.jobs = []; let n = 0; const you = this.player.driving ? this.player.car.sim : null;
    for (const h of l) { if (h.rel < 7) break; for (const [t, o] of [[h.a, h.b], [h.b, h.a]]) if (t.kind === 'body' && t.who && t.part < 3 && o.kind !== 'body' && o.kind !== 'bit' && !h.pass) { if (t.who.slam > this.t) break; t.who.slam = this.t + 0.5; const n = harmOf(h.rel, 6.5) * (t.part === 2 ? 0.8 : 0.5); if (t.who.isPlayer) this.on.slam?.(n); else if (t.who.tag !== undefined && !t.who.dead) this.people.wound(t.who, n, t.who.lastBy || null); break; } } // a body thrown against a wall or the road
    for (const h of l) {
      const A = h.a, B = h.b; if (A.kind !== 'car' && B.kind !== 'car' || h.rel < 2 || h.pass) continue; if (n++ > 10) break; let deep = 0; const ma = A.still ? 1e5 : A.mass || 1e5, mb = B.still ? 1e5 : B.mass || 1e5;
      for (const [t, o, s, me, other] of [[A, B, -1, ma, mb], [B, A, 1, mb, ma]]) { if (t.kind !== 'car') continue; if (o.kind === 'bit' || o.kind === 'body') continue; const dv = (h.rel * other) / (me + other); deep = Math.max(deep, this.bend(t, h, [h.nx * s, h.ny * s, h.nz * s], dv, o.kind === 'car' ? 0.8 : o.wide || (o.kind === 'tree' ? 0.35 : 1), o.kind)); }
      const mine = A.o === you && !!you || B.o === you && !!you, ground = A.kind === 'ground' || B.kind === 'ground', metal = !ground || h.rel > 3; if (!metal || A.kind === 'body' || B.kind === 'body') continue; const power = h.rel * Math.min(1, Math.min(ma, mb) / 700), v = [(h.va[0] + h.vb[0]) / 2, 0, (h.va[2] + h.vb[2]) / 2];
      if (this.bits) { if (power > 4) this.bits.strike(h.x, h.y, h.z, Math.min(40, Math.round(power * 2)), v); if (power > 6) this.bits.burst('hard', h.x, h.y, h.z, Math.min(12, Math.round(power * 0.5)), { size: 0.16, color: '#24272a', v, fling: 1.5 + power * 0.18 }); if (power > 9) this.marks?.cloud?.(h.x, h.y + 0.2, h.z, Math.min(8, power * 0.4)); }
      this.on.crash?.({ x: h.x, y: h.y, z: h.z, power, mine, kind: ground ? 'ground' : (A.o === you ? B : A).kind, deep });
      const u = A.u || B.u, me = A.o === you ? A : B; if (u && mine && !(A.u && B.u)) { const s = me === A ? 1 : -1, vme = me === A ? h.va : h.vb, vu = me === A ? h.vb : h.va, dot = (q) => (q[0] * h.nx + q[1] * h.ny + q[2] * h.nz) * s; this.police?.struck?.(u, { ...this.chasePlayer?.(), speed: you.speed, h: you.h, car: this.player.car }, dot(vme), -dot(vu), h.rel); }
    }
  }
  /** Bends a car whose crash was worked out elsewhere, as between two players. n points into the car; arm: metres ahead of its middle. */
  dent(v, s, spec, nx, nz, dv, arm = 0) { if (dv < 1.6) return; const f = Math.sin(s.h), g = Math.cos(s.h), a = -(nx * f + nz * g), l = -(nx * g - nz * f), k = Math.min(spec.L / 2 / Math.max(Math.abs(a), 1e-3), spec.W / 2 / Math.max(Math.abs(l), 1e-3)), along = Math.abs(a) > 0.75 ? a * k : Math.max(-spec.L / 2, Math.min(spec.L / 2, arm)), x = s.x + f * along + g * l * k, z = s.z + g * along - f * l * k; this.bend({ v, o: s, spec, x: s.x, y: s.y, z: s.z, q: carTurn(s.h, s.pitch || 0, s.roll || 0) }, { x, y: s.y + 0.55, z }, [nx, 0, nz], dv, 0.8, 'car'); }
  /** A patrol car that gets bent needs a body of its own: undamaged ones share one (patrol.js). */
  dress(u) { u.spec = u.sim.spec; u.vis = this.fleet.model(u.spec, u.spec.coat || '#f4f5f3'); (this.dressed ||= new Set()).add(u); this.fleet.pose(u); }
  /** Folds a car's body at a contact. n points into the car. */
  bend(t, h, n, dv, wide, by) {
    const v = t.v || t.u; if (t.u && !t.u.vis && dv > 2.4 && this.bits) this.dress(t.u); const vis = v?.vis || t.u?.vis; if (!vis || dv < 1.6) return 0; qa.fromArray(t.q).invert(); const p = va.set(h.x - t.x, h.y - t.y, h.z - t.z).applyQuaternion(qa).toArray(), d = vb.set(...n).applyQuaternion(qa).toArray(), c = t.spec; if (by === 'ground' && (p[1] < c.sill + 0.12 && Math.abs(d[1]) > 0.5 || dv < 3)) return 0; if (Math.abs(d[1]) < 0.75 && by !== 'ground') { d[1] *= 0.25; p[1] = clamp(p[1], 0.35, c.belt); }
    const C = (v.crumple ||= new Crumple(c)), deep = C.hit(p, d, dv, wide); if ((v.bends ||= []).length < 24) v.bends.push([...p, ...d, dv, wide].map((k) => Math.round(k * 1000) / 1000)); v.shook = Math.max(v.shook || 0, dv); this.on.jolt?.(v, dv, d, p); (this.torn ||= new Set()).add(v); v.last = { vis, v: h.va && (t === h.a ? h.va : h.vb), d }; return deep;
  }
  /** The same dent on another player's screen. b: where, which way, how hard and how wide, in the car's own frame. */
  fold(v, vis, spec, b) { const d = b.slice(3, 6); v.spec = spec; (v.crumple ||= new Crumple(spec)).hit(b.slice(0, 3), d, b[6], b[7]); v.shook = Math.max(v.shook || 0, b[6]); v.last = { vis, v: [0, 0, 0], d }; (this.torn ||= new Set()).add(v); }
  /** Once a frame: redraw bent cars and throw what broke off them. */
  mend() {
    if (!this.torn?.size) return; for (const v of this.torn) {
      const { vis, v: sp = [0, 0, 0], d } = v.last, root = vis.root; root.updateMatrixWorld(true); const M4 = vis.body.matrixWorld, broke = v.crumple.apply(vis), go = [sp[0] * 0.7, 0.6, sp[2] * 0.7];
      if (this.bits) { let n = 0; for (const b of broke) { if (n++ > 9) break; va.set(...b.mid).applyMatrix4(M4); const area = Math.max(...b.size) * [...b.size].sort((a, c) => c - a)[1], glass = b.name === 'glass' || b.name === 'head'; this.bits.burst(glass ? 'glass' : 'hard', va.x, va.y, va.z, clamp(Math.round(area * 16), 2, 9), { size: 0.09 + Math.min(0.12, area * 0.1), color: { glass: '#dfeeea', head: '#f4f6f4', tail: '#b0161a', amber: '#d07a1c' }[b.name], v: go, spread: Math.min(0.6, Math.sqrt(area)), fling: 2 }); }
        for (const [name, need, region] of TEAR) { v.peeled ||= new Set(); if (v.peeled.has(name) || v.shook < need || v.spec?.bus) continue; const front = name !== 'rear'; if (front ? d[2] > -0.5 : d[2] < 0.5) continue; if (name === 'bonnet' && Math.random() > 0.55) continue; v.peeled.add(name); const skin = v.crumple.peel(vis, region(v.spec || v.sim.spec)); if (skin) this.shed(skin, vis, M4, go, name); } }
      if (broke.length) this.on.glass?.(M4.elements[12], M4.elements[14], broke.length); v.shook = 0;
    } this.torn.clear();
  }
  /** A bumper or bonnet on its own. */
  shed(skin, vis, m, v, name) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(skin.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(skin.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(skin.c, 3)); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), s = g.boundingBox.getSize(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); const mat = vis.mats.paint.clone(); mat.side = THREE.DoubleSide; const o = new THREE.Mesh(g, mat); o.userData.mine = o.userData.mat = true; c.applyMatrix4(m); mb.extractRotation(m); const q = new THREE.Quaternion().setFromRotationMatrix(mb).toArray(), lift = name === 'bonnet' ? 3.5 : 1, r = () => Math.random() - 0.5;
    const t = this.R.add({ shape: this.R.box(s.x / 2, Math.max(0.03, s.y / 2), Math.max(0.04, s.z / 2), 0.02), x: c.x, y: c.y + 0.05, z: c.z, q, mass: name === 'bonnet' ? 16 : 9, layer: LAYER.bits, friction: 0.5, spin: 0.4, v: [v[0] + r() * 2, lift + Math.random(), v[2] + r() * 2], w: [r() * 5, r() * 4, r() * 5], tag: { kind: 'bit', light: true } }); if (t) this.bits.loose(o, t, { life: 90 }); else g.dispose();
  }
  /** A post has let go: it takes some speed with it and falls as a real thing. */
  snap(o, s) {
    const F = this.ground.furniture, before = hyp(s.v[0], s.v[2]); o.taken = 'now'; const k = F.strike(o, s.v[0], s.v[2], Math.max(s.kg, 900)), t = s.other; if (k && !t.gone) { const v = this.R.speed(t), sim = t.o; if (t.how === 'drive') { sim.vf *= k; sim.vl *= k; sim.impact = Math.max(sim.impact, before * (1 - k), 2); sim.blow = Math.max(sim.blow || 0, before * (1 - k)); } else if (t.how === 'free') this.R.push(t, [v[0] * k, v[1], v[2] * k], v.slice(3)); }
    if (t.kind === 'car') { const n = [-s.v[0] / before, 0, -s.v[2] / before]; this.bend(t, { ...s, a: t, va: s.v }, n, Math.min(9, before * (o.mass > 80 ? 0.4 : 0.16)), 0.16, 'post'); } const mine = this.player.driving && t.o === this.player.car.sim; this.on.crash?.({ x: s.x, y: s.y, z: s.z, power: Math.min(12, before * 0.35 + o.mass / 60), mine, kind: o.kind, deep: 0 }); this.fell(o, s, before);
  }
  /** Knocked over on a friend's screen: it falls the same way here. */
  topple(o, [x, z]) { o.taken = 'now'; if (this.ground.furniture.strike(o, x, z, 900)) this.fell(o, { v: [x, 0, z] }, hyp(x, z)); }
  fell(o, s, before) {
    if (o.loose) { o.taken = true; o.loose(s); this.on.snap?.(o); return; } const g = this.bits && this.world?.take(o); if (g) { const h = o.h, r = Math.max(0.05, o.r), q = [0, 0, 0, 1], y = o.y ?? terrain(this.fleet.w, o.x, o.z), root = new THREE.Group(); g.position.y = -h * 0.42; root.add(g); const thing = this.R.add({ shape: this.R.many([[this.R.cylinder(h * 0.42, r), 0, 0, 0], [this.R.box(0.3, 0.3, 0.06), 0, h * 0.45, 0]], `post${h.toFixed(1)}${r.toFixed(2)}`), x: o.x, y: y + h * 0.42 + 0.06, z: o.z, q, mass: o.mass, layer: LAYER.bits, friction: 0.7, spin: 0.35, sweep: true, tag: { kind: 'bit' } }); if (thing) { const f = o.mass > 80 ? 0.35 : 0.75; this.R.push(thing, [s.v[0] * f * 0.6, 0.8, s.v[2] * f * 0.6]); const L = 2.4 / h; this.R.push(thing, [s.v[0] * f * 0.5, 0.6 + before * 0.05, s.v[2] * f * 0.5], [-s.v[2] * L * f, (Math.random() - 0.5) * 2, s.v[0] * L * f]); this.bits.loose(root, thing, { life: 1e9, keep: () => o.broken && hyp(o.x - this.player.body.x, o.z - this.player.body.z) < 160 }); o.taken = true; } else o.taken = false; } else o.taken = false; this.on.snap?.(o);
  }

  // ---------------------------------------------------------- people and cars
  /** The player on foot can be caught by a car as well. */
  walkers() {
    const P = this.player, W = P.riding ? P.ride.sim : P.walker; if (!P.walking && !P.riding) return; for (const t of this.cars.values()) { if (t.s || t.gone) continue; const v = t.how === 'free' ? this.R.speed(t) : t.asked; if (!v) continue; const sp = hyp(v[0], v[2]); if (sp < 2.4 || Math.abs(t.y - W.y) > 1.8) continue; const c = t.spec, q = va.set(0, 0, 1).applyQuaternion(qa.fromArray(t.q)), h = Math.atan2(q.x, q.z), f = Math.sin(h), g = Math.cos(h), dx = W.x - t.x - v[0] * 0.03, dz = W.z - t.z - v[2] * 0.03, a = dx * f + dz * g, l = dx * g - dz * f; if (Math.abs(a) > c.L / 2 + 0.3 || Math.abs(l) > c.W / 2 + 0.3) continue;
      if ((dx * v[0] + dz * v[2]) / sp < 0) continue; const k = c.L / 2 + 0.36 - Math.abs(a); if (Math.abs(l) < c.W / 2) { W.x += f * Math.sign(a) * k; W.z += g * Math.sign(a) * k; } const o = { v: [v[0] * 0.8, Math.min(3.4, sp * 0.2), v[2] * 0.8], hits: [[8, v[0] * 4, 0, v[2] * 4], [11, v[0] * 4, 0, v[2] * 4]], wait: 0.8, under: !P.riding };
      if (P.riding ? P.thrown(o.v, { ...o, bike: [v[0] * 0.9, Math.min(4, sp * 0.22), v[2] * 0.9] }) : P.fall(o)) this.on.hurt?.(sp); return; }
  }
  /** Someone walking into loose things shoves them along: light ones roll away, heavy ones barely move. */
  nudge() {
    const P = this.player, W = P.walker; if (!P.walking || P.fallen || W.speed < 0.6) return; const go = (t) => { if (!t || t.gone || Math.abs(t.y - W.y - 0.4) > 0.9) return; const dx = t.x - W.x, dz = t.z - W.z, d = hyp(dx, dz); if (d > 0.75 || dx * W.vx + dz * W.vz < 0) return; const v = this.R.speed(t), k = Math.min(1, 14 / (t.mass || 14)), x = W.vx * k, z = W.vz * k; if (v[0] * W.vx + v[2] * W.vz >= hyp(x, z) * W.speed * 0.9) return; this.R.push(t, [x + dx * 0.4, Math.max(v[1], 0.25 * k), z + dz * 0.4], [z * 1.2, v[4], -x * 1.2]); W.vx *= 1 - 0.12 * (1 - k); W.vz *= 1 - 0.12 * (1 - k); }; for (const b of this.bits?.big || []) go(b.t); for (const q of P.cycles?.rides || []) go(q.t);
  }
  tidy(b) { for (const v of [...this.wrecks]) { const d = hyp(v.sim.x - b.x, v.sim.z - b.z); if (!this.fleet.list.includes(v)) this.wrecks.splice(this.wrecks.indexOf(v), 1); else if (v !== this.player.car && !v.stolen && !v.keepsake && (d > 260 || this.wrecks.length > 9 && d > 70)) { this.wrecks.splice(this.wrecks.indexOf(v), 1); this.fleet.remove(v); } } }

  update(dt) {
    const b = this.player.body; this.chasing = !!this.police?.units.length; this.t += dt; this.gather(b, dt); const need = this.cars.size || this.falls.list.length || this.R.awake || this.bits?.n || this.bits?.big.length || this.torn?.size; if (this.player.driving) { const s = b, f = Math.sin(s.h), g = Math.cos(s.h); this.R.ready(s.x, s.z, f * s.vf + g * s.vl, g * s.vf - f * s.vl, 5); } for (const t of this.cars.values()) if (t.u) this.R.ready(t.x, t.z, t.asked?.[0] || 0, t.asked?.[2] || 0, 2);
    if (need) { this.R.step(dt, b.x, b.y, b.z); this.settle(dt); this.damage(); this.mend(); if (!this.idle) this.nudge(); } if (this.dressed) for (const u of this.dressed) if (this.police.units.includes(u)) this.fleet.pose(u, u.sim.steer || 0); else { this.fleet.unmodel(u.vis); u.vis = null; this.dressed.delete(u); } this.steam(dt, b); if (!this.idle) this.walkers(); this.falls.update(dt); this.bits?.update(dt, b); if ((this.sweep = (this.sweep || 0) + dt) > 2) { this.sweep = 0; this.tidy(b); }
  }
  /** A radiator that has been pushed in steams for a while. */
  steam(dt, b) {
    if ((this.hiss = (this.hiss || 0) + dt) < 0.09) return; this.hiss = 0; for (const v of [this.player.car, ...this.wrecks, ...(this.dressed || [])]) { if (!v?.crumple || !v.sim || hyp(v.sim.x - b.x, v.sim.z - b.z) > 70) continue; const s = v.sim, c = s.spec, deep = v.crumple.nose ?? 0; if (deep < 0.16) { v.hot = 0; continue; } v.hot = (v.hot || 0) + 0.09; const k = clamp(1.2 - v.hot / 50, 0.12, 1) * Math.min(1, deep * 2.5); if (Math.random() < k) this.marks?.cloud?.(s.x + Math.sin(s.h) * c.L * 0.38, s.y + 1, s.z + Math.cos(s.h) * c.L * 0.38, 1, 0.92, 0.75); }
  }
  /** The driver has jumped out: it rolls on by itself. */
  abandon(v) { const t = this.cars.get(v.sim); if (!t || t.how !== 'drive') return false; const s = v.sim, f = Math.sin(s.h), g = Math.cos(s.h); this.free(t, [f * s.vf + g * s.vl, 0, g * s.vf - f * s.vl, 0, s.r, 0]); this.R.grip(t, 0.12); return true; }
  /** Good as new. */
  repair(v) { v.crumple?.reset(v.vis); v.peeled = null; v.bends = []; }
  /** The game jumped somewhere else, or started again. */
  clear() { this.falls.clear(); this.bits?.clear(); for (const o of [...this.cars.keys()]) this.drop(o); this.jobs = []; this.torn?.clear(); this.wrecks = this.wrecks.filter((v) => this.fleet.list.includes(v)); }
}
