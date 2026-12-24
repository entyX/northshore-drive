// Road surfaces, junction corners and painted lines. Works on plain arrays, so it runs in a worker and in tests.
import { terrain } from './data.js';
export const LIFT = [0.1, 0.095, 0.09, 0.085, 0.08, 0.075, 0.065, 0.06, 0, 0, 0.045, 0.04, 0.05, 0.055, 0.125, 0.05];
const STEP = 5, CELL = 40, BEND = 0.5, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let w;

/** Polyline in metres. Bends become short curves that stay within half a metre of the mapped line. */
function smooth(e) {
  const p = e[9], n = p.length / 2, P = (k) => [p[2 * k] / 10, p[2 * k + 1] / 10], y = (k) => (e[10] ? e[10][k] / 100 : null), o = [[...P(0), y(0)]]; if (e[8] & 1 || e[2] > 7) { for (let k = 1; k < n; k++) o.push([...P(k), y(k)]); return o; }
  for (let k = 1; k < n - 1; k++) {
    const a = P(k - 1), b = P(k), c = P(k + 1), la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]); if (la < 0.05 || lc < 0.05) continue; const ux = (a[0] - b[0]) / la, uz = (a[1] - b[1]) / la, vx = (c[0] - b[0]) / lc, vz = (c[1] - b[1]) / lc, bend = Math.hypot(ux + vx, uz + vz);
    const cut = Math.min(la / 2, lc / 2, 14, (4 * BEND) / Math.max(bend, 0.01)); if (bend < 0.03 || cut < 0.4) { o.push([b[0], b[1], null]); continue; } const m = Math.max(2, Math.ceil(cut / 2)); for (let i = 0; i <= m; i++) { const t = i / m, q = (1 - t) ** 2, r = t * t; o.push([b[0] + ux * cut * q + vx * cut * r, b[1] + uz * cut * q + vz * cut * r, null]); }
  }
  o.push([...P(n - 1), y(n - 1)]); return o;
}
/** [x, z, y or null, distance, offset x, offset z]: moving along the offset by u metres goes u metres to the right. */
export function dense(e) {
  const p = smooth(e), o = [[p[0][0], p[0][1], p[0][2], 0]]; let s = 0;
  for (let k = 1; k < p.length; k++) { const [ax, az, ay] = p[k - 1], [bx, bz, by] = p[k], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const n = Math.max(1, Math.ceil(l / STEP)); for (let i = 1; i <= n; i++) { const t = i / n; o.push([ax + (bx - ax) * t, az + (bz - az) * t, e[10] ? ay * (1 - t) + by * t : null, s + l * t]); } s += l; }
  for (let i = 0; i < o.length; i++) { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], c = o[i]; let ux = c[0] - a[0], uz = c[1] - a[1], vx = b[0] - c[0], vz = b[1] - c[1], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (!lu) { ux = vx; uz = vz; lu = lv; } if (!lv) { vx = ux; vz = uz; lv = lu; } ux /= lu || 1; uz /= lu || 1; vx /= lv || 1; vz /= lv || 1; let tx = ux + vx, tz = uz + vz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const m = Math.min(1.6, 1 / Math.max(0.5, tx * ux + tz * uz)); c.push(-tz * m, tx * m); }
  return o;
}
export const roadType = (e) => (e[2] >= 10 ? [3, 5, 6, 7, 4, 8][e[2] - 10] : e[2] <= 4 ? (e[5] ? 2 : 1) : 0);
/** Direction of travel away from a node, measured over the first few metres. */
function leave(e, n) { const p = e[9], m = p.length / 2, at = (k) => (e[0] === n ? k : m - 1 - k), x = p[2 * at(0)], z = p[2 * at(0) + 1]; let k = 1; while (k < m - 1 && Math.hypot(p[2 * at(k)] - x, p[2 * at(k) + 1] - z) < 60) k++; const dx = p[2 * at(k)] - x, dz = p[2 * at(k) + 1] - z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; }

export function prepareRoads(world) {
  w = world; const nodes = w.nodes.map(() => null), len = new Float32Array(w.edges.length), grid = new Map(), things = new Map();
  const put = (g, x, z, v) => { const k = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL); (g.get(k) || g.set(k, []).get(k)).push(v); };
  w.edges.forEach((e, i) => { const p = e[9]; let l = 0; for (let k = 2; k < p.length; k += 2) l += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10; len[i] = l; if (e[2] >= 10) return; for (const n of [e[0], e[1]]) (nodes[n] ||= []).push(i); if (e[2] > 5) return;
    for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, bx = p[k] / 10, bz = p[k + 1] / 10, hw = e[6] / 10, s = { i, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2, hw, ya: e[10] ? e[10][k / 2 - 1] / 100 : null, yb: e[10] ? e[10][k / 2] / 100 : null }; if (s.l2 < 0.01) continue; for (let x = Math.floor((Math.min(ax, bx) - hw) / CELL); x <= Math.floor((Math.max(ax, bx) + hw) / CELL); x++) for (let z = Math.floor((Math.min(az, bz) - hw) / CELL); z <= Math.floor((Math.max(az, bz) + hw) / CELL); z++) put(grid, x * CELL + 1, z * CELL + 1, s); } });
  for (const l of [w.poles, w.stops, w.yields, w.signs, w.blades, w.lamps, w.bus]) for (const q of l || []) put(things, q[0] / 10, q[1] / 10, [q[0] / 10, q[1] / 10]);
  w.ctl ||= (() => { const m = new Map(); for (const c of w.control || []) if (c[2] < 4) (m.get(c[0]) || m.set(c[0], []).get(c[0])).push(c); return m; })();
  const touch = new Map(); for (const m of w.merges || []) if (m[4]) { const l = seam(m); if (l.length < 2) continue; for (const [i, sg] of [[m[2], m[4]], [m[3], -m[4]]]) { const e = w.edges[i], out = e[0] === m[0]; (touch.get(i) || touch.set(i, []).get(i)).push([out ? 1 : -1, out ? sg : -sg, i === m[2] ? l.at(-1)[6] : l.at(-1)[7], i === m[2] ? l[0][6] - 2 : -1]); } }
  w.rm = { touch, nodes, len, grid, things, arrows: new Map(), flow: new Map((w.merges || []).map((m) => [m[0], m])) }; for (const t of w.turns || []) (w.rm.arrows.get(t[0]) || w.rm.arrows.set(t[0], []).get(t[0])).push(t);
}
const streets = (n) => (w.rm.nodes[n] || []).filter((i) => w.edges[i][2] <= 5);
/** How far lane markings stop short of a junction. */
const trimAt = (n, self) => { if (w.rm.flow.has(n)) return 0; let c = 0, m = 0; for (const i of w.rm.nodes[n] || []) if (i !== self && w.edges[i][2] <= 5) { c++; m = Math.max(m, w.edges[i][6] / 10); } return c >= 2 ? m + 1.5 : 0; };
/** Where the stop line sits, in metres before the end of the edge, or 0. */
const lineAt = (ei, dir) => { const c = w.ctl.get(ei)?.find((q) => q[1] === dir); return c ? c[3] / 10 + 0.3 : 0; };

/** Where a road simply carries on with another width: [width at the node, length of the taper]. */
export function taper(ei, n, share) {
  const e = w.edges[ei], own = e[6] / 10; if (e[2] > 5 || e[0] === e[1]) return null; const l = streets(n); if (l.length !== 2) return null; const f = w.edges[l[0] === ei ? l[1] : l[0]], to = f[6] / 10; if (f === e || e[5] !== f[5] || own <= to + 0.05) return null;
  const a = leave(e, n), b = leave(f, n); if (a[0] * b[0] + a[1] * b[1] > -0.75) return null; return [to, Math.min(w.rm.len[ei] * (share ?? (taper(ei, e[0] === n ? e[1] : e[0], 0) ? 0.45 : 0.9)), 12 + (own - to) * 9)];
}
/** Another street whose surface covers this point at the same height. `beats` decides which of the two may keep its paint. */
function covered(x, z, y, ei, inset, edgeLine) {
  const e = w.edges[ei]; for (const s of w.rm.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || []) {
    if (s.i === ei) continue; const f = w.edges[s.i]; if (!edgeLine && !(f[2] < e[2] || f[2] === e[2] && (f[6] > e[6] || f[6] === e[6] && s.i < ei))) continue; const t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2; if (t < 0 || t > 1) continue; const d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); if (d > s.hw - inset) continue;
    const h = s.ya === null ? terrain(w, x, z) : s.ya + (s.yb - s.ya) * t; if (Math.abs(h - y) < 1.2) return true;
  } return false;
}

function ribbon(G, e, ei, pts, own, ox, oz) {
  const full = e[6] / 10, type = roadType(e), m = Math.max(1, Math.ceil(full / 2)), lift = LIFT[e[2]], len = pts[pts.length - 1][3], marks = type === 1 || type === 2, r0 = marks ? Math.max(trimAt(e[0], ei), lineAt(ei, -1)) || -1 : 0, r1 = marks ? Math.max(trimAt(e[1], ei), lineAt(ei, 1)) || -1 : 0, deck = e[8] & 1; let last = -1;
  const t0 = deck ? null : taper(ei, e[0]), t1 = deck ? null : taper(ei, e[1]), ease = (t) => t * t * (3 - 2 * t), beside = w.rm.touch.get(ei) || [], width = (s) => Math.min(t0 && s < t0[1] ? t0[0] + (full - t0[0]) * ease(s / t0[1]) : full, t1 && len - s < t1[1] ? t1[0] + (full - t1[0]) * ease((len - s) / t1[1]) : full);
  const row = (k) => { const q = pts[k], b = G.count, hw = width(q[3]); for (let i = -m; i <= m; i++) { const u = (i / m) * hw, x = q[0] + q[4] * u, z = q[1] + q[5] * u, y = deck ? q[2] : terrain(w, x, z); G.p.push(x - ox, y + lift, z - oz); G.n.push(0, 1, 0); G.x.rd.push(u, q[3], hw, type); let on = 9; if (marks) { on = Math.min(q[3] - r0, len - r1 - q[3], 6); if (on > -4 && covered(x, z, y, ei, 0.5, Math.abs(i) === m)) on = -Math.max(2, Math.abs(on)); for (const [from, sg, far, near] of beside) { const v = from > 0 ? q[3] : len - q[3]; if (i * sg >= m - 1 && v < far && v > near) on = -6; } } G.x.rm.push(on, e[4]); } return b; };
  let prev = -1; for (let k = 1; k < pts.length; k++) { if (!own((pts[k][0] + pts[k - 1][0]) / 2, (pts[k][1] + pts[k - 1][1]) / 2)) { last = -1; continue; } const a = last === k - 1 ? prev : row(k - 1), b = row(k); last = k; prev = b; for (let i = 0; i < 2 * m; i++) G.i.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); }
}

/** A point `back` metres before the end of an edge in direction `dir`: position, travel direction and deck height. */
function before(e, pts, dir, back) {
  const len = pts[pts.length - 1][3], s0 = dir > 0 ? len - back : back; if (s0 < 0.6 || s0 > len - 0.6) return null; let k = 1; while (k < pts.length - 1 && pts[k][3] < s0) k++; const a = pts[k - 1], b = pts[k], l = b[3] - a[3] || 1, t = (s0 - a[3]) / l;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, ux: ((b[0] - a[0]) / l) * dir, uz: ((b[1] - a[1]) / l) * dir, y: e[8] & 1 ? a[2] + (b[2] - a[2]) * t : null };
}
const painter = (G, q, hw, ox, oz) => (f, r) => { const px = q.x + q.ux * f - q.uz * r, pz = q.z + q.uz * f + q.ux * r; G.p.push(px - ox, (q.y ?? terrain(w, px, pz)) + 0.128, pz - oz); G.n.push(0, 1, 0); G.x.rd.push(0, 0.6, hw, 4); G.x.rm.push(9, 1); };
/** Stop lines, and the row of triangles at a yield. */
function stopLines(G, ei, pts, own, ox, oz) {
  const e = w.edges[ei], hw = e[6] / 10; if (e[2] > 6) return;
  for (const [, dir, kind, back] of w.ctl.get(ei) || []) {
    const q = before(e, pts, dir, back / 10); if (!q || !own(q.x, q.z)) continue; const v = painter(G, q, hw, ox, oz), r0 = e[5] ? 0.55 - hw : 0.25, r1 = hw - 0.55;
    if (kind === 3) for (let r = r0 + 0.15; r + 0.6 < r1; r += 0.9) { const c = G.count; v(0, r); v(0, r + 0.6); v(-0.9, r + 0.3); G.i.push(c, c + 2, c + 1); }
    else { const n = Math.max(1, Math.ceil((r1 - r0) / 2)); for (let i = 0; i <= n; i++) { const r = r0 + ((r1 - r0) * i) / n, c = G.count; v(0, r); v(-0.55, r); if (i) G.i.push(c - 2, c - 1, c, c, c - 1, c + 1); } }
  }
}
// Arrow shapes as convex pieces, [forward, right] in metres. Codes: 1 left, 2 straight on, 4 right.
const STEM = [[0, -0.1], [0, 0.1], [1.75, 0.1], [1.75, -0.1]], AHEAD = [[[1.7, -0.1], [1.7, 0.1], [2.3, 0.1], [2.3, -0.1]], [[2.2, -0.42], [2.2, 0.42], [3.5, 0]]], SIDE = [[[1.15, 0.05], [1.35, 0.05], [1.95, 0.62], [1.7, 0.7]], [[1.45, 0.62], [2.25, 0.62], [1.85, 1.35]]];
const flip = (l) => l.map((q) => q.map(([f, r]) => [f, -r]).reverse());
const facing = (q) => { let a = 0; q.forEach(([f, r], i) => { const n = q[(i + 1) % q.length]; a += f * n[1] - n[0] * r; }); return a > 0 ? q : [...q].reverse(); };
export const arrowPieces = (code) => [STEM, ...(code & 2 ? AHEAD : []), ...(code & 4 ? SIDE : []), ...(code & 1 ? flip(SIDE) : [])].map(facing);
/** Lane centre, metres right of the centre line, for lane i of n counted from the left. */
export function laneCentre(e, i, n) { const hw = e[6] / 10, sh = e[5] && hw > 5 ? 1.6 : 0.55, lw = ((hw - sh) * 2) / Math.max(1, e[4]); return n * lw > (hw - sh) * 2 + 0.1 ? null : hw - sh - (n - 1 - i + 0.5) * lw; }
function arrows(G, ei, pts, own, ox, oz) {
  const e = w.edges[ei], hw = e[6] / 10, len = pts[pts.length - 1][3]; for (const [, dir, codes] of w.rm.arrows.get(ei) || []) { const line = Math.max(lineAt(ei, dir), trimAt(dir > 0 ? e[1] : e[0], ei)); for (const back of [line + 7, line + 32]) {
    if (back > len - 8) continue; const q = before(e, pts, dir, back); if (!q || !own(q.x, q.z)) continue; const v = painter(G, q, hw, ox, oz);
    codes.forEach((c, i) => { const r = laneCentre(e, i, codes.length); if (!c || r === null) return; for (const s of arrowPieces(c)) { const b = G.count; for (const [f, a] of s) v(f, r + a); for (let k = 2; k < s.length; k++) G.i.push(b, b + k, b + k - 1); } });
  } }
}

/** Where a ramp runs beside its road: [[x, z, y or null, along x, along z], ...], the line between the two while their surfaces touch. */
export function seam(m) {
  const [n, , a, b, side] = m, M = w.edges[a], R = w.edges[b], from = (e) => { const p = dense(e); return e[0] === n ? p : p.reverse(); }, A = from(M), B = from(R), o = [], e_s = (q) => Math.abs(q[3] - B[0][3]), sum = (M[6] + R[6]) / 10; if (!side) return o;
  for (const q of B) {
    let best = null; for (let k = 1; k < A.length; k++) { const c = A[k - 1], d = A[k], dx = d[0] - c[0], dz = d[1] - c[1], l = Math.hypot(dx, dz) || 1, t = clamp(((q[0] - c[0]) * dx + (q[1] - c[1]) * dz) / l / l, 0, 1), x = c[0] + dx * t, z = c[1] + dz * t, h = Math.hypot(q[0] - x, q[1] - z); if (!best || h < best.h) best = { h, x, z, ux: dx / l, uz: dz / l, y: c[2] === null ? null : c[2] + (d[2] - c[2]) * t, s: Math.abs(c[3] + (d[3] - c[3]) * t - A[0][3]), end: k === A.length - 1 && t === 1 }; }
    if (best.end || best.h > sum + 0.4) break; if (best.h < sum - 3) continue; const u = side * (M[6] / 10 - (sum - best.h) / 2); o.push([best.x - best.uz * u, best.z + best.ux * u, best.y, best.ux, best.uz, best.h, best.s, e_s(q)]);
  } return o;
}
function seams(G, own, ox, oz) {
  for (const m of w.merges || []) { if (Math.abs(w.nodes[m[0]][0] / 10 - ox - 160) > 460 || Math.abs(w.nodes[m[0]][1] / 10 - oz - 160) > 460) continue; const l = seam(m); let due = 0; for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; due < d; due += 3.6) { const t = due / d, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (!own(x, z)) continue; const v = painter(G, { x, z, ux: a[3], uz: a[4], y: a[2] === null ? null : a[2] + (b[2] - a[2]) * t }, 9, ox, oz), c = G.count; v(0, -0.1); v(0, 0.1); v(1, -0.1); v(1, 0.1); G.i.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); } due -= d; } }
}

/**
 * The paved corner between two neighbouring roads at a node: the point where their kerbs would cross and the rounded kerb.
 * Shrinks until no pole, lamp or sign stands on it. Returns [] or a list of { c, arc: [[x, z], ...], lift }.
 */
export function corners(n) {
  const l = (w.rm.nodes[n] || []).filter((i) => w.edges[i][0] !== w.edges[i][1]); if (l.length < 2 || w.rm.flow.has(n) || l.some((i) => w.edges[i][8] & 1)) return []; const X = w.nodes[n][0] / 10, Z = w.nodes[n][1] / 10, A = l.map((i) => { const e = w.edges[i], [dx, dz] = leave(e, n), t = taper(i, n); return { i, dx, dz, a: Math.atan2(dz, dx), hw: t ? t[0] : e[6] / 10, c: e[2], len: w.rm.len[i] }; }).sort((p, q) => p.a - q.a), out = [];
  A.forEach((p, k) => {
    const q = A[(k + 1) % A.length]; let g = q.a - p.a; if (g <= 0) g += Math.PI * 2; if (g < 0.35 || g > 2.85) return; const sg = Math.sin(g), cg = Math.cos(g), sp = (q.hw + p.hw * cg) / sg, sq = (p.hw + q.hw * cg) / sg; if (sp < -2 || sq < -2) return; const top = Math.max(p.c, q.c), want = top >= 7 ? 2 : top === 6 ? 4 : top === 5 ? 6 : 9, half = Math.tan(g / 2);
    let t = Math.min(want / half, p.len * 0.45 - sp, q.len * 0.45 - sq, 16); const cx = X + p.dx * sp - p.dz * p.hw, cz = Z + p.dz * sp + p.dx * p.hw;
    for (let tries = 0; tries < 6 && t > 0.8; tries++, t *= 0.7) {
      const R = t * half, bx = p.dx + q.dx, bz = p.dz + q.dz, bl = Math.hypot(bx, bz) || 1, far = R / Math.sin(g / 2), ox = cx + (bx / bl) * far, oz = cz + (bz / bl) * far, a0 = Math.atan2(cz + p.dz * t - oz, cx + p.dx * t - ox); let sweep = Math.atan2(cz + q.dz * t - oz, cx + q.dx * t - ox) - a0; sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep)); const m = clamp(Math.ceil(Math.abs(sweep) * 5), 3, 10), arc = Array.from({ length: m + 1 }, (_, i) => [ox + Math.cos(a0 + (sweep * i) / m) * R, oz + Math.sin(a0 + (sweep * i) / m) * R]);
      const gx = Math.floor(cx / CELL), gz = Math.floor(cz / CELL); let hit = false; for (let u = -1; u < 2 && !hit; u++) for (let v = -1; v < 2 && !hit; v++) for (const [x, z] of w.rm.things.get((gx + u) * 65536 + gz + v) || []) { const f = (x - cx) * p.dx + (z - cz) * p.dz, h = (x - cx) * q.dx + (z - cz) * q.dz; if (Math.hypot(x - cx, z - cz) < far + 0.6 && Math.hypot(x - ox, z - oz) > R - 0.6 && f > -0.6 && h > -0.6) { hit = true; break; } }
      if (!hit) { out.push({ c: [cx, cz], arc, lift: LIFT[Math.max(p.c, q.c)] - 0.004 }); break; }
    }
  }); return out;
}
function corner(G, k, ox, oz) { const v = (x, z) => { G.p.push(x - ox, terrain(w, x, z) + k.lift, z - oz); G.n.push(0, 1, 0); G.x.rd.push(0, 0, 9, 0); G.x.rm.push(-9, 1); }, [cx, cz] = k.c, b = G.count; for (const [x, z] of k.arc) { v(cx, cz); v((cx + x) / 2, (cz + z) / 2); v(x, z); } const up = (k.arc[0][0] - cx) * (k.arc[1][1] - cz) - (k.arc[0][1] - cz) * (k.arc[1][0] - cx) < 0; for (let i = 0; i < k.arc.length - 1; i++) { const a = b + i * 3, c = a + 3; for (const [p, q, r] of [[a, a + 1, c + 1], [a + 1, a + 2, c + 2], [a + 1, c + 2, c + 1]]) up ? G.i.push(p, q, r) : G.i.push(p, r, q); } }

export function roads(Geo, cx, cz, C, list) {
  const G = new Geo(['rd', 'rm']), ox = cx * C, oz = cz * C, own = (x, z) => x >= ox && z >= oz && x < ox + C && z < oz + C, disc = new Map();
  for (const i of list) {
    const e = w.edges[i]; if (e[8] & 1 || e[2] === 14 && !(e[8] & 4)) continue; const pts = dense(e); ribbon(G, e, i, pts, own, ox, oz); if (w.ctl.has(i)) stopLines(G, i, pts, own, ox, oz); if (w.rm.arrows.has(i)) arrows(G, i, pts, own, ox, oz);
    if (e[2] <= 12) for (const n of [e[0], e[1]]) { const hw = taper(i, n)?.[0] ?? e[6] / 10, d = disc.get(n); if (!d) disc.set(n, [hw, 1, e[2], hw]); else { d[1]++; d[3] = Math.min(d[3], hw); if (hw > d[0]) d[0] = hw; d[2] = Math.min(d[2], e[2]); } }
  }
  for (const [n, d] of disc) { // rounded patches close the wedge gaps where roads meet, then the corners between them
    const x = w.nodes[n][0] / 10, z = w.nodes[n][1] / 10; if (!own(x, z)) continue; const r = d[1] > 2 && !w.rm.flow.has(n) ? d[0] : d[3], N = 14, b = G.count, y = LIFT[d[2]] - 0.018, type = d[2] >= 10 ? [3, 5, 6][d[2] - 10] : 0;
    const v = (px, pz) => { G.p.push(px - ox, terrain(w, px, pz) + y, pz - oz); G.n.push(0, 1, 0); G.x.rd.push(0, 0, r, type); G.x.rm.push(-9, 1); };
    v(x, z); for (let k = 0; k < N; k++) v(x + Math.cos((k / N) * 6.2832) * r, z + Math.sin((k / N) * 6.2832) * r); for (let k = 0; k < N; k++) G.i.push(b, b + 1 + ((k + 1) % N), b + 1 + k);
    if (d[2] <= 6) for (const k of corners(n)) corner(G, k, ox, oz);
  }
  seams(G, own, ox, oz); return G.count ? G.out({ rd: 4, rm: 2 }) : null;
}
export function decks(Geo, cx, cz, C, list) { const G = new Geo(['rd', 'rm']), ox = cx * C, oz = cz * C, own = (x, z) => x >= ox && z >= oz && x < ox + C && z < oz + C; for (const i of list) { const e = w.edges[i]; if (!(e[8] & 1)) continue; const pts = dense(e); ribbon(G, e, i, pts, own, ox, oz); if (w.ctl.has(i)) stopLines(G, i, pts, own, ox, oz); if (w.rm.arrows.has(i)) arrows(G, i, pts, own, ox, oz); } return G.count ? G.out({ rd: 4, rm: 2 }) : null; }
