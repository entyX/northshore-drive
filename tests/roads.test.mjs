import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { arrowPieces, corners, decks, dense, laneCentre, prepareRoads, roads, seam, taper } from '../src/roadmesh.js';
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), w = JSON.parse(rd('world.json')), hb = rd('height.bin');
w.H = new Uint16Array(hb.buffer, hb.byteOffset, hb.length / 2); prepareRoads(w);
class Geo { constructor(x) { this.p = []; this.n = []; this.x = {}; for (const k of x) this.x[k] = []; this.i = []; } get count() { return this.p.length / 3; } out() { return this; } }
const node = (n) => [w.nodes[n][0] / 10, w.nodes[n][1] / 10], away = (i, n) => { const p = dense(w.edges[i]); return w.edges[i][0] === n ? p : p.reverse(); };
const lateral = (q, o, h) => (q[0] - o[0]) * -h[1] + (q[1] - o[1]) * h[0], head = (p, reach = 12) => { let k = 1; while (k < p.length - 1 && Math.hypot(p[k][0] - p[0][0], p[k][1] - p[0][1]) < reach) k++; const x = p[k][0] - p[0][0], z = p[k][1] - p[0][1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

test('ramps leave from the outside edge of the road, halves of a split road lie side by side', () => {
  assert.ok(w.merges.length > 110, `${w.merges.length}`); const bad = [];
  for (const [n, s, a, b, side] of w.merges) {
    const S = away(s, n), h = head(S).map((v) => -v), hw = (i) => w.edges[i][6] / 10, A = lateral(away(a, n)[0], S[0], h), B = lateral(away(b, n)[0], S[0], h), sg = side || 1;
    const outer = B * sg + hw(b) - hw(s), inner = -A * sg + hw(a) - hw(s); // how far each branch sticks out past the shared road
    if (Math.abs(outer) > 1.2 || inner > 1.2 + Math.max(0, hw(a) - hw(s)) || inner < -1.2) bad.push([n, node(n).join(','), side, outer.toFixed(1), inner.toFixed(1)].join(' '));
  } assert.deepEqual(bad, []);
});
test('road lines have no sudden kinks where they were moved', () => {
  const bad = []; for (const m of w.merges) for (const i of m.slice(1, 4)) { const p = away(i, m[0]).filter((q, k, l) => !k || Math.hypot(q[0] - l[k - 1][0], q[1] - l[k - 1][1]) > 0.5); for (let k = 2; k < p.length && p[k][3] !== undefined; k++) { const a = Math.atan2(p[k - 1][0] - p[k - 2][0], p[k - 1][1] - p[k - 2][1]), b = Math.atan2(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]), d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 57.3; if (w.edges[i][2] <= 1 && d > 22) bad.push(`edge ${i} at ${p[k - 1].slice(0, 2).map(Math.round)}: ${d.toFixed(0)} degrees`); } } assert.deepEqual([...new Set(bad)], []);
});
test('smoothed bends stay within half a metre of the mapped line', () => {
  let worst = 0; for (const e of w.edges) if (e[2] <= 7) { const p = e[9]; for (const q of dense(e)) { let d = 1e9; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((q[0] - ax) * dx + (q[1] - az) * dz) / l)); d = Math.min(d, Math.hypot(q[0] - ax - dx * t, q[1] - az - dz * t)); } worst = Math.max(worst, d); } } assert.ok(worst < 0.56, `${worst}`);
});
test('paved corners stay clear of poles, signs and lamps', () => {
  const things = [w.poles, w.stops, w.yields, w.signs, w.blades, w.lamps, w.bus].flat().map((q) => [q[0] / 10, q[1] / 10]), grid = new Map(), key = (x, z) => `${Math.floor(x / 40)},${Math.floor(z / 40)}`; for (const t of things) (grid.get(key(...t)) || grid.set(key(...t), []).get(key(...t))).push(t);
  let made = 0; const hit = []; w.nodes.forEach((_, n) => { for (const c of corners(n)) { made++; const ring = [c.c, ...c.arc]; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const [x, z] of grid.get(key(c.c[0] + u * 40, c.c[1] + v * 40)) || []) { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside; if (inside) hit.push([x, z]); } } }); assert.ok(made > 5000, `${made}`); assert.deepEqual(hit, []);
});
test('turn arrows fit their lane and face the way of travel', () => {
  for (let c = 1; c < 8; c++) for (const p of arrowPieces(c)) for (const [f, r] of p) assert.ok(Math.abs(r) <= 1.4 && f >= 0 && f <= 3.6);
  const out = []; for (const [i, , codes] of w.turns) codes.forEach((c, k) => { const r = laneCentre(w.edges[i], k, codes.length); if (c && r !== null && Math.abs(r) + 0.5 > w.edges[i][6] / 10) out.push(i); }); assert.deepEqual(out, []);
});
test('road surfaces are finite and face up in tiles across the map', () => {
  const C = w.chunk, by = new Map(); w.edges.forEach((e, i) => { const seen = new Set(); for (const q of dense(e)) seen.add(`${Math.floor(q[0] / C)},${Math.floor(q[1] / C)}`); for (const k of seen) (by.get(k) || by.set(k, []).get(k)).push(i); });
  let tiles = 0, tri = 0, down = 0, slow = 0; for (const [k, l] of [...by].filter((_, i) => i % 7 === 0)) { const [cx, cz] = k.split(',').map(Number), t = performance.now(); for (const G of [roads(Geo, cx, cz, C, l), decks(Geo, cx, cz, C, l)]) { if (!G) continue; assert.ok(G.p.every(Number.isFinite), k); assert.ok(G.i.every((v) => v < G.count), k); const p = G.p; for (let i = 0; i < G.i.length; i += 3) { const [a, b, c] = [G.i[i] * 3, G.i[i + 1] * 3, G.i[i + 2] * 3], y = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]); tri++; if (y < -0.02) down++; } } slow = Math.max(slow, performance.now() - t); tiles++; }
  assert.ok(tiles > 80 && tri > 5e4, `${tiles} ${tri}`); assert.ok(down / tri < 0.002, `${down} of ${tri} face down`); assert.ok(slow < 400, `${slow} ms for one tile`);
});
test('where a street narrows, both ends agree on the width', () => {
  let n = 0; w.edges.forEach((e, i) => { for (const m of [e[0], e[1]]) { const t = taper(i, m); if (!t) continue; n++; assert.ok(t[0] < e[6] / 10 && t[1] > 0); } }); assert.ok(n > 50, `${n}`);
  for (const m of w.merges) for (const q of seam(m)) assert.ok(q.slice(0, 2).every(Number.isFinite));
});
