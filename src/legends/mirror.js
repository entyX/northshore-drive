/**
 * The other Earth: Bothell, but not ours. The same streets and buildings, drawn by the game's own map, with the town
 * empty and burning, a red sky with our Earth hanging in it, ash in the air, soldiers in the streets, the Void
 * overhead, and the core: a black tower in a clearing that holds this world in place. A bomb at its foot ends it.
 */
import * as THREE from 'three';
import { portal, gun } from './shapes.js';
import { Character } from '../character.js';
import { restyle } from '../restyle.js';
import { anyLook } from '../looks.js';
import { terrain } from '../data.js';

export const SOLDIERS = 22, WRAITHS = 8, TALL = 140;
const hyp = Math.hypot;

/** An Earth painted on a canvas: ours, blue and green under white cloud, or theirs, burning: dark seas, black land split by fire, smoke for cloud. */
export function earthTexture(burning = false) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = burning ? '#3a0c08' : '#123f7a'; g.fillRect(0, 0, 1024, 512); let s = burning ? 23 : 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const x = r() * 1024, y = 90 + r() * 330, R = 30 + r() * 90; g.fillStyle = burning ? ['#1a1210', '#24160f', '#2e1a10', '#140c0a'][i % 4] : ['#3d6b2f', '#55803a', '#8a7a4a', '#6f8a46'][i % 4]; g.beginPath(); for (let a = 0; a < 6.3; a += 0.3) { const k = R * (0.6 + r() * 0.5); g.lineTo(x + Math.cos(a) * k * 1.4, y + Math.sin(a) * k); } g.fill(); }
  if (burning) { g.strokeStyle = '#ff6a1a'; g.lineWidth = 2; g.shadowColor = '#ffb040'; g.shadowBlur = 8; for (let i = 0; i < 70; i++) { let x = r() * 1024, y = 80 + r() * 350; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); } g.shadowBlur = 0; }
  g.fillStyle = burning ? '#5a4a44' : '#eef4f7'; g.fillRect(0, 0, 1024, 34); g.fillRect(0, 486, 1024, 26); g.globalAlpha = burning ? 0.35 : 0.55; for (let i = 0; i < 90; i++) { g.fillStyle = burning ? '#3a3430' : '#ffffff'; g.beginPath(); g.ellipse(r() * 1024, r() * 512, 20 + r() * 70, 5 + r() * 12, r() * 0.6, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** A whole planet with its halo, for hanging in a sky. */
export function globe(burning = false) {
  const g = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ map: earthTexture(burning), fog: false })); ball.rotation.z = 0.4; ball.renderOrder = 5; g.add(ball); g.userData.ball = ball;
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.08, 32, 16), new THREE.MeshBasicMaterial({ color: burning ? '#ff6a2a' : '#8fc6ff', transparent: true, opacity: burning ? 0.3 : 0.22, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.renderOrder = 6; g.add(halo); g.frustumCulled = false; return g;
}

export class Mirror {
  constructor(scene, ground, w) { this.scene = scene; this.ground = ground; this.w = w; this.on = false; this.g = null; }
  get y() { return 0; }
  /** Opens it around an open spot (x, z); `fires` are points where buildings burn. Returns where the player arrives. */
  open(x, z, fires = []) {
    this.close(); const g = (this.g = new THREE.Group()); this.scene.add(g); this.on = true; this.t = 0; this.fate = ''; this.bomb = null; this.broken = false; this.chunks = []; this.wave = null; this.flare = null; this.fires = fires;
    const base = this.ground.height(x, z, terrain(this.w, x, z)); this.x = x; this.z = z; this.base = base;
    // the core: a black tower with ribs, rings that turn round it, a crystal on top and a beam into the sky
    const dark = new THREE.MeshStandardMaterial({ color: '#17141c', metalness: 0.7, roughness: 0.35 }), vein = new THREE.MeshStandardMaterial({ color: '#2a0f12', emissive: '#ff3a1a', emissiveIntensity: 1.8, roughness: 0.4 });
    const tower = new THREE.Group(); tower.position.set(x, base, z); g.add(tower); this.tower = tower;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(14, 18, 6, 8), dark); foot.position.y = 3; foot.castShadow = foot.receiveShadow = true; tower.add(foot);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 9, TALL, 8, 6), dark); shaft.position.y = TALL / 2; shaft.castShadow = true; tower.add(shaft);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, rib = new THREE.Mesh(new THREE.BoxGeometry(0.8, TALL * 0.92, 0.8), vein); rib.position.set(Math.cos(a) * 6, TALL * 0.46, Math.sin(a) * 6); rib.rotation.z = Math.cos(a) * 0.04; rib.rotation.x = -Math.sin(a) * 0.04; tower.add(rib); }
    this.rings = [0.35, 0.6, 0.82].map((h, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(16 - i * 3.5, 0.9, 8, 48), vein); m.position.y = TALL * h; m.rotation.x = Math.PI / 2; tower.add(m); return m; });
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(9, 0), new THREE.MeshStandardMaterial({ color: '#ffd2c2', emissive: '#ff5a2a', emissiveIntensity: 2.4, flatShading: true, roughness: 0.15 })); this.crystal.position.y = TALL + 10; tower.add(this.crystal);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4000, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#ff6a3a', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.beam.position.y = TALL + 2000; tower.add(this.beam);
    this.glow = { intensity: 0 }; // no lights of its own: a new light makes every material in the town compile again
    // our Earth in their sky, with a thin blue halo
    this.earth = globe(false); this.ball = this.earth.userData.ball; this.sky = [1500, 1500]; this.nearness = 0; g.add(this.earth);
    // ash and embers round the camera
    const n = 600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 120, Math.random() * 60, (Math.random() - 0.5) * 120], i * 3); const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.ash = new THREE.Points(ag, new THREE.PointsMaterial({ color: '#ffb070', size: 0.08, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); this.ash.frustumCulled = false; g.add(this.ash);
    // their soldiers: dark armour, a red visor, a blaster
    this.soldiers = []; const visor = new THREE.MeshBasicMaterial({ color: '#ff3355', toneMapped: false });
    for (let i = 0; i < SOLDIERS; i++) { const F = new Character({ ...anyLook(40 + i), top: 5, legs: 1, shoes: 2, hat: 0, bag: 0, glasses: 0, height: 2, build: 2, suit: { topColour: '#2b2230', legsColour: '#1b161f', shoesColour: '#110d14' } }); restyle(F.root); F.root.traverse((o) => { o.castShadow = false; }); const v = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), visor); v.position.set(0, 0.14, 0.1); F.head.add(v); const b = gun('rifle', '#2d2230'); b.rotation.x = -Math.PI / 2; b.position.set(0, -0.05, 0.02); F.arms[1].hand.add(b); g.add(F.root); const a = i * 2.399, r = 25 + ((i * 53) % 150), sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r; this.soldiers.push({ F, x: sx, z: sz, y: this.ground.height(sx, sz, base + 3), h: a, cool: 1.5 + (i % 5) * 0.6, dead: 0, vx: 0, vy: 0, vz: 0, spin: 0 }); }
    // the Void: winged things that circle the tower
    this.wraiths = []; const body = new THREE.MeshStandardMaterial({ color: '#140818', roughness: 0.5, metalness: 0.3, emissive: '#2a0015', emissiveIntensity: 0.6 }), eye = new THREE.MeshBasicMaterial({ color: '#ff2440', toneMapped: false }), wingG = new THREE.ConeGeometry(1.2, 6, 3);
    for (let i = 0; i < WRAITHS; i++) { const m = new THREE.Group(), b = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), body); b.scale.set(1, 0.8, 1.8); m.add(b); for (const s of [1, -1]) { const wing = new THREE.Mesh(wingG, body); wing.rotation.z = s * Math.PI / 2; wing.position.x = s * 3.4; m.add(wing); m.userData[s > 0 ? 'l' : 'r'] = wing; } const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), eye); e.position.z = 3.4; m.add(e); g.add(m); this.wraiths.push({ mesh: m, a: (i / WRAITHS) * 6.283, r: 60 + (i % 4) * 30, y: 45 + (i % 3) * 20, sp: 0.25 + (i % 3) * 0.07, dead: false, cool: 3 + i * 0.5, x: 0, z: 0, yy: 0 }); }
    // where the bomb goes: a gold ring on the ground and a column of light you can see from across town
    const gold = { color: '#ffc838', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }, mark = new THREE.Group(); mark.position.set(x + 15.5, base, z); this.plantAt = [x + 15.5, base + 1, z];
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.18, 8, 48), new THREE.MeshBasicMaterial({ ...gold, opacity: 0.95 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; mark.add(ring);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 260, 16, 1, true), new THREE.MeshBasicMaterial({ ...gold, opacity: 0.32, side: THREE.DoubleSide })); col.position.y = 130; mark.add(col); g.add(mark); this.mark = mark; this.markRing = ring;
    this.home = portal('#173a5c', '#5af0ff'); this.home.position.set(x + 90, base + 40, z); this.home.lookAt(x, base + 40, z); g.add(this.home); this.home.visible = false;
    return { x: x - 160, y: base + 60, z: z - 160 };
  }
  close() { if (!this.g) return; this.scene.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); }); this.g = null; this.on = false; this.bomb = null; this.broken = false; this.flare = null; this.wave = null; this.chunks = []; }
  get coreAt() { return [this.x, this.base + 4, this.z]; }
  get homeAt() { const p = this.home.position; return [p.x, p.y, p.z]; }
  alive() { return this.wraiths.filter((w) => !w.dead); }
  wraithAt(w) { return [this.x + w.x, this.base + w.yy, this.z + w.z]; }
  soldierAt(q) { return [q.x, q.y + 1, q.z]; }
  /** Each frame. me: the player's body; cam: the camera; on.bolt(a, b, atMe). */
  update(dt, me, cam, on) {
    if (!this.on) return; this.t += dt; const T = this.t;
    const k = this.nearness || 0, far = 1 - k * 0.3; this.earth.scale.setScalar(260 + k * 420); this.earth.position.set(cam.position.x + this.sky[0] * far, cam.position.y + 1300 * far, cam.position.z + this.sky[1] * far); this.ball.rotation.y += dt * 0.01;
    this.ash.position.set(cam.position.x, cam.position.y - 20, cam.position.z); const ap = this.ash.geometry.attributes.position; for (let i = 0; i < ap.count; i++) { let y = ap.getY(i) + dt * (0.6 + (i % 7) * 0.15); if (y > 60) y -= 60; ap.setY(i, y); ap.setX(i, ap.getX(i) + Math.sin(T + i) * dt * 0.3); } ap.needsUpdate = true;
    if (!this.broken) { this.rings.forEach((r, i) => { r.rotation.z += dt * (0.3 + i * 0.25) * (i % 2 ? -1 : 1); r.position.y = TALL * [0.35, 0.6, 0.82][i] + Math.sin(T * 0.8 + i) * 2; }); this.crystal.rotation.y += dt * 0.7; this.crystal.material.emissiveIntensity = 2.2 + 0.6 * Math.sin(T * 3); this.beam.material.opacity = 0.3 + 0.12 * Math.sin(T * 5); }
    if (this.mark.visible) { this.markRing.scale.setScalar(1 + Math.sin(T * 4) * 0.12); this.markRing.rotation.z += dt; }
    this.home.rotation.z += dt * 0.6; this.home.userData.disc.rotation.z -= dt * 1.4;
    for (const f of this.fires) if (Math.random() < dt * 1.4) on.fire(f);
    for (const q of this.soldiers) {
      const F = q.F; if (q.dead) { q.dead += dt; q.vy -= 9.8 * dt; q.x += q.vx * dt; q.z += q.vz * dt; const fl = this.ground.height(q.x, q.z, q.y + 1); q.y = Math.max(fl, q.y + q.vy * dt); if (q.y <= fl) { q.vx *= 0.8; q.vz *= 0.8; } F.root.rotation.x = Math.min(1.5, F.root.rotation.x + dt * 5); F.root.rotation.y += q.spin * dt; F.root.position.set(q.x, q.y, q.z); F.pose(dt, { speed: 0, air: true }); if (q.dead > 6) F.root.visible = false; continue; }
      const dx = me.x - q.x, dz = me.z - q.z, d = hyp(dx, dz), seen = d < 170 && this.fate; F.root.visible = d < 260; if (d > 260) continue; let sp = 0; if (seen && d > 14) { sp = d > 60 ? 4.4 : 2.4; const nx = q.x + (dx / d) * sp * dt, nz = q.z + (dz / d) * sp * dt; if (!this.ground.hit(nx, nz, 0.4, q.y)) { q.x = nx; q.z = nz; } else sp = 0; } if (seen) q.h = Math.atan2(dx, dz); q.y = this.ground.height(q.x, q.z, q.y + 1);
      F.root.position.set(q.x, q.y - 0.05, q.z); F.root.rotation.y = q.h; F.pose(dt, { speed: sp, air: false });
      if (seen && d < 70 && (q.cool -= dt) < 0) { q.cool = 2.2 + Math.random() * 2.4; const a = [q.x + Math.sin(q.h) * 0.6, q.y + 1.35, q.z + Math.cos(q.h) * 0.6], miss = Math.random() < 0.28 ? 0 : 1, b = [me.x + (Math.random() - 0.5) * 4 * miss, me.y + 1 + (Math.random() - 0.5) * 2 * miss, me.z + (Math.random() - 0.5) * 4 * miss]; on.bolt(a, b, !miss); }
    }
    for (const w of this.wraiths) {
      if (w.dead) { w.mesh.position.y -= dt * 30; w.mesh.rotation.x += dt * 3; if (w.mesh.position.y < this.ground.height(w.mesh.position.x, w.mesh.position.z, 1e4)) w.mesh.visible = false; continue; }
      w.a += dt * w.sp; const mx = me.x - this.x, mz = me.z - this.z, my = me.y - this.base, near = hyp(mx - w.x, mz - w.z, my - w.yy) < 80; let tx = Math.cos(w.a) * w.r, tz = Math.sin(w.a) * w.r, ty = w.y + Math.sin(T * 1.3 + w.a) * 8; if (near && this.fate) { tx = mx + Math.cos(w.a) * 18; tz = mz + Math.sin(w.a) * 18; ty = my + 8; }
      const k = Math.min(1, dt * 1.6); w.x += (tx - w.x) * k; w.z += (tz - w.z) * k; w.yy += (ty - w.yy) * k; w.mesh.position.set(this.x + w.x, this.base + w.yy, this.z + w.z); w.mesh.rotation.y = Math.atan2(tx - w.x + Math.cos(w.a + 1.57), tz - w.z + Math.sin(w.a + 1.57)); const flap = Math.sin(T * 9 + w.a) * 0.5; w.mesh.userData.l.rotation.x = flap; w.mesh.userData.r.rotation.x = -flap;
      if (near && this.fate && (w.cool -= dt) < 0) { w.cool = 4 + Math.random() * 3; on.bolt(this.wraithAt(w), [me.x + (Math.random() - 0.5) * 3, me.y + 1, me.z + (Math.random() - 0.5) * 3], Math.random() < 0.3); }
    }
    for (const c of this.chunks) { c.m.position.addScaledVector(c.v, dt); c.v.y -= 9.8 * dt; const fl = this.ground.height(c.m.position.x, c.m.position.z, 1e4); if (c.m.position.y < fl) { c.m.position.y = fl; c.v.set(0, 0, 0); } else { c.m.rotation.x += c.r[0] * dt; c.m.rotation.z += c.r[1] * dt; } }
    if (this.wave) { this.wave.t += dt; this.wave.m.scale.setScalar(1 + this.wave.t * 120); this.wave.m.material.opacity = Math.max(0, 1 - this.wave.t / 4); }
    if (this.flare) { this.flare.scale.multiplyScalar(1 + dt * 1.2); this.flare.material.opacity = Math.max(0, this.flare.material.opacity - dt * 0.35); }
    if (this.bomb) { this.bomb.t += dt; this.bomb.light.material.color.set(Math.floor(this.bomb.t * (2 + this.bomb.t * 0.12)) % 2 ? '#ff2020' : '#400000'); }
    if (this.falling) { this.falling.t += dt; const k = Math.min(1, this.falling.t / 7); this.tower.rotation.z = k * k * 1.45; this.tower.position.y = this.base - k * 8; }
  }
  /** Hits: soldiers and wraiths by the caller; this is only for the tower, which shrugs everything off. */
  hit() { return ''; }
  down(q, dir = [0, 1, 0]) { if (q.dead) return; const l = hyp(...dir) || 1; q.dead = 0.001; q.vx = (dir[0] / l) * 14; q.vz = (dir[2] / l) * 14; q.vy = 7; q.spin = (Math.random() - 0.5) * 10; }
  scatter(x, y, z, r) { let n = 0; for (const q of this.soldiers) { if (q.dead) continue; if (hyp(q.x - x, q.y + 1 - y, q.z - z) < r) { this.down(q, [q.x - x, 2, q.z - z]); n++; } } return n; }
  blast(x, y, z, r) { let n = 0; for (const w of this.wraiths) { if (w.dead) continue; const [a, b, c] = this.wraithAt(w); if (hyp(a - x, b - y, c - z) < r + 4) { w.dead = true; n++; } } return n; }
  /** The bomb at the tower's foot: a casing with straps and a blinking light. */
  plant() {
    this.mark.visible = false;
    const g = new THREE.Group(); g.position.set(this.x + 15.5, this.base, this.z); const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), new THREE.MeshStandardMaterial({ color: '#3a3d33', metalness: 0.6, roughness: 0.4 })); box.position.y = 0.55; box.castShadow = true; g.add(box);
    for (const [x, z] of [[0.81, 0], [-0.81, 0], [0, 0.81], [0, -0.81]]) { const s = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.02 : 1.1, 0.5, z ? 0.02 : 1.1), new THREE.MeshBasicMaterial({ color: '#ffcc33', toneMapped: false })); s.position.set(x, 0.6, z); g.add(s); }
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff2020', toneMapped: false })); light.position.y = 1.25; g.add(light); this.g.add(g); this.bomb = { g, light, t: 0 };
  }
  /** It goes off: a sun at the tower's foot, a ring of light across the town, the rings and crystal thrown down and the tower falling. */
  breakUp() {
    const g = this.g; this.broken = true; if (this.bomb) this.bomb.g.visible = false; this.beam.visible = false; this.glow.intensity = 0; for (const q of this.soldiers) if (!q.dead) this.down(q, [q.x - this.x, 3, q.z - this.z]);
    for (const m of [...this.rings, this.crystal]) { const at = m.getWorldPosition(new THREE.Vector3()); this.tower.remove(m); m.position.copy(at); g.add(m); this.chunks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 40, 10 + Math.random() * 20, (Math.random() - 0.5) * 40), r: [(Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2] }); }
    const rock = new THREE.MeshStandardMaterial({ color: '#17141c', metalness: 0.6, roughness: 0.5, flatShading: true }); for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 3, 0), rock); m.position.set(this.x + (Math.random() - 0.5) * 16, this.base + Math.random() * TALL, this.z + (Math.random() - 0.5) * 16); m.castShadow = true; g.add(m); this.chunks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 50, Math.random() * 25, (Math.random() - 0.5) * 50), r: [(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3] }); }
    const wave = new THREE.Mesh(new THREE.TorusGeometry(10, 1.2, 8, 64), new THREE.MeshBasicMaterial({ color: '#ffe2b0', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); wave.rotation.x = Math.PI / 2; wave.position.set(this.x, this.base + 3, this.z); g.add(wave); this.wave = { m: wave, t: 0 };
    const sun = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 1, fog: false, toneMapped: false })); sun.position.set(this.x, this.base + 10, this.z); g.add(sun); this.flare = sun; this.falling = { t: 0 };
  }
}
