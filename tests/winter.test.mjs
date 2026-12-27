// Snow, lights, and the hand-placed objects on the two campuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SNOWFALL, SPELL, spell, weatherAt, cover, gripOf, icy } from '../src/weather.js';
import { lit } from '../src/lit.js';
import { addSite, fencePieces, ways } from '../src/site.js';
import { Walker, RADIUS } from '../src/walker.js';
import { w, game } from './city.mjs';
import { CarSim } from '../src/physics.js';
import { CARS } from '../src/vehicles.js';
const file = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/site.json.gz', import.meta.url)))), sites = file.sites, dt = 1 / 60;
const indoors = (g, x, z) => [...g.near(x, z)].some((i) => w.buildings[i][0] !== 9 && g.inside(w.buildings[i][6], x * 10, z * 10));

test('snow always lies, falls now and then, and blizzards are rare', () => {
  const n = 20000, c = { clear: 0, snow: 0, blizzard: 0 }; for (let i = 0; i < n; i++) c[spell(i)]++; assert.ok(c.clear / n > 0.45, JSON.stringify(c)); assert.ok(c.snow / n > 0.3 && c.snow / n < 0.46); assert.ok(c.blizzard / n > 0.02 && c.blizzard / n < 0.08);
  let last = null; for (let t = 0; t < 40 * SPELL; t += 1000) { const q = weatherAt(t); assert.ok(q.fall >= 0 && q.fall <= 1 && q.storm >= 0 && q.storm <= 1); if (last) assert.ok(Math.abs(q.fall - last.fall) < 0.2 && Math.abs(q.storm - last.storm) < 0.2, 'no sudden changes'); last = q; assert.ok(cover(q, false) > 0.3 && cover(q, true) > 0.3, 'snow on the ground at all times'); const g = gripOf(q, false); assert.ok(g > 0.7 && g < 1); }
  assert.equal(weatherAt(0, 'clear').fall, 0); assert.ok(weatherAt(0, 'snow').fall > 0.5 && weatherAt(0, 'blizzard').storm > 0.5); assert.deepEqual(Object.keys(SNOWFALL), ['auto', 'clear', 'snow', 'blizzard']);
});
test('some homes have lights and some do not', () => { let n = 0; for (let i = 0; i < 8000; i++) if (lit(i, (i * 37) % 4000, (i * 91) % 4000)) n++; assert.ok(n > 1500 && n < 5000, `${n}`); assert.equal(lit(5, 1, 2), lit(5, 1, 2)); });
test('both campuses have their benches, courts, beds and shelters, none of them inside a building', () => {
  assert.equal(sites.length, 2); const g = game().ground; let n = 0; const bad = []; for (const s of sites) for (const [k, l] of Object.entries(s.things)) { if (['fence', 'boardwalk', 'planter'].includes(k)) { n += l.length; continue; } for (const q of l) { n++; if (Number.isFinite(q[0]) && Number.isFinite(q[1]) && ['bench', 'boulder', 'cafe', 'sculpture', 'flag', 'mast', 'hydrant', 'bleachers', 'shed', 'log'].includes(k) && indoors(g, q[0], q[1])) bad.push(`${k} ${q[0]},${q[1]}`); } } console.log('site objects', n); assert.ok(n > 300, `${n}`); assert.deepEqual(bad.slice(0, 5), []); assert.ok(g);
});
// Real bollards do stand in the middle of a path, so a step to the side is allowed.
test('the new objects leave every path open', () => {
  const plain = game().ground, g = game().ground, way = addSite(g, sites); const bad = []; let n = 0; for (const e of w.edges) { if (e[2] < 10 || e[2] > 13 || e[8] & 1) continue; const p = e[9]; for (let k = 2; k < p.length; k += 2) { const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10, m = Math.ceil(l / 2); for (let i = 0; i <= m; i++) { const x = (p[k - 2] + ((p[k] - p[k - 2]) * i) / m) / 10, z = (p[k - 1] + ((p[k + 1] - p[k - 1]) * i) / m) / 10; const y = g.height(x, z, 1e4), h = Math.atan2(p[k] - p[k - 2], p[k + 1] - p[k - 1]), free = (o) => !g.hit(x + Math.cos(h) * o, z - Math.sin(h) * o, RADIUS, y); n++; if (!free(0) && !plain.hit(x, z, RADIUS, y) && !free(0.8) && !free(-0.8)) bad.push([Math.round(x), Math.round(z)]); } } } console.log('path points', n, 'newly blocked', bad.length, JSON.stringify(bad.slice(0, 8))); assert.ok(bad.length === 0); assert.ok(way(-12, -45) <= 9);
});
// Checked against the circles alone, on one shared map: the city layer is too large to build many copies of the ground.
test('nothing in the city-wide layer stands on a road or a path', () => {
  const city = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/city.json.gz', import.meta.url)))), g = { w, solid: new Map(), decks: new Map() }; addSite(g, [{ things: city }], ways(w)); let n = 0; const bad = [];
  for (const e of w.edges) { if (e[8] & 1) continue; const p = e[9], r = e[2] < 10 ? 0.9 : RADIUS; for (let k = 2; k < p.length; k += 2) { const m = Math.max(1, Math.ceil(Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 20)); for (let i = 0; i < m; i++) { const x = (p[k - 2] + ((p[k] - p[k - 2]) * i) / m) / 10, z = (p[k - 1] + ((p[k + 1] - p[k - 1]) * i) / m) / 10, a = Math.floor(x / 20), b = Math.floor(z / 20); n++; let hit = false; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const s of g.solid.get(`${a + u},${b + v}`) || []) if (Math.hypot(s[0] - x, s[1] - z) < s[2] + r) hit = true; if (hit) bad.push([e[2], Math.round(x), Math.round(z)]); } } }
  console.log('road and path points', n, 'blocked', bad.length, JSON.stringify(bad.slice(0, 8))); assert.ok(n > 100000, `${n}`); assert.equal(bad.length, 0); assert.ok(Object.values(city).reduce((a, l) => a + l.length, 0) > 50000);
});
test('fenced courts can be walked into through their gate', () => { const p = [[0, 0], [30, 0], [30, 15], [0, 15], [0, 0]], all = fencePieces(p), len = all.reduce((a, [x, z, u, v]) => a + Math.hypot(u - x, v - z), 0); assert.ok(len > 80 && len < 89, `${len}`); const crossed = fencePieces(p, (x, z) => (Math.abs(x - 10) < 2 && z < 1 ? 0 : 9)); assert.ok(crossed.length < all.length); assert.equal(typeof ways(w), 'function'); });
test('the wetland boardwalk at North Creek can be walked from end to end', () => {
  const g = game().ground; addSite(g, sites); let done = 0, n = 0; for (const s of sites) for (const line of s.things.boardwalk || []) { n++; const p = new Walker(g); p.place(...line[0], 0, g.height(...line[0], 1e4)); let k = 1, t = 0; for (; t < 60 * 240 && k < line.length; t++) { const [x, z] = line[k]; if (Math.hypot(x - p.x, z - p.z) < 0.7) { k++; continue; } p.step(dt, { mx: x - p.x, mz: z - p.z }); } if (k >= line.length) done++; } console.log('boardwalks walked', done, '/', n); assert.ok(n > 0 && done === n);
});
test('black ice gives a hint of a skid and no more: nothing on a straight, a few degrees at full lock, the car stays on its line', () => {
  let n = 0, t = 0; for (let x = 0; x < 400; x += 1.7) for (let z = 0; z < 400; z += 1.7) { t++; if (icy(x, z) > 0.3) n++; } assert.ok(n / t > 0.08 && n / t < 0.3, `${n / t} of the road is icy`);
  const g = Object.create(game().ground); g.height = () => 0; g.kind = () => 1; g.hit = () => null; g.grip = 0.94;
  const run = (ice, x, steer) => { const s = new CarSim(g); s.spec = CARS[2]; s.place(x, 300, 0, 0); s.ice = ice; s.body = true; s.vf = 14; let slide = 0; const path = []; for (let k = 0; k < 360; k++) { s.step(dt, { throttle: 0.35, brake: 0, steer: steer * (Math.floor(k / 90) % 2 ? -1 : 1) }); slide = Math.max(slide, Math.abs(Math.atan2(s.vl, s.vf))); path.push(s.h); } return { slide, path, x: s.x }; };
  let felt = 0; for (let q = 0; q < 8; q++) { const x = 200 + q * 13; assert.equal(run(1, x, 0).slide, 0); const a = run(0, x, 0.9), b = run(1, x, 0.9); felt = Math.max(felt, b.slide - a.slide); assert.ok(b.slide - a.slide < 0.1, `slides ${b.slide}`); assert.ok(a.path.every((h, i) => Math.abs(h - b.path[i]) < 0.16), 'thrown off its line'); } assert.ok(felt > 0.01, `not felt at all: ${felt}`);
});
