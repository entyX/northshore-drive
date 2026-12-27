// The parks: signs at the way in, furniture clear of roads, woods where the photo shows woods, and Miner's Corner, whose tower can be climbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, read } from '../scripts/world.mjs';
import { terrain, surface } from '../src/data.js';
import { ways } from '../src/site.js';
import { Walker } from '../src/walker.js';
const { w, g, roads, life } = load(), P = read('parks.json'), way = ways(w), all = (k) => P.sites.flatMap((s) => s.things[k] || []), miner = P.sites.find((s) => s.name === "Miner's Corner Park");
/** Walks through points and returns the walker, or says where it stuck. */
function walk(W, pts, run) { for (const [x, z] of pts) { let t = 0; while (Math.hypot(x - W.x, z - W.z) > 0.35) { const d = Math.hypot(x - W.x, z - W.z); W.step(1 / 60, { mx: (x - W.x) / d, mz: (z - W.z) / d, run }); assert.ok(t++ < 60 * 25, `stuck at ${W.x.toFixed(1)}, ${W.y.toFixed(1)}, ${W.z.toFixed(1)} on the way to ${x}, ${z}`); } } return W; }

test('named parks have a sign that faces its street and stands on no road or path', () => {
  const signs = all('parksign'), names = new Set(signs.map((s) => s[3])); for (const n of ['Blyth Park', 'Centennial Park', 'Rhododendron Park', "Miner's Corner Park", 'Bothell Landing Park', 'Stipek Park', 'Logan Park', 'Cedar Grove Park']) assert.ok(names.has(n), n);
  assert.ok(names.size >= 38, `${names.size} parks named`); let off = 0; for (const [x, z, h, name, sub] of signs) { if (/GATE/.test(sub)) continue; const l = Math.max(1.1, (name.length * 0.185 + 0.7) / 2); for (const s of [-l, 0, l]) assert.ok(way(x + Math.cos(h) * s, z - Math.sin(h) * s) > 0.3, `${name} sign stands in the way`); const n = roads.nearest(x, z, 45, 0); if (!n || Math.cos(Math.atan2(n.x - x, n.z - z) - h) < 0.9) off++; } assert.equal(off, 0);
});
test('new benches, tables and small things stand on dry ground beside the paths, never on them', () => {
  assert.ok(P.benches.length > 400); for (const [x, z] of [...P.benches, ...P.tables]) { assert.ok(way(x / 10, z / 10) > 0.2 && surface(w, x / 10, z / 10) !== 3, `${x / 10}, ${z / 10}`); } for (const k of ['kiosk', 'fountain', 'dogpost', 'bbq', 'stump', 'snag']) for (const [x, z] of all(k)) assert.ok(way(x, z) > 0, `${k} ${x}, ${z}`);
  assert.ok(life.benches.length > P.benches.length, 'joined the mapped ones'); let near = 0; for (const [x, z] of P.benches) for (const [a, b] of P.benches) if (a > x && Math.hypot(a - x, b - z) < 60) near++; assert.ok(near < 6, `${near} benches crowd together`);
});
test("woods stand where the aerial photo shows them at Miner's Corner, and its field is open", () => {
  const T = w.treeBytes, count = (x, z, r) => { let n = 0; for (let i = 0; i < T.length; i += 5) if (Math.hypot(w.x0 + (T[i] | (T[i + 1] << 8)) / 4 - x, w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4 - z) < r) n++; return n; };
  assert.ok(count(1450, -3180, 25) > 12, 'south-west wood'); assert.ok(count(1560, -3330, 20) > 8, 'east wood'); assert.ok(count(1450, -3330, 24) === 0, 'field');
});
test('the ramp, the stairs, the lookout and the slide of the tower can all be walked', () => {
  const base = terrain(w, 1472, -3208), W = new Walker(g); W.place(1481.4, -3216.6, 0); walk(W, [[1479, -3216.2], [1464.6, -3216.2], [1464.6, -3213.1], [1472, -3213.1], [1472, -3209.5]]); assert.ok(Math.abs(W.y - base - 2.5) < 0.3, `first floor ${W.y - base}`);
  walk(W, [[1470.4, -3206.2], [1468.85, -3206.1], [1468.85, -3209.9], [1470.5, -3209.8]]); assert.ok(Math.abs(W.y - base - 4.9) < 0.3, `second floor ${W.y - base}`);
  walk(W, [[1473.6, -3209.8], [1475.15, -3209.8], [1475.15, -3206.2], [1473.4, -3206.2]]); assert.ok(Math.abs(W.y - base - 7.3) < 0.3, `lookout ${W.y - base}`);
  // the rail holds at the top, and the way back leads down the slide to the ground
  for (let i = 0; i < 180; i++) W.step(1 / 60, { mx: 0, mz: 1, run: true }); assert.ok(W.y - base > 7, 'the rail stops a runner'); walk(W, [[1473.4, -3206.4], [1475.15, -3206.2], [1475.15, -3209.8], [1473.2, -3209.6], [1472, -3208], [1472, -3205.6], [1472.2, -3203.6], [1473.6, -3201], [1476.4, -3199.3], [1479.6, -3199.4], [1482.4, -3201], [1485.2, -3203.6]]); assert.ok(W.y - terrain(w, W.x, W.z) < 0.6, 'down on the ground');
});
test('the rope bridge leads to the small tower, and there is room to walk beneath it', () => {
  const base = terrain(w, 1472, -3208), W = new Walker(g); W.place(1473.6, -3208, 0, base + 2.5); walk(W, [[1478.3, -3208], [1484, -3208], [1484, -3209.6], [1484, -3214]]); assert.ok(W.y - terrain(w, W.x, W.z) < 0.4); const U = new Walker(g); U.place(1478.3, -3211, 0); walk(U, [[1478.3, -3205]]); assert.ok(U.y < base + 1, 'passed under the bridge');
});
test('mapped shelters are open pavilions, not houses', () => { for (const [x, z] of all('pavilion')) { const W = new Walker(g); W.place(x, z, 0); assert.ok(!g.near(x, z).some((i) => g.inside(w.buildings[i][6], x * 10, z * 10)), `${x}, ${z}`); } assert.ok(all('pavilion').length >= 5 && miner.things.pavilion.length === 1); });
test('no bush grows through play equipment, and edging leaves the paths open', () => {
  const T = w.treeBytes, rings = w.areas.filter((a) => w.kinds[a[0]] === 'playground').map((a) => a[1]); let n = 0; for (let i = 0; i < T.length; i += 5) if ((T[i + 4] & 3) === 3) { const x = (w.x0 + (T[i] | (T[i + 1] << 8)) / 4) * 10, z = (w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4) * 10; if (rings.some((r) => Math.abs(r[0] - x) < 1500 && Math.abs(r[1] - z) < 1500 && g.inside(r, x, z))) n++; } assert.equal(n, 0);
  for (const l of all('curb')) for (let i = 1; i < l.length; i++) assert.ok(way((l[i - 1][0] + l[i][0]) / 2, (l[i - 1][1] + l[i][1]) / 2) > 0.2);
});
