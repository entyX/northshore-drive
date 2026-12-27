// The rules of Campaign Mode, played without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, HOME, STOCK, CHEAPEST, jobOf, closed, shiftPay, offer, tip, finish, payRent, buy, rent, rest, price, objective, newCareer, cleanCareer, worked } from '../src/career.js';
import { Shift } from '../src/shift.js';
import { Save, upgrade, newSlot, KEY } from '../src/save.js';
import { newLife } from '../src/life-sim/needs.js';
import { ALL_CARS, specOf } from '../src/cars.js';
import { w } from './city.mjs';
const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = String(v); } }), seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

test('a campaign starts with no money, job, home or car, and nothing that needs them is open', () => {
  const s = new Save(store()); s.mode = 'campaign'; const { career: c, owned } = s.slot; assert.deepEqual([c.cash, c.home, c.run, worked(c), owned.length], [0, null, null, 0, 0]);
  const open = JOBS.filter((j) => !closed(c, j, 0)); assert.ok(open.length >= 4 && open.every((j) => !j.need), open.map((j) => j.id).join()); assert.equal(objective(c, s.slot).id, 'first'); assert.ok(!buy(c, s.slot, STOCK[0]) && !rent(c));
});
test('every workplace is a place on the map', () => { const gone = JOBS.filter((j) => !w.pois.some((p) => p[0] === (j.poi || j.place) && Math.hypot(p[2] - j.at[0], p[3] - j.at[1]) < 60)).map((j) => j.place); assert.deepEqual([...new Set(gone)], []); });
test('from nothing to a car, a home and a better job, always with something to do', () => {
  const slot = { ...newSlot(), career: newCareer() }, c = slot.career, seen = [], cars = () => slot.owned.length; let n = 0, first = 0, home = 0;
  while (n < 80) {
    const o = objective(c, slot); if (seen.at(-1) !== o.id) seen.push(o.id); if (o.id === 'free') break; assert.ok(o.text && o.note);
    if (o.id === 'buy') { assert.ok(buy(c, slot, STOCK[0])); first = n; continue; } if (o.id === 'rent') { assert.ok(rent(c)); home = n; continue; }
    const j = (o.at && !closed(c, jobOf(o.at) || JOBS[0], cars()) && jobOf(o.at)) || JOBS.filter((q) => !closed(c, q, cars())).sort((a, b) => b.pay - a.pay)[0]; assert.ok(j, `nothing to do at ${o.id}`);
    n++; const at = offer(j, 1500, null); finish(c, j, j.kind === 'shift' ? shiftPay(j, 0.7) : at.pay + tip({ ...at, t: at.par, bumps: 0 })); assert.ok(c.cash >= 0);
  }
  assert.deepEqual(seen, ['first', 'bag', 'save', 'buy', 'drive', 'deposit', 'rent', 'better', 'free']); assert.ok(first >= 5 && first <= 16, `first car after ${first} jobs`); assert.ok(home > first && n <= 35, `free after ${n}`);
});
test('pay, tips and rent', () => {
  const j = jobOf('coffee'); assert.ok(shiftPay(j, 0) > 0 && shiftPay(j, 1) > shiftPay(j, 0.6) && shiftPay(j, 0.6) > shiftPay(j, 0)); assert.equal(tip({ pay: 100, t: 10, par: 60, bumps: 0 }), 40); assert.equal(tip({ pay: 100, t: 130, par: 60, bumps: 0 }), 0); assert.ok(tip({ pay: 100, t: 10, par: 60, bumps: 2 }) < 40); assert.ok(offer(jobOf('depot'), 4000, specOf('hauler')).pay > offer(jobOf('depot'), 4000, specOf('versa12')).pay);
  const c = newCareer(); c.cash = HOME.movein; assert.ok(rent(c, 3)); assert.equal(c.cash, 0); finish(c, j, 70); assert.equal(payRent(c, 3 + HOME.every - 1).rent, 0); let r = payRent(c, 3 + HOME.every); assert.deepEqual(r, { rent: HOME.rent, short: HOME.rent - 70 }); assert.equal(c.owed, HOME.rent - 70); assert.equal(payRent(c, 3 + HOME.every).rent, 0); assert.match(closed(c, jobOf('tech'), 1), /rent/); finish(c, j, 500); assert.equal(c.owed, 0);
  c.last = ['coffee', 'coffee']; assert.match(closed(c, j, 0), /hours/); rest(c); assert.equal(closed(c, j, 0), '');
});
test('the lot sells every car but the buses, once each, and the cheapest comes first', () => { assert.equal(STOCK.length, ALL_CARS.filter((c) => !c.bus).length); assert.ok(STOCK.every((c, i) => price(c) > 0 && (!i || price(c) >= price(STOCK[i - 1])))); const s = { ...newSlot() }, c = { ...newCareer(), cash: CHEAPEST * 2 }; assert.ok(buy(c, s, STOCK[0])); assert.ok(!buy(c, s, STOCK[0])); assert.equal(c.cash, CHEAPEST); });
test('shifts: good hands score high, idle ones score nothing, and all of them end', () => {
  for (const j of JOBS.filter((q) => q.kind === 'shift')) for (const simple of [false, true]) {
    const good = new Shift(j, { rnd: seeded(7), simple }), idle = new Shift(j, { rnd: seeded(9), simple }); let t = 0;
    for (; t < 60 * 120 && !good.over; t++) { const { gap: [a, b], task } = good; if (good.pause <= 0) { if (task.type === 'stop') { if (Math.abs(good.at - (a + b) / 2) < 0.03) good.press('E'); } else if (task.type === 'fill') { if (!good.down) good.press('E'); else if (good.at > (a + b) / 2 - 0.02) good.release('E'); } else if (t % 12 === 0) good.press(good.keys[good.i]); } good.update(1 / 60); }
    assert.ok(good.over && good.score > 0.9, `${j.id} ${good.score}`); for (t = 0; t < 60 * 120 && !idle.over; t++) idle.update(1 / 60); assert.ok(idle.over && idle.score === 0, j.id); if (simple) assert.ok(!good.list.some((q) => q.type === 'keys'));
  }
});
test('the campaign survives a reload, keeps apart from the other modes, and starts over cleanly', () => {
  const s = store(), a = new Save(s); a.mode = 'campaign'; Object.assign(a.slot.career, { cash: 321, home: HOME.id, rentDay: 4, jobs: { coffee: 3 }, run: { job: 'subs', stops: [{ x: 10, z: 20, name: '1 Main St' }], done: 0, pay: 44, par: 200, t: 12.4, bumps: 1 } }); a.slot.owned.push('versa12'); a.write();
  const b = new Save(s); assert.equal(b.mode, 'campaign'); assert.equal(b.slot.career.cash, 321); assert.equal(b.slot.career.run.stops[0].name, '1 Main St'); assert.deepEqual(b.slot.owned, ['versa12']); b.mode = 'freeplay'; assert.deepEqual(b.slot, newSlot()); b.mode = 'campaign'; b.reset(); assert.deepEqual(b.slot, { ...newSlot(), career: newCareer(), life: newLife() });
});
test('saves from before the campaign get one, and nonsense in it is dropped', () => {
  const old = upgrade({ version: 2, mode: 'driving', slots: { freeplay: { car: 'alder', owned: ['m3'] }, driving: {} } }); assert.equal(old.mode, 'driving'); assert.deepEqual(old.slots.freeplay.owned, ['m3']); assert.deepEqual(old.slots.campaign.career, newCareer()); assert.equal(old.slots.freeplay.career, undefined);
  for (const bad of [null, 5, 'x', [], { cash: -5 }, { cash: '9' }, { cash: Infinity }, { jobs: 7, last: 'coffee', best: [] }, { jobs: { __proto__: 3, coffee: -2 } }, { home: 'castle' }, { run: { job: 'constructor', stops: [] } }, { run: { job: 'subs', stops: [{ x: NaN, z: 1, name: 'a' }] } }, { run: { job: 'coffee', stops: [{ x: 1, z: 1, name: 'a' }] } }]) { const c = cleanCareer(bad); assert.deepEqual(c, newCareer(), JSON.stringify(bad)); }
  const s = store({ [KEY]: JSON.stringify({ version: 2, mode: 'campaign', slots: { campaign: { career: { cash: 50.4, run: { job: 'post', stops: [{ x: 1, z: 2, name: 'x' }], done: 9, pay: 90, par: 100 } } } } }) }), c = new Save(s).slot.career; assert.equal(c.cash, 50); assert.equal(c.run.done, 0);
});
