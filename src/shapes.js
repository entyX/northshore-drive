// Small procedural meshes: trees, street furniture. All original geometry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const tint = (g, hex, shade) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = shade ? shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const merge = (l) => mergeGeometries(l);
const at = (g, x, y, z) => g.translate(x, y, z);
const jitter = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + k * Math.sin(x * 31 + y * 17 + z * 23); p.setXYZ(i, x * r, y, z * r); } g.computeVertexNormals(); return g; };
// unit-height trees; instances scale them
function conifer(col, layers, r, seg) { const l = [tint(at(new THREE.CylinderGeometry(0.012, 0.02, 0.22, 5, 1, true), 0, 0.1, 0), '#4b3a2a')]; for (let i = 0; i < layers; i++) { const t = i / layers, h = (1 - t) * 0.36 + 0.2, y = 0.13 + t * 0.72; l.push(tint(jitter(at(new THREE.ConeGeometry(r * (1 - t * 0.78), h, seg, 1, true), 0, y + h / 2, 0), 0.1), col, (x, yy) => 0.62 + 0.55 * ((yy - y) / h) * 0.6 + t * 0.2)); } return merge(l); }
function broad(col, n, d) { const l = [tint(at(new THREE.CylinderGeometry(0.018, 0.03, 0.4, 5, 1, true), 0, 0.18, 0), '#5a4a3a')]; for (const [x, y, z, r] of [[0, 0.66, 0, 0.32], [0.16, 0.52, 0.08, 0.22], [-0.15, 0.54, -0.1, 0.23], [0.02, 0.5, -0.17, 0.2]].slice(0, n)) l.push(tint(at(jitter(new THREE.IcosahedronGeometry(r, d), 0.09), x, y, z), col, (a, b) => 0.6 + 0.62 * b)); return merge(l); }
export const treeShapes = () => ({
  near: [conifer('#4f7350', 6, 0.17, 8), conifer('#668a58', 5, 0.2, 7), broad('#728a55', 4, 1), merge([tint(at(jitter(new THREE.IcosahedronGeometry(0.55, 1), 0.12), 0, 0.42, 0), '#6b7d50', (x, y) => 0.6 + 0.4 * y)])],
  far: [conifer('#4f7350', 2, 0.18, 5), conifer('#668a58', 2, 0.2, 5), broad('#728a55', 1, 0), merge([tint(at(new THREE.IcosahedronGeometry(0.55, 0), 0, 0.42, 0), '#6b7d50')])],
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
