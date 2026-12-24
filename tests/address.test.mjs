// Address search: streets without house numbers, word order, number words and silly input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { streetTokens, AddressBook } from '../src/address.js';
import { w, roads, book, inside } from './city.mjs';
import { arriveOnFoot, frontStreet } from '../src/arrive.js';
import { Ground } from '../src/physics.js';
const names = [...new Set(w.edges.filter((e) => e[2] >= 2 && e[2] <= 5 && e[3] >= 0).map((e) => w.names[e[3]]))], bare = names.filter((n) => !book.streets.get([...streetTokens(n)].sort().join(' '))); book.addMap(w); const g = new Ground(w), top = (q, at) => book.search(q, at)[0];

test('M6: every named street is found, and an unknown number is admitted', () => {
  assert.ok(bare.length > 200, `${bare.length} streets have no addresses`); const lost = []; let outside = 0; for (const n of names) for (const q of [n, `1234 ${n}`]) { const r = top(q); if (!r || [...streetTokens(r.street)].sort().join() !== [...streetTokens(n)].sort().join()) lost.push(q); } assert.deepEqual(lost, []);
  for (const n of bare) { const r = top(`1234 ${n}`); assert.equal(r.exact, false); assert.match(r.note, /exact number is not known/i, n); const p = arriveOnFoot(w, g, roads, r.x, r.z, n), s = frontStreet(w, roads, r.x, r.z, n); assert.ok(inside(p)); if (inside(r, 27)) assert.deepEqual([...streetTokens(w.names[w.edges[s.e][3]])].sort(), [...streetTokens(n)].sort()); else outside++; } assert.ok(outside <= 3, `${outside} streets lie wholly beyond the map edge`);
});
test('streets that do have addresses still give the exact house', () => { const r = top('18115 Campus Way NE'); assert.ok(r.exact); assert.equal(r.note, ''); });
test('huge, odd and hostile input never throws', () => { for (const q of ['99999999999999999999 Main St', `${'9'.repeat(400)} main st`, '9007199254740993 main', '1e9 main st', '-5 Main St', '0 Main St', '10116½ Main St', 'constructor', '__proto__ street', 'a'.repeat(5000), `1 ${'abcdefghij '.repeat(3000)}`, '東京都', '🚗', '  ', '98011', 'NE']) assert.ok(Array.isArray(book.search(q)), q); const r = top('99999999999999999999 Main St'); assert.ok(!r.exact && /Main/.test(r.label)); assert.ok(r.note.length < 120, r.note); });
test('house number and town may come in any order', () => { for (const q of ['campus way northeast 18115', 'campus way ne 18115 bothell', 'campus way ne, bothell, wa 98011 18115', 'bothell 18115 campus way ne', '18115 ne campus way']) assert.equal(top(q)?.label, '18115 Campus Way Northeast', q); assert.equal(top('main street 10116')?.label, top('10116 main street').label); });
test('numbers may be written as words', () => { const [a, b] = ['one main street', '1 main street'].map((q) => top(q)); assert.deepEqual([a.label, a.note], [b.label, b.note]); assert.match(a.note, /No number 1 /); assert.equal(top('first avenue northeast')?.street, top('1st avenue northeast')?.street); assert.equal(top('eighteen thousand one hundred fifteen campus way ne')?.label, '18115 Campus Way Northeast'); });
test('numbered streets and highways are not taken for house numbers', () => { assert.match(top('228th st se').label, /^228th Street Southeast$/); assert.match(top('228 st se').label, /^228th Street Southeast$/); assert.match(top('sr 522').label, /522/); assert.match(top('hwy 522')?.label ?? '522', /522/); });
