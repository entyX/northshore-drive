/** Mountain bike trails as they are seen: worn earth that shows through the snow, jumps with a timber lip, and a sign where each one starts. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { TRAIL } from './adventure.js';
const NEAR = 420, STEP = 0.4, hyp = Math.hypot, col = new THREE.Color();
const noise = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** The line with a point every STEP metres: [x, z, along x, along z]. */
export function line(p) {
  const o = []; let left = 0; for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2] / 10, az = p[i - 1] / 10, bx = p[i] / 10, bz = p[i + 1] / 10, l = hyp(bx - ax, bz - az); if (!l) continue; let d = left; for (; d < l; d += STEP) o.push([ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l, (bx - ax) / l, (bz - az) / l]); left = d - l; }
  for (let k = 0; k < 2; k++) for (let i = 1; i < o.length - 1; i++) { const x = o[i - 1][2] + o[i + 1][2], z = o[i - 1][3] + o[i + 1][3], l = hyp(x, z) || 1; o[i][2] = x / l; o[i][3] = z / l; } return o;
}
/** Seven points across: packed in the two lines tyres take, loose at the edges. `k` is how far off the middle, `sink` how deep it lies, `c` its colour. */
const ACROSS = [[-1.28, -0.1, '#8a7a64'], [-1, 0.035, '#6d5842'], [-0.45, 0.03, '#4f3d2c'], [0, 0.05, '#654f3a'], [0.45, 0.03, '#4f3d2c'], [1, 0.035, '#6d5842'], [1.28, -0.1, '#8a7a64']];

export class Trails {
  constructor({ w, ground, scene }) {
    this.g = ground; this.w = w; this.scene = scene; this.list = (w.adventure?.trails || []).map((t) => { const p = t.pts, b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i] / 10); b[1] = Math.min(b[1], p[i + 1] / 10); b[2] = Math.max(b[2], p[i] / 10); b[3] = Math.max(b[3], p[i + 1] / 10); } return { t, b, mesh: null }; });
    this.dirt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.wood = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.85 }); this.at = 0;
  }
  /** The trail under a point, or ''. */
  named(x, z) { for (const { t, b } of this.list) if (x > b[0] - 5 && x < b[2] + 5 && z > b[1] - 5 && z < b[3] + 5) for (let i = 0; i < t.pts.length; i += 2) if (hyp(t.pts[i] / 10 - x, t.pts[i + 1] / 10 - z) < 4.5) return t.name; return ''; }
  ribbon(t) {
    const L = line(t.pts), pos = [], rgb = [], idx = [], n = ACROSS.length; L.forEach(([x, z, dx, dz], i) => { const wide = TRAIL * (0.92 + noise(Math.floor(i / 6), 3) * 0.16); for (const [k, up, c] of ACROSS) { const X = x + dz * k * wide, Z = z - dx * k * wide; pos.push(X, terrain(this.w, X, Z) + this.g.ramp(X, Z) + 0.04 + up, Z); col.set(c).multiplyScalar(0.86 + noise(X, Z) * 0.28); rgb.push(col.r, col.g, col.b); } if (i) for (let j = 0; j < n - 1; j++) { const a = (i - 1) * n + j, b = a + 1, d = a + n, e = d + 1; idx.push(a, b, d, b, e, d); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; if (N.getY(Math.floor(N.count / 2)) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); } return g;
  }
  /** Two logs hold up the lip, so a jump can be read from a distance. */
  lips(t, G) { for (const [x, z, h, y] of t.jumps) { const a = h / 100, X = x / 10 + Math.sin(a) * 0.3, Z = z / 10 + Math.cos(a) * 0.3, top = y / 100, base = terrain(this.w, X, Z); for (let k = 0; k * 0.2 < top; k++) { const m = new THREE.Mesh(this.log ||= new THREE.CylinderGeometry(0.1, 0.1, 2.35, 8).rotateZ(Math.PI / 2), this.wood); m.position.set(X, base + top - 0.06 - k * 0.2, Z); m.rotation.y = a; m.castShadow = true; G.add(m); } } }
  /** A routed board on two posts, beside the start and facing whoever arrives. */
  sign(t, G) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#5b3d22'; g.fillRect(0, 0, 768, 384); g.strokeStyle = '#e9d9b4'; g.lineWidth = 10; g.strokeRect(16, 16, 736, 352); g.fillStyle = '#f7ecd0'; g.textAlign = 'center'; g.font = '800 62px Overpass, sans-serif'; g.fillText(t.name, 384, 124, 680); g.font = '600 42px Overpass, sans-serif'; g.fillText(`${(t.len / 1609).toFixed(1)} mi     ${Math.round(t.drop * 3.281)} ft down     ${t.jumps.length} jumps`, 384, 210, 680);
    const hard = t.drop / t.len > 0.1 || t.jumps.length > 12; g.save(); g.translate(230, 292); if (hard) { g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-26, -26, 52, 52); } else { g.fillStyle = '#2f6fd0'; g.fillRect(-28, -28, 56, 56); } g.restore(); g.fillStyle = '#f7ecd0'; g.textAlign = 'left'; g.font = '700 46px Overpass, sans-serif'; g.fillText(hard ? 'Difficult' : 'Intermediate', 284, 308);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const p = t.pts, h = Math.atan2(p[6] - p[0], p[7] - p[1]), x = p[0] / 10 + Math.sin(h) * 3 + Math.cos(h) * 2.4, z = p[1] / 10 + Math.cos(h) * 3 - Math.sin(h) * 2.4, y = terrain(this.w, x, z), S = new THREE.Group(); S.position.set(x, y, z); S.rotation.y = h + Math.PI - 0.35;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 0.07), [this.wood, this.wood, this.wood, this.wood, new THREE.MeshStandardMaterial({ map, roughness: 0.8 }), this.wood]); board.position.y = 1.5; S.add(board); for (const s of [-0.95, 0.95]) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), this.wood); q.position.set(s, 0.75, 0); S.add(q); } S.traverse((q) => { q.castShadow = true; }); G.add(S);
  }
  /** Builds what is near, one trail at a time, and lets go of what is far. */
  update(dt, eye) {
    this.at -= dt; if (this.at > 0) return; this.at = 0.4; for (const q of this.list) {
      const b = q.b, d = hyp(Math.max(b[0] - eye.x, 0, eye.x - b[2]), Math.max(b[1] - eye.z, 0, eye.z - b[3])); if (q.mesh && d > NEAR + 120) { this.scene.remove(q.mesh); q.mesh.traverse((o) => { if (o.geometry !== this.log) o.geometry?.dispose(); if (Array.isArray(o.material)) o.material[4].map.dispose(); }); q.mesh = null; }
      else if (!q.mesh && d < NEAR) { const G = q.mesh = new THREE.Group(), m = new THREE.Mesh(this.ribbon(q.t), this.dirt); m.receiveShadow = true; G.add(m); this.lips(q.t, G); this.sign(q.t, G); this.scene.add(G); return; }
    }
  }
}
