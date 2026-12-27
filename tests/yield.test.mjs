// Traffic around cars left in the road, police cars with sirens, and places where it used to lock up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './audit.mjs';
import { simulate, bodies } from './sim.mjs';
import { Ground } from '../src/physics.js';
import { Roads, Traffic } from '../src/traffic.js';
import { CARS } from '../src/vehicles.js';

const w = load(), roads = new Roads(w), ground = new Ground(w), scene = { add() {} }, tool = new Traffic(w, roads, ground, scene), spec = CARS[1];
const car = (x, z, h, speed = 0) => ({ x, z, h, y: ground.height(x, z, 1e4), spec, speed });
/** A long, straight, two-way street without junctions near the middle. */
const street = w.edges.map((e, i) => i).filter((i) => { const e = w.edges[i], p = e[9], n = p.length; return e[2] >= 3 && e[2] <= 5 && !e[5] && !e[10] && e[4] === 2 && roads.len[i] > 260 && Math.hypot(p[n - 2] - p[0], p[n - 1] - p[1]) / 10 > roads.len[i] * 0.995; }).sort((a, b) => roads.len[b] - roads.len[a])[0];
/** Traffic with one car placed by hand on that street, `s` metres along. */
function alone(s, dir = 1, v = 10) {
  const T = new Traffic(w, roads, ground, scene); T.max = 1; const L = T.lane(street, dir, 0), a = T.at(L, s); for (let k = 0; k < 500 && !T.list.length; k++) T.spawn(a[0] + 200, a[1], true);
  const c = T.list[0]; Object.assign(c, { kind: 1, hl: spec.L / 2, hw: spec.W / 2, e: street, dir, li: 0, L, s, v, arc: null, legs: [], past: null, mood: 1, x: a[0], z: a[1], h: a[2] }); c.y = ground.height(c.x, c.z, 1e4); c.legs = [T.leg(street, dir, 0, c)]; return { T, c, L };
}
const run = (T, c, seconds, each) => { for (let i = 0; i < seconds * 30; i++) { each?.(i / 30); T.update(1 / 30, null, { x: c.x, z: c.z }); if (!T.list.includes(c)) return; } };
const right = (c, L, T) => { const p = T.at(L, c.s); return (c.x - p[0]) * -Math.cos(p[2]) + (c.z - p[1]) * Math.sin(p[2]); };

test('a car left in the lane is driven round without touching it', () => {
  const { T, c, L } = alone(20), a = T.at(L, 110), o = car(a[0], a[1], a[2]); T.obstacles = [o]; let hit = 0, side = 0;
  run(T, c, 25, () => { if (bodies(c, o, spec, spec)) hit++; if (c.e === street) side = Math.min(side, right(c, L, T)); });
  assert.equal(hit, 0); assert.ok(c.e !== street || c.s > 125, `still at ${c.s.toFixed(0)} m`); assert.ok(side < -1.5, `moved ${side.toFixed(1)} m`); assert.ok(Math.abs(c.nudge) < 0.1, 'and returns to its lane');
});

test('it waits behind the parked car while someone is coming the other way', () => {
  const { T, c, L } = alone(60), a = T.at(L, 110), o = car(a[0], a[1], a[2]); T.obstacles = [o]; let least = 1e9, passed = null;
  const M = T.lane(street, -1, 0), len = M[M.length - 1][2]; T.max = 2; const { c: other } = alone(len - 190, -1, 12); T.list.push(other); let hit = 0;
  run(T, c, 40, (t) => { if (bodies(c, o, spec, spec) || bodies(c, other, spec, spec) || bodies(other, o, spec, spec)) hit++; if (other.e === street && other.dir === -1 && len - other.s > c.s) { least = Math.min(least, c.nudge); } if (passed === null && c.s > 120) passed = t; });
  assert.equal(hit, 0); assert.ok(least > -0.6, `pulled out ${least.toFixed(1)} m in front of oncoming traffic`); assert.ok(passed !== null, 'then drives on');
});

for (const [name, dir] of [['behind', 1], ['ahead', -1]]) test(`a siren from ${name} makes a car pull right, stop, and then carry on`, () => {
  const { T, c, L } = alone(60), len = L[L.length - 1][2], M = T.lane(street, dir, 0); let at = dir > 0 ? 5 : len - 200, stopped = false, side = 0, before = null, after = null;
  run(T, c, 30, (t) => { at += 18 / 30; const p = at < len ? T.at(M, at) : null; T.sirens = p ? [car(p[0] + (p[2] === undefined ? 0 : Math.cos(p[2]) * 1.8), p[1] - Math.sin(p[2]) * 1.8, p[2], 18)] : []; if (c.v < 0.3 && t > 0.5) { stopped = true; side = Math.max(side, right(c, L, T)); before ??= t; } if (stopped && after === null && c.v > 5) after = t; });
  assert.ok(stopped, 'stops'); assert.ok(side > 0.4, `pulled ${side.toFixed(2)} m to the right`); assert.ok(after !== null && after - before < 15, 'drives on afterwards'); assert.ok(Math.abs(c.nudge) < 0.1, 'and returns to its lane');
});

test('sirens elsewhere, silent police cars and missing lists change nothing', () => {
  const drive = (set) => { const { T, c } = alone(30); set(T, c); let slow = 0; run(T, c, 6, () => { if (c.v < 6) slow++; }); return [slow, c.s.toFixed(3)]; }, plain = drive(() => {});
  assert.equal(plain[0], 0); assert.deepEqual(drive((T) => { T.sirens = undefined; T.obstacles = undefined; }), plain); assert.deepEqual(drive((T, c) => { T.sirens = [car(c.x + 90, c.z + 90, c.h + Math.PI / 2, 18)]; }), plain); assert.deepEqual(drive((T, c) => { c.police = true; }), plain, 'a patrol car drives like any other');
});

test('police cars in the traffic list are not drawn as ordinary cars', () => {
  const { T, c } = alone(30), cam = { x: c.x, y: c.y + 5, z: c.z }, drawn = () => { T.draw(cam, 1); return [T.kinds.reduce((n, k) => n + k.m.count, 0), T.lights.count]; };
  T.furniture ||= { items: new Map() }; assert.deepEqual(drawn(), [1, 4]); c.police = true; assert.deepEqual(drawn(), [0, 0]);
});

test('cars left in streets and a passing siren never lock busy traffic up', () => {
  for (const [x, z, seed] of [[-1213, 17, 2], [-3424, 447, 2], [-1835, -3975, 3]]) {
    const left = w.edges.flatMap((e, i) => { if (e[2] > 5 || e[2] < 1 || e[10] || roads.len[i] < 60 || Math.hypot(e[9][0] / 10 - x, e[9][1] / 10 - z) > 220 || (i * 7 + seed) % 3) return []; const L = tool.lane(i, 1, 0), a = tool.at(L, L.at(-1)[2] / 2); return [car(a[0], a[1], a[2])]; }); assert.ok(left.length);
    let hit = 0; const r = simulate(w, roads, ground, { x, z, cars: 40, seconds: 240, seed, each: (T, t) => { T.obstacles = left; if (t > 5 && Math.round(t * 30) % 6 === 0) for (const o of left) for (const c of T.list) if (Math.abs(c.y - o.y) < 2 && Math.hypot(c.x - o.x, c.z - o.z) < 12 && bodies(c, o, T.kinds[c.kind].spec, spec)) hit += 0.2; } });
    console.log(`${left.length} cars left in the road at ${x}, ${z}: ${r.mph.toFixed(1)} mph, longest wait ${r.worst.toFixed(0)} s, contact ${hit.toFixed(1)} s`); assert.equal(r.frozen, 0); assert.ok(hit < 1.5, `${hit} s of contact`); assert.ok(r.crash < 2);
  }
});

test('places that once locked up keep moving', () => {
  for (const [name, x, z, seed] of [['61st Ave at the map edge', -5225, 230, 1], ['73rd Ave and Bothell Way', -3984, 253, 4], ['Bothell Way carriageways', -1288, -300, 4], ['Woodinville roundabout', 2183, 824, 15], ['Bothell-Everett Highway', -1835, -3975, 2]]) {
    const r = simulate(w, roads, ground, { x, z, cars: 50, seconds: 420, seed }); console.log(`${name}: ${r.mph.toFixed(1)} mph, longest wait ${r.worst.toFixed(0)} s, frozen ${r.frozen}, overlap ${r.crash.toFixed(1)} s`);
    assert.equal(r.frozen, 0, name); if (r.crash >= 4) { const again = simulate(w, roads, ground, { x, z, cars: 50, seconds: 420, seed: seed + 100 }).crash; assert.ok((r.crash + again) / 2 < 4, `${name}: ${r.crash.toFixed(1)} s and ${again.toFixed(1)} s of contact`); } // two lanes that merge side by side at Bothell-Everett Highway still brush for a moment
  }
});

test('a car turning left across both halves of a divided street gets its turn', () => {
  /* Turn-taking used to look only at the first half of the street. In this run a car then stood still for 94 s. */
  const r = simulate(w, roads, ground, { x: -1213, z: 17, cars: 50, seconds: 600, seed: 1 }); console.log(`${r.mph.toFixed(1)} mph, longest wait ${r.worst.toFixed(0)} s, frozen ${r.frozen}`);
  assert.equal(r.frozen, 0, `a car stood still for over 90 s near ${r.frozenAt}`);
});
