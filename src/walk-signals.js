/** Walk / don't-walk signals with push buttons and a countdown, at both ends of crossings with traffic lights. */
import * as THREE from 'three';
import { merge, tint } from './shapes.js';
import { propLike } from './walkers.js';
import { terrain } from './data.js';
import { U } from './materials.js';
import { walkState, WALK, CLEARING } from './walk-time.js';
const SHOWN = 48, NEAR = 130, COLS = 4, ROWS = 4, MAN = 10, HAND = 11, HEAD_Y = 2.55;
const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return tint(g, c); };
const shape = () => { const p = new THREE.CylinderGeometry(0.05, 0.055, 2.9, 8); p.translate(0, 1.45, 0.16); return merge([tint(p, '#6f7674'), box(0.46, 0.46, 0.2, 0, HEAD_Y, 0, '#1c1f1e'), box(0.5, 0.03, 0.16, 0, HEAD_Y + 0.245, -0.14, '#1c1f1e'), box(0.12, 0.3, 0.05, 0, 1.12, 0.09, '#d9b321'), box(0.07, 0.07, 0.03, 0, 1.05, 0.055, '#c8cccb')]); };
/** Digits 0 to 9, the walking person and the raised hand, drawn by us as plain lamp shapes. */
function atlas() {
  const c = document.createElement('canvas'), s = 64; c.width = COLS * s; c.height = ROWS * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 62px Overpass, Arial, sans-serif';
  const cell = (i, f) => { g.save(); g.translate((i % COLS) * s, Math.floor(i / COLS) * s); f(); g.restore(); }, line = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); g.stroke(); };
  for (let i = 0; i < 10; i++) cell(i, () => g.fillText(i, s / 2, s / 2 + 5));
  cell(MAN, () => { g.beginPath(); g.arc(35, 9, 6, 0, 7); g.fill(); line(10, 34, 22, 31, 38); line(5.5, 33, 21, 21, 28, 18, 38); line(5.5, 35, 21, 43, 30, 51, 32); line(7, 31, 39, 40, 48, 42, 60); line(7, 30, 39, 26, 50, 16, 59); });
  cell(HAND, () => { for (const [x, y] of [[20, 14], [28, 8], [36, 9], [44, 15]]) line(6.5, x, y, x, 38); line(6.5, 53, 28, 45, 44); g.beginPath(); g.moveTo(17, 32); g.lineTo(47.5, 32); g.lineTo(47, 48); g.quadraticCurveTo(43, 60, 32, 60); g.quadraticCurveTo(19, 60, 17, 46); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class WalkSignals {
  constructor(w, scene, roads, life, furniture) {
    this.roads = roads; this.t = 0; this.items = (life.walks || []).map(([x, z, h, node, heading, len], id) => ({ id, x: x / 10, z: z / 10, y: terrain(w, x / 10, z / 10), h: h / 100, node, heading: heading / 100, len: len / 10 })); this.near = []; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    this.posts = new THREE.InstancedMesh(shape(), propLike('walkpost'), SHOWN); this.posts.castShadow = true; const g = new THREE.PlaneGeometry(1, 1); g.rotateY(Math.PI); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(SHOWN * 3), 1); g.setAttribute('cell', this.cell);
    const m = new THREE.MeshBasicMaterial({ map: atlas(), transparent: true, depthWrite: false, toneMapped: false }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=vec2((mod(cell,${COLS}.)+uv.x)/${COLS}.,1.-(floor(cell/${COLS}.)+1.-uv.y)/${ROWS}.);`); };
    this.lamps = new THREE.InstancedMesh(g, m, SHOWN * 3); this.lamps.renderOrder = 2; for (const q of [this.posts, this.lamps]) { q.frustumCulled = false; q.count = 0; scene.add(q); } this.lamps.setColorAt(0, this.c.set('#fff'));
    for (const i of this.items) furniture?.put({ kind: 'walk', id: i.id, walk: i, x: i.x + Math.sin(i.h) * 0.16, z: i.z + Math.cos(i.h) * 0.16, r: 0.055, h: 2.9, mass: 45, breakAt: 5, broken: false }); furniture?.on((f) => { if (f.kind === 'walk') { f.walk.down = f.broken ? f.dir : undefined; this.t = 0; this.at = null; } });
  }
  update(cam, dt, clock) {
    if ((this.t -= dt) > 0) return; this.t = 0.25; const { o, posts, lamps } = this;
    if (!this.at || Math.hypot(cam.x - this.at[0], cam.z - this.at[1]) > 12) {
      this.at = [cam.x, cam.z]; this.near = this.items.map((i) => [Math.hypot(i.x - cam.x, i.z - cam.z), i]).filter((d) => d[0] < NEAR).sort((a, b) => a[0] - b[0]).slice(0, SHOWN).map((d) => d[1]);
      this.near.forEach((i, k) => { o.position.set(i.x, i.y, i.z); if (i.down === undefined) o.rotation.set(0, i.h, 0); else { o.quaternion.setFromAxisAngle(new THREE.Vector3(Math.cos(i.down), 0, -Math.sin(i.down)), 1.5); o.position.y += 0.1; } o.scale.setScalar(1); o.updateMatrix(); posts.setMatrixAt(k, o.matrix); }); posts.count = this.near.length; posts.instanceMatrix.needsUpdate = true;
    }
    let n = 0; const put = (i, cell, x, size, colour) => { const s = Math.sin(i.h), c = Math.cos(i.h), b = -0.105; o.position.set(i.x + c * x + s * b, i.y + HEAD_Y, i.z - s * x + c * b); o.rotation.set(0, i.h, 0); o.scale.set(size * 0.62, size, 1); if (cell >= MAN) o.scale.x = size; o.updateMatrix(); lamps.setMatrixAt(n, o.matrix); lamps.setColorAt(n, this.c.set(colour)); this.cell.setX(n++, cell); };
    for (const i of this.near) { if (i.down !== undefined) continue; const [state, left] = walkState(this.roads, i.node, i.heading, i.len, clock), day = U.uNight.value > 0.4 ? 1 : 0.9; this.c.setScalar(day);
      if (state === WALK) put(i, MAN, 0, 0.38, '#f3f6ff'); else if (state === CLEARING) { if (clock % 1 < 0.5) put(i, HAND, 0.1, 0.23, '#ff7a1e'); const d = String(Math.min(99, left)); [...d].forEach((q, k) => put(i, +q, d.length > 1 ? -0.045 - k * 0.11 : -0.1, 0.2, '#ffa02e')); } else put(i, HAND, 0, 0.36, '#ff6a14'); }
    lamps.count = n; lamps.instanceMatrix.needsUpdate = lamps.instanceColor.needsUpdate = this.cell.needsUpdate = true;
  }
}
