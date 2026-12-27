/** Friends see the same traffic and police, one of them runs it, and nothing stays behind; and the online backup never loses progress. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SharedRoad } from '../src/shared-road.js';
import { Cloud, newKey, readKey, showKey } from '../src/cloud.js';
import { FLEET } from '../src/police.js';
import { Save } from '../src/save.js';
const SPEC = { L: 4.5, W: 1.8 };
function world(n) {
  const W = { t: 0, all: [] }; for (let id = 0; id < n; id++) { const p = { id, x: id * 20, units: [], wrecks: [], players: new Map() }; p.traffic = { list: [], kinds: [{ spec: SPEC }], steps: 0, on: true, release(c) { if (c.ghost) this.taken(c); this.list = this.list.filter((q) => q !== c); c.dead = true; } }; p.room = { id, active: true, players: p.players, api: { state: () => [W.t, p.x, 0, 0, 0] }, job: (m, to = -1) => { for (const o of W.all) if (o !== p && (to < 0 || to === o.id)) o.road.hear(JSON.parse(JSON.stringify(m)), { id }); } }; W.all.push(p); }
  for (const p of W.all) { for (const o of W.all) if (o !== p) p.players.set(o.id, o); p.road = new SharedRoad({ now: () => W.t, room: () => p.room, traffic: p.traffic, police: () => p, wrecks: () => p.wrecks, spec: () => SPEC, poses: () => [...p.players.values()].map((o) => ({ id: o.id, x: o.x, y: 0, z: 0, h: 0, vf: 0, flags: 0 })) }); }
  W.run = (secs, stopped = []) => { for (let i = 0; i < secs * 20; i++) { W.t += 50; for (const p of W.all) { if (stopped.includes(p.id)) { p.road.tick(0.05); continue; } p.traffic.steps++; if (!p.traffic.on) p.traffic.list = []; else if (!p.traffic.list.length) p.traffic.list.push({ id: 7, kind: 0, col: 3, x: p.x + 5, y: 0, z: 9, h: 0, p: 0, v: 0, stun: 0 }, { id: 8, kind: 0, police: FLEET[0], x: p.x + 9, y: 0, z: 9, h: 0, p: 0, v: 0, stun: 0 }); p.road.tick(0.05); } } }; return W;
}
test('one player runs the traffic and the others see it, patrol cars too', () => {
  const W = world(3), [a, b, c] = W.all; W.run(2); assert.deepEqual(W.all.map((p) => p.traffic.on), [true, false, false]); for (const p of [b, c]) { assert.equal(p.traffic.ghosts.length, 2); assert.ok(p.traffic.ghosts.some((q) => q.police)); } assert.equal(a.traffic.ghosts.length, 0);
  a.units.push({ id: 1, lights: true, sim: { spec: FLEET[0], x: 4, y: 0, z: 0, h: 0, pitch: 0, roll: 0, vf: 5 } }); W.run(0.5); assert.ok(c.traffic.ghosts.some((q) => q.lights), 'friends see the chase'); a.units = []; W.run(0.5); assert.ok(!c.traffic.ghosts.some((q) => q.lights), 'and it goes when it is over');
  W.run(4, [0]); assert.equal([b, c].filter((p) => p.traffic.on).length, 1, 'another takes over when the first is busy'); W.run(2); assert.equal(W.all.filter((p) => p.traffic.on).length, 1);
  c.x = 2000; W.run(2); assert.ok(c.traffic.on, 'far away players have their own'); b.players.clear(); b.road.tick(0.05); assert.equal(b.traffic.ghosts.length, 0); assert.ok(b.traffic.on);
});
test('one chase of two players: police stay with both, split when they do, and leave the caught one', () => {
  const W = world(2), [a, b] = W.all, unit = (id, x) => ({ id, mode: 'pursue', lights: true, sim: { spec: FLEET[0], x, y: 0, z: 0, h: 0, pitch: 0, roll: 0, vf: 5 } }); for (const p of W.all) { p.law = { stars: 2 }; p.add = (x, z, h, mode, spec) => { const u = { ...unit(50 + p.units.length, x), mode }; p.units.push(u); return u; }; }
  a.units = [unit(1, 5), unit(2, 12)]; W.run(1); assert.equal(a.units.length, 2, 'together'); b.x = 200; a.units[1].sim.x = 190; W.run(1); assert.equal(a.units.length, 1); assert.equal(b.units.length, 1, 'split'); assert.equal(a.traffic.ghosts.filter((q) => q.lights).length, 1, 'shown once');
  W.run(5); a.law.stars = 0; a.units[0].sim.x = 100; W.run(1); assert.equal(a.units.length, 0); assert.equal(b.units.length, 2, 'the rest go on to the friend');
});
test('police are told first, so a street full of cars never hides them', () => {
  const W = world(2), [a, b] = W.all; W.run(1); for (let i = 0; i < 100; i++) a.traffic.list.push({ id: 100 + i, kind: 0, col: 1, x: i, y: 0, z: 30, h: 0, p: 0, v: 0, stun: 0 }); a.units.push({ id: 1, lights: true, sim: { spec: FLEET[0], x: 4, y: 0, z: 0, h: 0, pitch: 0, roll: 0, vf: 5 } }); W.run(0.5); assert.ok(b.traffic.ghosts.length > 50); assert.ok(b.traffic.ghosts.some((q) => q.lights)); assert.ok(b.traffic.ghosts.some((q) => q.police && !q.lights));
});
test('a car hit by a friend leaves the road of the player who ran it, and bad messages do nothing', () => {
  const W = world(2), [a, b] = W.all; W.run(1); const g = b.traffic.ghosts.find((q) => !q.police); b.traffic.release(g); assert.ok(!a.traffic.list.some((q) => q.id === 7)); W.run(0.3); assert.ok(!b.traffic.ghosts.some((q) => q.key === g.key));
  b.road.hear({ q: 1e6, c: [[0, 1, 99, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1], 'x', [2, 1, 0, 0, null, 0, 0, 0, 0, 0, 0, 0]] }, { id: 0 }); assert.equal(b.traffic.ghosts.length, 0);
});
test('online saves: codes, no writing over newer progress, and no connection does no harm', async () => {
  const docs = new Map(); let n = 0, down = false; const net = async (url, o) => { if (down) throw new TypeError('offline'); const u = new URL(url), k = u.pathname.split('/').pop(), d = docs.get(k), q = u.searchParams, bad = (status) => ({ ok: false, status }); if (o.method !== 'PATCH') return d ? { ok: true, json: async () => d } : bad(404); if (q.get('currentDocument.exists') === 'false' && d) return bad(409); const t = q.get('currentDocument.updateTime'); if (t && t !== d?.updateTime) return bad(400); const doc = { ...JSON.parse(o.body), updateTime: `t${++n}` }; docs.set(k, doc); return { ok: true, json: async () => doc }; };
  const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; }, A = new Save(shelf()), B = new Save(shelf()), a = new Cloud(A, undefined, { store: shelf(), net }), b = new Cloud(B, undefined, { store: shelf(), net });
  assert.equal(readKey(showKey(newKey())).length, 24); A.slot.walked = 500; assert.ok(await a.on()); const got = await b.pull(a.key); B.import(got.data); b.took(got); assert.equal(B.slot.walked, 500); B.slot.walked = 900; assert.ok(await b.push()); A.slot.walked = 600; assert.equal(await a.push(), false); assert.equal(a.state, 'newer'); assert.ok(await a.push(true)); down = true; A.slot.walked = 700; assert.equal(await a.push(), false); assert.equal(a.state, 'off'); down = false; assert.ok(await a.push()); assert.equal(await b.pull(newKey()), null);
});
test('accounts: a taken name, a wrong password, and choosing between two saves', async () => {
  const docs = new Map(); let n = 0; const net = async (url, o) => { const u = new URL(url), k = u.pathname.split('/').pop(), d = docs.get(k), q = u.searchParams, bad = (status) => ({ ok: false, status }); assert.match(k, /^[A-HJ-KMNP-Z2-9]{24}$/); if (o.method !== 'PATCH') return d ? { ok: true, json: async () => d } : bad(404); if (q.get('currentDocument.exists') === 'false' && d) return bad(409); const doc = { ...JSON.parse(o.body), updateTime: `t${++n}` }; assert.ok(!/ana|hunter/i.test(url + o.body)); docs.set(k, doc); return { ok: true, json: async () => doc }; };
  const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; }, A = new Save(shelf()), B = new Save(shelf()), store = shelf(), a = new Cloud(A, undefined, { store, net }), b = new Cloud(B, undefined, { store: shelf(), net });
  A.slot.walked = 500; assert.equal(await a.signUp('Ana', 'hunter-22'), ''); assert.equal(new Cloud(A, undefined, { store, net }).user, 'Ana', 'stays logged in'); assert.match(await b.signUp('ana', 'other-pass'), /taken/); assert.equal((await b.logIn('ana', 'wrong-pass', true)).error, 'Wrong password'); assert.match((await b.logIn('zed', 'hunter-22', true)).error, /no account/);
  const r = await b.logIn('ANA', 'hunter-22', true); B.import(r.got.data); b.took(r.got); assert.equal(B.slot.walked, 500); b.off(); B.slot.walked = 9; assert.ok((await b.logIn('ana', 'hunter-22', false)).choose); assert.equal(await b.push(), false, 'nothing is written before the player chooses'); assert.ok(await b.push(true));
});
