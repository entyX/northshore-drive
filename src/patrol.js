// How Bothell Police look and sound: our own livery with plain lettering, light bars, sirens and a search light.
// All cars share a few instanced meshes, so ten of them cost about as much to draw as one.
import * as THREE from 'three';
import { FLEET, HEAVY } from './police.js';
import { crowdOf } from './crowd.js';
const MAX = 48, BLUE = '#12395c', wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function lettering() { // left half: door panel, right half: tailgate
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d'); g.fillStyle = BLUE; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#f5d14a'; g.fillRect(0, 0, 1024, 7); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 62px Overpass, sans-serif'; g.fillText('BOTHELL POLICE', 384, 72, 700); g.font = '800 72px Overpass, sans-serif'; g.fillText('POLICE', 896, 72, 230);
  for (const [y, back, ink, side, tail] of [[128, '#121416', '#e9ecee', 'BOTHELL POLICE   S.W.A.T.', 'S.W.A.T.'], [256, '#4a4a34', '#15160f', 'WASHINGTON NATIONAL GUARD', 'GUARD']]) { g.fillStyle = back; g.fillRect(0, y, 1024, 128); g.fillStyle = ink; g.font = '800 54px Overpass, sans-serif'; g.fillText(side, 384, y + 68, 700); g.font = '800 72px Overpass, sans-serif'; g.fillText(tail, 896, y + 70, 230); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function panels(c) { // stripe with lettering along both sides and the tail
  const pos = [], uv = [], w = c.W / 2 + 0.012, l = c.wb / 2 - c.r * 1.2, y0 = c.sill + 0.24, y1 = y0 + Math.min((2 * l * 128) / 768, c.corps === 'guard' ? 0.3 : 9), row = c.corps === 'swat' ? 1 : c.corps === 'guard' ? 2 : 0, v0 = 1 - (row + 1) / 3, v1 = 1 - row / 3, quad = (a, b, d, e, u0, u1) => { pos.push(...a, ...b, ...d, ...a, ...d, ...e); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
  quad([w, y0, l], [w, y0, -l], [w, y1, -l], [w, y1, l], 0, 0.75); quad([-w, y0, -l], [-w, y0, l], [-w, y1, l], [-w, y1, -l], 0, 0.75); const t = -c.L / 2 - 0.02, k = 0.42, ty = c.deck - 0.36; quad([k, ty, t], [-k, ty, t], [-k, ty + 0.17, t], [k, ty + 0.17, t], 0.75, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
function glow() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

export class PatrolView {
  constructor(scene) {
    this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.c = new THREE.Color(); const many = (g, m, n, shadow) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; o.castShadow = !!shadow; scene.add(o); return o; };
    const text = new THREE.MeshStandardMaterial({ map: lettering(), roughness: 0.45, metalness: 0.1 });
    this.kinds = [...FLEET, ...HEAVY].map((spec) => { const body = crowdOf(scene).ledger(spec, MAX); body.setColorAt(0, this.c.set('#fff')); return { spec, body, side: many(panels(spec), text, MAX) }; });
    const olive = new THREE.MeshStandardMaterial({ color: '#4a4934', roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: '#1a1c1b', roughness: 0.6 }); this.ring = many(new THREE.CylinderGeometry(0.62, 0.7, 0.34, 10, 1, true).translate(0, 0.17, 0), olive, MAX, true); olive.side = THREE.DoubleSide; this.barrel = many(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8).rotateX(Math.PI / 2).translate(0, 0.42, 0.75), iron, MAX, true);
    this.bar = many(new THREE.BoxGeometry(1.16, 0.07, 0.26), new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.4 }), MAX, true); this.lamp = many(new THREE.BoxGeometry(0.5, 0.1, 0.24), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX * 2); this.lamp.setColorAt(0, this.c.set('#fff'));
    const halo = { map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }; this.pool = many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...halo, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MAX * 2 + 1); this.pool.setColorAt(0, this.c.set('#fff')); this.pool.renderOrder = 3;
    this.spikes = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 0.32), new THREE.MeshStandardMaterial({ color: '#d8b400', roughness: 0.6 })); this.spikes.visible = false; scene.add(this.spikes); this.heli = { x: 0, z: 0, on: 0 }; this.t = 0;
  }
  /** units: pursuit cars; traffic: ordinary cars, some of them patrols; p: the player. */
  update(dt, police, traffic, p, { night, stars, seen, spikes, ground }) {
    this.t += dt; const n = this.kinds.map(() => 0), { o, c } = this; let bars = 0, lamps = 0, pools = 0, rings = 0; const put = (m, i, x, y, z) => { o.position.set(x, y, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    const show = (spec, x, y, z, h, pitch, roll, lit, id, u) => {
      const k = Math.max(0, this.kinds.findIndex((q) => q.spec === spec)), K = this.kinds[k], i = n[k]; if (i >= MAX || bars >= MAX) return; n[k]++; o.scale.setScalar(1); o.rotation.set(-pitch, h, roll); const own = u?.vis?.root.parent && u.vis.root.visible; if (own) o.scale.setScalar(0.0001); put(K.body, i, x, y, z); K.body.setColorAt(i, c.set(spec.coat || '#f4f5f3')); if (own) { o.scale.setScalar(u.crumple?.level > 0.3 ? 0.0001 : 1); o.updateMatrix(); } K.side.setMatrixAt(i, o.matrix); o.scale.setScalar(1);
      const fx = Math.sin(h), fz = Math.cos(h), at = (spec.g[1] + spec.g[2]) / 2 + 0.25, top = spec.roof + 0.09, bx = x + fx * at, bz = z + fz * at, by = y + top + Math.sin(pitch) * at; if (spec.turret) { put(this.ring, rings, x - fx * 0.2, y + spec.roof - 0.02, z - fz * 0.2); const a = u?.aimAt ?? h; o.rotation.set(-pitch, a, roll); put(this.barrel, rings++, x - fx * 0.2, y + spec.roof - 0.02, z - fz * 0.2); } if (spec.corps === 'guard') return; put(this.bar, bars++, bx, by, bz); const beat = (this.t * 2.6 + id * 0.37) % 1, quick = Math.sin(this.t * 38 + id) > -0.35;
      for (const s of [1, -1]) { const on = lit && quick && (beat < 0.5) === (s > 0); o.rotation.set(-pitch, h, roll); put(this.lamp, lamps, bx + fz * s * 0.3, by + 0.05, bz - fx * s * 0.3); this.lamp.setColorAt(lamps++, c.set(s > 0 ? '#ff1f16' : '#2356ff').multiplyScalar(on ? 2.6 : 0.16)); if (on && night > 0.3) { o.rotation.set(0, 0, 0); o.scale.setScalar(15); put(this.pool, pools, x + fz * s * 2, y + 0.12, z - fx * s * 2); this.pool.setColorAt(pools++, c.set(s > 0 ? '#ff2a1c' : '#2c5cff').multiplyScalar(0.55 * night)); o.scale.setScalar(1); } }
    };
    for (const u of police.units) show(u.sim.spec, u.sim.x, u.sim.y, u.sim.z, u.sim.h, u.sim.pitch || 0, u.sim.roll || 0, u.lights, u.id, u); for (const q of traffic.list) if (q.police) show(q.police, q.x, q.y, q.z, q.h, q.p || 0, 0, false, 0); for (const q of traffic.ghosts) if (q.police) show(q.police, q.x, q.y, q.z, q.h, q.p || 0, q.roll || 0, q.lights, q.id, q);
    // five stars at night: a search light from above, circling when the player is lost
    const H = this.heli, want = stars >= 5 && night > 0.4 ? 1 : 0; H.on += (want - H.on) * Math.min(1, dt); if (H.on > 0.02) { const l = police.law.last || p, a = this.t * 0.7, tx = seen ? p.x : l.x + Math.sin(a) * 45, tz = seen ? p.z : l.z + Math.cos(a * 1.3) * 45; if (Math.hypot(H.x - tx, H.z - tz) > 300) { H.x = tx; H.z = tz; } H.x += (tx - H.x) * Math.min(1, dt * 2.2); H.z += (tz - H.z) * Math.min(1, dt * 2.2); o.rotation.set(0, 0, 0); o.scale.setScalar(26); put(this.pool, pools, H.x, ground.height(H.x, H.z, p.y) + 0.14, H.z); this.pool.setColorAt(pools++, c.set('#e8f1ff').multiplyScalar(0.8 * H.on)); }
    this.spikes.visible = !!spikes; if (spikes) { this.spikes.position.set(spikes.x, spikes.y + 0.07, spikes.z); this.spikes.rotation.y = spikes.h; this.spikes.scale.x = spikes.half * 2; }
    this.kinds.forEach((K, i) => { K.body.count = K.side.count = n[i]; K.body.instanceMatrix.needsUpdate = K.side.instanceMatrix.needsUpdate = true; K.body.instanceColor.needsUpdate = true; }); for (const [m, k] of [[this.ring, rings], [this.barrel, rings], [this.bar, bars], [this.lamp, lamps], [this.pool, pools]]) { m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

/** Two synthesised sirens for the nearest units: a slow wail far away, a fast yelp up close. */
export class Siren {
  constructor(sound) { this.sound = sound; this.v = []; }
  start() { const c = this.sound.ctx; this.v = [0, 1].map((i) => { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner(); o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 0.7; g.gain.value = 0; o.connect(f).connect(g).connect(pan).connect(this.sound.comp); o.start(); return { o, g, pan, k: i * 1.7 }; }); }
  update(dt, units, p, view, on) {
    if (!this.sound.ctx) return; const near = on ? units.filter((u) => u.lights && u.mode !== 'block' && u.sim.spec.corps !== 'guard').map((u) => [Math.hypot(u.sim.x - p.x, u.sim.z - p.z), u]).sort((a, b) => a[0] - b[0]) : []; if (!this.v.length) { if (!near.length) return; this.start(); }
    const t = this.sound.ctx.currentTime; this.v.forEach((s, i) => { const [d, u] = near[i] || [1e9]; const quiet = p.speed < 1 && d < 14 && !u?.own; s.k += dt * (d < 45 ? 3.1 : 0.32); s.o.frequency.setTargetAtTime(980 + Math.sin(s.k * Math.PI * 2) * 420, t, 0.02); s.g.gain.setTargetAtTime(u && !quiet ? clamp(0.17 / (1 + (d / 45) ** 2), 0, 0.17) * (d > 420 ? 0 : 1) : 0, t, 0.12); if (u) s.pan.pan.setTargetAtTime(-Math.sin(wrap(Math.atan2(u.sim.x - p.x, u.sim.z - p.z) - view)) * 0.7, t, 0.08); });
  }
}
