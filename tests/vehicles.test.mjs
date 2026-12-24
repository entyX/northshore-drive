import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CARS, FINISHES, buildCar, setFinish, simpleCar } from '../src/vehicles.js';
import { MORE_CARS } from '../src/fleet.js';
import { plateOf } from '../src/bodies.js';
import { Damage, dent, repair } from '../src/damage.js';
import { CarSim } from '../src/physics.js';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { levelStalls, terrain } from '../src/data.js';

const pad = (hit = () => null) => ({ w: { bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit, decks: new Map() });
const ALL = [...CARS, ...MORE_CARS];
// Shapes other files derive from these: rare cars and patrol cars. They must build too.
const derived = [
  { ...CARS[3], id: 'crestline', L: 5.38, W: 2.06, belt: 1.18, hood: 1.16, deck: 1.2, roof: 1.94, wb: 3.07, g: [-2.55, -2.2, 0.55, 1.2] },
  { ...CARS[2], id: 'osprey', L: 4.57, W: 1.85, sill: 0.16, belt: 0.82, hood: 0.72, deck: 0.92, roof: 1.27, wb: 2.46, r: 0.35, g: [-1.75, -0.6, 0.2, 1.05] },
  { ...CARS[2], id: 'marlow', L: 4.61, W: 1.73, sill: 0.25, belt: 0.92, hood: 0.9, deck: 0.92, roof: 1.3, wb: 2.74, r: 0.33, g: [-1.6, -0.75, 0, 0.7] },
  { ...CARS[3], id: 'police-suv', police: true, roof: 1.77, L: 5.05, W: 2.0, sill: 0.34 }, { ...CARS[1], id: 'police-sedan', police: true, L: 5.04, W: 1.9 }, { ...CARS[1], id: 'unknown-sedan' },
];
const shapes = [...ALL, ...derived], built = new Map(), car = (c, level) => { const k = `${c.id}/${level}`; if (!built.has(k)) built.set(k, buildCar(c, null, level)); return built.get(k); };
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const total = (v) => { let n = 0; v.root.traverse((o) => { if (o.isMesh) n += tris(o.geometry); }); return n; }, calls = (v) => { let n = 0; v.root.traverse((o) => { if (o.isMesh) n++; }); return n; };
const finite = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };

test('every vehicle has all fields and its own id', () => {
  assert.equal(new Set(ALL.map((c) => c.id)).size, ALL.length); assert.ok(ALL.length >= 20, `${ALL.length} vehicles`);
  for (const id of ['wren', 'alder', 'heron', 'cascade', 'hauler', 'shuttle']) assert.ok(CARS.some((c) => c.id === id), `${id} is a key in saves`);
  for (const c of ALL) {
    for (const k of ['id', 'name', 'maker', 'model', 'drivetrain', 'body', 'kind', 'note', 'color', 'source']) assert.ok(typeof c[k] === 'string' && c[k].length, `${c.id}.${k}`);
    for (const k of ['year', 'tier', 'L', 'W', 'sill', 'belt', 'hood', 'deck', 'roof', 'wb', 'r', 'mass', 'power', 'top', 'mu', 'bias', 'gears', 'cgf', 'cg', 'idling', 'stall', 'redline', 'final', 'rratio', 'shift', 'ei', 'idle']) assert.ok(Number.isFinite(c[k]), `${c.id}.${k}`);
    assert.equal(c.ratios.length, c.gears, `${c.id} gears`); assert.equal(c.g.length, 4); assert.ok(c.g[0] <= c.g[1] && c.g[1] < c.g[2] && c.g[2] <= c.g[3], `${c.id} roof stations`); assert.ok(c.tq.every((q, i) => !i || q[0] > c.tq[i - 1][0]), `${c.id} torque curve`); assert.match(c.source, /[Ee]stimate/, `${c.id} says what is estimated`);
  }
  const n = (f) => ALL.filter(f).length; assert.ok(n((c) => c.tier === 1 && !c.bus) >= 6, 'low tier'); assert.ok(n((c) => c.tier === 2 && !c.bus) >= 6, 'middle tier'); assert.ok(n((c) => c.tier === 3) >= 5, 'sports and luxury'); assert.ok(n((c) => c.tier === 4) >= 2, 'rare'); for (const b of ['bus', 'schoolbus', 'van', 'boxtruck']) assert.ok(n((c) => c.body === b), b);
});

test('triangles and draw calls stay inside the limit of each level', () => {
  for (const c of shapes) {
    const near = total(car(c, 1)), far = tris(simpleCar(c)), full = total(car(c, 0));
    assert.ok(full <= 60000 && full > 15000, `${c.id} player ${full}`); assert.ok(near <= 12000, `${c.id} near ${near}`); assert.ok(far < 1500, `${c.id} far ${far}`);
    assert.ok(calls(car(c, 0)) <= 10 && calls(car(c, 1)) <= 10, `${c.id} draws`);
  }
  assert.ok(total(buildCar(derived[3], null)) <= 12000, 'patrol cars take the near level unless told otherwise');
});

test('no broken numbers and no empty triangles', () => {
  for (const c of shapes) for (const [g, what] of [[simpleCar(c), 'far'], ...[0, 1].flatMap((l) => [...car(c, l).body.children, ...car(c, l).wheels.map((w) => w.spin)].map((m) => [m.geometry, `${l} ${m.name}`]))]) {
    const P = g.attributes.position.array, N = g.attributes.normal.array; assert.ok(finite(P) && finite(N) && finite(g.attributes.color.array), `${c.id} ${what}`);
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); assert.ok(Math.abs(l - 1) < 1e-3, `${c.id} ${what} normal ${l}`); }
  }
});

// A closed shape seen from outside shows only front faces. Rays from all round must meet a front face of the painted shell
// or of whatever sits on it first, never the back of a panel.
test('no inside-out panels: rays from outside meet front faces first', () => {
  const ray = new THREE.Raycaster();
  for (const c of shapes) for (const level of [0, 1, 2]) {
    const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), root = new THREE.Group(); if (level === 2) root.add(new THREE.Mesh(simpleCar(c), both)); else for (const m of car(c, level).body.children) root.add(new THREE.Mesh(m.geometry, both)); root.updateMatrixWorld(true);
    let back = 0, hits = 0; const at = [];
    for (const y of [0.3, 0.5, 0.68, 0.85]) for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2 + 0.05, Y = c.sill + (c.roof - c.sill) * (y - 0.12), to = new THREE.Vector3(Math.sin(t) * c.W * 0.1, Y, Math.cos(t) * c.L * 0.3), from = new THREE.Vector3(Math.sin(t) * 9, Y + 0.7, Math.cos(t) * 14);
      ray.set(from, to.clone().sub(from).normalize()); const h = ray.intersectObject(root, true)[0]; if (!h) continue; hits++; if (h.face.normal.dot(ray.ray.direction) > 0.02) { back++; at.push(h.point.toArray().map((v) => +v.toFixed(2)).join(',')); }
    }
    assert.ok(hits > 60, `${c.id} level ${level} only ${hits} rays hit`); assert.ok(back <= 1, `${c.id} level ${level}: ${back} of ${hits} rays met the back of a panel at ${at.slice(0, 4).join(' ')}`);
  }
});

test('wheels stand on the ground, inside the arches and under the body', () => {
  for (const c of shapes) for (const level of [0, 1]) {
    const v = car(c, level); assert.equal(v.wheels.length, 4); assert.deepEqual(v.wheels.map((w) => w.front), [true, true, false, false]); assert.ok(v.wheels[0].steer.position.x > 0 && v.wheels[1].steer.position.x < 0, 'left wheel first');
    const paint = v.body.children.find((m) => m.name === 'paint').geometry.attributes.position.array;
    for (const w of v.wheels) {
      const p = w.steer.position, g = w.spin.geometry; g.computeBoundingBox(); const b = g.boundingBox; assert.ok(Math.abs(p.y + b.min.y) < 0.012, `${c.id} bottom ${p.y + b.min.y}`); assert.equal(Math.abs(p.z), c.wb / 2); assert.ok(Math.abs(p.x) + (p.x > 0 ? b.max.x : -b.min.x) <= c.W / 2 + 0.002, `${c.id} sticks out`);
      if (c.body === 'boxtruck' && !w.front) continue; // stands under the frame, without an arch
      let gap = 9; for (let i = 0; i < paint.length; i += 3) if (paint[i] * p.x > 0 && Math.abs(paint[i]) > Math.abs(p.x) - 0.1 && paint[i + 1] > c.sill) gap = Math.min(gap, Math.hypot(paint[i + 2] - p.z, paint[i + 1] - p.y)); assert.ok(gap > c.r + 0.02, `${c.id} level ${level} arch touches the tyre: ${(gap - c.r).toFixed(3)}`); assert.ok(gap < c.r + 0.14, `${c.id} arch is too wide: ${(gap - c.r).toFixed(3)}`);
    }
  }
});

test('bodies keep the size in their specification', () => {
  for (const c of ALL) { const box = new THREE.Box3(); for (const m of car(c, 0).body.children) if (m.name === 'paint') { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } const s = box.getSize(new THREE.Vector3()); assert.ok(Math.abs(s.z - c.L) < 0.12, `${c.id} length ${s.z}`); assert.ok(Math.abs(box.max.y - c.roof) < 0.1, `${c.id} height ${box.max.y}`); }
});

test('plates carry invented text and no maker name is modelled', () => { for (const c of ALL) assert.match(plateOf(c), /^NSD \d{4}$/); });

test('each new car meets its published 0 to 60 within 10%', () => {
  for (const c of MORE_CARS) {
    const s = new CarSim(pad()), i = { throttle: 1, brake: 0, steer: 0, hand: false }; s.spec = c; let t = 0, start = null; while (s.speed < 26.822 && t < 60) { s.step(1 / 120, i, false); t += 1 / 120; if (start === null && s.z > 0.3048) start = t; }
    const got = t - start; if (c.zero60) assert.ok(Math.abs(got / c.zero60 - 1) < 0.1, `${c.id} ${got.toFixed(2)} s, published ${c.zero60}`); else assert.ok(got > 10 && got < 40, `${c.id} ${got}`);
  }
});

test('finishes change the paint and keep its colour', () => { const v = buildCar({ ...CARS[1], color: '#123456', finish: 'matte' }, null, 1); assert.equal(v.mats.paint.clearcoat, 0); for (const f in FINISHES) { setFinish(v.mats, f); assert.equal(v.mats.paint.roughness, FINISHES[f].roughness); assert.equal(v.mats.paint.color.getHexString(), '123456'); } v.dispose(); });

test('a dent moves nearby panels inwards, spares other cars and can be repaired', () => {
  const a = buildCar(CARS[1], null), b = buildCar(CARS[1], null), get = (v) => v.body.children.find((m) => m.name === 'paint').geometry, before = get(a).attributes.position.array.slice(), p = [0, 0.6, CARS[1].L / 2];
  assert.equal(get(a), get(b), 'shapes are shared until one is hit'); const n = dent(a, p, [0, 0, -1], 0.8); assert.ok(n > 200); const after = get(a).attributes.position.array; let most = 0;
  for (let i = 0; i < after.length; i += 3) { const d = before[i + 2] - after[i + 2]; assert.ok(d >= -1e-6); most = Math.max(most, d); if (Math.hypot(before[i] - p[0], before[i + 1] - p[1], before[i + 2] - p[2]) > 0.95) assert.equal(d, 0); } assert.ok(most > 0.1 && most < 0.27, `${most}`);
  for (let i = 0; i < 20; i++) dent(a, p, [0, 0, -1], 1); const more = get(a).attributes.position.array, nor = get(a).attributes.normal.array; for (let i = 0; i < more.length; i++) assert.ok(Math.abs(more[i] - before[i]) < 0.27); assert.ok(finite(nor)); assert.notEqual(get(a), get(b)); assert.deepEqual(get(b).attributes.position.array, before);
  assert.equal(dent(a, [NaN, 0, 0], [0, 0, 1], 1), 0); assert.equal(dent(a, p, [0, 0, 0], 1), 0); repair(a); assert.equal(get(a), get(b)); a.dispose(); b.dispose();
});

test('driving into a wall dents the front, and scraping the left side dents the left', () => {
  const wall = pad((x, z, r) => (z + r > 30 ? [0, -1, z + r - 30] : null)), vis = buildCar(CARS[1], null, 1), s = new CarSim(wall), D = new Damage(); s.spec = CARS[1]; s.vf = 14; D.update(vis, s); let hit = 0;
  for (let i = 0; i < 400 && !hit; i++) { s.impact = 0; s.step(1 / 60, { throttle: 0, brake: 0, steer: 0, hand: false }, false); hit = D.update(vis, s); } assert.ok(hit > 0.2, `strength ${hit}`); assert.ok(D.level > 0);
  const m = vis.body.children.find((q) => q.name === 'paint'), P = m.geometry.attributes.position.array, O = m.userData.stock.attributes.position.array; let z = 0, n = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 2] - O[i + 2]) > 0.01) { z += O[i + 2]; n++; } assert.ok(n > 20 && z / n > CARS[1].L * 0.3, `dented at ${z / n}`); D.reset(vis); assert.equal(D.level, 0); assert.ok(!m.userData.own);
  const f = { spec: CARS[1], h: 0.7, vf: 5, vl: 0, r: 0, impact: 0 }; D.update(vis, f); f.vl = -6; f.impact = 6; assert.ok(D.update(vis, f) > 0); const Q = m.geometry.attributes.position.array; let x = 0; n = 0; for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i] - O[i]) > 0.005) { x += O[i]; n++; } assert.ok(n > 20 && x / n > 0.5, `dented at x ${x / n}`);
});

test('no parked car stands on a steep bank, and most lots stay as full as before', () => {
  const raw = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), w = JSON.parse(raw('world.json')), H = raw('height.bin'); w.H = new Uint16Array(H.buffer.slice(H.byteOffset, H.byteOffset + H.length));
  const cars = () => w.stalls.filter((s) => s[3]), tilt = (s) => { const x = s[0] / 10, z = s[1] / 10, d = 1.2; return (Math.atan(Math.hypot(terrain(w, x + d, z) - terrain(w, x - d, z), terrain(w, x, z + d) - terrain(w, x, z - d)) / (2 * d)) * 180) / Math.PI; };
  const before = cars().length; levelStalls(w); const after = cars(); assert.ok(after.length > before * 0.97, `${after.length} of ${before} cars left`); const worst = Math.max(...after.map(tilt)); assert.ok(worst < 12, `a car leans ${worst.toFixed(0)} degrees`);
});
