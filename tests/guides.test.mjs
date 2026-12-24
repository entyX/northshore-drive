// Freeway guide signs: where they stand and what they say.
import test from 'node:test'; import assert from 'node:assert/strict';
import { w, roads } from './city.mjs'; import { Ground, CarSim } from '../src/physics.js'; import { CARS } from '../src/vehicles.js'; import { terrain } from '../src/data.js'; import { GUIDE, CLEAR, panelSize } from '../src/guide-signs.js';
const G = w.guides.map(([x, z, h, kind, arm, y, panels], id) => ({ id, x: x / 10, z: z / 10, h: h / 100, kind, arm: arm / 10, y: y / 100, panels })), ground = new Ground(w);
const segs = []; w.edges.forEach((e, i) => { if (e[2] > 9) return; const p = e[9]; for (let k = 2; k < p.length; k += 2) segs.push([p[k - 2] / 10, p[k - 1] / 10, p[k] / 10, p[k + 1] / 10, e[6] / 10, i, e[10] ? (e[10][k / 2 - 1] + e[10][k / 2]) / 200 : null]); });
/** Roads near a point: [metres from the lane edge, heading, edge, deck height or null]. */
const near = (x, z, r) => segs.flatMap(([ax, az, bx, bz, hw, e, deck]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - hw; return d < r ? [[d, Math.atan2(dx, dz), e, deck]] : []; });
const across = (g, l) => [g.x + Math.cos(g.h) * l, g.z - Math.sin(g.h) * l], width = (g) => g.panels.reduce((s, p) => s + panelSize(p, g.kind).w + 0.25, -0.25);
test('freeways have their exits signed, and every sign has something to say', () => {
  const n = (k) => G.filter((g) => g.kind === k).length; console.log('overhead', n(0), 'at ramps', n(1), 'route shields', n(2), 'gores', n(3)); assert.ok(n(0) >= 40 && n(1) >= 10 && n(2) >= 40 && n(3) >= 5);
  for (const g of G) for (const [exit, routes, places, note, arrow] of g.panels) { assert.ok(exit || routes.length || places.length, `sign ${g.id} is empty`); assert.ok(routes.every((r) => /^(I|SR|US)$/.test(r[0]) && /^\d+$/.test(r[1]) && /^(NORTH|SOUTH|EAST|WEST|)$/.test(r[2]))); for (const p of places) assert.ok(p.length < 22 && !/Northeast|Southeast|;|none|wille/.test(p), p); assert.ok([-1, 0, 1].includes(arrow) && /^(|1\/[24] MILE)$/.test(note)); }
  for (const exit of ['22', '23', '23A', '23B', '24', '26']) assert.ok(G.some((g) => g.kind === 0 && g.panels.some((p) => p[0] === exit)), `exit ${exit}`);
});
test('no leg of a guide sign stands in a lane, and panels hang over the road they are for', () => {
  for (const g of G) {
    const legs = g.kind === GUIDE.SIDE ? [-0.3, 0.3].map((k) => k * width(g)) : [0]; for (const l of legs) { const [x, z] = across(g, l), y = terrain(w, x, z); for (const [d, , , deck] of near(x, z, 0.6)) if (deck === null || Math.abs(deck - y) < 4) assert.fail(`sign ${g.id} at ${x.toFixed(0)},${z.toFixed(0)} is ${d.toFixed(2)} m from a lane`); }
    if (g.kind !== GUIDE.OVERHEAD) continue; const [x, z] = across(g, g.arm), own = near(x, z, 0).filter((r) => Math.cos(r[1] - g.h) > 0.95); assert.ok(own.length, `sign ${g.id} at ${x.toFixed(0)},${z.toFixed(0)} is not over a road going its way`); assert.ok(g.y + CLEAR.over - ground.height(x, z, g.y + 1) > 5, `sign ${g.id} hangs too low`);
  }
});
test('nothing crosses the road right at a sign: no panel cuts through a bridge', () => { for (const g of G) if (g.kind === 0) { const [x, z] = across(g, g.arm); for (const [, , , deck] of near(x, z, 3)) if (deck !== null && deck > g.y + 2 && deck < g.y + 12) assert.fail(`sign ${g.id} at ${x.toFixed(0)},${z.toFixed(0)}`); } });
test('route shields name the direction the road really runs', () => { for (const g of G) if (g.kind === GUIDE.ROUTE) { const [, , way] = g.panels[0][1][0], v = { NORTH: -Math.cos(g.h), SOUTH: Math.cos(g.h), EAST: Math.sin(g.h), WEST: -Math.sin(g.h) }[way]; assert.ok(v > 0.4, `${way} at ${g.x},${g.z}`); } });
test('a gantry post stops a car, a shield snaps off', () => {
  const hit = (kind, v) => { for (const g of G) { if (g.kind !== kind) continue; ground.furniture.reset(); const s = new CarSim(ground), sx = Math.sin(g.h), sz = Math.cos(g.h), y = ground.height(g.x, g.z, g.y + 1); let clear = true; for (let d = -4; d < 9; d++) { const x = g.x - sx * d, z = g.z - sz * d; if (ground.hit(x, z, 1.3, y) || Math.abs(ground.height(x, z, y) - y) > 0.5) clear = false; } if (!clear) continue; s.spec = CARS[1]; s.place(g.x - sx * 7, g.z - sz * 7, g.h, y); s.vf = v; let bump = 0; for (let i = 0; i < 90; i++) { s.step(1 / 60, { throttle: 0, brake: 0, steer: 0, hand: false }); bump ||= s.impact; } if (!bump) continue; return { past: (s.x - g.x) * sx + (s.z - g.z) * sz, v: s.vf }; } throw new Error('no clear sign'); };
  const post = hit(GUIDE.OVERHEAD, 14), shield = hit(GUIDE.ROUTE, 14); console.log(post, shield); assert.ok(post.past < 2.5 && Math.abs(post.v) < 9, 'drove through the gantry'); assert.ok(shield.past > 3 && shield.v > 8, 'the shield stopped the car'); ground.furniture.reset();
});
