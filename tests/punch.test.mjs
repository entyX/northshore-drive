// The punch, and how walking, running and jumping feel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Walker, WALK, RUN } from '../src/walker.js';
import { Punch, JAB, LAND } from '../src/punch.js';
import { People } from '../src/people.js';
import { w, roads, game } from './city.mjs';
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
test('a punch lands once, after the swing, and cannot be spammed', () => {
  const hits = [], player = fighter({ over: { hit: (x, z) => (z > 0.6 ? [0, 0, 1] : null) } }), P = new Punch({ player, ground: player.walker.g, on: { wall: () => hits.push(P.t) } }); assert.ok(P.start()); assert.ok(!P.start()); for (let i = 0; i < 60; i++) P.update(dt); assert.equal(hits.length, 1); assert.ok(hits[0] >= LAND && hits[0] < LAND + 0.03); assert.equal(P.pose, null); const a = P.side; assert.ok(P.start()); assert.equal(P.side, -a, 'the other hand'); assert.ok(P.pose.k < 0.1 && JAB < 0.6); player.walking = false; P.t = 9; assert.ok(!P.start(), 'not from a car');
});
test('people step back and hurry off, unhurt; those behind the player are not hit', () => {
  const people = new People({ w, ground: g, roads, life: { benches: [], tables: [], racks: [] } }); people.max = 60; people.time = 'day'; const foot = { x: 20, z: 60, speed: 0, h: 0 }; for (let i = 0; i < 200; i++) people.update(0.05, { eye: { x: foot.x, z: foot.z, h: 0 }, foot, cars: [], t: i * 0.05 });
  const p = people.list.find((q) => q.kind === 'walk'); assert.ok(p, 'someone is out walking'); const walker = new Walker(g); walker.place(p.x, p.z - 0.9, 0, p.y); walker.x = p.x; walker.z = p.z - 0.9; walker.y = p.y; const P = new Punch({ player: { walking: true, walker }, people, ground: g, on: {} }), n = people.list.length;
  walker.h = Math.PI; for (const q of people.list) if (q !== p && Math.hypot(q.x - walker.x, q.z - walker.z) < 2.5) q.x += 50; assert.notEqual(P.hit(), 'person'); walker.h = 0; const from = [p.x, p.z]; assert.equal(P.hit(), 'person'); assert.ok(p.scare > 0); for (let i = 0; i < 60; i++) people.update(dt, { eye: { x: foot.x, z: foot.z, h: 0 }, foot: { x: walker.x, z: walker.z, speed: 0, h: 0 }, cars: [], t: 10 + i * dt });
  assert.ok(Math.hypot(p.x - from[0], p.z - from[1]) > 0.4, 'moved back'); assert.ok(people.list.includes(p) && people.list.length >= n - 5); assert.ok([p.x, p.y, p.z].every(Number.isFinite));
});
test('snowmen burst, other street furniture only thuds', () => { for (const [kind, burst] of [['snowman', 1], ['lamp', 0]]) { let n = 0; const o = { kind }, heard = [], player = fighter({ over: { furniture: { hit: (x, z) => (z > 0.6 ? [0, 0, 1, o] : null), strike: (q) => { assert.equal(q, o); n++; } } } }), P = new Punch({ player, ground: player.walker.g, on: { thing: (q) => heard.push(q.kind) } }); assert.equal(P.hit(), kind); assert.equal(n, burst); assert.deepEqual(heard, [kind]); } });
