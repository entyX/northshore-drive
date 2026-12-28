import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { w, roads, random } from './city.mjs'; import { Ground } from '../src/physics.js'; import { Traffic } from '../src/traffic.js'; import { People, CROWD } from '../src/people.js'; import { terrain } from '../src/data.js'; import { spread } from '../src/labels.js';
const ground = new Ground(w), life = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/life.json.gz', import.meta.url))));
/** A stretch of time with people, traffic and, if given, a player's car driven by `drive`. */
function run({ x, z, seconds = 120, time = 'day', seed = 5, cars = 40, max = CROWD.high, drive, each }) {
  const real = Math.random; Math.random = random(seed); try {
    const P = new People({ w, ground, roads, life, random: random(seed) }), T = new Traffic(w, roads, ground, { add() {} }); T.max = cars; P.max = max; P.time = time; const eye = { x, z, h: 0 }, dt = 1 / 30;
    for (let i = 0; i < seconds * 30; i++) { eye.h += dt * 0.2; T.walkers = P.walkers; T.update(dt, null, eye); const own = drive?.(i * dt, P); P.update(dt, { eye, cars: [...T.list.map((c) => ({ sim: c, spec: T.kinds[c.kind].spec })), ...(own ? [{ sim: own, spec: own.spec, own: true }] : [])], t: T.t, first: i === 0 }); each?.(P, T, i * dt, own); }
    return { P, T };
  } finally { Math.random = real; }
}
const apart = (p, c, S) => { const s = Math.sin(c.h), q = Math.cos(c.h), dx = p.x - c.x, dz = p.z - c.z; return Math.abs(dx * s + dz * q) < S.L / 2 && Math.abs(dx * q - dz * s) < S.W / 2 && Math.abs(p.y - c.y) < 2; };

test('campus and downtown have people, and none of them is inside a wall, a car or the ground', () => {
  for (const [name, x, z] of [['campus', 20, 60], ['Main Street', -1094, -60], ['Bothell Landing', -1150, 230]]) {
    let most = 0, walls = 0, cars = 0, n = 0, sunk = 0, walked = 0; run({ x, z, each: (P, T, t) => { if (Math.round(t * 30) % 15) return; most = Math.max(most, P.list.length); for (const p of P.list) { n++; walked += p.v; if (p.kind !== 'sit' && ground.hit(p.x, p.z, 0.05, p.y) && !p.I?.bridge) walls++; if (Math.abs(p.y - ground.height(p.x, p.z, p.y)) > 0.7) sunk++; for (const c of T.list) if (apart(p, c, T.kinds[c.kind].spec)) cars++; } } });
    console.log(name.padEnd(16), `up to ${most} people, average ${(walked / n).toFixed(2)} m/s, in walls ${((walls / n) * 100).toFixed(2)}%, in cars ${cars}, off the ground ${sunk}`);
    assert.ok(most >= 20, `${name}: only ${most} people`); assert.ok(walls / n < 0.01, `${name}: ${walls} of ${n} in walls`); assert.equal(cars, 0, `${name}: people inside cars`); assert.ok(sunk / n < 0.01, `${name}: ${sunk} off the ground`);
  }
});
test('nobody can be driven into, on a path or a crossing', () => {
  const S = { L: 4.9, W: 1.84 }; let touched = 0, slowed = 0, near = 0; run({ x: 20, z: 60, cars: 0, seconds: 60, drive: (t, P) => { // a car that always steers for the closest person
    const c = (run.car ||= { x: 20, z: 60, y: terrain(w, 20, 60), h: 0, vf: 14, vl: 0, r: 0, spec: S }); let b = null, bd = 1e9; for (const p of P.list) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; b = p; } } if (b) { const to = Math.atan2(b.x - c.x, b.z - c.z), turn = Math.atan2(Math.sin(to - c.h), Math.cos(to - c.h)); c.r = Math.max(-1.2, Math.min(1.2, turn * 3)); c.h += c.r / 30; } if (bd < 6) near++; if (c.vf < 13) slowed++; c.vf = Math.min(14, c.vf + 0.15); c.x += (Math.sin(c.h) * c.vf) / 30; c.z += (Math.cos(c.h) * c.vf) / 30; c.y = terrain(w, c.x, c.z); return c; }, each: (P, T, t, c) => { for (const p of P.list) if (apart(p, c, S)) touched++; } });
  assert.ok(near > 50, `the car came close ${near} times`); assert.ok(slowed > 0, 'the car never slowed'); assert.equal(touched, 0, `${touched} contacts`);
});
test('the streets are nearly empty at night, and place names never cover each other', () => {
  const day = run({ x: 20, z: 60, cars: 0, seconds: 5 }).P.list.length, night = run({ x: 20, z: 60, cars: 0, seconds: 5, time: 'night' }).P.list.length; assert.ok(night < day * 0.4, `${night} at night, ${day} by day`);
  const kept = spread([[1, 100, 100, 120], [2, 150, 110, 120], [3, 400, 100, 120], [4, 100, 160, 80]]); assert.deepEqual(kept.map((k) => k[0]), [1, 3, 4]);
});
test('drivers stop for people on the road and let those waiting at a crossing go', () => {
  let dodged = 0, crossed = 0, waits = 0, stuck = 0, frozen = 0; for (const [x, z, seed] of [[-1094, -60, 5], [-1094, -60, 9], [20, 60, 5]]) {
    const on = new Set(), was = new Map(); run({ x, z, seed, seconds: 150, each: (P, T, t) => {
      for (const p of P.list) { if (p.flee > 0 && !(was.get(p) > 0)) dodged++; was.set(p, p.flee); if (p.cross && P.onRoad(p)) { if (!on.has(p)) { on.add(p); crossed++; } } else on.delete(p); if (p.ask && p.ask.light === null) { waits += 1 / 30; stuck = Math.max(stuck, p.wait); } }
      if (t > 149.9) for (const c of T.list) if (c.wait > 90) frozen++; /* longer than any red light */ } });
  }
  console.log(`${crossed} crossings, ${dodged} times someone had to jump aside, ${(waits / crossed).toFixed(1)} s waited per crossing, longest ${stuck.toFixed(0)} s, cars stuck ${frozen}`);
  assert.ok(crossed > 30, `only ${crossed} crossings`); assert.ok(dodged <= crossed * 0.08, `${dodged} people had to jump aside`); assert.ok(waits / crossed < 3, `${(waits / crossed).toFixed(1)} s waited`); assert.equal(frozen, 0, `${frozen} cars stuck`);
});
