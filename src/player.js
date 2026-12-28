/** Who the player is right now: walking, entering, driving or exiting. Owns the walker, the figure and the current car. */
import { Walker, touch } from './walker.js';
import { Character } from './character.js';
import { terrain } from './data.js';
import { restyle } from './restyle.js';
import { ridePose, blend } from './riding.js';
import { swimPose } from './boating.js';
import { BIKES } from './bikeshapes.js';
import { N, turns } from './rig.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const clampTurn = (v) => Math.min(0.5, Math.max(-0.5, v)), IN = 1.15, OUT = 0.95;

export class Player {
  constructor({ w, ground, fleet, scene, events, look }) { Object.assign(this, { w, ground, fleet, events }); this.ride = null; this.cycles = null; this.walker = new Walker(ground); this.figure = new Character(look); restyle(this.figure.root); scene.add(this.figure.root); this.state = 'walking'; this.car = null; this.k = 0; this.sole = 0.07; this.falls = null; this.fallen = null; this.isPlayer = true; this.hurt = null; }
  /** Drawn roads lie a few centimetres above the ground the walker stands on. */
  sink(x, z, y) { return this.ground.kind(x, z, y) === 1 ? 0.01 : 0.07; }
  get driving() { return this.state === 'driving'; }
  get walking() { return this.state === 'walking'; }
  get riding() { return this.state === 'riding'; }
  /** The thing the camera, map, traffic and world follow. */
  get body() { return this.driving ? this.car.sim : this.riding ? this.ride.sim : this.walker; }
  set(state) { const from = this.state; if (from === state) return; this.state = state; this.events.emit('state', { from, to: state, car: this.car }); }
  /** Door position on one side: 1 left, -1 right. */
  door(v, side, gap = 0.55) { const s = v.sim, o = v.spec.W / 2 + gap, f = v.spec.bus ? v.spec.L / 2 - 1 : 0.35; return [s.x + Math.cos(s.h) * o * side + Math.sin(s.h) * f, s.z - Math.sin(s.h) * o * side + Math.cos(s.h) * f]; }
  /**
   * Off the feet. o: { v speed given to the body, hits [[joint, impulse x, y, z]], wait extra seconds on the ground, keep: false to replace the speed they had }.
   * From a car `at` says where they come out. False when the physics is not there or they are getting in or out.
   */
  fall(o = {}) {
    if (!this.falls || !this.walking) return false; const W = this.walker, F = this.figure, own = [W.vx, W.vy, W.vz], v = (o.v || [0, 0, 0]).map((k, i) => k + own[i]); F.root.position.y = W.y - this.sole;
    this.fallen = this.falls.start({ world: F.spread(o.from || { x: W.x, y: W.y - this.sole, z: W.z, h: W.h }), v, hits: o.hits, owner: this, wait: o.wait || 0, under: o.under, up: (r) => { this.fallen = null; W.place(r.x, r.z, r.h, r.y); F.move = F.run = F.airT = F.crouch = 0; this.set('walking'); } }); if (!this.fallen) return false; W.stop(); this.hurt = null; this.set('fallen'); return true;
  }
  /** A leap forward with no plan for the landing. */
  dive() { const W = this.walker, s = Math.sin(W.h), c = Math.cos(W.h), k = 1.6 + Math.min(1.8, W.speed * 0.35); if (W.wade > 0.5) return false; return this.fall({ v: [s * k, W.air ? 0.8 : 2.7, c * k], hits: [[1, s * 26, 10, c * 26]], wait: -0.6 }); }
  /** Struck but still standing. */
  flinch(side, vx, vz) { if (!this.walking) return; this.hurt = { name: 'flinch', t: 0, side }; this.walker.vx += vx; this.walker.vz += vz; }
  // ---- bikes, e-bikes and e-scooters
  /** t: what closest() of the bikes, the boats or the helicopters found; `keeper` says whose it is. */
  mount(t) {
    const K = t.keeper || this.cycles; if (!this.walking || !K) return false; const W = this.walker, q = K.take(t); if (!q) return false; const s = q.sim; q.rider = this; if (q.craft) K.place(q); else s.place(q.x, q.z, q.h, W.y); this.ride = q; this.k = 0; this.from = [W.x, this.figure.root.position.y, W.z, W.h, this.figure.P.slice()]; if (q.kind === 'chute') this.k = 1; W.stop(); this.hurt = null; this.set('riding'); this.events.emit('mount', { kind: q.kind }); return true;
  }
  /** Off the bike and beside it. Returns '' or why not. */
  dismount() {
    if (!this.riding) return 'Not on a bike'; const q = this.ride, s = q.sim; if (q.craft) { const at = q.keeper.leave(q); if (typeof at === 'string') return at; if (at.jump) { this.ride = null; q.rider = null; q.keeper.park(q); this.set('walking'); this.mount({ keeper: q.keeper, kind: 'chute', chute: at.jump }); return ''; } this.ride = null; q.rider = null; q.keeper.park(q); this.walker.place(at.x, at.z, at.h, at.y); if (at.swim) this.walker.wade = 1; this.set('walking'); return ''; } if (s.speed > 3.2 || s.air) return 'Slow down first'; for (const [a, b] of [[0.62, 0], [-0.62, 0], [0.5, -0.6], [-0.5, -0.6], [0, -1.3], [0, 1.3]]) { const x = s.x + Math.cos(s.h) * a + Math.sin(s.h) * b, z = s.z - Math.sin(s.h) * a + Math.cos(s.h) * b, y = this.ground.height(x, z, s.y); if (Math.abs(y - s.y) > 0.6 || touch(this.ground, x, z, 0.33, y)) continue; this.ride = null; this.cycles.park(q); this.walker.place(x, z, s.h, y); this.set('walking'); return ''; } return 'No room to get off here';
  }
  /** The ride ends whether the rider wants it or not. v: speed of the body; o as for fall(). */
  thrown(v, o = {}) {
    const q = this.ride; if (!q) return false; if (q.craft) return this.overboard(v, o); const s = q.sim, f = Math.sin(s.h), c = Math.cos(s.h), own = [f * s.vf + c * s.vl, 0, c * s.vf - f * s.vl]; this.ride = null; s.crash = null; this.walker.place(s.x, s.z, s.h, s.y); this.set('walking'); const down = this.fall({ v, ...o, from: this.stance(s) }); this.cycles.spill(q, o.bike || [own[0] * 0.5, 0.6, own[2] * 0.5]); return down;
  }
  /** Out of a boat or a helicopter with speed v: into the water, or onto whatever is below. */
  overboard(v = [0, 0, 0], o = {}) { const q = this.ride, s = q.sim, W = this.walker, at = o.at || [s.x, s.z, s.y]; this.ride = null; q.rider = null; s.crash = null; q.keeper.park(q, true); W.place(at[0], at[1], s.h, at[2] + 1); this.set('walking'); const wet = this.ground.kind(W.x, W.z, W.y) === 3 && at[2] - W.y < 4; if (wet) { W.vx = v[0] * 0.4; W.vz = v[2] * 0.4; W.wade = 1; W.swim = 1; return true; } if (at[2] - W.y > 0.6) W.y = at[2]; return this.fall({ ...o, v }); }
  /** Where the body is on a moving bike, for the fall that follows. */
  stance(s) { return { x: s.x, y: s.y - 0.02, z: s.z, h: s.h }; }
  /** Puts the bike down without anyone falling: a jump across the map. */
  unride() { const q = this.ride; if (!q) return; this.ride = null; q.rider = null; (q.keeper || this.cycles).park(q); }
  riderStep(dt) {
    const q = this.ride, s = q.sim, F = this.figure, S = BIKES[q.kind], r = F.root; F.t += dt; (q.keeper || this.cycles).carry(q); this.k = Math.min(1, this.k + dt / 0.42); const P = q.craft ? q.keeper.pose(q, (this.RP ||= new Float32Array(N)), F.t) : ridePose((this.RP ||= new Float32Array(N)), S, { turn: s.turn, steer: s.steer, lean: s.lean, stand: s.stand, effort: s.effort, air: s.air ? 1 : 0, look: clampTurn(s.r * 0.22), t: F.t }), e = ease(this.k); let x = s.x, y = s.y - (q.craft ? 0 : 0.02), z = s.z, h = s.h; if (e < 1) { const a = this.from; blend(P, a[4], P, e); x = mix(a[0], x, e); y = mix(a[1], y, e) + Math.sin(e * Math.PI) * 0.12; z = mix(a[2], z, e); h = a[3] + wrap(h - a[3]) * e; } F.P.set(P); F.chest.scale.set(1, 1, 1); F.set(turns(P, F.q), P); r.position.set(x, y, z); r.rotation.order = 'YXZ'; r.rotation.set(-s.pitch * e, h, -s.roll * e); r.visible = !q.hidden; this.walker.x = s.x; this.walker.y = s.y; this.walker.z = s.z; this.walker.h = s.h;
  }

  // ---- motorcycles and quads
  /** The body on the saddle of a vehicle that has one: it moves with the machine and can be seen. */
  saddle(dt) {
    const v = this.car, s = v.sim, F = this.figure, r = F.root, S = v.spec.rider; F.t += dt; this.up = Math.min(1, (this.up ?? 1) + dt / 0.5); const go = Math.min(1, s.speed / 25), tuck = S.lean > 0.5 ? 0 : 0.12 * go, P = ridePose((this.RP ||= new Float32Array(N)), S, { steer: s.steer * 0.5, look: clampTurn(s.r * 0.3), t: F.t, stand: s.air ? 0.5 : 0 }), e = ease(this.up); P[6] += tuck; let x = s.x, y = s.y + s.heave, z = s.z, h = s.h;
    if (e < 1 && this.from?.[4]) { const a = this.from; blend(P, a[4], P, e); x = mix(a[0], x, e); y = mix(a[1], y, e) + Math.sin(e * Math.PI) * 0.16; z = mix(a[2], z, e); h = a[3] + wrap(h - a[3]) * e; } F.P.set(P); F.chest.scale.set(1, 1, 1); F.set(turns(P, F.q), P); r.position.set(x, y, z); r.rotation.order = 'YXZ'; r.rotation.set(-(s.pitch + s.sq) * e, h, (s.lean - s.roll) * e); r.visible = !this.unseen; const g = Math.sin(s.h), c = Math.cos(s.h); this.going = [g * s.vf + c * s.vl, c * s.vf - g * s.vl];
  }
  /** Off a motorcycle in a crash. free(v) lets it slide on without anybody. */
  tossed(free) {
    const v = this.car, s = v?.sim; if (!this.driving || !this.falls || !v.spec.rider) return false; if (!s.loose && !free(v)) this.fleet.park(v); const [vx, vz] = this.going || [0, 0], sp = Math.hypot(vx, vz); this.car = null; for (const o of this.fleet.list) o.keepsake = o === v; const W = this.walker; W.place(s.x, s.z, s.h, s.y); W.vx = vx * 0.85; W.vz = vz * 0.85; this.set('walking'); this.events.emit('exitCar', { car: v }); return this.fall({ v: [0, 1 + Math.min(3.2, sp * 0.14), 0], hits: [[1, vx * 1.6, 0, vz * 1.6]], from: this.stance(s), wait: 0.8 });
  }

  walk(x, z, h, y) { if (this.car) this.leaveCar(); this.unride(); this.falls?.drop(this.fallen); this.fallen = null; this.walker.place(x, z, h, y); this.set('walking'); }
  enter(v) {
    if (!this.walking) return false; if (v.spec.rider) { const W = this.walker; this.from = [W.x, this.figure.root.position.y, W.z, W.h, this.figure.P.slice()]; v.alarm = 0; W.stop(); this.hurt = null; this.sit(v); this.up = 0; return true; } const W = this.walker, s = v.sim, side = (W.x - s.x) * Math.cos(s.h) - (W.z - s.z) * Math.sin(s.h) >= 0 ? 1 : -1; this.from = [W.x, W.z, W.h]; this.at = this.door(v, side, 0.42); this.side = side; this.car = v; v.locked = false; v.alarm = 0; W.stop(); this.k = 0; this.set('entering'); return true;
  }
  /** Straight into a car with no animation: garage, address search, resumed games. */
  sit(v) { this.unride(); this.falls?.drop(this.fallen); this.fallen = null; if (this.car && this.car !== v) this.leaveCar(); this.car = v; this.up = 1; v.knock = 0; this.fleet.unpark(v); if (v.spec.class === 'moto' && (Math.abs(v.sim.roll) > 0.5 || Math.abs(v.sim.pitch) > 0.9)) { const s = v.sim; s.place(s.x, s.z, s.h, s.y + 0.4); s.body = s.loose = false; } v.free = false; v.locked = false; v.keepsake = true; if (v.bay) v.bay = null; this.set('driving'); this.events.emit('enterCar', { car: v }); }
  leaveCar() { const v = this.car; if (!v) return; this.car = null; for (const o of this.fleet.list) if (o !== v) o.keepsake = false; v.keepsake = true; this.fleet.park(v); this.fleet.settle(v); this.events.emit('exitCar', { car: v }); }
  /** A spot beside the car with room to stand, on ground level with the car at that door, and which way to face so the view behind is clear of the car. */
  spot(v) { const s = v.sim; for (const gap of [0.55, 0.9, 1.4]) for (const side of [1, -1]) { const [x, z] = this.door(v, side, gap), [cx, cz] = this.door(v, 0), at = this.ground.height(cx, cz, s.y), y = this.ground.height(x, z, at); if (Math.abs(y - at) < 0.9 && !touch(this.ground, x, z, 0.36, y) && !this.wall(cx, cz, x, z, y)) return { x, z, y, side, h: s.h }; } for (const d of [1, -1]) { const o = (v.spec.L / 2 + 0.6) * d, x = s.x + Math.sin(s.h) * o, z = s.z + Math.cos(s.h) * o, y = this.ground.height(x, z, s.y); if (Math.abs(y - s.y) < 0.9 && !touch(this.ground, x, z, 0.36, y)) return { x, z, y, side: 1, h: d > 0 ? s.h + Math.PI : s.h }; } return null; }
  wall(ax, az, bx, bz, y) { for (let i = 1; i <= 6; i++) if (touch(this.ground, mix(ax, bx, i / 6), mix(az, bz, i / 6), 0.12, y)) return true; return false; }
  /** Returns '' on success or the reason it is not possible. */
  exit() { const v = this.car; if (!this.driving) return 'Not in a car'; if (v.sim.speed > 1.2 || v.sim.air) return 'Stop first'; const p = this.spot(v); if (!p) return 'No room to get out here'; if (v.spec.rider) { this.leaveCar(); this.walker.place(p.x, p.z, v.sim.h, p.y); this.set('walking'); return ''; } this.at = [p.x, p.z]; this.side = p.side; this.out = p.h; this.k = 0; this.walker.place(p.x, p.z, p.h, p.y); this.set('exiting'); return ''; }
  /** Out of a moving car. free(v) lets the car roll on; false when that is not possible here. */
  bail(free) {
    const v = this.car, s = v?.sim; if (!this.driving || !this.falls) return false; const f = Math.sin(s.h), g = Math.cos(s.h), vx = f * s.vf + g * s.vl, vz = g * s.vf - f * s.vl, side = [1, -1].find((k) => { const [x, z] = this.door(v, k, 0.6); return !touch(this.ground, x, z, 0.3, s.y); }); if (!side || !free(v)) return false;
    const [x, z] = this.door(v, side, 0.6); this.car = null; for (const o of this.fleet.list) o.keepsake = o === v; this.walker.place(x, z, s.h, s.y); const W = this.walker; W.vx = vx * 0.92 + g * side * 1.8; W.vz = vz * 0.92 - f * side * 1.8; this.figure.pose(0.2, { speed: 0, air: true }); this.set('walking'); this.events.emit('exitCar', { car: v }); return this.fall({ v: [0, 1.2, 0], wait: 0.4 });
  }
  update(dt, input) {
    const W = this.walker, F = this.figure, r = F.root; r.visible = !this.driving; if (this.driving) { if (this.car.spec.rider) this.saddle(dt); return; } if (this.riding) { this.riderStep(dt); return; } r.rotation.x = r.rotation.z = 0;
    if (this.state === 'fallen') { const f = this.fallen; if (!f) { this.set('walking'); return; } W.x = f.x; W.z = f.z; const y = this.ground.height(f.x, f.z, f.y + 0.4); W.y = Math.max(y, f.y - 0.95); W.vx = W.vz = 0; F.show(f.joints()); return; }
    if (this.hurt && (this.hurt.t += dt) > 0.55) this.hurt = null; this.sore = Math.max(0, (this.sore || 0) - dt);
    if (this.walking) { W.step(dt, input); if (W.landed > 9.5 && this.fall({ v: [W.vx * 0.5, -1, W.vz * 0.5], wait: 0.6 })) return; F.pose(dt, { speed: W.speed, air: W.air, landed: W.landed, reach: input.reach || 0, act: this.hurt || input.act, stance: input.stance, sit: input.sit || 0, low: input.sit ? 0.5 : undefined, grade: W.grade }); this.sole += (this.sink(W.x, W.z, W.y) - this.sole) * Math.min(1, dt * 10); const deep = W.swim || 0; r.position.set(W.x, W.y - this.sole - W.wade * 0.45 * (1 - deep), W.z); r.rotation.y = W.h; if (deep > 0.02) { const go = Math.min(1, W.speed / 0.9); this.crawl = ((this.crawl || 0) + dt * (0.35 + W.speed * 0.42)) % 1; const P = swimPose((this.RP ||= new Float32Array(N)), this.crawl, this.go = (this.go || 0) + (go - (this.go || 0)) * Math.min(1, dt * 5), F.t); blend(P, F.P, P, deep); F.P.set(P); F.set(turns(P, F.q), P); } return; }
    const v = this.car, s = v.sim, inn = this.state === 'entering', side = this.side; this.k = Math.min(1, this.k + dt / (inn ? IN : OUT)); const t = this.k, seat = [s.x + Math.cos(s.h) * side * v.spec.W * 0.2, s.z - Math.sin(s.h) * side * v.spec.W * 0.2];
    // First walk to the door, then turn, crouch and slide across the sill. Leaving runs it backwards.
    const a = inn ? Math.min(1, t / 0.4) : 1, b = inn ? ease(Math.max(0, (t - 0.4) / 0.6)) : 1 - ease(t), from = inn ? this.from : [...this.at, W.h], dx = mix(from[0], this.at[0], ease(a)), dz = mix(from[1], this.at[1], ease(a)), x = mix(dx, seat[0], b), z = mix(dz, seat[1], b), out = s.h + (side * Math.PI) / 2; const y = mix(this.ground.height(dx, dz, s.y) - 0.07, s.y + (v.spec.bus ? 0.8 : v.spec.sill * 0.6), b);
    const face = inn ? (a < 1 ? from[2] + wrap(out + Math.PI - from[2]) * ease(a) : out + Math.PI + wrap(s.h - out - Math.PI) * b) : s.h + wrap(this.out - s.h) * (1 - b) + side * Math.sin(Math.PI * t) * 1.1; W.x = dx; W.z = dz; W.h = face; F.pose(dt, { speed: inn && a < 1 ? Math.hypot(this.at[0] - from[0], this.at[1] - from[1]) / (IN * 0.4) : 0, air: false, sit: b > 0.25 ? 1 : 0, reach: inn ? Math.min(1, a) * (1 - b) : b * 0.6 }); r.position.set(x, y, z); r.rotation.y = face; r.visible = b < 0.93;
    if (this.k >= 1) { if (inn) this.sit(v); else { this.leaveCar(); W.place(this.at[0], this.at[1], this.out, s.y); this.set('walking'); } }
  }
  info() { const b = this.body, v = this.car; return { state: this.state, x: b.x, y: b.y, z: b.z, h: b.h, speed: b.speed, onFoot: !this.driving, car: v, stolen: !!v?.stolen, tier: v?.tier ?? 0 }; }
}
