/** Safe places to arrive: on foot by the front of a building, or in a car at the kerb. */
import { terrain, surface } from './data.js';
import { streetTokens } from './address.js';
import { touch } from './walker.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const EDGE = 6, CAR_EDGE = 27;
/** The map's edge, pulled in by `m` metres. Nobody can move beyond it. */
export const within = (w, x, z, m = EDGE) => { const b = w.bounds; return x >= b[0] + m && x <= b[2] - m && z >= b[1] + m && z <= b[3] - m; };
const pull = (w, x, z, m = EDGE) => { const b = w.bounds; return [clamp(x, b[0] + m, b[2] - m), clamp(z, b[1] + m, b[3] - m)]; };

/** Closest point of one road segment, using only the part of it that is well inside the map. */
function onSegment(w, i, k, x, z) {
  const p = w.edges[i][9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz; if (!l2) return null; let lo = 0, hi = 1; const b = w.bounds;
  for (const [a, d, min, max] of [[ax, dx, b[0] + CAR_EDGE, b[2] - CAR_EDGE], [az, dz, b[1] + CAR_EDGE, b[3] - CAR_EDGE]]) { if (Math.abs(d) < 1e-9) { if (a < min || a > max) return null; continue; } const t0 = (min - a) / d, t1 = (max - a) / d; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1)); }
  if (lo > hi) return null; const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, lo, hi), px = ax + dx * t, pz = az + dz * t, h = w.edges[i][10]; return { e: i, k, x: px, z: pz, d: Math.hypot(px - x, pz - z), h: Math.atan2(dx, dz), y: h ? (h[k / 2 - 1] + (h[k / 2] - h[k / 2 - 1]) * t) / 100 : terrain(w, px, pz) };
}
/** Nearest road whose class passes `ok`, looking ever wider until there is one. */
function nearest(w, roads, x, z, ok, rings = 100) {
  let best = null; const cx = Math.floor(x / 100), cz = Math.floor(z / 100);
  for (let r = 0; r <= rings; r++) { if (best && best.d < (r - 1.5) * 100) break; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : Math.max(1, 2 * r)) for (const [i, k] of roads.grid.get(`${cx + a},${cz + b}`) || []) { if (!ok(w.edges[i])) continue; const n = onSegment(w, i, k, x, z); if (n && (!best || n.d < best.d)) best = n; } } return best;
}
/** Nearest street to a point, preferring the one named in the address. Never a freeway or a ramp. */
export function frontStreet(w, roads, x, z, name) {
  const want = name ? [...streetTokens(name)].sort().join(' ') : '', keys = (frontStreet.keys ||= new Map()), same = (e) => { if (e[3] < 0 || e[2] > 7 || e[2] < 2) return false; let s = keys.get(e[3]); if (s === undefined) keys.set(e[3], (s = [...streetTokens(w.names[e[3]])].sort().join(' '))); return s === want; };
  const named = want && nearest(w, roads, x, z, same, 2); return named && named.d < 160 ? named : nearest(w, roads, x, z, (e) => e[2] >= 2 && e[2] <= 6, 2) || nearest(w, roads, x, z, (e) => e[2] >= 2 && e[2] <= 7);
}
/** Is this a spot a person can stand: on the map, clear of walls, cars and water, and out of the traffic lanes? */
export function standable(w, ground, roads, x, z) { if (!within(w, x, z)) return false; const y = ground.height(x, z, terrain(w, x, z)); if (touch(ground, x, z, 0.45, y) || surface(w, x, z) === 3) return false; const n = roads.nearest(x, z, 6, 1); return !n || w.edges[n.e][8] & 1 || n.d > w.edges[n.e][6] / 10 + 0.3; }

export function arriveOnFoot(w, ground, roads, x, z, name) {
  [x, z] = pull(w, x, z); const s = frontStreet(w, roads, x, z, name), a0 = s ? Math.atan2(s.x - x, s.z - z) : 0; let far = null;
  // Straight out from the middle of the building toward its street, then fanning out.
  for (let i = 0; i < 16; i++) for (let a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39, d = 0; d < 90; d += 0.5) {
    const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (!standable(w, ground, roads, px, pz)) continue; const ox = px + Math.sin(a) * 1.3, oz = pz + Math.cos(a) * 1.3, out = d > 0 && standable(w, ground, roads, ox, oz), spot = { x: out ? ox : px, z: out ? oz : pz, h: a + Math.PI, d };
    if (d <= 40) return spot; if (!far || d < far.d) far = spot; break;
  }
  if (far) return far;
  for (let i = 1; i < 4000; i++) { const a = i * 2.4, d = 6 * Math.sqrt(i), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (standable(w, ground, roads, px, pz)) return { x: px, z: pz, h: a + Math.PI, d }; } return { x, z, h: 0, d: 0 };
}
/**
 * At the right-hand kerb, facing the way traffic flows, on the building's side when the street allows it.
 * From a point on a freeway or ramp the car goes into a lane there; `y` tells a deck from the street below.
 */
export function arriveByCar(w, ground, roads, x, z, name, width = 1.9, y0) {
  [x, z] = pull(w, x, z, CAR_EDGE); const at = nearest(w, roads, x, z, (e) => e[2] <= 1, 1), here = at && at.d < w.edges[at.e][6] / 10 + 1 && (y0 === undefined || Math.abs(at.y - y0) < 3), n = here ? at : frontStreet(w, roads, x, z, name); if (!n) return null;
  const e = w.edges[n.e], hw = e[6] / 10, y = n.y; let h = n.h; const right = (q) => (x - n.x) * -Math.cos(q) + (z - n.z) * Math.sin(q); if (!e[5] && right(h) < 0) h += Math.PI;
  for (const off of here ? [hw * 0.45, 0] : [hw - width / 2 - 0.35, hw * 0.45, 0]) { const o = Math.max(0, off), px = n.x - Math.cos(h) * o, pz = n.z + Math.sin(h) * o; if (within(w, px, pz, 25) && ![-1.5, 0, 1.5].some((d) => touch(ground, px + Math.sin(h) * d, pz + Math.cos(h) * d, width / 2, y))) return { x: px, z: pz, h, y }; } return { x: n.x, z: n.z, h, y };
}
/** Where to put a player whose saved position may be off the map or inside something built since. */
export function resume(w, ground, roads, l) { const y = ground.height(l.x, l.z, l.y); return within(w, l.x, l.z) && !touch(ground, l.x, l.z, 0.2, y) ? { x: l.x, y: l.y, z: l.z, h: l.h } : arriveOnFoot(w, ground, roads, l.x, l.z); }
/** Metres that can be seen from a point in a direction before a wall, tree or car is in the way. */
export function sight(ground, x, z, h, y, most = 40) { for (let d = 2; d < most; d += 1.5) if (ground.hit(x + Math.sin(h) * d, z + Math.cos(h) * d, 1, y)) return d; return most; }
/** An open stretch of footpath near a point, facing along it with a clear view ahead: where a new game begins. */
export function onPath(w, ground, roads, x, z, reach = 160) {
  let best = null, bs = 1e9; for (const e of w.edges) { if (e[2] !== 10 || e[8] & 1) continue; const p = e[9]; if (Math.hypot(p[0] / 10 - x, p[1] / 10 - z) > reach * 2) continue; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, bx = p[k] / 10, bz = p[k + 1] / 10, l = Math.hypot(bx - ax, bz - az), px = (ax + bx) / 2, pz = (az + bz) / 2, d = Math.hypot(px - x, pz - z); if (l < 5 || d > reach || !standable(w, ground, roads, px, pz)) continue; const y = terrain(w, px, pz); let room = 0; for (const r of [2, 3.5, 5, 7]) { if (ground.hit(px, pz, r, y)) break; room = r; } const near = d + (7 - room) * 22; if (near >= bs) continue; let h = Math.atan2(bx - ax, bz - az); if (Math.sin(h) * (x - px) + Math.cos(h) * (z - pz) < 0) h += Math.PI; for (const a of [h, h + Math.PI]) { const s = near + (40 - sight(ground, px, pz, a, y)) * 4 + (a === h ? 0 : 10); if (s < bs) { bs = s; best = { x: px, z: pz, h: a }; } } } }
  return best || arriveOnFoot(w, ground, roads, x, z);
}
