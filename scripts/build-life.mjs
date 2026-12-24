// Benches, picnic tables, bike racks and the crow roost, from OpenStreetMap and the compiled map.
//   public/data/life.json.gz   run after map:build and measure (npm run life:build)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Ground } from '../src/physics.js';
import { Roads } from '../src/traffic.js';
import { FootNet } from '../src/footpaths.js';
import { terrain, surface } from '../src/data.js';
import { project } from '../src/geo.js';
const RAW = new URL('../data/raw/', import.meta.url), PUB = new URL('../public/data/', import.meta.url), raw = (n) => JSON.parse(readFileSync(new URL(`${n}.json`, RAW))).elements, rd = (n) => gunzipSync(readFileSync(new URL(`${n}.gz`, PUB))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const w = Object.assign(JSON.parse(rd('world.json')), { buildings: JSON.parse(rd('buildings.json')), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) }), g = new Ground(w), roads = new Roads(w), nodes = raw('features').filter((e) => e.type === 'node' && e.tags), [X0, Z0, X1, Z1] = w.bounds;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }, r1 = (v) => Math.round(v * 10), r2 = (v) => Math.round(wrap(v) * 100);

// paths by 50 m cell
const cells = new Map(), key = (x, z) => `${Math.floor(x / 50)},${Math.floor(z / 50)}`; w.edges.forEach((e) => { if (e[2] < 10 || e[2] > 14 || e[8] & 1) return; const p = e[9]; for (let k = 2; k < p.length; k += 2) for (const c of new Set([key(p[k - 2] / 10, p[k - 1] / 10), key(p[k] / 10, p[k + 1] / 10), key((p[k] + p[k - 2]) / 20, (p[k + 1] + p[k - 1]) / 20)])) (cells.get(c) || cells.set(c, []).get(c)).push([e, k]); });
function path(x, z, reach) { let b = null, bd = reach; for (const a of [-50, 0, 50]) for (const c of [-50, 0, 50]) for (const [e, k] of cells.get(key(x + a, z + c)) || []) { const p = e[9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; b = { x: px, z: pz, d, hw: e[6] / 10, h: Math.atan2(dx, dz) }; } } return b; }
/** Room for something of half-length `l` along heading `a`: clear of walls, trees, posts, lanes, water and paths. */
const taken = []; function free(x, z, a, l, half, tight) { if (x < X0 + 6 || x > X1 - 6 || z < Z0 + 6 || z > Z1 - 6 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + l + 0.2)) return false; const y = terrain(w, x, z); if (surface(w, x, z) === 3) return false; for (const s of [-1, 0, 1]) { const px = x + Math.sin(a) * l * s, pz = z + Math.cos(a) * l * s; if (g.hit(px, pz, half, y) || g.furniture?.hit(px, pz, half, y)) return false; const n = roads.nearest(px, pz, 7, 1); if (n && n.d < w.edges[n.e][6] / 10 + 0.6 + half && !(w.edges[n.e][8] & 1)) return false; const p = path(px, pz, 6); if (p && p.d < p.hw + (tight ? 0 : half)) return false; } return true; }
/** The mapped point, or the closest clear spot around it. */
function settle(x, z, a, l, half) { for (let r = 0; r <= 3.5; r += 0.35) for (let k = 0; k < (r ? 12 : 1); k++) { const px = x + Math.cos(k * 0.5236) * r, pz = z + Math.sin(k * 0.5236) * r; if (free(px, pz, a, l, half)) { taken.push([px, pz, l]); return [px, pz]; } } return null; }
const COMPASS = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }, side = (h) => h + Math.PI / 2;

const benches = [], tables = [], racks = []; let lost = 0;
for (const e of nodes) {
  const t = e.tags, [x, z] = project(w.origin, e.lat, e.lon); if (x < X0 || x > X1 || z < Z0 || z > Z1) continue; const p = path(x, z, 12);
  if (t.amenity === 'bench') { // sitting people look along `h`: the mapped direction, else toward the path
    const deg = COMPASS[t.direction] ?? parseFloat(t.direction); let h = Number.isFinite(deg) ? Math.PI - (deg * Math.PI) / 180 : p && p.d > 0.2 ? Math.atan2(p.x - x, p.z - z) : p ? side(p.h) : hash(x, z) * 6.28; let sx = x, sz = z; if (p && p.d < p.hw + 0.5) { sx = p.x - Math.sin(h) * (p.hw + 0.55); sz = p.z - Math.cos(h) * (p.hw + 0.55); }
    const s = settle(sx, sz, side(h), 0.8, 0.3); if (s) benches.push([r1(s[0]), r1(s[1]), r2(h), t.backrest === 'no' ? 0 : 1]); else lost++;
  } else if (t.leisure === 'picnic_table') { const h = p ? p.h : hash(x, z) * 6.28, s = settle(x, z, h, 0.9, 0.7); if (s) tables.push([r1(s[0]), r1(s[1]), r2(h)]); else lost++; }
  else if (t.amenity === 'bicycle_parking' && t.indoor !== 'yes' && !/lockers|shed|building/.test(t.bicycle_parking || '')) { // stands side by side along `h`
    const cap = Math.max(2, Math.min(16, parseInt(t.capacity, 10) || 6)), h = p ? p.h : hash(x, z) * 6.28; let s = null, n = Math.ceil(cap / 2); for (; n >= 1 && !s; n--) s = settle(x, z, h, (n - 1) * 0.45 + 0.3, 0.8); if (s) racks.push([r1(s[0]), r1(s[1]), r2(h), n + 1]); else lost++;
  }
}

// Walk signals: one at each end of a marked crossing with a traffic light, read by people walking towards it. Never in a median: the crossing goes on there.
const net = new FootNet(w, g, roads), walks = [], done = []; let noPost = 0;
w.edges.forEach((e, i) => { if (e[2] < 10 || e[2] > 14 || !(e[8] & 4)) return; const I = net.info(i), q = [0, 0, 0]; for (const c of I.cross) { if (c.light === null) continue; for (const d of [1, -1]) {
  const end = d > 0 ? c.b : c.a; net.at(I, 1, end, 0, q); const h = d > 0 ? q[2] : q[2] + Math.PI, s = Math.sin(h), k = Math.cos(h), px = q[0], pz = q[1]; if ([2, 3.5, 5, 6.5].some((v) => { const n = roads.nearest(px + s * v, pz + k * v, 12, 1); return n && n.d < w.edges[n.e][6] / 10 && Math.abs(Math.cos(n.h - c.h)) > 0.8; })) continue;
  let best = null; for (const out of [1, 1.5, 2.1, 0.7]) { for (const side of [I.hw + 0.55, -I.hw - 0.55, I.hw + 1.1, -I.hw - 1.1, I.hw + 1.7, -I.hw - 1.7]) { const x = px + s * out - k * side, z = pz + k * out + s * side; if (free(x, z, h, 0.05, 0.15, true)) { best = [x, z]; break; } } if (best) break; }
  if (!best) { noPost++; continue; } if (done.some((o) => Math.hypot(o[0] - best[0], o[1] - best[1]) < 2.2 && Math.cos(o[2] - h) > 0.7)) continue; done.push([...best, h]); taken.push([...best, 0.1]); walks.push([r1(best[0]), r1(best[1]), r2(h), c.light, r2(c.h), r1(c.len)]);
} } });

// The tallest trees of the North Creek Wetland beside campus, where the crows gather at dusk.
const wet = raw('relations').find((e) => e.tags?.name === 'North Creek Wetland'), rings = wet.members.map((m) => (m.geometry || []).map((p) => project(w.origin, p.lat, p.lon))), inside = (x, z) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
let roost = []; const T = w.treeBytes; for (let i = 0; i < T.length; i += 5) { const x = w.x0 + (T[i] | (T[i + 1] << 8)) / 4, z = w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4, h = (T[i + 4] >> 2) * 0.75; if ((T[i + 4] & 3) !== 3 && h > 7 && z > -330 && inside(x, z)) roost.push([r1(x), r1(z), r1(h)]); }
roost.sort((a, b) => b[2] - a[2] || a[0] - b[0]); roost = roost.slice(0, 420);
const out = gzipSync(JSON.stringify({ benches, tables, racks, roost, walks }), { level: 9 }); writeFileSync(new URL('life.json.gz', PUB), out); console.log({ benches: benches.length, tables: tables.length, racks: racks.length, roost: roost.length, noRoom: lost, walks: walks.length, noPost }, (out.length / 1e3).toFixed(1), 'kB');
