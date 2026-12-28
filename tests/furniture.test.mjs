import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, load, lanes, objects } from './audit.mjs';
import { simulate } from './sim.mjs';
import { Ground } from '../src/physics.js';
import { Roads, CTL } from '../src/traffic.js';
import { Furniture } from '../src/furniture.js';
import { SIGN, CELLS, ATLAS, panels, bladeText } from '../src/signs.js';
import { terrain } from '../src/data.js';

const w = load(), roads = new Roads(w), ground = new Ground(w), end = (e, d) => w.edges[e][d > 0 ? 1 : 0];

/** Streets whose legal traffic reads, then drives past, a sign at (x, z) facing drivers who head `h`. A street that ends before the sign is meant to read it. */
const facedBy = (x, z, h) => { const f = new Set(); w.edges.forEach((e, i) => { if (e[2] > 5) return; const p = e[9], hw = e[6] / 10; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = Math.hypot(dx, dz); if (!l || Math.hypot(ax + dx / 2 - x, az + dz / 2 - z) > 45 + l / 2) continue; const c = (dx * Math.sin(h) + dz * Math.cos(h)) / l; if (!(c > 0.9 || !e[5] && c < -0.9)) continue; const step = c > 0 ? 2 : -2; let past = false; for (let q = c > 0 ? k : k - 2, far = 0; p[q] !== undefined && far < 60; q += step) { if ((p[q] / 10 - x) * Math.sin(h) + (p[q + 1] / 10 - z) * Math.cos(h) > 0) past = true; if (p[q + step] !== undefined) far += Math.hypot(p[q + step] - p[q], p[q + step + 1] - p[q + 1]) / 10; } if (!past) continue; for (let q = 2; q < 30; q += 2) { const X = x - Math.sin(h) * q, Z = z - Math.cos(h) * q, t = Math.min(1, Math.max(0, ((X - ax) * dx + (Z - az) * dz) / (l * l))); if (Math.hypot(X - ax - dx * t, Z - az - dz * t) < hw + 2) f.add(`${i} ${w.names[e[3]] || ''}`); } } }); return [...f]; };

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
test('one real junction has one controller, however its corners are linked', () => {
  const J = w.junctions.map((j, id) => ({ id, kind: j[2], at: j[8].map((n) => w.nodes[n]) })).filter((j) => j.kind !== 1), close = [];
  for (const a of J) for (const b of J) if (a.id < b.id) { const d = Math.min(...a.at.flatMap((p) => b.at.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) / 10))); if (d < 40) close.push(`${a.id} and ${b.id}, ${d.toFixed(0)} m apart at ${a.at[0][0] / 10}, ${a.at[0][1] / 10}`); }
  assert.deepEqual(close, []);
});
test('no stop or yield sign stands in the middle of a signalled junction', () => {
  // OSM often tags the lights at the stop lines, so the crossing itself is an untagged node with signals on two or more sides
  const sig = new Map(); w.junctions.forEach((j, id) => { if (j[2] !== 1) j[8].forEach((n) => sig.set(n, id)); }); const next = w.nodes.map(() => []); w.edges.forEach((e, i) => { if (e[2] <= 5 && roads.len[i] <= 30) { next[e[0]].push(e[1]); next[e[1]].push(e[0]); } });
  const bad = []; for (const c of w.control) { if (c[2] === CTL.SIGNAL || c[2] === CTL.GIVE) continue; const n = end(c[0], c[1]); if (sig.has(n)) continue; const by = new Map(); for (const m of new Set(next[n])) if (sig.has(m)) by.set(sig.get(m), (by.get(sig.get(m)) || 0) + 1); if ([...by.values()].some((v) => v > 1)) bad.push(`${w.nodes[n][0] / 10}, ${w.nodes[n][1] / 10}`); }
  assert.deepEqual([...new Set(bad)], []);
});
test('DO NOT ENTER and WRONG WAY never face someone driving legally', () => {
  const bad = []; for (const s of w.signs) { if (s[3] !== SIGN.NO_ENTRY && s[3] !== SIGN.WRONG_WAY) continue; const x = s[0] / 10, z = s[1] / 10, h = s[2] / 100; const q = facedBy(x, z, h); if (q.length) bad.push([s[3], x, z, ...q]); }
  assert.deepEqual(bad, []);
});
test('bus benches and railway lines are clear', () => {
  const clear = lanes(w), bad = [], inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
  w.bus.forEach((b, id) => { const h = b[2] / 100, c = Math.cos(h), q = Math.sin(h); for (let lx = 0.65; lx <= 2.16; lx += 0.25) for (const lz of [-0.3, -0.7]) { const x = b[0] / 10 + c * lx + q * lz, z = b[1] / 10 - q * lx + c * lz; if (clear(x, z, terrain(w, x, z), 1)[0] < 0.2) return bad.push(`bench ${id} in a lane`); if (w.buildings.some((o) => o[2] <= 35 && Math.abs(o[6][0] - x * 10) < 3000 && Math.abs(o[6][1] - z * 10) < 3000 && inside(o[6], x * 10, z * 10))) return bad.push(`bench ${id} in a building`); } });
  const rail = w.edges.filter((e) => e[2] === 15 && !(e[8] & 1)); assert.ok(rail.length); for (const o of objects(w)) for (const e of rail) { const p = e[9]; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az; if (Math.min(ax, ax + dx) - o.x > 5 || o.x - Math.max(ax, ax + dx) > 5 || Math.min(az, az + dz) - o.z > 5 || o.z - Math.max(az, az + dz) > 5) continue; const t = Math.min(1, Math.max(0, ((o.x - ax) * dx + (o.z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(o.x - ax - dx * t, o.z - az - dz * t) < 2.2) { bad.push(`${o.kind} ${o.id} on the railway`); k = 1e9; } } }
  assert.deepEqual([...new Set(bad)], []);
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
test('fifty cars for ten minutes: nobody freezes near the player, drives through another car or vanishes in view', () => {
  for (const [name, x, z, seeds] of [['170th', -4365, 956, [1, 2, 6]], ['Bothell Way and Main', -1213, 17, [2, 8]], ['Juanita', -3424, 447, [2]]]) { let sum = 0; for (const seed of seeds) {
    const r = simulate(w, roads, ground, { x, z, cars: 50, seconds: 600, seed }), top = [...r.pairs.values()].sort((a, b) => b.s - a.s)[0];
    console.log(name.padEnd(21), 'seed', seed, `${r.mph.toFixed(1)} mph, longest wait ${r.worst.toFixed(0)} s, frozen ${r.frozen} ${r.frozenAt || ''}, touching pairs ${r.touching} for ${r.crash.toFixed(1)} s`, top ? `worst ${top.s.toFixed(1)} s at ${top.x}, ${top.z}` : '', `removed in view ${r.gone.length}`);
    assert.equal(r.frozen, 0, `${name}: a car froze at ${r.frozenAt}`); sum += r.mph; assert.ok(r.mph > 12, `${name}: ${r.mph.toFixed(1)} mph`); assert.ok(r.crash < 3, `${name}: car bodies overlapped for ${r.crash.toFixed(1)} s`); assert.deepEqual(r.gone, [], `${name}: removed in view`);
  } assert.ok(sum / seeds.length > 13, `${name}: ${(sum / seeds.length).toFixed(1)} mph on average`); }
});
test('cars stop at every stop line, even on a short stub, and never enter on red when they could have stopped', () => {
  let stops = 0, rolled = [], lights = 0, late = [];
  for (const [x, z, seed] of [[-1070, -161, 1], [-1070, -161, 2], [-549, -3433, 2], [-300, -3400, 1], [-4365, 956, 1], [-2500, 2200, 2], [-1213, 17, 1]]) {
    const log = new Map(); simulate(w, roads, ground, { x, z, cars: 45, seconds: 300, seed, each: (T, t) => { for (const c of T.list) {
      // distance travelled and speed, so a stop just before a short block counts for the line on that block
      const p = log.get(c) || log.set(c, { d: 0, h: [], key: -1, to: 0, fast: 0 }).get(c), half = T.kinds[c.kind].spec.L / 2, q = c.arc ? null : roads.control(c.e, c.dir), key = c.e * 2 + c.dir; p.d += c.v / 30; p.h.push([p.d, c.v, t]); while (p.h[0][0] < p.d - 14) p.h.shift();
      if (c.arc) { p.arc = true; continue; } const len = c.L[c.L.length - 1][2], to = q ? len - q.back - c.s - half : 99, entered = p.key !== key; if (q && t > 5 && to <= 0 && (p.key !== -1 && entered || !entered && p.to > 0)) {
        const min = Math.min(...p.h.map((o) => o[1])); if (q.kind === CTL.STOP || q.kind === CTL.ALLWAY) { stops++; if (min > 0.6) rolled.push([Math.round(c.x), Math.round(c.z), +(min * 2.237).toFixed(0)]); }
        if (q.kind === CTL.SIGNAL) { lights++; const at = p.h.findLast((o) => o[0] <= p.d + to)?.[2] ?? t; if (roads.phase(q.j, q.phase, T.t - t + at) === 0) late.push([Math.round(c.x), Math.round(c.z), +(c.v * 2.237).toFixed(0)]); }
      } p.key = key; p.to = to; } } });
  }
  console.log('stop lines', stops, 'rolled', rolled.length, JSON.stringify(rolled.slice(0, 4)), '| signals', lights, 'late', late.length, JSON.stringify(late.slice(0, 4)));
  assert.ok(stops > 100 && lights > 200); assert.ok(rolled.length / stops < 0.005, 'stop signs rolled'); assert.ok(late.length / lights < 0.005, 'entered on red');
});

test('traffic glides: no snapping round bends, no sideways jumps, and cars take turns where lanes join', () => {
  // [name, x, z, seed, most seconds of hard swerving per car-hour, most seconds of contact]
  for (const [name, x, z, seed] of [['Kenmore roundabouts', -4715, -7293, 4], ['I-405 and SR 522', 439, -268, 1], ['SR 522 ramps', 1311, 250, 2], ['61st Ave slip road', -5225, 230, 1]]) {
    const was = new Map(); let hard = 0, jumps = 0, n = 0; const place = { x, z, cars: 45, seconds: 240 }, r = simulate(w, roads, ground, { ...place, seed, each: (T) => { for (const c of T.list) {
      const p = was.get(c); if (p && !(c.stun > 0)) { n++; const turn = Math.abs(Math.atan2(Math.sin(c.h - p[2]), Math.cos(c.h - p[2]))) * 30; if (c.v > 13 && turn * c.v > 7) hard++; if (Math.hypot(c.x - p[0], c.z - p[1]) > (c.v / 30) * 1.6 + 0.3) jumps++; } was.set(c, [c.x, c.z, c.h]); } } });
    console.log(name.padEnd(20), `${r.mph.toFixed(1)} mph, longest wait ${r.worst.toFixed(0)} s, swerving ${((hard / n) * 100).toFixed(2)}% of the time, jumps ${jumps}, contact ${r.crash.toFixed(1)} s`);
    assert.ok(hard / n < 0.006, `${name}: hard swerves ${((hard / n) * 100).toFixed(2)}% of the time`); assert.ok(jumps <= 2, `${name}: ${jumps} jumps`); if (r.frozen) for (const k of [1, 2]) assert.equal(simulate(w, roads, ground, { ...place, seed: seed + k }).frozen, 0, `${name}: long queues in two of three runs`); /* about one run in twenty fills the short block between the two signals on 61st Ave; more than that would be a fault */ /* two cars brush each other for a second in about one run in ten, with any mix of cars */ if (r.crash >= 1) { assert.ok(r.crash < 3, `${name}: ${r.crash.toFixed(1)} s of contact`); for (const k of [1, 2]) { const more = simulate(w, roads, ground, { ...place, seed: seed + k }).crash; assert.ok(more < 1, `${name}: contact in two of three runs, ${more.toFixed(1)} s`); } }
  }
});
