import test from 'node:test';
import assert from 'node:assert/strict';
import { gait, turns, spread, stride, N } from '../src/rig.js';
const P = new Float32Array(N), ROOT = { x: 0, y: 0, z: 0, h: 0 };
/** Heel and ball of a foot in the world of the body, from the drawn joints. */
function sole(w, k) { const i = k > 0 ? 9 : 12, [x, y, z, r] = w.q.slice(i * 4, i * 4 + 4), up = [2 * (x * y - z * r), 1 - 2 * (x * x + z * z), 2 * (y * z + x * r)], on = [2 * (x * z + y * r), 2 * (y * z - x * r), 1 - 2 * (x * x + y * y)], p = w.p.slice(i * 3, i * 3 + 3), at = (a) => p.map((v, j) => v - up[j] * 0.075 + on[j] * a); return { heel: at(-0.05), ball: at(0.13) }; }
const pose = (o) => { gait(P, { M: 1, R: 0, ...o }); return spread(turns(P), P, ROOT); };

test('feet stay where they are put down, walking and running', () => {
  for (const [M, R] of [[1, 0], [0.6, 0], [1, 0.15], [1, 0.5], [1, 1]]) for (const k of [1, -1]) {
    const D = 0.62 + (0.3 - 0.62) * R, L = stride(M, R); let slip = 0, last = null, deep = 0, high = 0; for (let i = 0; i <= 40; i++) { const u = (0.2 + 0.3 * (i / 40)) * D, f = sole(pose({ phase: u + (k > 0 ? 0.25 : 0.75), M, R }), k).ball, z = f[2] + L * u; if (last !== null) slip = Math.max(slip, Math.abs(z - last)); last ??= z; high = Math.max(high, Math.abs(f[1])); }
    assert.ok(slip < 0.035, `M ${M} R ${R}: slides ${(slip * 100).toFixed(1)} cm`); assert.ok(high < 0.03, `M ${M} R ${R}: ${(high * 100).toFixed(1)} cm off the ground`);
    for (let i = 0; i < 100; i++) { const s = sole(pose({ phase: i / 100, M, R }), k); deep = Math.min(deep, s.heel[1], s.ball[1]); } assert.ok(deep > -0.035, `M ${M} R ${R}: ${(deep * 100).toFixed(1)} cm into the ground`);
  }
});
test('one foot is always down when walking, and both leave the ground when running', () => {
  const low = (R) => Array.from({ length: 80 }, (_, i) => { const w = pose({ phase: i / 80, R }); return Math.min(...[1, -1].flatMap((k) => Object.values(sole(w, k)).map((p) => p[1]))); }); assert.ok(Math.max(...low(0)) < 0.03, `${Math.max(...low(0))}`); assert.ok(Math.max(...low(1)) > 0.05, `${Math.max(...low(1))}`);
});
test('nothing jumps between two frames, knees only bend one way, and arms swing against the legs', () => {
  for (const R of [0, 0.4, 1]) { let was = null; for (let i = 0; i <= 200; i++) { const q = Float32Array.from(gait(P, { phase: (i / 200) % 1, M: 1, R })); assert.ok(q.every(Number.isFinite)); assert.ok(q[22] >= 0 && q[26] >= 0); if (was) for (let j = 0; j < N; j++) assert.ok(Math.abs(q[j] - was[j]) < 0.16, `number ${j} at ${i / 200}, run ${R}: ${was[j].toFixed(2)} to ${q[j].toFixed(2)}`); was = q; } const f = gait(P, { phase: 0.25, M: 1, R }); assert.ok(f[20] > f[24] + 0.3 && f[12] < f[16] - 0.3, 'left leg ahead, right arm ahead'); }
});
test('standing still is standing: feet flat and level, weight on either leg', () => { for (const rest of [-1, 0, 1]) { const w = pose({ phase: 0.3, M: 0, rest }); for (const k of [1, -1]) for (const p of Object.values(sole(w, k))) assert.ok(Math.abs(p[1]) < 0.02, `${rest} ${k} ${p[1]}`); } });
test('landing bends the knees and keeps the feet down', () => { const w = pose({ phase: 0, M: 0, crouch: 0.5 }); for (const k of [1, -1]) assert.ok(Math.abs(sole(w, k).ball[1]) < 0.03, `${sole(w, k).ball[1]}`); assert.ok(P[22] > 0.8); });
