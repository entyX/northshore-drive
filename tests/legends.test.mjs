// THE JSN UPDATE: who BoyTiger is, the wall puzzle, the tryout and what is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isBoyTiger, press, solved, scramble, cipher, answers, shift, madeTeam, TRYOUT, cleanLegend, weaponFor, WEAPONS, INCURSION_ODDS, rollIncursion } from '../src/legends/rules.js';

test('BoyTiger is found under any spelling, and nobody else is', () => {
  for (const n of ['BoyTiger', 'BoyTiger1', 'BoyTiger_1', 'boy tiger', 'BOYTIGER-1']) assert.ok(isBoyTiger(n), n);
  for (const n of ['', 'Tiger', 'Boy', 'fish', null, undefined, 7]) assert.ok(!isBoyTiger(n), String(n));
  assert.ok(isBoyTiger('', null, 'BoyTiger1'), 'a campaign file name counts');
});
test('BoyTiger\'s RPG never reloads and never runs out', () => { const r = weaponFor('rpg', true); assert.equal(r.reload, 0); assert.ok(r.endless); assert.ok(r.rate < WEAPONS.rpg.rate / 5); assert.equal(weaponFor('rpg', false), WEAPONS.rpg); });
test('every wall can be solved', () => {
  let s = 1; const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) { const g = scramble(random); assert.ok(g.reduce((a, b) => a + b, 0) >= 9); // solve by brute force over the first row, chasing the lights down
    let ok = false; for (let m = 0; m < 32 && !ok; m++) { let q = g.slice(); for (let c = 0; c < 5; c++) if (m >> c & 1) q = press(q, c); for (let r = 1; r < 5; r++) for (let c = 0; c < 5; c++) if (q[(r - 1) * 5 + c]) q = press(q, r * 5 + c); ok = solved(q); } assert.ok(ok); }
});
test('the cipher is the phrase moved round the alphabet, and its last word opens it', () => { const c = cipher(() => 0.3); assert.equal(shift(c.text, -c.k), c.plain); assert.ok(answers(c, ` ${c.answer.toLowerCase()} `)); assert.ok(!answers(c, 'nope')); });
test('the tryout needs five of seven', () => { assert.equal(TRYOUT.throws, 7); assert.ok(madeTeam(5)); assert.ok(!madeTeam(4)); });
test('an incursion is one in a million', () => { assert.equal(INCURSION_ODDS, 1e-6); assert.ok(!rollIncursion(() => 0.5)); assert.ok(rollIncursion(() => 1e-7)); });
test('what is kept is cleaned', () => { const l = cleanLegend({ mighty: 1, guns: { pistol: { ammo: -5, mag: 99 }, laser: { ammo: 3 } }, agent: 7, planet: 'eaten' }); assert.equal(l.mighty, true); assert.deepEqual(l.guns, { pistol: { ammo: 0, mag: 12 } }); assert.equal(l.agent, 0); assert.equal(l.planet, ''); });
test('bumping into somebody on a bike or in a slow car is not a crime', async () => { const { bump } = await import('../src/law.js'); assert.ok(bump({ bike: true, speed: 30 })); assert.ok(bump({ speed: 6 })); assert.ok(!bump({ speed: 18 })); });
test('police and Secret Service ranks climb with points, and careers survive a save', async () => {
  const { COP_RANKS, SS_RANKS, rankFor, EXAM, PASS, cleanLegend } = await import('../src/legends/rules.js');
  assert.equal(rankFor(COP_RANKS, 0), 0); assert.equal(rankFor(COP_RANKS, 799), 1); assert.equal(rankFor(COP_RANKS, 1e6), COP_RANKS.length - 1); assert.equal(rankFor(SS_RANKS, 1000), 2);
  for (const q of EXAM) assert.ok(q.right >= 0 && q.right < q.a.length); assert.ok(EXAM.length >= 6 && PASS <= 6);
  assert.deepEqual(cleanLegend({}).cop, { rank: -1, xp: 0 }); assert.deepEqual(cleanLegend({ cop: { rank: 0, xp: 900 } }).cop, { rank: 2, xp: 900 }); assert.deepEqual(cleanLegend({ ss: { rank: 9, xp: -5 } }).ss, { rank: 0, xp: 0 });
});
