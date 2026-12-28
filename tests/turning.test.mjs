import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './audit.mjs'; import { simulate } from './sim.mjs'; import { Ground } from '../src/physics.js'; import { Roads, Traffic } from '../src/traffic.js';
const w = load(), roads = new Roads(w), ground = new Ground(w);
for (const [name, x, z] of [['downtown', -1060, -64], ['Woodinville', 2300, 780]]) test(`cars turn like cars around ${name}`, () => {
  let frames = 0, tight = 0, fast = 0, spin = 0; let r; for (const seed of [7, 1, 2]) /* the average of three runs: one alone swings by half */ r = simulate(w, roads, ground, { x, z, seconds: 120, cars: 60, seed, each: (T) => { for (const c of T.list) { if (c.v < 1 || c.stun > 0) continue; frames++; const rate = Math.abs(c.r); spin = Math.max(spin, rate); if (rate / c.v > 0.5) tight++; if (rate * c.v > 6.5) fast++; } } });
  console.log(`${name}: ${r.km.toFixed(1)} km, ${r.mph.toFixed(1)} mph, tighter than 2 m ${(1e4 * tight / frames).toFixed(1)} and over 0.66 g ${(1e4 * fast / frames).toFixed(1)} per 10,000 frames, quickest ${(spin * 57.3).toFixed(0)}°/s`);
  assert.ok(tight / frames < 0.0004, 'cars pivot on the spot'); assert.ok(fast / frames < 0.0006, 'corners are taken too fast'); assert.ok(spin < 3.2, `a car spun at ${(spin * 57.3).toFixed(0)}°/s`);
});
test('cars that turn round at a dead end stay on the street', () => {
  const T = new Traffic(w, roads, ground, { add() {} }); let n = 0, over = 0; const bad = [];
  w.edges.forEach((E, e) => { if (E[2] > 5 || E[5] || roads.len[e] < 20) return; for (const d of [1, -1]) { // [street, direction] of every dead end long enough to turn in
    if (roads.out[d > 0 ? E[1] : E[0]].some(([i]) => i !== e && w.edges[i][2] < 6)) continue; const c = { kind: 0, like: 0, legs: [], li: 0, s: 0, past: null }, g = T.leg(e, d, 0, c); c.legs.push(g); T.choose(c, g); if (!c.legs[1]?.back) continue; n++;
    const p = E[9], N = p.length, a = d > 0 ? [p[N - 2], p[N - 1], p[N - 4], p[N - 3]] : p.slice(0, 4), h = Math.atan2(a[0] - a[2], a[1] - a[3]); let ahead = 0;
    for (const b of T.sweep(c, g)) for (const f of [g.hl, -g.hl]) for (const r of [g.hw, -g.hw]) { const x = b[0] + Math.sin(b[2]) * f - Math.cos(b[2]) * r - a[0] / 10, z = b[1] + Math.cos(b[2]) * f + Math.sin(b[2]) * r - a[1] / 10; ahead = Math.max(ahead, x * Math.sin(h) + z * Math.cos(h)); }
    if (ahead > 0.6) { over++; bad.push([e, +ahead.toFixed(1)]); } } });
  assert.ok(n > 500); assert.ok(over / n < 0.02, `${over} of ${n} turns leave the end of the street, such as ${JSON.stringify(bad.slice(0, 4))}`);
});
