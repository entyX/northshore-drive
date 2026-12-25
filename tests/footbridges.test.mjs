import test from 'node:test'; import assert from 'node:assert/strict'; import { w } from './city.mjs'; import { terrain } from '../src/data.js';
const decks = w.edges.filter((e) => e[8] & 1 && e[10]), where = (e, k) => [e[9][k * 2] / 10, e[9][k * 2 + 1] / 10];
test('no bridge deck is under the ground', () => { const bad = []; for (const e of decks) e[10].forEach((h, k) => { const [x, z] = where(e, k), d = h / 100 - terrain(w, x, z); if (d < -0.3) bad.push(`${d.toFixed(1)} m at ${x}, ${z}`); }); assert.deepEqual(bad, []); });
test('footbridges meet the path at both ends', () => {
  const ends = new Map(); w.edges.forEach((e) => { for (const n of [e[0], e[1]]) (ends.get(n) || ends.set(n, []).get(n)).push(e); }); const bad = [];
  for (const e of decks) if (e[2] >= 7) for (const [n, k] of [[e[0], 0], [e[1], e[10].length - 1]]) { if (!ends.get(n).some((f) => !(f[8] & 1))) continue; const [x, z] = where(e, k), d = e[10][k] / 100 - terrain(w, x, z); if (Math.abs(d) > 0.45 && Math.hypot(x - 59, z - 15) > 25) bad.push(`${d.toFixed(1)} m at ${x}, ${z}`); } // the campus skybridge joins buildings 5 m up
  assert.deepEqual(bad, []); });
test('the Burke-Gilman is a trail, not a railway', () => { const t = w.edges.filter((e) => e[3] >= 0 && w.names[e[3]] === 'Burke-Gilman Trail'); assert.ok(t.length > 10); assert.ok(t.every((e) => e[2] === 12), [...new Set(t.map((e) => e[2]))].join()); assert.ok(w.edges.some((e) => e[2] === 15), 'the real railway is still there'); });
