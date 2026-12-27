/**
 * The water itself: how far each spot is from the shore, how deep it is, which way it runs, and the waves on it. No drawing here.
 * The map stores water as 5 m cells and its surface as part of the ground, so that surface is the level a hull floats at.
 */
import { surface, terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot, WATER = 3, C = 5;

export class Waters {
  constructor(w) {
    this.w = w; const W = (this.W = w.gx - 1), S = w.S, cells = []; this.t = 0; this.index = new Map(); for (let i = 0; i < S.length; i++) if (S[i] === WATER) { this.index.set(i, cells.length); cells.push(i); }
    const n = cells.length, D = (this.dist = new Float32Array(n).fill(1e9)), B = (this.body = new Int32Array(n).fill(-1)), at = this.index; this.cells = cells; const side = [1, -1, W, -W];
    // distance to land, going outwards ring by ring
    let ring = []; for (let k = 0; k < n; k++) if (side.some((s) => !at.has(cells[k] + s))) { D[k] = 0.5; ring.push(k); } while (ring.length) { const next = []; for (const k of ring) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const q = at.get(cells[k] + a + b * W), d = D[k] + (a && b ? 1.414 : 1); if (q !== undefined && d < D[q] - 1e-3) { D[q] = d; next.push(q); } } ring = next; }
    this.sizes = []; for (let k = 0; k < n; k++) { if (B[k] >= 0) continue; const id = this.sizes.length, l = [k]; B[k] = id; for (let i = 0; i < l.length; i++) for (const s of side) { const q = at.get(cells[l[i]] + s); if (q !== undefined && B[q] < 0) { B[q] = id; l.push(q); } } this.sizes.push(l.length); }
    this.main = this.sizes.indexOf(Math.max(0, ...this.sizes));
    // the way to the lake: the river runs along it
    const R = (this.run = new Float32Array(n).fill(-1)); let wave = []; for (let k = 0; k < n; k++) if (B[k] === this.main && D[k] > 9) { R[k] = 0; wave.push(k); } while (wave.length) { const next = []; for (const k of wave) for (const s of side) { const q = at.get(cells[k] + s); if (q !== undefined && R[q] < 0) { R[q] = R[k] + 1; next.push(q); } } wave = next; }
    this.rapids = (w.adventure?.rapids || []).map((r) => new Rapid(r));
  }
  cell(x, z) { const { w } = this, i = Math.floor((x - w.x0) / C), j = Math.floor((z - w.z0) / C); return i < 0 || j < 0 || i >= this.W || j >= w.gz - 1 ? undefined : this.index.get(j * this.W + i); }
  *edges() { const { w } = this; for (let k = 0; k < this.cells.length; k++) if (this.dist[k] < 1) { const c = this.cells[k]; yield [w.x0 + ((c % this.W) + 0.5) * C, w.z0 + (Math.floor(c / this.W) + 0.5) * C, this.body[k]]; } }
  size(id) { return this.sizes[id] || 0; }
  id(x, z) { const k = this.cell(x, z); return k === undefined ? -1 : this.body[k]; }
  /** Metres from the shore, 0 on land, smooth between cells. */
  shore(x, z) { const u = (x - this.w.x0) / C - 0.5, v = (z - this.w.z0) / C - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (a, b) => { if (a < 0 || b < 0 || a >= this.W) return -0.5; const k = this.index.get(b * this.W + a); return k === undefined ? -0.5 : this.dist[k]; }; return Math.max(0, (q(i, j) * (1 - f) * (1 - g) + q(i + 1, j) * f * (1 - g) + q(i, j + 1) * (1 - f) * g + q(i + 1, j + 1) * f * g) * C); }
  /** The most open water within 25 m. */
  wide(x, z) { let m = 0; for (let a = -25; a <= 25; a += 5) for (let b = -25; b <= 25; b += 5) m = Math.max(m, this.shore(x + a, z + b)); return m; }
  rapid(x, z) { for (const r of this.rapids) { const q = r.at(x, z); if (q) return q; } return null; }
  wet(x, z) { return surface(this.w, x, z) === WATER; }
  depth(x, z) { const q = this.rapids.length && this.rapid(x, z); if (q) return clamp((q.half - Math.abs(q.off)) * 0.5, 0, 1.3); const d = this.shore(x, z); return d <= 0 ? 0 : Math.min(9, 0.15 + d * 0.17); }
  /** The still surface, without the bumps the laser scan left in it. */
  level(x, z) { const q = this.rapids.length && this.rapid(x, z); if (q) return q.y; const t = (a, b) => terrain(this.w, x + a, z + b); const m = t(0, 0); let s = m * 2, n = 2; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (this.wet(x + a, z + b)) { s += t(a, b); n++; } return Math.max(m - 0.05, s / n); }
  /** Waves above the still level: long and high on open water, a ripple by the shore, standing waves where a creek drops. */
  wave(x, z, t = this.t) { const q = this.rapids.length && this.rapid(x, z); if (q) return Math.sin(q.s * 0.9 - t * 2.4) * 0.1 * q.fall + Math.sin(x * 1.3 + z * 0.9 + t * 4) * 0.035 * q.fall; const o = clamp(this.shore(x, z) / 90, 0.05, 1); return o * (0.085 * Math.sin(x * 0.21 + z * 0.13 + t * 1.25) + 0.05 * Math.sin(x * 0.11 - z * 0.37 - t * 1.7) + 0.03 * Math.sin(x * 0.71 + z * 0.53 + t * 2.6)); }
  /** [x, z] speed of the water, m/s. The river comes from Lake Sammamish and ends in Lake Washington, slowest along its banks. */
  flow(x, z) {
    const q = this.rapids.length && this.rapid(x, z); if (q) { const k = 1 - 0.55 * Math.min(1, Math.abs(q.off) / q.half); return [q.dx * q.v * k - q.dz * q.off * -0.05, q.dz * q.v * k + q.dx * q.off * -0.05]; }
    const k = this.cell(x, z); if (k === undefined || this.body[k] !== this.main || this.run[k] < 6) return [0, 0]; const here = this.run[k], R = (a, b) => { for (const m of [4, 2, 1]) { const c = this.cell(x + a * m * C, z + b * m * C); if (c !== undefined && this.run[c] >= 0) return (this.run[c] - here) / m; } return null; }, axis = (a, b) => { const p = R(a, b), n = R(-a, -b); return p === null ? (n === null ? 0 : -n) : n === null ? p : (p - n) / 2; }; const a = -axis(1, 0), b = -axis(0, 1), l = hyp(a, b); if (l < 0.05) return [0, 0]; const v = 0.55 * clamp(this.shore(x, z) / 9, 0.25, 1) * clamp((here - 6) / 20, 0, 1); return [(a / l) * v, (b / l) * v];
  }
  /** The nearest spot with at least `deep` metres under it: [x, z] or null. */
  afloat(x, z, deep = 0.5, reach = 14) { if (this.depth(x, z) >= deep) return [x, z]; for (let r = 1; r <= reach; r += 1) for (let k = 0; k < 16; k++) { const X = x + Math.sin(k * 0.3927) * r, Z = z + Math.cos(k * 0.3927) * r; if (this.depth(X, Z) >= deep) return [X, Z]; } return null; }
  /** The nearest dry spot someone can stand on. */
  land(x, z, reach = 40, free = () => true) { for (let r = 0.5; r <= reach; r += r < 6 ? 0.5 : 1.5) for (let k = 0; k < 20; k++) { const X = x + Math.sin(k * 0.3142) * r, Z = z + Math.cos(k * 0.3142) * r; if (!this.wet(X, Z) && free(X, Z)) return [X, Z]; } return null; }
}

/** One steep creek: `pts` every 4 m from the top, `level` the surface there in centimetres. */
export class Rapid {
  constructor(r) { this.r = r; this.half = r.half; const p = r.pts, n = (this.n = p.length / 2); this.grid = new Map(); this.p = Float64Array.from(p, (v) => v / 10); this.y = r.level.map((v) => v / 100); for (let i = 0; i < n - 1; i++) { const k = `${Math.floor(this.p[i * 2] / 16)},${Math.floor(this.p[i * 2 + 1] / 16)}`; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i); } this.len = (n - 1) * 4; }
  /** Where a point lies in the channel: { s metres from the top, off to the left, y level, dx dz downstream, v speed, fall how rough }, or null outside it. */
  at(x, z, wide = 0.6) {
    const a = Math.floor(x / 16), b = Math.floor(z / 16), P = this.p; let best = null, bd = this.half + wide; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of this.grid.get(`${a + i},${b + j}`) || []) { const ax = P[k * 2], az = P[k * 2 + 1], dx = P[k * 2 + 2] - ax, dz = P[k * 2 + 3] - az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = hyp(x - ax - dx * t, z - az - dz * t); if (d < bd) { bd = d; best = [k, t, dx, dz, Math.sqrt(l2), ax, az]; } }
    if (!best) return null; const [k, t, dx, dz, l, ax, az] = best, y0 = this.y[k], y1 = this.y[k + 1], g = (y0 - y1) / l; return { s: (k + t) * 4, off: ((x - ax) * dz - (z - az) * dx) / l, y: y0 + (y1 - y0) * t, dx: dx / l, dz: dz / l, v: clamp(1.7 + Math.sqrt(Math.max(0, g)) * 10, 1.7, 5.2), fall: clamp(0.35 + g * 9, 0.35, 1.8), half: this.half, run: this, grade: g };
  }
}
