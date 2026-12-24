// Finds the separate roof levels of a large building from lidar heights: gyms above classroom wings,
// stair towers, sloping roofs. Each level becomes an upright box with a flat or tilted top.
import { inside } from '../src/wings.js';
const solve = (P) => { const n = P.length; let mx = 0, mz = 0, mh = 0; for (const p of P) { mx += p[0] / n; mz += p[1] / n; mh += p[2] / n; } let a = 0, b = 0, c = 0, d = 0, e = 0; for (const p of P) { const u = p[0] - mx, v = p[1] - mz, w = p[2] - mh; a += u * u; b += u * v; c += v * v; d += u * w; e += v * w; } const D = a * c - b * b, ok = D > 1e-3; return { mx, mz, mh, sx: ok ? (d * c - e * b) / D : 0, sz: ok ? (a * e - b * d) / D : 0 }; };
const over = (f, x, z) => f.mh + f.sx * (x - f.mx) + f.sz * (z - f.mz);
/** Tightest box around the points at one of the wall directions, ignoring a few stray cells. */
function boxOf(P, angles) {
  let best = null; for (const t of angles) { const c = Math.cos(t), s = Math.sin(t), U = P.map((p) => p[0] * c + p[1] * s).sort((a, b) => a - b), V = P.map((p) => -p[0] * s + p[1] * c).sort((a, b) => a - b), k = Math.floor(P.length * 0.015), u0 = U[k] - 0.5, u1 = U[U.length - 1 - k] + 0.5, v0 = V[k] - 0.5, v1 = V[V.length - 1 - k] + 0.5, area = (u1 - u0) * (v1 - v0); if (!best || area < best.area) best = { t, u0, u1, v0, v1, area }; }
  best.fill = P.length / best.area; return best;
}
function boxes(P, angles, depth = 3) {
  const b = boxOf(P, angles); if (b.fill > 0.8 || !depth || P.length < 60) return b.fill > 0.5 ? [[b, P]] : []; const c = Math.cos(b.t), s = Math.sin(b.t); let cut = null;
  for (const k of [0, 1]) { const q = (p) => (k ? -p[0] * s + p[1] * c : p[0] * c + p[1] * s), lo = k ? b.v0 : b.u0, hi = k ? b.v1 : b.u1; for (let m = lo + 4; m < hi - 4; m += 2) { const A = P.filter((p) => q(p) < m), B = P.filter((p) => q(p) >= m); if (A.length < 25 || B.length < 25) continue; const area = boxOf(A, angles).area + boxOf(B, angles).area; if (!cut || area < cut.area) cut = { area, A, B }; } }
  return cut && cut.area < b.area * 0.88 ? [...boxes(cut.A, angles, depth - 1), ...boxes(cut.B, angles, depth - 1)] : b.fill > 0.6 ? [[b, P]] : [];
}
/** cells: [x, z, height above ground]. Returns { base, list: [cx, cz, angle, half u, half v, height, slope u, slope v] } or null. */
export function massing(rings, cells) {
  const R = rings[0], key = (x, z) => Math.floor(x) * 65536 + Math.floor(z), grid = new Map(), use = cells.filter((p) => p[2] > 2.2); if (use.length < 120) return null; for (const p of use) grid.set(key(p[0], p[1]), p);
  const cell = new Map(); for (const p of use) { const N = []; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) { const q = grid.get(key(p[0] + i, p[1] + j)); if (q) N.push(q); } if (N.length < 9) continue; const f = solve(N); let e = 0; for (const q of N) e += (q[2] - over(f, q[0], q[1])) ** 2; cell.set(key(p[0], p[1]), { p, f, e: Math.sqrt(e / N.length), r: 0 }); }
  const regions = []; for (const s of [...cell.values()].sort((a, b) => a.e - b.e)) { if (s.r || s.e > 0.3) continue; const id = regions.length + 1; let f = s.f, P = [s.p], next = 24; s.r = id; for (let q = 0; q < P.length; q++) { const [x, z] = P[q]; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cell.get(key(x + i, z + j)); if (!n || n.r || Math.abs(n.p[2] - over(f, n.p[0], n.p[1])) > 0.45) continue; n.r = id; P.push(n.p); if (P.length >= next) { f = solve(P); next *= 1.6; } } } regions.push(P); }
  const angles = new Set(); for (let i = 0; i < R.length; i++) { const [ax, az] = R[i], [bx, bz] = R[(i + 1) % R.length]; if (Math.hypot(bx - ax, bz - az) > 5) { let t = Math.atan2(bz - az, bx - ax) % (Math.PI / 2); if (t < 0) t += Math.PI / 2; angles.add(Math.round(t * 60) / 60); } } if (!angles.size) return null;
  const parts = regions.filter((P) => P.length >= 28).sort((a, b) => b.length - a.length).slice(0, 14).map((P) => { const f = solve(P); if (Math.hypot(f.sx, f.sz) < 0.045) f.sx = f.sz = 0; return { P, f }; }); if (!parts.length) return null;
  const total = parts.reduce((a, q) => a + q.P.length, 0), low = (q) => { const h = q.P.map((p) => over(q.f, p[0], p[1])).sort((a, b) => a - b); return h[Math.floor(h.length * 0.03)]; }; let base = 1e9; for (const q of parts) if (q.P.length > total * (Math.hypot(q.f.sx, q.f.sz) > 0.2 ? 0.3 : 0.1)) base = Math.min(base, low(q)); if (base > 1e8) base = low(parts[0]); base = Math.max(base, 2.6);
  const list = []; for (const { P, f } of parts) for (const [b, Q] of boxes(P, [...angles])) {
    const c = Math.cos(b.t), s = Math.sin(b.t), at = (u, v) => [u * c - v * s, u * s + v * c], out = (u, v) => !inside(R, ...at(u, v)); if (Q.length < 25) continue;
    for (const [k, d, w] of [['u0', -1, 0], ['u1', 1, 0], ['v0', -1, 1], ['v1', 1, 1]]) { let g = 0; const m = w ? (b.u0 + b.u1) / 2 : (b.v0 + b.v1) / 2; while (g < 1.6 && !(w ? out(m, b[k] + d * (g + 0.1)) : out(b[k] + d * (g + 0.1), m))) g += 0.1; if (g < 1.6) b[k] += d * Math.max(0, g - 0.02); } // reach the outer wall when it is close
    const u = (b.u0 + b.u1) / 2, v = (b.v0 + b.v1) / 2, [cx, cz] = at(u, v), h = over(f, cx, cz), su = f.sx * c + f.sz * s, sv = -f.sx * s + f.sz * c, hu = (b.u1 - b.u0) / 2, hv = (b.v1 - b.v0) / 2; if (h + Math.abs(su) * hu + Math.abs(sv) * hv < base + 0.9 || h > 45 || Math.min(hu, hv) < 1.8) continue; list.push([cx, cz, b.t, hu, hv, h, su, sv]);
  }
  return { base, list };
}
