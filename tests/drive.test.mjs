import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Ground, CarSim } from '../src/physics.js';
import { deckHeight } from '../src/data.js';
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const w = Object.assign(JSON.parse(rd('world.json')), { buildings: JSON.parse(rd('buildings.json')), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) });
const g = new Ground(w), src = readFileSync(new URL('../src/vehicles.js', import.meta.url), 'utf8'), CARS = eval(src.slice(src.indexOf('export const CARS = [') + 20, src.indexOf('];', src.indexOf('export const CARS')) + 1));
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, hand: false, ...o }), dt = 1 / 60;
// a flat, empty test pad: same physics, no city
const pad = { w: { ...w, bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() };

test('each vehicle accelerates, brakes and corners believably', () => {
  for (const c of CARS) {
    const s = new CarSim(pad); s.spec = c; let t = 0; while (s.vf < 26.8 && t < 90) { s.step(dt, I({ throttle: 1 })); t += dt; } const v = s.vf, z = s.z; while (s.vf > 0.05) s.step(dt, I({ brake: 1 })); const stop = s.z - z;
    s.reset(); s.vf = 15; let peak = 0; for (let i = 0; i < 240; i++) { s.step(dt, I({ throttle: 0.25, steer: 0.6 })); peak = Math.max(peak, Math.abs(s.vf * s.r) / 9.81); } const beta = Math.abs(Math.atan2(s.vl, s.vf));
    console.log(c.name.padEnd(15), '0-60', t.toFixed(1), 's | stop from', (v * 2.237).toFixed(0), 'mph', stop.toFixed(0), 'm | corner', peak.toFixed(2), 'g | slide', (beta * 57.3).toFixed(0), 'deg');
    assert.ok(t > 2.5 && t < 90 && stop < 65 && peak < 1.35 && beta < 0.5, c.name);
  }
});
test('steering left turns left, letting go straightens out, reverse works', () => {
  const s = new CarSim(pad); s.spec = CARS[0]; s.vf = 12; for (let i = 0; i < 60; i++) s.step(dt, I({ steer: 1, throttle: 0.3 })); assert.ok(s.h > 0.2 && s.x > 0); for (let i = 0; i < 90; i++) s.step(dt, I({ throttle: 0.3 })); assert.ok(Math.abs(s.r) < 0.05, `yaw ${s.r}`); s.reset(); const z = s.z; for (let i = 0; i < 120; i++) s.step(dt, I({ brake: 1 })); assert.ok(s.z < z - 2 && s.vf > -10);
});
test('buildings are solid', () => {
  const b = w.buildings.findIndex((q, i) => q[0] === 2 && !g.pass.has(i) && q[6].length === 8), r = w.buildings[b][6], mx = (r[0] + r[4]) / 20, mz = (r[1] + r[5]) / 20; const s = new CarSim(g); s.spec = CARS[0]; const d = 60; s.place(mx - d, mz, Math.PI / 2); s.vf = 25; for (let i = 0; i < 400; i++) s.step(dt, I({ throttle: 1 })); assert.ok(!g.inside(r, s.x * 10, s.z * 10));
});
test('every street bridge can be driven end to end without falling', () => {
  // extend each deck onto the roads either side and steer along it
  const at = w.nodes.map(() => []); w.edges.forEach((e, i) => { if (e[2] <= 6) { at[e[0]].push(i); at[e[1]].push(i); } }); const fails = []; let n = 0;
  w.edges.forEach((e, ei) => {
    if (!(e[8] & 1) || e[2] > 5) return; const line = []; const push = (i, from) => { const p = w.edges[i][9], pts = []; for (let k = 0; k < p.length; k += 2) pts.push([p[k] / 10, p[k + 1] / 10, w.edges[i][10] ? w.edges[i][10][k / 2] / 100 : null]); if (w.edges[i][0] !== from) pts.reverse(); return pts; };
    const next = (node, self, u) => { let b = null, bd = 0.7; for (const i of at[node]) if (i !== self) { const q = push(i, node), l = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), d = ((q[1][0] - q[0][0]) * u[0] + (q[1][1] - q[0][1]) * u[1]) / l; if (d > bd) { bd = d; b = q; } } return b; };
    const main = push(ei, e[0]), N = main.length, dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, after = next(e[1], ei, dir(main[N - 2], main[N - 1])), before = next(e[0], ei, dir(main[1], main[0])); if (main.some((q) => q[0] < w.bounds[0] + 60 || q[0] > w.bounds[2] - 60 || q[1] < w.bounds[1] + 60 || q[1] > w.bounds[3] - 60)) return; line.push(...(before ? before.slice(0, 4).reverse().slice(0, -1) : []), ...main, ...(after ? after.slice(1, 4) : [])); n++;
    const s = new CarSim(g); s.spec = CARS[0]; const a = line[0], h = Math.atan2(line[1][0] - a[0], line[1][1] - a[1]); s.place(a[0], a[1], h, a[2] ?? undefined); if (a[2] === null) s.y = g.height(a[0], a[1], -1e4); let k = 1, stuck = 0, low = 0;
    for (let i = 0; i < 60 * 400 && k < line.length; i++) { const t = line[k], d = Math.hypot(t[0] - s.x, t[1] - s.z); if (d < 5 || (t[0] - s.x) * Math.sin(s.h) + (t[1] - s.z) * Math.cos(s.h) < 0 && d < 12) { k++; continue; } const e2 = Math.atan2(Math.sin(Math.atan2(t[0] - s.x, t[1] - s.z) - s.h), Math.cos(Math.atan2(t[0] - s.x, t[1] - s.z) - s.h)); s.step(dt, I({ throttle: s.vf < 11 ? 0.8 : 0, steer: Math.max(-1, Math.min(1, e2 * 2.5)) })); if (t[2] !== null && d < 9 && s.y < t[2] - 2) low++; if (Math.abs(s.vf) < 0.4) stuck++; else stuck = 0; if (stuck > 240 || low > 90) break; }
    if (k < line.length) fails.push([ei, w.names[e[3]] || 'ramp', low ? 'fell' : 'stuck', Math.round(s.x), Math.round(s.z)]);
  });
  console.log('street bridges driven', n - fails.length, '/', n, fails.slice(0, 12)); assert.ok(fails.length <= 1);
});
