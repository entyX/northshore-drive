/** Every world has its own parked cars, the same for everybody in it, and a car a friend took is not there twice. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './city.mjs';
import { stallKey } from '../src/cars.js';
test('parked cars differ between worlds and are the same for everybody in one', () => {
  const g = game(), F = g.fleet, W = g.w.stalls, seen = () => { const o = new Map(); for (const s of W) if (s[3]) o.set(stallKey(s), `${F.specAt(s).id} ${F.colorAt(s)}`); return o; }, first = seen(), solid = () => [...g.ground.solid.values()].reduce((n, l) => n + l.length, 0), circles = solid();
  let t = performance.now(); F.reset([], 'one'); const took = performance.now() - t, one = seen(), rare = [...F.rare]; F.reset([], 'two'); const two = seen(); F.reset([], 'one'); assert.deepEqual(seen(), one); assert.deepEqual([...F.rare], rare);
  const same = [...one].filter(([k, c]) => two.get(k) === c).length; console.log(`${first.size} cars, then ${one.size} and ${two.size}; ${same} the same; ${rare.length} rare; ${Math.round(took)} ms`);
  assert.ok(same < one.size * 0.1); for (const n of [one.size, two.size]) assert.ok(n > first.size * 0.75 && n < first.size * 1.2); assert.ok(rare.length > 40);
  F.reset([], ''); assert.deepEqual(seen(), first); assert.equal(solid(), circles, 'nothing solid is left behind');
});
test('changing worlds during a game keeps the car in use, and a free car a friend drives off is not there twice', () => {
  const g = game(), F = g.fleet, s = g.w.stalls.find((q) => q[3] && F.parked(stallKey(q))), v = F.wake(s); v.locked = false; F.replant('friend', v, v.sim.x, v.sim.z); assert.ok(F.list.includes(v)); assert.equal(v.stall, null); assert.ok(!F.gather(v.sim.x, v.sim.z, 4).length, 'nothing on top of it');
  F.setBays([{ name: 'Lot', x: 0, z: 0, h: 0, keys: [], spots: [{ x: 0, z: 0, h: 0 }, { x: 8, z: 0, h: 0 }] }]); F.stock(100, 0, null); assert.equal(F.list.filter((q) => q.bay).length, 2); F.loaned.add('bay0/1'); F.stock(100, 0, null); assert.equal(F.list.filter((q) => q.bay).length, 1); F.loaned.clear(); F.stock(100, 0, null); assert.equal(F.list.filter((q) => q.bay).length, 2);
});
