/** Safe places to arrive: on foot by the front of a building, or in a car at the kerb. */
import { terrain, surface } from './data.js';
import { streetTokens } from './address.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Nearest street to a point, preferring the one named in the address. */
export function frontStreet(w, roads, x, z, name) {
  const want = name ? [...streetTokens(name)].sort().join(' ') : '', keys = (frontStreet.keys ||= new Map()); let named = null, nd = 160; const cx = Math.floor(x / 100), cz = Math.floor(z / 100);
  if (want) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [i, k] of roads.grid.get(`${cx + a},${cz + b}`) || []) {
    const e = w.edges[i]; if (e[3] < 0 || e[2] > 7 || e[2] < 2) continue; let s = keys.get(e[3]); if (s === undefined) keys.set(e[3], (s = [...streetTokens(w.names[e[3]])].sort().join(' '))); if (s !== want) continue; const p = e[9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz; if (!l2) continue; const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d < nd) { nd = d; named = { e: i, k, x: px, z: pz, d, h: Math.atan2(dx, dz) }; }
  }
  if (named) return named; for (const [max, r] of [[6, 1], [7, 2], [7, 6]]) { const n = roads.nearest(x, z, max, r); if (n && w.edges[n.e][2] >= 2) return n; } return null;
}
/** Is this a spot a person can stand: clear of walls, cars and water, and out of the traffic lanes? */
export function standable(w, ground, roads, x, z) { const y = ground.height(x, z, terrain(w, x, z)); if (ground.hit(x, z, 0.45, y) || surface(w, x, z) === 3) return false; const n = roads.nearest(x, z, 6, 1); return !n || w.edges[n.e][8] & 1 || n.d > w.edges[n.e][6] / 10 + 0.3; }

export function arriveOnFoot(w, ground, roads, x, z, name) {
  const s = frontStreet(w, roads, x, z, name), a0 = s ? Math.atan2(s.x - x, s.z - z) : 0; let best = null;
  // Straight out from the middle of the building toward its street, then fanning out.
  for (let i = 0; i < 16 && !best; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39; for (let d = 0; d < 90; d += 0.5) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (standable(w, ground, roads, px, pz)) { const ox = px + Math.sin(a) * 1.3, oz = pz + Math.cos(a) * 1.3, out = d > 0 && standable(w, ground, roads, ox, oz); best = { x: out ? ox : px, z: out ? oz : pz, h: a + Math.PI, d }; break; } } if (best && best.d > 40 && i < 15) { const b = best; best = null; if (!arriveOnFoot.far || b.d < arriveOnFoot.far.d) arriveOnFoot.far = b; } }
  best ||= arriveOnFoot.far; arriveOnFoot.far = null; return best || { x, z, h: 0 };
}
/** At the right-hand kerb, facing the way traffic flows, on the building's side when the street allows it. */
export function arriveByCar(w, ground, roads, x, z, name, width = 1.9) {
  const n = frontStreet(w, roads, x, z, name); if (!n) return null; const e = w.edges[n.e], hw = e[6] / 10; let h = n.h; const right = (q) => (x - n.x) * -Math.cos(q) + (z - n.z) * Math.sin(q); if (!e[5] && right(h) < 0) h += Math.PI;
  const y = e[10] ? e[10][n.k / 2 - 1] / 100 : terrain(w, n.x, n.z); for (const off of [hw - width / 2 - 0.35, hw * 0.45, 0]) { const o = Math.max(0, off), px = n.x - Math.cos(h) * o, pz = n.z + Math.sin(h) * o; if (![-1.5, 0, 1.5].some((d) => ground.hit(px + Math.sin(h) * d, pz + Math.cos(h) * d, width / 2, y))) return { x: px, z: pz, h, y }; } return { x: n.x, z: n.z, h, y };
}
/** An open stretch of footpath near a point, facing along it: where a new game begins. */
export function onPath(w, ground, roads, x, z, reach = 160) {
  let best = null, bs = 1e9; for (const e of w.edges) { if (e[2] !== 10 || e[8] & 1) continue; const p = e[9]; if (Math.hypot(p[0] / 10 - x, p[1] / 10 - z) > reach * 2) continue; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, bx = p[k] / 10, bz = p[k + 1] / 10, l = Math.hypot(bx - ax, bz - az), px = (ax + bx) / 2, pz = (az + bz) / 2, d = Math.hypot(px - x, pz - z); if (l < 5 || d > reach || !standable(w, ground, roads, px, pz)) continue; const y = terrain(w, px, pz); let room = 0; for (const r of [2, 3.5, 5, 7]) { if (ground.hit(px, pz, r, y)) break; room = r; } const s = d + (7 - room) * 22; if (s < bs) { bs = s; let h = Math.atan2(bx - ax, bz - az); if (Math.sin(h) * (x - px) + Math.cos(h) * (z - pz) < 0) h += Math.PI; best = { x: px, z: pz, h }; } } }
  return best || arriveOnFoot(w, ground, roads, x, z);
}
