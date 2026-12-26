/** Who the player is right now: walking, entering, driving or exiting. Owns the walker, the figure and the current car. */
import { Walker, touch } from './walker.js';
import { Character } from './character.js';
import { terrain } from './data.js';
import { restyle } from './restyle.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const IN = 1.15, OUT = 0.95;

export class Player {
  constructor({ w, ground, fleet, scene, events, look }) { Object.assign(this, { w, ground, fleet, events }); this.walker = new Walker(ground); this.figure = new Character(look); restyle(this.figure.root); scene.add(this.figure.root); this.state = 'walking'; this.car = null; this.k = 0; this.sole = 0.07; }
  /** Drawn roads lie a few centimetres above the ground the walker stands on. */
  sink(x, z, y) { return this.ground.kind(x, z, y) === 1 ? 0.01 : 0.07; }
  get driving() { return this.state === 'driving'; }
  get walking() { return this.state === 'walking'; }
  /** The thing the camera, map, traffic and world follow. */
  get body() { return this.driving ? this.car.sim : this.walker; }
  set(state) { const from = this.state; if (from === state) return; this.state = state; this.events.emit('state', { from, to: state, car: this.car }); }
  /** Door position on one side: 1 left, -1 right. */
  door(v, side, gap = 0.55) { const s = v.sim, o = v.spec.W / 2 + gap, f = v.spec.bus ? v.spec.L / 2 - 1 : 0.35; return [s.x + Math.cos(s.h) * o * side + Math.sin(s.h) * f, s.z - Math.sin(s.h) * o * side + Math.cos(s.h) * f]; }
  walk(x, z, h, y) { if (this.car) this.leaveCar(); this.walker.place(x, z, h, y); this.set('walking'); }
  enter(v) {
    if (!this.walking) return false; const W = this.walker, s = v.sim, side = (W.x - s.x) * Math.cos(s.h) - (W.z - s.z) * Math.sin(s.h) >= 0 ? 1 : -1; this.from = [W.x, W.z, W.h]; this.at = this.door(v, side, 0.42); this.side = side; this.car = v; v.locked = false; v.alarm = 0; W.stop(); this.k = 0; this.set('entering'); return true;
  }
  /** Straight into a car with no animation: garage, address search, resumed games. */
  sit(v) { if (this.car && this.car !== v) this.leaveCar(); this.car = v; this.fleet.unpark(v); v.free = false; v.locked = false; v.keepsake = true; if (v.bay) v.bay = null; this.set('driving'); this.events.emit('enterCar', { car: v }); }
  leaveCar() { const v = this.car; if (!v) return; this.car = null; for (const o of this.fleet.list) if (o !== v) o.keepsake = false; v.keepsake = true; this.fleet.park(v); this.fleet.settle(v); this.events.emit('exitCar', { car: v }); }
  /** A spot beside the car with room to stand, on ground level with the car at that door, and which way to face so the view behind is clear of the car. */
  spot(v) { const s = v.sim; for (const gap of [0.55, 0.9, 1.4]) for (const side of [1, -1]) { const [x, z] = this.door(v, side, gap), [cx, cz] = this.door(v, 0), at = this.ground.height(cx, cz, s.y), y = this.ground.height(x, z, at); if (Math.abs(y - at) < 0.9 && !touch(this.ground, x, z, 0.36, y) && !this.wall(cx, cz, x, z, y)) return { x, z, y, side, h: s.h }; } for (const d of [1, -1]) { const o = (v.spec.L / 2 + 0.6) * d, x = s.x + Math.sin(s.h) * o, z = s.z + Math.cos(s.h) * o, y = this.ground.height(x, z, s.y); if (Math.abs(y - s.y) < 0.9 && !touch(this.ground, x, z, 0.36, y)) return { x, z, y, side: 1, h: d > 0 ? s.h + Math.PI : s.h }; } return null; }
  wall(ax, az, bx, bz, y) { for (let i = 1; i <= 6; i++) if (touch(this.ground, mix(ax, bx, i / 6), mix(az, bz, i / 6), 0.12, y)) return true; return false; }
  /** Returns '' on success or the reason it is not possible. */
  exit() { const v = this.car; if (!this.driving) return 'Not in a car'; if (v.sim.speed > 1.2 || v.sim.air) return 'Stop first'; const p = this.spot(v); if (!p) return 'No room to get out here'; this.at = [p.x, p.z]; this.side = p.side; this.out = p.h; this.k = 0; this.walker.place(p.x, p.z, p.h, p.y); this.set('exiting'); return ''; }
  update(dt, input) {
    const W = this.walker, F = this.figure, r = F.root; r.visible = !this.driving; if (this.driving) return;
    if (this.walking) { W.step(dt, input); F.pose(dt, { speed: W.speed, air: W.air, landed: W.landed, reach: input.reach || 0, punch: input.punch || null, grade: W.grade }); this.sole += (this.sink(W.x, W.z, W.y) - this.sole) * Math.min(1, dt * 10); r.position.set(W.x, W.y - this.sole - W.wade * 0.45, W.z); r.rotation.y = W.h; return; }
    const v = this.car, s = v.sim, inn = this.state === 'entering', side = this.side; this.k = Math.min(1, this.k + dt / (inn ? IN : OUT)); const t = this.k, seat = [s.x + Math.cos(s.h) * side * v.spec.W * 0.2, s.z - Math.sin(s.h) * side * v.spec.W * 0.2];
    // First walk to the door, then turn, crouch and slide across the sill. Leaving runs it backwards.
    const a = inn ? Math.min(1, t / 0.4) : 1, b = inn ? ease(Math.max(0, (t - 0.4) / 0.6)) : 1 - ease(t), from = inn ? this.from : [...this.at, W.h], dx = mix(from[0], this.at[0], ease(a)), dz = mix(from[1], this.at[1], ease(a)), x = mix(dx, seat[0], b), z = mix(dz, seat[1], b), out = s.h + (side * Math.PI) / 2; const y = mix(this.ground.height(dx, dz, s.y) - 0.07, s.y + (v.spec.bus ? 0.8 : v.spec.sill * 0.6), b);
    const face = inn ? (a < 1 ? from[2] + wrap(out + Math.PI - from[2]) * ease(a) : out + Math.PI + wrap(s.h - out - Math.PI) * b) : s.h + wrap(this.out - s.h) * (1 - b) + side * Math.sin(Math.PI * t) * 1.1; W.x = dx; W.z = dz; W.h = face; F.pose(dt, { speed: inn && a < 1 ? Math.hypot(this.at[0] - from[0], this.at[1] - from[1]) / (IN * 0.4) : 0, air: false, sit: b > 0.25 ? 1 : 0, reach: inn ? Math.min(1, a) * (1 - b) : b * 0.6 }); r.position.set(x, y, z); r.rotation.y = face; r.visible = b < 0.93;
    if (this.k >= 1) { if (inn) this.sit(v); else { this.leaveCar(); W.place(this.at[0], this.at[1], this.out, s.y); this.set('walking'); } }
  }
  info() { const b = this.body, v = this.car; return { state: this.state, x: b.x, y: b.y, z: b.z, h: b.h, speed: b.speed, onFoot: !this.driving, car: v, stolen: !!v?.stolen, tier: v?.tier ?? 0 }; }
}
