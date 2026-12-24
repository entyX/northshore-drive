// Cameras on foot and in the menu, plus input devices, without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Cameras } from '../src/camera.js';
import { Pad, A, B, X, RT } from '../src/pad.js';
import { cleanSettings } from '../src/settings.js';
import { cleanPlayer } from '../src/net.js';
import { title, ALL_CARS, specOf } from '../src/cars.js';
import { onPath, arriveByCar } from '../src/arrive.js';
import { w, roads, all, random, game } from './city.mjs';
const G = game(), g = G.ground, dt = 1 / 60;
/** Angle down onto the player, distance, and how far the view is from straight behind. */
const view = (c, W) => { const p = c.cam.position, dx = W.x - p.x, dz = W.z - p.z, flat = Math.hypot(dx, dz); return { down: Math.atan2(p.y - W.y - 1.5, flat) * 57.3, dist: Math.hypot(flat, p.y - W.y - 1.5), turn: Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - W.h), Math.cos(Math.atan2(dx, dz) - W.h))) * 57.3 }; };
const look = (W, n = 90) => { const c = new Cameras(new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100), g); c.reset(W, false); for (let i = 0; i < n; i++) c.walk(dt, W, false, false); return view(c, W); };

test('after getting out the camera is behind the character at a normal angle', () => {
  const P = G.player, F = G.fleet, rnd = random(5), out = []; for (const id of ['wren', 'hauler', 'shuttle']) { const v = F.add(specOf(id), '', 0, 0, 0); for (let n = 0; n < 40; n++) { const a = all[Math.floor(rnd() * all.length)], at = arriveByCar(w, g, roads, a.x, a.z, a.street.name, v.spec.W); P.sit(v); v.sim.place(at.x, at.z, at.h, at.y); if (P.exit()) { P.car = null; P.set('walking'); continue; } for (let i = 0; i < 80 && !P.walking; i++) P.update(dt, { mx: 0, mz: 0 }); out.push(look(P.walker)); } F.remove(v); }
  const bad = out.filter((v) => v.down > 35 || v.dist < 1.6 || v.turn > 75); console.log('getting out', out.length, 'bad views', bad.length); assert.ok(out.length > 100); assert.ok(bad.length <= out.length * 0.03, JSON.stringify(bad.slice(0, 4)));
});
test('the character stays in view while standing at a parked car', () => {
  const out = [], S = w.stalls.filter((s) => s[3]); for (let i = 7; i < S.length && out.length < 120; i += 97) { const s = S[i], c = G.fleet.specAt(s), h = s[2] / 100; for (const d of [1, -1]) { const x = s[0] / 10 + Math.cos(h) * d * (c.W / 2 + 0.5), z = s[1] / 10 - Math.sin(h) * d * (c.W / 2 + 0.5); if (g.hit(x, z, 0.33, g.height(x, z, 1e4))) continue; G.player.walk(x, z, h - (d * Math.PI) / 2); out.push(look(G.player.walker)); break; } }
  const bad = out.filter((v) => v.down > 40 || v.dist < 1.2); console.log('at parked cars', out.length, 'bad views', bad.length); assert.ok(out.length > 60); assert.ok(bad.length <= out.length * 0.05, JSON.stringify(bad.slice(0, 4)));
});
test('the menu view is open: nothing between it and the character', () => {
  for (const [x, z] of [[0, 0], [500, 200], [-900, 300]]) { const p = onPath(w, g, roads, x, z), W = G.player.walker; W.place(p.x, p.z, p.h); const c = new Cameras(new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 100), g); c.frame(W, 4.4); for (let i = 0; i < 600; i++) { c.orbitMenu(dt, W, 4.4); if (i % 60) continue; const q = c.cam.position, dx = q.x - W.x, dy = q.y - W.y - 1.2, dz = q.z - W.z, l = Math.hypot(dx, dy, dz); assert.ok(c.clear(W.x, W.y + 1.2, W.z, dx / l, dy / l, dz / l, l) > l - 0.4, `blocked at ${x}, ${z}`); assert.ok(c.leaves(q.x, q.z) > 3, 'inside a tree'); } }
});
test('gamepad buttons act once per press, and not again after closing a screen', () => {
  const raw = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, p = new Pad(() => [null, raw]), set = (i, v) => { raw.buttons[i] = { pressed: !!v, value: +v }; p.poll(); };
  p.poll(); assert.equal(p.used, false); set(B, 1); assert.ok(p.hit(B) && p.used); p.eat(); assert.ok(!p.hit(B) && !p.down(B)); p.poll(); assert.ok(!p.down(B)); set(B, 0); set(B, 1); assert.ok(p.hit(B)); p.poll(); assert.ok(p.down(B) && !p.hit(B)); set(RT, 0.4); assert.equal(p.value(RT), 0.4); set(X, 1); set(X, 0); assert.ok(p.up(X)); assert.ok(!p.down(A)); const none = new Pad(() => []); none.poll(); assert.ok(!none.on && !none.hit(A) && none.value(RT) === 0);
});
test('stored settings cannot stop the game from starting', () => { const d = cleanSettings(null); for (const v of [5, 'x', [], { time: 'constructor', quality: 'toString', look: '__proto__', start: 99, view: 1e9, mouse: NaN, help: 'max', abs: 'yes', name: 7 }]) assert.deepEqual(cleanSettings(v), d); assert.equal(cleanSettings({ car: 'heron', help: 'off', manual: true }).manual, true); assert.equal(cleanSettings({ car: 'heron' }).car, 'heron'); });
test('a malformed friend never throws', () => { for (const v of [{ toString: 1, valueOf: 1 }, ['a'], 7, null, 'x'.repeat(1e6)]) { const p = cleanPlayer({ name: v, car: v, paint: v }); assert.ok(typeof p.name === 'string' && p.name.length <= 16 && p.name); assert.match(p.paint, /^#[0-9a-f]{6}$/i); } assert.equal(cleanPlayer({ name: ' Ana  B ' }).name, 'Ana B'); });
test('no two cars share a name, and the bus is a City bus', () => { const n = ALL_CARS.map((c) => title(c)); assert.equal(new Set(n).size, n.length); assert.ok(n.includes('2015 Ford Mustang GT') && n.includes('1966 Ford Mustang GT') && n.includes('City bus') && n.includes('Honda Fit EX')); });
