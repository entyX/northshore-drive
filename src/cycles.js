/**
 * Every bike, e-bike and e-scooter that nobody is riding, and the one the player is on: racks all over town, bikes that were
 * dropped or knocked over, and the drawing of all of them, riders' ones included.
 */
import * as THREE from 'three';
import { terrain } from './data.js';
import { BIKES, KINDS, bikeModel, bikeMaterial, bikeShape, paintOf, pickKind } from './bikeshapes.js';
import { BikeSim } from './riding.js';
import { furnitureOf } from './furniture.js';
import { propLike } from './walkers.js';
import { LAYER } from './rigid.js';
import { hoopShape } from './life.js';
const CELL = 40, SIGHT = 120, FINE = 12, NEAR = 14, MANY = 90, hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }, hyp = Math.hypot;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
/** What stands in a rack: ordinary bikes, a row of share scooters, a dock of share e-bikes, or the shop's own. */
export const STAND = { RACK: 0, SCOOTERS: 1, DOCK: 2 };
const FULL = { 0: 0.62, 1: 0.86, 2: 0.8, 3: 1 };

/** Places for bikes from life.json: [{ x, z, h, kind, paint, tilt }] and the hoops they lean on [x, z, h]. */
export function slotsOf(life) {
  const out = [], hoops = [], docks = []; for (const [x, z, a, n, type = 0] of [...life.racks, ...(life.stands || [])]) {
    const h = a / 100, gap = type === 1 ? 0.62 : type === 2 ? 0.85 : 0.9; for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * gap, px = x / 10 + Math.sin(h) * s, pz = z / 10 + Math.cos(h) * s, k = hash(px, pz), k2 = hash(pz, px + 3); if (type === 0) hoops.push([px, pz, h + Math.PI / 2]); if (type === 2) docks.push([px, pz, h + Math.PI / 2]); if (k > FULL[type]) continue;
      const kind = type === 3 ? 'trail' : type === 1 ? 'scooter' : type === 2 ? 'ebike' : pickKind(k / FULL[0], 0.05), face = h + Math.PI / 2 + (type === 0 && k2 < 0.5 ? Math.PI : 0) + (k2 - 0.5) * (type === 0 ? 0.16 : 0.08), o = type === 0 ? 0.17 : 0; out.push({ rack: type === 0, x: px + Math.sin(h) * o, z: pz + Math.cos(h) * o, h: face, kind, paint: type === 0 ? paintOf(kind, k2 * 97) : type === 1 ? paintOf(kind, hash(x, z) * 97) : '#2f6f6a', tilt: type === 0 ? 0.05 : type === 1 ? 0.12 : 0 });
    }
  } return { slots: out, hoops, docks };
}

export class Cycles {
  /** extra: more slots with a height of their own, such as the bikes in the shop. */
  constructor({ w, ground, scene, life, extra = [] }) {
    Object.assign(this, { w, ground, scene }); const { slots, hoops, docks } = slotsOf(life), F = furnitureOf(w); this.F = F; this.slots = [...slots, ...extra]; this.grid = new Map(); this.rides = []; this.impact = null; this.stock = []; this.clock = 0;
    this.slots.forEach((s, i) => { s.i = i; s.y ??= terrain(w, s.x, s.z) + 0.05; s.item = { kind: 'cycle', own: true, id: i, x: s.x, z: s.z, y: s.y, r: 0.24, h: 0.95, mass: BIKES[s.kind].mass, breakAt: 1.2, broken: false, slot: s, loose: (hit) => this.scatter(s, hit) }; if (!s.wall && !s.lift) F.put(s.item); const k = this.key(s.x, s.z); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(s); s.m = this.matrix(s, new THREE.Matrix4()); s.c = new THREE.Color(s.paint); });
    this.hoops = hoops.map(([x, z, h], id) => { const o = { kind: 'hoop', own: true, id, x, z, r: 0.05, h: 0.85, mass: 22, breakAt: 4.5, broken: false, turn: h }; o.loose = (hit) => this.uproot(o, hit); F.put(o); return o; }); docks.forEach(([x, z, h], id) => { const o = { kind: 'dock', own: true, id, x: x - Math.sin(h) * 0.75, z: z - Math.cos(h) * 0.75, r: 0.12, h: 0.9, mass: 60, breakAt: 6, broken: false, turn: h }; o.loose = (hit) => this.uproot(o, hit); F.put(o); this.hoops.push(o); });
    if (!scene) return; const many = (g, m, n, shade = true) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.castShadow = shade; q.receiveShadow = true; q.count = 0; scene.add(q); return q; };
    this.sets = {}; for (const k of KINDS) { this.sets[k] = [[true, NEAR], [false, MANY]].map(([fine, n]) => { const g = bikeShape(k, fine).clone(), m = many(g, bikeMaterial(k, fine), n); m.turns = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iW', m.turns); m.setColorAt(0, col.set('#fff')); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }); }
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }); const L = propLike('hoop'); this.loops = many(hoopShape(), L, 120); this.posts = many(dockShape(), L, 40); F.on(() => { this.at = null; });
  }
  key(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  matrix(s, m) { return m.compose(P.set(s.x, s.y, s.z), Q.setFromEuler(E.set(-(s.pitch || 0), s.h, -(s.roll ?? s.tilt ?? 0))), ONE); }
  setEnv(tex) { for (const k of KINDS) for (const m of this.sets[k]) if (m.material.isMeshStandardMaterial) { m.material.envMap = tex; m.material.needsUpdate = true; } this.mat.envMap = tex; this.mat.needsUpdate = true; }
  *near(x, z, r) { const a = Math.floor(x / CELL), b = Math.floor(z / CELL), n = Math.ceil(r / CELL); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const s of this.grid.get(`${a + i},${b + j}`) || []) if (hyp(s.x - x, s.z - z) < r) yield s; }

  // ---------------------------------------------------------- taking, riding, dropping
  /** The bike someone on foot could take: { slot } or { ride }. The one they face wins. */
  closest(x, z, y, h, r = 1.35) {
    let best = null, bd = 1e9; const see = (o, k) => { const d = hyp(o.x - x, o.z - z); if (d > r || Math.abs(o.y - (o.lift || 0) - y) > 1.4) return; const f = d + 0.6 * (1 - Math.cos(Math.atan2(o.x - x, o.z - z) - h)); if (f < bd) { bd = f; best = { [k]: o, kind: o.kind, d }; } }; for (const s of this.near(x, z, r)) if (!s.item.broken && !s.wall) see(s, 'slot'); for (const q of this.rides) if (!q.rider && !q.carried) see(q, 'ride'); return best;
  }
  title(t) { return BIKES[t.kind].name; }
  /** A bike of its own from now on: { kind, paint, sim, model }. */
  make(kind, paint, at, slot = null) { const q = { kind, paint, slot, x: at.x, y: at.y, z: at.z, h: at.h, q: null, t: null, age: 0, rider: null, sim: new BikeSim(this.ground, BIKES[kind]), model: this.scene ? bikeModel(kind, paint, this.mat) : null }; q.sim.place(at.x, at.z, at.h, at.y); if (q.model) this.scene.add(q.model.root); this.rides.push(q); this.pose(q); if (this.rides.length > 14) { const old = this.rides.find((r) => !r.rider && r !== q && !r.kept && !r.carried); if (old) this.remove(old); } return q; }
  gone(s) { const o = s.item; o.broken = true; o.taken = true; this.F.fallen.set(`cycle${o.id}`, o); this.unpost(o); this.told?.(o); }
  /** A bike that a friend left somewhere: only its picture. */
  guest(kind, paint) { const model = bikeModel(kind, paint, this.mat); this.scene.add(model.root); return { kind, paint, model }; }
  farewell(q) { this.scene.remove(q.model.root); q.model.dispose(); }
  /** The physics keeps a post for it; that has to go too. */
  unpost(o) { const R = this.impact?.R; if (!R) return; const k = `${Math.floor(o.x / 20)},${Math.floor(o.z / 20)}`, c = R.cells.get(k); if (c) for (let i = c.out.length - 1; i >= 0; i--) if (c.out[i].item === o) { R.remove(c.out[i]); c.out.splice(i, 1); } }
  /** Out of the rack, or up off the ground. Returns the ride. */
  take(t) { const q = t.ride || this.make(t.slot.kind, t.slot.paint, t.slot, t.slot); if (t.slot) { this.gone(t.slot); if (t.slot.ready) { Object.assign(q, t.slot.ready); q.sim.place(q.x, q.z, q.h, q.y); } } this.still(q); for (const r of this.rides) r.kept = r === q; return q; }
  still(q) { if (q.t) { this.impact?.R.remove(q.t); q.t = null; } q.q = null; }
  /** Left standing. */
  park(q) { const s = q.sim; q.rider = null; Object.assign(q, { x: s.x, y: s.y, z: s.z, h: s.h, tilt: q.kind === 'scooter' ? 0.12 : 0.1, roll: undefined, pitch: s.pitch }); s.stop(); q.age = 0; q.kept = true; this.pose(q); }
  /** Thrown down, with the speed it had. */
  spill(q, v = [0, 0, 0], w = null) {
    const s = q.sim, R = this.impact?.R, B = BIKES[q.kind]; q.rider = null; Object.assign(q, { x: s.x, y: s.y, z: s.z, h: s.h }); if (!R) { q.tilt = 1.45; this.pose(q); return; } this.still(q); const side = [0, 0, Math.SQRT1_2, Math.SQRT1_2], a = B.wb / 2, parts = [[R.cylinder(0.025, B.r), 0, B.r, a, side], [R.cylinder(0.025, B.r), 0, B.r, -a, side], [R.box(0.035, B.small ? 0.05 : 0.24, 0.34), 0, B.small ? B.deck : 0.58, -0.03], [R.box(B.grip[0], 0.025, 0.04), 0, B.grip[1], B.grip[2]]]; if (!B.small) parts.push([R.box(0.05, 0.03, 0.12), 0, B.seat[0] - 0.03, B.seat[1]]);
    R.ready(s.x, s.z, v[0], v[2], 9); R.patch(s.x, s.y, s.z); E.set(-(s.pitch || 0), s.h, -(s.roll || 0)); const r = () => Math.random() - 0.5; q.t = R.add({ shape: R.weighted(parts, B.small ? 0.3 : 0.5, `cycle${q.kind}`), x: s.x, y: s.y + 0.03, z: s.z, q: Q.setFromEuler(E).toArray(), mass: B.mass, layer: LAYER.loose, friction: 0.55, bounce: 0.15, spin: 0.5, drag: 0.1, sweep: true, v, w: w || [r() * 4, r() * 3, r() * 5], tag: { kind: 'cycle', light: true, ride: q } }); q.age = 0;
  }
  /** A rack bike that something ran into: it leaves its place as a real thing. */
  scatter(s, hit) { const q = this.make(s.kind, s.paint, s, s), r = () => Math.random() - 0.5; q.sim.roll = s.tilt || 0; this.spill(q, [hit.v[0] * 0.8 + r(), 1.2 + Math.random() * 1.6, hit.v[2] * 0.8 + r()]); return q; }
  /** A hoop or dock torn out of the ground. */
  uproot(o, hit) { const I = this.impact, R = I?.R; if (!R || !I.bits || !this.scene) return; const src = o.kind === 'hoop' ? this.loops : this.posts, m = new THREE.Mesh(src.geometry, src.material), root = new THREE.Group(); m.position.y = -0.42; root.add(m); const r = () => Math.random() - 0.5, f = 0.5, t = R.add({ shape: R.box(o.kind === 'hoop' ? 0.03 : 0.1, 0.42, o.kind === 'hoop' ? 0.36 : 0.08), x: o.x, y: o.y + 0.45, z: o.z, q: [0, Math.sin(o.turn / 2), 0, Math.cos(o.turn / 2)], mass: o.mass, layer: LAYER.bits, friction: 0.6, spin: 0.4, v: [hit.v[0] * f, 1.5, hit.v[2] * f], w: [r() * 6, r() * 4, r() * 6], tag: { kind: 'bit', light: true } }); if (t) I.bits.loose(root, t, { life: 70 }); }
  /** Back to its place in the shop or rack. */
  back(q) { const o = q.slot?.item; this.remove(q); if (o) { o.broken = o.taken = false; this.F.fallen.delete(`cycle${o.id}`); this.at = null; } }
  remove(q) { this.still(q); if (q.model) { this.scene.remove(q.model.root); q.model.dispose(); } this.rides = this.rides.filter((r) => r !== q); }
  /** Back to how it was in the morning. */
  reset() { for (const q of [...this.rides]) this.remove(q); this.at = null; }
  pose(q) { const m = q.model; if (!m) return; m.root.position.set(q.x, q.y, q.z); if (q.q) m.root.quaternion.fromArray(q.q); else m.root.rotation.set(-(q.pitch || 0), q.h, -(q.tilt || 0)); m.pose({ steer: q.q ? 0.3 : 0.12, up: !!q.q }); }
  /** The one being ridden follows its rider. */
  carry(q) { const s = q.sim, m = q.model; q.x = s.x; q.y = s.y; q.z = s.z; q.h = s.h; if (!m) return; m.root.position.set(s.x, s.y - 0.02, s.z); m.root.rotation.set(-s.pitch, s.h, -s.roll); m.pose({ spin: s.spin, turn: s.turn, steer: s.steer, up: true }); }
  update(dt, b) {
    this.clock += dt; for (const q of [...this.rides]) {
      if (q.rider || q.carried) { q.age = 0; continue; } q.age += dt; if (q.t) { const t = q.t; if (t.gone) q.t = null; else { q.x = t.x; q.y = t.y; q.z = t.z; q.q = [...t.q]; if (q.slip !== t.asleep) this.pose(q); if (!t.body.IsActive() && q.age > 1.5) { P.set(0, 0, 1).applyQuaternion(Q.fromArray(q.q)); q.h = Math.atan2(P.x, P.z); } } }
      const d = hyp(q.x - b.x, q.z - b.z); if (d > (q.kept ? 400 : 110) && q.age > 20) { const o = q.slot?.item; this.remove(q); if (o) { o.broken = o.taken = false; this.F.fallen.delete(`cycle${o.id}`); } }
    }
  }

  // ---------------------------------------------------------- drawing
  begin() { this.n = Object.fromEntries(KINDS.map((k) => [k, [0, 0]])); }
  /** One more bike this frame. m: matrix elements. */
  put(kind, m, c, d, spin = 0, turn = 0) { const n = this.n[kind], l = d < FINE && n[0] < NEAR ? 0 : 1, s = this.sets[kind][l]; if (l && n[1] >= MANY) return; const i = n[l]++; s.instanceMatrix.array.set(m, i * 16); s.instanceColor.array.set(c, i * 3); s.turns.array[i * 2] = spin; s.turns.array[i * 2 + 1] = turn; }
  /** Someone else's bike under its rider: x, y, z, h, lean. */
  rider(kind, paint, x, y, z, h, pitch, lean, spin, turn, d) { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(-pitch, h, -lean)), ONE); col.set(paint); this.put(kind, M.elements, [col.r, col.g, col.b], d, spin, turn || 0.001); }
  /** Call after everyone has been drawn. */
  draw(cam) {
    if (!this.n) this.begin(); if (!this.at || hyp(cam.x - this.at[0], cam.z - this.at[1]) > 6) { this.at = [cam.x, cam.z]; this.stock = [...this.near(cam.x, cam.z, SIGHT)].filter((s) => !s.item.broken); const l = [], k = []; for (const o of this.hoops) if (!o.broken && hyp(o.x - cam.x, o.z - cam.z) < 130) (o.kind === 'dock' ? k : l).push(o); for (const [m, list] of [[this.loops, l], [this.posts, k]]) { m.count = Math.min(list.length, m.instanceMatrix.count); m.visible = m.count > 0; for (let i = 0; i < m.count; i++) { const o = list[i]; m.setMatrixAt(i, M.compose(P.set(o.x, (o.y ??= terrain(this.w, o.x, o.z)) + 0.03, o.z), Q.setFromEuler(E.set(0, o.turn, 0)), ONE)); } m.instanceMatrix.needsUpdate = true; } }
    for (const s of this.stock) { const d = hyp(s.x - cam.x, s.z - cam.z) + Math.abs(s.y - cam.y) * 0.5; this.put(s.kind, s.m.elements, [s.c.r, s.c.g, s.c.b], d); }
    for (const k of KINDS) this.sets[k].forEach((m, l) => { const n = this.n[k][l]; m.count = n; m.visible = n > 0; if (n) { for (const a of [m.instanceMatrix, m.instanceColor, m.turns]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } }); this.n = null;
  }
}
/** The post a share e-bike locks to. */
function dockShape() { const o = []; for (const [w, h, d, y, z, c] of [[0.16, 0.8, 0.12, 0.4, 0, '#30383b'], [0.18, 0.06, 0.16, 0.82, 0, '#2f6f6a'], [0.05, 0.06, 0.2, 0.52, 0.12, '#9aa1a3'], [0.62, 0.04, 0.5, 0.02, 0, '#3a4144']]) { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, y, z); g.deleteAttribute('uv'); const q = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.r, q.g, q.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.push(g); } return mergeAll(o); }
import { mergeGeometries as mergeAll } from 'three/addons/utils/BufferGeometryUtils.js';
