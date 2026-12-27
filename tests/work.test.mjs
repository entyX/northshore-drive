// The real work of every job, played by a bot that does what a careful person would do, by an idle one and by a wild one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS } from '../src/career.js';
import { WORK, KITS, workFor, rankOf } from '../src/work/kits.js';
import { move } from './careful.mjs';
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const careful = (s) => { const m = move(s, s.constructor.name); if (!m) return; if (m[0] !== 'up') s.act(m[1], 'down'); if (m[0] !== 'down') s.act(m[1], 'up'); };
const run = (s, play, every = 0.35) => { let t = 0, next = 0; for (; t < 400 && !s.over; t += 0.05) { if (t >= next || s.hold) { play?.(s); next = t + every; } s.update(0.05); s.things(); s.tickets(); s.panel(); s.hint(); } return t; };
const each = (f) => { for (const [job, l] of Object.entries(WORK)) l.forEach((kit, i) => { for (const from of [0, 20]) f(job, kit, from - (from % l.length) + i); }); };

test('every shift job has real work to do', () => { for (const j of JOBS) if (j.kind === 'shift') assert.ok(WORK[j.id]?.every((k) => KITS[k]), j.id); assert.deepEqual([0, 2, 6, 14].map(rankOf), [0, 1, 2, 3]); });
if (process.env.SHOW) each((job, kit, n) => { const s = workFor(job, n, { rnd: seeded(3) }), t = run(s, careful); console.log(kit, n, s.score.toFixed(2), t.toFixed(0), 's of', s.limit); });
test('a careful worker does nearly everything right, from the first shift to the busiest', () => each((job, kit, n) => { for (const seed of [3, 11, 58]) { const s = workFor(job, n, { rnd: seeded(seed) }), t = run(s, careful); assert.ok(s.score > 0.86, `${kit} after ${n} shifts scores ${s.score.toFixed(2)} [${s.marks.map((m) => m.toFixed(1))}]`); assert.ok(t > 6 && t < 200, `${kit} takes ${t.toFixed(0)} s`); } }));
test('someone who does nothing scores nothing, and the shift still ends', () => each((job, kit, n) => { const s = workFor(job, n, { rnd: seeded(5) }), t = run(s); assert.equal(s.score, 0, kit); assert.ok(s.over && t < 200, kit); }));
test('clicking at random gets nobody far', () => each((job, kit, n) => { let sum = 0; for (let k = 1; k <= 6; k++) { const r = seeded(k * 77), s = workFor(job, n, { rnd: seeded(k) }); run(s, () => { const l = [...s.things().filter((q) => q.use), ...(s.panel()?.buttons || [])]; if (l.length) { const id = l[Math.floor(r() * l.length)].id; s.act(id, 'down'); if (r() < 0.6) s.act(id, 'up'); } }); sum += s.score / 6; } assert.ok(sum < 0.5, `${kit} gives ${sum.toFixed(2)}`); }));
test('the same seed gives the same work', () => each((job, kit, n) => { const go = () => { const s = workFor(job, n, { rnd: seeded(21) }); run(s, careful); return s.marks.join(); }; assert.equal(go(), go(), kit); }));
test('things on the bench always have their own id and a place', () => each((job, kit, n) => { const s = workFor(job, n, { rnd: seeded(8) }); run(s, () => { const l = s.things(), ids = new Set(l.map((q) => q.id)); assert.equal(ids.size, l.length, `${kit}: ${l.map((q) => q.id).filter((q, i, a) => a.indexOf(q) !== i)}`); for (const q of l) assert.ok([q.x, q.y, q.z].every(Number.isFinite), `${kit} ${q.id}`); careful(s); }); }));
