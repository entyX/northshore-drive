/** Place names over buildings: hidden behind walls and hills, spaced apart, and steady from one moment to the next. */
import * as THREE from 'three';
import { terrain } from './data.js';
const v3 = new THREE.Vector3(), MOST = 8;

/** Can the point (x, y, z) be seen from `eye`? Buildings block it, except the one the point belongs to. */
export function seen(w, ground, eye, x, y, z) {
  const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(d / 20)), done = new Set(); for (let k = 0; k <= n; k++) {
    const f = k / n, px = eye.x + dx * f, pz = eye.z + dz * f; if (k && k < n && terrain(w, px, pz) > eye.y + (y - eye.y) * f + 0.5) return false;
    for (const i of ground.near(px, pz)) { if (done.has(i)) continue; done.add(i); const r = w.buildings[i][6]; if (ground.inside(r, x * 10, z * 10)) continue; const top = terrain(w, r[0] / 10, r[1] / 10) + w.buildings[i][1] / 10;
      for (let p = 0, q = r.length - 2; p < r.length; q = p, p += 2) { const ax = r[q] / 10, az = r[q + 1] / 10, bx = r[p] / 10 - ax, bz = r[p + 1] / 10 - az, D = dx * bz - dz * bx; if (!D) continue; const s = ((ax - eye.x) * bz - (az - eye.z) * bx) / D, t = ((ax - eye.x) * dz - (az - eye.z) * dx) / D; if (s > 0.01 && s < 0.995 && t >= 0 && t <= 1 && eye.y + (y - eye.y) * s < top) return false; } } } return true;
}
/** Keeps the most relevant boxes that do not touch each other. items: [score, x, y, width], best first. */
export function spread(items, most = MOST) { const kept = []; for (const q of items) { if (kept.length >= most) break; if (kept.every((k) => Math.abs(k[1] - q[1]) > (k[3] + q[3]) / 2 + 14 || Math.abs(k[2] - q[2]) > 44)) kept.push(q); } return kept; }

/** Can the place's own signboard be read from `eye`, within `far` metres and not from the side? Then it needs no label. */
export const readable = (signs, p, eye, far) => signs.some((s) => { if (s.name !== p[0] || Math.hypot(s.x - p[2], s.z - p[3]) > 60) return false; const x = eye.x - s.x, z = eye.z - s.z, d = Math.hypot(x, z); return d < far && x * s.nx + z * s.nz > d * 0.35; });

export class Labels {
  constructor(g, el) { this.g = g; this.el = el; this.on = new Map(); this.spare = []; this.clock = 0; }
  spot(p) { p.y ??= terrain(this.g.w, p[2], p[3]); return v3.set(p[2], p.y + p[4] + 3, p[3]); }
  /** Twenty times a second. At most four sight checks each time, so this never holds up a frame. */
  place() {
    const { cam, w, settings: S, cams, player } = this.g, c = cam.position, items = []; this.clock++; let tests = 4; if (S.labels && !(this.g.ground.ceiling?.(c.x, c.z) < 1e4) && !(player.driving && cams.car === 3)) {
      const signs = this.g.world.signs(), near = []; for (const p of [...(this.g.mode === 'campaign' ? [] : this.g.bayNames || []), ...w.pois]) { const d = Math.hypot(p[2] - c.x, p[3] - c.z), R = p[1] === 'bay' ? 230 : p[1] === 'campus' || p[1] === 'school' ? 300 : p[1] === 'building' ? 110 : 140; if (d < R && d > 9) near.push([d * (R > 200 ? 0.6 : 1) * (this.on.has(p) ? 0.8 : 1), p]); } near.sort((a, b) => a[0] - b[0]);
      for (const [d, p] of near.slice(0, 36)) { this.spot(p).project(cam); if (v3.z > 1 || v3.z < 0 || Math.abs(v3.x) > 0.96 || Math.abs(v3.y) > 0.8 || (p[1] === 'shop' || p[1] === 'food') && readable(signs, p, c, this.on.has(p) ? 38 : 44)) continue; const x = ((v3.x + 1) / 2) * innerWidth, y = ((1 - v3.y) / 2) * innerHeight; if (x < 300 && y < (this.g.keysOpen ? 430 : 60)) continue; if (!(p.checked > this.clock - 8) && tests > 0) { tests--; p.checked = this.clock; p.clear = seen(w, this.g.ground, c, p[2], p.y + p[4] + 2, p[3]); } if (p.clear && p.checked > this.clock - 60) items.push([d, x, y, p[0].length * 7.4 + 16, p]); }
    }
    const keep = new Set(spread(items).map((q) => q[4])); for (const [p, e] of this.on) if (!keep.has(p)) { e.classList.remove('on'); this.on.delete(p); this.spare.push(e); } for (const p of keep) if (!this.on.has(p)) { let e = this.spare.shift(); if (!e) { e = document.createElement('div'); this.el.append(e); } e.className = p[1]; e.textContent = p[0]; this.on.set(p, e); this.shift(p, e); e.offsetWidth; e.classList.add('on'); }
  }
  shift(p, e) { this.spot(p).project(this.g.cam); e.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px) translate(-50%,-100%)`; }
  move() { for (const [p, e] of this.on) this.shift(p, e); }
  hide() { for (const e of this.on.values()) { e.classList.remove('on'); this.spare.push(e); } this.on.clear(); }
}
