/**
 * Real physics near the player, on Jolt. Everything that can be hit, pushed or knocked over close by has a body here:
 * walls, trees, posts, parked cars, traffic, people who fall, loose parts. Positions are kept relative to an origin that
 * follows the player, because single precision gets coarse a few kilometres out.
 *
 * Cars that are being driven (CarSim, traffic on its lanes) are "puppets": before each step their body is given the speed
 * the driving model wants, and after it the difference the contacts made is handed back. So the driving model never has to
 * know about collisions, and contacts still get true masses, spin and friction.
 */
import { terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const LAYER = { ground: 0, wall: 1, puppet: 2, loose: 3, bits: 4, person: 5, lane: 6 }; // lane: traffic that keeps to its lane until something hits it, and so never minds a wall
const PAIRS = [[0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 2], [2, 3], [2, 4], [2, 5], [3, 3], [3, 4], [3, 5], [4, 5], [2, 6], [3, 6], [4, 6]];
const PATCH = 16, STEP = 2, CELL = 20; // ground patches and the size of the squares physics.js keeps its circles in

/** The WebAssembly module. Tests in Node take the build with the binary inside; the game loads it as its own file. */
export async function loadJolt() {
  if (typeof window === 'undefined') return (await import('jolt-physics/wasm-compat')).default();
  const [{ default: init }, { default: url }] = await Promise.all([import('jolt-physics/wasm'), import('jolt-physics/jolt-physics.wasm.wasm?url')]); return init({ locateFile: () => url });
}

export class Rigid {
  constructor(J, ground) {
    this.J = J; this.g = ground; this.w = ground.w; const L = 7, S = new J.JoltSettings(), pairs = new J.ObjectLayerPairFilterTable(L); for (const [a, b] of PAIRS) pairs.EnableCollision(a, b);
    const still = new J.BroadPhaseLayer(0), move = new J.BroadPhaseLayer(1), broad = new J.BroadPhaseLayerInterfaceTable(L, 2); for (let i = 0; i < L; i++) broad.MapObjectToBroadPhaseLayer(i, i < 2 ? still : move);
    S.mObjectLayerPairFilter = pairs; S.mBroadPhaseLayerInterface = broad; S.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 2, pairs, L); S.mMaxBodies = 4096; S.mMaxBodyPairs = 8192; S.mMaxContactConstraints = 4096;
    this.jolt = new J.JoltInterface(S); J.destroy(S); this.sys = this.jolt.GetPhysicsSystem(); this.bi = this.sys.GetBodyInterface();
    this.v = new J.Vec3(); this.v2 = new J.Vec3(); this.r = new J.RVec3(); this.q = new J.Quat(0, 0, 0, 1); this.origin = [0, 0, 0]; this.bodies = new Map(); this.patches = new Map(); this.cells = new Map(); this.hits = []; this.solids = new Set(); this.clock = 0; this.listeners = []; this.groups = 0; this.awake = 0; this.ms = 0; this.shapes = new Map();
    this.listen();
  }
  /** Contacts are noted during the step and dealt with after it, because bodies must not change while Jolt is working. */
  listen() {
    const J = this.J, on = new J.ContactListenerJS(), at = (p) => this.bodies.get(p);
    on.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
    on.OnContactAdded = (p1, p2, m, s) => {
      const b1 = J.wrapPointer(p1, J.Body), b2 = J.wrapPointer(p2, J.Body), A = at(b1.GetID().GetIndexAndSequenceNumber()), B = at(b2.GetID().GetIndexAndSequenceNumber()); if (!A || !B || !(A.hear || B.hear)) return;
      const M = J.wrapPointer(m, J.ContactManifold), n = M.mWorldSpaceNormal, nx = n.GetX(), ny = n.GetY(), nz = n.GetZ(), many = Math.max(1, M.mRelativeContactPointsOn1.size()); let x = 0, y = 0, z = 0; for (let i = 0; i < many; i++) { const c = M.GetWorldSpaceContactPointOn1(i); x += c.GetX() / many; y += c.GetY() / many; z += c.GetZ() / many; }
      const speed = (b) => { const v = b.IsStatic() ? null : b.GetLinearVelocity(); if (!v) return [0, 0, 0]; const vx = v.GetX(), vy = v.GetY(), vz = v.GetZ(), w = b.GetAngularVelocity(), wx = w.GetX(), wy = w.GetY(), wz = w.GetZ(), o = b.GetCenterOfMassPosition(), rx = x - o.GetX(), ry = y - o.GetY(), rz = z - o.GetZ(); return [vx + wy * rz - wz * ry, vy + wz * rx - wx * rz, vz + wx * ry - wy * rx]; };
      const a = speed(b1), b = speed(b2), rel = (a[0] - b[0]) * nx + (a[1] - b[1]) * ny + (a[2] - b[2]) * nz, set = J.wrapPointer(s, J.ContactSettings); // the normal points from 1 to 2, so closing speed is positive
      if (rel > 4) set.mCombinedRestitution = Math.min(set.mCombinedRestitution, 0.6 / rel); // metal and bone fold at speed instead of bouncing
      const hit = { a: A, b: B, x: x + this.origin[0], y: y + this.origin[1], z: z + this.origin[2], nx, ny, nz, rel, va: a, vb: b }; let pass = false; for (const f of [A.meet, B.meet]) if (f && f(hit, set)) pass = true; if (A.rig && A.rig === B.rig) pass = true; if (pass) set.mIsSensor = hit.pass = true; if (rel > 0.4) this.hits.push(hit);
    };
    on.OnContactPersisted = (p1, p2, m, s) => { const A = at(J.wrapPointer(p1, J.Body).GetID().GetIndexAndSequenceNumber()), B = at(J.wrapPointer(p2, J.Body).GetID().GetIndexAndSequenceNumber()); if (A?.gone || B?.gone || A?.rig && A.rig === B?.rig || A?.item?.broken || B?.item?.broken || A?.snap || B?.snap || A?.item?.own && B?.light || B?.item?.own && A?.light) J.wrapPointer(s, J.ContactSettings).mIsSensor = true; };
    on.OnContactRemoved = () => {}; this.sys.SetContactListener(on); this.heard = on;
  }
  onHit(f) { this.listeners.push(f); }

  // ---------------------------------------------------------- shapes and bodies
  /** A shape from settings, cached under `key`, so every bin or fence board shares one. */
  shape(key, make) { let s = key && this.shapes.get(key); if (s) return s; const set = make(), r = set.Create(); if (r.HasError()) throw new Error(`shape ${key}: ${r.GetError().c_str()}`); s = r.Get(); s.AddRef(); this.J.destroy(set); if (key) this.shapes.set(key, s); return s; }
  box(hx, hy, hz, r = 0.03) { const J = this.J, k = [hx, hy, hz].map((v) => Math.max(0.02, Math.round(v * 200) / 200)); return this.shape(`b${k}`, () => { const v = new J.Vec3(...k), s = new J.BoxShapeSettings(v, Math.min(r, ...k.map((q) => q * 0.5))); J.destroy(v); return s; }); }
  capsule(half, rad) { return this.shape(`c${half.toFixed(3)},${rad.toFixed(3)}`, () => new this.J.CapsuleShapeSettings(half, rad)); }
  cylinder(half, rad) { return this.shape(`y${half.toFixed(3)},${rad.toFixed(3)}`, () => new this.J.CylinderShapeSettings(half, rad, Math.min(0.03, rad * 0.4, half * 0.4))); }
  ball(r) { return this.shape(`s${r}`, () => new this.J.SphereShapeSettings(r)); }
  /** Several shapes as one whose weight sits at a chosen height. */
  weighted(list, y, key) { const J = this.J, whole = this.many(list, `${key}w`), c = whole.GetCenterOfMass(), dy = y - c.GetY(); return this.shape(key, () => { const inner = new J.StaticCompoundShapeSettings(), p = new J.Vec3(), r = new J.Quat(0, 0, 0, 1); list.forEach(([s, a, b, d, q = [0, 0, 0, 1]], i) => { p.Set(a, b, d); r.Set(...q); inner.AddShapeShape(p, r, s, i); }); p.Set(0, dy, 0); const o = new J.OffsetCenterOfMassShapeSettings(p, inner); J.destroy(p); J.destroy(r); return o; }); }
  /** A shape moved and turned inside its body. The caller owns the result. */
  moved(shape, x, y, z, q = [0, 0, 0, 1], key = '') { return this.many([[shape, x, y, z, q]], key); }
  /** Several shapes as one: [[shape, x, y, z, quat]]. */
  many(list, key = '') { const J = this.J; return this.shape(key, () => { const c = new J.StaticCompoundShapeSettings(), p = new J.Vec3(), r = new J.Quat(0, 0, 0, 1); list.forEach(([s, x, y, z, q = [0, 0, 0, 1]], i) => { p.Set(x, y, z); r.Set(...q); c.AddShapeShape(p, r, s, i); }); J.destroy(p); J.destroy(r); return c; }); }
  /** Points [x, y, z, …] wrapped in the smallest convex skin. */
  hull(points, r = 0.01, key = '') { const J = this.J; return this.shape(key, () => { const s = new J.ConvexHullShapeSettings(), v = new J.Vec3(); for (let i = 0; i < points.length; i += 3) { v.Set(points[i], points[i + 1], points[i + 2]); s.mPoints.push_back(v); } s.mMaxConvexRadius = r; J.destroy(v); return s; }); }
  /**
   * o: { shape, x, y, z, q, layer, mass, still, asleep, friction, bounce, gravity, sweep, drag, spin, v, w, tag }.
   * Returns a Thing: { x, y, z, q } in world space after every step, plus the methods below.
   */
  add(o) {
    const J = this.J, O = this.origin, p = new J.RVec3(o.x - O[0], o.y - O[1], o.z - O[2]), q = new J.Quat(...(o.q || [0, 0, 0, 1])), still = !!o.still, S = new J.BodyCreationSettings(o.shape, p, q, still ? J.EMotionType_Static : J.EMotionType_Dynamic, o.layer ?? (still ? LAYER.wall : LAYER.loose));
    S.mFriction = o.friction ?? 0.6; S.mRestitution = o.bounce ?? 0.12; if (!still) { S.mGravityFactor = o.gravity ?? 1; S.mLinearDamping = o.drag ?? 0.03; S.mAngularDamping = o.spin ?? 0.08; S.mMaxAngularVelocity = 30; S.mMaxLinearVelocity = 120; if (o.sweep) S.mMotionQuality = J.EMotionQuality_LinearCast; if (o.mass) { S.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; S.mMassPropertiesOverride.mMass = o.mass; } if (o.inertia) S.mInertiaMultiplier = o.inertia; if (o.group) S.mCollisionGroup = o.group; }
    const b = this.bi.CreateBody(S); J.destroy(S); J.destroy(p); J.destroy(q); if (!b || !J.getPointer(b)) return null; const id = b.GetID(), key = id.GetIndexAndSequenceNumber(), t = Object.assign(o.tag || {}, { mass: o.mass || 0, body: b, id: new J.BodyID(key), key, x: o.x, y: o.y, z: o.z, q: o.q ? [...o.q] : [0, 0, 0, 1], still, asleep: !!o.asleep || still, gone: false });
    this.bi.AddBody(t.id, still || o.asleep ? J.EActivation_DontActivate : J.EActivation_Activate); this.bodies.set(key, t); if (!still) this.solids.add(t); if (o.v || o.w) this.push(t, o.v || [0, 0, 0], o.w || [0, 0, 0]); return t;
  }
  remove(t) { if (!t || t.gone) return; t.gone = true; this.bi.RemoveBody(t.id); this.bi.DestroyBody(t.id); this.J.destroy(t.id); this.bodies.delete(t.key); this.solids.delete(t); t.body = null; }
  push(t, v, w) { this.v.Set(...v); this.v2.Set(...(w || [0, 0, 0])); this.bi.SetLinearAndAngularVelocity(t.id, this.v, this.v2); }
  kick(t, ix, iy, iz, x, y, z) { this.v.Set(ix, iy, iz); this.bi.ActivateBody(t.id); if (x === undefined) this.bi.AddImpulse(t.id, this.v); else { this.r.Set(x - this.origin[0], y - this.origin[1], z - this.origin[2]); this.bi.AddImpulse(t.id, this.v, this.r); } }
  speed(t) { const v = t.body.GetLinearVelocity(), o = [v.GetX(), v.GetY(), v.GetZ()], w = t.body.GetAngularVelocity(); return [...o, w.GetX(), w.GetY(), w.GetZ()]; }
  place(t, x, y, z, q, wake = true) { this.r.Set(x - this.origin[0], y - this.origin[1], z - this.origin[2]); this.q.Set(...q); this.bi.SetPositionAndRotation(t.id, this.r, this.q, wake ? this.J.EActivation_Activate : this.J.EActivation_DontActivate); t.x = x; t.y = y; t.z = z; t.q = q; }
  gravity(t, k) { this.bi.SetGravityFactor(t.id, k); }
  grip(t, k) { this.bi.SetFriction(t.id, k); }
  sleep(t) { this.bi.DeactivateBody(t.id); }
  layer(t, l) { this.bi.SetObjectLayer(t.id, l); }
  read(t) { const p = t.body.GetPosition(); t.x = p.GetX() + this.origin[0]; t.y = p.GetY() + this.origin[1]; t.z = p.GetZ() + this.origin[2]; const q = t.body.GetRotation(); t.q[0] = q.GetX(); t.q[1] = q.GetY(); t.q[2] = q.GetZ(); t.q[3] = q.GetW(); }

  // ---------------------------------------------------------- the city around moving things
  /** Follow the player. The origin only jumps now and then, and everything moves with it. */
  follow(x, y, z) {
    const O = this.origin; if (Math.abs(x - O[0]) < 260 && Math.abs(z - O[2]) < 260 && Math.abs(y - O[1]) < 200) return; const n = [Math.round(x), Math.round(y), Math.round(z)], d = n.map((v, i) => O[i] - v), J = this.J; this.origin = n;
    for (const t of this.bodies.values()) { const p = t.body.GetPosition(); this.r.Set(p.GetX() + d[0], p.GetY() + d[1], p.GetZ() + d[2]); this.bi.SetPosition(t.id, this.r, J.EActivation_DontActivate); }
  }
  /** A square of ground to land on. Made when something first comes near; bridges get their own at their own height. */
  patch(x, y, z) {
    const g = this.g, i = Math.floor(x / PATCH), j = Math.floor(z / PATCH), near = (g.decks.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []).length > 0, k = `${i},${j},${near ? Math.round(y / 5) : ''}`, had = this.patches.get(k); if (had) { had.used = this.clock; return; }
    const J = this.J, n = PATCH / STEP, x0 = i * PATCH, z0 = j * PATCH, H = []; let base = 1e9; for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const h = g.height(x0 + a * STEP, z0 + b * STEP, near ? y + 1.5 : terrain(this.w, x0 + a * STEP, z0 + b * STEP) + 0.5); H.push(h); base = Math.min(base, h); }
    const L = new J.TriangleList(), t = new J.Triangle(), at = (c, a, b) => { const v = t.get_mV(c); v.x = a * STEP; v.y = H[b * (n + 1) + a] - base; v.z = b * STEP; }; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { at(0, a, b); at(1, a, b + 1); at(2, a + 1, b); L.push_back(t); at(0, a + 1, b); at(1, a, b + 1); at(2, a + 1, b + 1); L.push_back(t); }
    const s = new J.MeshShapeSettings(L), r = s.Create(), shape = r.Get(); shape.AddRef(); J.destroy(L); J.destroy(t); J.destroy(s); const thing = this.add({ shape, x: x0, y: base, z: z0, still: true, layer: LAYER.ground, friction: 0.75, tag: { kind: 'ground' } }); shape.Release(); if (thing) this.patches.set(k, { thing, used: this.clock });
  }
  /** Walls and posts of one 20 m square, as physics.js knows them. Parked cars are left to crash.js. */
  cell(i, j) {
    const g = this.g, w = this.w, k = `${i},${j}`, had = this.cells.get(k), src = g.solid.get(k), F = g.furniture, posts = []; if (F) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const c = F.cells.get((i * 2 + a) * 65536 + j * 2 + b); if (c) posts.push(c); } const n = (src?.length || 0) * 1000 + posts.reduce((q, c) => q + c.length, 0); if (had) { had.used = this.clock; if (had.src === src && had.n === n) return false; this.drop(k, had); } const out = [];
    for (const s of src || []) { if (s[3] === 1.5) continue; const up = s.length > 4, y = up ? Math.max(s[5], terrain(w, s[0], s[1])) : terrain(w, s[0], s[1]), h = up ? s[4] - y : Math.min(s[3], 6); if (h < 0.1) continue; const t = s.item ? this.post(s.item, s) : this.add({ shape: this.cylinder(h / 2, s[2]), x: s[0], y: y + h / 2 - 0.1, z: s[1], still: true, friction: 0.5, tag: { kind: s[3] === 9 ? 'tree' : 'post', solid: s } }); if (t) out.push(t); }
    for (const c of posts) for (const o of c) if (!o.broken) { const t = this.post(o); if (t) out.push(t); }
    for (const b of g.near(i * CELL + 1, j * CELL + 1)) { if (g.pass.has(b) || Math.floor(w.buildings[b][6][0] / 10 / CELL) !== i && (this.built ||= new Map()).get(b)?.gone === false) continue; if ((this.built ||= new Map()).get(b)?.gone === false) continue; const t = this.building(b); if (t) { this.built.set(b, t); t.used = this.clock; } }
    this.cells.set(k, { out, src, n, used: this.clock }); return true;
  }
  /** A lamp, sign or signal. It holds up to the speed its base is made for; faster than that it lets go and `snapped` deals with it. */
  post(o, c) {
    const x = c ? c[0] : o.x, z = c ? c[1] : o.z, rad = c ? c[2] : o.r, y = c ? terrain(this.w, x, z) : (o.y ??= terrain(this.w, x, z)), h = Math.min(c ? c[3] : o.h, 5), t = this.add({ shape: this.cylinder(h / 2, Math.max(0.05, rad)), x, y: y + h / 2 - 0.1, z, still: true, friction: 0.4, tag: { kind: 'furniture', item: o, hear: true, wide: rad + 0.05 } }); if (!t) return null;
    t.meet = (hit) => { if (o.broken) return true; if (o.own && (hit.a === t ? hit.b : hit.a).light) return true; /* a loose bike pinned between a car and the next bike in the rack would stop the car like a wall */ const [other, v] = hit.a === t ? [hit.b, hit.vb] : [hit.a, hit.va], fast = Math.hypot(v[0], v[2]), kg = other.mass || 80; if (fast * Math.min(1, kg / 900) < o.breakAt) return false; if (!t.snap) { t.snap = { other, v, x: hit.x, y: hit.y, z: hit.z, kg }; (this.snaps ||= []).push(t); } return true; }; return t;
  }
  drop(k, c) { for (const t of c.out) this.remove(t); this.cells.delete(k); }
  /** Outer walls as thick slabs set just inside the outline, so nothing fast slips between two of them. */
  building(i) {
    const b = this.w.buildings[i], r = this.g.rings?.get(i) || b[6], n = r.length / 2; let area = 0, cx = 0, cz = 0; for (let k = 0, j = n - 1; k < n; j = k++) { area += r[2 * j] * r[2 * k + 1] - r[2 * k] * r[2 * j + 1]; cx += r[2 * k] / 10 / n; cz += r[2 * k + 1] / 10 / n; } const turn = area > 0 ? 1 : -1; let lo = 1e9, hi = -1e9; for (let k = 0; k < n; k++) { const t = terrain(this.w, r[2 * k] / 10, r[2 * k + 1] / 10); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const y0 = lo - 1 + b[2] / 10, y1 = hi + Math.max(2, b[1] / 10), hy = (y1 - y0) / 2, parts = []; for (let k = 0, j = n - 1; k < n; j = k++) { const ax = r[2 * j] / 10, az = r[2 * j + 1] / 10, dx = r[2 * k] / 10 - ax, dz = r[2 * k + 1] / 10 - az, l = Math.hypot(dx, dz); if (l < 0.15) continue; const a = Math.atan2(dx, dz), th = Math.min(0.35, l), nx = (-dz / l) * turn, nz = (dx / l) * turn; parts.push([this.box(th, hy, l / 2, 0.02), ax + dx / 2 + nx * th - cx, 0, az + dz / 2 + nz * th - cz, [0, Math.sin(a / 2), 0, Math.cos(a / 2)]]); }
    if (!parts.length) return null; const shape = this.many(parts), t = this.add({ shape, x: cx, y: y0 + hy, z: cz, still: true, friction: 0.55, tag: { kind: 'building', index: i } }); shape.Release(); return t;
  }
  /** Keep the squares around a moving thing ready: a few new ones per frame, those straight ahead first. */
  ready(x, z, vx = 0, vz = 0, most = 6) { let n = 0; for (const t of [0, 0.35, 0.8, 1.4]) { const i = Math.floor((x + vx * t) / CELL), j = Math.floor((z + vz * t) / CELL); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (n >= most && t > 0) return; if (this.cell(i + a, j + b)) n++; } } }
  tidy() { for (const [k, p] of this.patches) if (this.clock - p.used > 6) { this.remove(p.thing); this.patches.delete(k); } for (const [k, c] of this.cells) if (this.clock - c.used > 6) this.drop(k, c); if (this.built) for (const [i, t] of this.built) { const b = this.w.buildings[i][6]; if (Math.hypot(b[0] / 10 - this.at[0], b[1] / 10 - this.at[2]) > 260) { this.remove(t); this.built.delete(i); } } }

  // ---------------------------------------------------------- one step
  step(dt, x, y, z) {
    const t0 = performance.now(); this.clock += dt; this.at = [x, y, z]; this.follow(x, y, z); let n = 0;
    for (const t of this.solids) { if (t.puppet || !t.body.IsActive()) continue; n++; this.patch(t.x, t.y, t.z); const v = t.body.GetLinearVelocity(), vx = v.GetX(), vz = v.GetZ(); if (!t.light) this.ready(t.x, t.z, vx, vz, 4); if (Math.abs(vx) + Math.abs(vz) > 4) this.patch(t.x + vx * 0.3, t.y, t.z + vz * 0.3); const a = t.x / PATCH, b = t.z / PATCH, fa = a - Math.floor(a), fb = b - Math.floor(b); if (fa < 0.2 || fa > 0.8) this.patch(t.x + (fa < 0.5 ? -4 : 4), t.y, t.z); if (fb < 0.2 || fb > 0.8) this.patch(t.x, t.y, t.z + (fb < 0.5 ? -4 : 4)); }
    this.awake = n; this.jolt.Step(dt, clamp(Math.round(dt * 60), 1, 3)); for (const t of this.solids) if (t.puppet || t.body.IsActive()) { this.read(t); t.rest = 0; } else t.rest = (t.rest || 0) + dt;
    if (this.snaps?.length) { const l = this.snaps; this.snaps = []; for (const t of l) { if (!t.gone) this.remove(t); this.snapped?.(t.item, t.snap); } }
    const H = this.hits; this.hits = []; for (const h of H) for (const f of this.listeners) f(h); if ((this.sweep = (this.sweep || 0) + dt) > 1) { this.sweep = 0; this.tidy(); } this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
  /** Gives a puppet the motion its driving model wants. After the step, `slip` is what contacts changed. */
  steer(t, x, y, z, q, v, w) { this.place(t, x, y, z, q); this.push(t, v, w); t.asked = [...v, ...w]; }
  slip(t) { const s = this.speed(t), a = t.asked; return s.map((v, i) => v - a[i]); }
}
