/** The town map: every job has a colour, pins that would overlap join up, and the search finds places by what they offer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, fieldOf, gather, look } from '../src/townmap.js';
import { ALL_JOBS } from '../src/career.js';

test('every job belongs to a field, and no field is empty', () => {
  const used = new Set(ALL_JOBS.map(fieldOf)); for (const f of used) assert.ok(FIELDS[f], f); assert.deepEqual([...used].sort(), Object.keys(FIELDS).sort());
  for (const j of ALL_JOBS) if (fieldOf(j) === 'food') assert.match(`${j.id} ${j.role}`, /cook|barista|caf|crew|kitchen|dish|food|bak|serv|sandwich|pizza|taq|sushi|grill|coffee|burger|ice|juice|wait|chef|boba|noodle|host|lead|scoop|tea|server/i, `${j.id} (${j.role}) is only called food because nothing else claimed it`);
});
test('pins too close to tell apart join, and none is lost', () => {
  let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, l = Array.from({ length: 600 }, (_, i) => ({ x: rnd() * 1500, y: rnd() * 900, i })), g = gather(l, 54);
  assert.equal(new Set(g.flatMap((q) => q.all.map((p) => p.i))).size, 600); assert.ok(g.length < 300);
  for (const a of g) for (const b of g) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 54);
  assert.equal(gather([{ x: 0, y: 0 }, { x: 100, y: 0 }], 54).length, 2);
});
test('the search reads names, jobs and food, nearest first', () => {
  const e = (name, words, d) => ({ name, words, d }), l = [e('Far Cafe', 'barista coffee', 900), e('Near Diner', 'cook coffee pie', 100), e('Coffee Hut', 'barista', 5000)];
  assert.deepEqual(look(l, 'coffee').map((x) => x.name), ['Coffee Hut', 'Near Diner', 'Far Cafe']); assert.deepEqual(look(l, 'cook PIE').map((x) => x.name), ['Near Diner']); assert.deepEqual(look(l, '  '), []);
});
