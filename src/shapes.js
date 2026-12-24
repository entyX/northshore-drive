// Small procedural meshes: trees, street furniture. All original geometry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const tint = (g, hex, shade) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = shade ? shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const merge = (l) => mergeGeometries(l);
const at = (g, x, y, z) => g.translate(x, y, z);
const jitter = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + k * Math.sin(x * 31 + y * 17 + z * 23); p.setXYZ(i, x * r, y, z * r); } g.computeVertexNormals(); return g; };
// Unit-height trees; instances scale them. Normals point out from the crown, which shades like foliage.
const crown = (g, y, k = 1) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) - y) * k, z = p.getZ(i), l = Math.hypot(x, v, z) || 1; n.setXYZ(i, x / l, v / l, z / l); } return g; };
const trunk = (r, h, c) => tint(at(new THREE.CylinderGeometry(r * 0.6, r, h, 6, 1, true), 0, h / 2 - 0.02, 0), c);
/** Tiers of drooping, ragged branches around a trunk. */
function conifer(col, tiers, r, seg, start, seed) {
  const pos = [], shade = []; for (let i = 0; i < tiers; i++) { const t = i / tiers, y = start + t * (1 - start), rad = r * (1 - t) ** 0.8 * (0.86 + 0.28 * Math.abs(Math.sin(seed + i * 2.4))) + 0.006, rise = Math.min(1 - y, (1 - start) / tiers * 2.1), turn = seed + i * 1.9;
    for (let k = 0; k < seg; k++) { const P = (q) => { const a = turn + (q / seg) * Math.PI * 2, out = q % 2 ? 0.62 : 0.85 + 0.3 * Math.abs(Math.sin(q * 5.1 + i * 3.3 + seed)); return [Math.cos(a) * rad * out, y - (q % 2 ? 0 : rad * 0.28), Math.sin(a) * rad * out]; }; const p = P(k), q = P((k + 1) % seg); pos.push(0, y + rise, 0, ...q, ...p); shade.push(0.85 + t * 0.3, 0.62 + t * 0.35, 0.62 + t * 0.35); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const a = Math.hypot(pos[i * 3], pos[i * 3 + 2]) || 1; n.setXYZ(i, (pos[i * 3] / a) * 0.8, 0.55, (pos[i * 3 + 2] / a) * 0.8); } const c = new THREE.Color(col); g.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap((v) => [c.r * v, c.g * v, c.b * v]), 3)); return merge([trunk(0.016, start + 0.2, '#4a3a2c'), g]);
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
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', colr], ['leaf', leaf]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); if (!foot) return g; const w = trunk(thick, foot, '#5b4c3e'); w.setAttribute('leaf', new THREE.Float32BufferAttribute(new Float32Array(w.attributes.position.count * 3), 3)); return merge([w, g]);
}
const solid = (g) => { g.setAttribute('leaf', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); return g; };
const MAPLE = [[0, 0.82, 0.02, 0.18], [0.13, 0.72, 0.1, 0.18], [-0.14, 0.73, -0.06, 0.18], [0.03, 0.68, -0.17, 0.17], [0.22, 0.55, -0.04, 0.17], [-0.21, 0.56, 0.08, 0.17], [-0.02, 0.56, 0.21, 0.17], [-0.09, 0.5, -0.2, 0.15], [0.14, 0.47, 0.13, 0.14], [0, 0.58, 0, 0.2]], BUSH = [[0, 0.5, 0, 0.36], [0.26, 0.34, 0.12, 0.28], [-0.24, 0.36, -0.14, 0.3], [0.04, 0.32, -0.28, 0.26], [-0.08, 0.3, 0.27, 0.26]];
export const treeShapes = () => ({
  near: [solid(conifer('#4c6a49', 11, 0.17, 12, 0.14, 1)), solid(conifer('#5b7a4d', 9, 0.2, 12, 0.06, 4)), leafy('#6a8249', MAPLE, 105, 0.62, 0.022), leafy('#60753f', BUSH, 52, 0, 0)],
  far: [conifer('#4c6a49', 3, 0.17, 6, 0.1, 1), conifer('#5b7a4d', 3, 0.2, 6, 0.05, 4), broad('#5d7340', [[0, 0.64, 0, 0.3]], 0), broad('#55683d', [[0, 0.42, 0, 0.46]], 0, 0)],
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
