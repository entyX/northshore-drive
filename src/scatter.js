/** The visible half of breakable.js: takes a thing out of the scenery and sends its pieces flying. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { LAYER } from './rigid.js';
import { Kit } from './kit.js';
import { DRAW } from './site.js';
import { benchShape, tableShape } from './life.js';
import { clumps, SPEC } from './breakable.js';
const shapes = {}, WOODY = /bench|table|seat|kiosk|sign|rail|cedar|stack|post|mailbox|hut/;
/** Corners, normals and colours of one thing standing at the origin and facing +z, and the ranges of its parts. */
export function modelOf(kind, q, w) {
  if (kind === 'bench' || kind === 'table') { const k = kind + (q[3] ? 1 : 0), g = (shapes[k] ||= kind === 'bench' ? benchShape(q[3]) : tableShape()), n = g.attributes.position.array.length; return { p: g.attributes.position.array, n: g.attributes.normal.array, c: g.attributes.color.array, parts: Array.from({ length: n / 108 }, (_, i) => [i * 108, (i + 1) * 108]), x: q[0] / 10, z: q[1] / 10, y: terrain(w, q[0] / 10, q[1] / 10) + 0.05, h: q[2] / 100 }; }
  const k = new Kit(), line = kind === 'cedar' ? [q[1], q[2], q[3], q[4]] : kind === 'rail' ? [...q[0], ...q[1]] : null, x = line ? (line[0] + line[2]) / 2 : q[0], z = line ? (line[1] + line[3]) / 2 : q[1], h = line ? Math.atan2(line[2] - line[0], line[3] - line[1]) : q[2] || 0, y = terrain(w, x, z) + 0.05; k.marks = [];
  DRAW[kind](k, q, { w, y: (a, b) => terrain(w, a, b) + 0.05, T: {}, text() {}, mesh() {}, roof: () => null }); k.marks.push(k.p.length); const parts = []; for (let i = 1; i < k.marks.length; i++) if (k.marks[i] > k.marks[i - 1]) parts.push([k.marks[i - 1], k.marks[i]]);
  const s = Math.sin(h), c = Math.cos(h), turn = (a, move) => { for (let i = 0; i < a.length; i += 3) { const u = a[i] - (move ? x : 0), v = a[i + 2] - (move ? z : 0); a[i] = u * c - v * s; if (move) a[i + 1] -= y; a[i + 2] = u * s + v * c; } return a; }; return { p: turn(k.p, true), n: turn(k.n, false), c: k.c, parts, x, y, z, h };
}
/** Bins stand side by side, so each part goes with the bin it is nearest. */
const bins = (m, n) => { const o = Array.from({ length: n }, () => []); for (const [a, b] of m.parts) { let x = 0; for (let i = a; i < b; i += 3) x += m.p[i]; o[Math.max(0, Math.min(n - 1, Math.round((x * 3) / (b - a) / 0.68 + (n - 1) / 2)))].push([a, b]); } return o.filter((l) => l.length); };
export class Scatter {
  constructor({ w, breakables, site, props, impact }) {
    Object.assign(this, { w, site, props, impact }); this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); breakables.scatter = (q, kind, hit) => this.go(q, kind, hit); breakables.redraw = (o) => (o.kind === 'bench' || o.kind === 'table' ? props.again() : site.again(o));
  }
  go(q, kind, hit) {
    const { R, bits } = this.impact; if (!R || !bits) return; const [mass, , n, color, chips] = SPEC[kind], m = modelOf(kind, q, this.w), s = Math.sin(m.h), c = Math.cos(m.h), v = hit?.v || [0, 0, 0], sp = Math.hypot(v[0], v[2]), quat = [0, Math.sin(m.h / 2), 0, Math.cos(m.h / 2)], r = () => Math.random() - 0.5;
    for (const l of kind === 'wheelie' ? bins(m, q[3] || 1) : clumps(m.p, m.parts, n)) {
      const size = l.reduce((a, [i, j]) => a + j - i, 0), P = new Float32Array(size), N = new Float32Array(size), C = new Float32Array(size), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let o = 0; for (const [i, j] of l) { for (let k = i; k < j; k++) { P[o + k - i] = m.p[k]; N[o + k - i] = m.n[k]; C[o + k - i] = m.c[k]; const a = (k - i) % 3; if (m.p[k] < lo[a]) lo[a] = m.p[k]; if (m.p[k] > hi[a]) hi[a] = m.p[k]; } o += j - i; }
      const e = lo.map((a, i) => (a + hi[i]) / 2), half = lo.map((a, i) => Math.max(0.03, (hi[i] - a) / 2)); for (let i = 0; i < size; i++) P[i] -= e[i % 3]; const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.BufferAttribute(a, 3));
      const x = m.x + e[0] * c + e[2] * s, z = m.z - e[0] * s + e[2] * c, y = Math.max(m.y + e[1], terrain(this.w, x, z) + half[1] + 0.02), f = 0.45 + Math.random() * 0.45, t = R.add({ shape: R.box(half[0] * 0.92, half[1] * 0.92, half[2] * 0.92), x, y, z, q: quat, mass: Math.max(0.6, (mass * size) / m.p.length), layer: LAYER.bits, friction: 0.65, spin: 0.35, v: [v[0] * f + r() * 1.5, 0.8 + sp * 0.12 + Math.random() * 1.4, v[2] * f + r() * 1.5], w: [r() * sp * 0.8, r() * sp * 0.6, r() * sp * 0.8], tag: { kind: 'bit', light: true } }); if (!t) { g.dispose(); continue; }
      const o3 = new THREE.Mesh(g, this.mat); o3.receiveShadow = true; o3.userData.mine = true; bits.loose(o3, t, { life: 55 });
    }
    if (chips && sp > 2) bits.burst(WOODY.test(kind) ? 'chunk' : 'hard', m.x, m.y + 0.6, m.z, chips, { size: 0.16, color, v: [v[0] * 0.5, 1.2, v[2] * 0.5], spread: 0.9, fling: 3, life: 25 });
  }
}
