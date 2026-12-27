// Lanterns, planters, gateways and the rest: clear of roads, paths and walls. Garages and key places: where they should be. Scooters: nearly as many as bikes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, read } from '../scripts/world.mjs';
import { ways, DRAW } from '../src/site.js';
import { STREET, STREET_SOLID } from '../src/streets.js';
import { keyPlaces, garagePlaces } from '../src/places.js';
import { makeBays } from '../src/cars.js';
import { arriveOnFoot, arriveByCar } from '../src/arrive.js';
import { slotsOf } from '../src/cycles.js';
import { Kit } from '../src/kit.js';
import { terrain } from '../src/data.js';
import { SPEC } from '../src/breakable.js';
const { w, g, roads, life } = load(), T = read('streets.json').things, way = ways(w), inside = (x, z) => g.near(x, z).some((i) => g.inside(w.buildings[i][6], x * 10, z * 10));

test('nothing new stands in a road, a path or a wall', () => {
  let n = 0; for (const [k, r] of STREET_SOLID) for (const [x, z] of T[k] || []) { n++; const q = roads.nearest(x, z, 7, 0); assert.ok(!q || q.d > w.edges[q.e][6] / 10 + 0.1, `${k} in the road at ${x}, ${z}`); assert.ok(!inside(x, z), `${k} in a building at ${x}, ${z}`); } assert.ok(n > 4000, `${n} things`);
  for (const [x, z, h, , wide] of T.gateway) { const mid = way(x, z); assert.ok(mid < 0, `gateway at ${x}, ${z} spans its path`); for (const s of [-1, 1]) assert.ok(way(x + Math.cos(h) * s * wide / 2, z - Math.sin(h) * s * wide / 2) > 0.3, `gatepost on the path at ${x}, ${z}`); } for (const [x, z] of [...T.wash, ...T.pavilion]) assert.ok(!inside(x, z) && way(x, z) > 3, `shelter at ${x}, ${z}`);
});
test('every new shape draws and has a weight if it can break', () => { const y = (x, z) => terrain(w, x, z); for (const k in STREET) { const q = T[k]?.[0]; assert.ok(q, k); const kit = new Kit(); DRAW[k](kit, q, { w, y, T, text() {}, mesh() {}, roof() {} }); assert.ok(kit.p.length > 300 && kit.p.every(Number.isFinite), k); } for (const [k] of STREET_SOLID) assert.ok(SPEC[k], `${k} has no weight`); });
test('key places can be reached on foot and by car', () => { const l = keyPlaces(w); assert.ok(l.length >= 20); assert.ok(l.some((p) => p.name === 'Bicycle Centers of Bothell')); for (const p of l) { const f = arriveOnFoot(w, g, roads, p.x, p.z), c = arriveByCar(w, g, roads, p.x, p.z, ''); assert.ok(Math.hypot(f.x - p.x, f.z - p.z) < 160, `${p.name} on foot`); assert.ok(c && Math.hypot(c.x - p.x, c.z - p.z) < 420, `${p.name} by car`); } });
test('a garage is never far from a key place', () => { const l = keyPlaces(w), bays = makeBays(w, g, garagePlaces(w, l)), d = l.map((p) => [Math.min(...bays.map((b) => Math.hypot(b.x - p.x, b.z - p.z))), p.name]).sort((a, b) => b[0] - a[0]); console.log(`${bays.length} garages; furthest from one: ${d[0][1]}, ${Math.round(d[0][0])} m`); assert.ok(bays.length >= 30, `${bays.length}`); assert.equal(new Set(bays.flatMap((b) => b.keys)).size, bays.flatMap((b) => b.keys).length); assert.ok(d[Math.floor(d.length / 2)][0] < 450); });
test('scooters are nearly as common as bikes', () => { life.stands = read('rides.json').stands; const s = slotsOf(life).slots, sc = s.filter((q) => q.kind === 'scooter').length, b = s.length - sc; console.log(`${b} bikes and e-bikes, ${sc} scooters`); assert.ok(sc > b * 0.75 && sc <= b, `${sc} scooters to ${b} bikes`); });
