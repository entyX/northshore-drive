/**
 * Bodywork that folds. Each car carries a lattice of nodes joined by beams that give way for good once they are pushed too far,
 * soft at both ends and stiff around the seats. A crash pushes the nodes in, the beams drag their neighbours along, and the
 * panels, lamps, glass and wheels follow the lattice. Works on cars made by buildCar.
 */
const NX = 5, NY = 4, NZ = 12, PRIMER = [0.13, 0.13, 0.14], SOOT = [0.05, 0.05, 0.055];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x, y, z) => { const s = Math.sin(Math.round(x * 90) * 12.9898 + Math.round(y * 90) * 78.233 + Math.round(z * 90) * 37.719) * 43758.5453; return s - Math.floor(s); };
/** Creases about a hand wide, the same for parts that sit on one spot. */
const crease = (x, y, z) => Math.sin(x * 19 + y * 11 + z * 6) * 0.5 + Math.sin(y * 23 - x * 8 + z * 15) * 0.35 + Math.sin(z * 31 + x * 13) * 0.15;
/** How far a car folds, in metres for every m/s its speed changed: 0.6 m at 56 km/h into a wall, less from the side where there is less to give. */
const GIVE = [0.024, 0.02, 0.038], MOST = [0.42, 0.34, 0.95], ZONE = [0.9, 0.7, 1.5];

const links = []; for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = i + NX * (j + NY * k); for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1], [-1, 1, 0], [0, -1, 1], [-1, 0, 1]]) { const p = i + x, q = j + y, r = k + z; if (p >= 0 && p < NX && q >= 0 && q < NY && r < NZ) links.push(a, p + NX * (q + NY * r)); } }

/** Separate pieces of a mesh, such as single panes: which one each corner belongs to. Kept per shared shape. */
const cut = new WeakMap();
function pieces(g) {
  let c = cut.get(g); if (c) return c; const P = g.attributes.position.array, n = P.length / 3, id = new Int32Array(n), at = new Map(), up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i; const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`, o = at.get(k); if (o === undefined) at.set(k, i); else up[root(i)] = root(o); }
  const X = g.index?.array, m = X ? X.length : n; for (let i = 0; i < m; i += 3) { const a = root(X ? X[i] : i); up[root(X ? X[i + 1] : i + 1)] = a; up[root(X ? X[i + 2] : i + 2)] = a; }
  const list = new Map(); for (let i = 0; i < n; i++) { const r = root(i); let e = list.get(r); if (!e) list.set(r, (e = { id: list.size, lo: [9, 9, 9], hi: [-9, -9, -9] })); id[i] = e.id; for (let a = 0; a < 3; a++) { e.lo[a] = Math.min(e.lo[a], P[i * 3 + a]); e.hi[a] = Math.max(e.hi[a], P[i * 3 + a]); } } cut.set(g, (c = { id, list: [...list.values()].map((e) => ({ ...e, mid: e.lo.map((v, a) => (v + e.hi[a]) / 2), size: e.lo.map((v, a) => e.hi[a] - v) })) })); return c;
}
function own(mesh) { if (mesh.userData.own) return; mesh.userData.stock = mesh.geometry; mesh.geometry = mesh.geometry.clone(); mesh.userData.own = true; }

export class Crumple {
  constructor(spec) {
    const c = (this.c = spec), n = NX * NY * NZ; this.lo = [-c.W / 2 - 0.04, 0.05, -c.L / 2 - 0.04]; this.d = [(c.W + 0.08) / (NX - 1), c.roof / (NY - 1), (c.L + 0.08) / (NZ - 1)]; this.R = new Float32Array(n * 3); this.D = new Float32Array(n * 3); this.hard = new Float32Array(n); this.level = 0; this.gone = new Set(); this.dirty = false;
    const g = c.g || [-c.L * 0.3, -c.L * 0.2, c.L * 0.1, c.L * 0.2], tall = c.bus || c.box; for (let k = 0, m = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, m++) { const z = this.lo[2] + k * this.d[2]; this.R.set([this.lo[0] + i * this.d[0], this.lo[1] + j * this.d[1], z], m * 3); const inside = tall ? 1 : smooth(g[0] - 0.5, g[1], z) * (1 - smooth(g[2], g[3] + 0.4, z)); this.hard[m] = inside * (j < 2 ? 0.75 : 0.5); }
    this.len = new Float32Array(links.length / 2); for (let e = 0; e < links.length; e += 2) { const a = links[e] * 3, b = links[e + 1] * 3; this.len[e / 2] = Math.hypot(this.R[a] - this.R[b], this.R[a + 1] - this.R[b + 1], this.R[a + 2] - this.R[b + 2]); }
  }
  /**
   * A blow at p, pushing along n into the car, both in car space (+x left, +y up, +z forward). dv: change of speed in m/s it stands for.
   * wide: half the width of what was hit, so a pole cuts in where a wall flattens. Returns the depth in metres.
   */
  hit(p, n, dv, wide = 0.9) {
    const l = Math.hypot(...n); if (!(dv > 1.5) || !(l > 0) || !p.every(Number.isFinite)) return 0; n = n.map((v) => v / l); const w2 = n.map((v) => v * v), mix = (T) => T[0] * w2[0] + T[1] * w2[1] + T[2] * w2[2], thin = 1 + 0.55 * (1 - Math.min(1, wide / 0.8)), deep = Math.min(mix(MOST), (dv - 1.2) * mix(GIVE) * thin), Z = mix(ZONE), { R, D, hard } = this, edge = 0.35 + wide * 0.35, roof = this.c.roof;
    // start from the skin of the car on that side, wherever the contact was reported
    const h = [this.c.W / 2, roof / 2, this.c.L / 2], mid = [0, roof / 2, 0]; let far = 1e9; for (let a = 0; a < 3; a++) if (Math.abs(n[a]) > 0.2) far = Math.min(far, (h[a] + Math.sign(n[a]) * (p[a] - mid[a])) / Math.abs(n[a])); const q = p.map((v, a) => v - n[a] * clamp(far, 0, 1.2));
    for (let i = 0; i < hard.length; i++) {
      const o = i * 3, x = R[o] - q[0], y = R[o + 1] - q[1], z = R[o + 2] - q[2], s = x * n[0] + y * n[1] + z * n[2], side = Math.hypot(x - s * n[0], (y - s * n[1]) * (wide > 0.5 ? 0.35 : 0.2), z - s * n[2]), f = 1 - smooth(wide, wide + edge, side); if (f <= 0 || s > Z || s < -0.7) continue;
      const t = clamp(s / Z, 0, 1), push = deep * f * (1 - t) ** 1.15 * (1 - hard[i] * 0.72), now = D[o] * n[0] + D[o + 1] * n[1] + D[o + 2] * n[2], add = Math.max(push * 0.25, Math.min(push, push + deep * 0.6 - Math.max(0, now))); for (let a = 0; a < 3; a++) D[o + a] += n[a] * add;
      const bow = deep * f * Math.sin(Math.PI * t) * (1 - hard[i]) * Math.min(1, w2[2] + w2[0]), r = noise(R[o], R[o + 1], R[o + 2]) - 0.5; if (R[o + 1] > roof * 0.45) D[o + 1] += bow * 0.42; else D[o + 1] -= bow * 0.06; D[o] += r * bow * 0.35 * w2[2]; D[o + 2] += r * bow * 0.3 * w2[0]; // the bonnet stands up in a ridge
    }
    if (n[2] < -0.5) this.nose = Math.min(1, (this.nose || 0) + deep); this.settle(); this.level = Math.min(1, this.level + deep * 0.75); this.dirty = true; return deep;
  }
  /** Beams stretched or squeezed past what steel takes pull on their ends until the shape holds together. */
  settle() {
    const { R, D, hard, len } = this; for (let pass = 0; pass < 7; pass++) for (let e = 0; e < len.length; e++) {
      const i = links[e * 2], j = links[e * 2 + 1], a = i * 3, b = j * 3, x = R[a] + D[a] - R[b] - D[b], y = R[a + 1] + D[a + 1] - R[b + 1] - D[b + 1], z = R[a + 2] + D[a + 2] - R[b + 2] - D[b + 2], l = Math.hypot(x, y, z) || 1e-6, L = len[e], stiff = Math.max(hard[i], hard[j]), lo = L * (0.3 + 0.45 * stiff), hi = L * (1.22 - 0.1 * stiff), want = l < lo ? lo : l > hi ? hi : l; if (want === l) continue;
      const k = ((want - l) / l) * 0.5, u = 1 - hard[i] * 0.7, v = 1 - hard[j] * 0.7, s = 1 / (u + v || 1), p = k * 2 * u * s, q = k * 2 * v * s; D[a] += x * p; D[a + 1] += y * p; D[a + 2] += z * p; D[b] -= x * q; D[b + 1] -= y * q; D[b + 2] -= z * q;
    }
  }
  /** Movement of a point, and into G how it changes along x, y and z (nine numbers) for turning the light. */
  at(x, y, z, out, G) {
    const { lo, d, D } = this, u = clamp((x - lo[0]) / d[0], 0, NX - 1.0001), v = clamp((y - lo[1]) / d[1], 0, NY - 1.0001), w = clamp((z - lo[2]) / d[2], 0, NZ - 1.0001), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, o = (i + NX * (j + NY * k)) * 3, X = 3, Y = NX * 3, Z = NX * NY * 3;
    for (let m = 0; m < 3; m++) { const p = o + m, q0 = D[p], q1 = D[p + X], q2 = D[p + Y], q3 = D[p + X + Y], q4 = D[p + Z], q5 = D[p + X + Z], q6 = D[p + Y + Z], q7 = D[p + X + Y + Z], e = q0 + (q1 - q0) * a, f = q2 + (q3 - q2) * a, g = q4 + (q5 - q4) * a, h = q6 + (q7 - q6) * a, r = e + (f - e) * b, s = g + (h - g) * b; out[m] = r + (s - r) * c; if (G) { G[m] = (((q1 - q0) * (1 - b) + (q3 - q2) * b) * (1 - c) + ((q5 - q4) * (1 - b) + (q7 - q6) * b) * c) / d[0]; G[3 + m] = ((f - e) * (1 - c) + (h - g) * c) / d[1]; G[6 + m] = (s - r) / d[2]; } }
    return out;
  }
  /** Bring the drawn car up to date. Returns what broke: [{ name, mid, size, move }] for lamps and panes. */
  apply(vis) {
    if (!this.dirty) return []; this.dirty = false; const broke = [], o = [0, 0, 0], G = new Float32Array(9);
    for (const mesh of vis.body.children) {
      if (!mesh.geometry?.attributes.position || !(mesh.name in vis.mats)) continue; own(mesh); const S = mesh.userData.stock, g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, P0 = S.attributes.position.array, N0 = S.attributes.normal.array, C = g.attributes.color?.array, C0 = S.attributes.color?.array, paint = mesh.name === 'paint', frail = mesh.name !== 'paint' && mesh.name !== 'trim', set = frail ? pieces(S) : null;
      if (frail) for (const e of set.list) { const key = `${mesh.name}${e.id}`; if (this.gone.has(key)) continue; this.at(...e.mid, o); const m = Math.hypot(...o); if (m > (mesh.name === 'glass' ? 0.055 : 0.1)) { this.gone.add(key); broke.push({ name: mesh.name, mid: e.mid.map((v, a) => v + o[a]), size: e.size, move: m }); } }
      for (let i = 0; i < P0.length; i += 3) {
        const x = P0[i], y = P0[i + 1], z = P0[i + 2]; if (frail && this.gone.has(`${mesh.name}${set.id[i / 3]}`)) { const e = set.list[set.id[i / 3]]; P[i] = e.mid[0]; P[i + 1] = -0.2 + e.mid[1] * 0; P[i + 2] = e.mid[2]; continue; }
        this.at(x, y, z, o, G); const m = Math.hypot(o[0], o[1], o[2]); if (m < 1e-4) { P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = N0[i]; N[i + 1] = N0[i + 1]; N[i + 2] = N0[i + 2]; continue; }
        const k = Math.min(1, m / 0.28), fold = crease(x, y, z) * 0.045 * k, a = N0[i], b = N0[i + 1], c = N0[i + 2]; P[i] = x + o[0] + a * fold; P[i + 1] = Math.max(0.09, y + o[1] + b * fold); P[i + 2] = z + o[2] + c * fold;
        let nx = a - (G[0] * a + G[1] * b + G[2] * c), ny = b - (G[3] * a + G[4] * b + G[5] * c), nz = c - (G[6] * a + G[7] * b + G[8] * c); const t = 0.5 * k; nx += Math.sin(y * 21 + z * 17) * t; ny += Math.sin(z * 23 - x * 9) * t; nz += Math.sin(x * 19 + y * 13) * t; const l = Math.hypot(nx, ny, nz) || 1; N[i] = nx / l; N[i + 1] = ny / l; N[i + 2] = nz / l;
        if (paint && C) { const torn = Math.max(0, k - 0.3) * 1.2 * (noise(x * 2.3, y * 7.1, z * 1.3) > 0.55 ? 1 : 0.18), T = noise(x * 5, y * 3, z * 4) > 0.8 ? SOOT : PRIMER; for (let j = 0; j < 3; j++) C[i + j] = C0[i + j] + (T[j] - C0[i + j]) * Math.min(1, torn); }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; if (paint && C) g.attributes.color.needsUpdate = true;
    }
    for (const w of vis.wheels) { const s = w.steer, p = (w.home ||= s.position.clone()); this.at(p.x, p.y, p.z, o); s.position.set(p.x + o[0] * 0.8, p.y + Math.max(0, o[1]) * 0.5, p.z + o[2] * 0.8); w.bend = clamp(o[0] * 1.6 * Math.sign(-p.x) - Math.abs(o[2]) * 0.25, -0.5, 0.5) * Math.sign(p.x); s.rotation.z = w.bend; w.toe = clamp(-o[2] * Math.sign(p.x) * 0.35, -0.3, 0.3); }
    return broke;
  }
  /**
   * Take the skin of one region off the car as its own shape, already bent, and leave dark structure behind.
   * keep(x, y, z) chooses corners by where they were when new. Returns { p, n, c } triangles in car space, or null.
   */
  peel(vis, keep) {
    const mesh = vis.body.children.find((m) => m.name === 'paint'); if (!mesh) return null; own(mesh); const g = mesh.geometry, S = mesh.userData.stock.attributes.position.array, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, X = g.index?.array, m = X ? X.length : S.length / 3, out = { p: [], n: [], c: [] }, touched = new Set();
    for (let i = 0; i < m; i += 3) { const t = [0, 1, 2].map((k) => (X ? X[i + k] : i + k) * 3); if (!t.every((v) => keep(S[v], S[v + 1], S[v + 2]))) continue; for (const v of t) { out.p.push(P[v], P[v + 1], P[v + 2]); out.n.push(N[v], N[v + 1], N[v + 2]); out.c.push(C[v], C[v + 1], C[v + 2]); touched.add(v); } } if (out.p.length < 60) return null;
    for (const v of touched) { P[v] -= N[v] * 0.05; P[v + 1] -= N[v + 1] * 0.05; P[v + 2] -= N[v + 2] * 0.05; C[v] = C[v + 1] = C[v + 2] = 0.03; } g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; return out;
  }
  reset(vis) { this.D.fill(0); this.level = this.nose = 0; this.gone.clear(); this.dirty = false; for (const m of vis.body.children) if (m.userData.own) { m.geometry.dispose(); m.geometry = m.userData.stock; m.userData.own = false; m.userData.stock = null; } for (const w of vis.wheels) if (w.home) { w.steer.position.copy(w.home); w.steer.rotation.z = 0; w.toe = 0; } }
}
