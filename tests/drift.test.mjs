import test from 'node:test';
import assert from 'node:assert/strict';
import { Drift } from '../src/drift.js';
const make = () => { const log = [], d = new Drift({ emit: (n, e) => log.push([n, e]) }); return { d, log }; }, slide = (vl, vf = 14) => ({ vf, vl, air: false, slipR: 0.8 }), dt = 1 / 60;
const run = (d, s, secs, hit) => { for (let t = 0; t < secs; t += dt) d.update(dt, s, hit); };
test('a held slide scores, more for angle and speed', () => { const go = (s) => { const { d, log } = make(); run(d, s, 2); run(d, slide(0), 2); return log.find((l) => l[0] === 'drift')?.[1].score || 0; }; assert.ok(go(slide(6)) > 200); assert.ok(go(slide(10)) > go(slide(6))); assert.ok(go(slide(9, 21)) > go(slide(6))); });
test('normal driving and tiny slides score nothing', () => { const { d, log } = make(); run(d, slide(1), 10); run(d, { ...slide(8), slipR: 0 }, 5); assert.equal(log.length, 0); assert.equal(d.points, 0); });
test('linked slides raise the multiplier, a pause banks the score', () => { const { d, log } = make(); run(d, slide(7), 1); run(d, slide(0), 0.5); run(d, slide(-7), 1); assert.ok(d.mult > 1); run(d, slide(0), 2); assert.equal(log.length, 1); assert.equal(log[0][1].best, true); assert.equal(d.mult, 1); });
test('a crash loses the chain', () => { const { d, log } = make(); run(d, slide(7), 2); d.update(dt, slide(7), 6); assert.equal(log[0][0], 'driftLost'); assert.equal(d.best, 0); });
