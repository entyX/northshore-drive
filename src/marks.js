// Tyre marks and smoke, driven by how fast each axle really slides (CarSim.slipF / slipR).
import * as THREE from 'three';
const QUADS = 2600, PUFFS = 140, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Marks {
  constructor(scene, ground) {
    this.ground = ground; this.pos = new Float32Array(QUADS * 12); this.col = new Float32Array(QUADS * 16); const idx = new Uint32Array(QUADS * 6); for (let i = 0; i < QUADS; i++) idx.set([0, 1, 2, 1, 3, 2].map((k) => i * 4 + k), i * 6);
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); for (const a of Object.values(g.attributes)) a.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh); this.n = 0; this.last = new WeakMap();
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.5, 'rgba(255,255,255,.3)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    this.puff = Array.from({ length: PUFFS }, () => ({ life: 0 })); this.next = 0; this.pp = new Float32Array(PUFFS * 3); this.pc = new Float32Array(PUFFS * 4); this.ps = new Float32Array(PUFFS); const h = (this.h = new THREE.BufferGeometry()); h.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); h.setAttribute('color', new THREE.BufferAttribute(this.pc, 4)); h.setAttribute('puff', new THREE.BufferAttribute(this.ps, 1));
    const m = new THREE.PointsMaterial({ size: 1, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float puff;').replace('gl_PointSize = size;', 'gl_PointSize = size * puff;'); }; this.smoke = new THREE.Points(h, m); this.smoke.frustumCulled = false; this.smoke.renderOrder = 4; scene.add(this.smoke);
  }
  clear() { this.col.fill(0); this.g.attributes.color.needsUpdate = true; this.last = new WeakMap(); for (const p of this.puff) p.life = 0; }
  /** sims: every car close enough to matter. light: 0 to 1, how bright smoke looks right now. */
  update(dt, sims, { wet = false, light = 1 } = {}) {
    let dirty = false; for (const s of sims) {
      let L = this.last.get(s); if (!L) this.last.set(s, (L = [null, null, null, null])); const c = s.spec, fx = Math.sin(s.h), fz = Math.cos(s.h), hard = s.kind !== 0 && s.kind !== 3;
      for (let i = 0; i < 4; i++) {
        const front = i < 2, slip = front ? s.slipF : s.slipR, on = !s.air && slip > 0.12 && s.speed + (front ? s.skidF : s.skidR) > 1.5, side = i & 1 ? -1 : 1, o = (front ? c.wb / 2 : -c.wb / 2), t = side * (c.W / 2 - 0.13); if (!on) { L[i] = null; continue; }
        const x = s.x + fx * o + fz * t, z = s.z + fz * o - fx * t, p = L[i]; if (!p) { L[i] = { x, z, y: this.ground.height(x, z, s.y) }; continue; } const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.22) { if (front || Math.random() > 0.2) continue; this.blow(x, p.y, z, slip, s, wet, light); continue; } if (d > 4) { L[i] = null; continue; }
        const y = this.ground.height(x, z, s.y), w = 0.1 + Math.abs(dx * fz - dz * fx) / d * 0.05, nx = (-dz / d) * w, nz = (dx / d) * w, k = this.n++ % QUADS, a = clamp(slip * (hard ? (wet ? 0.22 : 0.62) : 0.4), 0, 0.62), q = [x + nx, y + 0.025, z + nz, x - nx, y + 0.025, z - nz], from = p.q || [p.x + nx, p.y + 0.025, p.z + nz, p.x - nx, p.y + 0.025, p.z - nz];
        this.pos.set([...from, ...q], k * 12); const col = hard ? [0.02, 0.02, 0.025] : [0.13, 0.09, 0.05]; for (let v = 0; v < 4; v++) this.col.set([...col, v < 2 ? p.a ?? a : a], k * 16 + v * 4); L[i] = { x, z, y, q, a }; dirty = true; if (Math.random() < slip * (front ? 0.25 : 0.5)) this.blow(x, y, z, slip, s, wet, light);
      }
    }
    if (dirty) { const k = this.n % QUADS; for (let i = 0; i < 40; i++) { const q = ((k + i) % QUADS) * 16; for (let v = 3; v < 16; v += 4) this.col[q + v] *= 0.9; } this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; } // the oldest marks fade before they are reused
    let live = 0; this.puff.forEach((p, i) => { if (p.life <= 0) { this.ps[i] = 0; this.pc[i * 4 + 3] = 0; return; } live++; p.life -= dt; const t = Math.min(1, 1 - p.life / p.span); p.x += p.vx * dt; p.y += (0.5 + t * 0.4) * dt; p.z += p.vz * dt; p.vx *= 1 - dt * 1.4; p.vz *= 1 - dt * 1.4; this.pp.set([p.x, p.y, p.z], i * 3); this.pc.set([p.c, p.c, p.c * 1.01, p.a * Math.min(1, t * 6) * (1 - t) ** 1.4], i * 4); this.ps[i] = p.s * (0.8 + t * 3.2); });
    if (live || this.live) for (const a of Object.values(this.h.attributes)) a.needsUpdate = true; this.live = live;
  }
  /** Dust and steam from a crash. */
  cloud(x, y, z, n, c = 0.7, s = 0.8) { for (let i = 0; i < n; i++) { const p = this.puff[this.next++ % PUFFS], r = () => Math.random() - 0.5; p.span = p.life = 0.9 + Math.random() * 1.1; p.x = x + r() * 0.8; p.y = y + r() * 0.3; p.z = z + r() * 0.8; p.vx = r() * 2.4; p.vz = r() * 2.4; p.a = 0.22; p.c = c; p.s = s; } }
  blow(x, y, z, slip, s, wet, light) { const p = this.puff[this.next++ % PUFFS], soft = s.kind === 0; p.span = p.life = 0.8 + Math.random() * 0.8; p.x = x; p.y = y + 0.18; p.z = z; const vx = Math.sin(s.h) * s.vf + Math.cos(s.h) * s.vl, vz = Math.cos(s.h) * s.vf - Math.sin(s.h) * s.vl; p.vx = vx * 0.25 + (Math.random() - 0.5); p.vz = vz * 0.25 + (Math.random() - 0.5); p.a = clamp(slip, 0, 1) * (wet ? 0.12 : soft ? 0.2 : 0.3); p.c = (soft ? 0.55 : 0.86) * light; p.s = 0.55; }
}
