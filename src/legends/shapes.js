/** Our own shapes for the JSN update: the hammer, a cape, hand-held weapons, jets, missiles, a portal, a gun counter and the wall. */
import * as THREE from 'three';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o });
const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };

/** Mjolnir: a short handle with a leather wrap and a loop, and a heavy square head. Held at the top of the handle; the head hangs below. */
export function hammer() {
  const g = new THREE.Group(), steel = std('#8f969d', { metalness: 0.92, roughness: 0.32 }), dark = std('#4a4f55', { metalness: 0.85, roughness: 0.4 }), leather = std('#4a2d1c', { roughness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10), leather, 0, -0.12, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.035, 10), dark, 0, 0.06, 0));
  const loop = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), leather, 0, 0.11, 0); g.add(loop);
  const head = mesh(new THREE.BoxGeometry(0.17, 0.15, 0.29), steel, 0, -0.34, 0); g.add(head);
  for (const z of [-0.148, 0.148]) g.add(mesh(new THREE.BoxGeometry(0.14, 0.12, 0.012), dark, 0, -0.34, z));
  const rune = glow('#8fd8ff', { transparent: true, opacity: 0.0 }); for (const x of [-0.088, 0.088]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07), rune); r.position.set(x, -0.34, 0); r.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(r); }
  g.userData.rune = rune; return g;
}

/**
 * Asgardian armour, in the game's plain shaded style: a breastplate with six round discs, a back plate, layered
 * pauldrons, bracers, a belt with a buckle, greaves, a winged helm and a cape held by two clasps. Each piece hangs on a
 * joint of the body (rig.js: 0 hips, 1 chest, 2 head, 3 and 5 shoulders, 4 and 6 elbows, 8 and 11 knees), so it moves with it.
 */
export function armour() {
  const steel = std('#9aa1a8', { metalness: 0.85, roughness: 0.32 }), dark = std('#3b3f46', { metalness: 0.7, roughness: 0.45 }), gold = std('#b8913f', { metalness: 0.8, roughness: 0.35 }), leather = std('#3d2a1d', { roughness: 0.85 }), out = {};
  const plate = (w, h, d, bulge) => { const g = new THREE.BoxGeometry(w, h, d, 6, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) + bulge * (1 - x * x * 0.8) * (1 - y * y * 0.4)); } g.computeVertexNormals(); return g; };
  // chest: plate over the ribs, six discs in two rows of three, a collar
  const chest = new THREE.Group(); chest.add(mesh(plate(0.33, 0.3, 0.05, 0.04), dark, 0, 0.25, 0.085));
  for (const x of [-0.068, 0.068]) for (const y of [0.17, 0.25, 0.33]) { const d = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16), steel, x, y, 0.15 - Math.abs(y - 0.25) * 0.15); d.rotation.x = Math.PI / 2; chest.add(d); const ring = mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 16), gold, x, y, 0.162 - Math.abs(y - 0.25) * 0.15); chest.add(ring); }
  chest.add(mesh(plate(0.31, 0.26, 0.04, 0.03), dark, 0, 0.26, -0.095).rotateY(Math.PI)); const collar = mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 18, Math.PI), steel, 0, 0.405, 0.01); collar.rotation.x = -Math.PI / 2 + 0.25; chest.add(collar);
  for (const x of [-0.13, 0.13]) { const c = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 14), gold, x, 0.385, 0.06); c.rotation.x = Math.PI / 2 - 0.4; chest.add(c); }
  out.chest = chest;
  // pauldrons: three overlapping shells on each shoulder
  out.shoulders = [1, -1].map((s) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = mesh(new THREE.SphereGeometry(0.085 - i * 0.012, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), i ? steel : dark, s * (0.02 + i * 0.012), 0.025 - i * 0.045, 0); m.scale.set(1.15, 0.7, 1.05); m.rotation.z = -s * (0.35 + i * 0.15); g.add(m); } return g; });
  // bracers on the forearms, greaves on the shins
  const tube = (r0, r1, h, m) => mesh(new THREE.CylinderGeometry(r0, r1, h, 12), m);
  out.bracers = [0, 1].map(() => { const g = new THREE.Group(), t = tube(0.047, 0.041, 0.15, steel); t.position.y = -0.16; g.add(t); for (const y of [-0.095, -0.225]) { const b = tube(0.05, 0.05, 0.018, gold); b.position.y = y; g.add(b); } return g; });
  out.greaves = [0, 1].map(() => { const g = new THREE.Group(), t = tube(0.062, 0.052, 0.3, steel); t.position.set(0, -0.22, 0.008); g.add(t); const k = mesh(new THREE.SphereGeometry(0.055, 10, 6), dark, 0, -0.02, 0.04); k.scale.set(1, 0.8, 0.7); g.add(k); return g; });
  // belt and buckle round the hips, and a short plated skirt
  const belt = new THREE.Group(), band = tube(0.165, 0.17, 0.055, leather); band.scale.z = 0.72; band.position.y = 0.06; belt.add(band); belt.add(mesh(new THREE.BoxGeometry(0.075, 0.06, 0.02), gold, 0, 0.06, 0.124));
  for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.48, f = mesh(new THREE.BoxGeometry(0.075, 0.13, 0.012), dark, Math.sin(a) * 0.168, -0.02, Math.cos(a) * 0.125); f.rotation.y = a; f.rotation.x = -0.12; belt.add(f); } out.belt = belt;
  // the helm: a steel cap with a nose guard and two swept wings
  const helm = new THREE.Group(), cap = mesh(new THREE.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, 0.125, 0); cap.scale.set(1, 0.95, 1.08); helm.add(cap); const rim = tube(0.12, 0.12, 0.02, gold); rim.scale.z = 1.08; rim.position.y = 0.125; helm.add(rim); 
  const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.quadraticCurveTo(0.05, 0.12, 0.02, 0.2); wing.quadraticCurveTo(-0.03, 0.1, -0.06, 0.05); wing.lineTo(0, 0); const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.008, bevelEnabled: false });
  for (const s of [1, -1]) { const w = mesh(wg, steel, s * 0.112, 0.15, -0.01); w.rotation.set(0, s * Math.PI / 2, -s * 0.5); helm.add(w); } out.helm = helm;
  out.cape = cape(); return out;
}
/** The cape: wider at the hem, curved round the back, top edge at the origin. Ripples come from flutter(). */
export function cape() {
  const geo = new THREE.PlaneGeometry(1, 1.05, 8, 14); geo.translate(0, -0.525, 0); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), y = p.getY(i), down = -y / 1.05, w = 0.3 + down * 0.28, x = u * w; p.setX(i, x); p.setZ(i, -Math.cos(u * 1.6) * 0.07 * (1 - down * 0.4) - down * 0.04); }
  geo.computeVertexNormals(); const m = new THREE.Mesh(geo, std('#8e1218', { side: THREE.DoubleSide, roughness: 0.8 })); m.castShadow = true; m.userData.base = Float32Array.from(p.array); return m;
}
/** Ripples along a cape: k is how hard the wind blows. The hem moves most. */
export function flutter(c, t, k) { const p = c.geometry.attributes.position, b = c.userData.base; for (let i = 0; i < p.count; i++) { const y = -b[i * 3 + 1], x = b[i * 3]; p.setZ(i, b[i * 3 + 2] - y * y * 0.25 * k + Math.sin(t * (4 + k * 9) - y * 5 + x * 4) * 0.03 * (0.3 + k) * y); } p.needsUpdate = true; c.geometry.computeVertexNormals(); }

/** A weapon in the right hand: barrel along +z. */
export function gun(id, color) {
  const g = new THREE.Group(), m = std(color, { metalness: 0.5, roughness: 0.45 }), grip = std('#141516'); const L = { pistol: 0.2, smg: 0.34, shotgun: 0.72, rifle: 0.8, rpg: 1.1 }[id] || 0.2;
  if (id === 'rpg') { const tube = mesh(new THREE.CylinderGeometry(0.055, 0.055, L, 12), m); tube.rotation.x = Math.PI / 2; tube.position.z = 0.1; g.add(tube); const war = mesh(new THREE.ConeGeometry(0.08, 0.24, 10), std('#59624a')); war.rotation.x = Math.PI / 2; war.position.z = 0.1 + L / 2 + 0.1; g.add(war); g.add(mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), grip, 0, -0.08, 0)); }
  else { g.add(mesh(new THREE.BoxGeometry(0.05, 0.07, L), m, 0, 0.02, L / 2 - 0.05)); g.add(mesh(new THREE.BoxGeometry(0.04, 0.11, 0.05), grip, 0, -0.05, 0)); if (id !== 'pistol') g.add(mesh(new THREE.BoxGeometry(0.035, 0.1, 0.04), grip, 0, -0.06, 0.12)); if (id === 'rifle' || id === 'shotgun') g.add(mesh(new THREE.BoxGeometry(0.045, 0.08, 0.22), m, 0, 0.0, -0.14)); }
  g.userData.muzzle = new THREE.Vector3(0, 0.03, id === 'rpg' ? 0.1 + L / 2 + 0.2 : L - 0.04); return g;
}

/** A fighter jet, nose along +z, about 15 m long. */
export function jet() {
  const g = new THREE.Group(), body = std('#737a80', { metalness: 0.55, roughness: 0.45 }), dark = std('#3c4146', { metalness: 0.5 });
  const f = mesh(new THREE.CylinderGeometry(0.75, 0.95, 13, 12), body); f.rotation.x = Math.PI / 2; g.add(f);
  const nose = mesh(new THREE.ConeGeometry(0.75, 3, 12), body); nose.rotation.x = Math.PI / 2; nose.position.z = 8; g.add(nose);
  const can = mesh(new THREE.SphereGeometry(0.6, 12, 8), std('#1b2a33', { metalness: 0.9, roughness: 0.1 })); can.scale.set(0.8, 0.7, 2.2); can.position.set(0, 0.7, 3.4); g.add(can);
  const wing = new THREE.Shape(); wing.moveTo(0, 2.5); wing.lineTo(6.5, -2.2); wing.lineTo(6.5, -3.4); wing.lineTo(0, -3.6); const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.18, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
  for (const s of [1, -1]) { const w = mesh(wg, body); w.scale.x = s; g.add(w); const t = mesh(new THREE.BoxGeometry(0.12, 2.2, 1.9), dark, s * 1.1, 1.2, -5.4); t.rotation.z = -s * 0.3; g.add(t); const st = mesh(new THREE.BoxGeometry(2.4, 0.1, 1.4), body, s * 1.8, 0, -5.8); g.add(st); }
  const burn = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.2, 10, 1, true), glow('#ffb259', { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); burn.rotation.x = -Math.PI / 2; burn.position.z = -8; g.add(burn); g.userData.burn = burn; return g;
}
export function missile() { const g = new THREE.Group(), w = std('#e9e9e4'); const b = mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 8), w); b.rotation.x = Math.PI / 2; g.add(b); const n = mesh(new THREE.ConeGeometry(0.11, 0.35, 8), std('#9b2a22')); n.rotation.x = Math.PI / 2; n.position.z = 1.02; g.add(n); for (const a of [0, Math.PI / 2]) { const fin = mesh(new THREE.BoxGeometry(0.5, 0.02, 0.25), w, 0, 0, -0.75); fin.rotation.z = a; g.add(fin); } const fire = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glow('#ffcf6b')); fire.position.z = -0.95; fire.scale.z = 2; g.add(fire); return g; }

/** A tear in the sky: a burning ring round a swirl. Faces +z; radius about 30 m. */
export function portal(inner = '#3e1b7a', rim = '#ff5a2a') {
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(30, 2.4, 12, 64), glow(rim)); g.add(ring);
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), grad = x.createRadialGradient(128, 128, 10, 128, 128, 128); grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, '#c7a4ff'); grad.addColorStop(0.7, inner); grad.addColorStop(1, '#0b0414'); x.fillStyle = grad; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 5; for (let i = 0; i < 9; i++) { x.beginPath(); for (let a = 0; a < 9; a += 0.1) { const r = a * 13, t = a + (i / 9) * 6.283; x.lineTo(128 + Math.cos(t) * r, 128 + Math.sin(t) * r); } x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const disc = new THREE.Mesh(new THREE.CircleGeometry(29, 48), glow('#ffffff', { map: tex, side: THREE.DoubleSide, transparent: true, opacity: 0.92, fog: false })); g.add(disc); g.userData.disc = disc; g.userData.ring = ring;
  const halo = new THREE.Mesh(new THREE.RingGeometry(31, 52, 64), glow(rim, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.add(halo); return g;
}

/** Writing on a board, for signs and the wall. */
export function board(w, h, draw, px = 512) { const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / w); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); }

/** The gun counter: a stall with a sign. Front along +z. */
export function counter(name) {
  const g = new THREE.Group(), wood = std('#3b2f27'), metal = std('#585d62', { metalness: 0.6 });
  g.add(mesh(new THREE.BoxGeometry(2.8, 1.05, 0.7), wood, 0, 0.52, 0)); g.add(mesh(new THREE.BoxGeometry(2.9, 0.06, 0.8), metal, 0, 1.07, 0)); g.add(mesh(new THREE.BoxGeometry(3.2, 2.8, 0.15), std('#24272a'), 0, 1.4, -1.0));
  for (const x of [-1.5, 1.5]) g.add(mesh(new THREE.BoxGeometry(0.1, 3.1, 0.1), metal, x, 1.55, -0.95));
  const s = board(3.2, 0.7, (x, W, H) => { x.fillStyle = '#121314'; x.fillRect(0, 0, W, H); x.fillStyle = '#d8b24a'; x.font = `800 ${H * 0.5}px Overpass, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, W / 2, H * 0.55); }); s.position.set(0, 3.25, -0.9); g.add(s);
  for (const [i, id] of ['pistol', 'smg', 'shotgun', 'rifle', 'rpg'].entries()) { const k = gun(id, '#2f3236'); k.rotation.y = Math.PI / 2; k.position.set(-1.1 + i * 0.55, 1.3 + (i % 2) * 0.55, -0.88); g.add(k); }
  return g;
}

/** The stone wall at Cascadia with its grid of dull tiles. Front along +z. */
export function wall() {
  const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(3.4, 2.6, 0.45), std('#6d6258', { roughness: 0.95 }), 0, 1.3, 0));
  const face = board(2.6, 1.9, (x, W, H) => { x.fillStyle = '#3a332d'; x.fillRect(0, 0, W, H); const s = Math.min(W, H) / 6.2; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { x.fillStyle = (r * 5 + c) % 3 ? '#4e463e' : '#7f6a3a'; x.fillRect(W / 2 - 2.5 * s + c * s + 4, H * 0.08 + r * s + 4, s - 8, s - 8); } x.fillStyle = '#b59a5a'; x.font = `600 ${H * 0.06}px Overpass Mono, monospace`; x.textAlign = 'center'; x.fillText('ONLY THE PATIENT MAY PASS', W / 2, H * 0.96); });
  face.position.set(0, 1.4, 0.231); g.add(face); return g;
}

/** A football, long axis along z. */
export function football() { const m = mesh(new THREE.SphereGeometry(0.11, 12, 8), std('#7a3e1d', { roughness: 0.7 })); m.scale.z = 1.6; return m; }
export function ringMark(r = 1.3, color = '#ffd33d') { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.82, r, 32), glow(color, { transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }
export function mine() { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 12), std('#2d3324', { metalness: 0.4 }), 0, 0.06, 0)); g.add(mesh(new THREE.SphereGeometry(0.05, 6, 4), glow('#ff2a1a'), 0, 0.14, 0)); return g; }
export function spikes() { const g = new THREE.Group(), m = std('#6a6f74', { metalness: 0.8 }); g.add(mesh(new THREE.BoxGeometry(4, 0.05, 0.3), std('#2b2b2b'), 0, 0.03, 0)); for (let i = 0; i < 16; i++) g.add(mesh(new THREE.ConeGeometry(0.03, 0.14, 4), m, -1.9 + i * 0.25, 0.12, 0)); return g; }
