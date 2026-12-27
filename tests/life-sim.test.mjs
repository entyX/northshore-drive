// The campaign's clock, needs, food and light, without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, PACE, dayOf, hourOf, dateText, timeText, until } from '../src/life-sim/clock.js';
import { LASTS, LOW, PLACES, CLINIC, newLife, cleanLife, pass, weak, spent, tidy, eat, wash, sleep, sleepTime, collapse } from '../src/life-sim/needs.js';
import { menuFor, driveThru, listed } from '../src/life-sim/food.js';
import { skyAt } from '../src/life-sim/sky.js';
import { HOME, newCareer, rent, payRent, cleanCareer } from '../src/career.js';
import { Save, KEY } from '../src/save.js';
import { w, game, store } from './city.mjs';
import { arriveOnFoot } from '../src/arrive.js';
import { roads } from './city.mjs';
const { ground } = game();

test('the clock reads like a clock and the calendar like a calendar', () => {
  assert.deepEqual([0, 8 * HOUR, 12 * HOUR + 5, 23 * HOUR + 59].map(timeText), ['12:00 AM', '8:00 AM', '12:05 PM', '11:59 PM']); assert.equal(dateText(0), 'Mon, Dec 7'); assert.equal(dateText(25 * DAY), 'Fri, Jan 1'); assert.equal(until(22 * HOUR, 7), 9 * HOUR); assert.equal(until(7 * HOUR, 7), DAY); assert.equal(DAY / PACE / 60, 12);
});
test('nobody has to eat for days, and one meal is enough for a good while', () => {
  const l = newLife(); let h = 0; while (l.food >= LOW) { pass(l, HOUR); l.energy = 90; h++; } assert.ok(h > 3 * 24, `hungry after ${h} hours`); while (!spent(l)) { pass(l, HOUR); l.energy = 90; h++; } assert.ok(h > 4 * 24, `collapsed after ${h} hours`);
  const m = { ...newLife(), food: 20 }; eat(m, [menuFor('Burgermaster').items[0]]); assert.ok((m.food - LOW) * LASTS.food / 100 > 36, 'a burger lasts a day and a half'); eat(m, menuFor('Burgermaster').items); assert.ok(m.food > 99 && m.food <= 100);
});
test('a need is mentioned once when it runs low', () => { const l = { ...newLife(), food: LOW + 0.5 }, said = []; for (let i = 0; i < 600; i++) said.push(...pass(l, 1).low); assert.deepEqual(said, ['food']); });
test('sleep: at night until seven, by day eight hours, a couch does less than a bed, and nobody starves asleep', () => {
  const bed = PLACES.find((p) => p.id === 'inn'), couch = PLACES.find((p) => p.id === 'couch'), at = (h) => ({ ...newLife(), minute: h * HOUR, energy: 10, clean: 40 }); let l = at(23); const r = sleep(l, bed); assert.equal(hourOf(l.minute), 7); assert.equal(dayOf(l.minute), 1); assert.equal(r.days, 1); assert.equal(l.energy, 100); assert.equal(l.clean, 100); assert.ok(l.food > 80);
  l = at(13); assert.equal(sleepTime(l), 8 * HOUR); sleep(l, couch); assert.equal(l.energy, couch.energy); assert.ok(l.clean < 40); l = { ...at(23), energy: 90 }; sleep(l, couch); assert.equal(l.energy, 90);
  l = at(9); wash(l); assert.equal(l.clean, 100); assert.ok(tidy(at(9)) === 1 && tidy({ ...l, clean: 5 }) < 1);
});
test('a normal life never collapses: three weeks of two shifts a day, a bed and a meal every other day', () => {
  const l = newLife(); for (let d = 0; d < 21; d++) { for (let i = 0; i < 2; i++) { pass(l, 6 * HOUR); assert.equal(spent(l), null); assert.ok(!weak(l), `day ${d}`); } if (d % 2) eat(l, [menuFor('Bento Teriyaki').items[0]]); pass(l, Math.max(0, until(l.minute, 22) % (12 * HOUR))); sleep(l, { energy: 75 }); }
});
test('collapsing costs no more than you have and leaves you able to carry on', () => { for (const cash of [0, 50, 900]) { const l = { ...newLife(), food: 0, energy: 3 }, c = { ...newCareer(), cash }, r = collapse(l, c); assert.equal(r.bill, Math.min(cash, CLINIC.bill)); assert.ok(c.cash >= 0 && !spent(l) && !weak(l) && l.food >= 50); } });
test('rent falls due every week, also when several weeks go by at once', () => { const c = { ...newCareer(), cash: HOME.movein + 2 * HOME.rent }; rent(c, 2); assert.equal(payRent(c, 8).rent, 0); assert.deepEqual(payRent(c, 2 + 21), { rent: 3 * HOME.rent, short: HOME.rent }); assert.equal(c.cash, 0); assert.equal(c.owed, HOME.rent); assert.equal(c.rentDay, 30); });
test('every place to eat has a menu, the well-known ones the right one, and fast food has a window', () => {
  const l = w.pois.filter((p) => p[1] === 'food'); assert.ok(l.length > 200); for (const p of l) { const m = menuFor(p[0]); assert.ok(m.title && m.items.length >= 4 && m.items.length <= 9 && m.items.every((i) => i.name && i.fill > 0), p[0]); }
  for (const [n, t] of [["McDonald's", 'Burgers'], ['Taco Bell', 'Tacos and burritos'], ['Pizza Hut', 'Pizza'], ['Starbucks', 'Coffee'], ['Bento Teriyaki', 'Teriyaki'], ['Pho Vina', 'Vietnamese'], ['Subway', 'Sandwiches'], ['Capital Burgue', 'Burgers'], ['Chick-fil-A', 'Chicken'], ['Kro Bar', 'Grill']]) assert.equal(menuFor(n).title, t, n);
  assert.ok(["McDonald's", "Wendy's", 'Taco Bell', 'KFC'].every(driveThru)); assert.ok(!driveThru("Russell's Restaurant & Loft")); assert.equal(listed([{ name: 'Burger' }, { name: 'Fries' }, { name: 'Soda' }]), 'Burger, fries and soda');
});
test('places to sleep and wash are on the map, and every restaurant has a doorstep close by', () => {
  for (const p of [...PLACES.map((q) => [q.place, q.at]), [CLINIC.name, CLINIC.at]]) assert.ok(w.pois.some((q) => q[0] === p[0] && Math.hypot(q[2] - p[1][0], q[3] - p[1][1]) < 5), p[0]);
  const far = w.pois.filter((p) => p[1] === 'food').map((p) => [p[0], arriveOnFoot(w, ground, roads, p[2], p[3]).d]).filter((q) => q[1] > 60); assert.deepEqual(far, []);
});
test('the light runs smoothly through the day and is dark at night', () => {
  let was = skyAt(0); for (let m = 2; m <= DAY; m += 2) { const s = skyAt(m); assert.ok(Math.abs(s.night - was.night) < 0.05 && Math.abs(s.si - was.si) < 0.35 && Math.abs(s.hor.r - was.hor.r) < 0.06, timeText(m)); assert.ok(s.dir[1] > 0 && s.si >= 0); was = s; }
  assert.deepEqual([3, 12, 17.5, 23].map((h) => skyAt(h * HOUR).key), ['night', 'day', 'golden', 'night']); assert.equal(skyAt(12 * HOUR).night, 0); assert.equal(skyAt(23 * HOUR).night, 1); assert.ok(skyAt(8 * HOUR).dir[0] > 0 && skyAt(16 * HOUR).dir[0] < 0, 'east to west'); assert.ok(skyAt(12 * HOUR, true).wet === 1);
});
test('saves from before the clock keep money, home and cars, and nonsense is dropped', () => {
  const s = store({ [KEY]: JSON.stringify({ version: 2, mode: 'campaign', slots: { campaign: { owned: ['versa12'], career: { cash: 640, home: HOME.id, rentIn: 3, jobs: { coffee: 4 } } } } }) }), { slot } = new Save(s); assert.equal(slot.career.cash, 640); assert.equal(slot.career.home, HOME.id); assert.equal(slot.career.rentDay, HOME.every); assert.deepEqual(slot.owned, ['versa12']); assert.deepEqual(slot.life, newLife());
  for (const bad of [null, 3, [], { minute: -1 }, { minute: 'x', food: NaN, energy: '4' }]) assert.deepEqual(cleanLife(bad), newLife()); assert.equal(cleanLife({ food: 900 }).food, 100); assert.equal(cleanCareer({ home: HOME.id, rentDay: -4 }).rentDay, HOME.every);
});
