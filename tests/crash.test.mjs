// Cars as real bodies: what a crash does to speed, shape and everything around it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { w, roads, game } from './city.mjs';
import { CarSim } from '../src/physics.js';
import { CARS, buildCar } from '../src/vehicles.js';
import { loadJolt } from '../src/rigid.js';
import { Impact } from '../src/impact.js';
import { Crumple } from '../src/crumple.js';
const G = game(), g = G.ground, J = await loadJolt(), dt = 1 / 60, IDLE = { throttle: 0, brake: 0, steer: 0, hand: false };
let R = null, last = null; // one physics world for all tests, as in the game
/** A bare stage: the player's car, other cars, and nobody else about. */
function stage(at, v, id = 'alder') {
  const spec = CARS.find((c) => c.id === id), sim = new CarSim(g); sim.spec = spec; sim.place(at[0], at[1], at[2]); sim.vf = v; const car = { sim, spec, vis: buildCar(spec, null, 1) }, walker = { x: 1e5, y: 0, z: 0 }, player = { driving: true, walking: false, car, walker, get body() { return sim; } };
  const fleet = { w, list: [car], lot: new Map(), parked: () => false, unpark() {}, park() {}, pose() {}, add(s, color, x, z, h, o) { const q = new CarSim(g); q.spec = s; q.place(x, z, h, o.y); const c = { sim: q, spec: s, vis: buildCar(s, null, 1), ...o }; this.list.push(c); return c; } }, traffic = { list: [], kinds: [{ spec: CARS[1] }], release(c) { this.list.splice(this.list.indexOf(c), 1); return { spec: CARS[1], color: '#888888' }; } };
  last?.clear(); if (R) { R.listeners.length = 0; for (const t of [...R.bodies.values()]) if (!t.still) R.remove(t); } const I = (last = new Impact({ J, R, ground: g, player, people: {}, fleet, traffic })); R = I.R; const S = { I, sim, car, fleet, traffic, spec, worst: 0, run(s, inp = IDLE) { for (let t = 0; t < s - 1e-6; t += dt) { sim.step(dt, inp); I.update(dt); this.worst = Math.max(this.worst, sim.impact); sim.impact = 0; } } }; return S;
}
/** Somewhere flat and open with `n` metres of clear ground in direction h. */
function open(n, side = 5) { for (let i = 0; i < 4000; i++) { const x = -2400 + (i * 137.7) % 4600, z = -1800 + (i * 91.3) % 3600, y = g.height(x, z, 1e4); let ok = true; for (let d = -8; d < n && ok; d += 2) for (const s of [-side, 0, side]) if (g.hit(x + s, z + d, 2.5, y) || g.furniture.hit(x + s, z + d, 2.5, y) || Math.abs(g.height(x + s, z + d, y) - y) > 0.5 || g.kind(x + s, z + d, y) === 3 || g.decks.get(`${Math.floor((x + s) / 40)},${Math.floor((z + d) / 40)}`)) { ok = false; break; } if (ok) return [x, z]; } throw new Error('no open ground'); }
const [X, Z] = open(70);

test('driving is untouched while nothing is hit', () => { const S = stage([X, Z, 0], 12), b = new CarSim(g); b.spec = S.spec; b.place(X, Z, 0); b.vf = 12; const go = { throttle: 1, brake: 0, steer: 0.3, hand: false }; S.run(1.2, go); for (let t = 0; t < 1.2 - 1e-6; t += dt) b.step(dt, go); assert.ok(Math.hypot(S.sim.x - b.x, S.sim.z - b.z) < 0.05, `${S.sim.x - b.x} ${S.sim.z - b.z}`); assert.ok(Math.abs(S.sim.vf - b.vf) < 0.05); });
test('hitting a standing car shares the speed by weight, bends both, and creates no energy', () => {
  const S = stage([X, Z, 0], 16), o = S.fleet.add(CARS[1], '#fff', X, Z + 18, 0, {}), m1 = S.spec.mass, m2 = o.spec.mass; let most = 0; for (let i = 0; i < 90; i++) { S.run(dt); most = Math.max(most, o.sim.vf); const e = 0.5 * m1 * S.sim.speed ** 2 + 0.5 * m2 * o.sim.speed ** 2; assert.ok(e <= 0.5 * m1 * 16.2 ** 2, `energy ${e}`); }
  assert.ok(most > 5 && most < 13, `the other car got ${most} m/s`); assert.ok(S.sim.speed < 9, `left with ${S.sim.speed}`); assert.ok(S.car.crumple.level > 0.1 && o.crumple.level > 0.1); assert.ok(o.sim.z > Z + 20, 'pushed along'); assert.ok(o.sim.z - S.sim.z > 3.4, 'not inside each other');
});
test('a wall stops the car, folds its front and does not throw it back like a ball', () => {
  let n = 0; for (let i = 0; i < w.buildings.length && n < 4; i += 211) { const r = w.buildings[i][6], dx = r[2] - r[0], dz = r[3] - r[1], l = Math.hypot(dx, dz); if (l < 200) continue; const mx = (r[0] + r[2]) / 20, mz = (r[1] + r[3]) / 20; for (const s of [1, -1]) { const nx = (-dz / l) * s, nz = (dx / l) * s, y = g.height(mx + nx * 6, mz + nz * 6, 1e4); let ok = !g.pass.has(i); for (let d = 4; d < 16; d += 1.5) if (g.hit(mx + nx * d, mz + nz * d, 1.8, y) || g.furniture.hit(mx + nx * d, mz + nz * d, 2, y) || Math.abs(g.height(mx + nx * d, mz + nz * d, y) - y) > 0.6) ok = false; if (!ok) continue; n++;
    const S = stage([mx + nx * 12, mz + nz * 12, Math.atan2(-nx, -nz)], 17); S.run(1.6); const d = (S.sim.x - mx) * nx + (S.sim.z - mz) * nz; assert.ok(d > 1, `went into the wall: ${d}`); assert.ok(d < 7, `thrown back ${d}`); assert.ok(S.worst > 10, `hit at ${S.worst}`); assert.ok(S.car.crumple.level > 0.3); assert.ok([S.sim.x, S.sim.y, S.sim.z, S.sim.h].every(Number.isFinite)); break; } } assert.ok(n >= 2, `${n} walls tried`);
});
test('traffic that is hit leaves its lane and becomes a wreck', () => { const S = stage([X, Z, 0], 18), c = { kind: 0, x: X, y: g.height(X, Z + 24, 1e4), z: Z + 24, h: Math.PI / 2, v: 0, p: 0 }; S.traffic.list.push(c); S.run(2.2); assert.equal(S.traffic.list.length, 0); assert.equal(S.fleet.list.length, 2); const o = S.fleet.list[1].sim; assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > 1.5, 'knocked away'); });
test('a sign snaps and the car carries on, a mast holds a slow car', () => {
  const all = [...new Set([...g.furniture.cells.values()].flat())], ram = (kind, v) => { for (const o of all) { if (o.kind !== kind || o.broken) continue; for (let a = 0; a < 6.28; a += 0.5) { const sx = Math.sin(a), sz = Math.cos(a), y = g.height(o.x, o.z, 1e4); let ok = true; for (let d = -4; d < 13 && ok; d++) { const x = o.x - sx * d, z = o.z - sz * d; if (g.hit(x, z, 1.6, y) || Math.abs(g.height(x, z, y) - y) > 0.3 || all.some((q) => q !== o && Math.hypot(q.x - x, q.z - z) < 2.5)) ok = false; } if (!ok) continue; const S = stage([o.x - sx * 7, o.z - sz * 7, a], v); S.run(1.2); return { o, S, past: (S.sim.x - o.x) * sx + (S.sim.z - o.z) * sz }; } } throw new Error(kind); };
  const s = ram('stop', 14); assert.ok(s.o.broken); assert.ok(s.S.sim.vf > 7 && s.S.sim.vf < 14, `${s.S.sim.vf}`); assert.ok(s.past > 0); const m = ram('pole', 4); assert.ok(!m.o.broken && m.past < 0); g.furniture.reset(); assert.equal(g.furniture.fallen.size, 0);
});
test('a car thrown on its side tumbles, and one that lands on its wheels drives on', () => {
  const S = stage([X, Z, 0], 20); S.run(dt); const t = S.I.cars.get(S.sim); S.I.free(t, [0, 3, 20, 0, 0, 9]); let roll = 0; for (let i = 0; i < 240; i++) { S.run(dt); roll = Math.max(roll, Math.abs(S.sim.roll)); assert.ok(S.sim.y > g.height(S.sim.x, S.sim.z, S.sim.y + 1) - 0.4, 'through the ground'); } assert.ok(roll > 1.2, `rolled ${roll}`); assert.ok(S.sim.speed < 9);
  const D = stage([X, Z, 0], 15); D.run(dt); D.I.free(D.I.cars.get(D.sim), [0, 2, 15, 0, 0, 0]); D.run(1.5); assert.equal(D.sim.loose, false); assert.ok(D.sim.vf > 7, `rolls on at ${D.sim.vf}`);
});
test('crumpling is deeper when harder, narrower for a pole, and can be undone', () => {
  const c = CARS[1], one = (dv, wide) => { const C = new Crumple(c), d = C.hit([0, 0.6, c.L / 2], [0, 0, -1], dv, wide); return { C, d }; }, soft = one(5, 1), hard = one(18, 1), pole = one(18, 0.15); assert.ok(soft.d > 0.05 && hard.d > soft.d * 2.5 && hard.d < 0.96); const wing = (C) => Math.abs(C.at(c.W / 2 - 0.05, 0.6, c.L / 2 - 0.1, [0, 0, 0])[2]), nose = (C) => Math.abs(C.at(0, 0.6, c.L / 2 - 0.1, [0, 0, 0])[2]); assert.ok(wing(hard.C) > nose(hard.C) * 0.6); assert.ok(wing(pole.C) < nose(pole.C) * 0.7, `${wing(pole.C)} ${nose(pole.C)}`); assert.ok(Math.abs(hard.C.at(0, 0.8, -0.2, [0, 0, 0])[2]) < hard.d * 0.35, 'the seats stay whole');
  const v = buildCar(c, null, 1), m = v.body.children.find((q) => q.name === 'paint'), was = m.geometry; hard.C.apply(v); assert.notEqual(m.geometry, was); assert.ok(m.geometry.attributes.position.array.every(Number.isFinite) && m.geometry.attributes.normal.array.every(Number.isFinite)); hard.C.reset(v); assert.equal(m.geometry, was);
});
