// The real work of every job, played by a bot that does what a careful person would do, by an idle one and by a wild one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { JOBS, jobOf, closed, finish, seat, newCareer, cleanCareer, worked } from '../src/career.js';
import { TRADES, openings } from '../src/work/trades.js';
import { WORK, KITS, rankOf } from '../src/work/kits.js';
import { move } from './careful.mjs';
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const careful = (s) => { const m = move(s, s.constructor.name); if (!m) return; if (m[0] === 'rub') { s.act(m[1], 'down'); for (let i = 0; i < 7; i++) s.act(m[1], 'rub', 0.05); s.act(m[1], 'up'); return; } if (m[0] !== 'up') s.act(m[1], 'down'); if (m[0] !== 'down') s.act(m[1], 'up'); };
const run = (s, play, every = 0.35) => { let t = 0, next = 0; for (; t < 400 && !s.over; t += 0.05) { if (t >= next || (s.hold ?? null) !== null) { play?.(s); next = t + every; } s.update(0.05); s.things(); s.tickets(); s.panel(); s.hint(); } return t; };
/** Every kind of work once as a beginner and once as an old hand. */
const each = (f) => { for (const [kit, cfg] of Object.entries(KITS)) for (const rank of [0, 3]) f((o) => new cfg.station(cfg, { rank: Math.max(cfg.least || 0, rank), ...o }), kit, rank); };

test('every shift job has real work to do', () => { for (const j of JOBS) if (j.kind === 'shift') assert.ok(WORK[j.id]?.every((k) => KITS[k]), j.id); assert.deepEqual([0, 2, 6, 14].map(rankOf), [0, 1, 2, 3]); });
if (process.env.SHOW) each((make, kit, n) => { const s = make({ rnd: seeded(3) }), t = run(s, careful); console.log(kit, n, s.score.toFixed(2), t.toFixed(0), 's of', s.limit); });
test('a careful worker does nearly everything right, from the first shift to the busiest', () => each((make, kit, n) => { for (const seed of [3, 11, 58]) { const s = make({ rnd: seeded(seed) }), t = run(s, careful); assert.ok(s.score > 0.86, `${kit} at rank ${n} scores ${s.score.toFixed(2)} [${s.marks.map((m) => m.toFixed(1))}]`); assert.ok(t > 6 && t < 200, `${kit} takes ${t.toFixed(0)} s`); } }));
test('someone who does nothing scores nothing, and the shift still ends', () => each((make, kit, n) => { const s = make({ rnd: seeded(5) }), t = run(s); assert.equal(s.score, 0, kit); assert.ok(s.over && t < 200, kit); }));
test('clicking at random gets nobody far', () => each((make, kit, n) => { let sum = 0; for (let k = 1; k <= 6; k++) { const r = seeded(k * 77), s = make({ rnd: seeded(k) }); run(s, () => { const l = [...s.things().filter((q) => q.use), ...(s.panel()?.buttons || [])]; if (l.length) { const id = l[Math.floor(r() * l.length)].id; s.act(id, 'down'); if (r() < 0.6) s.act(id, 'up'); } }); sum += s.score / 6; } assert.ok(sum < 0.5, `${kit} gives ${sum.toFixed(2)}`); }));
test('the same seed gives the same work', () => each((make, kit, n) => { const go = () => { const s = make({ rnd: seeded(21) }); run(s, careful); return s.marks.join(); }; assert.equal(go(), go(), kit); }));
test('things on the bench always have their own id and a place', () => each((make, kit, n) => { const s = make({ rnd: seeded(8) }); run(s, () => { const l = s.things(), ids = new Set(l.map((q) => q.id)); assert.equal(ids.size, l.length, `${kit}: ${l.map((q) => q.id).filter((q, i, a) => a.indexOf(q) !== i)}`); for (const q of l) assert.ok([q.x, q.y, q.z].every(Number.isFinite), `${kit} ${q.id}`); careful(s); }); }));
test('real places all over the map offer work, and every trade has somewhere to do it', () => {
  const { pois } = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/world.json.gz', import.meta.url)))), l = openings(pois, new Set(JOBS.map((j) => j.place))); assert.ok(l.length > 250, `${l.length} places`); for (const t of TRADES) assert.ok(l.some((p) => p.job.id === t.id), `nobody offers ${t.id}`); for (const p of l) { assert.ok(KITS[p.job.kits[0]]); assert.equal(p.job.place, p.name); }
  const at = (n) => l.find((p) => p.name === n)?.job.id; assert.equal(at('Starbucks'), 't-barista'); assert.equal(at('Midas Auto Service Experts'), 't-mechanic'); assert.equal(at('Safeway'), 't-cashier'); assert.equal(at('Bothell Library'), 't-page'); assert.equal(at('Thermo Fisher Scientific'), 't-lab'); assert.equal(at('Gold Brew'), undefined);
});
test('a trade learned at one place counts at the next, and hours run out place by place', () => {
  const c = newCareer(), a = { ...jobOf('t-barista'), place: 'Starbucks' }, b = { ...a, place: 'Woods Coffee' }; finish(c, a, 50); finish(c, a, 50); assert.equal(c.jobs['t-barista'], 2); assert.equal(worked(c), 2); assert.match(closed(c, a, 0), /hours/); assert.equal(closed(c, b, 0), ''); assert.equal(seat(b), 't-barista@Woods Coffee'); const k = cleanCareer(JSON.parse(JSON.stringify(c))); assert.deepEqual([k.jobs, k.last], [c.jobs, c.last]);
});
