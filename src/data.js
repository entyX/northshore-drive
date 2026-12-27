// World data shared by the main thread and the chunk workers.
import { addParks } from './parks.js';
import { addStreets } from './streets.js';
import { addAdventure } from './adventure.js';
import { clearStadium } from './stadium-plan.js';
export const CLS = { ROAD_MAX: 10, FOOT: 10, PATH: 11, CYCLE: 12, STEPS: 13, CROSS: 14, RAIL: 15 };

async function gunzip(url, type, keep, given) {
  let buf = given; if (!buf) { const r = await fetch(url); if (!r.ok) throw new Error(`Missing map file ${url}. Run "npm run map:build".`); buf = await r.arrayBuffer(); }
  keep(buf);
  const b = new Uint8Array(buf, 0, 2);
  // Some servers already decompress .gz for the browser.
  if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return type === 'json' ? JSON.parse(new TextDecoder().decode(buf)) : buf;
}

/** `files` holds already downloaded files by name, so workers do not fetch the map again. */
export async function loadWorld(base, onProgress = () => {}, files = {}) {
  let done = 0; const raw = {}; const tick = (v) => { onProgress(Math.min(1, ++done / 11)); return v; };
  const get = (n, t) => gunzip(`${base}data/${n}.gz`, t, (b) => { raw[n] = b; }, files[n]).then(tick);
  const [w, buildings, height, surface, trees, measured, site, city, parks, streets, adventure] = await Promise.all([get('world.json', 'json'), get('buildings.json', 'json'), get('height.bin'), get('surface.bin'), get('trees.bin'), get('measured.json', 'json'), get('site.json', 'json'), get('city.json', 'json'), get('parks.json', 'json'), get('streets.json', 'json'), get('adventure.json', 'json')]);
  // Measured wall heights replace the estimates, so collisions match what is drawn.
  measured.forEach((m, i) => { if (m && m[1] && buildings[i]) buildings[i][1] = m[1]; });
  return addAdventure(addStreets(addParks(levelStalls(clearStadium(Object.assign(w, { raw, buildings, measured, sites: [...site.sites, { name: 'Bothell', box: [0, 0, 0, 0], areas: [], things: city }], H: new Uint16Array(height), S: new Uint8Array(surface), treeBytes: new Uint8Array(trees) }))), parks), streets), adventure);
}
/** Nobody parks across a bank: a mapped stall on ground steeper than about 11 degrees stays empty. */
export function levelStalls(w) { for (const s of w.stalls) if (s[3] && steep(w, s)) s[3] = 0; return w; }
export function steep(w, s) { const x = s[0] / 10, z = s[1] / 10; return Math.hypot(terrain(w, x + 1.2, z) - terrain(w, x - 1.2, z), terrain(w, x, z + 1.2) - terrain(w, x, z - 1.2)) > 0.48; }
/** Empty stalls (by number) where shovelled snow lies in winter. */
export const snowStall = (i) => { const s = Math.sin(i * 12.9898 + 3 * 78.233) * 43758.5453; return s - Math.floor(s) < 0.018; };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Exact height of the rendered terrain triangles. */
export function terrain(w, x, z) {
  const u = clamp((x - w.x0) / w.cell, 0, w.gx - 1.001), v = clamp((z - w.z0) / w.cell, 0, w.gz - 1.001);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * w.gx + i, H = w.H;
  const b = H[q + w.gx], d = H[q + 1];
  const h = f + g < 1 ? H[q] + f * (d - H[q]) + g * (b - H[q]) : H[q + w.gx + 1] + (1 - f) * (b - H[q + w.gx + 1]) + (1 - g) * (d - H[q + w.gx + 1]);
  return h / 200 + w.hMin;
}
/** 0 soft ground, 1 road, 2 paved, 3 water */
export function surface(w, x, z) {
  const i = Math.floor((x - w.x0) / 5), j = Math.floor((z - w.z0) / 5);
  return i < 0 || j < 0 || i >= w.gx - 1 || j >= w.gz - 1 ? 0 : w.S[j * (w.gx - 1) + i];
}

/** Bridge decks, indexed so stacked roads work. */
export function buildDecks(w) {
  const cells = new Map();
  w.edges.forEach((e, ei) => {
    if (!(e[8] & 1)) return;
    const p = e[9], h = e[10], hw = e[6] / 10;
    for (let k = 1; k < h.length; k++) {
      const s = { ax: p[2 * k - 2] / 10, az: p[2 * k - 1] / 10, bx: p[2 * k] / 10, bz: p[2 * k + 1] / 10, ha: h[k - 1] / 100, hb: h[k] / 100, hw, e: ei };
      s.dx = s.bx - s.ax; s.dz = s.bz - s.az; s.l2 = s.dx * s.dx + s.dz * s.dz; if (!s.l2) continue;
      const c = new Set(); for (const q of [-1, 0, 1]) for (const r of [-1, 0, 1]) c.add(`${Math.floor(((s.ax + s.bx) / 2 + q * (hw + 3)) / 40)},${Math.floor(((s.az + s.bz) / 2 + r * (hw + 3)) / 40)}`);
      for (const key of c) { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
    }
  });
  return cells;
}
/** Highest deck at or below yMax, or -Infinity. */
export function deckHeight(cells, x, z, yMax, inset = 0) {
  const list = cells.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`); let best = -Infinity; if (!list) return best;
  for (const s of list) {
    let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2; const pad = 0.7 / Math.sqrt(s.l2); if (t < -pad || t > 1 + pad) continue; t = clamp(t, 0, 1);
    const h = s.ha + (s.hb - s.ha) * t; if (h <= best || h > yMax) continue;
    if (Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) <= s.hw - Math.min(inset, s.hw * 0.4) + 0.05) best = h;
  }
  return best;
}
