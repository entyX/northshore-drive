/**
 * Pop Keeney Stadium, 18315 Bothell Way NE. The places and heights of the field, both roofed grandstands, the three block buildings,
 * the entry, the fence round the turf, the goalposts and the scoreboard were measured on the 2021 King County laser scan and the
 * public aerial photo; the light towers' height is from the builder's account of the 2010 rebuild, and all but one stand where they
 * most likely are. Rows, doors, counters and colours are made to suit; stadium.js draws it. Its own frame: +x east, +z south, 0, 0 the middle of the field.
 */
export const NAME = 'Pop Keeney Stadium', H = -0.0515, O = [-1476.5, 20.6, -318.3], F = O[1];
const S = Math.sin(H), C = Math.cos(H), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const out = (x, z) => [O[0] + C * x + S * z, O[2] - S * x + C * z], into = (X, Z) => [(X - O[0]) * C - (Z - O[2]) * S, (X - O[0]) * S + (Z - O[2]) * C];
/** The plain blocks the map has in these places, by the first corner of each: they make way for the real thing. */
const BLOCKS = [[-15125, -3456], [-14381, -3461], [-14303, -3755], [-14369, -3831], [-14298, -2844], [-14370, -3434], [-14557, -3783]];
/** Grandstands. s: which side; f: front of the walkway; y0 its height; rows of `deep` metres rising `rise`; roof heights at the front and back edge. */
export const STANDS = [
  { id: 'home', s: -1, f: 37.3, walk: 1.8, z0: -25.4, z1: 30.7, y0: 1.2, n: 18, deep: 0.8, rise: 0.32, roof: [36.2, 11.2, 54.4, 10.5], stairs: [-16, 2.6, 21], len: 2, ramp: null },
  { id: 'visitors', s: 1, f: 38.2, walk: 1.8, z0: -27.1, z1: 28.2, y0: 1.6, n: 12, deep: 0.8, rise: 0.36, roof: [36.9, 12.1, 50.4, 11.1], stairs: [-19, -5], len: 2.5, ramp: [5.2, 24.6] },
];
for (const t of STANDS) { t.first = t.f + t.walk; t.back = t.first + t.n * t.deep; const g = 1.3, k = 5, l = (t.z1 - t.z0 - g * k - 0.6) / (k + 1); t.aisles = Array.from({ length: k }, (_, i) => t.z0 + 0.3 + (i + 1) * l + i * g + g / 2); t.parts = Array.from({ length: k + 1 }, (_, i) => [t.z0 + 0.3 + i * (l + g), t.z0 + 0.3 + i * (l + g) + l]); }
/** Height of row i above the field. */
/** Steps from the hill up to the gates behind the home stand: middle, half width, where they start and how high the hill is there. */
export const HILL = [[-12.5, 1.5, 56.2, 5.84], [15.5, 1.5, 57.3, 5.8]];
export const rowY = (t, i) => t.y0 + t.rise * (i + 1);
/** Block buildings with one-way roofs: [x0, z0, x1, z1, low roof, high roof, which side is high]. */
export const HUTS = { snacks: [-3, -74, 22.8, -62.3, 3.9, 5.5, 'n'], north: [36.9, -48.9, 48.8, -29.8, 3.8, 5.5, 'e'], south: [37, 31.4, 48.4, 50.4, 3.8, 5.5, 'e'] };
export const BOOTHS = [[41.1, -60.2], [33.2, -66.4]], TURF = [-33.4, -59.7, 33.4, 58.4], CUT = 4.5, BOARD = [-15.9, 61.4], TOWERS = [[-56.4, -34], [-55.2, -7], [-56.4, 35], [51.8, -28.4], [52.2, 0.5], [51.6, 29.8]];
/** In front of the main entrance, looking in. */
export const GATE = (() => { const [[ax, az], [bx, bz]] = BOOTHS, l = Math.hypot(ax - bx, az - bz), nx = -(bz - az) / l, nz = (bx - ax) / l, k = nx > 0 ? 1 : -1, [x, z] = out((ax + bx) / 2 + nx * k * 7, (az + bz) / 2 + nz * k * 7); return { x, z, h: H + Math.atan2(-nx * k, -nz * k) }; })();
/** Windows of the snack stand: x of each, along its south face. */
export const COUNTERS = [2.2, 7.4, 12.6]; export const SNACKS = { z: -62.3 };
/** Gaps in the fence round the turf: [x or z, side]. */
const GATES = [['w', -9], ['w', 12], ['e', -11], ['e', 27.5], ['n', 8], ['n', -14]], WIDE = 2.6;
const OUTER = [[[-39.5, 60.4], [-10.7, 60.8]], [[-7.2, 60.9], [31.6, 62.6]], [[31.7, 61], [44.8, 60.6]], [[-18.4, -72.3], [-25, -65.3]], [[-29, -61], [-32.7, -37]], [[-32.7, -37], [-37, -32]]];

/** True inside the grounds, with `m` metres added round them. */
export const near = (X, Z, m = 0) => { const [x, z] = into(X, Z); return Math.abs(x) < 58 + m && z > -78 - m && z < 66 + m; };
/** Before anything is built from the map: the blocks go, the field is made level, the bank under the home stand gets room for its seats. Runs in the page and in its workers alike. */
export function clearStadium(w) {
  if (w.stadium) return w; const gone = BLOCKS.map(([x, z]) => w.buildings.findIndex((b) => b[6][0] === x && b[6][1] === z)); if (gone.includes(-1)) return w; w.stadium = { rings: gone.map((i) => w.buildings[i][6]) };
  for (const i of gone) { const b = w.buildings[i], [x, z] = b[6]; b[0] = 9; b[1] = 1; b[6] = [x, z, x + 1, z, x + 1, z + 1, x, z + 1]; }
  const [t] = STANDS, put = (h) => Math.round((h - w.hMin) * 200); for (let j = Math.floor((O[2] - 84 - w.z0) / w.cell); j <= (O[2] + 74 - w.z0) / w.cell; j++) for (let i = Math.floor((O[0] - 66 - w.x0) / w.cell); i <= (O[0] + 60 - w.x0) / w.cell; i++) {
    const q = j * w.gx + i, [x, z] = into(w.x0 + i * w.cell, w.z0 + j * w.cell); if (x > -37.5 && x < 53 && z > -66 && z < 61.5 && !(x < -36.5 && z > 36)) w.H[q] = put(F); else if (x <= -37.5 && x > -53.5 && z > t.z0 - 2 && z < t.z1 + 2) w.H[q] = Math.min(w.H[q], put(F + clamp(-x - 44, 0, 9) * 0.36)); }
  const T = w.treeBytes, keep = []; if (T) { let n = 0; const has = (x, z) => x > -55 && x < 51.5 && z > -75 && z < 62 && !(x < -34 && z < -27) && !(x < -34 && z > 32); for (let i = 0; i < T.length; i += 5) { const X = w.x0 + (T[i] | (T[i + 1] << 8)) / 4, Z = w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4; if (Math.abs(X - O[0]) < 85 && Math.abs(Z - O[2]) < 95 && has(...into(X, Z))) n++; else keep.push(i); } if (n) { const K = new Uint8Array(keep.length * 5); keep.forEach((i, k) => { for (let b = 0; b < 5; b++) K[k * 5 + b] = T[i + b]; }); w.treeBytes = K; } }
  // nothing the map or the street rules put here stays in the way, and no grass comes up through the paving
  const mine = (X, Z) => { if (Math.abs(X - O[0]) > 85 || Math.abs(Z - O[2]) > 95) return false; const [x, z] = into(X, Z); return x > -53.5 && x < 51 && z > -75.5 && z < 60.4 && !(x < -37 && (z < t.z0 - 1 || z > t.z1 + 1)); }; for (const { things: T } of w.sites || []) for (const k in T) if (Array.isArray(T[k]) && T[k].length && typeof T[k][0]?.[0] === 'number' && typeof T[k][0][1] === 'number') T[k] = T[k].filter((q) => !mine(q[0], q[1])); for (const k of ['lamps', 'poles', 'signs', 'stalls']) if (w[k]) w[k] = w[k].filter((q) => !mine(q[0] / 10, q[1] / 10));
  if (w.S) for (let j = 0; j < 40; j++) for (let i = 0; i < 36; i++) { const a = Math.floor((O[0] - 88 - w.x0) / 5) + i, b = Math.floor((O[2] - 98 - w.z0) / 5) + j, X = w.x0 + a * 5 + 2.5, Z = w.z0 + b * 5 + 2.5, [x, z] = into(X, Z); if (mine(X, Z)) w.S[b * (w.gx - 1) + a] = Math.abs(x) < 31 && z > -57 && z < 57 ? 0 : 2; }
  if (!w.pois.some((p) => p[0] === NAME)) w.pois.push([NAME, 'civic', Math.round(O[0]), Math.round(O[2]), 13]); return w;
}

/** What stops a walker or a car: [ax, az, bx, bz, half thickness, top, bottom], heights above the field. */
export function wallsOf() {
  const W = [], seg = (ax, az, bx, bz, t, top, bot = -2) => W.push([ax, az, bx, bz, t, top, bot]), box = (x0, z0, x1, z1, top) => { seg(x0, z0, x1, z0, 0.1, top); seg(x1, z0, x1, z1, 0.1, top); seg(x1, z1, x0, z1, 0.1, top); seg(x0, z1, x0, z0, 0.1, top); };
  for (const t of STANDS) { const s = t.s, gaps = [...t.stairs.map((z) => [z - 1.1, z + 1.1]), ...(t.ramp ? [[t.ramp[0] - 1.6, t.ramp[0]]] : [])].sort((a, b) => a[0] - b[0]); let z = t.z0; for (const [a, b] of [...gaps, [t.z1, t.z1]]) { seg(s * t.f, z, s * t.f, a, 0.06, t.y0 + 1.05); z = b; }
    for (const e of [t.z0, t.z1]) { seg(s * t.f, e, s * t.first, e, 0.06, t.y0 + 1.05); for (let i = 0; i < t.n; i += 3) seg(s * (t.first + i * t.deep), e, s * (t.first + Math.min(t.n, i + 3) * t.deep), e, 0.06, rowY(t, Math.min(t.n - 1, i + 2)) + 1.05); }
    if (s > 0) seg(s * t.back, t.z0, s * t.back, t.z1, 0.08, rowY(t, t.n - 1) + 1.4); else for (const [a, b] of [[t.z0, -14], [-11, 14], [17, t.z1]]) seg(s * t.back, a, s * t.back, b, 0.06, rowY(t, t.n - 1) + 1.05);
    for (const q of t.stairs) for (const e of [-1.1, 1.1]) seg(s * t.f, q + e, s * (t.f - t.len), q + e, 0.04, t.y0 + 0.9); if (t.ramp) { const [a, b] = t.ramp; seg(s * (t.f - 1.65), a - 1.6, s * (t.f - 1.65), b, 0.04, t.y0 + 0.95); seg(s * (t.f - 1.65), a - 1.6, s * t.f, a - 1.6, 0.04, t.y0 + 0.95); }
    for (const p of posts(t)) seg(p[0], p[1], p[0], p[1] + 0.01, 0.13, 13); }
  for (const h of Object.values(HUTS)) box(h[0], h[1], h[2], h[3], h[5]); for (const [x, z] of BOOTHS) box(x - 1.25, z - 1.25, x + 1.25, z + 1.25, 5);
  const [x0, z0, x1, z1] = TURF, side = (k, a, b, put) => { const cuts = GATES.filter((g) => g[0] === k).map((g) => g[1]).sort((p, q) => p - q); let at = a; for (const c of cuts) { put(at, c - WIDE / 2); at = c + WIDE / 2; } put(at, b); }; side('w', z0 + CUT, z1 - CUT, (a, b) => seg(x0, a, x0, b, 0.05, 1.25)); side('e', z0 + CUT, z1 - CUT, (a, b) => seg(x1, a, x1, b, 0.05, 1.25)); side('n', x0 + CUT, x1 - CUT, (a, b) => seg(a, z0, b, z0, 0.05, 1.25)); seg(x0 + CUT, z1, x1 - CUT, z1, 0.05, 1.25); for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) seg(a, b - Math.sign(b) * CUT, a - Math.sign(a) * CUT, b, 0.05, 1.25);
  W.turf = W.length; for (const [a, b] of OUTER) seg(...a, ...b, 0.06, 2.4); for (const e of [-1, 1]) seg(0, e * 56.4, 0, e * 56.41, 0.12, 4); for (const e of [-3.1, 3.1]) seg(BOARD[0] + e, BOARD[1], BOARD[0] + e, BOARD[1] + 0.01, 0.2, 9); return W;
}
/** Roof posts of a stand, behind the walkway and at the back, beside the aisles and never in one. */
export const posts = (t) => { const o = [], n = 6; for (let i = 0; i <= n; i++) { let z = t.z0 + 0.5 + ((t.z1 - t.z0 - 1) * i) / n; const a = t.aisles.find((q) => Math.abs(q - z) < 0.95); if (a !== undefined) z = a + (z < a ? -0.98 : 0.98); o.push([t.s * (t.first + 0.1), z], [t.s * (t.back - 0.25), z]); } return o; };
/** Height of a stand's roof above the field at x, or Infinity. */
const roofAt = (x, z) => { for (const t of STANDS) { const u = x * t.s, [a, ha, b, hb] = t.roof; if (u > a && u < b && z > t.z0 - 0.6 && z < t.z1 + 0.6) return ha + ((hb - ha) * (u - a)) / (b - a); } return Infinity; };

/** Floors, steps, benches and walls, for the game and for tests. */
export function addStadium(ground) {
  const w = ground.w; if (!w.stadium) return null; const deck = (x0, z0, x1, z1, ha, hb, hw) => { const [ax, az] = out(x0, z0), [bx, bz] = out(x1, z1), s = { ax, az, bx, bz, ha: F + ha - 0.07, hb: F + hb - 0.07, hw, e: -1, dx: bx - ax, dz: bz - az }; s.l2 = s.dx * s.dx + s.dz * s.dz; const c = new Set(), l = Math.sqrt(s.l2), n = Math.ceil(l / 8), m = hw + 1; for (let i = 0; i <= n; i++) for (const p of [-m, 0, m]) for (const q of [-m, 0, m]) c.add(`${Math.floor((ax + (s.dx * i) / n + p) / 40)},${Math.floor((az + (s.dz * i) / n + q) / 40)}`); for (const k of c) (ground.decks.get(k) || ground.decks.set(k, []).get(k)).push(s); };
  for (const t of STANDS) {
    const s = t.s, a = t.z0 + 0.7, b = t.z1 - 0.7; deck(s * (t.f + t.walk / 2), a, s * (t.f + t.walk / 2), b, t.y0, t.y0, t.walk / 2); for (let i = 0; i < t.n; i++) { const u = t.first + (i + 0.5) * t.deep, y = rowY(t, i); deck(s * u, a, s * u, b, y, y, t.deep / 2); for (const [p, q] of t.parts) deck(s * (u + 0.24), p + 0.7, s * (u + 0.24), q - 0.7, y + 0.42, y + 0.42, 0.1); }
    for (const z of t.stairs) deck(s * (t.f - t.len), z, s * (t.f + 0.1), z, 0.05, t.y0, 1.05); if (t.ramp) { deck(s * (t.f - 0.82), t.ramp[1], s * (t.f - 0.82), t.ramp[0], 0.03, t.y0, 0.78); deck(s * (t.f - 0.82), t.ramp[0], s * (t.f - 0.82), t.ramp[0] - 0.9, t.y0, t.y0, 0.8); }
  }
  { const [t] = STANDS, top = rowY(t, t.n - 1); for (const [z, hw, x, y] of HILL) deck(t.s * x, z, t.s * (t.back - 0.2), z, y + 0.03, top, hw); }
  const W = wallsOf(), cells = new Map(), R = 6; W.forEach((q, i) => { const n = Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 3) || 1, got = new Set(); for (let k = 0; k <= n; k++) for (const a of [-1.4, 1.4]) for (const b of [-1.4, 1.4]) got.add(`${Math.floor((q[0] + ((q[2] - q[0]) * k) / n + a) / R)},${Math.floor((q[1] + ((q[3] - q[1]) * k) / n + b) / R)}`); for (const c of got) (cells.get(c) || cells.set(c, []).get(c)).push(i); });
  (ground.extra ||= []).push((X, Z, r, Y) => { // the deepest wall here, as Ground.hit gives it
    if (Math.abs(X - O[0]) > 75 || Math.abs(Z - O[2]) > 90) return null; const x = (X - O[0]) * C - (Z - O[2]) * S, z = (X - O[0]) * S + (Z - O[2]) * C, y = Y - F; let best = null; for (const i of cells.get(`${Math.floor(x / R)},${Math.floor(z / R)}`) || []) { const q = W[i]; if (y > q[5] - 0.25 || y + 1.7 < q[6]) continue; const dx = q[2] - q[0], dz = q[3] - q[1], k = clamp(((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - q[0] - dx * k, ez = z - q[1] - dz * k, d = Math.hypot(ex, ez) || 0.001, dep = r + q[4] - d; if (dep <= 0 || best && dep <= best[2]) continue; best = [(C * ex + S * ez) / d, (-S * ex + C * ez) / d, dep]; } return best; });
  const old = ground.ceiling; ground.ceiling = (X, Z) => { if (Math.abs(X - O[0]) < 62 && Math.abs(Z - O[2]) < 40) { const h = roofAt(...into(X, Z)); if (h < 1e4) return F + h; } return old ? old(X, Z) : Infinity; }; return { floor: F, walls: W };
}
/** Every place to sit: { x, y, z, h, stand, row }, in the world, feet on the row's floor. */
export function seats() { const o = []; for (const t of STANDS) for (let i = 0; i < t.n; i++) for (const [a, b] of t.parts) for (let z = a + 0.35; z < b - 0.2; z += 0.56) { const [X, Z] = out(t.s * (t.first + (i + 0.5) * t.deep + 0.2), z); o.push({ x: X, y: F + rowY(t, i), z: Z, h: H - (t.s * Math.PI) / 2, stand: t.id, row: i }); } return o; }
