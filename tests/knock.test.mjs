import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './audit.mjs';
import { Ground, CarSim } from '../src/physics.js';
import { CARS } from '../src/vehicles.js';
const w = load(), ground = new Ground(w), F = ground.furniture, all = [...new Set([...F.cells.values()].flat())];
/** Drive at an object from a clear direction and report what happened. */
function ram(kind, v) {
  F.reset(); for (const o of all) { if (o.kind !== kind) continue; for (let a = 0; a < 6.28; a += 0.5) {
    const sx = Math.sin(a), sz = Math.cos(a), y = ground.height(o.x, o.z, 1e4); let clear = true; for (let d = -1; d < 13 && clear; d++) { const x = o.x - sx * d, z = o.z - sz * d; if (ground.hit(x, z, 1.4, y) || Math.abs(ground.height(x, z, y) - y) > 0.25 || all.some((q) => q !== o && Math.hypot(q.x - x, q.z - z) < 2.5)) clear = false; } if (!clear) continue;
    const s = new CarSim(ground); s.spec = CARS[1]; s.place(o.x - sx * 7, o.z - sz * 7, a, y); s.vf = v; let hit = 0; for (let i = 0; i < 120; i++) { s.step(1 / 60, { throttle: 0, brake: 0, steer: 0, hand: false }); if (s.impact) { hit = s.impact; break; } } const past = (o.x - s.x) * sx + (o.z - s.z) * sz; for (let i = 0; i < 40; i++) s.step(1 / 60, { throttle: 0, brake: 0, steer: 0, hand: false });
    return { broken: o.broken, hit, v: s.vf, past, beyond: (s.x - o.x) * sx + (s.z - o.z) * sz };
  } } throw new Error(`no clear ${kind}`);
}
test('a sign snaps off at speed and the car carries on slower', () => { const r = ram('stop', 14); assert.ok(r.broken); assert.ok(r.hit > 0); assert.ok(r.v > 8 && r.v < 14, `left at ${r.v}`); });
test('a signal mast stops a slow car', () => { const r = ram('pole', 4); assert.ok(!r.broken); assert.ok(r.hit > 0); assert.ok(r.beyond < 0, 'drove through the mast'); });
test('broken objects no longer block, and reset puts them back', () => { ram('stop', 14); assert.ok(F.fallen.size); F.reset(); assert.equal(F.fallen.size, 0); });
