// The punch, and how walking, running and jumping feel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Walker, WALK, RUN } from '../src/walker.js';
import * as THREE from 'three';
import { Punch } from '../src/punch.js';
import { CLIPS } from '../src/rig.js';
import { Rigid, loadJolt } from '../src/rigid.js';
import { Falls } from '../src/falls.js';
import { carTurn } from '../src/impact.js';
import { harmOf } from '../src/vitals.js';
import { People } from '../src/people.js';
import { w, roads, game, random } from './city.mjs';
const G = game(), g = G.ground, dt = 1 / 60, flat = Object.assign(Object.create(g), { grip: 1, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, furniture: null, decks: new Map(), solid: new Map() });
const on = (over = {}) => { const p = new Walker(Object.assign(Object.create(flat), over)); p.place(0, 0, 0, 0); return p; }, go = (p, s, i) => { for (let t = 0; t < s - 1e-6; t += dt) p.step(dt, i); return p; };

test('walking starts at once, a run builds up, and both stop quickly', () => {
  const p = go(on(), 0.2, { mz: 1 }); assert.ok(p.speed > WALK * 0.75, `walk after 0.2 s: ${p.speed}`); const q = go(on(), 0.12, { mz: 1, run: true }); assert.ok(q.speed < RUN * 0.6, `run after 0.12 s: ${q.speed}`); go(q, 1.4, { mz: 1, run: true }); assert.ok(Math.abs(q.speed - RUN) < 0.15, `full run ${q.speed}`); const z = q.z; go(q, 1, {}); assert.ok(q.speed < 0.05 && q.z - z > 0.4 && q.z - z < 2.2, `stops in ${q.z - z} m`);
});
test('snow is a little slippery', () => { const far = (grip) => { const p = go(on({ grip }), 1.6, { mz: 1, run: true }), z = p.z; go(p, 1.5, {}); return p.z - z; }; const dry = far(1), snow = far(0.94), storm = far(0.76); assert.ok(dry < snow && snow < storm && storm < 3.5, `${dry} ${snow} ${storm}`); });
test('hills slow a climb', () => { const run = (k) => { const p = on({ height: (x, z) => z * k }); go(p, 2, { mz: 1, run: true }); return p.speed; }; const up = run(0.3), level = run(0), down = run(-0.3); assert.ok(up < level * 0.9 && down > level, `${up} ${level} ${down}`); });
test('jumps: one per press, forgiving at an edge and just before landing', () => {
  const air = (p) => { let top = 0; for (let i = 0; i < 90; i++) { p.step(dt, {}); top = Math.max(top, p.y); } return top; }; const p = on(); p.step(dt, { jump: true }); const top = air(p); assert.ok(top > 0.6 && top < 1.3 && !p.air, `${top}`);
  const h = on(); let n = 0, was = false; for (let i = 0; i < 180; i++) { h.step(dt, { jump: true }); if (h.air && !was) n++; was = h.air; } assert.equal(n, 1, 'holding the key does not bounce');
  const e = on({ height: (x, z) => (z > 1 ? -3 : 0) }); let up = false; for (let i = 0; i < 240 && !up; i++) { e.step(dt, { mz: 1, run: true }); if (e.air) { e.step(dt, { mz: 1, run: true, jump: true }); up = e.vy > 2; assert.ok(up, 'a jump just past the edge still counts'); } } assert.ok(up);
  const b = on(); b.step(dt, { jump: true }); b.step(dt, {}); while (b.y > 0.15 || b.vy > 0) b.step(dt, {}); b.step(dt, { jump: true }); let again = false; for (let i = 0; i < 12; i++) { b.step(dt, {}); if (b.vy > 2) again = true; } assert.ok(again, 'a press just before landing is remembered');
});

const fighter = (o = {}) => { const walker = on(o.over || {}); return { walking: true, walker }; };
test('blows land once, chain into a combination, and only on foot', () => {
  const hits = [], player = fighter({ over: { hit: (x, z) => (z > 0.6 ? [0, 0, 1] : null) } }), P = new Punch({ player, ground: player.walker.g, on: { wall: (m) => hits.push([m, P.t]) } }), run = (n) => { for (let i = 0; i < n; i++) { player.walker.h = player.walker.vx = player.walker.vz = 0; P.update(dt); } };
  assert.ok(P.start()); assert.ok(!P.start(), 'not twice at once'); run(80); assert.deepEqual(hits.map((h) => h[0]), ['haymaker']); assert.ok(Math.abs(hits[0][1] - CLIPS.haymaker.hit) < 0.03); assert.equal(P.pose, null);
  P.since = 9; hits.length = 0; P.start(); run(12); P.start(); run(30); P.start(); run(90); assert.deepEqual(hits.map((h) => h[0]), ['haymaker', 'hook', 'uppercut'], 'presses during a swing follow on'); hits.length = 0; P.since = 9; P.start('foot'); run(80); P.start('foot'); run(90); assert.deepEqual(hits.map((h) => h[0]), ['kick', 'roundhouse']); player.walking = false; assert.ok(!P.start(), 'not from a car');
});
/** Someone out walking, with the player a step away and facing them. */
function meeting(falls) {
  const people = new People({ w, ground: g, roads, life: { benches: [], tables: [], racks: [] }, random: random(4) }); people.max = 60; people.time = 'day'; const eye = { x: 20, z: 60, h: 0 }; for (let i = 0; i < 200; i++) people.update(0.05, { eye, foot: null, cars: [], t: i * 0.05 }); people.falls = falls;
  const p = people.list.find((q) => q.kind === 'walk' && !g.hit(q.x, q.z, 2, q.y)), walker = new Walker(g); assert.ok(p, 'someone is out walking'); walker.place(p.x, p.z - 0.9, 0, p.y); walker.h = 0; for (const q of people.list) if (q !== p && Math.hypot(q.x - walker.x, q.z - walker.z) < 3) q.x += 50; return { people, p, walker, eye };
}
test('without physics people step back and hurry off; those behind the player are not hit', () => {
  const { people, p, walker, eye } = meeting(null), P = new Punch({ player: { walking: true, walker }, people, ground: g, on: {} }); walker.h = Math.PI; assert.notEqual(P.hit(), 'person'); walker.h = 0; const from = [p.x, p.z]; assert.equal(P.hit(), 'person'); assert.ok(p.scare > 0);
  for (let i = 0; i < 60; i++) people.update(dt, { eye, foot: { x: walker.x, y: walker.y, z: walker.z, speed: 0, h: 0 }, cars: [], t: 10 + i * dt }); assert.ok(Math.hypot(p.x - from[0], p.z - from[1]) > 0.4, 'moved back'); assert.ok(people.list.includes(p));
});
const J = await loadJolt();
test('a haymaker puts someone on the ground, and they get up again', () => {
  const R = new Rigid(J, g), falls = new Falls(R, g), { people, p, walker, eye } = meeting(falls), P = new Punch({ player: { walking: true, walker }, people, ground: g, on: {} }), from = [p.x, p.z]; P.name = 'haymaker'; assert.equal(P.hit(), 'person'); assert.ok(p.fall, 'falling'); let low = 9, t = 0;
  while (p.fall && t < 15) { R.step(dt, walker.x, walker.y, walker.z); falls.update(dt); people.update(dt, { eye, foot: { x: walker.x, y: walker.y, z: walker.z, speed: 0, h: 0 }, cars: [], t: 10 + t }); if (p.fall) low = Math.min(low, p.fall.y - g.height(p.x, p.z, p.y + 0.5)); t += dt; }
  assert.ok(low < 0.35, `hips came down to ${low}`); assert.ok(!p.fall && t > 2 && t < 12, `up after ${t} s`); assert.ok(p.z - from[1] > 0.3, 'fell away from the blow'); assert.ok([p.x, p.y, p.z].every(Number.isFinite)); assert.equal(R.solids.size, 0, 'nothing left behind');
});
test('a car knocks down whoever does not get out of the way', () => {
  const R = new Rigid(J, g), falls = new Falls(R, g), { people, p, eye } = meeting(falls), car = { x: p.x - 6, y: p.y, z: p.z, h: Math.PI / 2, vf: 11, vl: 0, r: 0 }, spec = { L: 4.6, W: 1.8 }; let hit = null; people.on.runDown = (q, a) => { hit = [q, a.v]; }; p.saw = car; p.quick = 9; p.pace = 0; p.v = 0;
  for (let i = 0; i < 90; i++) { car.x += car.vf * dt; car.z = p.fall ? car.z : p.z; people.update(dt, { eye, cars: [{ sim: car, spec, own: true }], t: 10 + i * dt }); R.step(dt, car.x, car.y, car.z); falls.update(dt); } assert.equal(hit?.[0], p); assert.ok(p.fall || people.list.includes(p)); assert.ok(car.vf > 10.9, 'no invisible brake');
});
test('the turn given to the physics is the turn that is drawn', () => { const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; o.rotation.set(-0.2, 1.1, -0.3); const q = carTurn(1.1, 0.2, 0.3); o.quaternion.toArray().forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-6)); });
test('snowmen burst, other street furniture only thuds', () => { for (const [kind, burst] of [['snowman', 1], ['lamp', 0]]) { let n = 0; const o = { kind }, heard = [], player = fighter({ over: { furniture: { hit: (x, z) => (z > 0.6 ? [0, 0, 1, o] : null), strike: (q) => { assert.equal(q, o); n++; } } } }), P = new Punch({ player, ground: player.walker.g, on: { thing: (q) => heard.push(q.kind) } }); assert.equal(P.hit(), kind); assert.equal(n, burst); assert.deepEqual(heard, [kind]); } });
test('enough blows kill anyone except the story people, and a dead person stays down', () => { const people = new People({ w, ground: g, roads, life: { benches: [], tables: [], racks: [] }, random: random(3) }), one = (over) => people.add({ x: 3, z: 3, y: 0, h: 0, kind: 'stand', rest: 1e9, pace: 1, ...over }); let died = 0; people.on = { die: () => died++ }; const p = one(); let n = 0; while (!people.wound(p, 15, null)) assert.ok(++n < 20, 'never dies'); assert.ok(n >= 3, `only ${n + 1} punches`); assert.ok(p.dead); assert.equal(died, 1); assert.ok(people.wound(p, 15, null)); assert.equal(died, 1); const s = one({ post: {} }); for (let i = 0; i < 40; i++) people.wound(s, 15, null); assert.ok(!s.dead); });
test('being run over: a slow car bruises, a fast one kills', () => { const share = (v) => harmOf(v * (1500 / 1575), 3.2); assert.ok(share(4) < 10); assert.ok(share(8) < 40); assert.ok(share(20) > 100); });
