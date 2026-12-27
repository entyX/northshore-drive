// Benches, bins, letter boxes and wooden fences give way to a car, hold against someone walking, and come back when the world is reset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../scripts/world.mjs';
import { addSolids } from '../src/life.js';
import { CarSim } from '../src/physics.js';
import { CARS } from '../src/vehicles.js';
import { terrain } from '../src/data.js';
import { modelOf } from '../src/scatter.js';
import { clumps, SPEC, fenceKey } from '../src/breakable.js';
const { w, g, life } = load(); addSolids(g, life); const B = g.breakables, city = w.sites.find((s) => s.name === 'Bothell').things;
const free = (x, z) => !g.hit(x, z, 0.5, terrain(w, x, z) + 0.1);
/** A place on one side of a thing with a clear run at it. */
const run = (x, z, r = 7) => { for (let a = 0; a < 6.28; a += 0.3) if ([r, r - 1.5, r - 3, r - 4.5].every((d) => { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; return !g.hit(px, pz, 1.05, terrain(w, px, pz) + 0.1) && !g.furniture.hit(px, pz, 1.05, terrain(w, px, pz) + 0.1); })) return [x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI]; return null; };

test('a bench breaks under a car, blocks a walker, and is mended by a reset', () => {
  let n = 0; for (const b of life.benches) { const x = b[0] / 10, z = b[1] / 10, at = run(x, z); if (!at || n >= 12) continue; n++; const y = terrain(w, x, z) + 0.1; assert.ok(g.hit(x, z, 0.3, y)?.[3]?.kind === 'bench'); const c = new CarSim(g); c.spec = CARS[0]; c.x = at[0]; c.z = at[1]; c.h = at[2]; c.y = terrain(w, c.x, c.z) + 0.07; c.vf = 11; for (let i = 0; i < 70 && !b.gone; i++) c.step(1 / 60, { throttle: 0.3, brake: 0, steer: 0 }, false); assert.ok(b.gone, `bench at ${x}, ${z} held`); assert.ok(c.vf > 7, `the car lost too much: ${c.vf}`); assert.ok(!g.hit(x, z, 0.1, y), 'nothing left to run into'); }
  assert.ok(n > 6, `${n} benches tried`); g.furniture.reset(); assert.ok(life.benches.every((b) => !b.gone)); const b = life.benches[0]; assert.ok(g.hit(b[0] / 10, b[1] / 10, 0.3, terrain(w, b[0] / 10, b[1] / 10) + 0.1));
});
test('a yard fence loses the panels that were hit and keeps the rest', () => {
  let done = 0; for (const [style, ax, az, bx, bz] of city.cedar) { if (style === 3 || Math.hypot(bx - ax, bz - az) < 9 || done > 5) continue; const x = (ax + bx) / 2, z = (az + bz) / 2, y = terrain(w, x, z) + 0.1, k = g.hit(x, z, 0.4, y); if (k?.[3]?.kind !== 'cedar') continue; done++; const o = k[3]; assert.ok(g.furniture.strike(o, 1, 0, 1400) === 0 && !o.broken, 'a nudge does nothing'); assert.ok(g.furniture.strike(o, 9, 0, 1400) > 0.8); assert.equal(B.gaps.get(o.gap[0]).size, 1); assert.ok(o.circles.length >= 3 && o.circles.every((c) => c[3] < 0)); const end = g.hit(ax + (bx - ax) * 0.06, az + (bz - az) * 0.06, 0.4, y); assert.ok(!end || end[3] !== o); } assert.ok(done > 3); g.furniture.reset(); for (const s of B.gaps.values()) assert.equal(s.size, 0);
});
test('retaining walls and boulders do not give way', () => { const l = city.cedar.find((q) => q[0] === 3); for (let i = 3; i < l.length; i += 2) { const x = (l[i - 2] + l[i]) / 2, z = (l[i - 1] + l[i + 1]) / 2, k = g.hit(x, z, 0.4, terrain(w, x, z) + 0.1); if (k) assert.ok(!k[3]); } });
test('every kind falls apart into whole pieces near where it stood', () => {
  const all = { bench: life.benches[0], table: life.tables[0], cedar: city.cedar.find((q) => q[0] !== 3).slice(0, 5) }; for (const s of w.sites) for (const k of Object.keys(SPEC)) if (s.things[k]?.length) all[k] ??= s.things[k][0]; assert.ok(Object.keys(all).length >= 14, Object.keys(all).join());
  for (const [k, q] of Object.entries(all)) { const m = modelOf(k, q, w), c = clumps(m.p, m.parts, SPEC[k][2]); assert.ok(m.p.length && m.p.every(Number.isFinite), k); assert.equal(m.parts.reduce((a, [i, j]) => a + j - i, 0), m.p.length, k); assert.equal(c.flat().length, m.parts.length); assert.ok(c.length <= SPEC[k][2]); if (k !== 'cedar') assert.ok(m.p.every((v, i) => Math.abs(v) < (i % 3 === 1 ? 5 : 4)), `${k} stands at the origin`); }
});
