import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Ground, CarSim } from '../src/physics.js';
import { ALL_CARS } from '../src/cars.js';
import { CARS } from '../src/vehicles.js';
import { Walker, RADIUS } from '../src/walker.js';
import { Roads } from '../src/traffic.js'; import { onPath, sight } from '../src/arrive.js'; import { STARTS } from '../src/settings.js'; import { project } from '../src/geo.js'; import { terrain } from '../src/data.js';
import { AddressBook } from '../src/address.js';
import { Save, upgrade, VERSION, KEY, LEGACY } from '../src/save.js';
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const w = Object.assign(JSON.parse(rd('world.json')), { buildings: JSON.parse(rd('buildings.json')), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) });
JSON.parse(rd('measured.json')).forEach((m, i) => { if (m && m[1]) w.buildings[i][1] = m[1]; }); // as loadWorld does
const g = new Ground(w), book = new AddressBook(JSON.parse(rd('addresses.json'))), dt = 1 / 60;
let seed = 20261223; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = String(v); } });

test('walking cannot pass through walls, trees or parked cars', () => {
  let walls = 0; for (let n = 0; n < 60; n++) {
    let i; do i = Math.floor(rnd() * w.buildings.length); while (w.buildings[i][0] === 9 || w.buildings[i][2] > 35 || g.pass.has(i)); const r = w.buildings[i][6]; let cx = 0, cz = 0; for (let k = 0; k < r.length; k += 2) { cx += r[k] / (r.length / 2) / 10; cz += r[k + 1] / (r.length / 2) / 10; }
    const a = rnd() * 6.283, p = new Walker(g); let d = 12; while (d < 80 && g.hit(cx + Math.sin(a) * d, cz + Math.cos(a) * d, 0.5, -1e4)) d += 2; p.place(cx + Math.sin(a) * d, cz + Math.cos(a) * d); if (g.hit(p.x, p.z, RADIUS, p.y)) continue; walls++;
    for (let t = 0; t < 900; t++) { p.step(dt, { mx: cx - p.x, mz: cz - p.z, run: n % 2 === 0, jump: t % 90 === 0 }); assert.ok(!g.inside(r, p.x * 10, p.z * 10), `inside building ${i}`); }
  } assert.ok(walls > 40, `only ${walls} usable starts`);
  let cars = 0; for (const s of w.stalls.filter((q) => q[3]).slice(0, 4000).filter((_, i) => i % 100 === 0)) { const p = new Walker(g), x = s[0] / 10, z = s[1] / 10, a = s[2] / 100; p.place(x + Math.cos(a) * 3, z - Math.sin(a) * 3); if (g.hit(p.x, p.z, RADIUS, p.y)) continue; cars++; for (let t = 0; t < 120; t++) p.step(dt, { mx: x - p.x, mz: z - p.z, run: true }); assert.ok(Math.hypot(p.x - x, p.z - z) > 0.9, `inside car at ${s}`); } assert.ok(cars > 5, `only ${cars} cars tried`);
});
test('footbridges can be walked end to end and jumping lands again', () => {
  const bad = [], buried = []; let n = 0; w.edges.forEach((e, i) => { if (!(e[8] & 1) || e[2] < 10 || e[2] > 13) return; const q = e[9], h = e[10], p = new Walker(g); n++; p.place(q[0] / 10, q[1] / 10, 0, h[0] / 100); let k = 2, t = 0; for (; t < 60 * 400 && k < q.length; t++) { const dx = q[k] / 10 - p.x, dz = q[k + 1] / 10 - p.z; if (Math.hypot(dx, dz) < 0.5) { k += 2; continue; } p.step(dt, { mx: dx, mz: dz, run: true }); } if (k < q.length) bad.push(i); else if (p.y < h[h.length - 1] / 100 - 0.3) bad.push(i); /* fell off */ if (p.y > h[h.length - 1] / 100 + 1.2) buried.push(i); });
  console.log('footbridges walked', n - bad.length, '/', n, bad, '| decks mapped under the terrain', buried.length); assert.ok(bad.length <= 2, `stuck or fell: ${bad}`);
  const p = new Walker(g); p.place(44, 55); const y = p.y; let top = 0; p.step(dt, { jump: true }); for (let i = 0; i < 90; i++) { p.step(dt, {}); top = Math.max(top, p.y - y); } assert.ok(top > 0.6 && top < 1.3 && !p.air, `jump ${top}`);
});
test('200 seeded addresses resolve within 30 m, however they are written', () => {
  const all = [...book.streets.values()].flatMap((s) => s.list), short = { Northeast: 'NE', Southeast: 'se', Northwest: 'NW', Southwest: 'SW', Street: 'St', Avenue: 'ave', Place: 'Pl', Court: 'Ct', Drive: 'Dr.', Lane: 'ln', Road: 'Rd', Boulevard: 'Blvd', Highway: 'Hwy' }; const bad = [];
  for (let n = 0; n < 200; n++) { const a = all[Math.floor(rnd() * all.length)], st = n % 2 ? a.street.name.split(' ').map((t) => short[t] || t).join(' ') : a.street.name, text = `${a.text} ${st}${n % 3 ? `, ${a.city}${n % 3 > 1 ? ` WA ${a.zip}` : ''}` : ''}`, r = book.search(text, a)[0]; if (!r || !r.exact || Math.hypot(r.x - a.x, r.z - a.z) > 30) bad.push([text, r?.label]); }
  assert.deepEqual(bad, []);
});
test('address variants, typos and missing numbers', () => {
  const top = (q) => book.search(q)[0]; for (const q of ['18115 Campus Way Northeast, Bothell, WA 98011', '18115 campus way ne', '18115 ne campus wy', '18115 Campus Way NE #204', '18115 campsu way ne']) assert.equal(top(q)?.label, '18115 Campus Way Northeast', q);
  assert.equal(top('10201 E Riversde Dr')?.label, '10201 East Riverside Drive'); assert.match(top('228th st se').label, /^228th Street Southeast$/); const near = top('99999 Main St'); assert.ok(!near.exact && /No number 99999/.test(near.note)); assert.equal(book.search('zzqx blorp').length, 0); assert.equal(book.search('').length, 0);
});
test('saves survive a round trip, a version upgrade and bad files', () => {
  const s = store(), a = new Save(s); a.slot.owned.push('osprey'); a.slot.paint.osprey = '#3a5a8c'; a.slot.last = { x: 1, y: 2, z: 3, h: 0.5, driving: true, car: { id: 'osprey', color: '#3a5a8c', x: 1, y: 2, z: 3, h: 0.5, stolen: false, stall: null } }; a.write(); const b = new Save(s); assert.deepEqual(b.data, a.data); b.mode = 'driving'; assert.deepEqual(b.slot.owned, []); const c = new Save(store()); c.import(b.export()); assert.deepEqual(c.data, b.data);
  const old = new Save(store({ [LEGACY]: JSON.stringify({ car: 'heron', paint: '#23272b', quality: 'high' }) })); assert.equal(old.data.version, VERSION); assert.equal(old.slot.car, 'heron'); assert.equal(old.slot.paint.heron, '#23272b');
  assert.throws(() => c.import('nonsense')); assert.throws(() => c.import('{"hello":1}')); assert.throws(() => upgrade({ version: VERSION + 1 }), /newer/); assert.deepEqual(c.data, b.data); const broken = store({ [KEY]: '{oops' }); assert.equal(new Save(broken).slot.car, 'wren'); assert.equal(broken.o[`${KEY}.unreadable`], '{oops');
});
test('address arrivals are clear of walls and traffic lanes, and near the address', async () => {
  const { Roads } = await import('../src/traffic.js'), { arriveOnFoot, arriveByCar, standable } = await import('../src/arrive.js'), roads = new Roads(w), all = [...book.streets.values()].flatMap((s) => s.list), bad = []; let far = 0, off = 0;
  const edge = (a, p) => { let d = Math.hypot(a.x - p.x, a.z - p.z); for (const i of g.near(a.x, a.z)) { const r = w.buildings[i][6]; if (!g.inside(r, a.x * 10, a.z * 10)) continue; for (let k = 0; k < r.length; k += 2) d = Math.min(d, Math.hypot(r[k] / 10 - p.x, r[k + 1] / 10 - p.z)); } return d; };
  for (let n = 0; n < 200; n++) { const a = all[Math.floor(rnd() * all.length)], p = arriveOnFoot(w, g, roads, a.x, a.z, a.street.name); if (!standable(w, g, roads, p.x, p.z)) bad.push(['foot', a.text, a.street.name]); if (edge(a, p) > 30) far++; const c = arriveByCar(w, g, roads, a.x, a.z, a.street.name); if (!c || g.hit(c.x, c.z, 0.9, c.y)) off++; }
  console.log('foot arrivals over 30 m from the building', far, '| kerb spots touching something', off); assert.deepEqual(bad, []); assert.ok(far <= 2, `${far} too far`); assert.ok(off <= 4, `${off} kerb spots blocked`);
});
test('rare cars have their own engine, source and published pace', () => {
  const pad = { w: { bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() }, pace = { crestline: [5.5, 6.4], osprey: [2.5, 3.2], marlow: [7, 9.5],
    // Published figures, taken 10% either way. The last two have none, so theirs is a sensible range for the power and weight.
    corolla14: [8.55, 10.5], impreza12: [7.56, 9.24], civic16: [7.83, 9.57], versa12: [8.55, 10.45], ranger10: [7.47, 9.13], outback18: [8.19, 10.01], crv17: [6.84, 8.36], model3: [4.77, 5.83], modely: [4.32, 5.28], models: [2.79, 3.41], modelx: [3.42, 4.18], cybertruck: [3.69, 4.51], wrx18: [5.04, 6.16], m3: [3.69, 4.51], rx350: [7.11, 8.69], camaro16: [3.6, 4.4], corvette20: [2.61, 3.19], charger69: [5.49, 6.71], transit15: [9.54, 11.66], npr: [14, 19], schoolbus: [28, 38] };
  // Sold with permanent all-wheel drive rather than a selectable 4WD.
  const awd = ['impreza12', 'outback18', 'crv17', 'wrx18', 'rx350', 'modely', 'models', 'modelx', 'cybertruck']; assert.deepEqual(Object.keys(pace).sort(), ALL_CARS.filter((c) => !CARS.includes(c)).map((c) => c.id).sort());
  for (const c of ALL_CARS.filter((c) => !CARS.includes(c))) {
    for (const o of CARS) for (const k of ['source', 'tq', 'ratios', 'mass']) assert.notDeepEqual(c[k], o[k], `${c.id} borrows ${k} from ${o.id}`);
    const kw = Math.max(...c.tq.map(([n, m]) => (n * m) / 9549)); assert.ok(Math.abs(kw / c.power - 1) < 0.04, `${c.id} ${kw} kW`); assert.equal(c.ratios.length, c.gears); assert.equal(c.drivetrain, c.bias === 1 ? 'FWD' : c.bias === 0 ? 'RWD' : awd.includes(c.id) ? 'AWD' : '4WD');
    const s = new CarSim(pad); s.spec = c; let t = 0, roll = 0; while (s.vf < 26.82 && t < 40) { s.step(1 / 120, { throttle: 1, brake: 0, steer: 0, hand: false }); t += 1 / 120; if (!roll && s.z >= 0.3048) roll = t; }
    const [lo, hi] = pace[c.id]; assert.ok(t - roll >= lo && t - roll <= hi, `${c.id} 0-60 ${t - roll}`);
  }
});

test('a new game begins with an open view, not in front of a wall', () => {
  const roads = new Roads(w); for (const s of STARTS) { if (s.freeway || s.key) continue; const [x, z] = project(w.origin, ...s.at), p = onPath(w, g, roads, x, z), far = sight(g, p.x, p.z, p.h, terrain(w, p.x, p.z)); assert.ok(far >= 25, `${s.name}: only ${far.toFixed(0)} m of view at ${p.x.toFixed(0)},${p.z.toFixed(0)}`); assert.ok(Math.hypot(p.x - x, p.z - z) < 170, s.name); }
});
