import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../scripts/world.mjs';
import { Walker, touch } from '../src/walker.js';
import { terrain } from '../src/data.js';
import { standable } from '../src/arrive.js';
import { keyPlaces } from '../src/places.js';
import { STANDS, HILL, HUTS, COUNTERS, SNACKS, NAME, GATE, F, out, into, rowY, seats, clearStadium } from '../src/stadium-plan.js';

const { w, g, roads } = load(), W = new Walker(g);
/** Walks through points of the stadium's frame with the player's own legs. Returns the height above the field at each. */
function walk(points, run = false) {
  const [x, z] = out(...points[0]); W.place(x, z, 0, F + (points[0][2] || 0)); return points.slice(1).map(([a, b]) => { const [X, Z] = out(a, b); for (let i = 0; i < 3000 && Math.hypot(X - W.x, Z - W.z) > 0.25; i++) { const dx = X - W.x, dz = Z - W.z, l = Math.hypot(dx, dz); W.step(1 / 60, { mx: dx / l, mz: dz / l, run }); } assert.ok(Math.hypot(X - W.x, Z - W.z) <= 0.3, `stuck at ${into(W.x, W.z).map((v) => v.toFixed(1))} on the way to ${a}, ${b}`); return W.y - F; });
}

test('the plain blocks of the map made way for the stadium', () => {
  assert.equal(w.stadium.rings.length, 7); for (const h of Object.values(HUTS)) { const [x, z] = out((h[0] + h[2]) / 2, (h[1] + h[3]) / 2); assert.ok(!w.buildings.some((b) => b[0] !== 9 && g.inside(b[6], x * 10, z * 10))); } const H = w.H.slice(); clearStadium(w); assert.deepEqual(w.H, H, 'clearing twice changes nothing');
});
test('the field is level and nothing stands on it but the goalposts', () => {
  for (let x = -33; x <= 33; x += 1.5) for (let z = -57; z <= 57; z += 1.5) { const [X, Z] = out(x, z), y = g.height(X, Z, F + 1) - F; assert.ok(Math.abs(y - 0.07) < 0.03, `${x}, ${z} is ${y.toFixed(2)} m high`); if (Math.abs(x) < 25 && Math.abs(z) < 55.5) assert.equal(touch(g, X, Z, 0.3, F), null, `something at ${x}, ${z}`); }
});
test('it is a key place, and you arrive at the entrance', () => { const p = keyPlaces(w).find((q) => q.name === NAME); assert.ok(p && w.pois.some((q) => q[0] === NAME)); assert.ok(standable(w, g, roads, GATE.x, GATE.z)); });
test('in by the arch, to the snack windows and onto the field', () => { walk([[41.5, -68.8], [37.1, -63.3], [30, -61], [8, -61], [8, -50]]); for (const x of COUNTERS) { walk([[8, -60.5], [x, SNACKS.z + 0.9]]); assert.ok(into(W.x, W.z)[1] > SNACKS.z, 'the counter keeps people out'); } });
test('every stair of both stands leads up to the last row and down again', () => {
  for (const t of STANDS) for (const z of t.stairs) { const [, , , top, , , low] = walk([[t.s * 34.6, z], [t.s * (t.f - 0.2), z], [t.s * (t.f + 0.9), z], [t.s * (t.f + 0.9), t.aisles[2]], [t.s * (t.back - 0.6), t.aisles[2]], [t.s * (t.f + 0.9), t.aisles[2]], [t.s * (t.f + 0.9), z], [t.s * 34.6, z]]); assert.ok(Math.abs(top - rowY(t, t.n - 1) - 0.07) < 0.36, `${t.id}: top at ${top}`); assert.ok(low < 0.3); }
});
test('the ramp and the way in from the hill work too', () => { assert.ok(walk([[37.38, 26.4], [37.38, 4.6], [39.2, 4.5], [39.2, 12]])[2] > 1.5); for (const [z] of HILL) assert.ok(walk([[-60, z, 9], [-53, z], [-60, z], [-53, z]])[2] > 6.8, `gate at ${z}`); const down = walk([[-60, -12.5, 9], [-51.6, -12.5], [-40, STANDS[0].aisles[1]]]); assert.ok(down[0] > 6 && down[1] > 1.2 && down[1] < 2.3, `down the rows: ${down}`); });
test('walls hold: nobody walks through a stand, a building or the back rail', () => {
  for (const [a, b] of [[[34.6, 10], [45, 10]], [[-34.6, 10], [-45, 10]], [[34, -40], [42, -40]], [[10, -61], [10, -70]]]) { const [x, z] = out(...a), [X, Z] = out(...b), l = Math.hypot(X - x, Z - z); W.place(x, z, 0, F); for (let i = 0; i < 400; i++) W.step(1 / 60, { mx: (X - x) / l, mz: (Z - z) / l, run: true }); assert.ok(Math.hypot(W.x - X, W.z - Z) > 2.5, `walked through at ${a}`); }
});
test('every seat is on its row and can be sat on', () => { const S = seats(); assert.ok(S.length > 2000, `${S.length} seats`); for (let i = 0; i < S.length; i += 7) { const q = S[i], y = g.height(q.x, q.z, q.y + 0.1); assert.ok(y - q.y > -0.05 && y - q.y < 0.55, `seat ${i}: ${y - q.y}`); assert.ok(g.ceiling(q.x, q.z) > q.y + 2.2, 'the roof is over it'); } });
test('no tree, stall or lamp is left inside, and the hill behind stays', () => { const T = w.treeBytes; for (let i = 0; i < T.length; i += 5) { const [x, z] = into(w.x0 + (T[i] | (T[i + 1] << 8)) / 4, w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4); assert.ok(!(Math.abs(x) < 36 && Math.abs(z) < 58), `a tree at ${x}, ${z}`); } assert.ok(terrain(w, ...out(-64, 0)) - F > 4); });
