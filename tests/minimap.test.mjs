// What is drawn on the small map is where it really is: no state left behind by the last thing drawn may move or stretch it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chase } from '../src/chase.js';
import { rim } from '../src/maps.js';

/** A canvas that only remembers its transform and the middle of what was drawn. */
const canvas = () => { let m = [1, 0, 0, 1, 0, 0]; const seen = []; return new Proxy({ seen, setTransform: (...a) => { m = a; }, rotate: (r) => { const [a, b, c, d, e, f] = m, C = Math.cos(r), S = Math.sin(r); m = [a * C + c * S, b * C + d * S, c * C - a * S, d * C - b * S, e, f]; }, arc: (x, y, r) => seen.push({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], r: r * Math.hypot(m[0], m[1]) }), roundRect: (x, y, w, h) => seen.push({ x: m[0] * (x + w / 2) + m[2] * (y + h / 2) + m[4], y: m[1] * (x + w / 2) + m[3] * (y + h / 2) + m[5], w, h }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }); };

test('police and the search circle are drawn in place whatever was drawn before', () => {
  for (const turn of [0, 0.7, 2.1, -1.3]) {
    const g = canvas(), at = (x, z) => [220 + (x * Math.cos(turn) - z * Math.sin(turn)) * 1.5, 273 + (x * Math.sin(turn) + z * Math.cos(turn)) * 1.5]; g.setTransform(1.25, 0, 0, 1.25, 25, 400);
    Chase.prototype.map.call({ clock: 0, law: { on: true, area: 80, last: { x: 20, z: -10 } }, police: { units: [{ lights: true, sim: { x: 40, z: 30, h: 1, spec: {} } }] }, traffic: { ghosts: [], list: [{ police: {}, x: -30, z: 12, h: 0 }] }, sky: { list: [] } }, g, at, 1.5);
    const near = (o, [x, y]) => assert.ok(Math.hypot(o.x - x, o.y - y) < 1e-6, `drawn at ${o.x},${o.y}, not ${x},${y}`); assert.equal(g.seen.length, 3); near(g.seen[0], at(20, -10)); assert.ok(Math.abs(g.seen[0].r - 120) < 1e-6); near(g.seen[1], at(40, 30)); near(g.seen[2], at(-30, 12));
  }
});

test('only things off the map get a pointer, and it points at them', () => {
  assert.equal(rim(100, 100), null); const up = rim(220, -900); assert.ok(up.y < 40 && Math.abs(up.x - 220) < 1e-6 && Math.abs(up.a) < 1e-6);
  const right = rim(5000, 273); assert.ok(right.x > 400 && Math.abs(right.a - Math.PI / 2) < 1e-6);
});
