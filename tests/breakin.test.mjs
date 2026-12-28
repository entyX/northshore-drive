// Homes, closed shops, tills and cars to order.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Latch, Loot, Till, homeNow, signs, haul, markOf, hitLately, AT, numberOf, tillOf, trust, carPays } from '../src/crime/breakin.js'; import { cleanCrime, newCrime, goodOf } from '../src/crime/rules.js'; import { DAY, HOUR } from '../src/life-sim/clock.js';
const seed = (n = 1) => () => ((n = (n * 16807) % 2147483647) / 2147483647), run = (s, f, t = 90, dt = 1 / 30) => { for (let i = 0; i < t / dt && !s.over && !s.end; i++) { f(s, dt); s.step(dt); } return s; };
const hold = (s, id, dt) => { if (s.on !== id) { if (s.on) s.act(s.on, 'up'); s.act(id, 'down'); } s.act(id, 'hold', dt); }, free = (s) => { if (s.on) s.act(s.on, 'up'); };
const three = [goodOf('laptop'), { ...goodOf('phone'), hid: true }, goodOf('watch')];
test('homes are mostly empty in working hours, and nobody is out all night', () => { const n = (h, who) => Array.from({ length: 400 }, (_, i) => homeNow(i, 2 * DAY + h * HOUR)).filter((q) => q.who === who).length; assert.ok(n(11, 'out') > 150); assert.ok(n(2, 'asleep') > 300 && n(2, 'awake') === 0); assert.ok(n(20, 'awake') > 220); assert.deepEqual(homeNow(5, 900), homeNow(5, 901)); assert.ok(signs(homeNow(5, 900), 900)); });
test('every haul is six real things', () => { for (const k of ['home', 'garage', 'market', 'other']) { const l = haul(k, seed(4), 0.5); assert.equal(l.length, 6); assert.equal(new Set(l.map((g) => g.id)).size, 6); assert.ok(l.every((g) => g.value > 0 && g.size)); } });
test('a place is left alone for a week, and the save keeps that', () => { const c = newCrime(); c.taken.push(markOf(812, AT.home, 3 * DAY)); const d = cleanCrime(JSON.parse(JSON.stringify(c))); assert.ok(hitLately(d.taken, 812, AT.home, 9 * DAY)); assert.ok(!hitLately(d.taken, 812, AT.home, 10 * DAY)); assert.ok(!hitLately(d.taken, 812, AT.shop, 4 * DAY)); });
test('an order for a car is kept, and nonsense is not', () => { const o = { car: 'heron', x: 10, z: -20, by: 5000, street: 'Main Street' }; assert.deepEqual(cleanCrime({ order: o, cars: 3 }).order, o); assert.equal(cleanCrime({ order: { ...o, x: 'a' } }).order, null); assert.equal(cleanCrime({ order: { ...o, car: '<b>' } }).order, null); });
test('cars: ordered, dear and whole ones pay more', () => { assert.ok(carPays(90000, 1, true) > carPays(9000, 1, true)); assert.ok(carPays(9000, 1, true) > carPays(9000, 1)); assert.ok(carPays(9000, 0.4, true) < carPays(9000, 1, true)); const l = [0, 2, 6, 40].map(trust); assert.ok(l.every((v, i) => !i || v > l[i - 1])); });
test('a till holds 150 to 900 dollars', () => { for (const t of ['market', 'shop']) for (let i = 0; i < 40; i++) { const n = tillOf(`Shop ${i}`, t, i * 500); assert.ok(n >= 150 && n <= 900, `${n}`); } assert.notEqual(numberOf('a'), numberOf('b')); });
test('a latch opens for somebody careful, and noise is noticed', () => {
  const s = run(new Latch({ hard: 1 }, { rnd: seed(3) }), (q, dt) => { const m = (q.band[0] + q.band[1]) / 2; if (q.eye || q.v >= m) free(q); else hold(q, 'latch', dt); }); assert.ok(s.open && !s.caught); const t = run(new Latch({}, { rnd: seed(3) }), (q, dt) => hold(q, 'latch', dt)); assert.ok(t.caught && !t.open);
});
test('inside: things go in the bag, drawers first, and time runs out', () => {
  const s = new Loot({ items: three, time: 30 }, { rnd: seed(5) }); run(s, (q, dt) => hold(q, 'g0', dt), 3); assert.equal(s.took[0].id, 'laptop'); run(s, (q, dt) => hold(q, s.did.d1 >= 1 ? 'g1' : 'd1', dt), 3); assert.equal(s.took[1].id, 'phone'); run(s, (q) => free(q), 40); assert.ok(s.rings && !s.caught); assert.ok(s.things().length);
  const t = run(new Loot({ items: three, sleeper: true }, { rnd: seed(5) }), (q, dt) => hold(q, 'g2', dt)); assert.ok(t.caught);
});
test('the safe opens only in the green, and the alarm can be put off once', () => { const s = new Loot({ items: three, time: 60, alarm: true, safe: 500 }, { rnd: seed(6) }), was = s.t0; run(s, (q, dt) => hold(q, 'alarm', dt), 4.2); assert.ok(s.t0 > was + 10); run(s, (q, dt) => (q.v > 0.36 && q.v < 0.64 ? hold(q, 'safe', dt) : free(q)), 40); assert.equal(s.cash, 500); });
test('a clerk fills the bag while the mark is in the green, screams when pressed too hard, and reaches for the alarm', () => {
  const s = run(new Till({ sum: 400 }, { rnd: seed(7) }), (q, dt) => { if (q.hand) { free(q); q.act('button', 'down'); q.act('button', 'up'); } else if (q.fear < 0.6) hold(q, 'clerk', dt); else free(q); }); assert.equal(s.cash, 400); assert.ok(s.stopped && !s.silent && !s.caught);
  const t = run(new Till({}, { rnd: seed(7) }), (q, dt) => hold(q, 'clerk', dt)); assert.ok(t.caught); const u = run(new Till({}, { rnd: seed(7) }), () => {}, 12); assert.ok(u.silent && u.cash === 0);
});
