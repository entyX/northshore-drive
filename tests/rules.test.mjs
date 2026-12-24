// The rules of taking, keeping and moving cars. Each test here fails when its rule is broken on purpose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Interact } from '../src/interact.js';
import { Lock } from '../src/theft.js';
import { measure } from '../src/garage.js';
import { ALL_CARS, LOCKS } from '../src/cars.js';
import { CarSim } from '../src/physics.js';
import { Save, LOOK, snapshot } from '../src/save.js';
import { OUTFITS, SKINS, HAIRS } from '../src/character.js';
import { arriveByCar } from '../src/arrive.js';
import { refusal } from '../src/travel.js';
import { w, roads, all, store, random, inside, element, game } from './city.mjs';
const near = (F, id) => F.byStall.get([...F.rare].find(([, i]) => i === id)[0]), y0 = (g, x, z) => g.height(x, z, 1e4);
const rules = (G) => new Interact({ ...G, sound: {}, toast() {}, el: element() });

test('opening a parked car leaves no copy behind', () => {
  const { fleet: F, ground } = game(); for (const s of [near(F, 'osprey'), w.stalls.find((q) => q[3] && F.parked(`${q[0]},${q[1]}`) && !F.rare.has(`${q[0]},${q[1]}`))]) {
    const x = s[0] / 10, z = s[1] / 10, k = `${s[0]},${s[1]}`, v = F.wake(s); assert.ok(!F.parked(k)); assert.equal(F.wake(s), v, 'one car, however often it is tried'); F.unpark(v); assert.equal(ground.hit(x, z, 0.1, y0(ground, x, z)), null, 'nothing solid is left'); v.sim.place(x + 30, z, 0); assert.notEqual(F.closest(x, z + 2, y0(ground, x, z), 0, 3)?.s, s, 'nothing left to open'); v.sim.place(x + 300, z, 0); for (let i = 0; i < 3; i++) F.update(0.6, x + 300, z, v, null); assert.equal(ground.hit(x, z, 0.1, y0(ground, x, z)), null, 'still nothing solid after driving off');
    if (!F.rare.has(k)) { const C = w.chunk, tx = Math.floor(x / C), tz = Math.floor(z / C), m = new Float32Array(16).fill(0); m[0] = m[5] = m[10] = m[15] = 1; m[12] = x - tx * C; m[14] = z - tz * C; const mesh = { isInstancedMesh: true, material: F.world.far.car, instanceMatrix: { array: m }, userData: {} }; F.world.tiles.set('t', { x: tx, z: tz, near: { userData: {}, children: [mesh] } }); F.sweep(); assert.equal(m[0] + m[5] + m[10], 0, 'the drawn copy is gone'); }
  }
});
test('a taken car is still taken after a reload', () => {
  const s = store(), a = new Save(s), car = { id: 'osprey', color: '#e8e4da', x: 1, y: 2, z: 3, h: 0, stolen: true, stall: '10,-20' }; a.slot.last = { x: 1, y: 2, z: 3, h: 0, driving: true, car }; a.write(); assert.deepEqual(new Save(s).slot.last.car, car);
  const G = game(), v = G.fleet.wake(near(G.fleet, 'osprey')); v.stolen = true; G.player.sit(v); a.slot.last = snapshot(G.player, v); a.write(); const l = new Save(s).slot.last; assert.ok(l.driving && l.car.stolen); assert.equal(l.car.stall, v.stall); assert.equal(l.x, v.sim.x);
});
test('nobody can be moved while driving a taken car, by any route', () => {
  const G = game(), F = G.fleet, v = F.wake(near(F, 'osprey')); v.stolen = true; G.player.sit(v); assert.match(refusal(G.player, [], { driving: true }), /garage bay/); assert.equal(refusal(G.player, [], { driving: false }), '', 'going on foot leaves it behind'); v.stolen = false; assert.equal(refusal(G.player, [], { driving: true }), ''); assert.equal(refusal(G.player, [() => '', (t) => t.x === 3 && 'Not now'], { x: 3 }), 'Not now');
});
test('a taken car is only kept when stopped inside a bay', () => {
  const G = game(), F = G.fleet, R = rules(G), v = F.wake(near(F, 'osprey')), keep = { x: 100, z: 100 }; F.bays = [{ name: 'Bay', keep, spots: [], keys: [] }]; v.stolen = true; G.player.sit(v); const wait = (dx, vf = 0) => { v.sim.place(100 + dx, 100, 0); v.sim.vf = vf; for (let i = 0; i < 90; i++) R.deliver(1 / 60, v); return !v.stolen; };
  for (const d of [4, 6, 40, 900]) assert.equal(wait(d), false, `${d} m away`); assert.equal(wait(0, 8), false, 'still moving'); assert.deepEqual(G.save.slot.owned, []); assert.equal(wait(1), true); assert.deepEqual(G.save.slot.owned, ['osprey']);
});
test('nobody gets out into or through a wall', () => {
  const { player: P, fleet: F, ground: g } = game(), rnd = random(31337), v = F.add(ALL_CARS[0], '', 0, 0, 0); let tried = 0, out = 0; const crossed = (ax, az, bx, bz, y) => { for (let i = 0; i <= 20; i++) if (g.hit(ax + ((bx - ax) * i) / 20, az + ((bz - az) * i) / 20, 0.05, y)) return true; return false; };
  while (tried < 300) { const b = w.buildings[Math.floor(rnd() * w.buildings.length)], q = b[6]; if (b[0] === 9 || b[2] > 35) continue; const k = 2 * Math.floor(rnd() * (q.length / 2 - 1)), ax = q[k] / 10, az = q[k + 1] / 10, bx = q[k + 2] / 10, bz = q[k + 3] / 10; if (Math.hypot(bx - ax, bz - az) < 6 || !inside({ x: ax, z: az }, 30)) continue; const h = Math.atan2(bx - ax, bz - az), d = rnd() < 0.5 ? 1 : -1, x = (ax + bx) / 2 + Math.cos(h) * d * 1.05, z = (az + bz) / 2 - Math.sin(h) * d * 1.05; if ([-1.5, 0, 1.5].some((o) => g.hit(x + Math.sin(h) * o, z + Math.cos(h) * o, 0.86, y0(g, x, z)))) continue;
    tried++; P.sit(v); v.sim.place(x, z, h); if (P.exit()) { P.set('walking'); P.car = null; continue; } for (let i = 0; i < 80 && !P.walking; i++) P.update(1 / 60, { mx: 0, mz: 0 }); const W = P.walker; out++; F.unpark(v); assert.ok(!g.hit(W.x, W.z, 0.3, W.y), `in a wall at ${x}, ${z}`); assert.ok(!crossed(x, z, W.x, W.z, W.y), `through a wall at ${x}, ${z}`); } assert.ok(out > 200, `${out} got out`);
});
test('nobody gets out through a post beside the door', () => {
  const { player: P, fleet: F, ground: g } = game(), v = F.add(ALL_CARS[0], '', 44, 55, 0), s = v.sim; P.sit(v); assert.ok(Math.abs(P.spot(v).x - s.x) > 1, 'the doors are clear to begin with');
  for (const side of [1, -1]) { const [x, z] = P.door(v, side, 0.2); F.circle(x, z, true, 0.1); } const p = P.spot(v); assert.ok(p && Math.abs(p.z - s.z) > v.spec.L / 2, 'gets out at the front or back instead');
});
test('the driver can get out on a normal hill, also from the front door of a bus', () => {
  const { player: P, fleet: F, ground: g } = game(), rnd = random(5); for (const id of ['wren', 'hauler', 'shuttle']) { const c = ALL_CARS.find((q) => q.id === id), v = F.add(c, '', 44, 55, 0); P.sit(v); let n = 0, no = 0; while (n < 400) { const x = w.bounds[0] + 40 + rnd() * (w.bounds[2] - w.bounds[0] - 80), z = w.bounds[1] + 40 + rnd() * (w.bounds[3] - w.bounds[1] - 80), h = rnd() * 6.28, y = y0(g, x, z), hill = Math.hypot(g.height(x + 2, z, y) - g.height(x - 2, z, y), g.height(x, z + 2, y) - g.height(x, z - 2, y)) / 4; if (hill < 0.15 || hill > 0.3 || [-1, 0, 1].some((o) => g.hit(x + Math.sin(h) * o * c.L * 0.4, z + Math.cos(h) * o * c.L * 0.4, c.W / 2, y))) continue; n++; v.sim.place(x, z, h); if (!P.spot(v)) no++; } assert.ok(no <= 8, `${id}: stuck inside on ${no} of ${n} hills`); }
});
test('the lock opens only for presses inside the gap', () => {
  const L = new Lock(element()); for (const tier of [1, 2, 3, 4]) for (const good of [true, false]) { let end = '', presses = 0; L.start({ tier, name: 'x' }, (r) => { end = r; }); for (let i = 0; i < 6000 && L.on; i++) { L.update(1 / 60); const a = L.at, inn = a > L.g && a < L.g + L.L.gap, clear = a < L.g - 0.05 || a > L.g + L.L.gap + 0.05; if (good ? inn : clear) { presses++; L.press(); } } assert.equal(end, good ? 'open' : 'failed'); assert.equal(presses, good ? LOCKS[tier].pins : 1); }
  const L2 = new Lock(element()); let r = ''; L2.start({ tier: 3, name: 'x' }, (q) => { r = q; }); L2.end('left'); assert.equal(r, 'left');
});
test('a wrong press sounds the alarm and leaves the car shut', () => {
  const G = game(), R = rules(G), F = G.fleet, s = near(F, 'osprey'), log = []; for (const n of ['theft', 'alarm']) G.events.on(n, () => log.push(n)); R.begin({ s }); R.lock.end('failed'); const v = F.list[0]; assert.ok(v.locked && v.alarm > 0 && !v.stolen && G.player.walking); R.begin({ v }); R.lock.end('open'); assert.ok(!v.locked && v.stolen && G.player.state === 'entering'); assert.deepEqual(log, ['alarm', 'theft']);
});
test('garage numbers are what the car really does', () => {
  const g = game().ground, pad = { w: { bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() };
  for (const c of ALL_CARS) { const m = measure(c, g), s = new CarSim(pad); s.spec = c; let t = 0; while (s.vf < 26.82 && t < 60) { s.step(1 / 60, { throttle: 1, brake: 0, steer: 0, hand: false }); t += 1 / 60; } assert.ok(Math.abs(m.sixty - t) < 0.05, `${c.id} says ${m.sixty}, does ${t}`); for (let i = 0; i < 6000; i++) s.step(1 / 60, { throttle: 1, brake: 0, steer: 0, hand: false }); assert.ok(Math.abs(m.top - s.vf * 2.237) < 2, `${c.id} top ${m.top}`); assert.equal(m.hp, c.power * 1.341); }
});
test('cars arrive on the right-hand side, facing the way traffic flows', () => {
  const g = game().ground, rnd = random(77); let two = 0, one = 0; for (let n = 0; n < 400; n++) { const a = all[Math.floor(rnd() * all.length)], c = arriveByCar(w, g, roads, a.x, a.z, a.street.name), q = roads.nearest(c.x, c.z, 7, 1); if (!q || q.d < 0.4) continue; const e = w.edges[q.e], left = (c.x - q.x) * Math.cos(c.h) - (c.z - q.z) * Math.sin(c.h), along = Math.cos(q.h - c.h); if (Math.abs(along) < 0.95) continue; assert.ok(left < 0, `left of the middle at ${a.text} ${a.street.name}`); if (e[5]) { one++; assert.ok(along > 0, 'against a one-way street'); } else two++; } assert.ok(two > 250, `${two} checked, ${one} one-way`);
});
test('saves know how many looks there are', () => { assert.deepEqual(LOOK, { outfit: OUTFITS.length, skin: SKINS.length, hair: HAIRS.length }); });
test('M5: going to a friend, or joining one, never moves a taken car', async () => {
  globalThis.innerWidth ??= 1280; const { Friends } = await import('../src/friends.js'), G = game(), F = G.fleet, v = F.wake(near(F, 'osprey')), said = [], f = Object.create(Friends.prototype); v.stolen = true; G.player.sit(v); const start = [v.sim.x, v.sim.z], pose = { x: 0, y: G.ground.height(0, 0, 1e4), z: 0, h: 0, flags: 0 }, host = { name: 'Ana', sample: () => pose }; let moves = 0;
  f.room = { players: new Map([[0, host]]) }; f.g = { ...G, roads, mayTravel: (t, driving) => { const why = refusal(G.player, [], { ...t, driving }); if (why) said.push(why); return !why; }, moved: (at) => { moves++; G.player.driving ? v.sim.place(at.x, at.z, at.h, at.y) : G.player.walk(at.x, at.z, at.h, at.y); } };
  assert.equal(f.near(host), false); assert.deepEqual([v.sim.x, v.sim.z], start); assert.equal(said.length, 1, 'the player is told why'); assert.equal(moves, 0); v.stolen = false; assert.equal(f.near(host), true); assert.ok(Math.hypot(v.sim.x, v.sim.z) < 60); G.player.walk(500, 500, 0); assert.equal(f.near(host), true); assert.ok(Math.hypot(G.player.walker.x, G.player.walker.z) < 30);
});
