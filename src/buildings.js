// Building geometry. `far` draws simple shells with shader windows; `near` draws the same shapes with
// modelled windows, doors, garages, porches, trim and eaves. Heights, roof shapes and roof colours
// come from lidar and aerial photos where they were measured (scripts/measure.mjs).
import { ShapeUtils, Vector2 } from 'three';
import { terrain } from './data.js';
import { inside, wings } from './wings.js';

const HOUSE = 0, APARTMENT = 1, CAMPUS = 2, RETAIL = 3, OFFICE = 4, INDUSTRIAL = 5, SHED = 6, CHURCH = 7, GARAGE = 8, CANOPY = 9, GLASSHOUSE = 10, MOBILE = 11;
// Surface styles understood by the building shader. 0 to 11 draw their own windows.
const ROOF = 20, FLATROOF = 21, CONCRETE_S = 22, GABLE = 23, LAP = 24, BRICK = 25, BATTEN = 26, SHAKE = 27, STONE = 28, STUCCO = 29, GLASS = 30, PLAIN = 31, PANEL = 32, LIGHT = 33;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 255); });
const rand = (id, k) => { let h = Math.imul(id + 1, 374761393) ^ Math.imul(k + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// wall, gable or second colour, trim, front door. Muted Pacific Northwest combinations.
const SCHEMES = [
  [0x8f9a92, 0x6f7a72, 0xeeebe2, 0x7a2f27], [0xc9bfa8, 0x8a7a62, 0xf1ede2, 0x2f4a45], [0x5f6f7a, 0x46535c, 0xf0eee8, 0xb0762f], [0xb3a48c, 0x7b6a52, 0xece6d6, 0x4a2c22], [0x7c8574, 0x5a6353, 0xe6e0cf, 0x8a3b28],
  [0xd8d2c4, 0x9aa09a, 0xffffff, 0x27394a], [0x4c5157, 0x3a3e42, 0xe9e7e1, 0xc08a35], [0xa9b4b8, 0x7f8c92, 0xfbfaf6, 0x5b2330], [0x86776a, 0x655a50, 0xe3d9c4, 0x2c4434], [0xe3ddd0, 0xb7a88e, 0xfaf8f2, 0x6b3f2a],
  [0x6b7f78, 0x4f625c, 0xf1eee4, 0x9a4b2c], [0x8f6f61, 0x6f564b, 0xeadfcd, 0x2f3a3a], [0xb9bdb8, 0x8b918d, 0xf7f6f1, 0x31506b], [0x8c7f6d, 0x6a5f50, 0xefe9da, 0x7c2d23], [0x687064, 0x50574c, 0xddd6c2, 0xa8662c], [0xcdc7b8, 0x6f7f86, 0xffffff, 0x3a3a3c],
].map((r) => r.map(lin));
const PAL = { roof: [0x4a4744, 0x5b524b, 0x3d4043, 0x65594d, 0x55595a, 0x4b4238], flat: [0x8b8a85, 0x76767a, 0x9c9a92], brick: [0x7d6156, 0x8c7466, 0x6b554c, 0x9a8878], stone: [0x8d8778, 0x76736b, 0x9a8f7c], campus: [0x7a6353, 0x82695a, 0x6f594a], retail: [0xcbbfa8, 0xb59f85, 0xa9aaa3, 0xd4cdbf, 0x99745a], office: [0x9fa6a6, 0xb4b0a6, 0x8b9498], industrial: [0xbcbdb6, 0xa7aca9, 0xcac4b5, 0x8f989b], awning: [0x7d2a24, 0x24503f, 0x2b3f5e, 0x3b3b3b, 0x8a6a2c] }; for (const k in PAL) PAL[k] = PAL[k].map(lin);
const CONCRETE = lin(0xa9a69d), WHITE = lin(0xeceae3), DARK = lin(0x2b2e30), BRONZE = lin(0x4a443d), METAL = lin(0x8b9092);

let w, scheme, marks;
// What is known about particular buildings, from published descriptions (see README). The 2000 campus buildings are
// "clad in a rich brown brick" under sloping roofs on steel struts, the garages behind them wear wire mesh, and
// Innovation Hall has four storeys, an upright brick skin and a glass ground floor.
const BROWN = 0x65503f, MARKS = [[/\((UW1|UW2)\)$|^CC[12]$|^Library [12]$|^Library Annex$/, { wall: BROWN, struts: true, over: 1.9 }], [/^(North|South) Parking Garage$/, { mesh: true }], [/^Innovation Hall/, { wall: 0x7a5a48, floors: 4, fins: true }], [/^(CC3|Discovery Hall)/, { wall: BROWN }]];
/** Picks a colour scheme for every house so that close neighbours differ. */
export function prepare(world) {
  w = world; marks = new Map(); w.buildings.forEach((b, id) => { const x = b[6][0], z = b[6][1], n = b[3] && w.names[b[3]]; if (n && Math.abs(x) < 5000 && Math.abs(z) < 7000) for (const [re, m] of MARKS) if (re.test(n)) marks.set(id, m); }); scheme = new Uint8Array(w.buildings.length); const grid = new Map();
  w.buildings.forEach((b, id) => { const x = b[6][0] / 10, z = b[6][1] / 10, gx = Math.floor(x / 45), gz = Math.floor(z / 45), used = new Set(); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [px, pz, s] of grid.get(`${gx + i},${gz + j}`) || []) if ((px - x) ** 2 + (pz - z) ** 2 < 2000) used.add(s);
    let s = Math.floor(rand(id, 1) * SCHEMES.length), n = 0; while (used.has(s) && n++ < SCHEMES.length) s = (s + 5) % SCHEMES.length; scheme[id] = s; const k = `${gx},${gz}`; (grid.get(k) || grid.set(k, []).get(k)).push([x, z, s]); });
}

// ------------------------------------------------------------ mesh helpers
const poly = (B, pts, n, col, U, style, ext) => { // flat 3 or 4 sided face, wound to match its normal
  const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0, q = B.count;
  pts.forEach((p, i) => { B.p.push(p[0], p[1], p[2]); B.n.push(n[0], n[1], n[2]); B.x.color.push(col[0], col[1], col[2]); B.x.bd.push(U ? U[i][0] : p[0] + p[2], U ? U[i][1] : p[1], U ? U[i][2] : 1, style); B.x.be.push(ext[0], ext[1]); });
  for (let i = 2; i < pts.length; i++) flip ? B.i.push(q, q + i, q + i - 1) : B.i.push(q, q + i - 1, q + i);
};
const normal = (a, b, c, up) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = (Math.hypot(...n) || 1) * (up && n[1] < 0 ? -1 : 1); return n.map((v) => v / l); };
/** A wall seen from outside: u runs along it, o points out of it. */
const side = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az) || 1e-6, dx = (bx - ax) / l, dz = (bz - az) / l; return { x: ax, z: az, dx, dz, l, n: [dz, 0, -dx] }; };
const pt = (f, u, y, o = 0) => [f.x + f.dx * u + f.n[0] * o, y, f.z + f.dz * u + f.n[2] * o];
const face = (B, f, u0, u1, y0, y1, o, col, style, ext, base = y0, L = f.l, from = 0) => { if (u1 - u0 > 0.02 && y1 - y0 > 0.02) poly(B, [pt(f, u0, y0, o), pt(f, u0, y1, o), pt(f, u1, y1, o), pt(f, u1, y0, o)], f.n, col, [[u0 - from, y0 - base, L], [u0 - from, y1 - base, L], [u1 - from, y1 - base, L], [u1 - from, y0 - base, L]], style, ext); };
/** A bar standing off the wall between two depths, without its hidden back. */
const bar = (B, f, u0, u1, y0, y1, o0, o1, col, style = PLAIN, ext = [9, 0], skip = '') => {
  const p = (u, y, o) => pt(f, u, y, o), d = [f.dx, 0, f.dz]; face(B, f, u0, u1, y0, y1, o1, col, style, ext);
  if (!skip.includes('t')) poly(B, [p(u0, y1, o0), p(u0, y1, o1), p(u1, y1, o1), p(u1, y1, o0)], [0, 1, 0], col, null, style, ext); if (!skip.includes('b')) poly(B, [p(u0, y0, o0), p(u0, y0, o1), p(u1, y0, o1), p(u1, y0, o0)], [0, -1, 0], col, null, style, ext);
  if (!skip.includes('s')) { poly(B, [p(u0, y0, o0), p(u0, y1, o0), p(u0, y1, o1), p(u0, y0, o1)], d.map((v) => -v), col, null, style, ext); poly(B, [p(u1, y0, o0), p(u1, y1, o0), p(u1, y1, o1), p(u1, y0, o1)], d, col, null, style, ext); }
};
/** Window: glass set back behind a frame that stands proud of the wall. Pane width sets the mullions. */
const opening = (T, f, u0, u1, y0, y1, trim, seed, pane = u1 - u0, frame = 0.1, style = GLASS, col = trim, sill = true, reveal = true) => {
  face(T, f, u0, u1, y0, y1, 0.012, col, style, [y1 - y0, seed], y0, pane, u0); const t = frame, o = 0.075;
  const p = (u, y, q) => pt(f, u, y, q), ring = [[u0, y0, u0, y1, -1, 0], [u1, y1, u1, y0, 1, 0], [u0, y1, u1, y1, 0, 1], [u1, y0, u0, y0, 0, -1]];
  for (const [a, b, c, d, su, sy] of ring) { const k = Math.sign(c - a), m = Math.sign(d - b), A = su ? [a + su * t, b - m * t] : [a - k * t, b + sy * t], D = su ? [c + su * t, d + m * t] : [c + k * t, d + sy * t]; // mitred corners
    poly(T, [p(a, b, o), p(A[0], A[1], o), p(D[0], D[1], o), p(c, d, o)], f.n, trim, null, PLAIN, [9, seed]); const out = [f.dx * su, sy, f.dz * su]; poly(T, [p(A[0], A[1], 0), p(A[0], A[1], o), p(D[0], D[1], o), p(D[0], D[1], 0)], out, trim, null, PLAIN, [9, seed]); if (reveal) poly(T, [p(a, b, 0), p(a, b, o), p(c, d, o), p(c, d, 0)], out.map((v) => -v), trim, null, PLAIN, [9, seed]); }
  if (sill) bar(T, f, u0 - t - 0.04, u1 + t + 0.04, y0 - t - 0.05, y0 - t + 0.02, 0, 0.14, trim, PLAIN, [9, seed], 'b');
};
const block = (B, x, z, a, sx, sz, y0, y1, col, style = PLAIN, ext = [9, 0]) => { const c = Math.cos(a), s = Math.sin(a), P = [[-sx, -sz], [sx, -sz], [sx, sz], [-sx, sz]].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); for (let i = 0; i < 4; i++) { const f = side(...P[i], ...P[(i + 1) % 4]); face(B, f, 0, f.l, y0, y1, 0, col, style, ext); } poly(B, P.map((p) => [p[0], y1, p[1]]), [0, 1, 0], col, null, style, ext); };
function cap(B, rings, y, col, style, ext, down) {
  const v = rings.map((r) => r.map((p) => new Vector2(p[0], p[1]))); let f; try { f = ShapeUtils.triangulateShape(v[0].slice(), v.slice(1)); } catch { return; } const all = v.flat(), q = B.count;
  for (const p of all) { B.p.push(p.x, y, p.y); B.n.push(0, down ? -1 : 1, 0); B.x.color.push(...col); B.x.bd.push(p.x, p.y, 1, style); B.x.be.push(...ext); }
  for (const [a, b, c] of f) { const s = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[b].y - all[a].y) * (all[c].x - all[a].x); (s > 0) !== !!down ? B.i.push(q + a, q + c, q + b) : B.i.push(q + a, q + b, q + c); }
}

// ------------------------------------------------------------ what a building is
/** Reads one record into local metres, with measured values filled in. */
function describe(id, ox, oz) {
  const b = w.buildings[id], S = b[0], M = w.measured?.[id] || 0, rings = b.slice(6).map((k) => { const r = []; for (let i = 0; i < k.length; i += 2) r.push([k[i] / 10 - ox, k[i + 1] / 10 - oz]); return r; });
  let lo = 1e9, hi = -1e9; for (const p of rings[0]) { const h = terrain(w, p[0] + ox, p[1] + oz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const home = S === HOUSE || S === SHED || S === MOBILE || S === APARTMENT, ht = b[1] / 10, base = home ? (lo + hi) / 2 : lo * 0.35 + hi * 0.65, seed = b[4] / 255, pick = (a, k = 2) => a[Math.floor(rand(id, k) * a.length)];
  const pitched = home || S === CHURCH ? rings.length === 1 && wings(rings[0]) : null; let roof = pick(pitched ? PAL.roof : PAL.flat);
  if (M && M[0] >= 0) { const c = lin(M[0]), g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, k = pitched ? 0.62 : 0.8 - 0.25 * clamp((g - 90) / 110, 0, 1); // sunlit white roofs are overexposed in the photo
    roof = c.map((v) => clamp(Math.round((v * 0.8 + g * 0.2) * k), 6, 200)); }
  const d = { id, b, S, ht, min: b[2] / 10, seed, rings, lo, hi, base, home, roof, colors: SCHEMES[scheme[id]], pick, r: (k) => rand(id, k), vols: null, mark: marks.get(id) || {}, boxes: [] };
  if (!pitched && M && M.length > 2) for (let i = 2; i < M.length; i += 8) d.boxes.push({ x: M[i] / 10 - ox, z: M[i + 1] / 10 - oz, hu: M[i + 2] / 10, hv: M[i + 3] / 10, h: M[i + 4] / 10, t: M[i + 5] / 1000, su: M[i + 6] / 1000, sv: M[i + 7] / 1000 });
  if (pitched) { const f = rings[0][b[5]], g = f && rings[0][(b[5] + 1) % rings[0].length], list = [], known = []; if (M && M.length > 2) for (let i = 2; i < M.length; i += 7) { const e = M[i + 4] / 10; if (e) known.push(e); list.push([M[i] / 10, M[i + 1] / 10, M[i + 2] / 10, M[i + 3] / 10, e, M[i + 5] / 10, M[i + 6]]); } else for (const q of pitched.out) list.push([...q, 0, 0, 0]);
    // the measuring step works in world metres, this in tile metres: shift along the footprint's own axes
    if (M && M.length > 2) { const u = pitched.back(1, 0), sx = -(ox * u[0] + oz * u[1]), sz = -(-ox * u[1] + oz * u[0]); for (const q of list) { q[0] += sx; q[1] += sx; q[2] += sz; q[3] += sz; } }
    d.front = f ? side(...f, ...g).n : null; d.back = pitched.back; d.vols = list.map(([x0, x1, z0, z1, e, r, k]) => { const long = x1 - x0 >= z1 - z0, sh = Math.min(x1 - x0, z1 - z0), eave = e || (known.length ? Math.min(...known) : ht);
      if (e) return { x0, x1, z0, z1, eave, ridge: r, shape: k > 2 ? 3 : k ? 1 : 0, along: k ? k % 2 === 1 : long };
      return { x0, x1, z0, z1, eave, ridge: eave + Math.min(sh * (S === CHURCH ? 0.42 : S === MOBILE ? 0.1 : S === APARTMENT ? 0.2 : 0.27), 5), shape: S !== CHURCH && seed > 0.62 ? 3 : 1, along: long }; }); tidy(d); }
  return d;
}
/** Evens out small measuring differences, and lets a gable run into the taller roof it meets. */
function tidy(d) {
  const V = d.vols, big = V[0]; if (d.S !== APARTMENT && d.S !== CHURCH && V.some((v) => v.shape)) for (const v of V) if (!v.shape) { const h = Math.min(v.x1 - v.x0, v.z1 - v.z0) / 2, t = Math.min(0.28 * h, 1.2); v.shape = 1; v.along = v.x1 - v.x0 >= v.z1 - v.z0; v.ridge = v.eave + t * 0.6; v.eave -= t * 0.4; }
  for (const v of V) if (v !== big && Math.abs(v.eave - big.eave) < 0.7) { v.ridge += big.eave - v.eave; v.eave = big.eave; } for (const v of V) v.eave = Math.max(v.eave, 2.05);
  for (const v of V) { v.ext = [0, 0]; const [a0, a1, c0, c1] = v.along ? [v.x0, v.x1, v.z0, v.z1] : [v.z0, v.z1, v.x0, v.x1], m = (c0 + c1) / 2; for (const o of V) { if (o === v || o.eave < v.eave - 0.3 || o.ridge < v.ridge - 0.05) continue; const [b0, b1, e0, e1] = v.along ? [o.x0, o.x1, o.z0, o.z1] : [o.z0, o.z1, o.x0, o.x1]; if (m < e0 || m > e1) continue; const reach = Math.min((b1 - b0) / 2, 7); if (Math.abs(b1 - a0) < 0.3) v.ext[0] = Math.max(v.ext[0], reach); if (Math.abs(b0 - a1) < 0.3) v.ext[1] = Math.max(v.ext[1], reach); } }
}
/** The parts of each wing's walls that are not hidden inside another wing: [side, bottom, top, wing, faces the street]. */
function outerWalls(d) {
  const out = [], V = d.vols, has = (v, x, z) => x > v.x0 && x < v.x1 && z > v.z0 && z < v.z1;
  V.forEach((v, i) => { const C = [[v.x0, v.z0], [v.x1, v.z0], [v.x1, v.z1], [v.x0, v.z1]];
    for (let k = 0; k < 4; k++) { const a = C[k], c = C[(k + 1) % 4], horiz = k % 2 === 0, lo = horiz ? Math.min(a[0], c[0]) : Math.min(a[1], c[1]), hi = horiz ? Math.max(a[0], c[0]) : Math.max(a[1], c[1]), cuts = [lo, hi]; for (const o of V) if (o !== v) for (const q of horiz ? [o.x0, o.x1] : [o.z0, o.z1]) if (q > lo + 0.05 && q < hi - 0.05) cuts.push(q); cuts.sort((p, q) => p - q);
      const nx = [0, 1, 0, -1][k], nz = [-1, 0, 1, 0][k], runs = [];
      for (let j = 0; j + 1 < cuts.length; j++) { const m = (cuts[j] + cuts[j + 1]) / 2; if (cuts[j + 1] - cuts[j] < 0.05) continue; const x = horiz ? m : a[0], z = horiz ? a[1] : m; let from = 0, skip = false; V.forEach((o, n) => { if (o === v) return; if (has(o, x + nx * 0.06, z + nz * 0.06)) from = Math.max(from, o.eave); else if (has(o, x - nx * 0.06, z - nz * 0.06) && (o.eave > v.eave || o.eave === v.eave && n < i)) skip = true; }); if (skip || from >= v.eave - 0.05) continue; const last = runs[runs.length - 1]; if (last && last[1] === cuts[j] && last[2] === from) last[1] = cuts[j + 1]; else runs.push([cuts[j], cuts[j + 1], from]); }
      for (const [p, q, from] of runs) { const [s, e] = k < 2 ? [p, q] : [q, p], A = d.back(horiz ? s : a[0], horiz ? a[1] : s), E = d.back(horiz ? e : a[0], horiz ? a[1] : e), f = side(...A, ...E); out.push({ f, from, to: v.eave, v, street: !!d.front && f.n[0] * d.front[0] + f.n[2] * d.front[2] > 0.9 }); } } });
  return out;
}
/** One wing's roof. `detail` adds thickness, soffits and trim. */
function wingRoof(B, T, d, v, detail) {
  const { base, S, roof, colors } = d, ext = [v.eave, d.seed], { along } = v, [a0, a1, c0, c1] = along ? [v.x0, v.x1, v.z0, v.z1] : [v.z0, v.z1, v.x0, v.x1], P = (u, k, y) => { const [x, z] = along ? d.back(u, k) : d.back(k, u); return [x, y, z]; }, top = base + v.eave, o = S === MOBILE || S === SHED ? 0.2 : 0.45;
  if (v.shape === 0) { const y = top + (detail ? 0.12 : 0), e = 0.25, q = [P(a0 - e, c0 - e, y), P(a1 + e, c0 - e, y), P(a1 + e, c1 + e, y), P(a0 - e, c1 + e, y)]; poly(B, q, [0, 1, 0], roof, null, FLATROOF, ext); if (detail) { edge(T, q, 0.22, colors[2]); poly(T, q.map((p) => [p[0], y - 0.22, p[2]]), [0, -1, 0], colors[2], null, PLAIN, ext); } return; }
  const half = (c1 - c0) / 2, slope = (v.ridge - v.eave) / half, ye = top - o * slope, yr = base + v.ridge, m = (c0 + c1) / 2, joins = v.ext[0] || v.ext[1], hip = v.shape === 3 && !joins ? Math.min(half, (a1 - a0) * 0.42) : 0, e0 = a0 - (v.ext[0] || o), e1 = a1 + (v.ext[1] || o), f0 = c0 - o, f1 = c1 + o, r0 = P(hip ? a0 + hip : e0, m, yr), r1 = P(hip ? a1 - hip : e1, m, yr), up = (...q) => poly(B, q, normal(q[0], q[1], q[2], true), roof, null, ROOF, ext);
  const A = P(e0, f0, ye), Q = P(e1, f0, ye), R = P(e1, f1, ye), Z = P(e0, f1, ye); up(A, Q, r1, r0); up(R, Z, r0, r1);
  const accent = S === HOUSE && detail ? [colors[1], d.look.gable] : [S === HOUSE || S === SHED || S === MOBILE ? colors[0] : d.wall, GABLE];
  if (hip) { up(Q, R, r1); up(Z, A, r0); } else for (const u of [a0, a1]) { if (v.ext[u === a0 ? 0 : 1]) continue; const a = P(u, c0, top), c = P(u, c1, top), t = P(u, m, yr - 0.02), n = normal(a, c, t), mid = P((a0 + a1) / 2, m, top); if ((a[0] - mid[0]) * n[0] + (a[2] - mid[2]) * n[2] < 0) n.forEach((q, i) => { n[i] = -q; }); poly(B, [a, c, t], n, accent[0], [[0, v.eave, 1], [2 * half, v.eave, 1], [half, v.ridge, 1]], accent[1], [v.ridge + 9, d.seed]); }
  if (!detail) return; const th = 0.17, drop = (p) => [p[0], p[1] - th, p[2]], trim = colors[2];
  edge(T, hip ? [A, Q, R, Z] : [A, Q], th, trim); if (!hip) { edge(T, [R, Z], th, trim); for (const [p, t, q] of [[A, r0, Z], [Q, r1, R]]) if (!v.ext[p === A ? 0 : 1]) for (const [g, h] of [[p, t], [t, q]]) { const n = p === A ? P(-1, 0, 0) : P(1, 0, 0), z = P(0, 0, 0), nn = [n[0] - z[0], 0, n[2] - z[2]]; poly(T, [g, h, drop(h), drop(g)], nn, trim, null, PLAIN, ext); } }
  const under = (...q) => { const s = q.map(drop), n = normal(s[0], s[1], s[2], true).map((k) => -k); poly(T, s, n, trim, null, PLAIN, ext); }; const wy = (k) => ye + (o - k) * slope; // boards under the overhang
  for (const [c, f] of [[c0, f0], [c1, f1]]) under(P(e0, f, ye), P(e1, f, ye), P(e1, c, wy(0)), P(e0, c, wy(0))); if (hip) for (const [a, e] of [[a0, e0], [a1, e1]]) under(P(e, f0, ye), P(e, f1, ye), P(a, c1, wy(0)), P(a, c0, wy(0))); else for (const [a, e] of [[a0, e0], [a1, e1]]) if (!v.ext[a === a0 ? 0 : 1]) for (const c of [c0, c1]) under(P(e, c, wy(0)), P(e, m, yr), P(a, m, yr), P(a, c, wy(0)));
}
/** Vertical band below a run of roof edge points. */
function edge(T, q, h, col) { const n = q.length, closed = n > 2, cx = q.reduce((a, p) => a + p[0], 0) / n, cz = q.reduce((a, p) => a + p[2], 0) / n; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = q[i], b = q[(i + 1) % n]; let nx = b[2] - a[2], nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (closed && (a[0] + b[0] - 2 * cx) * nx + (a[2] + b[2] - 2 * cz) * nz < 0) { nx = -nx; nz = -nz; } poly(T, [a, b, [b[0], b[1] - h, b[2]], [a[0], a[1] - h, a[2]]], [nx, 0, nz], col, null, PLAIN, [9, 0]); if (!closed) poly(T, [a, b, [b[0], b[1] - h, b[2]], [a[0], a[1] - h, a[2]]], [-nx, 0, -nz], col, null, PLAIN, [9, 0]); } }

// ------------------------------------------------------------ house details
const FAMILIES = [
  { name: 'rambler', wall: LAP, gable: BATTEN, foot: BRICK, frame: 0.07, posts: 'thin' }, { name: 'split', wall: BATTEN, gable: BATTEN, foot: BRICK, frame: 0.07, posts: 'thin' }, { name: 'nineties', wall: LAP, gable: LAP, foot: BRICK, frame: 0.1, posts: 'square' },
  { name: 'craftsman', wall: LAP, gable: SHAKE, foot: STONE, frame: 0.14, posts: 'tapered' }, { name: 'modern', wall: BATTEN, gable: BATTEN, foot: 0, frame: 0.05, posts: 'square', dark: true },
];
function family(d) { // neighbourhoods were built together, so nearby houses usually share a style
  const [x, z] = d.b[6], area = rand(Math.floor(x / 3200) * 977 + Math.floor(z / 3200), 3), k = d.r(4), tall = Math.max(...d.vols.map((v) => v.eave)) > 4.4, pick = k < 0.68 ? area : d.r(5); return FAMILIES[!tall ? (pick < 0.6 ? 0 : pick < 0.85 ? 3 : 4) : pick < 0.2 ? 1 : pick < 0.58 ? 2 : pick < 0.88 ? 3 : 4];
}
function house(B, T, d, ox, oz) {
  const { base, colors, S } = d, plain = S !== HOUSE, L = (d.look = plain ? { wall: S === MOBILE ? BATTEN : LAP, gable: LAP, foot: 0, frame: 0.06, posts: 'thin' } : family(d)), trim = L.dark ? DARK : colors[2], walls = outerWalls(d), ground = (f, u, o = 0.4) => { const p = pt(f, u, 0, o); return terrain(w, p[0] + ox, p[2] + oz); };
  // the street side gets the front door, and a garage if a wing is wide enough
  const street = walls.filter((q) => q.street && !q.from).sort((a, b) => b.f.l - a.f.l); let garage = null, door = null;
  if (S === HOUSE && street.length) { const fits = street.filter((q) => q.f.l > 5.6), low = fits.filter((q) => q.f.l < 8.2).sort((a, b) => a.v.eave - b.v.eave)[0]; garage = d.r(6) < 0.86 && (street.length > 1 || street[0].f.l > 9.5) ? low || fits[0] : null; door = street.find((q) => q !== garage && q.f.l > 1.6) || (garage && garage.f.l > 8.4 ? garage : street.find((q) => q !== garage) || (garage ? null : street[0])); } else if (street.length && S === MOBILE) door = street[0];
  for (const q of walls) {
    const { f, from, to, street: st } = q, top = base + to, y0 = from ? base + from - 0.3 : d.lo - 0.6, ext = [to, d.seed], n = Math.max(1, Math.round(to / 2.85)), fh = to / n, busy = [];
    face(B, f, 0, f.l, y0, top, 0, colors[0], L.wall, ext, base);
    if (!from) { const sill = base + 0.28; if (sill > y0) bar(T, f, 0, f.l, y0, sill, 0, 0.03, CONCRETE, CONCRETE_S, ext, 'bs'); }
    if (!plain) for (const u of [0, f.l]) bar(T, f, u ? u - 0.11 : -0.02, u ? u + 0.02 : 0.11, Math.max(y0, base + 0.28), top - 0.02, 0, 0.035, trim, PLAIN, ext, 'tb');
    if (!plain && n > 1 && L.gable !== BATTEN && !from) bar(T, f, 0, f.l, base + fh - 0.1, base + fh + 0.1, 0, 0.04, trim, PLAIN, ext, 's');
    const fl = (u) => Math.max(base, ground(f, u) - 0.05); // floor level at a door
    if (q === garage) { const wide = Math.min(4.9, f.l - 0.9), left = d.r(8) < 0.5 || door !== q, u0 = door === q ? (left ? 0.5 : f.l - 0.5 - wide) : (f.l - wide) / 2, y = fl(u0 + wide / 2); if (y - base < 0.9 && to > 2.3) { opening(T, f, u0, u0 + wide, y + 0.02, Math.min(y + 2.15, top - 0.2), trim, d.r(9), wide, 0.13, PANEL, L.dark ? lin(0x4a4d4f) : d.r(10) < 0.7 ? WHITE : colors[2], false); busy.push([u0 - 0.35, u0 + wide + 0.35]); for (const u of [u0 - 0.3]) bar(T, f, u - 0.08, u + 0.08, y + 1.75, y + 2.05, 0, 0.16, DARK, LIGHT, [0.3, 1]); } }
    if (q === door) { let u = garage === q ? (busy[0] && busy[0][0] > f.l / 2 ? busy[0][0] / 2 : ((busy[0]?.[1] || 0) + f.l) / 2) : clamp(f.l * (0.3 + 0.4 * d.r(11)), 0.9, f.l - 0.9); if (busy.length && u < busy[0][1] + 0.5 && u > busy[0][0] - 0.5) u = -9; const y = fl(u); if (u > 0.6 && u < f.l - 0.6 && y - base < 1.1) porch(B, T, d, f, u, y, top, L, trim, ground, busy); }
    // windows, floor by floor, skipping any that would be underground
    const below = !from && base - ground(f, f.l / 2) > 2.1; for (let k = below ? -1 : 0; k < n; k++) { const yb = base + k * fh, open = f.l - 0.9; if (k >= 0 && yb < base + from - 0.2 || open < 0.9) continue; const big = st && k === 0, count = Math.min(9, Math.max(1, Math.floor(open / (S === APARTMENT ? 2.7 : st ? 2.9 : 4.1)))), step = open / count;
      for (let i = 0; i < count; i++) { const r = rand(d.id * 31 + i, k * 7 + Math.round(f.l * 10)), c = 0.45 + step * (i + 0.5); if (!st && r < 0.22) continue; const ww = Math.min(step - 0.5, big && r > 0.4 ? 1.75 : r > 0.7 ? 1.5 : r > 0.25 ? 1.1 : 0.75), sill = r > 0.93 && !big ? 1.35 : big ? 0.75 : 0.95, wy0 = yb + sill, wy1 = Math.min(yb + 2.15, top - 0.28); if (ww < 0.5 || wy1 - wy0 < 0.4) continue; if (k === 0 && busy.some(([a, b]) => c + ww / 2 > a && c - ww / 2 < b)) continue; if (k <= 0 && ground(f, c) > wy0 - 0.15) continue; opening(T, f, c - ww / 2, c + ww / 2, wy0, wy1, trim, r, ww > 1.3 ? ww / 2 : ww, L.frame, GLASS, trim, true, !!st); } }
    if (!from && L.foot && st) { let u = 0; for (const [a, b] of [...busy.sort((p, k) => p[0] - k[0]), [f.l, f.l]]) { if (a - u > 0.15) bar(T, f, u, a, base + 0.28, base + (L.foot === STONE ? 0.7 : 0.62), 0, 0.06, d.pick(L.foot === STONE ? PAL.stone : PAL.brick, 7), L.foot, ext, 'b'); u = Math.max(u, b); } }
  }
  for (const v of d.vols) wingRoof(B, T, d, v, true);
  const v = d.vols[0]; if (S === HOUSE && v.shape && v.ridge > v.eave + 0.6) { const len = v.along ? v.x1 - v.x0 : v.z1 - v.z0, m = v.along ? (v.z0 + v.z1) / 2 : (v.x0 + v.x1) / 2, s = v.along ? v.x0 : v.z0, at = (u, c) => v.along ? d.back(s + u, m + c) : d.back(m + c, s + u), ang = Math.atan2(...at(1, 0).map((q, i) => q - at(0, 0)[i]).reverse());
    if (d.r(12) < 0.42) { const [x, z] = at(len * (0.25 + 0.5 * d.r(13)), 1.1); block(T, x, z, ang, 0.42, 0.3, base + v.eave, base + v.ridge + 0.75, d.pick(PAL.brick, 7), BRICK, [99, d.seed]); } for (const k of [0.3, 0.62]) { const [x, z] = at(len * k, -0.9), y = base + v.ridge - 0.9 * (v.ridge - v.eave) / ((v.along ? v.z1 - v.z0 : v.x1 - v.x0) / 2); block(T, x, z, ang, 0.13, 0.13, y - 0.2, y + 0.28, DARK); } }
}
function porch(B, T, d, f, u, y, top, L, trim, ground, busy) {
  const style = d.S === HOUSE, hw = style ? Math.min(1.9, u - 0.15, f.l - u - 0.15) : 0.9, dep = style ? 1.7 : 1.1, r = d.r(14), side2 = r > 0.55 && hw > 1.2; opening(T, f, u - 0.47, u + 0.47, y + 0.04, y + 2.1, trim, d.r(15), 0.94, 0.12, PANEL + 0.5, d.colors[3], false); if (side2) opening(T, f, u + 0.68, u + 1.0, y + 0.25, y + 2.1, trim, d.r(16), 0.32, 0.06, GLASS, trim, false); busy.push([u - Math.max(0.75, side2 ? 0.75 : 0), u + (side2 ? 1.2 : 0.75)]);
  const g = ground(f, u, dep), low = Math.min(g, ground(f, u - hw, dep), ground(f, u + hw, dep)) - 0.2; bar(B, f, u - hw, u + hw, low, y, 0, dep, CONCRETE, CONCRETE_S, [9, 0], 'b'); const steps = Math.min(8, Math.floor((y - g) / 0.17)); for (let i = 1; i <= steps; i++) bar(T, f, u - 0.75, u + 0.75, low, y - i * 0.17, 0, dep + i * 0.28, CONCRETE, CONCRETE_S, [9, 0], 'b');
  bar(T, f, u - 0.76, u - 0.62, y + 1.7, y + 1.98, 0, 0.15, DARK, LIGHT, [0.3, 1]); if (hw < 0.85) return; const ry = Math.min(y + 2.62, top - 0.1); if (ry < y + 2.3) return; // small roof on posts
  const p = (a, h, o) => pt(f, a, h, o), e = 0.22, back = Math.min(ry + 0.55, top + 0.25); const q = [p(u - hw - e, ry, dep + e), p(u + hw + e, ry, dep + e), p(u + hw + e, back, 0), p(u - hw - e, back, 0)]; poly(B, q, normal(q[0], q[1], q[2], true), d.roof, null, ROOF, [9, d.seed]); bar(T, f, u - hw - e, u + hw + e, ry - 0.2, ry, 0, dep + e, trim, PLAIN, [9, 0], 't');
  for (const s of [-1, 1]) { const c = u + s * (hw - 0.14), t = L.posts === 'thin' ? 0.055 : L.posts === 'square' ? 0.1 : 0.12; const [x, , z] = p(c, 0, dep - 0.16), a = Math.atan2(f.dz, f.dx); if (L.posts === 'tapered') block(T, x, z, a, 0.23, 0.23, y, y + 0.95, d.pick(PAL.stone, 7), STONE, [99, d.seed]); block(T, x, z, a, t, t, y + (L.posts === 'tapered' ? 0.95 : 0), ry - 0.18, trim); }
  if (y - g > 0.55) for (const s of [-1, 1]) { const m = side(...[p(u + s * hw, 0, s > 0 ? dep : 0), p(u + s * hw, 0, s > 0 ? 0 : dep)].flatMap((k) => [k[0], k[2]])); for (const h of [0.5, 0.95]) bar(T, m, 0.1, m.l - 0.1, y + h - 0.04, y + h, -0.03, 0.03, trim); }
}

// ------------------------------------------------------------ larger buildings
function apartment(B, T, d, ox, oz, walls) {
  const { base, colors } = d; for (const q of walls) { const { f, from, to } = q, top = base + to, y0 = from ? base + from - 0.3 : d.lo - 0.6, ext = [to, d.seed], n = Math.max(1, Math.round(to / 2.95)), fh = to / n, step0 = d.rings[0].length > 40 ? 5 : 3.5, count = Math.floor((f.l - 0.8) / step0), step = (f.l - 0.8) / Math.max(1, count);
    const second = d.r(20) < 0.6; face(B, f, 0, f.l, y0, base + (second ? fh : 0), 0, second ? d.pick(PAL.brick, 7) : CONCRETE, second ? BRICK : CONCRETE_S, ext, base); face(B, f, 0, f.l, Math.max(y0, base + (second ? fh : 0)), top, 0, colors[0], LAP, ext, base); for (let k = 1; k < n; k++) if (base + k * fh > y0) bar(T, f, 0, f.l, base + k * fh - 0.09, base + k * fh + 0.09, 0, 0.05, colors[2], PLAIN, ext, 's');
    for (let k = 0; k < n; k++) { const yb = base + k * fh; if (yb < base + from - 0.2) continue; for (let i = 0; i < count; i++) { const c = 0.4 + step * (i + 0.5), deck = f.l > 9 && (i + Math.floor(d.seed * 3)) % 3 === 1, r = rand(d.id * 57 + i, k * 11 + Math.round(f.l)), gp = pt(f, c, 0, 0.4), gy = terrain(w, gp[0] + ox, gp[2] + oz); if (gy > yb + (deck ? 0.3 : 0.75)) continue;
      if (deck) { opening(T, f, c - 0.95, c + 0.95, yb + 0.08, yb + 2.15, colors[2], r, 0.95, 0.07, GLASS, colors[2], false); if (k) { bar(B, f, c - 1.45, c + 1.45, yb - 0.18, yb, 0, 1.5, colors[2], PLAIN, ext); for (const h of [0.35, 0.65, 1.0]) bar(T, f, c - 1.45, c + 1.45, yb + h - 0.03, yb + h + 0.02, 1.42, 1.47, DARK, PLAIN, ext, 'bs'); for (const u of [-1.42, -0.5, 0.5, 1.42]) bar(T, f, c + u - 0.025, c + u + 0.025, yb, yb + 1, 1.42, 1.47, DARK, PLAIN, ext, 'tb'); } } else opening(T, f, c - 0.7, c + 0.7, yb + 0.85, yb + 2.2, colors[2], r, 0.7, 0.08); } } }
}
function large(B, T, d, ox, oz) {
  const { S, base, rings, seed } = d, H = d.ht, top = base + H, ext = [H, seed], y0 = d.min ? base + d.min : d.lo - 0.6, fh0 = { [CAMPUS]: 4.1, [RETAIL]: 4.4, [OFFICE]: 3.7, [INDUSTRIAL]: 7, [CHURCH]: 6, [GARAGE]: 3.1 }[S] || 3.6, n = d.mark.floors || Math.max(1, Math.round(H / fh0)), fh = H / n, wall = d.wall, bodies = { [CAMPUS]: BRICK, [RETAIL]: d.r(21) < 0.45 ? BRICK : STUCCO, [OFFICE]: STUCCO, [INDUSTRIAL]: BATTEN, [CHURCH]: BRICK, [GARAGE]: CONCRETE_S }, body = bodies[S] ?? STUCCO, frame = S === OFFICE || S === CAMPUS ? BRONZE : DARK;
  rings.forEach((r, ri) => { for (let i = 0; i < r.length; i++) {
    const f = side(...r[i], ...r[(i + 1) % r.length]); if (f.l < 0.05) continue; const street = ri === 0 && i === d.b[5], g = (u) => { const p = pt(f, u, 0, 0.4); return terrain(w, p[0] + ox, p[2] + oz); }; face(B, f, 0, f.l, y0, top + 0.5, 0, wall, body, [H + 0.5, seed], base);
    bar(T, f, -0.05, f.l + 0.05, top + 0.42, top + 0.6, -0.3, 0.1, S === CAMPUS ? CONCRETE : METAL, PLAIN, ext, 'b'); if (f.l < 1.8) continue; if (!d.min) bar(T, f, 0, f.l, y0, base + 0.35, 0, 0.05, CONCRETE, CONCRETE_S, ext, 'bs');
    for (let k = 0; k < n; k++) { const yb = base + k * fh; if (yb < y0 - 0.2) continue; const buried = (u, y) => k === 0 && g(u) > y - 0.1, id = rand(d.id * 13 + i, k);
      if (S === OFFICE) { const a = 0.5, e = f.l - 0.5; if (e - a > 1 && !buried(f.l / 2, yb + 0.9)) { face(T, f, a, e, yb + 0.9, yb + fh - 0.75, 0.012, frame, GLASS, [fh - 1.65, id], yb + 0.9, 1.5, a); bar(T, f, a - 0.1, e + 0.1, yb + fh - 0.75, yb + fh - 0.55, 0, 0.22, CONCRETE, PLAIN, ext); bar(T, f, a - 0.1, e + 0.1, yb + 0.74, yb + 0.9, 0, 0.16, CONCRETE, PLAIN, ext); for (let u = a; u < e; u += 6) bar(T, f, u - 0.18, u + 0.18, yb + 0.9, yb + fh - 0.75, 0, 0.16, wall, body, ext, 'tb'); } }
      else if (S === RETAIL && k === 0) { const c = Math.max(1, Math.floor(f.l / 5.2)), st = f.l / c, show = street || rand(d.id, i + 40) < 0.4; if (!show) continue; for (let q = 0; q < c; q++) { const a = q * st + 0.45, e = (q + 1) * st - 0.45, m = (a + e) / 2; if (buried(m, base + 0.5)) continue; opening(T, f, a, e, Math.max(base, g(m)) + 0.35, base + Math.min(3.1, fh - 0.9), frame, rand(d.id + q, i), (e - a) / 3, 0.07, GLASS, frame, false); if (d.r(22) < 0.7) awning(B, f, a - 0.2, e + 0.2, base + Math.min(3.5, fh - 0.5), d.pick(PAL.awning, 23)); } bar(T, f, 0.3, f.l - 0.3, base + fh - 0.35, base + fh - 0.15, 0, 0.12, METAL, PLAIN, ext); }
      else if (S === INDUSTRIAL) { const c = Math.floor(f.l / 8); for (let q = 0; q < c; q++) { const m = (q + 0.5) * (f.l / c), z = rand(d.id * 3 + q, i); if (k === 0 && z < 0.5 && !buried(m, base + 0.6)) opening(T, f, m - 1.8, m + 1.8, base + 0.1, base + Math.min(3.9, fh - 1), METAL, z, 3.6, 0.12, PANEL, z < 0.25 ? WHITE : METAL, false); if (k === n - 1 && fh > 5) opening(T, f, m - 2.2, m + 2.2, top - 1.7, top - 0.8, METAL, z, 1.1, 0.06); } }
      else if (S === GARAGE) { const c = Math.max(1, Math.floor(f.l / 8)), st = f.l / c; for (let q = 0; q < c; q++) { const a = q * st + 0.3, e = (q + 1) * st - 0.3; if (e - a < 1 || buried((a + e) / 2, yb + 1.1)) continue; face(T, f, a, e, yb + 1.1, yb + fh - 0.35, 0.02, lin(0x15171a), PLAIN, ext); bar(T, f, a - 0.3, a, yb, yb + fh, 0, 0.2, wall, CONCRETE_S, ext, 'tb'); if (d.mark.mesh && q % 3 !== 2) face(T, f, a - 0.1, e + 0.1, yb + 0.5, yb + fh - 0.1, 0.24, METAL, BATTEN, ext); } bar(T, f, 0, f.l, yb + 0.0, yb + 1.1, 0, 0.14, wall, CONCRETE_S, ext, 's'); }
      else if (d.mark.fins) { const c = Math.max(1, Math.floor(f.l / 1.5)), st = f.l / c; if (k === 0) { const a = 0.5, e = f.l - 0.5, m = Math.max(base, g(f.l / 2)) + 0.2; if (e - a > 1 && fh - m + base > 1.6) opening(T, f, a, e, m, base + fh - 0.5, frame, id, 1.6, 0.08, GLASS, frame, false); } else for (let q = 0; q < c; q++) { const u = q * st; if (rand(d.id + q, k * 3 + i) < 0.68) opening(T, f, u + 0.32, u + st - 0.1, yb + 0.35, yb + fh - 0.35, frame, rand(q, k + i), st, 0.05, GLASS, frame, false, false); bar(T, f, u, u + 0.22, yb, yb + fh, 0, 0.32, wall, BRICK, ext, 'tb'); } }
      else { const tall = S === CHURCH ? 2.6 : S === CAMPUS ? 2.25 : 1.6, ww = S === CHURCH ? 0.9 : S === CAMPUS ? 2.5 : 1.8, gap = S === CAMPUS ? 1.15 : 2, c = Math.floor((f.l - 0.6) / (ww + gap)), st = (f.l - 0.6) / Math.max(1, c), up = Math.min(0.95, fh - tall - 0.4); if (up < 0.2) continue; for (let q = 0; q < c; q++) { const m = 0.3 + (q + 0.5) * st; if (buried(m, yb + up)) continue; opening(T, f, m - ww / 2, m + ww / 2, yb + up, yb + up + tall, frame, rand(d.id * 7 + q, k * 5 + i), ww > 2 ? ww / 3 : ww, 0.06, GLASS, frame, false); } if (S === CAMPUS) { bar(T, f, 0, f.l, yb + up - 0.2, yb + up - 0.05, 0, 0.09, CONCRETE, PLAIN, ext, 's'); if (k) bar(T, f, 0, f.l, yb - 0.2, yb + 0.12, 0, 0.07, CONCRETE, CONCRETE_S, ext, 's'); } } }
  } });
  if (d.min) cap(B, rings, y0, wall, CONCRETE_S, ext, true); cap(B, rings, top, d.roof, FLATROOF, ext);
  rings.forEach((r) => { for (let i = 0; i < r.length; i++) { const f = side(...r[(i + 1) % r.length], ...r[i]); face(B, f, 0, f.l, top, top + 0.5, 0.3, wall, CONCRETE_S, ext); } }); for (const q of d.boxes) level(B, T, d, q, body, frame, fh0); plant(B, d, top, ext);
}
/** A higher roof level standing on the main one. Without T only the outline is drawn. */
function level(B, T, d, q, body, frame, fh0) {
  const { S, seed, wall } = d, c = Math.cos(q.t), s = Math.sin(q.t), y0 = d.base + d.ht, floor = y0 - 0.3, at = (u, v) => [q.x + u * c - v * s, q.z + u * s + v * c], h = (u, v) => Math.max(y0 + 0.1, d.base + q.h + q.su * u + q.sv * v), C = [[-q.hu, -q.hv], [q.hu, -q.hv], [q.hu, q.hv], [-q.hu, q.hv]], tilt = Math.hypot(q.su, q.sv) > 0.001, gym = S === CAMPUS && !d.mark.wall && q.hu * q.hv > 85 && q.h - d.ht > 4;
  for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], f = side(...at(...a), ...at(...b)), ha = h(...a), hb = h(...b), lo = Math.min(ha, hb), H = lo - y0, up = tilt ? 0 : 0.4, ext = [Math.max(0.1, H), seed]; if (Math.max(ha, hb) < y0 + 0.3) continue;
    poly(B, [pt(f, 0, floor), pt(f, 0, ha + up), pt(f, f.l, hb + up), pt(f, f.l, floor)], f.n, wall, [[0, floor - y0, f.l], [0, ha + up - y0, f.l], [f.l, hb + up - y0, f.l], [f.l, floor - y0, f.l]], T ? body : H > 2.8 && !gym ? S : body, ext);
    if (!T || f.l < 2) continue; if (!tilt) bar(T, f, -0.05, f.l + 0.05, lo + 0.3, lo + 0.48, -0.3, 0.1, METAL, PLAIN, ext, 'b'); if (H < 1.7 || S === INDUSTRIAL) continue;
    if (tilt && S === CAMPUS && Math.abs(ha - hb) < 0.4 || gym) { const w = gym ? 4 : 3.2, n = Math.max(1, Math.floor((f.l - 0.6) / w)), st = (f.l - 0.6) / n, rows = gym ? 0 : Math.max(0, Math.floor((H - 3) / fh0)), from = gym ? lo - 1.9 : y0 + rows * fh0 + 0.5, to = lo - 0.55; // tall glazing under the high edge, ordinary storeys below it
      for (let j = 0; j < rows; j++) { for (let k = 0; k < n; k++) opening(T, f, 0.3 + k * st + 0.4, 0.3 + (k + 1) * st - 0.4, y0 + j * fh0 + 0.9, y0 + j * fh0 + 3.1, frame, rand(d.id + k, i * 9 + j), 0.85, 0.06, GLASS, frame, false, false); bar(T, f, 0, f.l, y0 + (j + 1) * fh0 - 0.15, y0 + (j + 1) * fh0 + 0.12, 0, 0.07, CONCRETE, CONCRETE_S, ext, 's'); }
      for (let k = 0; k < n; k++) opening(T, f, 0.3 + k * st + 0.35, 0.3 + (k + 1) * st - 0.35, from, to, frame, rand(d.id + k, i + 60), 1.3, 0.06, GLASS, frame, false, false); continue; }
    const n = Math.floor((H + 0.6) / fh0), k = Math.floor((f.l - 0.6) / 3.8), st = (f.l - 0.6) / Math.max(1, k); for (let j = 0; j < n; j++) for (let m = 0; m < k; m++) { const u = 0.3 + (m + 0.5) * st, yb = y0 + j * (H / n); opening(T, f, u - 1.1, u + 1.1, yb + 0.9, yb + Math.min(2.7, H / n - 0.5), frame, rand(d.id * 5 + m, j * 7 + i), 1.1, 0.06, GLASS, frame, false, false); }
  }
  const o = tilt ? d.mark.over || 0.7 : 0, E = C.map(([u, v]) => { const a = u + Math.sign(u) * o, b = v + Math.sign(v) * o, p = at(a, b); return [p[0], d.base + q.h + q.su * a + q.sv * b + (tilt ? 0.25 : 0), p[1]]; }), n = normal(E[0], E[1], E[2], true), ext = [q.h, seed]; poly(B, E, n, d.roof, null, FLATROOF, ext);
  if (!tilt || !T) return; poly(T, E.map((p) => [p[0], p[1] - 0.25, p[2]]), n.map((v) => -v), WHITE, null, PLAIN, ext); edge(T, E, 0.25, METAL);
  if (d.mark.struts) for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], f = side(...at(...a), ...at(...b)); if (f.l < 12 || Math.abs(h(...a) - h(...b)) > 1) continue; const y = h(...a), g = Math.round(f.l / 6.5); for (let k = 0; k <= g; k++) { const u = 0.4 + (k * (f.l - 0.8)) / g, r = d.base + q.h + q.su * ((a[0] + b[0]) / 2 + (a[0] === b[0] ? Math.sign(a[0]) * 1.6 : 0)) + q.sv * ((a[1] + b[1]) / 2 + (a[1] === b[1] ? Math.sign(a[1]) * 1.6 : 0)); beam(T, pt(f, u, Math.max(y0 - 1.5, y - 2.2), 0.02), pt(f, u, r, 1.6), 0.08, METAL); } }
}
/** Thin square bar between two points. */
function beam(T, a, b, r, col) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[2]) || 1, sx = (d[2] / l) * r, sz = (-d[0] / l) * r, m = Math.hypot(...d), ux = (-d[0] * d[1]) / (l * m) * r, uy = (l / m) * r, uz = (-d[2] * d[1]) / (l * m) * r, c = (p, i, j) => [p[0] + sx * i + ux * j, p[1] + uy * j, p[2] + sz * i + uz * j]; for (const [i, j, k, q] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) { const n = [sx * (i + k) + ux * (j + q), uy * (j + q), sz * (i + k) + uz * (j + q)].map((v) => v / (2 * r)); poly(T, [c(a, i, j), c(b, i, j), c(b, k, q), c(a, k, q)], n, col, null, PLAIN, [9, 0]); } }
const awning = (B, f, u0, u1, y, col) => { const p = (u, h, o) => pt(f, u, h, o), q = [p(u0, y, 0), p(u1, y, 0), p(u1, y - 0.55, 1.1), p(u0, y - 0.55, 1.1)], n = normal(q[0], q[1], q[2], true); poly(B, q, n, col, null, PLAIN, [9, 0]); poly(B, q.map((v) => [v[0], v[1] - 0.02, v[2]]), n.map((v) => -v), col, null, PLAIN, [9, 0]); face(B, f, u0, u1, y - 0.78, y - 0.55, 1.1, col, PLAIN, [9, 0]); };
function plant(B, d, top, ext) { // vents and air handlers on flat roofs
  const { S, seed, rings } = d; if (S < CAMPUS || S > INDUSTRIAL || d.ht < 4) return; const r = rings[0]; let mx = 0, mz = 0; for (const p of r) { mx += p[0] / r.length; mz += p[1] / r.length; } let rad = 1e9; for (const p of r) rad = Math.min(rad, Math.hypot(p[0] - mx, p[1] - mz)); const a = Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]); if (rad < 7 || !inside(r, mx, mz)) return;
  for (let k = 0; k < Math.min(5, rad / 5); k++) { const x = mx + (d.r(30 + k) - 0.5) * rad, z = mz + (d.r(40 + k) - 0.5) * rad; if (inside(r, x, z) && !d.boxes.some((q) => Math.hypot(x - q.x, z - q.z) < Math.hypot(q.hu, q.hv) + 1.5) && rings.slice(1).every((q) => !inside(q, x, z))) block(B, x, z, a, 1.1 + seed, 0.9 + (k % 2) * 0.8, top, top + 1.1 + (k % 3) * 0.3, METAL, CONCRETE_S, ext); }
}
function canopy(B, d) { const { rings, base, ht, seed, lo } = d, top = base + ht, t0 = top - 0.5, ext = [ht, seed], r = rings[0], col = lin(0xd8d6cf); for (let i = 0; i < r.length; i++) { const f = side(...r[i], ...r[(i + 1) % r.length]); face(B, f, 0, f.l, t0, top, 0, col, CONCRETE_S, ext); if (r.length < 9) block(B, r[i][0] * 0.88 + (r[0][0] + r[2][0]) * 0.06, r[i][1] * 0.88 + (r[0][1] + r[2][1]) * 0.06, 0, 0.14, 0.14, lo - 0.3, t0, CONCRETE, CONCRETE_S, ext); } cap(B, rings, top, d.roof, FLATROOF, ext); cap(B, rings, t0, col, CONCRETE_S, ext, true); }
const bodyColor = (d) => d.mark.wall ? lin(d.mark.wall) : d.S === CAMPUS ? d.pick(PAL.campus) : d.S === RETAIL || d.S === CHURCH ? d.pick(PAL.retail) : d.S === OFFICE ? d.pick(PAL.office) : d.S === INDUSTRIAL ? d.pick(PAL.industrial) : d.S === GARAGE ? CONCRETE : d.S === GLASSHOUSE ? lin(0xbfd4d0) : d.colors[0];

// ------------------------------------------------------------ entry points
/** Light shells: walls whose windows are drawn in the shader. */
export function far(B, ids, ox, oz) {
  for (const id of ids) { const d = describe(id, ox, oz), { S, base, seed } = d; d.wall = bodyColor(d); if (S === CANOPY) { canopy(B, d); continue; }
    if (d.vols) { for (const q of outerWalls(d)) face(B, q.f, 0, q.f.l, q.from ? base + q.from - 0.3 : d.lo - 0.6, base + q.to, 0, d.wall, S + (q.street ? 0.5 : 0), [q.to, seed], base); for (const v of d.vols) wingRoof(B, null, d, v, false); continue; }
    const top = base + d.ht, y0 = d.min ? base + d.min : d.lo - 0.6, ext = [d.ht, seed]; d.rings.forEach((r) => { for (let i = 0; i < r.length; i++) { const f = side(...r[i], ...r[(i + 1) % r.length]); if (f.l > 0.05) face(B, f, 0, f.l, y0, top, 0, d.wall, S + (r === d.rings[0] && i === d.b[5] ? 0.5 : 0), ext, base); } }); if (d.min) cap(B, d.rings, y0, d.wall, CONCRETE_S, ext, true); cap(B, d.rings, top, S === GLASSHOUSE ? d.wall : d.roof, S === GLASSHOUSE ? 10 : FLATROOF, ext); for (const q of d.boxes) level(B, null, d, q, S === INDUSTRIAL ? BATTEN : S === OFFICE || S === RETAIL ? STUCCO : BRICK, null, 4); plant(B, d, top, ext); }
}
/** Full detail. B holds the shapes that cast shadows, T the small parts that do not. */
export function near(B, T, ids, ox, oz) {
  for (const id of ids) { const d = describe(id, ox, oz); d.wall = bodyColor(d); const { S } = d; if (S === CANOPY) canopy(B, d); else if (S === GLASSHOUSE) far(B, [id], ox, oz); else if (d.vols && S !== APARTMENT && S !== CHURCH) house(B, T, d, ox, oz); else if (S === APARTMENT) { d.look = { gable: LAP }; const walls = d.vols ? outerWalls(d) : d.rings.flatMap((r) => r.map((p, i) => ({ f: side(...p, ...r[(i + 1) % r.length]), from: 0, to: d.ht }))).filter((q) => q.f.l > 0.05); apartment(B, T, d, ox, oz, walls); if (d.vols) for (const v of d.vols) wingRoof(B, T, d, v, true); else { cap(B, d.rings, d.base + d.ht, d.roof, FLATROOF, [d.ht, d.seed]); for (const q of walls) bar(T, q.f, -0.05, q.f.l + 0.05, d.base + d.ht - 0.1, d.base + d.ht + 0.35, -0.25, 0.1, d.colors[2]); } }
    else { const v = d.vols; if (v) { d.look = { gable: STUCCO }; d.ht = Math.max(...v.map((q) => q.eave)); } large(B, T, d, ox, oz); if (v) for (const q of v) wingRoof(B, T, d, q, true); } }
}
