// Small procedural meshes: trees, street furniture. All original geometry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const tint = (g, hex, shade) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = shade ? shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const merge = (l) => mergeGeometries(l);
const at = (g, x, y, z) => g.translate(x, y, z);
const jitter = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + k * Math.sin(x * 31 + y * 17 + z * 23); p.setXYZ(i, x * r, y, z * r); } g.computeVertexNormals(); return g; };
// Winter trees: firs keep their needles, broadleaf trees stand bare.
// Unit-height trees; instances scale them. Normals point out from the crown, which shades like foliage.
const crown = (g, y, k = 1) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) - y) * k, z = p.getZ(i), l = Math.hypot(x, v, z) || 1; n.setXYZ(i, x / l, v / l, z / l); } return g; };
const trunk = (r, h, c) => tint(at(new THREE.CylinderGeometry(r * 0.6, r, h, 6, 1, true), 0, h / 2 - 0.02, 0), c);
/** Tiers of drooping, ragged branches around a trunk. */
function conifer(col, tiers, r, seg, start, seed) {
  const pos = [], shade = []; for (let i = 0; i < tiers; i++) { const t = i / tiers, y = start + t * (1 - start), rad = r * (1 - t) ** 0.8 * (0.86 + 0.28 * Math.abs(Math.sin(seed + i * 2.4))) + 0.006, rise = Math.min(1 - y, (1 - start) / tiers * 2.1), turn = seed + i * 1.9;
    for (let k = 0; k < seg; k++) { const P = (q) => { const a = turn + (q / seg) * Math.PI * 2, out = q % 2 ? 0.62 : 0.85 + 0.3 * Math.abs(Math.sin(q * 5.1 + i * 3.3 + seed)); return [Math.cos(a) * rad * out, y - (q % 2 ? 0 : rad * 0.28), Math.sin(a) * rad * out]; }; const p = P(k), q = P((k + 1) % seg); pos.push(0, y + rise, 0, ...q, ...p); shade.push(0.85 + t * 0.3, 0.62 + t * 0.35, 0.62 + t * 0.35); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const a = Math.hypot(pos[i * 3], pos[i * 3 + 2]) || 1; n.setXYZ(i, (pos[i * 3] / a) * 0.8, 0.55, (pos[i * 3 + 2] / a) * 0.8); } const c = new THREE.Color(col); g.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap((v) => [c.r * v, c.g * v, c.b * v]), 3)); return merge([trunk(0.016, start + 0.2, '#4a3a2c'), g]);
}
/** A fir for close up: whorls of drooping branch sprays round a dark core. `leaf` holds the place on the spray and 100 + a number. */
function fir(col, tiers, r, most, start, droop, seed) {
  const pos = [], nor = [], colr = [], leaf = [], c = new THREE.Color(col), rnd = (k) => { const s = Math.sin(k * 91.7 + seed * 13.3) * 43758.5453; return s - Math.floor(s); }; let id = 0;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, y = start + t * (1 - start), rad = r * (1 - t) ** 0.8 * (0.88 + 0.24 * rnd(i)) + 0.012, rise = Math.min(1 - y, ((1 - start) / tiers) * 1.7), n = Math.round(most - (most - 4) * t);
    for (let k = 0; k < n; k++, id++) {
      const a = i * 2.4 + ((k + 0.35 * rnd(id * 3)) / n) * 6.283, L = rad * (0.85 + 0.35 * rnd(id * 3 + 1)), h = L * (0.5 + 0.12 * t), roll = (rnd(id * 3 + 2) - 0.5) * 0.9, ca = Math.cos(a), sa = Math.sin(a), y0 = y + rise * (0.75 + 0.25 * rnd(id * 5)), y1 = y - L * droop, tx = -sa * h * Math.cos(roll), tz = ca * h * Math.cos(roll), ty = Math.sin(roll) * h, sh = 0.72 + t * 0.32 + 0.2 * rnd(id * 7), P = [[0, -1], [0, 1], [1, 1], [1, -1]].map(([u, v]) => [ca * L * u + tx * v, (u ? y1 : y0) + ty * v, sa * L * u + tz * v, u, v]);
      for (const j of [0, 1, 2, 0, 2, 3]) { const p = P[j], k2 = p[3] ? 1 : 0.5; pos.push(p[0], p[1], p[2]); nor.push(ca * 0.8, 0.55, sa * 0.8); colr.push(c.r * sh * k2, c.g * sh * k2, c.b * sh * k2); leaf.push(p[3], p[4], 100 + (id % 50)); }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', colr], ['leaf', leaf]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  const core = tint(at(new THREE.CylinderGeometry(0.004, r * 0.3, 0.9 - start, 6, 1, true), 0, (0.9 + start) / 2 + 0.03, 0), '#43553a'), mark = (q, z) => { q.setAttribute('leaf', new THREE.Float32BufferAttribute(Array.from({ length: q.attributes.position.count * 3 }, (_, i) => (i % 3 === 2 ? z : 0)), 3)); return q; };
  return merge([mark(trunk(0.016, start + 0.2, '#69605a'), 0), mark(core, 0.4), g]);
}
function broad(col, blobs, d, foot = 0.34) { const l = foot ? [trunk(0.022, foot + 0.12, '#5b4c3e')] : []; for (const [x, y, z, r] of blobs) { const g = new THREE.IcosahedronGeometry(r, d); g.deleteAttribute('uv'); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + 0.16 * Math.sin(a * 23 + y * 40) * Math.sin(b * 19 + x * 30) + 0.1 * Math.sin(c * 41 + a * 17); p.setXYZ(i, a * k, b * k * 0.88, c * k); } l.push(tint(crown(at(g, x, y, z), 0.5, 0.9), col, (u, v) => 0.5 + 0.62 * v)); } return merge(l); }
/** Crown made of leaf clusters: flat cards the shader cuts into leaves. Card position is kept in `leaf`. */
function leafy(col, blobs, cards, foot, thick) {
  const pos = [], nor = [], colr = [], leaf = [], c = new THREE.Color(col), rnd = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, tot = blobs.reduce((a, b) => a + b[3] ** 2, 0); let k = 0;
  for (const [x, y, z, r] of blobs) for (let i = 0, n = Math.round((cards * r * r) / tot); i < n; i++, k++) {
    const u = rnd(k * 3) * 2 - 1, a = rnd(k * 3 + 1) * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(a), u, s * Math.sin(a)], R = r * (0.55 + 0.45 * rnd(k * 3 + 2)), p = [x + d[0] * R, y + d[1] * R * 0.9, z + d[2] * R], tw = rnd(k * 5) * 6.283, n1 = new THREE.Vector3(d[0] + rnd(k * 7) - 0.5, d[1] + rnd(k * 7 + 1) - 0.3, d[2] + rnd(k * 7 + 2) - 0.5).normalize(), t = new THREE.Vector3(Math.cos(tw), 0.3, Math.sin(tw)).cross(n1).normalize(), b = new THREE.Vector3().crossVectors(n1, t), h = r * (0.72 + 0.4 * rnd(k * 9));
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, f]) => [p[0] + (t.x * e + b.x * f) * h, p[1] + (t.y * e + b.y * f) * h, p[2] + (t.z * e + b.z * f) * h, e, f]); const l = Math.hypot(p[0], (p[1] - 0.5) * 0.9, p[2]) || 1, sh = 0.42 + 0.5 * p[1] + 0.32 * (Math.hypot(p[0] - x, p[1] - y, p[2] - z) / r) - 0.1;
    for (const j of [0, 1, 2, 0, 2, 3]) { const v = q[j]; pos.push(v[0], v[1], v[2]); nor.push(p[0] / l, ((p[1] - 0.45) * 0.9) / l + 0.35, p[2] / l); colr.push(c.r * sh, c.g * sh, c.b * sh); leaf.push(v[3], v[4], 1 + (k % 50)); }
  }
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', colr], ['leaf', leaf]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); if (!foot) return g; const w = trunk(thick, foot, '#7a6c5e'); w.setAttribute('leaf', new THREE.Float32BufferAttribute(new Float32Array(w.attributes.position.count * 3), 3)); return merge([w, g]);
}
/** A leafless broadleaf tree: trunk, forking limbs, and cards of fine twigs along them. */
function bare(col, seed) {
  const pos = [], nor = [], colr = [], leaf = [], c = new THREE.Color(col), rnd = (k) => { const s = Math.sin(k * 57.3 + seed * 7.1) * 43758.5453; return s - Math.floor(s); }, V = (...v) => new THREE.Vector3(...v);
  const vert = (p, n, k, l) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); colr.push(c.r * k, c.g * k, c.b * k); leaf.push(...l); };
  const limb = (a, b, r0, r1, seg) => { const d = b.clone().sub(a).normalize(), u = V(0, 1, 0).cross(d).lengthSq() < 0.01 ? V(1, 0, 0) : V(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u), P = (j, o, r) => { const t = (j / seg) * 6.283, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); return [o.clone().addScaledVector(n, r), n]; }; for (let j = 0; j < seg; j++) { const [p, n] = P(j, a, r0), [q, m] = P(j + 1, a, r0), [s, o] = P(j + 1, b, r1), [t, w] = P(j, b, r1); for (const [x, y] of [[p, n], [q, m], [s, o], [p, n], [s, o], [t, w]]) vert(x, y, 1, [0, 0, 0]); } };
  const card = (at, dir, l, h, id) => { const d = dir.clone().normalize(), s = V(rnd(id) - 0.5, rnd(id + 1) - 0.5, rnd(id + 2) - 0.5).cross(d).normalize(), n = V(at.x, 0.35, at.z).normalize(), q = [[0, -1], [1, -1], [1, 1], [0, 1]]; for (const j of [0, 1, 2, 0, 2, 3]) { const [e, f] = q[j]; vert(at.clone().addScaledVector(d, e * l).addScaledVector(s, f * h), n, 0.85 + 0.25 * at.y, [e * 2 - 1, f, 200 + (id % 50)]); } };
  limb(V(0, -0.02, 0), V(0.008, 0.36, 0), 0.02, 0.0135, 5); limb(V(0.008, 0.36, 0), V(-0.01, 0.74, 0.012), 0.0135, 0.005, 4); let id = 1;
  for (let i = 0; i < 8; i++) { const t = i / 8, a = i * 2.4 + rnd(i), y = 0.24 + t * 0.34, up = 0.5 + t * 0.75, L = 0.3 - t * 0.07, from = V(0, y, 0), mid = V(Math.sin(a) * L * 0.6, y + L * up * 0.62, Math.cos(a) * L * 0.6), end = V(Math.sin(a + 0.25) * L * 0.95, y + L * up * 1.35, Math.cos(a + 0.25) * L * 0.95); limb(from, mid, 0.0085, 0.0055, 3); limb(mid, end, 0.0055, 0.0025, 3);
    for (let k = 0; k < 6; k++, id += 3) { const u = 0.3 + (k / 6) * 0.7, p = u < 0.5 ? from.clone().lerp(mid, u * 2) : mid.clone().lerp(end, u * 2 - 1), dir = V(Math.sin(a + (rnd(id + 5) - 0.5) * 2.6), 0.35 + rnd(id + 6) * 0.9, Math.cos(a + (rnd(id + 5) - 0.5) * 2.6)); card(p, dir, 0.17 + 0.05 * rnd(id + 7), 0.075 + 0.02 * rnd(id + 8), id); } }
  for (let k = 0; k < 6; k++, id += 3) card(V(-0.008, 0.6 + k * 0.03, 0.01), V(rnd(id) - 0.5, 1.1, rnd(id + 4) - 0.5), 0.22, 0.09, id);
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', colr], ['leaf', leaf]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); return g;
}
/** The same tree from afar: its outline on three crossed cards. */
function bareFar(col) { const pos = [], nor = [], colr = [], leaf = [], c = new THREE.Color(col); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3, x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38; for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x * e, f, z * e); nor.push(x * e * 1.6, 0.5, z * e * 1.6); colr.push(c.r, c.g, c.b); leaf.push(e, f * 2 - 1, 300); } } const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', colr], ['leaf', leaf]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); return g; }
const BUSH = [[0, 0.5, 0, 0.36], [0.26, 0.34, 0.12, 0.28], [-0.24, 0.36, -0.14, 0.3], [0.04, 0.32, -0.28, 0.26], [-0.08, 0.3, 0.27, 0.26]];
export const treeShapes = () => ({
  near: [fir('#4c6a49', 13, 0.17, 8, 0.13, 0.3, 1), fir('#5b7a4d', 11, 0.2, 8, 0.05, 0.55, 4), bare('#5f544a', 3), leafy('#60753f', BUSH, 52, 0, 0)],
  far: [conifer('#41603f', 3, 0.17, 6, 0.1, 1), conifer('#4d6c42', 3, 0.2, 6, 0.05, 4), bareFar('#5f544a'), broad('#64803f', [[0, 0.4, 0, 0.62]], 0, 0)],
});
const box = (w, h, d, x, y, z, c) => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);
const cyl = (r, h, x, y, z, c, s = 8) => tint(at(new THREE.CylinderGeometry(r, r, h, s), x, y, z), c);
export const lampShape = () => merge([cyl(0.09, 7.4, 0, 3.7, 0, '#6e7678', 6), box(0.09, 0.09, 2, 0, 7.3, 0.95, '#6e7678'), box(0.28, 0.12, 0.7, 0, 7.28, 2, '#4d5456')]);
export const lampBulb = () => tint(at(new THREE.BoxGeometry(0.22, 0.05, 0.55), 0, 7.19, 2), '#fff');
export const lampPool = () => { const g = new THREE.CircleGeometry(9, 20); g.rotateX(-Math.PI / 2); g.translate(0, 0.16, 2.6); return g; };
export const busShape = () => merge([cyl(0.04, 2.9, 0, 1.45, 0, '#7f8788', 5), box(0.5, 0.75, 0.05, 0, 2.55, 0, '#1f5f8a'), box(0.38, 0.1, 0.06, 0, 2.7, 0, '#f2f2ee'), box(1.5, 0.06, 0.4, 1.4, 0.45, -0.5, '#7a5a3a'), box(0.06, 0.45, 0.35, 0.8, 0.22, -0.5, '#555'), box(0.06, 0.45, 0.35, 2, 0.22, -0.5, '#555')]);
// signals: a pole, an arm of unit length (scaled per mast) and one head per lane, each instanced on its own
export const signalPole = () => merge([tint(at(new THREE.CylinderGeometry(0.1, 0.17, 6.5, 8), 0, 3.25, 0), '#6d7472'), cyl(0.24, 0.22, 0, 0.11, 0, '#8b8f8c', 8), cyl(0.12, 0.08, 0, 6.52, 0, '#5b6160', 8)]);
export const signalArm = () => { const g = new THREE.CylinderGeometry(0.055, 0.1, 1, 6); g.rotateZ(Math.PI / 2); return tint(at(g, 0.5, 6.15, 0), '#6d7472'); };
export const signalHead = () => merge([box(0.62, 1.32, 0.03, 0, 0, 0.05, '#15181a'), box(0.36, 1.08, 0.2, 0, 0, -0.03, '#20241f'), ...[0.34, 0, -0.34].flatMap((y) => [box(0.31, 0.025, 0.2, 0, y + 0.155, -0.22, '#101310'), box(0.025, 0.16, 0.18, 0.15, y + 0.07, -0.21, '#101310'), box(0.025, 0.16, 0.18, -0.15, y + 0.07, -0.21, '#101310')])]);
// signs: the reader looks along +z, so the face points to -z and reads from +x to -x
export const postShape = () => tint(at(new THREE.CylinderGeometry(0.032, 0.032, 1, 5, 1, true), 0, 0.5, 0), '#8f9594');
export const panelShape = () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateY(Math.PI); return g; };
/** Two-sided street name plate, one metre long in x. */
export const bladeShape = () => { const a = new THREE.PlaneGeometry(1, 1), b = a.clone(); a.rotateY(Math.PI); a.translate(0, 0, -0.012); b.translate(0, 0, 0.012); return mergeGeometries([a, b]); };
