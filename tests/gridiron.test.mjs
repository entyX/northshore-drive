import test from 'node:test';
import assert from 'node:assert/strict';
import { Gridiron, SIDE, END, HALF, QUARTER } from '../src/gridiron.js';
const seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const play = (seed, secs, each = () => {}) => { const n = {}, G = new Gridiron({ random: seeded(seed), on: (e, d) => { n[e] = (n[e] || 0) + 1; n.last = [e, d]; if (e === 'final') (n.scores ||= []).push(d.score); } }); for (let i = 0; i < secs * 30; i++) { G.update(1 / 30); each(G, i); } return [G, n]; };

test('games play themselves to believable scores', () => {
  const all = []; for (const s of [1, 2, 3]) { const [, n] = play(s, 2600); assert.ok(n.final >= 2, `only ${n.final} games`); assert.ok(n.catch && n.drop && n.tackle && n.touchdown && n.punt, JSON.stringify(n)); all.push(...n.scores); } const mean = all.flat().reduce((a, b) => a + b, 0) / all.length / 2; assert.ok(mean > 5 && mean < 35, `mean score ${mean}`); for (const [a, b] of all) assert.ok(a < 80 && b < 80);
});
test('nobody leaves the field, the ball stays with somebody and no play hangs', () => { let same = 0, was = ''; play(7, 1500, (G) => { for (const m of [...G.men[0], ...G.men[1]]) assert.ok(Math.abs(m.x) < SIDE + 5 && Math.abs(m.z) < END + 4 && Number.isFinite(m.x + m.z)); assert.ok(Math.abs(G.los) <= HALF); assert.ok(G.down >= 1 && G.down <= 4); const k = G.phase + G.down + G.quarter + G.poss; same = k === was ? same + 1 : 0; was = k; assert.ok(same < 45 * 30, `stuck in ${k}`); }); });
test('teams change ends and the clock runs out', () => { const G = new Gridiron({ random: seeded(3) }), a = G.dir(0); G.quarter = 2; assert.equal(G.dir(0), -a); assert.equal(G.dir(1), a); assert.equal(G.clock, QUARTER); });
test('a person can take the quarterback\'s place, snap, throw and be tackled', () => {
  const ev = [], G = new Gridiron({ random: seeded(11), on: (e) => ev.push(e) }), u = G.join(0); G.poss = 0; G.first(0, 0); for (let i = 0; i < 900 && G.phase !== 'set'; i++) { [u.x, u.z] = G.spot(u); G.update(1 / 30); } assert.equal(G.phase, 'set'); assert.ok(G.snap()); for (let i = 0; i < 30; i++) G.update(1 / 30); assert.equal(G.carrier, u); assert.equal(G.pass(0), false); assert.ok(G.pass(7)); assert.equal(G.pass(8), false, 'one pass a play'); for (let i = 0; i < 300 && G.phase === 'live'; i++) G.update(1 / 30); assert.ok(ev.some((e) => ['catch', 'drop', 'pick'].includes(e)), ev.join()); const at = [u.x, u.z]; for (let i = 0; i < 200; i++) G.update(1 / 30); assert.deepEqual([u.x, u.z], at, 'the rules never move a person'); G.leave(); assert.equal(G.user, null);
});
test('standing with the ball gets a person tackled, running it home scores', () => {
  const go = (run) => { const ev = [], G = new Gridiron({ random: seeded(5), on: (e, d) => ev.push([e, d]) }), u = G.join(0); G.poss = 0; G.first(G.dir(0) * (HALF - 12), 0); while (G.phase !== 'set') { [u.x, u.z] = G.spot(u); G.update(1 / 30); } G.snap(); if (run) for (const m of G.men[1]) m.down = 9; for (let i = 0; i < 400 && G.phase === 'live'; i++) { if (run) u.z += (G.dir(0) * 5.8) / 30; G.update(1 / 30); } return ev; }; assert.ok(go(false).some(([e, d]) => /sack|tackle/.test(e) && d.m.user)); assert.ok(go(true).some(([e, d]) => e === 'touchdown' && d.m.user));
});
test('fourth down can be kicked', () => { const G = new Gridiron({ random: seeded(2) }); G.join(0); G.poss = 0; G.first(G.dir(0) * 30, 0); assert.equal(G.kickNow(), false); G.down = 4; assert.ok(G.kickNow()); assert.equal(G.live.kick, 'goal'); });
