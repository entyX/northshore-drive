import test from 'node:test'; import assert from 'node:assert/strict';
import { newCode, readCode, cleanPlayer, cleanState, Remote, Room, overlap, WALK, RIDE } from '../src/net.js';
import { CARS } from '../src/vehicles.js';
const S = (t, x, z, o = {}) => [t, x, 0, z, o.h ?? 0, 0, 0, o.vf ?? 0, 0, 0, 0], near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);

test('codes work typed, spaced or as a link', () => { for (let i = 0; i < 200; i++) { const c = newCode(); assert.equal(readCode(c), c); assert.equal(readCode(` ${c.slice(0, 3).toLowerCase()} ${c.slice(3)} `), c); assert.equal(readCode(`https://x.y/z/#join=${c}`), c); } for (const bad of ['', 'ABC', 'ABC10O', '<script>', 'ABCDEFGH']) assert.equal(readCode(bad), ''); });
test('bad data from other players is rejected', () => {
  assert.deepEqual(cleanPlayer({ name: '  a\n\u0000b  ', car: 'tank', paint: 'url(x)' }), { name: 'a b', car: CARS[0].id, paint: CARS[0].color }); assert.equal(cleanPlayer(null).name, 'Driver'); assert.equal(cleanPlayer({ name: 'x'.repeat(99) }).name.length, 16);
  for (const bad of [null, 'x', [], S(0, NaN, 0), S(0, 1e9, 0), S(0, 0, 0, { vf: 1e6 }), [...S(0, 0, 0), 1]]) assert.equal(cleanState(bad), null);
});
test('playback is smooth with uneven, reordered packets and different clocks', () => {
  const r = new Remote(1, {}), v = 20, q = []; for (let t = 0; t <= 3000; t += 50) q.push([t + 40 + ((t * 7) % 45), S(t + 987654, 0, v * t / 1000, { vf: v })]); q.sort((a, b) => a[0] - b[0]); let last = null, i = 0;
  for (let now = 0; now < 3000; now += 16) { while (i < q.length && q[i][0] <= now) r.push(q[i][1], q[i++][0]); const p = r.sample(now); if (now > 800) near(p.z - last, v * 0.016, 0.12, `step at ${now} ms`); last = p?.z; }
  const end = r.sample(3e3 + 200).z; assert.equal(r.sample(9e3).z, r.sample(12e3).z, 'stops when packets stop'); assert.ok(r.sample(12e3).z - end < v * 0.4);
});
test('turning through north takes the short way', () => { const r = new Remote(1, {}); r.push(S(0, 0, 0, { h: 3.1 }), 0); r.push(S(100, 0, 0, { h: -3.1 }), 100); const h = Math.abs(r.sample(160).h); assert.ok(h > 3.09, `heading ${h}`); });

// Two rooms joined by a pretend connection; B hits a parked A.
function pair(A, B) { const hits = [], blows = [], mk = (id, host) => { const r = new Room({ hit: (dx, dz, arm) => hits.push([id, dx, dz, arm]), blow: (b) => blows.push([id, b]), change() {}, message() {} }); r.status = 'on'; r.id = id; r.isHost = host; return r; }, a = mk(0, true), b = mk(1, false); a.players.set(1, new Remote(1, { car: B })); b.players.set(0, new Remote(0, { car: A })); b.links.set(0, { c: { open: true, send: (m) => { a.onHit(m); a.onBlow(m); } } }); a.links.set(1, { c: { open: true, send: (m) => { b.onHit(m); b.onBlow(m); } } }); return { a, b, hits, blows }; }
const sim = (car, x, z, vf = 0) => ({ spec: CARS.find((c) => c.id === car), x, y: 0, z, h: 0, vf, vl: 0, r: 0, impact: 0 });
test('a crash moves both cars once and creates no energy', () => {
  for (const [A, B] of [['wren', 'wren'], ['wren', 'shuttle'], ['shuttle', 'wren']]) {
    const { a, b, hits } = pair(A, B), me = sim(B, 0, 0, 15), him = sim(A, 0, (me.spec.L + CARS.find((c) => c.id === A).L) / 2 - 0.2), P = b.players.get(0); P.ghost = false; P.pose = { x: him.x, y: 0, z: him.z, h: 0, vf: 0, vl: 0 };
    b.collide(me); b.collide(me); assert.equal(hits.length, 1, 'told once'); const m1 = me.spec.mass, m2 = him.spec.mass, v2 = hits[0][2]; assert.ok(v2 > 1 && me.vf < 15); near(m1 * me.vf + m2 * v2, m1 * 15, m1 * 0.01, 'momentum'); assert.ok(m1 * me.vf ** 2 + m2 * v2 ** 2 <= m1 * 225, 'energy');
    assert.ok(a.players.get(1).hitUntil > performance.now(), 'the other side does not answer the same crash');
  }
});
test('cars that arrive on top of each other pass through until clear', () => { const { b } = pair('wren', 'wren'), me = sim('wren', 0, 0), P = b.players.get(0); P.pose = { x: 0.3, y: 0, z: 0.5, h: 0, vf: 0, vl: 0 }; b.collide(me); assert.equal(me.x, 0); me.z = -8; b.collide(me); me.z = -3.5; b.collide(me); assert.ok(me.z < -3.5, 'solid again'); });
test('a car on a bridge does not touch one below', () => { const c = CARS[0]; assert.equal(overlap({ x: 0, y: 6, z: 0, h: 0 }, c, { x: 0, y: 0, z: 0, h: 0 }, c), null); });
test('friends on foot keep their look and never stop a car', async () => {
  const { WALK, JUMP, packLook, readLook } = await import('../src/net.js'); for (const l of [{ outfit: 0, skin: 0, hair: 0 }, { outfit: 3, skin: 4, hair: 2 }]) assert.deepEqual(readLook(WALK | JUMP | packLook(l)), l); const s = S(0, 0, 0); s[10] = WALK | packLook({ outfit: 3, skin: 4, hair: 2 }); assert.ok(cleanState(s));
  const { b, hits } = pair('wren', 'wren'), me = sim('wren', 0, 0, 15), P = b.players.get(0); P.ghost = false; P.pose = { x: 0, y: 0, z: 1, h: 0, vf: 0, vl: 0, flags: WALK }; b.collide(me); assert.equal(hits.length, 0); assert.equal(me.vf, 15); assert.equal(me.z, 0);
});
test('rare cars are known to friends by id', () => { assert.equal(cleanPlayer({ car: 'osprey' }).car, 'osprey'); });

test('a punch or a car knocks a friend down, within limits, and moves travel with them', async () => {
  const { WALK, DOWN, packAct, readAct, packLook, readLook, ACTS } = await import('../src/net.js'), { CLIPS } = await import('../src/rig.js'); for (const n of ACTS.slice(1)) assert.ok(CLIPS[n], n); for (const side of [1, -1]) { const f = WALK | packAct({ name: 'roundhouse', side }) | packLook({ outfit: 3, skin: 4, hair: 2 }); assert.deepEqual(readAct(f, 0.3), { name: 'roundhouse', t: 0.3, side }); assert.deepEqual(readLook(f), { outfit: 3, skin: 4, hair: 2 }); } assert.equal(readAct(WALK, 0), null);
  const { b, blows } = pair('wren', 'wren'); b.blow(0, { v: [2, 1, 0], hit: [2, 20, 0, 0], down: true }); assert.equal(blows.length, 1); assert.ok(blows[0][1].down); b.blow(0, { v: [2, 1, 0], hit: [2, 20, 0, 0], down: true }); assert.equal(blows.length, 1, 'not twice at once');
  const q = pair('wren', 'wren'); q.b.blow(0, { v: [900, 0, 0], hit: [99, 1e6, 0, 0] }); assert.ok(Math.hypot(...q.blows[0][1].v) < 15 && q.blows[0][1].hit[0] <= 12 && q.blows[0][1].hit[1] <= 121); for (const bad of [{ v: 'x', hit: [1, 1, 1, 1] }, { v: [1, 1, 1], hit: [1, NaN, 1, 1] }]) { const r = pair('wren', 'wren'); r.b.blow(0, bad); assert.equal(r.blows.length, 0); }
  const r = pair('wren', 'wren'), me = sim('wren', 0, 0, 9), P = r.b.players.get(0); P.pose = { x: 0, y: 0, z: 1.8, h: 0, vf: 0, vl: 0, flags: WALK }; r.b.collide(me); assert.equal(r.blows.length, 1); assert.ok(r.blows[0][1].v[2] > 5); P.pose.flags |= DOWN; P.hitUntil = 0; r.b.collide(me); assert.equal(r.blows.length, 1, 'not while lying down');
});
test('a bike or scooter knocks a friend down, walking or riding, and stops at their car', () => {
  const R = new Room({ me: () => ({}), change() {}, message() {}, ran: (p, v, b, car) => { R.last = [p.id, v, car]; } }), sent = []; R.isHost = true; R.blow = (to, b) => sent.push([to, b]); R.add(3, { name: 'F' }, true); const p = R.players.get(3), sim = { x: 0, y: 0, z: 0, h: 0, vf: 6, vl: 0, spec: { L: 1.75, W: 0.6, wb: 1.05, bike: true } };
  for (const flags of [WALK, WALK | RIDE]) { p.hitUntil = 0; p.pose = { x: 0.2, y: 0, z: 0.9, h: 1, vf: 0, vl: 0, flags }; const m = R.brush(sim); assert.ok(m && !m.car && m.v === 6); assert.equal(R.last[2], false); assert.ok(sent.at(-1)[1].down && sent.at(-1)[1].v[2] > 1); } assert.equal(R.brush(sim), null, 'not twice at once');
  p.hitUntil = 0; p.pose = { ...p.pose, z: -1.2 }; assert.equal(R.brush(sim), null, 'not someone already passed'); p.pose = { x: 0, y: 0, z: p.spec.L / 2 + 0.4, h: 0, vf: 0, vl: 0, flags: 0 }; const c = R.brush(sim); assert.ok(c.car && c.v > 5 && c.nz < 0, JSON.stringify(c));
});
