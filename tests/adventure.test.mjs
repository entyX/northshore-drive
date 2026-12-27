// Version 2.5: boats, flying, health, car damage, signals, bike racks, SWAT and the National Guard, and where all of it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { load } from './audit.mjs';
import { Ground, CarSim } from '../src/physics.js';
import { addAdventure, addFloors } from '../src/adventure.js';
import { Waters } from '../src/water.js';
import { BoatSim, BOATS, CRAFT } from '../src/boating.js';
import { HeliSim, ChuteSim } from '../src/flying.js';
import { Vitals, harmOf } from '../src/vitals.js';
import { Wear, powerOf } from '../src/wear.js';
import { Signals } from '../src/signals.js';
import { Rack, ROOM, behind } from '../src/rack.js';
import { ARMS, Gun, chance } from '../src/arms.js';
import { SkyUnits } from '../src/skyunit.js';
import { Police, HEAVY, GUARD_AFTER } from '../src/police.js';
import { isVolts, pickVolt } from '../src/crowd.js';
import { CARS } from '../src/vehicles.js';
const A = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/adventure.json.gz', import.meta.url)))), w = addAdventure(load(), A), ground = new Ground(w), waters = new Waters(w), dt = 1 / 60; addFloors(ground);
const NONE = { throttle: 0, brake: 0, steer: 0 }, hyp = Math.hypot, LAKE = [-5600, 1900];
/** Open water with room all round, found from the lake off Kenmore. */
const open = (() => { for (let r = 0; r < 2500; r += 40) for (let a = 0; a < 6.28; a += 0.3) { const x = -5095 + Math.sin(a) * r, z = 1263 + Math.cos(a) * r; let ok = true; for (let b = 0; b < 6.28 && ok; b += 0.4) for (const d of [0, 60, 120, 180]) if (!waters.wet(x + Math.sin(b) * d, z + Math.cos(b) * d)) { ok = false; break; } if (ok) return [x, z]; } return LAKE; })();
const boat = (kind, h = 0) => { const s = new BoatSim(waters, ground, kind); s.place(...open, h); return s; }, run = (s, secs, inp, each) => { for (let t = 0; t < secs; t += dt) { s.step(dt, typeof inp === 'function' ? inp(t, s) : inp); each?.(t); } return s; };

test('every boat waits on or beside water, and the shores have plenty of them', () => {
  const n = {}; let far = 0; for (const b of A.boats) { const [k, x, z] = Array.isArray(b) ? b : [b.kind, b.x, b.z], kind = typeof k === 'number' ? (A.kinds || CRAFT)[k] : k; n[kind] = (n[kind] || 0) + 1; let ok = false; for (let r = 0; r <= 12 && !ok; r += 3) for (let a = 0; a < 6.28 && !ok; a += 0.52) ok = waters.wet(x / 10 + Math.sin(a) * r, z / 10 + Math.cos(a) * r); if (!ok) far++; }
  assert.equal(far, 0, `${far} boats are nowhere near water`); for (const k of ['kayak', 'canoe', 'sup']) assert.ok(n[k] > 150, `${n[k]} of ${k}`); assert.ok(n.jetski > 50); assert.ok(n.yacht >= 2 && n.yacht <= 3);
});
test('every craft moves off, stays finite, and keeps to a believable speed', () => { const best = {}; for (const k of CRAFT) { const s = boat(k, 0.6); let top = 0; run(s, 14, { ...NONE, throttle: 1 }, () => { top = Math.max(top, s.speed); }); assert.ok(Number.isFinite(s.x + s.y + s.roll), k); best[k] = top; if (k !== 'sailboat') assert.ok(top > 1, `${k} only reached ${top.toFixed(1)}`); if (BOATS[k].top) assert.ok(top < BOATS[k].top * 1.15, `${k} reached ${top.toFixed(1)}`); else assert.ok(top < 6, `${k} reached ${top.toFixed(1)}`); } assert.ok(best.jetski > best.speedboat && best.speedboat > best.kayak && best.kayak > best.sup, JSON.stringify(best)); });
test('paddling on the left turns right, a jet ski needs its throttle to steer, and a yacht turns slowly', () => {
  const k = boat('kayak'); run(k, 5, { ...NONE, throttle: 1, steer: 1 }); assert.ok(k.h > 0.3, `the kayak turned ${k.h}`); const turn = (kind, throttle) => { const s = boat(kind); run(s, 5, { ...NONE, throttle: 1 }); const h = s.h; run(s, 1.5, { ...NONE, throttle, steer: 1 }); return Math.abs(s.h - h); };
  assert.ok(turn('jetski', 1) > turn('jetski', 0) * 2); assert.ok(turn('yacht', 1) < turn('jetski', 1) / 2);
});
test('a kayak that goes over can be rolled up again, a canoe tips its paddler out', () => { const k = boat('kayak'); k.capsize(); assert.ok(k.over); run(k, 3, (t) => ({ ...NONE, hop: t > 1 && t < 1.1 })); assert.equal(k.over, 0); assert.ok(!k.crash); const c = boat('canoe'); c.capsize(); assert.ok(c.crash?.water); });
test('the rapids carry a raft downstream and it stays in the channel', () => { for (const r of A.rapids) { const p = r.pts, s = new BoatSim(waters, ground, 'raft'); s.place(p[4] / 10, p[5] / 10, Math.atan2(p[8] - p[4], p[9] - p[5])); const y = s.y; run(s, 45, NONE); assert.ok(hyp(s.x - p[4] / 10, s.z - p[5] / 10) > 25, `${r.name}: moved ${hyp(s.x - p[4] / 10, s.z - p[5] / 10).toFixed(0)} m`); assert.ok(s.y < y - 0.3, `${r.name}: no drop`); assert.ok(waters.wet(s.x, s.z), `${r.name}: left the water`); } });
test('trails start and end on the ground, away from water and walls', () => { assert.ok(A.trails.length >= 5); for (const t of A.trails) { let wet = 0, wall = 0, n = 0; for (let i = 0; i < t.pts.length; i += 8) { const x = t.pts[i] / 10, z = t.pts[i + 1] / 10, y = ground.height(x, z, 1e4); n++; if (waters.wet(x, z)) wet++; if (ground.hit(x, z, 0.5, y)) wall++; } assert.ok(wet <= n * 0.02 && wall <= n * 0.02, `${t.name}: ${wet} wet, ${wall} blocked of ${n}`); } });

test('a helicopter spools up, climbs, flies, hovers hands off and lands softly on its pad', () => {
  for (const q of A.helipads || A.pads) { const s = new HeliSim(ground), x = q.x / 10, z = q.z / 10; s.place(x, z, q.h ? q.h / 100 : 0); const y = s.y; run(s, 8, { ...NONE, hop: true }); assert.ok(s.y > y + 15, `${q.name}: climbed ${(s.y - y).toFixed(0)}`); run(s, 6, { ...NONE, throttle: 1 }); assert.ok(s.speed > 12, `${s.speed}`); run(s, 14, NONE); assert.ok(s.speed < 2.5, `drifts at ${s.speed.toFixed(1)}`); assert.ok(!s.crash); run(s, 90, (t, q) => ({ ...NONE, sprint: q.up > 3 || Math.floor(t * 4) % 3 === 0 })); assert.ok(!s.air && !s.crash, `${q.name}: did not land (${s.up.toFixed(1)} m up, ${JSON.stringify(s.crash)})`); }
});
test('jumping out: a fall gathers speed, the parachute opens in time by itself, and the landing is gentle', () => { const drop = (inp) => { const s = new ChuteSim(ground); s.x = -1342; s.z = -100; s.y = ground.height(s.x, s.z, 1e4) + 300; s.h = 1; let fast = 0; run(s, 120, inp, () => { fast = Math.max(fast, -s.vy); }); return { s, fast }; }; const a = drop(NONE); assert.ok(a.fast > 30, `fell at ${a.fast}`); assert.ok(a.s.auto); assert.ok(a.s.down || a.s.crash, 'never landed'); const b = drop((t) => ({ ...NONE, hop: t > 1.5 && t < 1.6 })); assert.ok(b.fast < a.fast, 'opening early is slower'); });

test('health: small bumps are free, harm grows with energy, rest heals, and at nothing you wake up elsewhere', () => { assert.equal(harmOf(4), 0); assert.ok(harmOf(16) > harmOf(8) * 4); let out = 0; const v = new Vitals({ walking: false }, { out: () => out++ }); v.harm(40); assert.equal(v.hp, 60); for (let t = 0; t < 12; t += dt) v.update(dt); assert.ok(v.hp > 95); assert.ok(v.harm(500)); assert.ok(v.dead); for (let t = 0; t < 4; t += dt) v.update(dt); assert.equal(out, 1); assert.ok(!v.dead); });
test('crash damage follows the change of speed, so the heavier car comes off better', () => {
  const crash = (dv, id = 'alder') => { let hurt = 0; const spec = CARS.find((c) => c.id === id), v = { spec, sim: { spec } }, k = new Wear({ driver: (n) => { hurt += n; } }); k.hit(v, dv, [0, 0, -1], [0, 0.5, 2], true); return { e: v.wear?.engine ?? 1, hurt, ail: v.sim.ail }; }; assert.equal(crash(3).e, 1); const [a, b, c] = [8, 13, 23].map((x) => crash(x)); assert.ok(a.e > b.e && b.e > c.e); assert.ok(a.hurt < b.hurt && b.hurt < c.hurt); assert.equal(powerOf(1), 1); assert.equal(powerOf(0), 0); assert.ok(c.ail.power < 0.7);
  const spec = CARS.find((q) => q.id === 'alder'), v = { spec, sim: { spec } }, k = new Wear(); k.hit(v, 12); const once = v.wear.engine; for (let i = 0; i < 20; i++) k.hit(v, 11); assert.equal(v.wear.engine, once, 'one crash counted many times'); k.fix(v); assert.equal(v.sim.ail, null);
});
test('a dead engine does not pull, a damaged one pulls less', () => { const go = (ail) => { const s = new CarSim({ ...ground, __proto__: ground, height: () => 0, hit: () => null, kind: () => 1, furniture: null }); s.spec = CARS.find((c) => c.id === 'alder'); s.place(0, 0, 0, 0); s.ail = ail; for (let i = 0; i < 360; i++) s.step(dt, { throttle: 1, brake: 0, steer: 0, hand: false }); return s.speed; }; const ok = go(null), weak = go({ power: 0.4, pull: 0 }), dead = go({ power: 0, pull: 0 }); assert.ok(weak < ok * 0.85, `${weak} of ${ok}`); assert.ok(dead < 0.5, `${dead}`); });
test('signals switch, swap, and cancel themselves after the turn', () => { const s = new Signals(null); s.set(1); assert.equal(s.side, 1); s.set(-1); assert.equal(s.side, -1); s.set(-1); assert.equal(s.side, 0); s.set(1); const sim = { h: 0, steer: 0 }; s.drive(dt, sim); sim.steer = 0.3; for (let i = 0; i < 90; i++) { sim.h += 0.016; s.drive(dt, sim); } assert.equal(s.side, 1); sim.steer = 0; s.drive(dt, sim); assert.equal(s.side, 0); s.set(1); s.drive(dt, null); assert.equal(s.side, 0); });
test('a rack takes three bikes, carries them along, gives them back and drops them in a crash', () => {
  const spec = CARS.find((c) => c.id === 'alder'), v = { name: 'car', spec, sim: { spec, x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, speed: 0, vf: 0 } }, spilt = [], rides = [0, 1, 2, 3].map((i) => ({ i, x: 0, z: -spec.L / 2 - 1, y: 0, sim: { place() {} } })), cycles = { rides, still() {}, pose() {}, back() {}, title: () => 'bike', spill: (q) => spilt.push(q), ground: { height: () => 0 } }, player = { mount(t) { this.on = t; } }, r = new Rack({ player, fleet: { list: [v] }, cycles }), W = { x: behind(v)[0], z: behind(v)[1], y: 0 };
  for (let i = 0; i < ROOM; i++) { assert.ok(r.near(W.x, W.z, 0)); r.load(v, rides[i]); } assert.equal(r.near(W.x, W.z, 0), null, 'a full rack takes no more'); v.sim.x = 50; r.update(); assert.ok(Math.abs(rides[0].x - 50) < 1); r.unload(v); assert.equal(player.on.ride, rides[2]); assert.equal(rides[2].carried, null); r.shed(v, 5); assert.equal(spilt.length, 0); r.shed(v, 15); assert.equal(spilt.length, 2);
});

test('shots get worse with distance and speed, and need a clear line', () => { const S = ARMS.swat; assert.ok(chance(S, 5, 0) > chance(S, 40, 0)); assert.ok(chance(S, 5, 0) > chance(S, 5, 6)); const p = { x: 0, y: 0, z: 10, onFoot: true, speed: 0 }, count = (clear, z = 10) => { let n = 0; const g = new Gun('swat', () => 0.5); for (let t = 0; t < 10; t += dt) g.update(dt, [0, 1.4, 0], { ...p, z }, () => clear, () => n++); return n; }; assert.ok(count(true) > 8); assert.equal(count(false), 0); assert.equal(count(true, 200), 0); });
test('five stars bring SWAT, ten minutes of it the National Guard', () => { const law = { stars: 4 }, p = new Police({ world: w, roads: {}, ground, law }); assert.equal(p.tier, 0); assert.ok(!p.pick().corps); law.stars = 5; assert.equal(p.tier, 1); assert.equal(p.pick().corps, 'swat'); assert.equal(GUARD_AFTER, 600); p.five = GUARD_AFTER; assert.equal(p.tier, 2); assert.equal(p.pick().corps, 'guard'); assert.ok(HEAVY.filter((c) => c.corps === 'guard').every((c) => c.turret)); });
test('police helicopters come, circle above the roofs and leave', () => { const s = new SkyUnits({ ground, random: () => 0.4 }), p = { x: -1342, z: -100, y: ground.height(-1342, -100, 1e4), h: 0, speed: 0, onFoot: true }; let low = 1e9; for (let t = 0; t < 90; t += dt) { s.update(dt, 2, p, true, p); for (const q of s.list) low = Math.min(low, q.y - ground.height(q.x, q.z, 1e4)); } assert.equal(s.list.length, 2); assert.ok(low > 10, `came down to ${low}`); assert.ok(s.list.every((q) => q.near < 150)); for (let t = 0; t < 120; t += dt) s.update(dt, 0, p, true, p); assert.equal(s.list.length, 0); });
test('Teslas gather around North Creek and not elsewhere', () => { const N = 400; let n = 0; const seen = new Set(); for (let i = 0; i < N; i++) { const c = pickVolt(i / N, 1102, -293); if (c) { n++; seen.add(c.id); } } assert.ok(n > N * 0.25 && n < N * 0.5); assert.equal(seen.size, 5); assert.ok(!isVolts(-5095, 1263)); });
test('share scooters are everywhere', () => assert.ok(A.scooters.length > 1000));
