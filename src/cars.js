/**
 * Which cars exist in the world, who may drive them, and where they stand.
 * Shapes and physics specs live in vehicles.js; this file adds tiers, rare variants,
 * pickup spots, and the swap between an instanced parked car and a real, drivable one.
 */
import * as THREE from 'three';
import { MORE_CARS } from './fleet.js';
import { EXTRA } from './rare-cars.js';
import { CATALOG, HAND, RANKS, RARE, rankFor } from './catalog.js';
import { CARS, buildCar, ready } from './vehicles.js';
import { crowdOf, liveryOf, pickParked, pickVolt } from './crowd.js';
import { paintFor } from './traffic.js';
import { CarSim } from './physics.js';
import { restyle } from './restyle.js';
import { terrain, surface, steep, snowStall } from './data.js';

/** The cars made by hand, then the big catalogue. */
export const HAND_CARS = [...CARS, ...MORE_CARS, ...EXTRA].map((c) => { const [price = 9000, scan] = HAND[c.id] || []; return Object.assign(c, { price, scan, rank: rankFor(price) }); });
export const ALL_CARS = [...HAND_CARS, ...CATALOG];
const BY_ID = new Map(ALL_CARS.map((c) => [c.id, c])), NAMES = new Map(); for (const c of ALL_CARS) { const k = `${c.maker} ${c.model}`; NAMES.set(k, (NAMES.get(k) || 0) + 1); }
const TIER = { wren: 1, alder: 1, cascade: 2, hauler: 2, shuttle: 2, heron: 3, crestline: 3, osprey: 4, marlow: 4 };
export const tierOf = (c) => c.tier ?? TIER[c.id] ?? (c.power / c.mass > 0.28 ? 4 : c.power / c.mass > 0.16 ? 3 : 2);
/** 0 (F-) to 17 (S+), from the price. */
export const rankOf = (c) => c.rank ?? 6;
export const rankName = (c) => RANKS[rankOf(c)][0];
export const known = (id) => BY_ID.has(id);
export const specOf = (id) => BY_ID.get(id) || CARS[0];
/** What to call a car on screen. Saves and rules use `id`, never this. */
export const title = (c, year = false) => { if (c.maker === 'Generic') return c.only ? c.model : c.bus ? 'City bus' : c.model; if (!c.maker || !c.model) return c.name; return `${(year || NAMES.get(`${c.maker} ${c.model}`) > 1) && c.year ? `${c.year} ` : ''}${c.maker} ${c.model}`; };
/** Lent out in Freeplay and Driving. */
export const isFree = (c) => rankOf(c) < RARE && !c.badge;
/** How hard it is to break into: a work vehicle has a plain lock whatever it cost. */
export const lockRank = (c) => (c.class === 'work' ? Math.min(rankOf(c), 6 + Math.round((c.heat || 0) / 2)) : rankOf(c));
/** The timing challenge for a rank: one easy pin on a rusty F-, seven fast and narrow ones on an S+. */
export const lockOf = (rank) => { const k = Math.min(1, Math.max(0, rank / 17)); return { pins: 1 + Math.round(k * 6), gap: 0.27 - 0.195 * k ** 0.85, speed: 0.55 + 1.2 * k }; };

export const stallKey = (s) => `${s[0]},${s[1]}`;
/** The part of a parking lot a stall is in. */
const part = (s) => `${Math.floor(s[0] / 800)},${Math.floor(s[1] / 800)}`;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

/** How many of each rank from A- up stand somewhere on the map. */
export const RARE_COUNT = { 12: 26, 13: 18, 14: 10, 15: 5, 16: 3, 17: 2 };
/** Which rare cars this world has. */
function rareCars(seed) { const out = {}; for (const r in RARE_COUNT) { const l = ALL_CARS.filter((c) => rankOf(c) === +r && !c.bus && !c.police && c.class !== 'work' && c.class !== 'trailer' && !c.badge).map((c) => [hash(`${seed}/${c.id}`), c.id]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(l.length, RARE_COUNT[r]); i++) out[l[i][1]] = 1; } return out; }
/** Same rare cars in the same stalls for everybody in a world: a fixed number, favouring big, busy lots. */
export function rareStalls(w, counts = null, seed = '') {
  counts ||= rareCars(seed);
  const busy = new Map(), cell = (s) => `${Math.floor(s[0] / 800)},${Math.floor(s[1] / 800)}`; for (const s of w.stalls) busy.set(cell(s), (busy.get(cell(s)) || 0) + 1);
  const list = w.stalls.filter((s) => s[3] && busy.get(cell(s)) >= 12).map((s) => ({ s, k: stallKey(s), v: hash(seed + stallKey(s)) ** (1 / Math.min(busy.get(cell(s)), 90)) })).sort((a, b) => b.v - a.v || (a.k < b.k ? -1 : 1));
  const out = new Map(), used = []; const ids = Object.entries(counts).sort((a, b) => rankOf(specOf(b[0])) - rankOf(specOf(a[0]))).flatMap(([id, n]) => Array(n).fill(id)); let i = 0;
  for (const id of ids) for (; i < list.length; i++) { const { s, k } = list[i]; if (used.some((u) => Math.hypot(u[0] - s[0], u[1] - s[1]) < 2500)) continue; used.push(s); out.set(k, id); i++; break; }
  return out;
}

/** Pickup and garage bays: a short run of neighbouring stalls close to each place. */
export function makeBays(w, ground, places) {
  const bays = [], taken = new Set();
  for (const [name, x, z, reach] of places) { // with a reach, only a proper run of stalls that close will do
    const near = w.stalls.map((s) => ({ s, k: stallKey(s), d: Math.hypot(s[0] / 10 - x, s[1] / 10 - z) })).filter((q) => q.d < (reach || 400) && !taken.has(q.k) && surface(w, q.s[0] / 10, q.s[1] / 10) !== 3 && !ground.near(q.s[0] / 10, q.s[1] / 10).some((i) => ground.inside(w.buildings[i][6], q.s[0], q.s[1]))).sort((a, b) => a.d - b.d); let run = null;
    for (const q of near) { const a = q.s[2] / 100, l = near.filter((o) => Math.abs(Math.sin(o.s[2] / 100 - a)) < 0.1 && Math.abs((o.s[0] - q.s[0]) * Math.sin(a) + (o.s[1] - q.s[1]) * Math.cos(a)) < 6).map((o) => ({ ...o, u: ((o.s[0] - q.s[0]) * Math.cos(a) - (o.s[1] - q.s[1]) * Math.sin(a)) / 10 })).filter((o) => o.u > -0.5 && o.u < 17).sort((m, n) => m.u - n.u); if (l.length >= 4 && l[3].u < 16) { run = l.slice(0, 4); break; } }
    if (!run) { if (reach) continue; if (near.length) run = near.slice(0, 1); else continue; }
    for (const r of run) taken.add(r.k); const spots = run.map(({ s, k }) => ({ x: s[0] / 10, z: s[1] / 10, h: s[2] / 100, k })), keep = spots[0]; bays.push({ name, x: keep.x, z: keep.z, h: keep.h, keep, spots: spots.slice(1), keys: spots.map((s) => s.k) });
  }
  return bays;
}

/** A car seen from above as a row of [x, z, radius] discs. A truck fits under the nose of a semi trailer. */
const discs = (x, z, h, c) => { if (c.tow?.[0] === 'fifth') c = { L: c.L - 2.9, W: c.W, mid: -1.45 }; const n = Math.max(3, Math.ceil(c.L / 1.4)), r = c.W / 2, reach = c.L / 2 - r, m = c.mid || 0; return Array.from({ length: n }, (_, i) => { const d = m - reach + (2 * reach * i) / (n - 1); return [x + Math.sin(h) * d, z + Math.cos(h) * d, r]; }); };
const overlaps = (a, b) => a.some((p) => b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < p[2] + q[2] + 0.1));

/** A real car: physics, mesh and ownership. */
export class Vehicle {
  constructor(o) { Object.assign(this, { stolen: false, stall: null, free: false, alarm: 0, locked: false, vis: null, solid: null }, o); this.lights = false; }
  get tier() { return tierOf(this.spec); }
  get rank() { return rankOf(this.spec); }
  get name() { return title(this.spec); }
}

export class Fleet {
  constructor({ w, ground, world, scene, env }) {
    Object.assign(this, { w, ground, world, scene, env }); this.list = []; this.hidden = new Set(); this.seed = ''; this.rare = rareStalls(w); this.byStall = new Map(w.stalls.map((s) => [stallKey(s), s])); this.bays = []; this.lot = new Map(); this.t = 0; this.stamp = 0; this.away = new Set(); this.lent = new Set(); this.loaned = new Set(); this.others = () => []; this.options = {};
    for (const s of w.stalls) if (s[3]) this.lots(s).push(s);
    // where a car may stand in any world, and how full each part of a lot usually is
    this.base = w.stalls.map((s) => s[3]); this.fit = w.stalls.map((s, i) => { if (s[3]) return true; if (snowStall(i) || steep(w, s)) return false; const x = s[0] / 10, z = s[1] / 10, a = s[2] / 100, y = terrain(w, x, z); return ![-1.35, 0, 1.35].some((d) => ground.hit(x + Math.sin(a) * d, z + Math.cos(a) * d, 0.8, y)); });
    this.full = new Map(); for (const s of w.stalls) { const k = part(s), q = this.full.get(k) || this.full.set(k, [0, 0]).get(k); q[0]++; if (s[3]) q[1]++; }
    this.drawn = new Map(); this.lined = null; this.o = new THREE.Object3D();
  }
  lots(s, L = this.lot) { const k = `${Math.floor(s[0] / 400)},${Math.floor(s[1] / 400)}`; return L.get(k) || L.set(k, []).get(k); }
  /** Which stalls have a car, and which car. Every world has a seed of its own, and everybody with the same seed sees the same cars. '' is the layout of the map file. */
  plant(seed) {
    if (seed === this.seed) return; this.seed = seed; const { w, base, fit, full } = this, lot = new Map(); this.drawn.clear(); this.lined = null;
    w.stalls.forEach((s, i) => { const k = stallKey(s); let p = base[i]; if (seed) { const [n, m] = full.get(part(s)); p = fit[i] && hash(`${seed}/${k}`) < (m / n) * (0.6 + 0.8 * hash(`${seed}/${part(s)}`)) && !this.lots(s, lot).some((o) => Math.hypot(o[0] - s[0], o[1] - s[1]) < 23) ? 1 + Math.floor(hash(`${seed}/${k}/p`) * 60) : 0; } if (s[3] && !p) this.block(k, false); if (p) this.lots(s, lot).push(s); s[3] = p; });
    for (const l of lot.values()) for (const s of l) this.block(stallKey(s), true); this.lot = lot; this.rare = rareStalls(w, null, seed); for (const b of this.bays) for (const k of b.keys) this.rare.delete(k);
  }
  /** The cars of another world, while a game is going on: what is being used or was left somewhere stays, and nothing appears on top of (x, z). */
  replant(seed, active, x, z) {
    if (seed === this.seed) return; const keep = this.list.filter((v) => v === active || v.keepsake || !v.locked || v.alarm > 0); for (const v of keep) v.stall = null; this.reset([...this.gone || []], seed, keep);
    for (const v of keep) this.clear(v); for (const l of [...this.lot.values()]) for (const s of l) if (Math.hypot(s[0] / 10 - x, s[1] / 10 - z) < 4) { this.hide(stallKey(s)); this.away.add(stallKey(s)); }
  }
  /** Called when a game starts or the slot changes: `gone` are rare cars already kept. */
  reset(gone = [], seed = this.seed, keep = []) {
    for (const v of [...this.list]) if (!keep.includes(v)) this.remove(v); for (const k of this.hidden) this.block(k, true); this.hidden.clear(); this.away.clear(); this.lent.clear(); this.plant(seed); this.at = null; this.gone = new Set(gone); for (const k of this.rare.keys()) this.hide(k, this.gone.has(k)); for (const b of this.bays) for (const k of b.keys) this.hide(k, true);
    this.stamp++;
  }
  setBays(b) { this.bays = b; b.forEach((q, i) => q.spots.forEach((p, j) => { p.key = `bay${i}/${j}`; })); for (const q of b) for (const k of q.keys) this.rare.delete(k); }
  specAt(s) { const k = stallKey(s), id = this.rare.get(k); return id ? specOf(id) : pickVolt(hash(`${k}t`), s[0] / 10, s[1] / 10) || pickParked(hash(`${this.seed}${k}c`)); }
  colorAt(s) { const id = this.rare.get(stallKey(s)); return id ? specOf(id).color : liveryOf(this.specAt(s)) || `#${paintFor(s[3]).getHexString()}`; }

  // ---- parked instances
  hide(k, clear = true) { this.hidden.add(k); this.stamp++; if (clear) this.block(k, false); }
  /** Is the car that belongs in this stall standing there now? */
  parked(k) { const s = this.byStall.get(k); return !!s?.[3] && !this.away.has(k) && !this.lent.has(k) && !this.gone?.has(k) && (this.rare.has(k) || !this.hidden.has(k)) && !this.list.some((v) => v.stall === k); }
  discsOf(s) { return discs(s[0] / 10, s[1] / 10, s[2] / 100, this.specAt(s)); }
  /** Put the car back in its stall, or note that it is due back while something stands there or the player is close enough to see it appear. */
  giveBack(k) {
    if (this.lent.has(k)) return false; // a friend has it
    if (this.gone?.has(k)) { this.away.delete(k); return false; }
    const s = this.byStall.get(k), at = this.at, mine = this.discsOf(s), full = [...this.list.map((v) => ({ x: v.sim.x, z: v.sim.z, h: v.sim.h, spec: v.spec })), ...this.others()].some((o) => Math.hypot(o.x - s[0] / 10, o.z - s[1] / 10) < 14 && overlaps(mine, discs(o.x, o.z, o.h, o.spec)));
    if (full || (at && Math.hypot(s[0] / 10 - at[0], s[1] / 10 - at[1]) < 40)) { this.away.add(k); return false; } this.away.delete(k); this.show(k); return true;
  }
  /** A car put down on top of parked ones takes their place. */
  clear(v) { const { x, z, h } = v.sim, me = discs(x, z, h, v.spec), cx = Math.floor(x / 40), cz = Math.floor(z / 40); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of this.lot.get(`${cx + a},${cz + b}`) || []) { const k = stallKey(s); if (Math.hypot(s[0] / 10 - x, s[1] / 10 - z) < 14 && k !== v.stall && this.parked(k) && overlaps(me, this.discsOf(s))) { this.hide(k); this.away.add(k); } } }
  show(k) { if (this.rare.has(k)) { this.block(k, true); this.stamp++; return; } this.hidden.delete(k); this.block(k, true); for (const t of this.world.tiles.values()) if (t.near) t.near.userData.stamp = -1; this.stamp++; }
  /** Add or remove the collision circles physics.js keeps for a parked car. */
  block(k, on) {
    const s = this.byStall.get(k); if (!s || !s[3]) return; const a = s[2] / 100, slim = on !== false && this.specAt(s).class === 'moto'; for (const d of [-1.35, 0, 1.35]) { const x = s[0] / 10, z = s[1] / 10; this.circle(x + Math.sin(a) * d, z + Math.cos(a) * d, on && !slim); this.circle(x + Math.sin(a) * d * 0.55, z + Math.cos(a) * d * 0.55, on && slim, 0.38); }
  }
  circle(x, z, on, r = 0.92) { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`, S = this.ground.solid, l = S.get(k) || S.set(k, []).get(k), i = l.findIndex((q) => Math.abs(q[0] - x) < 0.01 && Math.abs(q[1] - z) < 0.01 && Math.abs(q[2] - r) < 0.01 && q[3] === 1.5); if (on && i < 0) l.push([x, z, r, 1.5]); else if (!on && i >= 0) l.splice(i, 1); }
  /** Tiles arrive with every parked car in place, so hidden ones are shrunk to nothing once per tile load. */
  sweep() {
    const C = this.world.C; for (const t of this.world.tiles.values()) {
      if (!t.near || t.near.userData.stamp === this.stamp) continue; t.near.userData.stamp = this.stamp;
      for (const m of t.near.children) { if (!m.isInstancedMesh || m.material !== this.world.far.car) continue; const a = m.instanceMatrix.array, keep = (m.userData.all ||= a.slice()); a.set(keep); for (let i = 0; i < a.length; i += 16) if (this.hidden.has(`${Math.round((keep[i + 12] + t.x * C) * 10)},${Math.round((keep[i + 14] + t.z * C) * 10)}`)) { a[i] = a[i + 2] = a[i + 5] = a[i + 8] = a[i + 10] = 0; } m.instanceMatrix.needsUpdate = true; m.visible = false; } // crowd.js draws them, with more kinds of car
    }
  }
  /** Parked cars around a point, ready to draw. Each follows the slope it stands on, like a real one. */
  gather(x, z, R) {
    const out = [], c = Math.ceil(R / 40), cx = Math.floor(x / 40), cz = Math.floor(z / 40), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), o = this.o, turn = new THREE.Quaternion();
    for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) for (const s of this.lot.get(`${cx + a},${cz + b}`) || []) {
      const px = s[0] / 10, pz = s[1] / 10; if (Math.hypot(px - x, pz - z) > R) continue; const k = stallKey(s); if (!this.parked(k)) continue; let q = this.drawn.get(k);
      if (!q) { const h = s[2] / 100, H = (u, v) => terrain(this.w, px + u, pz + v); up.set((H(-1.2, 0) - H(1.2, 0)) / 2.4, 1, (H(0, -1.2) - H(0, 1.2)) / 2.4).normalize(); o.position.set(px, H(0, 0) + 0.02, pz); o.quaternion.setFromAxisAngle(Y, h).premultiply(turn.setFromUnitVectors(Y, up)); o.updateMatrix(); this.drawn.set(k, (q = { spec: this.specAt(s), m: Float32Array.from(o.matrix.elements), c: new THREE.Color(this.colorAt(s)).toArray() })); } out.push(q);
    }
    return out;
  }
  /** Puts parked cars, traffic and patrol cars on screen. Call last, once the others have been placed. */
  draw(cam, night) {
    const q = this.world.q, { x, z } = cam.position, L = this.lined; if (!L || L.stamp !== this.stamp || L.n !== this.list.length || L.q !== q || Math.hypot(L.x - x, L.z - z) > 25) this.lined = { x, z, q, stamp: this.stamp, n: this.list.length, cars: this.gather(x, z, q.near + 180) };
    crowdOf(this.scene).draw(cam, this.guests ? [...this.lined.cars, ...this.guests()] : this.lined.cars, { most: q.close ?? 12, night });
  }

  // ---- real vehicles
  /** Driver aids for every car, now and later. */
  setOptions(o) { this.options = o; for (const v of this.list) v.sim.setOptions(o); }
  add(spec, color, x, z, h, o = {}) {
    const sim = new CarSim(this.ground); sim.spec = spec; sim.place(x, z, h, o.y ?? terrain(this.w, x, z)); const v = new Vehicle({ spec, color: color || spec.color, sim, ...o }); v.vis = buildCar({ ...spec, color: v.color }, this.env()); restyle(v.vis.root); this.scene.add(v.vis.root); sim.setOptions(this.options); this.clear(v); this.list.push(v); this.park(v); this.pose(v); return v;
  }
  /** Another graphics level: real cars change their bodies too. */
  redress() { for (const v of this.list) { const old = v.vis, shown = old.root.visible; v.vis = buildCar({ ...v.spec, color: v.color }, this.env()); restyle(v.vis.root); this.scene.add(v.vis.root); v.vis.root.visible = shown; this.scene.remove(old.root); old.dispose(); v.crumple = null; v.peeled = null; this.pose(v); } }
  /** Only a drawn car: for patrol cars, which police.js drives. */
  model(spec, color) { const vis = buildCar({ ...spec, color }, this.env()); restyle(vis.root); this.scene.add(vis.root); return vis; }
  tint(c) { return new THREE.Color(c).toArray(); }
  unmodel(vis) { this.scene.remove(vis.root); vis.dispose(); }
  remove(v) { const i = this.list.indexOf(v); if (i < 0) return; if (v.towedBy) v.towedBy.towing = null; if (v.towing) { v.towing.towedBy = null; this.park(v.towing); } this.list.splice(i, 1); this.unpark(v); this.scene.remove(v.vis.root); v.vis.dispose(); }
  repaint(v, color) { v.color = color; v.vis.mats.paint.color.set(color); }
  setEnv(tex) { crowdOf(this.scene).setEnv(tex); for (const v of this.list) for (const m of Object.values(v.vis.mats)) { m.envMap = tex; m.needsUpdate = true; } }
  /** A parked vehicle is solid for walkers and other cars; the one being driven is not. */
  park(v) { if (v.solid) return; v.solid = discs(v.sim.x, v.sim.z, v.sim.h, v.spec); for (const [a, b, c] of v.solid) this.circle(a, b, true, c); v.sim.vf = v.sim.vl = v.sim.r = 0; v.sim.stand = 1; }
  unpark(v) { v.sim.stand = 0; if (!v.solid) return; for (const [a, b, c] of v.solid) this.circle(a, b, false, c); v.solid = null; }
  /** Swap a parked instance for a real car in the same spot. */
  wake(s) { const k = stallKey(s), old = this.list.find((v) => v.stall === k); if (old) return old; this.hide(k); return this.add(this.specAt(s), this.colorAt(s), s[0] / 10, s[1] / 10, s[2] / 100, { stall: k, locked: true }); }
  sleep(v) { const k = v.stall; this.remove(v); this.giveBack(k); }
  pose(v, steer = 0) { if (v.arm !== undefined && v.vis.arm !== v.arm) { v.vis.arm = v.arm; v.vis.tool?.(v.arm); } const s = v.sim, r = v.vis.root; r.position.set(s.x, s.y, s.z); r.rotation.order = 'YXZ'; r.rotation.set(-s.pitch, s.h, -s.roll); v.vis.body.rotation.set(-s.sq, 0, s.lean); v.vis.body.position.y = s.heave; for (const q of v.vis.wheels) { q.steer.rotation.y = q.front ? steer : 0; q.spin.rotation.x = q.front ? s.spin : s.spinR; } }

  /** Free cars waiting at the bays near (x, z); they return once you have driven off. */
  stock(x, z, active) {
    if (this.bare) { for (const b of this.bays) b.filled = false; for (const v of [...this.list]) if (v.bay && v !== active) this.remove(v); return; } // the campaign lends no cars
    for (const b of this.bays) { const near = Math.hypot(b.x - x, b.z - z) < 260, ids = ['wren', 'alder', 'cascade', 'hauler'].filter((id) => isFree(specOf(id))); b.spots.forEach((p, i) => { const here = this.list.find((v) => Math.hypot(v.sim.x - p.x, v.sim.z - p.z) < 4), mine = this.list.find((v) => v.bay === p); if (this.loaned.has(p.key)) { if (mine && mine !== active && here === mine) this.remove(mine); return; } if (near && !here && Math.hypot(p.x - x, p.z - z) > (b.filled ? 45 : 0)) { const c = specOf(ids[(i + this.bays.indexOf(b)) % ids.length]); if (!ready(c)) return; if (mine) mine.bay = null; this.add(c, c.color, p.x, p.z, p.h, { free: true, bay: p }); } else if (!near && mine && mine !== active) this.remove(mine); }); b.filled = near; }
  }
  update(dt, x, z, active, busy) {
    this.sweep(); if ((this.t -= dt) > 0) return; this.t = 0.5; this.at = [x, z]; for (const k of [...this.away]) this.giveBack(k); this.stock(x, z, active);
    // Put untouched parked cars back, and forget abandoned ones once they are far away.
    for (const v of [...this.list]) { if (v === active || v === busy || v.keepsake || v.company || v.depot || v.towedBy) continue; const d = Math.hypot(v.sim.x - x, v.sim.z - z); if (v.locked && v.alarm <= 0 && d > 40) this.sleep(v); else if (!v.free && !v.locked && d > 700) v.stall ? this.sleep(v) : this.remove(v); else if (v.free && !v.bay && d > 300) this.remove(v); }
    for (const v of this.list) if (v !== active && !v.settled) { this.settle(v); }
  }
  /** Follow the slope a parked car stands on. */
  settle(v) { v.settled = true; for (let i = 0; i < 20; i++) v.sim.pose(0.1); if (v.spec.class !== 'moto') v.sim.sq = v.sim.lean = 0; this.pose(v); }

  /** Closest car a walker could open: { v } for a real one, { s } for a parked instance. */
  closest(x, z, y, h, reach = 1.5) {
    // Between two cars, the one the player faces wins.
    let best = null, bd = 1e9; const face = (cx, cz) => 0.8 * (1 - Math.cos(Math.atan2(cx - x, cz - z) - h)); const gap = (cx, cz, h, L, W) => { const dx = x - cx, dz = z - cz, f = Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) - L / 2, s = Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) - W / 2; return Math.hypot(Math.max(0, f), Math.max(0, s)); };
    for (const v of this.list) { if (Math.abs(v.sim.y - y) > 2 || v.spec.tow) continue; const d = gap(v.sim.x, v.sim.z, v.sim.h, v.spec.L, v.spec.W); const f = d + face(v.sim.x, v.sim.z); if (d < reach && f < bd) { bd = f; best = { v, d }; } }
    const cx = Math.floor(x / 40), cz = Math.floor(z / 40); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of this.lot.get(`${cx + a},${cz + b}`) || []) { const sx = s[0] / 10, sz = s[1] / 10; if (Math.abs(sx - x) + Math.abs(sz - z) > 9) continue; if (!this.parked(stallKey(s))) continue; const c = this.specAt(s), d = gap(sx, sz, s[2] / 100, c.L, c.W); const f = d + face(sx, sz); if (d < reach && f < bd && Math.abs(terrain(this.w, sx, sz) - y) < 2) { bd = f; best = { s, d }; } }
    if (best?.s) ready(this.specAt(best.s)); return best; // its close-up shape is made while the player decides
  }
}
