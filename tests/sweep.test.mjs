// Traffic everywhere on the map, briefly: one bad junction must never be able to stop the game.
import test from 'node:test'; import assert from 'node:assert/strict';
import { w, roads, random } from './city.mjs'; import { Ground } from '../src/physics.js'; import { Traffic } from '../src/traffic.js';
const ground = new Ground(w);
test('traffic runs without an error at every busy place on the map', () => {
  const cells = new Map(); w.edges.forEach((e, i) => { if (e[2] > 4) return; const p = e[9], m = Math.floor(p.length / 4) * 2, k = `${Math.floor(p[m] / 6000)},${Math.floor(p[m + 1] / 6000)}`; if (!cells.has(k)) cells.set(k, [p[m] / 10, p[m + 1] / 10, 0]); cells.get(k)[2]++; });
  const real = Math.random, bad = []; let cars = 0; try {
    for (const [k, [x, z]] of cells) { Math.random = random(7); const T = new Traffic(w, roads, ground, { add() {} }); T.max = 40; try { for (let i = 0; i < 20 * 25; i++) T.update(0.05, null, { x, z }); cars += T.list.length; for (const c of T.list) if (![c.x, c.y, c.z, c.h, c.v].every(Number.isFinite)) throw new Error('a car is nowhere'); } catch (e) { bad.push(`${Math.round(x)},${Math.round(z)}: ${e.message}`); } }
  } finally { Math.random = real; }
  console.log(`${cells.size} places, ${cars} cars, ${bad.length} with errors`); assert.deepEqual(bad.slice(0, 6), []);
});
test('every junction can say how far before it two lanes become one', () => { const T = new Traffic(w, roads, ground, { add() {} }); w.nodes.forEach((_, n) => assert.ok(Number.isFinite(T.zone(n)), `node ${n}`)); });
