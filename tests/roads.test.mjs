import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { terrain } from '../src/data.js';
import { arrowPieces, corners, decks, dense, inRing, laneCentre, prepareRoads, roads, seam, taper } from '../src/roadmesh.js';
/** Milliseconds of processor time. A busy machine cannot slow this down, unlike a stopwatch. */
const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), w = JSON.parse(rd('world.json')), hb = rd('height.bin');
w.buildings = JSON.parse(rd('buildings.json')); w.treeBytes = new Uint8Array(rd('trees.bin')); w.H = new Uint16Array(hb.buffer, hb.byteOffset, hb.length / 2); prepareRoads(w);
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
  const bad = []; for (const m of w.merges) for (const i of m.slice(1, 4)) { const p = away(i, m[0]).filter((q, k, l) => !k || Math.hypot(q[0] - l[k - 1][0], q[1] - l[k - 1][1]) > 0.5); for (let k = 2; k < p.length && p[k][3] !== undefined; k++) { const a = Math.atan2(p[k - 1][0] - p[k - 2][0], p[k - 1][1] - p[k - 2][1]), b = Math.atan2(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]), d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 57.3; if (w.edges[i][2] <= 1 && d > 24) bad.push(`edge ${i} at ${p[k - 1].slice(0, 2).map(Math.round)}: ${d.toFixed(0)} degrees`); } } assert.deepEqual([...new Set(bad)], []);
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
  let tiles = 0, tri = 0, down = 0, slow = 0; for (const [k, l] of [...by].filter((_, i) => i % 7 === 0)) { const [cx, cz] = k.split(',').map(Number), t = cpu(); for (const G of [roads(Geo, cx, cz, C, l), decks(Geo, cx, cz, C, l)]) { if (!G) continue; assert.ok(G.p.every(Number.isFinite), k); assert.ok(G.i.every((v) => v < G.count), k); const p = G.p; for (let i = 0; i < G.i.length; i += 3) { const [a, b, c] = [G.i[i] * 3, G.i[i + 1] * 3, G.i[i + 2] * 3], y = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]); tri++; if (y < -0.02) down++; } } slow = Math.max(slow, cpu() - t); tiles++; }
  assert.ok(tiles > 80 && tri > 5e4, `${tiles} ${tri}`); assert.ok(down / tri < 0.002, `${down} of ${tri} face down`); assert.ok(slow < 400, `${slow} ms for one tile`);
});
test('where a street narrows, both ends agree on the width', () => {
  let n = 0; w.edges.forEach((e, i) => { for (const m of [e[0], e[1]]) { const t = taper(i, m); if (!t) continue; n++; assert.ok(t[0] < e[6] / 10 && t[1] > 0); } }); assert.ok(n > 50, `${n}`);
  for (const m of w.merges) for (const q of seam(m)) assert.ok(q.slice(0, 2).every(Number.isFinite));
});

test('paved corners meet the kerbs of both roads and leave trees and walls alone', () => {
  const C = 40, at = new Map(), put = (x, z, v) => { const k = Math.floor(x / C) * 65536 + Math.floor(z / C); (at.get(k) || at.set(k, []).get(k)).push(v); }; w.edges.forEach((e, i) => { if (e[2] < 10) for (const n of [e[0], e[1]]) put(...node(n), i); });
  const lines = w.edges.map(() => null), trees = new Map(), T = w.treeBytes; for (let i = 0; i < T.length; i += 5) { const x = w.x0 + (T[i] | (T[i + 1] << 8)) / 4, z = w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4, k = Math.floor(x / C) * 65536 + Math.floor(z / C); (trees.get(k) || trees.set(k, []).get(k)).push([x, z]); }
  let made = 0, off = 0; const loose = [], grown = []; w.nodes.forEach((N, n) => { const l = corners(n); if (!l.length) return; const own = w.edges.length && w.rm.nodes[n]; for (const c of l) { made++;
    for (const [x, z] of [...c.base, c.arc[0], c.arc.at(-1)]) { let d = 1e9; for (const i of own) { const e = w.edges[i], p = (lines[i] ||= dense(e)); for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - e[6] / 10); } } if (d > 0.35) { off++; if (d > 1) loose.push(`${d.toFixed(1)} at ${Math.round(x)},${Math.round(z)}`); break; } }
    const ring = [...c.arc, ...c.base.slice(1, -1).reverse()], k = Math.floor(c.c[0] / C) * 65536 + Math.floor(c.c[1] / C); for (const [x, z] of trees.get(k) || []) if (inRing(ring, x, z)) grown.push([x, z]);
  } }); assert.ok(made > 15000, `${made} corners`); assert.deepEqual(grown, []); assert.deepEqual(loose.slice(0, 12), []); assert.ok(off / made < 0.003, `${off} of ${made} off the kerb`);
});
test('the ground stays below every bridge deck, across its whole width', () => {
  const bad = []; let all = 0; w.edges.forEach((e, i) => { if (!(e[8] & 1) || e[2] > 5) return; const p = dense(e), hw = e[6] / 10; let area = 0, worst = 0, at = ''; for (const q of p) for (let u = -1; u <= 1.001; u += 0.25) { const x = q[0] + q[4] * u * hw, z = q[1] + q[5] * u * hw, h = terrain(w, x, z) - q[2] - 0.1; if (h > 0.02) { area += (p[1][3] || 5) * hw / 4; if (h > worst) { worst = h; at = `${Math.round(x)},${Math.round(z)}`; } } } all += area; if (worst > 0.3) bad.push(`${worst.toFixed(2)} m at ${at} edge ${i}`); }); assert.deepEqual(bad, []); assert.ok(all < 60, `${all.toFixed(0)} square metres of ground above decks`);
});
test('a ramp is level with its road for as long as the two touch', () => {
  const bad = []; for (const m of w.merges) { if (!m[4]) continue; const p = away(m[3], m[0]), s0 = p[0][3]; for (const q of seam(m)) { const r = p.find((v) => Math.abs(Math.abs(v[3] - s0) - q[7]) < 0.01); if (!r) continue; const g = terrain(w, q[0], q[1]), d = (r[2] ?? g) - (q[2] ?? g); if (Math.abs(d) > 0.2) { bad.push(`${d.toFixed(2)} m at ${Math.round(q[0])},${Math.round(q[1])}`); break; } } } assert.deepEqual(bad, []);
});
