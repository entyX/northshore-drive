// Measures every building from the lidar height maps and aerial photo (npm run measure).
// Needs data/raw/lidar and data/raw/aerial, and public/data/buildings.json.gz from map:build.
// Output: public/data/measured.json.gz, one entry per building in the same order:
//   0, or [roof colour 0xRRGGBB or -1, wall height dm or 0, then per roof part: x0, x1, z0, z1 (dm, in the
//   footprint's own rotated frame, see wings()), eave dm, ridge dm, shape]
// Large buildings instead list boxes standing on the lowest roof: centre x, z, half length, half width,
// height (all dm), angle, slope along the length, slope along the width (all three in thousandths).
// Shapes: 0 flat, 1 gable with the ridge along x, 2 gable with the ridge along z, 3 hip along x, 4 hip along z.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { unproject } from './area.mjs';
import { inside, wings } from '../src/wings.js';
import { massing } from './massing.mjs';
const RAW = new URL('../data/raw/', import.meta.url), PUB = new URL('../public/data/', import.meta.url), X0 = -5440, Z0 = -8000, W = 8960, H = 11840;
const shared = (f) => { const b = readFileSync(new URL(f, RAW)), s = new SharedArrayBuffer(b.length); new Uint8Array(s).set(b); return s; }, raw = isMainThread ? { hi: shared('lidar/hi.bin'), lo: shared('lidar/lo.bin'), gr: shared('lidar/ground.bin'), photo: shared('aerial/photo.bin') } : workerData.raw;
const hi = new Uint16Array(raw.hi), lo = new Uint16Array(raw.lo), gr = new Uint16Array(raw.gr), photo = new Uint8Array(raw.photo), pm = JSON.parse(readFileSync(new URL('aerial/photo.json', RAW))), buildings = JSON.parse(gunzipSync(readFileSync(new URL('buildings.json.gz', PUB))));
const at = (m, x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i < 0 || j < 0 || i >= W || j >= H ? 0 : m[j * W + i]; }, metres = (v) => (v - 10000) / 100;
const n16 = 2 ** pm.z, pixel = (x, z) => { const [la, ln] = unproject(x, z), r = (la * Math.PI) / 180, i = Math.floor((((ln + 180) / 360) * n16 - pm.x0) * 256), j = Math.floor((((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n16 - pm.y0) * 256); if (i < 0 || j < 0 || i >= pm.w || j >= pm.h) return null; const q = (j * pm.w + i) * 3; return [photo[q], photo[q + 1], photo[q + 2]]; };
const med = (a, k = 0.5) => { a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * k))]; };
const edgeDist = (r, x, z) => { let d = 1e9; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };

/** Fits h = c - s * |distance from the ridge line|, dropping outliers such as branches and chimneys. */
function fit(pts, k, mid) { let use = pts, c = 0, s = 0; for (let it = 0; it < 3; it++) { const n = use.length; let a = 0, b = 0, aa = 0, ab = 0; for (const p of use) { const d = Math.abs(p[k] - mid); a += d; b += p[2]; aa += d * d; ab += d * p[2]; } const D = n * aa - a * a; s = D > 1e-6 ? Math.max(0, -(n * ab - a * b) / D) : 0; c = (b + s * a) / n; const e = (p) => Math.abs(p[2] - c + s * Math.abs(p[k] - mid)), lim = Math.max(0.35, 3 * med(use.map(e))), next = pts.filter((p) => e(p) < lim); if (next.length < Math.max(5, pts.length * 0.5)) break; use = next; } let cost = 0; for (const p of pts) cost += Math.min(1.5, Math.abs(p[2] - c + s * Math.abs(p[k] - mid))); return { c, s, cost: cost / pts.length }; }
/** Best simple roof over one rectangle. */
function roofOf(P, [x0, x1, z0, z1]) {
  if (P.length < 6) return null; const seen = P.map((p) => p[2]).sort((a, b) => a - b), peak = seen[Math.floor((P.length - 1) * 0.98)], foot = seen[0]; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, alongX = fit(P, 1, mz), alongZ = fit(P, 0, mx), level = med(P.map((p) => p[2]), 0.55); let flat = 0; for (const p of P) flat += Math.min(1.5, Math.abs(p[2] - level)); flat /= P.length;
  if (Math.min(x1 - x0, z1 - z0) < 3 || P.length < 14) return { cost: flat, eave: level, ridge: level, shape: 0 }; // too little to tell a slope
  const x = alongX.cost <= alongZ.cost * (x1 - x0 >= z1 - z0 ? 1.1 : 0.9), g = x ? alongX : alongZ, half = (x ? z1 - z0 : x1 - x0) / 2, rise = Math.min(g.s, 1.15) * half; if (rise < 0.4 || g.cost > flat * 0.85) return { cost: flat, eave: level, ridge: level, shape: 0 };
  let shape = x ? 1 : 2; const ha = (x ? x1 - x0 : z1 - z0) / 2, u = (p) => Math.abs(x ? p[0] - mx : p[1] - mz), v = (p) => Math.abs(x ? p[1] - mz : p[0] - mx), near = P.filter((p) => v(p) < half * 0.4), end = near.filter((p) => u(p) > ha * 0.72).map((p) => p[2]), core = near.filter((p) => u(p) < ha * 0.4).map((p) => p[2]); if (end.length > 2 && core.length > 2 && med(core) - med(end) > rise * 0.3) shape += 2;
  const ridge = Math.min(g.c, peak + 0.2); return { cost: g.cost, eave: Math.min(ridge - 0.3, Math.max(g.c - rise, foot - 0.6)), ridge, shape }; // never past what was seen
}
/** Splits a rectangle where the roof clearly changes level, such as a two-storey part beside a garage. */
function roofParts(P, R, depth = 2) {
  const whole = roofOf(P, R); if (!whole) return [[R, null]]; if (!depth || P.length < 24 || whole.cost < 0.22) return [[R, whole]]; let best = null;
  for (const k of [0, 1]) for (let c = R[2 * k] + 3; c <= R[2 * k + 1] - 3; c += 1) { const A = P.filter((p) => p[k] < c), B = P.filter((p) => p[k] >= c), ra = [...R], rb = [...R]; ra[2 * k + 1] = c; rb[2 * k] = c; const a = roofOf(A, ra), b = roofOf(B, rb); if (!a || !b) continue; const cost = (a.cost * A.length + b.cost * B.length) / P.length; if (!best || cost < best.cost) best = { cost, A, B, ra, rb }; }
  return best && best.cost < whole.cost * 0.62 && whole.cost - best.cost > 0.12 ? [...roofParts(best.A, best.ra, depth - 1), ...roofParts(best.B, best.rb, depth - 1)] : [[R, whole]];
}

const STEP = 500, tally = { height: 0, colour: 0, flat: 0, gable: 0, hip: 0, parts: 0, bad: 0 };
function measure(b) {
  const S = b[0], rings = b.slice(6).map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; }), R = rings[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of R) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const within = (x, z) => inside(R, x, z) && !rings.slice(1).some((r) => inside(r, x, z)), around = [], roof = [], cols = [];
  for (let z = Math.floor(z0) - 5.5; z < z1 + 6; z++) for (let x = Math.floor(x0) - 5.5; x < x1 + 6; x++) {
    const d = edgeDist(R, x, z); if (!within(x, z)) { if (d < 5.5 && d > 0.8) { const g = at(gr, x, z); if (g) around.push(metres(g)); } continue; } if (d < 0.7) continue;
    const l = at(lo, x, z), h = at(hi, x, z); if (l) roof.push([x, z, metres(l), h && h - l > 150]); if (d > 1 && !(l && h - l > 150)) { const c = pixel(x, z); if (c) { const lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; if (lum > 52 && c[1] - (c[0] + c[2]) / 2 < 9) cols.push(c); } }
  }
  let rgb = -1; if (cols.length >= 5) { rgb = 0; for (let k = 0; k < 3; k++) rgb = rgb * 256 + med(cols.map((c) => c[k])); tally.colour++; }
  let wallH = 0; const parts = [];
  if (around.length >= 6 && roof.length >= 6 && !b[2]) {
    const g = med(around), clear = roof.filter((p) => !p[3]), use = (clear.length > roof.length * 0.35 ? clear : roof).map(([x, z, h]) => [x, z, h - g]).filter((p) => p[2] > 1.4);
    if (use.length >= Math.max(5, roof.length * 0.3)) {
      const pitched = (S === 0 || S === 1 || S === 6 || S === 7 || S === 11) && rings.length === 1 ? wings(R) : null; wallH = med(use.map((p) => p[2]), pitched ? 0.3 : 0.55);
      if (pitched) { const [ox, oz] = pitched.back(1, 0), c = ox, s = oz, L = use.map(([x, z, h]) => [x * c + z * s, -x * s + z * c, h]), eaves = [];
        for (const W of pitched.out) for (const [q, f] of roofParts(L.filter((p) => p[0] > W[0] && p[0] < W[1] && p[1] > W[2] && p[1] < W[3]), W)) { tally.parts++; let e = 0, g2 = 0, shape = 0; if (f && f.cost < 0.8 && f.ridge > 2.3 && f.ridge < 40) { e = Math.max(f.eave, Math.min(2.2, f.ridge - 0.3)); g2 = f.ridge; shape = f.shape; eaves.push(e); tally[shape ? shape > 2 ? 'hip' : 'gable' : 'flat']++; } else tally.bad++; parts.push(...q.map((v) => Math.round(v * 10)), Math.round(e * 10), Math.round(g2 * 10), shape); }
        if (eaves.length) wallH = Math.max(...eaves); }
      else if (S >= 2 && S <= 5 || S === 10) { const m = massing(rings, use); if (m && m.list.length) { wallH = m.base; tally.levels = (tally.levels || 0) + m.list.length; for (const [x, z, t, hu, hv, h, su, sv] of m.list) parts.push(...[x, z, hu, hv, h].map((v) => Math.round(v * 10)), ...[t, su, sv].map((v) => Math.round(v * 1000))); } }
      if (wallH > 1.9 && wallH < 60) tally.height++; else wallH = 0;
    }
  }
  return rgb < 0 && !wallH ? 0 : [rgb, Math.round(wallH * 10), ...(wallH ? parts : [])];
}
if (!isMainThread) parentPort.on('message', (k) => { if (k < 0) { parentPort.postMessage({ tally }); return parentPort.close(); } parentPort.postMessage({ k, rows: buildings.slice(k, k + STEP).map(measure) }); });
else { // small batches handed out as threads become free; order does not affect the result
  const out = new Array(buildings.length), sum = {}; let next = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, () => new Promise((done, fail) => { const t = new Worker(new URL(import.meta.url), { workerData: { raw } }), give = () => { t.postMessage(next < buildings.length ? next : -1); next += STEP; }; t.on('error', fail); t.on('message', (m) => { if (m.tally) { for (const k in m.tally) sum[k] = (sum[k] || 0) + m.tally[k]; return done(); } m.rows.forEach((r, i) => { out[m.k + i] = r; }); give(); }); give(); })));
  const gz = gzipSync(JSON.stringify(out), { level: 9 }); writeFileSync(new URL('measured.json.gz', PUB), gz); console.log(buildings.length, 'buildings', JSON.stringify(sum), (gz.length / 1e3).toFixed(0), 'kB');
}
