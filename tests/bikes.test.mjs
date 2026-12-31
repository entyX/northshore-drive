// Bikes, e-bikes and e-scooters: how they ride, how rides end, and where they stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { w, roads, game, random } from './city.mjs';
import { Ground } from '../src/physics.js';
import { Walker } from '../src/walker.js';
import { Traffic } from '../src/traffic.js';
import { People } from '../src/people.js';
import { addShop, stock, out, into, within, H, DOOR, SIDE, BACK, RACK } from '../src/bikeshop.js';
import { CarSim } from '../src/physics.js';
import { CARS, buildCar } from '../src/vehicles.js';
import { loadJolt } from '../src/rigid.js';
import { Impact } from '../src/impact.js';
import { Cycles, slotsOf } from '../src/cycles.js';
import { BikeSim, ridePose } from '../src/riding.js';
import { BIKES, KINDS, bikeShape, bikeModel, pickKind } from '../src/bikeshapes.js';
import { turns, spread } from '../src/rig.js';
import { SHOP } from '../src/footpaths.js';
const G = game(), g = G.ground, J = await loadJolt(), dt = 1 / 60, GO = { throttle: 1, brake: 0, steer: 0 }, STOP = { throttle: 0, brake: 1, steer: 0 }, read = (n) => JSON.parse(gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url)))), rides = read('rides.json'), life = read('life.json');
const flat = { w, height: () => 0, kind: () => 1, onDeck: () => true, hit: () => null, decks: new Map(), grip: 0.9 }, on = (kind, v = 0) => { const s = new BikeSim(flat, BIKES[kind]); s.vf = v; return s; }, run = (s, secs, inp) => { for (let t = 0; t < secs; t += dt) s.step(dt, inp); return s; };
/** Somewhere open with clear, level ground ahead. */
const [X, Z] = (() => { for (let i = 0; i < 4000; i++) { const x = -2400 + (i * 137.7) % 4600, z = -1800 + (i * 91.3) % 3600, y = g.height(x, z, 1e4); let ok = true; for (let d = -8; d < 45 && ok; d += 2) for (const s of [-5, 0, 5]) if (g.hit(x + s, z + d, 2.5, y) || g.furniture.hit(x + s, z + d, 2.5, y) || Math.abs(g.height(x + s, z + d, y) - y) > 0.5 || g.kind(x + s, z + d, y) === 3) { ok = false; break; } if (ok) return [x, z]; } throw new Error('no open ground'); })();

test('each kind reaches a believable speed, sprinting is faster, and brakes stop it', () => {
  const top = {}; for (const k of KINDS) { const v = run(on(k), 22, GO).vf, s = run(on(k), 9, { ...GO, sprint: true }).vf; top[k] = v; assert.ok(k === 'scooter' ? Math.abs(v * 2.237 - 50) < 0.5 : v > 6.5 && v < 13.5, `${k} ${v}`); if (BIKES[k].legs[1] && !BIKES[k].power) assert.ok(s > v, `${k} sprint ${s} against ${v}`); const b = on(k, 7); run(b, 0.2, STOP); let z = b.z; run(b, 3, STOP); assert.ok(b.z - z < 7 && Math.abs(b.vf) < 1.3, `${k} stops in ${b.z - z}`); }
  assert.ok(top.ebike > top.road && top.road > top.city);
  const down = new BikeSim({ ...flat, height: (x, z) => -z * 0.12 }, BIKES.scooter); down.place(0, 0, 0); run(down, 25, GO); assert.ok(down.vf * 2.237 < 50.5, `downhill ${down.vf}`); const quick = run(on('scooter'), 5, GO).vf; assert.ok(quick > 11, `after 5 s ${quick}`);
});
test('a bike leans into its turn, comes round, stands up again, and does not fall in a normal bend', () => {
  for (const k of KINDS) { const s = on(k, 6.5); run(s, 0.12, { ...GO, throttle: 0.3, steer: 1 }); const early = s.steer; run(s, 1.4, { ...GO, throttle: 0.3, steer: 1 }); assert.ok(s.lean > 0.3 && s.lean < 0.8, `${k} leans ${s.lean}`); assert.ok(s.h > 0.6, `${k} turned ${s.h}`); assert.ok(early < 0.1, 'the bar does not lead the lean'); assert.equal(s.crash, null); run(s, 1.2, { ...GO, throttle: 0.3 }); assert.ok(Math.abs(s.lean) < 0.05); }
  const slow = on('city', 1); run(slow, 3, { throttle: 0.15, brake: 0, steer: 1 }); assert.ok(Math.abs(slow.h) > 1.2, 'turns round at walking pace');
});
test('hands and feet reach what they hold through a whole turn of the pedals', () => {
  for (const k of KINDS) for (let t = 0; t < 6.28; t += 0.4) { const S = BIKES[k], P = ridePose(new Float32Array(28), S, { turn: t, effort: 1 }), W = spread(turns(P), [P[0], P[1], P[2]], { x: 0, y: 0, z: 0, h: 0 }); assert.ok([...W.p, ...W.q].every(Number.isFinite)); const low = [W.p[4 * 3], W.p[4 * 3 + 1], W.p[4 * 3 + 2]], d = Math.hypot(low[1] - S.grip[1] - 0.03, low[2] - S.grip[2]); assert.ok(d < 0.42, `${k} elbow ${d} m from the grip`); if (S.crank) { const y = S.crank[0] - Math.cos(t) * S.crank[2] + 0.093, z = S.crank[1] - Math.sin(t) * S.crank[2] - 0.055; assert.ok(Math.hypot(W.p[28] - y, W.p[29] - z) < 0.06, `${k} foot off the pedal`); } else assert.ok(Math.abs(W.p[28] - S.deck - 0.087) < 0.05); }
});
test('a hop leaves the ground and lands; a wall at speed ends the ride, a nudge does not', () => {
  const s = on('trail', 6); s.step(dt, { ...GO, hop: true }); assert.ok(s.air); run(s, 1, GO); assert.ok(!s.air && s.y === 0 && !s.crash); const at = (v) => { const b = new BikeSim({ ...flat, hit: (x, z, r) => (z > 10 - r ? [0, -1, z - 10 + r] : null) }, BIKES.hybrid); b.vf = v; run(b, 4, { throttle: 0, brake: 0, steer: 0 }); return b; }; assert.ok(at(8).crash.v > 5); assert.equal(at(2.4).crash, null);
});
test('shapes have paint, moving parts and nothing broken, and far ones are light', () => { for (const k of KINDS) { const a = bikeShape(k, true), b = bikeShape(k, false); for (const q of [a, b]) { assert.ok(q.attributes.position.array.every(Number.isFinite)); assert.ok(q.attributes.normal.array.every(Number.isFinite)); q.computeBoundingBox(); assert.ok(q.boundingBox.min.y > -0.03 && q.boundingBox.max.y < 1.25, `${k} ${q.boundingBox.min.y}`); } assert.ok(b.attributes.position.count / 3 < 1700); assert.ok(a.attributes.position.count / 3 < 9000); assert.ok(a.attributes.aW.array.some((v) => v === 1)); const m = bikeModel(k, '#ff0000', null); m.pose({ spin: 1, turn: 2, steer: 0.3 }); m.dispose(); } const n = {}; for (let i = 0; i < 1000; i++) { const k = pickKind(i / 1000); n[k] = (n[k] || 0) + 1; } for (const k of KINDS) assert.ok(n[k] > 40, `${k} ${n[k]}`); });
test('racks stand clear of walls, roads and each other, thickest round the bike shop, and by schools', () => {
  const { slots } = slotsOf({ racks: [], stands: rides.stands }), near = (x, z, r) => slots.filter((s) => Math.hypot(s.x - x, s.z - z) < r).length; assert.ok(slots.length > 700, `${slots.length}`); for (const s of slots) { assert.ok(!g.hit(s.x, s.z, 0.15, g.height(s.x, s.z, 1e4)), `bike in a wall at ${s.x} ${s.z}`); const n = roads.nearest(s.x, s.z, 16, 1); assert.ok(!n || w.edges[n.e][8] & 1 || n.d > w.edges[n.e][6] / 10, `bike in the road at ${s.x} ${s.z}, ${n?.d} from the middle of a street`); }
  const shop = near(...SHOP, 150); assert.ok(shop > 90, `${shop} by the shop`); for (const p of w.pois.filter((q) => q[1] === 'food').filter((_, i) => i % 9 === 0)) if (Math.hypot(p[2] - SHOP[0], p[3] - SHOP[1]) > 700) assert.ok(near(p[2], p[3], 150) < shop); const schools = w.pois.filter((p) => p[1] === 'school'); assert.ok(schools.filter((p) => near(p[2], p[3], 160) > 1).length > schools.length * 0.7);
});
const stage = (kind, n) => { const sim = new CarSim(g); sim.spec = CARS[2]; sim.place(X, Z, 0); const car = { sim, spec: CARS[2], vis: buildCar(CARS[2], null, 1) }, player = { driving: true, walking: false, car, walker: { x: 1e5, y: 0, z: 0 }, get body() { return sim; } }, fleet = { w, list: [car], lot: new Map(), parked: () => false, unpark() {}, park() {}, pose() {} }; const C = new Cycles({ w, ground: g, life: { racks: [], stands: [[Math.round(X * 10), Math.round((Z + 12) * 10), Math.round(Math.PI * 50), n, kind]] } }), I = new Impact({ J, ground: g, player, people: {}, fleet, traffic: { list: [], kinds: [] } }); C.impact = I; return { sim, C, I, run(s) { for (let t = 0; t < s; t += dt) { sim.step(dt, { throttle: 0, brake: 0, steer: 0 }); I.update(dt); C.update(dt, sim); } } }; };
test('a car goes through a rack: bikes fly, the car drives on', () => {
  const S = stage(1, 9); S.sim.vf = 15; assert.ok(S.C.slots.length > 4); S.run(1.3); const hit = S.C.slots.filter((s) => s.item.broken).length; assert.ok(hit >= 2, `${hit} scooters struck`); assert.equal(S.C.rides.length, hit); assert.ok(S.sim.vf > 9, `the car left at ${S.sim.vf}`); assert.ok(S.sim.z > Z + 14); S.run(4); for (const q of S.C.rides) { assert.ok([q.x, q.y, q.z].every(Number.isFinite)); assert.ok(q.y > g.height(q.x, q.z, q.y + 1) - 0.4, 'bike under the ground'); } S.I.clear(); g.furniture.reset(); S.C.reset(); assert.ok(S.C.slots.every((s) => !s.item.broken));
});
test('the bike shop: in through the door on foot and by bike, walls and glass hold, bikes inside can be taken, a car stays out', () => {
  const ground = new Ground(w); addShop(ground); const at = (x, z) => out(x, z), W = new Walker(ground), head = (dx, dz) => { const [a, b] = at(0, 0), [c, d] = at(dx, dz); return [c - a, d - b]; };
  const go = (x0, z0, dx, dz, secs) => { const [X, Z] = at(x0, z0); W.place(X, Z, 0, ground.height(X, Z, 15)); const [mx, mz] = head(dx, dz); for (let t = 0; t < secs; t += dt) W.step(dt, { mx, mz }); return into(W.x, W.z); };
  let p = go(DOOR, 6, 0, -1, 5); assert.ok(p[1] < -2.5 && Math.abs(p[0] - DOOR) < 0.5, `stopped at ${p}`); assert.ok(Math.abs(W.y - 13.93) < 0.06, `floor at ${W.y}`); p = go(4, 1.2, 0, -1, 3); assert.ok(p[1] > 0.1, `through the window: ${p}`); p = go(0, -3, 1, 0, 6); assert.ok(p[0] < SIDE - 0.1, `through the wall: ${p}`); p = go(-0.8, -6.5, 0, -1, 6); assert.ok(p[1] > BACK, `through the back: ${p}`); p = go(-11.5, 1.1, 1, 0, 6); assert.ok(p[0] > -6 && Math.abs(W.y - 13.93) < 0.06, `up the ramp: ${p} ${W.y}`);
  const s = new BikeSim(ground, BIKES.hybrid), [X, Z] = at(DOOR, 8); s.place(X, Z, H + Math.PI); for (let t = 0; t < 7 && into(s.x, s.z)[1] > -3; t += dt) s.step(dt, { throttle: s.vf > 3 ? 0 : 1, brake: 0, steer: 0 }); assert.ok(!s.crash, 'fell off on the way in'); assert.ok(within(s.x, s.z), `rode to ${into(s.x, s.z)}`);
  const list = stock(); assert.ok(list.length > 14); assert.ok(list.filter((q) => !q.wall).length > 6); for (const q of list) assert.ok(within(q.x, q.z, 0.05), 'a bike outside the shop'); const C = new Cycles({ w, ground, life: { racks: [], stands: [] }, extra: list }), one = list.find((q) => !q.wall), t = C.closest(one.x, one.z, 13.93, 0); assert.ok(t?.slot && !t.slot.wall); C.take(t); C.reset();
  // the two-tier rack: a bike straight above a bike in every bay, and both can be had from the floor
  const low = list.filter((q) => !q.wall && !q.lift && q.kind !== 'scooter'), high = list.filter((q) => q.lift); assert.equal(high.length, RACK.n); assert.equal(low.length, RACK.n); for (const q of high) assert.ok(low.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.01 && q.y - o.y > 1.2 && q.y - o.y < 1.6), 'nothing under an upper bike');
  const D = new Cycles({ w, ground, life: { racks: [], stands: [] }, extra: stock() }), [ax, az] = at(4.5, RACK.z - 2 * RACK.gap), a = D.closest(ax, az, 13.93, H + Math.PI / 2); assert.equal(a.slot.lift, 0); D.take(a); const c = D.closest(low[2].x, low[2].z, 13.93, H + Math.PI / 2, 0.3); assert.equal(c.slot?.lift, RACK.up); const q = D.take(c); assert.ok(Math.abs(q.sim.y - 13.93) < 0.06, `the upper bike comes down to ${q.sim.y}`); let out_ = false; for (let t = 0; t < 6 && !out_; t += dt) { const [x, z] = into(q.sim.x, q.sim.z), to = Math.atan2(DOOR - x, 1.5 - z) + H, e = Math.atan2(Math.sin(to - q.sim.h), Math.cos(to - q.sim.h)); q.sim.step(dt, { throttle: q.sim.vf < 2.2 ? 1 : 0, brake: 0, steer: Math.max(-1, Math.min(1, e * 3)) }); out_ = z > 0.8; } assert.ok(out_ && !q.sim.crash, `could not ride out: ${into(q.sim.x, q.sim.z)}`);
});
test('riders in the street keep to the right-hand edge, move along, stop at red lights and do not hold up traffic', () => {
  const save = Math.random, R = random(5); Math.random = R; try {
    const T = new Traffic(w, roads, g, { add() {}, remove() {} }); T.max = 30; const P = new People({ w, ground: g, roads, random: R }), eye = { x: 30, z: -690, h: 0 }; let n = 0, v = 0, off = 0, cars = 0, cv = 0, red = 0; const ids = new Set();
    for (let k = 0; k < 30 * 60; k++) { P.update(1 / 30, { eye, cars: T.list.map((c) => ({ sim: c, spec: T.kinds[c.kind]?.spec || c.spec })), t: T.t, first: k === 0 }); T.walkers = P.walkers; T.update(1 / 30, null, eye); if (k % 15 || k < 150) continue; for (const p of P.list) if (p.lane) { const L = p.lane, a = P.lay(L.e, L.d, L.s, [0, 0, 0]), c = roads.control(L.e, L.d); ids.add(p.id); n++; v += p.v; off += Math.hypot(a[0] - p.x, a[1] - p.z); if (c?.kind === 0 && roads.phase(c.j, c.phase, T.t) === 0 && L.s > roads.len[L.e] - c.back + 1.5 && p.v < 1) red++; } for (const c of T.list) { cars++; cv += c.v; } }
    assert.ok(ids.size > 8, `${ids.size} riders`); assert.ok(v / n > 3, `riders do ${v / n} m/s`); assert.ok(off / n < 1.8, `${off / n} m off their line`); assert.ok(cv / cars > 5, `cars do ${cv / cars} m/s`); assert.ok(red < n * 0.03, `${red} stopped past the line`);
  } finally { Math.random = save; }
});
