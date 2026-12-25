import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lanesIn, split, yellow } from '../src/lanes.js';
import { centreAt, prepareRoads } from '../src/roadmesh.js';
import { Traffic } from '../src/traffic.js';
const w = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/world.json.gz', import.meta.url)))); prepareRoads(w);
const two = w.edges.map((e, i) => i).filter((i) => !w.edges[i][5] && w.edges[i][2] <= 4);

test('streets with more lanes one way than the other keep their real split', () => {
  assert.ok((w.splits || []).filter(([, f, b]) => f !== b).length > 200, `${w.splits?.length}`);
  for (const i of two) { const [f, b, c] = split(w, i); assert.ok(f > 0 && b > 0 && (c === 0 || c === 1), `${i}`); assert.equal(f + b + c, w.edges[i][4], `edge ${i}`); }
});
test('there is one painted arrow place for each lane in that direction', () => {
  const bad = w.turns.filter(([i, dir, codes]) => w.edges[i][2] <= 4 && codes.length !== lanesIn(w, i, dir)); assert.ok(bad.length <= w.turns.length * 0.01, `${bad.length} of ${w.turns.length}: ${JSON.stringify(bad.slice(0, 5))}`);
});
test('traffic drives on its own side of the yellow line, in every lane', () => {
  const T = Object.create(Traffic.prototype); T.w = w; const bad = [];
  for (const i of two) for (const dir of [1, -1]) for (let li = 0; li < T.per(i, dir); li++) {
    const p = w.edges[i][9], L = T.lane(i, dir, li), a = dir > 0 ? L[0] : L.at(-1), dx = p[2] - p[0], dz = p[3] - p[1], l = Math.hypot(dx, dz) || 1, u = ((a[0] - p[0] / 10) * -dz + (a[1] - p[1] / 10) * dx) / l, [y0, y1] = yellow(w, i);
    if (dir > 0 ? u - 0.9 < y1 : u + 0.9 > y0) bad.push([i, dir, li, u.toFixed(1), y0.toFixed(1), y1.toFixed(1)]);
  } assert.deepEqual(bad.slice(0, 5), []);
});
test('the yellow line never jumps sideways where a street carries on', () => {
  let n = 0; const at = new Map(), bad = []; w.edges.forEach((e, i) => { if (e[2] <= 5) for (const q of [e[0], e[1]]) (at.get(q) || at.set(q, []).get(q)).push(i); });
  for (const [q, l] of at) { if (l.length !== 2 || l[0] === l[1] || l.some((i) => w.edges[i][5] || w.edges[i][2] > 4)) continue; const ends = l.map((i) => { const e = w.edges[i], p = e[9], m = p.length, out = e[0] === q, d = out ? [p[2] - p[0], p[3] - p[1]] : [p[m - 4] - p[m - 2], p[m - 3] - p[m - 1]], h = Math.hypot(...d), c = centreAt(i, out ? 0 : w.rm.len[i]); return { d: d.map((v) => v / h), c: out ? c : [-c[1], -c[0]] }; });
    if (ends[0].d[0] * ends[1].d[0] + ends[0].d[1] * ends[1].d[1] > -0.75) continue; n++; const [a, b] = ends; if (Math.abs(a.c[0] + b.c[1]) > 0.3 || Math.abs(a.c[1] + b.c[0]) > 0.3) bad.push([q, l, a.c, b.c]); }
  assert.ok(n > 300, `${n}`); assert.deepEqual(bad.slice(0, 4), []);
});
test('the two halves of a divided street hardly ever lie on top of each other', () => {
  const E = w.edges, ok = (e) => e[5] && e[2] <= 4 && !(e[8] & 17), G = new Map(); let over = 0, all = 0;
  const each = (e, f) => { const p = e[9]; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = Math.hypot(dx, dz); if (l > 0.1) f(ax, az, dx / l, dz / l, l); } };
  E.forEach((e, i) => { if (ok(e)) each(e, (ax, az, ux, uz, l) => { const x = ax + ux * l / 2, z = az + uz * l / 2, r = l / 2 + 20; for (let a = Math.floor((x - r) / 40); a <= (x + r) / 40; a++) for (let b = Math.floor((z - r) / 40); b <= (z + r) / 40; b++) (G.get(`${a},${b}`) || G.set(`${a},${b}`, []).get(`${a},${b}`)).push([i, ax, az, ux, uz, l]); }); });
  E.forEach((e, i) => { if (ok(e)) each(e, (ax, az, ux, uz, l) => { for (let s = 2.5; s < l; s += 5) { const x = ax + ux * s, z = az + uz * s; let D = 1e9, hw = 0; for (const [j, bx, bz, vx, vz, m] of G.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) || []) { const t = (x - bx) * vx + (z - bz) * vz, d = (x - bx - vx * t) * -uz + (z - bz - vz * t) * ux; if (j === i || t < 0 || t > m || vx * ux + vz * uz > -0.8 || d < -1 || d > D) continue; D = d; hw = E[j][6] / 10; } if (!hw) continue; all += 5; if (e[6] / 10 + hw - D > 0.5) over += 5; } }); });
  console.log(`${over} m of ${all} m beside an opposite half overlap by more than half a metre`); assert.ok(all > 20000, `${all}`); assert.ok(over < 2200, `${over} m`);
});
