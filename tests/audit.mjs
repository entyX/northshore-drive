// Whole-map check for roadside objects standing in a lane. Exact distances to road segments, no raster.
//   node tests/audit.mjs [data folder]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { terrain } from '../src/data.js';

export function load(dir = new URL('../public/data/', import.meta.url)) {
  const rd = (n) => gunzipSync(readFileSync(new URL(`${n}.gz`, dir))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  return Object.assign(JSON.parse(rd('world.json')), { buildings: JSON.parse(rd('buildings.json')), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) });
}

const CELL = 40;
/** clearance(x, z, y, height): metres from the nearest drivable edge, negative inside a lane. Decks count only if the object reaches them. */
export function lanes(w) {
  const grid = new Map();
  w.edges.forEach((e, i) => {
    if (e[2] >= 10) return; const p = e[9], h = e[10], hw = e[6] / 10;
    for (let k = 2; k < p.length; k += 2) {
      const s = { e: i, ax: p[k - 2] / 10, az: p[k - 1] / 10, bx: p[k] / 10, bz: p[k + 1] / 10, hw, ha: h ? h[k / 2 - 1] / 100 : null, hb: h ? h[k / 2] / 100 : null }, m = hw + 8;
      for (let x = Math.floor((Math.min(s.ax, s.bx) - m) / CELL); x <= Math.floor((Math.max(s.ax, s.bx) + m) / CELL); x++) for (let z = Math.floor((Math.min(s.az, s.bz) - m) / CELL); z <= Math.floor((Math.max(s.az, s.bz) + m) / CELL); z++) { const c = x * 65536 + z; if (!grid.has(c)) grid.set(c, []); grid.get(c).push(s); }
    }
  });
  return (x, z, y, height) => {
    let best = 99, edge = -1;
    for (const s of grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || []) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / l)) : 0, d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) - s.hw;
      if (d >= best) continue; if (s.ha !== null) { const deck = s.ha + (s.hb - s.ha) * t; if (deck > y + height + 1.1 || deck < y - 1) continue; }
      best = d; edge = s.e;
    }
    return [best, edge];
  };
}

/** Every roadside object as { kind, x, z, height }. Parked cars are tested at nose, middle and tail. */
export function objects(w) {
  const o = [], add = (kind, list, height) => list?.forEach((s, id) => o.push({ kind, id, x: s[0] / 10, z: s[1] / 10, height: typeof height === 'function' ? height(s) : height }));
  add('lamp', w.lamps, (s) => 7.4 * (s[4] || 10) / 10); add('stop sign', w.stops, 2.8); add('bus stop', w.bus, 2.9); add('signal pole', w.poles, 6.4); add('sign', w.signs, 3); add('street name', w.blades, 3.2); add('yield sign', w.yields, 2.8);
  w.stalls.forEach((s, id) => { if (s[3]) for (const d of [0, -1.9, 1.9]) o.push({ kind: d ? 'parked car end' : 'parked car', id, x: s[0] / 10 + Math.sin(s[2] / 100) * d, z: s[1] / 10 + Math.cos(s[2] / 100) * d, height: 1.5 }); });
  return o;
}

export function audit(w, extra = []) {
  const clear = lanes(w), count = {}, bad = [];
  for (const o of [...objects(w), ...extra]) { const c = (count[o.kind] ||= { total: 0, inLane: 0, under60cm: 0 }), [d, e] = clear(o.x, o.z, terrain(w, o.x, o.z), o.height); c.total++; if (d < 0) { c.inLane++; bad.push({ ...o, d, edge: e }); } if (d < 0.6) c.under60cm++; }
  return { count, bad };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const w = load(process.argv[2] ? pathToFileURL(`${process.argv[2]}/`) : undefined); let extra = [];
  if (!w.poles) { const { Roads, Traffic } = await import('../src/traffic.js'), t = new Traffic(w, new Roads(w), null, { add() {} }); extra = t.heads.map((h) => ({ kind: 'signal pole', x: h.x, z: h.z, height: 6.4 })); }
  const r = audit(w, extra); console.table(r.count);
}
