// People who fall: joints hold together, they come to rest on the ground, and get up again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rigid, loadJolt } from '../src/rigid.js';
import { BONES, CLIPS, REST, N, turns, spread, clip, mirror, Ragdoll, Rise } from '../src/rig.js';
import { terrain } from '../src/data.js';
import { w, game } from './city.mjs';
const J = await loadJolt(), { ground } = game(), R = new Rigid(J, ground);

test('clips start and end where walking can take over, and stay finite', () => { for (const [n, c] of Object.entries(CLIPS)) for (let t = 0; t <= c.len; t += 0.02) { const P = clip(n, t); assert.equal(P.length, N); assert.ok(P.every(Number.isFinite), n); if (!c.held && !/rise|drop|cheer|wave|eat/.test(n) && t === 0) assert.ok(P.every((v, i) => Math.abs(v - REST[i]) < 0.06), n); } const a = clip('hook', 0.2), b = mirror(mirror(a.slice())); assert.deepEqual(a, b); });
test('a punch reaches well out from the body', () => { const reach = (n, bone) => { const c = CLIPS[n], P = clip(n, c.hit), W = spread(turns(P), P, { x: 0, y: 0, z: 0, h: 0 }); return W.p[bone * 3 + 2]; }; assert.ok(reach('haymaker', 6) > 0.5, `elbow ${reach('haymaker', 6)}`); assert.ok(reach('kick', 12) > 0.8, `foot ${reach('kick', 12)}`); });
test('ragdolls hold together, settle, and stand up again', () => {
  for (const [x, z, v] of [[-894, 42, [3, 2, 1]], [-1000, 10, [-6, 3, 4]], [1238, 1817, [0, 1, -9]], [1225, 1828, [14, 4, 0]]]) {
    const y = terrain(w, x, z) + 0.05, W = spread(turns(REST), REST, { x, y, z, h: 1 }), D = new Ragdoll(R, W, v); D.hit(2, v[0] * 3, 15, v[2] * 3); let t = 0, worst = 0;
    for (; t < 12 && D.quiet < 0.5; t += 1 / 60) { R.step(1 / 60, x, y, z); D.update(1 / 60); const o = D.world(); for (let b = 1; b < 13; b++) { const [a, bx, by, bz] = BONES[b], l = Math.hypot(bx, by, bz), d = Math.hypot(o.p[b * 3] - o.p[a * 3], o.p[b * 3 + 1] - o.p[a * 3 + 1], o.p[b * 3 + 2] - o.p[a * 3 + 2]); worst = Math.max(worst, Math.abs(d - l)); } }
    const o = D.world(), h = ground.height(o.p[0], o.p[2], o.p[1] + 1) , rise = new Rise(o, (a, b, c) => ground.height(a, b, c)); console.log(`settled after ${t.toFixed(1)} s, joints off by ${worst.toFixed(3)} m, hips ${(o.p[1] - h).toFixed(2)} m up, moved ${Math.hypot(o.p[0] - x, o.p[2] - z).toFixed(1)} m, ${rise.name}`);
    assert.ok(t < 11, 'never settled'); assert.ok(worst < 0.16, `joint ${worst}`); assert.ok(o.p[1] - h > -0.05 && o.p[1] - h < 0.6, `hips ${o.p[1] - h}`); let last; while (!rise.done) last = rise.update(1 / 60); assert.ok(Math.abs(last.hip[1] - REST[1]) < 0.03); D.remove();
  }
});
test('nothing is left behind', () => { const n = R.solids.size; assert.equal(n, 0); });
