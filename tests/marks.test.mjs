import test from 'node:test';
import assert from 'node:assert/strict';
const pen = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Marks } = await import('../src/marks.js');

test('tyre smoke fades out cleanly and never turns into a solid disc', () => {
  const m = new Marks({ add() {} }, { height: () => 0 }), s = { x: 0, y: 0, z: 0, h: 0, vf: 14, vl: 0, speed: 14, kind: 1, air: 0, slipF: 1, slipR: 1, skidF: 14, skidR: 14, spec: { wb: 2.7, W: 1.8 } }; let seen = 0;
  for (let i = 0; i < 900; i++) { const dt = [1 / 60, 1 / 30, 1 / 144, 0.05][i % 4]; if (i > 500) s.slipF = s.slipR = 0; s.z += s.vf * dt; m.update(dt, [s]); for (let k = 0; k < m.ps.length; k++) { const a = m.pc[k * 4 + 3]; assert.ok(a >= 0 && a <= 0.31, `opacity ${a} in frame ${i}`); assert.ok(m.ps[k] >= 0 && m.ps[k] < 3, `size ${m.ps[k]}`); if (a > 0) seen++; } }
  assert.ok(seen > 1000, `${seen} puffs drawn`); assert.ok(m.ps.every((v) => v === 0), 'all smoke is gone in the end');
});
