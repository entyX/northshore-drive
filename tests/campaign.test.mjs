// The rules of Campaign Mode, played without a screen.
import { newOutdoors } from '../src/outdoors.js';
import { newCrime } from '../src/crime/rules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, HOME, STOCK, CHEAPEST, jobOf, closed, shiftPay, offer, tip, finish, payRent, buy, rent, rest, price, objective, newCareer, cleanCareer, worked, spend, arrest, dollars } from '../src/career.js';
import { Save, upgrade, newSlot, KEY, VERSION, MOST_FILES } from '../src/save.js';
import { newLife } from '../src/life-sim/needs.js';
import { ALL_CARS, specOf } from '../src/cars.js';
import { w } from './city.mjs';
const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = String(v); } }), seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

/** A record without the number its interview questions are drawn from, which is new for every campaign. */
const plain = (c) => ({ ...c, resume: { ...c.resume, seed: 0 } });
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
test('the campaign survives a reload, keeps apart from the other modes, and starts over cleanly', () => {
  const s = store(), a = new Save(s); a.mode = 'campaign'; Object.assign(a.slot.career, { cash: 321, home: HOME.id, rentDay: 4, jobs: { coffee: 3 }, run: { job: 'subs', stops: [{ x: 10, z: 20, name: '1 Main St' }], done: 0, pay: 44, par: 200, t: 12.4, bumps: 1 } }); a.slot.owned.push('versa12'); a.write();
  const b = new Save(s); assert.equal(b.mode, 'campaign'); assert.equal(b.slot.career.cash, 321); assert.equal(b.slot.career.run.stops[0].name, '1 Main St'); assert.deepEqual(b.slot.owned, ['versa12']); b.mode = 'freeplay'; assert.deepEqual(b.slot, newSlot()); b.mode = 'campaign'; b.reset(); assert.deepEqual({ ...b.slot, career: plain(b.slot.career) }, { ...newSlot(), career: plain(newCareer()), life: newLife(), outdoors: newOutdoors(), crime: newCrime() });
});
test('nonsense in a campaign is dropped, and what is left still plays', () => {
  const d = upgrade({ version: VERSION, mode: 'driving', slots: { freeplay: { car: 'alder', owned: ['m3'] } } }); assert.equal(d.mode, 'driving'); assert.deepEqual(d.slots.freeplay.owned, ['m3']); assert.deepEqual(d.files, []); assert.equal(d.slots.freeplay.career, undefined);
  for (const bad of [null, 5, 'x', [], { cash: -5 }, { cash: '9' }, { cash: Infinity }, { jobs: 7, last: 'coffee', best: [] }, { jobs: { __proto__: 3, coffee: -2 } }, { home: 'castle' }, { wanted: -1 }, { arrests: -1 }, { run: { job: 'constructor', stops: [] } }, { run: { job: 'subs', stops: [{ x: NaN, z: 1, name: 'a' }] } }, { run: { job: 'coffee', stops: [{ x: 1, z: 1, name: 'a' }] } }]) { const c = cleanCareer(bad); assert.deepEqual(plain(c), plain(newCareer()), JSON.stringify(bad)); }
  const s = store({ [KEY]: JSON.stringify({ version: VERSION, mode: 'campaign', slots: {}, files: [{ name: ' Us\n two ', kind: 'multi', code: 'nope', slot: { career: { cash: 50.456, run: { job: 'post', stops: [{ x: 1, z: 2, name: 'x' }], done: 9, pay: 90, par: 100 } } } }] }) }), a = new Save(s), c = a.slot.career; assert.equal(c.cash, 50.46); assert.equal(c.run.done, 0); assert.equal(a.file.name, 'Us two'); assert.equal(a.file.kind, 'solo', 'no code, no friends');
});
test('every save from before is erased, once, and the settings stay', () => {
  const s = store({ 'northshore.save': '{"version":2,"mode":"campaign","slots":{}}', 'northshore.save.unreadable': 'x', northshore: '{"quality":"high"}' }); s.removeItem = (k) => { delete s.o[k]; }; const a = new Save(s); assert.ok(a.wiped); assert.deepEqual(a.slot, newSlot()); assert.deepEqual(Object.keys(s.o), ['northshore']);
  for (const version of [1, 2]) assert.throws(() => a.import(JSON.stringify({ game: 'Northshore Drive', version, slots: {} })), /before the new campaign/); a.mode = 'freeplay'; assert.ok(!new Save(s).wiped);
});
test('campaign files are kept apart, opened, named and erased', () => {
  const s = store(), a = new Save(s); a.mode = 'campaign'; assert.equal(a.files.length, 1); assert.equal(a.file.kind, 'solo'); a.slot.career.cash = 90; a.file.name = 'First';
  const f = a.add({ name: 'With Ana', kind: 'multi', code: 'ABC234', look: { ...a.slot.look, top: 2 } }); assert.equal(a.file, f); assert.equal(f.code, 'ABC234'); assert.equal(a.slot.look.top, 2); assert.equal(a.slot.career.cash, 0); a.slot.career.cash = 7;
  assert.ok(a.open(0)); assert.equal(a.slot.career.cash, 90); assert.ok(!a.open(5)); a.rename(1, '   '); assert.equal(a.files[1].name, 'With Ana'); a.rename(1, 'x'.repeat(90)); assert.equal(a.files[1].name.length, 24); a.write(); const b = new Save(s); assert.deepEqual(b.data, a.data);
  b.open(1); b.remove(0); assert.equal(b.files.length, 1); assert.equal(b.slot.career.cash, 7, 'the open file stays open'); b.remove(0); assert.equal(b.mode, 'freeplay'); assert.ok(b.slot.look); b.mode = 'campaign'; while (b.add()); assert.equal(b.files.length, MOST_FILES); assert.ok(b.slot.career);
});
test('money is kept to the cent, and an arrest takes all of it', () => {
  const c = { ...newCareer(), cash: 20 }; assert.ok(spend(c, 12.35)); assert.equal(c.cash, 7.65); assert.ok(!spend(c, 7.66)); assert.equal(c.cash, 7.65); assert.equal(dollars(7.65), '$7.65'); assert.equal(dollars(1200), '$1,200'); const lost = arrest(c); assert.equal(c.cash, 0); assert.equal(c.arrests, 1); assert.ok(lost === 7.65 || lost.cash === 7.65, JSON.stringify(lost));
});
