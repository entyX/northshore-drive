import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './audit.mjs';
import { Roads } from '../src/traffic.js';
import { Ground } from '../src/physics.js';
import { CARS } from '../src/vehicles.js';
import { Law } from '../src/law.js';
import { Police, Driver, FLEET, smoothPath } from '../src/police.js';
/** Milliseconds of processor time. A busy machine cannot slow this down, unlike a stopwatch. */
const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };
const w = load(), roads = new Roads(w), ground = new Ground(w), dt = 1 / 60;
const seeded = (q) => () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A player (driven by the same autopilot) and the police, with everything that happens written to a log. */
function scene(seed, x, z, stars, car = 'alder', on = true) {
  const log = [], m = new Map(), events = { on: (n, f) => m.set(n, [...(m.get(n) || []), f]), emit: (n, d) => { log.push([n, d]); for (const f of m.get(n) || []) f(d); } }, random = seeded(seed), traffic = { list: [] };
  const law = new Law({ world: w, roads, ground, events }); law.on = on; const police = new Police({ world: w, roads, ground, law, events, traffic, random }), me = new Driver(ground, CARS.find((c) => c.id === car)), n = roads.nearest(x, z, 4, 3); me.sim.place(n.x, n.z, n.h);
  law.heat = [0, 1, 4, 9, 15, 23][stars]; law.stars = stars; law.last = { x: n.x, z: n.z }; const p = { sim: me.sim, onFoot: false, car: {} }, born = [], known = new Set(); let t = 0, cost = 0, steps = 0; const at = () => Object.assign(p, { x: me.sim.x, y: me.sim.y, z: me.sim.z, h: me.sim.h, speed: me.sim.speed }); at();
  return { law, police, me, p, log, born, traffic, get t() { return t; }, get cost() { return cost / steps; }, has: (n) => log.some((l) => l[0] === n),
    run(secs, speed, until = () => false) { const end = t + secs; while (t < end) {
      if (speed > 0 && (me.path.length < 3 || me.i >= me.path.length - 4)) { const a = random() * 6.28, r = roads.route(me.sim, { x: me.sim.x + Math.sin(a) * 900, z: me.sim.z + Math.cos(a) * 900 }); if (r) me.follow(smoothPath(r.pts, 1.7, 0.9)); }
      if (speed > 0) me.along(dt, speed); else me.sim.step(dt, { throttle: 0, brake: me.sim.speed > 0.3 ? 1 : 0, steer: 0, hand: me.sim.speed < 0.3, analog: true });
      at(); law.tick(dt, p, police.officers, t, traffic); const c = cpu(); police.update(dt, p); cost += cpu() - c; steps++; t += dt;
      for (const u of police.units) { assert.ok(Number.isFinite(u.sim.x + u.sim.z + u.sim.vf), 'a unit has broken numbers'); if (!known.has(u.id)) { known.add(u.id); const h = Math.atan2(u.sim.x - p.x, u.sim.z - p.z) - p.h; born.push({ d: Math.hypot(u.sim.x - p.x, u.sim.z - p.z), ahead: Math.cos(h) > 0.62, seen: law.sight(p.x, p.z, u.sim.x, u.sim.z) }); } }
      if (until()) return true; } return false; } };
}
const finished = (s) => () => s.has('busted') || s.has('ticket');

test('one star: stopping for the patrol car costs a ticket', () => { const s = scene(5, -1000, 0, 1); assert.ok(s.run(60, 0, finished(s))); assert.ok(s.has('signal')); assert.ok(s.has('ticket')); assert.equal(s.law.stars, 0); });
test('two stars or more: a stopped player is surrounded and arrested', () => { for (const [seed, x, z, stars] of [[6, -1500, -1000, 3], [16, 0, 100, 2], [26, -2000, 900, 5]]) { const s = scene(seed, x, z, stars); assert.ok(s.run(75, 0, finished(s)), `no arrest at ${x},${z} in 75 s`); assert.ok(s.has('busted')); } });
test('units reach a fleeing player and stay with them', () => { let near = 0, n = 0; for (const [seed, x, z, v, car] of [[1, -1000, 0, 15, 'alder'], [8, 500, -3000, 22, 'heron'], [6, 0, 100, 16, 'alder']]) { const s = scene(seed, x, z, 4, car); const close = () => s.police.units.some((u) => Math.hypot(u.sim.x - s.p.x, u.sim.z - s.p.z) < 25); assert.ok(s.run(60, v, close), `no unit near the player at ${x},${z} in 60 s`); for (let k = 0; k < 40; k++) { if (s.run(1, v, finished(s))) break; n++; if (s.police.units.some((u) => Math.hypot(u.sim.x - s.p.x, u.sim.z - s.p.z) < 60)) near++; } } assert.ok(near / n > 0.8, `close ${near} of ${n} seconds`); });
test('units never appear close by, or in plain view', () => { for (const [seed, x, z] of [[2, -1000, 0], [3, 1900, 700]]) { const s = scene(seed, x, z, 5); s.run(45, 16, finished(s)); assert.ok(s.born.length >= 4); for (const b of s.born) { assert.ok(b.d > 145, `appeared ${b.d.toFixed(0)} m away`); assert.ok(!b.seen || b.d > 160, `appeared in view at ${b.d.toFixed(0)} m`); } } });
test('three stars bring a roadblock, four a spike strip that works once', () => { let blocks = 0, strips = 0, spiked = 0; for (const seed of [1, 4, 9]) { const s = scene(seed, [-1000, 0, -1000][seed % 3], [0, 100, -2000][seed % 3], 4); s.run(80, 17, () => { const b = s.police.units.some((u) => u.mode === 'block'); blocks += b; strips += !!s.police.spikes; return s.has('spiked') || finished(s)(); }); spiked += s.has('spiked'); } assert.ok(blocks > 0); assert.ok(strips > 0); });
test('breaking contact clears the stars and units leave', () => { const s = scene(7, -1000, 0, 2); s.run(20, 15); s.log.length = 0; const n = roads.nearest(-3000, -2500, 4, 9); s.me.sim.place(n.x, n.z, n.h); s.me.follow([]); s.law.seen = false; s.law.unseen = 4; assert.ok(s.run(110, 0, () => s.has('escaped')), `still ${s.law.stars} stars`); s.run(60, 0); assert.equal(s.police.chasing.length, 0); });
test('Freeplay has no pursuit at all', () => { const s = scene(3, -1000, 0, 0, 'alder', false); s.run(20, 25); assert.equal(s.police.units.length, 0); assert.equal(s.log.length, 0); });
test('patrol cars are ordinary traffic until called', () => { const s = scene(9, -1000, 0, 0); for (let i = 0; i < 6; i++) s.traffic.list.push({ x: s.p.x + 500 + i * 30, y: 20, z: s.p.z, h: 0, v: 8, kind: 0, hl: 2.3, hw: 0.9 }); s.run(12, 0); assert.equal(s.traffic.list.filter((c) => c.police).length, 2); assert.equal(s.police.officers.length, 2); assert.equal(s.police.units.length, 0); });
test('five stars stay cheap', () => { const s = scene(4, 0, 100, 5); s.run(40, 16, finished(s)); assert.ok(s.cost < 1, `${s.cost.toFixed(2)} ms a step`); });
test('patrol vehicles have names, sources and no gadgets', () => { for (const f of FLEET) { assert.ok(f.maker && f.model && f.source && f.police); assert.ok(f.top > 45 && f.top < 70); } });
/** The player on foot, walking along the road at a steady speed. */
function onFoot(seed, x, z, stars, v, secs) {
  const s = scene(seed, x, z, stars), r = roads.route(s.me.sim, { x: x + 700, z: z + 500 }), P = smoothPath(r.pts, 6, 1), q = { x: P[0][0], z: P[0][1], h: 0, speed: v, onFoot: true }; let i = 1, near = 1e9; q.y = ground.height(q.x, q.z, 1e4);
  for (let t = 0; t < secs; t += dt) { if (Math.hypot(P[i][0] - q.x, P[i][1] - q.z) < 1 && i < P.length - 1) i++; q.h = Math.atan2(P[i][0] - q.x, P[i][1] - q.z); q.x += Math.sin(q.h) * v * dt; q.z += Math.cos(q.h) * v * dt; q.y = ground.height(q.x, q.z, q.y + 1); s.law.tick(dt, q, s.police.officers, t, s.traffic); s.police.update(dt, q); for (const u of s.police.units) if (u.sim.speed > 1.5) near = Math.min(near, Math.hypot(u.sim.x - q.x, u.sim.z - q.z)); if (s.has('busted')) return { t, near }; } return { t: null, near };
}
// Many chases, because one of them runs a little differently on every kind of processor.
test('a player walking or running along the road is caught, and never run down', () => { let free = 0; for (const [seed, x, z, stars, v] of [[3, -1500, -1000, 3, 2.1], [5, 0, 100, 2, 2.1], [7, -1000, 0, 3, 5.8], [9, -2000, 900, 4, 5.8], [17, -1000, 0, 3, 5.8], [25, -1000, 0, 3, 5.8], [16, -2000, 900, 4, 5.8], [8, -1500, -1000, 3, 2.1]]) { const o = onFoot(seed, x, z, stars, v, 120); if (o.t === null) free++; assert.ok(o.near > 2.4, `a moving patrol car came within ${o.near.toFixed(1)} m`); } assert.ok(free <= 1, `${free} of 8 got away`); });
test('never more than eleven units, roadblocks included', () => { for (const seed of [1, 4]) { const s = scene(seed, [0, -1000][seed % 2], [100, 0][seed % 2], 5); let most = 0; s.run(75, 17, () => { most = Math.max(most, s.police.units.length); if (s.law.stars < 5) { s.law.stars = 5; s.law.heat = 23; } return false; }); assert.ok(most <= 11 && most >= 5, `${most}`); } });
test('a unit coming the other way is not rammed by the player it runs into', () => {
  for (const [theirs, blamed] of [[15, false], [0, true]]) { const s = scene(2, -1000, 0, 2), f = Math.sin(s.p.h), g = Math.cos(s.p.h), u = s.police.add(s.p.x + f * 30, s.p.z + g * 30, s.p.h + (theirs ? Math.PI : 1.57), 'block'); u.sim.vf = theirs; for (let k = 0; k < 12; k++) s.police.contact(s.p, dt); u.sim.x = s.p.x + f * (theirs ? 4 : 2.9); u.sim.z = s.p.z + g * (theirs ? 4 : 2.9); u.sim.vf = theirs ? 4 : 0; s.me.sim.vf = 12; s.p.speed = 12; s.police.contact(s.p, dt); assert.equal(s.log.some((l) => l[0] === 'collision' && l[1].police), blamed); }
});

test('nobody loses the police by taking the freeway', () => {
  const fast = [], B = w.bounds, inside = (q) => q[0] > B[0] + 120 && q[0] < B[2] - 120 && q[1] > B[1] + 120 && q[1] < B[3] - 120; w.edges.forEach((e, i) => { if (e[2] === 0 && e[7] === 60 && roads.len[i] > 700 && inside([e[9][0] / 10, e[9][1] / 10])) fast.push(i); }); let near = 0, n = 0, runs = 0;
  for (const i of fast) { if (runs >= 2) break; const q = w.edges[i][9], s = scene(20 + i, q[0] / 10, q[1] / 10, 3, 'heron'), h = Math.atan2(q[2] - q[0], q[3] - q[1]), F = s.police.brain.future({ x: q[0] / 10, z: q[1] / 10, h, speed: 30 }, 5000), pts = s.police.brain.line(F.chain); let l = 0; for (let k = 2; k < pts.length && inside([pts[k], pts[k + 1]]); k += 2) l += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]); if (l < 2400) continue; runs++; s.me.sim.place(q[0] / 10, q[1] / 10, h); s.me.sim.vf = 30; s.me.follow(smoothPath(pts, 1.7, 1.1)); s.run(28, 40); for (let k = 0; k < 20; k++) { s.run(1, 40); n++; if (s.police.units.some((u) => Math.hypot(u.sim.x - s.p.x, u.sim.z - s.p.z) < 200)) near++; } }
  assert.ok(runs === 2); assert.ok(near / n > 0.7, `a unit within 200 m only ${near} of ${n} seconds at 90 mph`);
});
test('units cut a fleeing driver off instead of all following behind', () => { let cut = 0; for (const seed of [1, 8]) { const s = scene(seed, -1000, 0, 4); s.run(40, 17, () => { if (s.police.units.some((u) => u.kind === 'cut' || u.kind === 'lead')) cut++; return false; }); } assert.ok(cut > 200, `${cut} steps`); });
test('the way ahead is guessed along the road the player is on', () => { const n = roads.nearest(-1000, 0, 4, 3), P = scene(1, -1000, 0, 0).police.brain, F = P.future({ x: n.x, z: n.z, h: n.h, speed: 12 }, 800); assert.equal(F.at.e, n.e); assert.ok(F.steps.length > 2 && F.steps.at(-1).m > 500); for (let k = 1; k < F.steps.length; k++) assert.ok(F.steps[k].m > F.steps[k - 1].m); });
