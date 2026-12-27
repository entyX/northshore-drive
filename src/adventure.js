/**
 * What the Adventure update does to the land: channels for the two steep creeks, cleared mountain bike trails with jumps, piers and
 * roofs to stand on. Places come from adventure.json (scripts/build-adventure.mjs).
 */
import { terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot, DIRT = 13, ease = (t) => t * t * (3 - 2 * t);
/** Half the width of a trail, metres. */
export const TRAIL = 0.95;

/** Reshapes the loaded map. The main thread and the chunk workers both do this, so what is drawn is what is ridden on. */
export function addAdventure(w, a) {
  if (!a || w.adventure) return w; w.adventure = a; const put = (h) => clamp(Math.round((h - w.hMin) * 200), 0, 65535), near = new Map(), key = (x, z) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`, note = (x, z, r) => { const k = key(x, z); (near.get(k) || near.set(k, []).get(k)).push([x, z, r]); };
  for (const r of a.rapids) {
    const p = r.pts, best = new Map(); for (let i = 0; i < p.length; i += 2) { const x = p[i] / 10, z = p[i + 1] / 10, y = r.level[i / 2] / 100; note(x, z, r.half + 2.2); const I = Math.round((x - w.x0) / w.cell), J = Math.round((z - w.z0) / w.cell); for (let j = J - 4; j <= J + 4; j++) for (let q = I - 4; q <= I + 4; q++) { if (q < 0 || j < 0 || q >= w.gx || j >= w.gz) continue; const d = hyp(w.x0 + q * w.cell - x, w.z0 + j * w.cell - z), k = j * w.gx + q, o = best.get(k); if (!o || d < o[0]) best.set(k, [d, y]); } }
    // a flat bed, then banks that meet the old ground 9 m further out
    for (const [k, [d, y]] of best) { const old = w.H[k] / 200 + w.hMin, t = ease(clamp((d - r.half - 2.8) / 9, 0, 1)); w.H[k] = put(y - 0.12 + (d > r.half + 2.8 ? 0.5 : 0) * (1 - t) + (old - y) * t); }
    for (let i = 0; i < p.length; i += 2) for (let u = -r.half; u <= r.half; u += 2) for (let v = -r.half; v <= r.half; v += 2) { if (hyp(u, v) > r.half) continue; const c = Math.floor((p[i] / 10 + u - w.x0) / 5), e = Math.floor((p[i + 1] / 10 + v - w.z0) / 5); if (c >= 0 && e >= 0 && c < w.gx - 1 && e < w.gz - 1) w.S[e * (w.gx - 1) + c] = 3; }
    w.streams.push([r.half * 10, p]); w.pois?.push([r.name, 'park', Math.round(p[0] / 10), Math.round(p[1] / 10), 8]);
  }
  for (const t of a.trails) { const p = t.pts; for (let i = 0; i < p.length; i += 2) note(p[i] / 10, p[i + 1] / 10, TRAIL + 0.9); for (let i = 0; i + 2 < p.length; i += 24) { const l = [], r = []; for (let k = i; k <= Math.min(p.length - 2, i + 24); k += 2) { const n = Math.min(p.length - 2, k + 2), m = Math.max(0, k - 2), dx = p[n] - p[m], dz = p[n + 1] - p[m + 1], q = hyp(dx, dz) || 1, o = TRAIL * 10; l.push(Math.round(p[k] + (dz / q) * o), Math.round(p[k + 1] - (dx / q) * o)); r.push([Math.round(p[k] - (dz / q) * o), Math.round(p[k + 1] + (dx / q) * o)]); } if (l.length > 2) w.areas.push([DIRT, [...l, ...r.reverse().flat()]]); } w.pois?.push([t.name, 'park', Math.round(p[0] / 10), Math.round(p[1] / 10), 8]); }
  for (const d of a.docks) w.pois?.push([d.name, 'park', Math.round(d.x / 10), Math.round(d.z / 10), 8]);
  // nothing grows in the channels or on the trails
  const T = w.treeBytes; if (T) { const keep = []; for (let i = 0; i < T.length; i += 5) { const x = w.x0 + (T[i] | (T[i + 1] << 8)) / 4, z = w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4, A = Math.floor(x / 16), B = Math.floor(z / 16); let in_ = false; for (let u = -1; u <= 1 && !in_; u++) for (let v = -1; v <= 1 && !in_; v++) for (const q of near.get(`${A + u},${B + v}`) || []) if (hyp(q[0] - x, q[1] - z) < q[2]) { in_ = true; break; } if (!in_) keep.push(i); } if (keep.length * 5 < T.length) { const K = new Uint8Array(keep.length * 5); keep.forEach((i, k) => { for (let b = 0; b < 5; b++) K[k * 5 + b] = T[i + b]; }); w.treeBytes = K; } }
  return w;
}
/** More share scooters join the ones already in town. */
export function addScooters(life, w) { if (w.adventure && !life.adventure) { life.adventure = true; life.stands = [...(life.stands || []), ...w.adventure.scooters]; } return life; }

export const DOCK = 1.5; // half the width of a pier
/** What the update adds to the ground: piers, jumps, helipads and every roof, for whoever comes from above. */
export function addFloors(ground) {
  const { w } = ground, a = w.adventure; if (!a || ground.floors) return; const docks = a.docks.map((d) => ({ x: d.x / 10, z: d.z / 10, s: Math.sin(d.h / 100), c: Math.cos(d.h / 100), len: d.len, y: d.y / 100 })), pads = a.pads.map((p) => ({ x: p.x / 10, z: p.z / 10, y: p.y / 100, r: p.r / 10, b: p.b })), jumps = new Map();
  for (const t of a.trails) for (const [x, z, h, y] of t.jumps) { const j = { x: x / 10, z: z / 10, s: Math.sin(h / 100), c: Math.cos(h / 100), y: y / 100 }, k = `${Math.floor(j.x / 16)},${Math.floor(j.z / 16)}`; (jumps.get(k) || jumps.set(k, []).get(k)).push(j); }
  ground.jumps = jumps; const top = (i) => { const b = w.buildings[i], T = (ground.tops ||= new Map()); if (!T.has(i)) { const p = b[6]; let lo = 1e9, hi = -1e9; for (let k = 0; k < p.length; k += 2) { const y = terrain(w, p[k] / 10, p[k + 1] / 10); lo = Math.min(lo, y); hi = Math.max(hi, y); } T.set(i, (b[0] < 3 ? (lo + hi) / 2 : lo * 0.35 + hi * 0.65) + b[1] / 10); } return T.get(i); };
  /** Whatever man-made floor is under a point at height y, or -Infinity. */
  ground.floor = (x, z, y) => {
    let best = -Infinity; for (const d of docks) { const dx = x - d.x, dz = z - d.z, f = dx * d.s + dz * d.c, l = dx * d.c - dz * d.s; if (f > -0.6 && f < d.len && Math.abs(l) < DOCK && y > d.y - 1.1) best = d.y; }
    const base = terrain(w, x, z); if (y < base + 2.2) return best; for (const p of pads) if (hyp(x - p.x, z - p.z) < p.r && y > p.y - 1.3) best = Math.max(best, p.y); for (const i of ground.near(x, z)) { if (ground.pass.has(i) || w.buildings[i][2] > 0) continue; const h = top(i); if (y > h - 1.1 && h > best && ground.inside(ground.rings?.get(i) || w.buildings[i][6], x * 10, z * 10)) best = h; } return best;
  };
  /** The lip of a jump: earth that rises over 3.4 m and ends. */
  ground.ramp = (x, z) => { const l = jumps.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`); if (!l && !jumps.size) return 0; let best = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of (a || b ? jumps.get(`${Math.floor(x / 16) + a},${Math.floor(z / 16) + b}`) : l) || []) { const dx = x - j.x, dz = z - j.z, f = dx * j.s + dz * j.c, q = Math.abs(dx * j.c - dz * j.s); if (f > -3.4 && f < 0.25 && q < 1.15) { const t = clamp((f + 3.4) / 3.4, 0, 1); best = Math.max(best, j.y * t * t * (1.6 - 0.6 * t)); } } return best; };
}
