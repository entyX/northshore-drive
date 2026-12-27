// Things that must never go wrong: bricked saves, frozen players, cars inside cars, unfair teleports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Save, upgrade, KEY, VERSION, newSlot } from '../src/save.js';
import { KEYS, count } from '../src/looks.js';
import { Walker } from '../src/walker.js';
import { arriveOnFoot, arriveByCar, standable, resume } from '../src/arrive.js';
import { w, roads, all, store, inside, random, game } from './city.mjs';
const G = game(), g = G.ground, file = (o) => JSON.stringify({ game: 'Northshore Drive', version: VERSION, slots: {}, ...o });

test('M1: names every object has are not game modes', () => {
  for (const mode of ['toString', 'constructor', '__proto__', 'hasOwnProperty', 7, null, {}]) { const s = store(), a = new Save(s); a.import(file({ mode })); assert.equal(a.mode, 'freeplay'); assert.ok(a.slot.look); a.mode = mode; assert.equal(a.mode, 'freeplay'); assert.ok(new Save(s).slot.look); }
  const s = new Save(store({ [KEY]: `{"version":${VERSION},"mode":"toString","slots":{}}` })); assert.ok(s.slot, 'an already broken save heals');
});
test('M1: any nonsense inside a save still gives a playable slot', () => {
  const bad = [null, 5, 'x', [], {}, { last: 5 }, { last: { x: 1e300, y: 0, z: 1e300, h: 0 } }, { paint: 'red', owned: 'all', taken: { length: 9 }, look: null }, { look: { outfit: 31, skin: -1, hair: 1.5 } }, { car: 'constructor', owned: ['__proto__', 'toString'] }, { walked: 'far', driven: -5 }];
  for (const freeplay of bad) for (const slots of [{ freeplay }, freeplay]) { const d = upgrade({ version: VERSION, slots }).slots.freeplay; for (const k of Object.keys(newSlot())) assert.ok(k in d, k); for (const k of KEYS) assert.ok(d.look[k] >= 0 && d.look[k] < count(k), JSON.stringify(d.look)); if (d.last) assert.ok(Math.abs(d.last.x) < 1e6); }
});
test('M1: when a new save cannot be used the old one stays, in memory and on disk', () => {
  const s = store(), a = new Save(s); a.slot.owned.push('osprey'); a.write(); const before = s.o[KEY]; let calls = 0;
  assert.throws(() => a.import(file({ mode: 'driving' }), () => { if (!calls++) throw new Error('cannot start'); }), /cannot start/); assert.deepEqual(a.slot.owned, ['osprey']); assert.equal(s.o[KEY], before); assert.equal(calls, 2, 'the old game was started again');
});
test('M1: a stored save the game cannot start from is set aside for a fresh one', () => {
  const s = store(), a = new Save(s); a.slot.owned.push('osprey'); a.write(); const old = s.o[KEY]; a.abandon(); assert.equal(s.o[`${KEY}.unreadable`], old); assert.deepEqual(a.slot, newSlot()); assert.deepEqual(new Save(s).slot, newSlot());
});
test('only Northshore Drive files can be imported', () => { const a = new Save(store()); for (const t of [`{"version":${VERSION},"mode":"freeplay","slots":{}}`, `{"game":"Other","version":${VERSION},"slots":{}}`, `{"game":"Northshore Drive","version":${VERSION}}`, `{"game":"Northshore Drive","version":${VERSION},"slots":[]}`, '[]', 'null', '']) assert.throws(() => a.read(t), undefined, t); assert.ok(a.read(a.export())); });

test('M2: a car can be placed from any road, and stays on the freeway when already there', () => {
  let freeway = 0; w.edges.forEach((e, i) => {
    if (e[2] > 7 || (e[2] > 1 && i % 7)) return; const p = e[9], k = 2 * Math.floor(p.length / 4), x = p[k] / 10, z = p[k + 1] / 10, y = e[10] ? e[10][k / 2] / 100 : undefined, at = arriveByCar(w, g, roads, x, z, '', 1.9, y); assert.ok(at, `edge ${i}`); if (inside({ x, z }, 60)) assert.ok(e[2] > 1 || Math.hypot(at.x - x, at.z - z) < e[6] / 10 + 1, `left the freeway at edge ${i}`); if (e[2] === 0) freeway++;
  }); assert.ok(freeway > 50);
  const street = arriveByCar(w, g, roads, w.bounds[0] + 40, w.bounds[1] + 40, ''); assert.ok(street, 'far from any road');
});
test('M3: every address and place is reached inside the map', () => {
  const pts = [...all.map((a) => [a.x, a.z, a.street.name]), ...w.pois.map((p) => [p[2], p[3]])], bad = [];
  for (const [x, z, n] of pts) { if (Math.min(x - w.bounds[0], w.bounds[2] - x, z - w.bounds[1], w.bounds[3] - z) > 200) continue; const f = arriveOnFoot(w, g, roads, x, z, n), c = arriveByCar(w, g, roads, x, z, n); if (!inside(f, 5.5)) bad.push(['foot', n, x, z]); if (!inside(c, 25)) bad.push(['car', n, x, z]); } assert.deepEqual(bad.slice(0, 5), []);
  for (const [x, z] of [[1e300, 1e300], [20000, 0], [-9e5, 4], [w.bounds[2] + 3, 0]]) { const f = arriveOnFoot(w, g, roads, x, z); assert.ok(inside(f, 5.5) && standable(w, g, roads, f.x, f.z), `${x}`); assert.ok(inside(arriveByCar(w, g, roads, x, z, ''), 25)); }
});
test('M3: a saved position off the map or inside a wall is moved to where the player can walk', () => {
  const b = w.buildings.find((q, i) => q[0] !== 9 && !q[2] && !g.pass.has(i) && q[6].length === 8)[6], mid = [0, 1].map((o) => (b[o] + b[o + 2] + b[o + 4] + b[o + 6]) / 40);
  for (const [x, z] of [[20000, 0], [1e5, -1e5], mid]) { const p = resume(w, g, roads, { x, y: 0, z, h: 0 }), W = new Walker(g); W.place(p.x, p.z, p.h, p.y); let best = 0; for (let a = 0; a < 6.3; a += 0.8) { W.place(p.x, p.z, a, p.y); for (let i = 0; i < 60; i++) W.step(1 / 60, { mx: Math.sin(a), mz: Math.cos(a) }); best = Math.max(best, Math.hypot(W.x - p.x, W.z - p.z)); } assert.ok(best > 1, `stuck at ${x}, ${z}`); }
  const ok = arriveOnFoot(w, g, roads, 0, 0), y = g.height(ok.x, ok.z, 1e4), same = resume(w, g, roads, { ...ok, y }); assert.equal(same.x, ok.x); assert.equal(same.z, ok.z);
});
test('M3: nowhere beyond the edge counts as a place to stand', () => { const [x0, z0, x1, z1] = w.bounds; for (let t = 0.05; t < 1; t += 0.05) { const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; for (const [a, b] of [[x0 + 2, z], [x1 - 2, z], [x, z0 + 2], [x, z1 - 2], [x0 - 50, z], [x, z1 + 50]]) assert.equal(standable(w, g, roads, a, b), false, `${a}, ${b}`); } });
test('a walker goes around lamps, signs and signals, not through them', () => {
  const F = g.furniture, seen = {}; for (const o of F.items.values()) { if ((seen[o.kind] ||= 0) >= 5) continue; const y = g.height(o.x, o.z, 1e4); let clear = true; for (let d = -3; d < 3; d += 0.5) if (g.hit(o.x, o.z + d, 0.4, y) || Math.abs(g.height(o.x, o.z + d, y) - y) > 0.4 || (F.hit(o.x, o.z + d, 0.4, y)?.[3] ?? o) !== o) clear = false; if (!clear || !inside(o, 20)) continue;
    seen[o.kind]++; const W = new Walker(g); W.place(o.x, o.z - 2.5, 0, y); let near = 9; for (let i = 0; i < 120; i++) { W.step(1 / 60, { mx: 0, mz: 1 }); near = Math.min(near, Math.hypot(W.x - o.x, W.z - o.z)); } assert.ok(near > o.r + 0.25 && near < o.r + 0.42, `${o.kind} ${o.id}: came within ${near}`); }
  for (const k of ['lamp', 'stop', 'pole']) assert.ok(seen[k] >= 5, `${k} ${seen[k]}`);
});
test('M3: a walker can never be put outside the map', () => { const W = new Walker(g); for (const x of [1e300, -1e300, 20000]) { W.place(x, 0); assert.ok(inside(W, 5)); const z = W.z; for (let i = 0; i < 60; i++) W.step(1 / 60, { mx: 0, mz: 1 }); assert.notEqual(W.z, z); } });

const stallKeyOf = (s) => `${s[0]},${s[1]}`, plain = (F) => w.stalls.find((s) => s[3] && F.parked(stallKeyOf(s)) && !F.rare.has(stallKeyOf(s)) && Math.hypot(s[0] / 10, s[1] / 10) < 1500), solidAt = (F, s) => F.ground.hit(s[0] / 10, s[1] / 10, 0.1, F.ground.height(s[0] / 10, s[1] / 10, 1e4));
const settle = (F, x, z, active = null) => { for (let i = 0; i < 4; i++) F.update(0.6, x, z, active, null); };
test('M4: a parked car only returns to its stall when the stall is empty', () => {
  const { fleet: F } = game(), s = plain(F), k = stallKeyOf(s), x = s[0] / 10, z = s[1] / 10, stolen = F.wake(s); stolen.locked = false; F.unpark(stolen); stolen.sim.place(x - 900, z, 0);
  const mine = F.add(F.specAt(s), '#ffffff', x, z, s[2] / 100); mine.keepsake = true; settle(F, x + 60, z); assert.ok(!F.list.includes(stolen), 'the abandoned car is forgotten'); assert.ok(!F.parked(k), 'not inside my car');
  F.unpark(mine); mine.sim.place(x + 200, z, 0); settle(F, x + 5, z); assert.ok(!F.parked(k), 'not in front of the player'); settle(F, x + 60, z); assert.ok(F.parked(k), 'back once the stall is free and out of sight'); assert.ok(solidAt(F, s));
});
test('M4: the same holds for rare cars, friends and a reloaded game', () => {
  const { fleet: F } = game(), k = [...F.rare.keys()][0], s = F.byStall.get(k), x = s[0] / 10, z = s[1] / 10, v = F.wake(s); let there = [{ x, z, h: s[2] / 100, spec: v.spec }]; F.others = () => there; F.unpark(v); v.locked = false; v.sim.place(x - 900, z, 0); settle(F, x + 60, z); assert.ok(!F.parked(k), 'a friend stands there'); assert.equal(F.closest(x + 2, z, F.ground.height(x, z, 1e4), 0, 3)?.s === s, false); there = []; settle(F, x + 60, z); assert.ok(F.parked(k));
  const p = plain(F); F.add(v.spec, '#ffffff', p[0] / 10, p[1] / 10, p[2] / 100); assert.ok(!F.parked(stallKeyOf(p)), 'a saved car standing in a stall replaces the parked one'); assert.equal(F.list.filter((q) => Math.hypot(q.sim.x - p[0] / 10, q.sim.z - p[1] / 10) < 1).length, 1);
});
