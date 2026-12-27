// Racks, share scooters and share e-bikes all over town: public/data/rides.json.gz, run after life:build and site:build (npm run rides:build)
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { load } from './world.mjs';
import { terrain, surface } from '../src/data.js';
const { w, g, roads, life, solids } = load(true, false), [X0, Z0, X1, Z1] = w.bounds;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }, r1 = (v) => Math.round(v * 10), r2 = (v) => Math.round(wrap(v) * 100);

// paths by 50 m cell
const cells = new Map(), key = (x, z) => `${Math.floor(x / 50)},${Math.floor(z / 50)}`; w.edges.forEach((e) => { if (e[2] < 10 || e[2] > 14 || e[8] & 1) return; const p = e[9]; for (let k = 2; k < p.length; k += 2) for (const c of new Set([key(p[k - 2] / 10, p[k - 1] / 10), key(p[k] / 10, p[k + 1] / 10), key((p[k] + p[k - 2]) / 20, (p[k + 1] + p[k - 1]) / 20)])) (cells.get(c) || cells.set(c, []).get(c)).push([e, k]); });
function path(x, z, reach) { let b = null, bd = reach; for (const a of [-50, 0, 50]) for (const c of [-50, 0, 50]) for (const [e, k] of cells.get(key(x + a, z + c)) || []) { const p = e[9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; b = { x: px, z: pz, d, hw: e[6] / 10, h: Math.atan2(dx, dz) }; } } return b; }
/** Room for something of half-length `l` along heading `a`: clear of walls, trees, posts, lanes, water and paths. */
const taken = solids.map((q) => [...q]); function free(x, z, a, l, half, tight) { if (x < X0 + 6 || x > X1 - 6 || z < Z0 + 6 || z > Z1 - 6 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + l + 0.2)) return false; const y = terrain(w, x, z); if (surface(w, x, z) === 3) return false; for (let m = Math.ceil(l / 0.8), i = -m; i <= m; i++) { const s = i / m, px = x + Math.sin(a) * l * s, pz = z + Math.cos(a) * l * s; if (g.hit(px, pz, half, y) || g.furniture?.hit(px, pz, half, y)) return false; const n = roads.nearest(px, pz, 18, 1); if (n && n.d < w.edges[n.e][6] / 10 + 0.6 + half) return false; const p = path(px, pz, 6); if (p && p.d < p.hw + (tight ? 0 : half)) return false; } return true; }

// Where people leave bikes, beyond the racks on the map: [x, z, along, how many, kind]; kind 0 a rack, 1 a row of share scooters, 2 a dock of
// share e-bikes. Thickest round the bike shop on Beardslee Boulevard, then schools, campuses, shops, parks and trails.
const stands = [], many = { rack: 0, scooters: 0, dock: 0 }; {
  const by = (x, z, n, type, reach, apart) => { // beside a path near a place, clear of everything
    if (stands.some((s) => Math.hypot(s[0] / 10 - x, s[1] / 10 - z) < apart)) return false; const gap = type === 1 ? 0.62 : type === 2 ? 0.85 : 0.9; for (let r = 0; r <= reach; r += 3) for (let k = 0; k < (r ? 10 : 1); k++) { const a = k * 0.628 + hash(x, z) * 6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, p = path(px, pz, 14); if (!p) continue; if (stands.some((s) => Math.hypot(s[0] / 10 - p.x, s[1] / 10 - p.z) < apart)) continue; const y0 = terrain(w, p.x, p.z); for (const s of [1, -1]) { const out = p.hw + 1.15, qx = p.x + Math.cos(p.h) * out * s, qz = p.z - Math.sin(p.h) * out * s, l = ((n - 1) * gap) / 2 + 0.3; if (Math.abs(terrain(w, qx, qz) - y0) > 0.5 || Math.abs(terrain(w, qx + Math.sin(p.h) * l, qz + Math.cos(p.h) * l) - terrain(w, qx - Math.sin(p.h) * l, qz - Math.cos(p.h) * l)) > 0.5 || !free(qx, qz, p.h, l, 0.9, true)) continue; taken.push([qx, qz, l + 0.4]); stands.push([r1(qx), r1(qz), r2(p.h), n, type]); many[['rack', 'scooters', 'dock'][type]]++; return true; } } return false; };
  const SHOP = [-3, -667], ring = (r0, r1_, step, f) => { for (let r = r0; r <= r1_; r += step) for (let k = 0, m = Math.round((6.283 * r) / step); k < m; k++) f(SHOP[0] + Math.cos((k / m) * 6.283) * r, SHOP[1] + Math.sin((k / m) * 6.283) * r, k + r); };
  ring(14, 150, 22, (x, z, k) => by(x, z, 3 + (Math.floor(hash(x, z) * 5)), [0, 0, 1, 0, 2][Math.floor(k) % 5], 9, 17)); ring(175, 560, 58, (x, z, k) => by(x, z, 3 + Math.floor(hash(x, z) * 4), [0, 1, 0, 2, 0][Math.floor(k) % 5], 22, 42));
  const near = (x, z, r) => w.pois.filter((p) => p[1] === 'food' || p[1] === 'shop').reduce((s, p) => s + (Math.hypot(p[2] - x, p[3] - z) < r ? 1 : 0), 0);
  for (const [name, kind, x, z] of w.pois) { if (x < X0 + 20 || x > X1 - 20 || z < Z0 + 20 || z > Z1 - 20) continue; const h = hash(x, z);
    if (kind === 'school') { const big = /High|College|Middle/.test(name); by(x, z, big ? 9 : 6, 0, 75, 16); by(x + 25, z + 20, big ? 7 : 4, 0, 60, 16); if (big) { by(x - 30, z - 20, 6, 0, 60, 16); by(x, z + 40, 5, 1, 60, 16); by(x - 40, z + 10, 4, 2, 60, 16); } }
    else if (kind === 'campus') { by(x, z, 6 + Math.floor(h * 5), h < 0.3 ? 1 : h < 0.45 ? 2 : 0, 34, 19); }
    else if (kind === 'park') { by(x, z, 4, 0, 60, 40); if (h < 0.45) by(x, z, 4, 1, 80, 40); } else if (kind === 'civic') by(x, z, 4, h < 0.5 ? 0 : 2, 40, 50);
    else if (kind === 'food' || kind === 'shop') { const d = near(x, z, 130); if (h < Math.min(0.5, 0.05 + d * 0.03)) by(x, z, 3 + Math.floor(h * 7), h < 0.12 ? 1 : h < 0.18 ? 2 : 0, 30, 48); } }
  // e-scooters wait nearly everywhere bikes do: a row close to most racks and docks, then more along the shopping streets and at the parks
  for (const [x, z, , , type] of [...stands]) if (type !== 1) { const h = hash(x, z); if (h < 0.62) by(x / 10 + 9 * Math.cos(h * 40), z / 10 + 9 * Math.sin(h * 40), 3 + Math.floor(h * 5), 1, 21, 6.5); }
  for (const [, kind, x, z] of w.pois) { const h = hash(z, x); if (x < X0 + 20 || x > X1 - 20 || z < Z0 + 20 || z > Z1 - 20) continue; if ((kind === 'food' || kind === 'shop') && near(x, z, 130) > 4 && h < 0.25 || kind === 'park' || kind === 'civic') by(x, z, 3 + Math.floor(h * 4), 1, 36, 32); }
}
const out = gzipSync(JSON.stringify({ stands }), { level: 9 }); writeFileSync(new URL('../public/data/rides.json.gz', import.meta.url), out); console.log({ stands: stands.length, ...many }, (out.length / 1e3).toFixed(1), 'kB');
