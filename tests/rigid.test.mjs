// The Jolt world: ground, walls and falling things in the real city.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rigid, loadJolt, LAYER } from '../src/rigid.js';
import { terrain } from '../src/data.js';
import { w, game } from './city.mjs';
const J = await loadJolt(), { ground } = game(), R = new Rigid(J, ground), run = (s, x, y, z) => { for (let i = 0; i < s * 60; i++) R.step(1 / 60, x, y, z); };

test('a box dropped anywhere lands on the ground and sleeps', () => {
  for (const [x, z] of [[-12, -45], [-1000, 10], [1238, 1817], [0, 0]]) { const y = terrain(w, x, z), t = R.add({ shape: R.box(0.3, 0.3, 0.3), x, y: y + 3, z, mass: 30, sweep: true }); run(4, x, y, z); const h = ground.height(t.x, t.z, t.y + 1); assert.ok(Math.abs(t.y - 0.3 - h) < 0.35, `${x},${z}: ${t.y} on ${h}`); R.remove(t); }
});
test('walls stop a fast heavy box, and it does not bounce back far', () => {
  const i = w.buildings.findIndex((b, k) => b[0] === 0 && b[2] < 1 && !ground.pass.has(k) && b[6].length === 8), b = w.buildings[i][6]; const mx = (b[0] + b[2]) / 20, mz = (b[1] + b[3]) / 20, dx = (b[2] - b[0]) / 10, dz = (b[3] - b[1]) / 10, l = Math.hypot(dx, dz); let nx = dz / l, nz = -dx / l; if (ground.inside(b, (mx + nx) * 10, (mz + nz) * 10)) { nx = -nx; nz = -nz; }
  const y = terrain(w, mx, mz) + 1.2; let heard = 0; R.onHit((h) => { if (h.a.kind === 'building' || h.b.kind === 'building') heard = Math.max(heard, h.rel); }); const t = R.add({ shape: R.box(0.9, 0.6, 0.9), x: mx + nx * 6, y, z: mz + nz * 6, mass: 1400, gravity: 0, sweep: true, layer: LAYER.puppet, v: [-nx * 30, 0, -nz * 30], tag: { hear: true } }); run(1, mx, y, mz);
  const out = (t.x - mx) * nx + (t.z - mz) * nz; assert.ok(out > 0.5, `went through: ${out}`); assert.ok(heard > 20, `heard ${heard}`); const s = R.speed(t); assert.ok(Math.hypot(s[0], s[2]) < 12, `still ${s}`); R.remove(t);
});
test('the origin follows the player without disturbing anything', () => {
  const x = 1238, z = 1817, y = terrain(w, x, z), t = R.add({ shape: R.box(0.3, 0.3, 0.3), x, y: y + 0.4, z, mass: 30 }); run(3, x, y, z); const was = [t.x, t.y, t.z]; R.step(1 / 60, x + 600, y, z); R.step(1 / 60, x, y, z); R.read(t); assert.ok(Math.hypot(t.x - was[0], t.y - was[1], t.z - was[2]) < 0.02); R.remove(t);
});
test('many loose things stay cheap', () => { const x = -12, z = -45, y = terrain(w, x, z), L = []; for (let i = 0; i < 120; i++) L.push(R.add({ shape: R.box(0.15, 0.1, 0.2), x: x + (i % 10) * 0.5, y: y + 1 + Math.floor(i / 10) * 0.4, z: z + (i % 7) * 0.5, mass: 4, layer: LAYER.bits })); const t0 = performance.now(); run(2, x, y, z); const ms = (performance.now() - t0) / 120; console.log('ms per step with 120 bits', ms.toFixed(2)); assert.ok(ms < 6); for (const t of L) R.remove(t); });
