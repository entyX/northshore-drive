/** Two players at one counter: what the helper sees is what is there, presses arrive, and each has their own hands. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { KITS } from '../src/work/kits.js';
import { Joiner, Mirror, cut, picture, tame } from '../src/work/shared.js';
import { Room } from '../src/net.js';
const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;

test('every kind of work can be shared', () => {
  for (const [k, kit] of Object.entries(KITS)) {
    const s = new kit.station(kit, { rnd: seeded(77), rank: 1 }), rnd = seeded(5), J = new Joiner(), goal = s.goal; s.heard = []; s.join(3, '1.2.3'); let M = null, q = 0, sent = 0; const kinds = new Set(s.things().map((t) => t.kind));
    for (let f = 0; f < 700 && !s.over; f++) { s.update(0.1); for (const t of s.things()) kinds.add(t.kind); let o = null; for (const c of cut(picture(s, 3, 'me!', s.heard.splice(0))).reverse()) { assert.ok(JSON.stringify(c).length < 16000 * 1.3); o = J.add({ q, ...c }) || o; } q++; assert.ok(o, k); M ? M.take(o) : (M = new Mirror(o, (id, phase, at) => { sent++; s.press(id, phase, at, 3); }, kinds)); M.update(0.1);
      assert.equal(M.things().length, s.things().length, `${k}: the helper sees everything`); assert.equal(M.goal, s.goal); const l = M.things().filter((t) => t.use); if (l.length) { const t = l[Math.floor(rnd() * l.length)]; M.act(t.id, 'down'); for (let i = 0; i < 3; i++) M.act(t.id, 'rub', 0.05); M.act(t.id, 'up'); } assert.equal(s.who, 0); }
    assert.ok(sent > 0, k); assert.ok(s.goal >= goal); s.leaves(3); s.update(0.1); s.things();
  }
});
test('each worker holds their own things', () => {
  const kit = Object.values(KITS).find((x) => x.station.name === 'Sort'), s = new kit.station(kit, { rnd: seeded(3) }); s.join(2, ''); for (let i = 0; i < 90; i++) s.update(0.1); const [a, b] = s.belt; s.press(a.id, 'down', 0, 0); s.press(b.id, 'down', 0, 2); assert.equal(s.hand, a); assert.equal(s.as(2, () => s.hand), b);
  const f = Object.values(KITS).find((x) => x.station.name === 'Floor'), w = new f.station(f, { rnd: seeded(3) }); w.join(2, 'x'); assert.equal(w.things().filter((t) => t.id.startsWith('me')).length, 2); w.press('t0', 'down', 0, 2); assert.ok(w.waiters.get(2).go && !w.waiters.get(0).go);
});
test('messages reach the one they are for, and nonsense is tamed', () => {
  const got = [], rooms = [0, 1, 2].map((id) => { const r = new Room({ change() {}, message() {}, job: (m, p) => got.push([id, m.a, p.id]) }); r.id = id; r.isHost = !id; for (const o of [0, 1, 2]) if (o !== id) r.players.set(o, { id: o }); return r; }), wire = (from, to) => ({ c: { open: true, send: (m) => (to ? rooms[to].onJob(m) : rooms[0].passOn({ ...m, id: from })) } });
  rooms[0].links.set(1, wire(0, 1)).set(2, wire(0, 2)); rooms[1].links.set(0, wire(1, 0)); rooms[2].links.set(0, wire(2, 0)); rooms[1].job({ a: 'x' }, 2); rooms[2].job({ a: 'y' }, 0); rooms[1].job({ a: 'z' }); rooms[0].job({ a: 'w' });
  assert.deepEqual(got.sort(), [[0, 'y', 2], [0, 'z', 1], [1, 'w', 0], [2, 'w', 0], [2, 'x', 1], [2, 'z', 1]]); assert.deepEqual(tame({ a: NaN, b: 'x'.repeat(999), c: [1e99], cfg: 1 }), { a: 0, b: 'x'.repeat(240), c: [1e6] }); assert.equal(new Joiner().add({ q: 0, i: 0, n: 1, d: '{bad' }), null);
});
