import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, load, lanes } from './audit.mjs';
import { simulate } from './sim.mjs';
import { Ground } from '../src/physics.js';
import { Roads, CTL } from '../src/traffic.js';
import { Furniture } from '../src/furniture.js';
import { SIGN, CELLS, ATLAS, panels, bladeText } from '../src/signs.js';
import { terrain } from '../src/data.js';

const w = load(), roads = new Roads(w), ground = new Ground(w), end = (e, d) => w.edges[e][d > 0 ? 1 : 0];

test('nothing beside the road stands in a lane, anywhere on the map', () => {
  const { count, bad } = audit(w); console.table(count); assert.deepEqual(bad.slice(0, 5), []);
  for (const [k, c] of Object.entries(count)) { assert.ok(c.total > 0, k); if (!/car/.test(k)) assert.equal(c.under60cm, 0, `${k} closer than 0.6 m to a lane`); }
  assert.ok(count.lamp.total > 11000 && count['stop sign'].total > 1000 && count['street name'].total > 2000 && count['signal pole'].total > 300);
});
test('each signalled junction has one controller, and masts stand at its edge', () => {
  const owner = new Map(); w.junctions.forEach((j, id) => j[8].forEach((n) => { assert.ok(!owner.has(n), `node ${n} has two controllers`); owner.set(n, id); }));
  w.nodes.forEach((n, i) => { if (n[2] && w.edges.filter((e) => e[2] < 10 && (e[0] === i || e[1] === i)).length > 1) assert.ok(owner.has(i), `signal node ${i} has no controller`); });
  for (const [e, p] of w.edges.entries()) if (p[2] <= 5 && owner.has(p[0]) && owner.has(p[1]) && owner.get(p[0]) !== owner.get(p[1]) && w.junctions[owner.get(p[0])][2] === 0 && w.junctions[owner.get(p[1])][2] === 0) assert.ok(roads.len[e] > 26, `two controllers ${roads.len[e].toFixed(0)} m apart on edge ${e}`);
  const seen = new Set(); for (const p of w.poles) { const k = `${p[8]},${p[9]}`; assert.ok(!seen.has(k), 'two masts for one approach'); seen.add(k); assert.equal(owner.get(end(p[8], p[9])), p[4]); }
  // no mast inside the ring of nodes of a divided junction
  for (const p of w.poles) { const N = w.junctions[p[4]][8]; if (N.length < 3) continue; const a = N.map((n) => Math.atan2(w.nodes[n][0] - p[0], w.nodes[n][1] - p[1])).sort((x, y) => x - y); let gap = 0; a.forEach((v, i) => { gap = Math.max(gap, ((a[(i + 1) % a.length] - v) % 6.28319 + 6.28319) % 6.28319); }); assert.ok(gap > 3.1, `mast in the middle of junction ${p[4]}`); }
  for (const j of w.junctions.filter((q) => q[2] === 0)) assert.ok(w.poles.some((p) => w.junctions[p[4]] === j), 'junction without a mast');
});
test('signal phases never overlap, include all-red, and favour the main road', () => {
  for (const j of roads.junctions) { if (j.kind === 1) continue; let red = 0; for (let t = 0; t < j.cycle; t += 0.25) { const on = j.green.filter((_, k) => roads.phase(j.id, k, t) > 0).length; assert.ok(on <= 1); if (!on) red++; } assert.ok(red > 0); assert.equal(Math.max(...j.green), j.green[0]); assert.ok(j.green.length < 2 || j.green[0] > j.green[1]); }
  for (const [e, d, kind, , j, phase] of w.control) if (kind === CTL.SIGNAL) assert.ok(phase < w.junctions[j][3].length, `edge ${e} ${d}`);
});
test('no stop or yield sign at a signalled junction', () => {
  const sig = new Set(w.junctions.flatMap((j) => j[8])); for (const s of [...w.stops, ...w.yields]) assert.ok(!sig.has(end(s[3], s[4])), `sign on edge ${s[3]}`);
  for (const c of w.control) if (c[2] === CTL.STOP || c[2] === CTL.ALLWAY || c[2] === CTL.YIELD) assert.ok(!sig.has(end(c[0], c[1])));
  const all = w.stops.filter((s) => s[5]); assert.ok(all.length > 10); for (const s of all) for (const c of w.control) if (end(c[0], c[1]) === end(s[3], s[4])) assert.equal(c[2], CTL.ALLWAY, 'an all-way junction has an approach that does not stop');
});
test('signs are valid, face their readers and show the true limit', () => {
  const clear = lanes(w); assert.ok(CELLS.length <= ATLAS.cols * ATLAS.rows); const used = new Set(w.signs.map((s) => s[3])); for (const k of ['SPEED', 'ONEWAY_L', 'ONEWAY_R', 'NO_ENTRY', 'WRONG_WAY', 'MERGE', 'SIGNAL_AHEAD', 'STOP_AHEAD', 'CURVE_L', 'CURVE_R', 'PED', 'SCHOOL_CROSSING', 'SCHOOL_ZONE']) assert.ok(used.has(SIGN[k]), k);
  for (const s of w.signs) for (const p of panels(s[3], s[4])) assert.ok(CELLS.includes(p[0]), p[0]);
  let wrong = 0, n = 0; for (const s of w.signs) if (s[3] === SIGN.SPEED) { n++; const [, e] = clear(s[0] / 10, s[1] / 10, terrain(w, s[0] / 10, s[1] / 10), 3); if (e >= 0 && w.edges[e][2] <= 5 && (w.edges[e][7] !== s[4] || w.edges[e][8] & 8)) wrong++; } console.log('speed signs whose nearest road has another limit', wrong, 'of', n); assert.ok(wrong / n < 0.05);
  for (const b of w.blades) { assert.ok(w.names[b[3]] && w.names[b[5]] && b[3] !== b[5]); if (!b[6]) assert.deepEqual(w.stops[b[7]].slice(0, 2), b.slice(0, 2)); }
  assert.equal(bladeText('Northeast 185th Street'), 'NE 185th St'); assert.equal(bladeText('Main Street'), 'Main St'); assert.equal(bladeText('Beardslee Boulevard'), 'Beardslee Blvd');
  const g = w.edges.filter((e) => e[2] <= 5), t = g.filter((e) => !(e[8] & 8)); console.log('streets with a tagged limit', t.length, 'guessed', g.length - t.length); assert.ok(t.length > 1000 && g.length > t.length);
});
test('roadside objects can be hit once and break away', () => {
  const f = new Furniture(w), s = w.stops[0], x = s[0] / 10, z = s[1] / 10, y = terrain(w, x, z) + 0.5, h = f.hit(x + 0.5, z, 0.9, y); assert.equal(h[3].kind, 'stop'); assert.ok(h[0] > 0.99 && h[2] > 0.4); assert.equal(f.hit(x + 3, z + 3, 0.9, y)?.[3] === h[3], false); assert.equal(f.hit(x, z, 0.9, y + 10), null);
  let told = null; f.on((o) => { told = o; }); assert.equal(f.strike(h[3], 0.5, 0), 0); const k = f.strike(h[3], 12, 0); assert.ok(k > 0.9 && k < 1 && told === h[3]); assert.notEqual(f.hit(x + 0.5, z, 0.9, y)?.[3], h[3]); f.reset(); assert.equal(f.hit(x + 0.5, z, 0.9, y)[3], h[3]);
  const p = w.poles[0], m = f.hit(p[0] / 10, p[1] / 10, 0.9, terrain(w, p[0] / 10, p[1] / 10) + 0.5)[3]; assert.equal(m.kind, 'pole'); assert.equal(f.strike(m, 9, 0), 0); assert.ok(f.strike(m, 25, 0) < 0.9);
});
test('three minutes of traffic flows, stops at red lights and stop signs, and never locks up', () => {
  const find = (re) => { const p = w.pois.find((q) => re.test(q[0])); return [p[2], p[3]]; }; let red = 0, ran = 0, stops = 0, lights = 0;
  for (const [name, x, z] of [['campus', 0, 0], ['downtown', -1205, 34], ['Kenmore', -4318, 6], ['Bothell High', ...find(/^Bothell High/)], ['Canyon Park', 60, -4300]]) for (const seed of [7, 21]) {
    const slow = new Map(), was = new Map();
    const r = simulate(w, roads, ground, { x, z, seed, each: (T) => { for (const c of T.list) {
      const q = roads.control(c.e, c.dir), len = c.L[c.L.length - 1][2], to = q ? len - q.back - c.s - T.kinds[c.kind].spec.L / 2 : 99, key = c.e * 2 + c.dir, p = was.get(c); if (q && !c.arc && to < 6) slow.set(c, Math.min(p?.key === key ? slow.get(c) ?? 99 : 99, c.v));
      if (q && p && p.key === key && p.to > 0 && to <= 0) { if (q.kind === CTL.SIGNAL) { lights++; if (roads.phase(q.j, q.phase, T.t) === 0) red++; } if (q.kind === CTL.STOP || q.kind === CTL.ALLWAY) { stops++; if ((slow.get(c) ?? 99) > 0.9) ran++; } } was.set(c, { key, to: c.arc ? -1 : to }); } } });
    console.log(name.padEnd(13), 'seed', seed, `${r.mph.toFixed(1)} mph, stopped ${(r.stopped * 100).toFixed(0)}%, longest wait ${r.worst.toFixed(0)} s, overlaps ${r.overlaps}`);
    assert.ok(r.worst < 75, `${name}: a car sat still for ${r.worst.toFixed(0)} s`); assert.ok(r.mph > 11, name); assert.ok(r.stopped < 0.35, name); assert.ok(r.overlaps < 12, name);
  }
  console.log('stop signs passed', stops, 'without stopping', ran, '| signals passed', lights, 'on red', red); assert.ok(stops > 50 && lights > 50); assert.ok(ran / stops < 0.03); assert.ok(red / lights < 0.03);
});
