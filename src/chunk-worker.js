import { ShapeUtils, Vector2 } from 'three';
import { loadWorld, terrain, surface } from './data.js';
import { prepare, far, near } from './buildings.js';

let w, C; const chunks = new Map();
const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 255); });
const PAL = {
  house: [0xd9d4c7, 0xb9c0bd, 0x8d9a94, 0x6f7f86, 0xc9b99c, 0xa39a86, 0x7d6a55, 0xe6e2d8, 0x596a5f, 0x8a4f3f, 0x9fb0b8, 0x4f5a63],
  roof: [0x4a4744, 0x5b524b, 0x3d4043, 0x65594d, 0x55595a, 0x4b4238], apartment: [0xb8a88c, 0x9a8c7a, 0x8f9a97, 0xc7bda9, 0x7f6a5a, 0x6d7a80],
  campus: [0x9a5a44, 0xa3634b, 0x8f5340], retail: [0xcbbfa8, 0xb59f85, 0xa9aaa3, 0xd4cdbf, 0x99745a], office: [0x9fa6a6, 0xb4b0a6, 0x8b9498], industrial: [0xbcbdb6, 0xa7aca9, 0xcac4b5, 0x8f989b],
}; for (const k in PAL) PAL[k] = PAL[k].map(lin);
const CONCRETE = lin(0xa9a69d), FLAT = [0x8b8a85, 0x76767a, 0x9c9a92].map(lin);
const LAND = { residential: '#66803f', commercial: '#7d8567', industrial: '#85866f', school: '#6a8a3f', farm: '#93954e', park: '#5f8a3c', golf: '#6d9c43', grass: '#739a45', scrub: '#5d7038', wetland: '#66703f', wood: '#3d4f2a', garden: '#5e7a35', sand: '#cbb98a', dirt: '#8f7a5a', playground: '#a07a50', paved: '#a5a29a', parking: '#55565a', track: '#9a4a38', pitch: '#5c9440', court: '#3f6f5f', baseball: '#6c983f', pool: '#2f8fd0', water: '#1c4f7c' };

function buildIndex() {
  C = w.chunk;
  const at = (cx, cz) => { const k = cx * 4096 + cz; let c = chunks.get(k); if (!c) chunks.set(k, (c = { a: [], e: [], b: [], t: [], st: [], l: [], s: [], bus: [], w: [] })); return c; };
  const box = (p, m, f, tag) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
    for (let x = Math.floor((Math.max(a / 10, w.x0) - m) / C); x <= Math.floor((Math.min(c / 10, w.x0 + w.w) + m) / C); x++) for (let z = Math.floor((Math.max(b / 10, w.z0) - m) / C); z <= Math.floor((Math.min(d / 10, w.z0 + w.h) + m) / C); z++) at(x, z)[f].push(tag); };
  w.areas.forEach((a, i) => box(a[1], 2, 'a', i)); w.edges.forEach((e, i) => box(e[9], 14, 'e', i)); w.streams.forEach((s, i) => box(s[1], 6, 'w', i));
  w.buildings.forEach((b, i) => { const r = b[6]; let x = 0, z = 0; for (let k = 0; k < r.length; k += 2) { x += r[k]; z += r[k + 1]; } at(Math.floor(x / (r.length / 2) / 10 / C), Math.floor(z / (r.length / 2) / 10 / C)).b.push(i); });
  const pt = (arr, f) => arr.forEach((s) => at(Math.floor(s[0] / 10 / C), Math.floor(s[1] / 10 / C))[f].push(s)); pt(w.lamps, 'l'); pt(w.stops, 's'); pt(w.bus, 'bus');
  w.stalls.forEach((s) => box([s[0], s[1]], 4, 'st', s));
  const T = w.treeBytes; for (let i = 0; i < T.length; i += 5) { const x = w.x0 + (T[i] | (T[i + 1] << 8)) / 4, z = w.z0 + (T[i + 2] | (T[i + 3] << 8)) / 4; at(Math.floor(x / C), Math.floor(z / C)).t.push(x, z, T[i + 4]); }
  // How far lane markings stop short of each junction.
  w.trim = w.nodes.map(() => null); w.edges.forEach((e, i) => { if (e[2] < 10) for (const n of [e[0], e[1]]) (w.trim[n] ||= []).push(i); });
}
const trimAt = (n, self) => { let c = 0, m = 0; for (const i of w.trim[n] || []) if (i !== self && w.edges[i][2] <= 5) { c++; m = Math.max(m, w.edges[i][6] / 10); } return c >= 2 ? m + 1.5 : 0; };

// ------------------------------------------------------------ growable mesh
class Geo {
  constructor(extra) { this.p = []; this.n = []; this.x = {}; for (const k of extra) this.x[k] = []; this.i = []; }
  get count() { return this.p.length / 3; }
  out(sizes) { const o = { position: [new Float32Array(this.p), 3], normal: [new Float32Array(this.n), 3] }; for (const k in this.x) o[k] = [k === 'color' ? new Uint8Array(this.x[k]) : new Float32Array(this.x[k]), sizes[k], k === 'color']; return { attrs: o, index: this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) }; }
}

// ------------------------------------------------------------ terrain
function terrainMesh(cx, cz, step) {
  const n = C / w.cell / step, ox = cx * C, oz = cz * C, gi = (ox - w.x0) / w.cell, gj = (oz - w.z0) / w.cell, V = n + 1, tot = V * V + 4 * V;
  const pos = new Float32Array(tot * 3), nor = new Float32Array(tot * 3), uv = new Float32Array(tot * 2), idx = [];
  const h = (i, j) => w.H[Math.min(w.gz - 1, Math.max(0, j)) * w.gx + Math.min(w.gx - 1, Math.max(0, i))] / 200 + w.hMin;
  const put = (q, i, j, drop) => { const a = gi + i * step, b = gj + j * step, y = h(a, b); pos.set([i * step * w.cell, y - drop, j * step * w.cell], q * 3); const nx = h(a - step, b) - h(a + step, b), nz = h(a, b - step) - h(a, b + step), ny = 2 * step * w.cell, l = Math.hypot(nx, ny, nz); nor.set([nx / l, ny / l, nz / l], q * 3); uv.set([i / n, 1 - j / n], q * 2); };
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) put(j * V + i, i, j, 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * V + i, b = a + V, c = b + 1, d = a + 1; idx.push(a, b, d, b, c, d); }
  const drop = step * 1.6; let q = V * V; // skirts hide cracks between detail levels
  for (const [f, flip] of [[(k) => [k, 0], 1], [(k) => [k, n], 0], [(k) => [0, k], 0], [(k) => [n, k], 1]]) { for (let k = 0; k < V; k++) { const [i, j] = f(k); put(q + k, i, j, drop); if (k < n) { const [i2, j2] = f(k + 1), a = j * V + i, b = j2 * V + i2, c = q + k, d = c + 1; flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); } } q += V; }
  return { attrs: { position: [pos, 3], normal: [nor, 3], uv: [uv, 2] }, index: new Uint16Array(idx) };
}

// ------------------------------------------------------------ ground texture
function path(g, p) { g.moveTo(p[0] / 10, p[1] / 10); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] / 10, p[i + 1] / 10); }
const NATURAL = new Set(['residential', 'commercial', 'industrial', 'school', 'farm', 'park', 'golf', 'grass', 'scrub', 'wetland', 'wood', 'garden', 'sand', 'dirt']); // shown by the photo instead
function paint(g, src, detail) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.imageSmoothingQuality = 'high'; if (photo) g.drawImage(photo, w.x0, w.z0, w.w, w.h);
  for (const i of src.a) {
    const a = w.areas[i], k = w.kinds[a[0]]; if (photo && NATURAL.has(k)) continue; g.fillStyle = LAND[k]; g.beginPath(); for (let r = 1; r < a.length; r++) { path(g, a[r]); g.closePath(); } g.fill('evenodd');
    if (detail && (k === 'pitch' || k === 'court')) fieldLines(g, a[1], k);
  }
  g.strokeStyle = LAND.water; for (const i of src.w) { const s = w.streams[i]; g.lineWidth = (s[0] / 10) * 2; g.beginPath(); path(g, s[1]); g.stroke(); }
  const layer = (test, col, add = 0) => { const by = new Map(); for (const i of src.e) { const e = w.edges[i]; if (e[8] & 1 || !test(e)) continue; if (!by.has(e[6])) by.set(e[6], []); by.get(e[6]).push(e[9]); } g.strokeStyle = col; for (const [hw, l] of by) { g.lineWidth = hw / 5 + add; g.beginPath(); for (const p of l) path(g, p); g.stroke(); } };
  layer((e) => e[2] === 11, '#8d7b5c'); layer((e) => e[2] <= 1, '#6d7050', 5); layer((e) => e[2] >= 2 && e[2] <= 5, '#8f8f86', 1.6);
  layer((e) => e[2] === 10 || e[2] === 13, '#a9a69c'); layer((e) => e[2] === 12, '#5b5c5e'); layer((e) => e[2] === 15, '#6b6258', 1.6);
  layer((e) => e[2] === 6 || e[2] === 7, '#5a5b5e'); layer((e) => e[2] <= 5, '#4b4c50');
  if (detail) { g.strokeStyle = '#d9d8d0'; g.lineWidth = 0.13; g.lineCap = 'butt'; g.beginPath(); for (const s of src.st) { const a = s[2] / 100, x = s[0] / 10, z = s[1] / 10, fx = Math.sin(a), fz = Math.cos(a); for (const d of [-1.37, 1.37]) { g.moveTo(x + fz * d - fx * 2.5, z - fx * d - fz * 2.5); g.lineTo(x + fz * d + fx * 2.5, z - fx * d + fz * 2.5); } } g.stroke(); }
}
function fieldLines(g, r, k) {
  let best = 0, a = 0, x = 0, z = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = (r[2 * j] - r[2 * i]) / 10, dz = (r[2 * j + 1] - r[2 * i + 1]) / 10, l = Math.hypot(dx, dz); x += r[2 * i] / 10 / n; z += r[2 * i + 1] / 10 / n; if (l > best) { best = l; a = Math.atan2(dz, dx); } }
  let hx = 0, hz = 0; for (let i = 0; i < n; i++) { const dx = r[2 * i] / 10 - x, dz = r[2 * i + 1] / 10 - z; hx = Math.max(hx, Math.abs(dx * Math.cos(a) + dz * Math.sin(a))); hz = Math.max(hz, Math.abs(-dx * Math.sin(a) + dz * Math.cos(a))); }
  if (n > 9 || hx < 5 || hx > 80) return; hx *= 0.93; hz *= 0.93;
  g.save(); g.translate(x, z); g.rotate(a); g.strokeStyle = '#dfe4d6'; g.lineWidth = 0.16; g.strokeRect(-hx, -hz, hx * 2, hz * 2); g.beginPath(); g.moveTo(0, -hz); g.lineTo(0, hz); if (k === 'pitch' && hx > 25) { g.moveTo(9, 0); g.arc(0, 0, 9, 0, 7); for (const s of [-1, 1]) g.rect(s > 0 ? hx - 16 : -hx, -Math.min(20, hz * 0.7), 16, 2 * Math.min(20, hz * 0.7)); } g.stroke(); g.restore();
}
function texture(cx, cz, src, res, detail) {
  const c = new OffscreenCanvas(res, res), g = c.getContext('2d', { alpha: false }), s = res / C; g.fillStyle = '#62783d'; g.fillRect(0, 0, res, res); g.setTransform(s, 0, 0, s, -cx * C * s, -cz * C * s); paint(g, src, detail); return c.transferToImageBitmap();
}

// ------------------------------------------------------------ roads
const DENSE = 5;
function dense(e) { // [x, z, y|null, s]
  const p = e[9], o = [[p[0] / 10, p[1] / 10, e[10] ? e[10][0] / 100 : null, 0]]; let s = 0;
  for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, bx = p[k] / 10, bz = p[k + 1] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const n = Math.max(1, Math.ceil(l / DENSE)); for (let i = 1; i <= n; i++) { const t = i / n; o.push([ax + (bx - ax) * t, az + (bz - az) * t, e[10] ? (e[10][k / 2 - 1] * (1 - t) + e[10][k / 2] * t) / 100 : null, s + l * t]); } s += l; }
  for (let i = 0; i < o.length; i++) { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], c = o[i]; let ux = c[0] - a[0], uz = c[1] - a[1], vx = b[0] - c[0], vz = b[1] - c[1], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (!lu) { ux = vx; uz = vz; lu = lv; } if (!lv) { vx = ux; vz = uz; lv = lu; } ux /= lu || 1; uz /= lu || 1; vx /= lv || 1; vz /= lv || 1; let tx = ux + vx, tz = uz + vz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const m = Math.min(1.6, 1 / Math.max(0.5, tx * ux + tz * uz)); c.push(-tz * m, tx * m); }
  return o;
}
function roadType(e) { const c = e[2]; return c >= 10 ? [3, 5, 6, 7, 4, 8][c - 10] : c <= 4 ? (e[5] ? 2 : 1) : 0; }
const LIFT = [0.1, 0.095, 0.09, 0.085, 0.08, 0.075, 0.065, 0.06, 0, 0, 0.045, 0.04, 0.05, 0.055, 0.125, 0.05];
function ribbon(G, e, ei, pts, own, ox, oz, y) {
  const hw = e[6] / 10, type = roadType(e), m = Math.max(1, Math.ceil(hw / 2)), lift = LIFT[e[2]], len = pts[pts.length - 1][3], marks = type === 1 || type === 2, r0 = marks ? trimAt(e[0], ei) : 0, r1 = marks ? trimAt(e[1], ei) : 0; let last = -1;
  const row = (k) => { const q = pts[k], b = G.count; for (let i = -m; i <= m; i++) { const u = (i / m) * hw, x = q[0] + q[4] * u, z = q[1] + q[5] * u; G.p.push(x - ox, (y ? q[2] : terrain(w, x, z)) + lift, z - oz); G.n.push(0, 1, 0); G.x.rd.push(u, q[3], hw, type); G.x.rm.push(marks ? Math.min(q[3] - r0, len - r1 - q[3]) : 9, e[4]); } return b; };
  let prev = -1; for (let k = 1; k < pts.length; k++) { if (!own((pts[k][0] + pts[k - 1][0]) / 2, (pts[k][1] + pts[k - 1][1]) / 2)) { last = -1; continue; } const a = last === k - 1 ? prev : row(k - 1), b = row(k); last = k; prev = b; for (let i = 0; i < 2 * m; i++) G.i.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); }
}
function roads(cx, cz, src) {
  const G = new Geo(['rd', 'rm']), ox = cx * C, oz = cz * C, own = (x, z) => x >= ox && z >= oz && x < ox + C && z < oz + C, disc = new Map();
  for (const i of src.e) {
    const e = w.edges[i]; if (e[8] & 1 || e[2] === 14 && !(e[8] & 4)) continue; ribbon(G, e, i, dense(e), own, ox, oz, false);
    if (e[2] <= 12) for (const n of [e[0], e[1]]) { const d = disc.get(n); if (!d) disc.set(n, [e[6] / 10, 1, e[2], e[6] / 10]); else { d[1]++; d[3] = Math.min(d[3], e[6] / 10); if (e[6] / 10 > d[0]) d[0] = e[6] / 10; d[2] = Math.min(d[2], e[2]); } }
  }
  for (const [n, d] of disc) { // rounded patches close the wedge gaps where roads meet
    const x = w.nodes[n][0] / 10, z = w.nodes[n][1] / 10; if (!own(x, z)) continue; const r = d[1] > 2 ? d[0] : d[3], N = 14, b = G.count, y = LIFT[d[2]] - 0.018, type = d[2] >= 10 ? [3, 5, 6][d[2] - 10] : 0;
    const v = (px, pz) => { G.p.push(px - ox, terrain(w, px, pz) + y, pz - oz); G.n.push(0, 1, 0); G.x.rd.push(0, 0, r, type); G.x.rm.push(-9, 1); };
    v(x, z); for (let k = 0; k < N; k++) v(x + Math.cos((k / N) * 6.2832) * r, z + Math.sin((k / N) * 6.2832) * r); for (let k = 0; k < N; k++) G.i.push(b, b + 1 + ((k + 1) % N), b + 1 + k);
  }
  return G.count ? G.out({ rd: 4, rm: 2 }) : null;
}
// ------------------------------------------------------------ buildings and bridges
const quad = (B, a, b, c, d, n, col, U, ext) => { const q = B.count; for (const v of [a, b, c, d]) { B.p.push(...v); B.n.push(...n); B.x.color.push(...col); } B.x.bd.push(...U); for (let i = 0; i < 4; i++) B.x.be.push(...ext); B.i.push(q, q + 1, q + 2, q, q + 2, q + 3); };
const tri = (B, a, b, c, col, style, ext) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); const q = B.count; for (const v of [a, b, c]) { B.p.push(...v); B.n.push(...n); B.x.color.push(...col); B.x.bd.push(v[0] + v[2], v[1], 1, style); B.x.be.push(...ext); } B.i.push(q, q + 1, q + 2); };
const slab = (B, a, b, c, d, col, style, ext) => { tri(B, a, b, c, col, style, ext); tri(B, a, c, d, col, style, ext); };
const wall = (B, ax, az, bx, bz, y0, y1, base, col, style, ext) => { const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return; const n = [(bz - az) / l, 0, -(bx - ax) / l]; quad(B, [ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz], n, col, [0, y0 - base, l, style, 0, y1 - base, l, style, l, y1 - base, l, style, l, y0 - base, l, style], ext); };
function box(B, x, z, a, sx, sz, y0, y1, col, style, ext) { const c = Math.cos(a), s = Math.sin(a), P = [[-sx, -sz], [sx, -sz], [sx, sz], [-sx, sz]].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; wall(B, p[0], p[1], q[0], q[1], y0, y1, y0, col, style, ext); } slab(B, [P[0][0], y1, P[0][1]], [P[3][0], y1, P[3][1]], [P[2][0], y1, P[2][1]], [P[1][0], y1, P[1][1]], col, style, ext); }
function buildings(cx, cz, src, detail) {
  const B = new Geo(['color', 'bd', 'be']), T = new Geo(['color', 'bd', 'be']), size = { color: 3, bd: 4, be: 2 }; if (detail) near(B, T, src.b, cx * C, cz * C); else far(B, src.b, cx * C, cz * C);
  bridges(B, cx, cz, src); return [B, T].map((g) => g.count ? g.out(size) : null);
}
function bridges(B, cx, cz, src) {
  const ox = cx * C, oz = cz * C, own = (x, z) => x >= ox && z >= oz && x < ox + C && z < oz + C, ext = [1, 0.5], all = src.e.filter((i) => w.edges[i][8] & 1), D = new Map(all.map((i) => [i, dense(w.edges[i])]));
  const covered = (x, z, y, self) => { for (const i of all) { if (i === self) continue; const hw = w.edges[i][6] / 10 - 0.4, d = D.get(i); for (let k = 1; k < d.length; k++) { const a = d[k - 1], b = d[k]; if (Math.abs(a[2] - y) > 2) continue; const dx = b[0] - a[0], dz = b[1] - a[1], t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz); if (t >= -0.02 && t <= 1.02 && Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < hw) return true; } } return false; };
  for (const i of all) {
    const e = w.edges[i], d = D.get(i), hw = e[6] / 10, foot = e[2] >= 10, th = foot ? 0.45 : 1.1, ph = foot ? 1.05 : 0.85, P = (q, u, y) => [q[0] + q[4] * u - ox, q[2] + y, q[1] + q[5] * u - oz]; let run = 12;
    for (let k = 1; k < d.length; k++) {
      const a = d[k - 1], b = d[k]; run += b[3] - a[3]; if (!own((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      slab(B, P(a, -hw, -th), P(b, -hw, -th), P(b, hw, -th), P(a, hw, -th), CONCRETE, 22, ext);
      for (const s of [-1, 1]) {
        const f = (u0, y0, u1, y1, rev) => { const A = P(a, u0 * s, y0), Q = P(b, u0 * s, y0), R = P(b, u1 * s, y1), T = P(a, u1 * s, y1); (s > 0) !== rev ? slab(B, A, T, R, Q, CONCRETE, 22, ext) : slab(B, A, Q, R, T, CONCRETE, 22, ext); };
        const m = P(a, hw * s, 0), side = e[2] === 15 || covered(m[0] + ox, m[2] + oz, a[2], i); f(hw, -th, hw, side ? 0.08 : ph, false); if (!side) { f(hw - 0.22, 0, hw - 0.22, ph, true); f(hw - 0.22, ph, hw, ph, true); }
      }
      if (run > 26 && k > 1 && k < d.length - 1) { const g = terrain(w, a[0], a[1]); if (a[2] - g > 4 && surface(w, a[0], a[1]) !== 1) { run = 0; const ang = Math.atan2(a[5], a[4]); for (const u of hw > 5 ? [-0.55, 0.55] : [0]) box(B, a[0] + a[4] * u * hw - ox, a[1] + a[5] * u * hw - oz, ang, 0.7, 0.7, g - 1, a[2] - th, CONCRETE, 22, ext); } }
    }
  }
}
function decks(cx, cz, src) { const G = new Geo(['rd', 'rm']), ox = cx * C, oz = cz * C; for (const i of src.e) { const e = w.edges[i]; if (e[8] & 1) ribbon(G, e, i, dense(e), (x, z) => x >= ox && z >= oz && x < ox + C && z < oz + C, ox, oz, true); } return G.count ? G.out({ rd: 4, rm: 2 }) : null; }

// ------------------------------------------------------------ instances
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const mat = (o, k, x, y, z, a, sx, sy, sz) => { const c = Math.cos(a), s = Math.sin(a); o.set([c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1], k * 16); };
function trees(cx, cz, src) {
  const by = [[], [], [], []], ox = cx * C, oz = cz * C; for (let i = 0; i < src.t.length; i += 3) { const x = src.t[i], z = src.t[i + 1]; by[src.t[i + 2] & 3].push([hash(x, z), x, z, (src.t[i + 2] >> 2) * 0.75]); }
  return by.map((l) => { l.sort((a, b) => a[0] - b[0]); const m = new Float32Array(l.length * 16), c = new Float32Array(l.length * 3); l.forEach(([r, x, z, s], i) => { mat(m, i, x - ox, terrain(w, x, z) - 0.15, z - oz, r * 50, ...((k) => [s * k, s, s * k])((s > 22 ? 0.8 : 1) * (0.85 + r * 0.3))); const v = 0.78 + hash(z, x) * 0.44; c.set([v * (0.92 + r * 0.16), v, v * (0.9 + 0.2 * hash(x, 3))], i * 3); }); return { m, c }; });
}
function props(cx, cz, src) {
  const ox = cx * C, oz = cz * C, put = (l, off = 0) => { const m = new Float32Array(l.length * 16); l.forEach((s, i) => { const x = s[0] / 10, z = s[1] / 10; mat(m, i, x - ox, terrain(w, x, z) + off, z - oz, s[2] / 100, 1, 1, 1); }); return m; };
  const cars = src.st.filter((s) => s[3] && s[0] / 10 >= ox && s[1] / 10 >= oz && s[0] / 10 < ox + C && s[1] / 10 < oz + C);
  return { lamps: put(src.l), stops: put(src.s), bus: put(src.bus), cars: [0, 1, 2].map((k) => { const l = cars.filter((c) => c[3] % 3 === k); return { m: put(l, 0.02), id: Uint8Array.from(l, (c) => c[3]) }; }) };
}

let photo = null; const ground = fetch(`${import.meta.env.BASE_URL}data/ground.jpg`).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((b) => { photo = b; }).catch(() => {}); // flat colours if it is missing
let give; const files = new Promise((r) => { give = r; }); // the main thread hands over its download
const ready = Promise.all([files.then((f) => loadWorld(import.meta.env.BASE_URL, undefined, f)), ground]).then(([d]) => { w = d; buildIndex(); prepare(w); w.raw = null; postMessage({ ready: true }); });
self.onmessage = async ({ data: q }) => {
  if (q.files) { give(q.files); return; }
  await ready;
  if (q.type === 'overview') {
    const s = q.res / w.w, c = new OffscreenCanvas(q.res, Math.round(w.h * s)), g = c.getContext('2d', { alpha: false }); g.fillStyle = '#62783d'; g.fillRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, -w.x0 * s, -w.z0 * s);
    paint(g, { a: w.areas.keys(), e: [...w.edges.keys()].filter((i) => w.edges[i][2] <= 5), w: [], st: [] }, false);
    g.fillStyle = '#9a958b'; let n = 0; g.beginPath(); for (const b of w.buildings) { path(g, b[6]); g.closePath(); if (++n % 300 === 0) { g.fill(); g.beginPath(); } } g.fill(); // small batches: one huge path takes seconds
    const t = c.transferToImageBitmap(); postMessage({ id: q.id, tex: t }, [t]); return;
  }
  const src = chunks.get(q.cx * 4096 + q.cz) || { a: [], e: [], b: [], t: [], st: [], l: [], s: [], bus: [], w: [] }, out = { id: q.id };
  if (q.near) { out.terrain = terrainMesh(q.cx, q.cz, 1); out.tex = texture(q.cx, q.cz, src, q.res, true); out.roads = roads(q.cx, q.cz, src); out.props = props(q.cx, q.cz, src); [out.shells, out.parts] = buildings(q.cx, q.cz, src, true); }
  else { out.terrain = terrainMesh(q.cx, q.cz, 4); out.tex = texture(q.cx, q.cz, src, 256, false); [out.buildings] = buildings(q.cx, q.cz, src); out.decks = decks(q.cx, q.cz, src); out.trees = trees(q.cx, q.cz, src); }
  const tr = [out.tex]; const grab = (g) => { if (!g) return; for (const k in g.attrs) tr.push(g.attrs[k][0].buffer); tr.push(g.index.buffer); }; grab(out.terrain); grab(out.roads); grab(out.buildings); grab(out.shells); grab(out.parts); grab(out.decks);
  postMessage(out, tr);
};
