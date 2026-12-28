// Serving time: the length of a sentence, time off, noodles, trouble, the games, the way out, and saves.
import test from 'node:test'; import assert from 'node:assert/strict';
import { newJail, cleanJail, left, leftText, most, idle, worked, hole, again, answer, trouble, helped, newDeck, count, TURNS } from '../src/crime/jail.js';
import { Cards, Lift, Cart, turnOf } from '../src/crime/yard.js'; import { newCrime, cleanCrime, evidence } from '../src/crime/rules.js'; import { CHARGES, newCase } from '../src/crime/court.js'; import { OFFENCES } from '../src/law.js'; import { MAKE } from '../src/work/shapes.js'; import { seeded } from '../src/life-sim/resume.js'; import { DAY, HOUR } from '../src/life-sim/clock.js';
const T = 10 * DAY + 9 * HOUR, look = (s) => { for (const t of s.things()) assert.ok(t.kind === 'person' || MAKE[t.kind], t.kind); s.panel(); s.hint(); s.tickets(); };
const run = (s, turn, secs = 300) => { for (let t = 0; t < secs && !s.over; t += 0.05) { turn(s, 0.05); s.update(0.05); look(s); } assert.ok(s.over, 'it ends'); return s; };

test('good work takes up to a third off, and no more', () => {
  const j = newJail(T, 9); assert.equal(left(j, T), 9 * DAY); assert.equal(leftText(j, T), '9 days'); for (let i = 0; i < 40; i++) worked(j, 'kitchen', 1, T + i * DAY); assert.equal(j.off, most(j)); assert.equal(j.until, T + 6 * DAY); assert.equal(j.noodles, 122); const bad = newJail(T, 9), r = worked(bad, 'books', 0.1, T); assert.equal(r.off, 0); const wait = newJail(T, 3, 'court'); assert.equal(worked(wait, 'laundry', 1, T).off, 0); assert.equal(wait.laundry, 1);
});
test('two turns a day, in working hours', () => { const j = newJail(T, 9); assert.equal(idle(j, T), ''); for (let i = 0; i < TURNS; i++) worked(j, 'kitchen', 1, T); assert.ok(idle(j, T)); assert.equal(idle(j, T, true), ''); assert.equal(idle(j, T + DAY), ''); assert.ok(idle(j, T + 14 * HOUR)); });
test('the hole takes good time back; the lawyer can shorten it once', () => {
  const j = newJail(T, 12); worked(j, 'kitchen', 1, T); hole(j, 5); assert.equal(j.off, 0); assert.equal(left(j, T), 17 * DAY); assert.equal(again(j, 0.9), 0); assert.ok(j.asked); assert.ok(again(newJail(T, 12), 0.1) >= 1); const w = newJail(T, 3, 'court'); hole(w, 5); assert.equal(left(w, T), 3 * DAY, 'court does not wait');
});
test('trouble: paying costs noodles, telling costs respect, standing can go either way', () => {
  const j = newJail(T, 9); answer(j, 'pay', 0); assert.deepEqual([j.noodles, j.respect], [0, -1]); answer(j, 'tell', 0); assert.equal(j.respect, -3); assert.equal(answer(j, 'stand', 0.99).hole, true); assert.equal(answer(j, 'stand', 0).hole, false); assert.ok(trouble({ respect: 8 }) < trouble({ respect: 0 })); assert.ok(helped({ respect: 6, noodles: 0 }) && !helped({ respect: 0, noodles: 3 }));
});
test('twenty-one: aces, wins and losses, and never more than what is there', () => {
  const c = (...f) => f.map((x) => ({ f: x })); assert.equal(count(c('A', 'K')), 21); assert.equal(count(c('A', 'A', '9')), 21); assert.equal(count(c('A', '9', '5')), 15); assert.equal(new Set(newDeck(seeded('x')).map((q) => q.f + q.s)).size, 52); let sum = 0;
  for (let n = 0; n < 60; n++) { let games = 0; const s = run(new Cards({ noodles: 4 }, { rnd: seeded(`g${n}`) }), (q) => { const p = q.panel(); if (!p?.buttons.length) return; if (q.phase === 'done') games++; q.act(q.phase === 'stake' ? `b${Math.min(2, q.purse)}` : q.phase === 'mine' ? (count(q.mine) < 16 ? 'hit' : 'stand') : games > 3 ? 'stop' : 'more', 'down'); }, 900); assert.ok(s.purse >= 0); sum += s.net; } assert.ok(Math.abs(sum) < 90, `fair enough: ${sum}`);
});
test('weights: letting go in the green counts', () => { const s = run(new Lift({}, { rnd: seeded('l') }), (q) => { if (!q.on && q.v < 0.02) q.act('bar', 'down'); else if (q.on && q.v > (q.a + q.b) / 2) q.act('bar', 'up'); }); assert.ok(s.score > 0.95); });
test('the cart: patience gets you out, greed gets you caught, waiting misses it', () => {
  const play = (n, careful, help) => run(new Cart({ help }, { rnd: seeded(`c${n}`) }), (s, dt) => { const id = !s.in ? 'cart' : `s${[0, 1, 2].find((i) => !(s.did[`s${i}`] >= 1)) ?? 0}`; if (careful && s.eye) { if (s.on) s.act(s.on, 'up'); return; } s.act(id, 'rub', dt); }); let good = 0, rash = 0, alone = 0; for (let n = 0; n < 40; n++) { if (play(n, true, true).free) good++; if (play(n, true, false).free) alone++; if (play(n, false, false).caught) rash++; } assert.ok(good >= 34, `with help ${good}`); assert.ok(alone >= 20 && alone <= good, `without ${alone}`); assert.ok(rash >= 36, `rash ${rash}`); const idle1 = run(new Cart({}, { rnd: seeded('z') }), () => {}); assert.ok(!idle1.free && !idle1.caught);
});
test('every turn of work can be drawn and ends', () => { for (const k of ['kitchen', 'laundry', 'books']) run(turnOf(k, { rnd: seeded(k) }), () => {}); });
test('escaping is a felony with a warrant, and the jail survives a save', () => {
  assert.ok(OFFENCES.escape && CHARGES.escape.cls === 'felony'); const c = newCrime(); assert.ok(evidence(c, 'officer', 'escape', 1, T, 'Jail')); assert.ok(newCase({ file: c.file, minute: T }).types.includes('escape')); c.jail = newJail(T, 9); worked(c.jail, 'laundry', 0.9, T); assert.deepEqual(cleanCrime(JSON.parse(JSON.stringify(c))).jail, c.jail);
  for (const bad of [null, 5, {}, { from: 9, until: 3 }, { from: 'a', until: 3 }]) assert.equal(cleanJail(bad), null); assert.equal(cleanJail({ from: 1, until: 900, noodles: 1e9, respect: -99 }).noodles, 999);
});
