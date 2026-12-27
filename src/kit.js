// Collects plain coloured shapes into one mesh. Every shape is placed in a frame: +z is the way the object faces, x is to its left.
import * as THREE from 'three';
const C = new THREE.Color(), hexes = new Map(), rgb = (h) => hexes.get(h) || hexes.set(h, [C.set(h).r, C.g, C.b]).get(h);
const FACES = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]].map((n) => { const u = n[1] ? [1, 0, 0] : [n[2], 0, -n[0]], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; return [n, [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].map(([a, b]) => [0, 1, 2].map((k) => (n[k] + a * u[k] + b * v[k]) / 2))]; });
const LUMPS = [];
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.at(0, 0, 0, 0); }
  /** Where the next shapes stand, and which way they face. */
  at(x, y, z, h = 0) { this.x = x; this.y = y; this.z = z; this.s = Math.sin(h); this.k = Math.cos(h); return this; }
  /** With `marks` set, notes where each shape starts, so a broken thing can fall apart into its boards. */
  mark() { if (this.marks) this.marks.push(this.p.length); }
  put(px, py, pz, nx, ny, nz, c, t = 1) { const { s, k } = this; this.p.push(this.x + px * k + pz * s, this.y + py, this.z - px * s + pz * k); this.n.push(nx * k + nz * s, ny, -nx * s + nz * k); this.c.push(c[0] * t, c[1] * t, c[2] * t); }
  /** Copies a finished kit to where this one stands: far quicker than drawing the same thing again. */
  stamp(o) { const { s, k, x, y, z, p, n } = this, P = o.p, M = o.n, C = o.c; for (let i = 0; i < P.length; i += 3) { const a = P[i], b = P[i + 2], c = M[i], d = M[i + 2]; p.push(x + a * k + b * s, y + P[i + 1], z - a * s + b * k); n.push(c * k + d * s, M[i + 1], -c * s + d * k); this.c.push(C[i], C[i + 1], C[i + 2]); } return this; }
  /** A box by size and centre. `turn` spins it about its own upright axis, `tip` leans it about x and `roll` about z. */
  box(w, h, d, x, y, z, hex, { turn = 0, tip = 0, roll = 0, tone = 1 } = {}) {
    this.mark();
    const c = rgb(hex), a = Math.sin(turn), b = Math.cos(turn), e = Math.sin(tip), f = Math.cos(tip), g = Math.sin(roll), i = Math.cos(roll), r = (v) => { const x1 = v[0] * i - v[1] * g, y1 = v[0] * g + v[1] * i, y2 = y1 * f - v[2] * e, z2 = y1 * e + v[2] * f; return [x1 * b + z2 * a, y2, -x1 * a + z2 * b]; };
    for (const [n, q] of FACES) { const m = r(n); for (const v of q) { const o = r([v[0] * w, v[1] * h, v[2] * d]); this.put(x + o[0], y + o[1], z + o[2], m[0], m[1], m[2], c, tone); } } return this;
  }
  /** A straight round bar between two points; r2 tapers it. */
  bar(x0, y0, z0, x1, y1, z1, r, hex, seg = 6, r2 = r, capped = true) {
    this.mark();
    const c = rgb(hex), dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz) || 1, t = [dx / l, dy / l, dz / l], q = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [t[1] * q[2] - t[2] * q[1], t[2] * q[0] - t[0] * q[2], t[0] * q[1] - t[1] * q[0]], ul = Math.hypot(...u); for (let k = 0; k < 3; k++) u[k] /= ul; const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    for (let i = 0; i < seg; i++) { const P = (j, end) => { const a = (j / seg) * Math.PI * 2, n = [0, 1, 2].map((k) => u[k] * Math.cos(a) + v[k] * Math.sin(a)), R = end ? r2 : r, o = end ? [x1, y1, z1] : [x0, y0, z0]; return [o[0] + n[0] * R, o[1] + n[1] * R, o[2] + n[2] * R, ...n]; }, a = P(i, 0), b = P(i + 1, 0), d = P(i, 1), e = P(i + 1, 1); for (const m of [a, b, e, a, e, d]) this.put(...m, c); if (capped) { for (const m of [d, e]) this.put(m[0], m[1], m[2], ...t, c); this.put(x1, y1, z1, ...t, c); } } return this;
  }
  /** An upright post standing at y. */
  post(x, y, z, h, r, hex, seg = 6, r2 = r) { return this.bar(x, y, z, x, y + h, z, r, hex, seg, r2); }
  /** A smooth lump: size in x, y and z about a centre, roughened by `rough`. */
  ball(w, h, d, x, y, z, hex, detail = 1, rough = 0) {
    this.mark();
    const p = (LUMPS[detail] ||= new THREE.IcosahedronGeometry(1, detail)).attributes.position, c = rgb(hex); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), e = p.getZ(i), k = 1 + rough * Math.sin(a * 5.3 + x) * Math.cos(b * 4.7 + e * 3.9 + z); const nx = a / w, ny = b / h, nz = e / d, l = Math.hypot(nx, ny, nz) || 1; this.put(x + (a * k * w) / 2, y + (b * k * h) / 2, z + (e * k * d) / 2, nx / l, ny / l, nz / l, c, 0.9 + 0.1 * b); } return this;
  }
  /** Any three.js shape, in one colour. */
  add(g, hex, tone) { this.mark(); const c = rgb(hex), q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) this.put(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), c, tone ? tone(p.getX(i), p.getY(i), p.getZ(i)) : 1); return this; }
  /** Flat polygon at height y; ring is [[x, z], ...] in this frame. */
  floor(ring, y, hex) { const c = rgb(hex), v = ring.map(([a, b]) => new THREE.Vector2(a, b)), h = typeof y === 'function' ? y : () => y; for (const t of THREE.ShapeUtils.triangulateShape(v, [])) { const [a, b, d] = t.map((i) => v[i]), up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0; for (const q of up ? [a, b, d] : [a, d, b]) this.put(q.x, h(q.x, q.y), q.y, 0, 1, 0, c); } return this; }
  get empty() { return !this.p.length; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}
/** Flat pictures in the world: corners from `quad`, a place on a texture for each. */
export class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; }
  /** Bottom left, bottom right, top right, top left as seen from the front. */
  quad(a, b, c, d, [u0, v0, u1, v1] = [0, 0, 1, 1]) { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; for (const [q, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(u, v); } return this; }
  get empty() { return !this.p.length; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeBoundingSphere(); return g; }
}
