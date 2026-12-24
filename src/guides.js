/** Freeway guide signs: overhead panels on steel arms, ramp entrance signs, route shields. Each is built when the viewer comes near. */
import * as THREE from 'three';
import { GUIDE, CLEAR, PAD, ROW, SHIELD, panelSize } from './guide-signs.js';
import { U } from './materials.js';
import { restyle } from './restyle.js';
import { merge, tint } from './shapes.js';
import { terrain } from './data.js';

const GREEN = '#00614a', WHITE = '#f4f5f0', YELLOW = '#fdc50b', FONT = 'Overpass, "Highway Gothic", Arial, sans-serif', STEEL = '#8d9497', BACK = '#a3a8a8';
const box = (w, h, d, x, y, z, c = STEEL) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return tint(g, c); };
const tube = (r0, r1, h, x, y, z) => { const g = new THREE.CylinderGeometry(r1, r0, h, 10); g.translate(x, y + h / 2, z); return tint(g, STEEL); };

/** Route shield about `s` wide with its corner at (x, y). Interstate: the public US shape. State route: a plain white rounded plate of our own. */
function shield(g, [system, number], x, y, s) {
  const w = s * (number.length > 2 ? 1.18 : 1), m = x + w / 2; g.save(); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (system === 'I') {
    const shape = () => { g.beginPath(); g.moveTo(x + w * 0.08, y + s * 0.02); g.quadraticCurveTo(x + w * 0.3, y + s * 0.12, m, y + s * 0.02); g.quadraticCurveTo(x + w * 0.7, y + s * 0.12, x + w * 0.92, y + s * 0.02); g.quadraticCurveTo(x + w * 1.04, y + s * 0.34, x + w * 0.94, y + s * 0.62); g.quadraticCurveTo(x + w * 0.82, y + s * 0.9, m, y + s); g.quadraticCurveTo(x + w * 0.18, y + s * 0.9, x + w * 0.06, y + s * 0.62); g.quadraticCurveTo(x - w * 0.04, y + s * 0.34, x + w * 0.08, y + s * 0.02); g.closePath(); };
    shape(); g.fillStyle = '#1d3f8f'; g.fill(); g.save(); g.clip(); g.fillStyle = '#b01c2a'; g.fillRect(x - w, y, w * 3, s * 0.27); g.fillStyle = WHITE; g.fillRect(x - w, y + s * 0.27, w * 3, s * 0.03); g.restore(); shape(); g.strokeStyle = WHITE; g.lineWidth = s * 0.045; g.stroke();
    g.fillStyle = WHITE; g.font = `800 ${s * 0.12}px ${FONT}`; g.fillText('INTERSTATE', m, y + s * 0.19, w * 0.7); g.font = `800 ${s * 0.5}px ${FONT}`; g.fillText(number, m, y + s * 0.6, w * 0.82);
  } else { g.fillStyle = WHITE; g.strokeStyle = '#15181a'; g.lineWidth = s * 0.03; g.beginPath(); g.roundRect(x + s * 0.02, y + s * 0.04, w - s * 0.04, s * 0.92, s * (system === 'US' ? 0.3 : 0.42)); g.fill(); g.stroke(); g.fillStyle = '#15181a'; g.font = `800 ${s * 0.54}px ${FONT}`; g.fillText(number, m, y + s * 0.55, w * 0.78); }
  g.restore(); return w;
}
function arrow(g, x, y, s, side) { g.save(); g.translate(x, y); g.rotate(side * 0.785); g.fillStyle = WHITE; g.fillRect(-s * 0.09, -s * 0.12, s * 0.18, s * 0.62); g.beginPath(); g.moveTo(0, -s * 0.55); g.lineTo(s * 0.36, -s * 0.02); g.lineTo(s * 0.1, -s * 0.12); g.lineTo(-s * 0.1, -s * 0.12); g.lineTo(-s * 0.36, -s * 0.02); g.fill(); g.restore(); }

/** One panel as a texture, exit tab included. */
function face(panel, kind, aniso) {
  const [exit, routes, places, note, side] = panel, S = panelSize(panel, kind), k = S.k || 1, px = Math.min(kind === GUIDE.OVERHEAD ? 110 : 150 / k, 1000 / S.w), c = document.createElement('canvas'), H = S.h + S.tab; c.width = Math.ceil(S.w * px); c.height = Math.ceil(H * px); const g = c.getContext('2d'); g.scale(px * k, px * k);
  const w = S.w / k, h = S.h / k, tab = S.tab / k, plate = (x, y, a, b, r = 0.16) => { g.fillStyle = GREEN; g.beginPath(); g.roundRect(x, y, a, b, r); g.fill(); g.strokeStyle = WHITE; g.lineWidth = 0.05; g.beginPath(); g.roundRect(x + 0.05, y + 0.05, a - 0.1, b - 0.1, r * 0.8); g.stroke(); };
  g.textBaseline = 'middle'; g.fillStyle = WHITE;
  if (kind === GUIDE.ROUTE) { let y = 0; if (routes[0][2]) { g.fillStyle = routes[0][0] === 'I' ? '#1d3f8f' : WHITE; g.beginPath(); g.roundRect(0.04, 0, w - 0.08, 0.31, 0.04); g.fill(); g.fillStyle = routes[0][0] === 'I' ? WHITE : '#15181a'; g.textAlign = 'center'; g.font = `800 0.2px ${FONT}`; type(g, routes[0][2], w / 2, 0.165, w - 0.16, 0.2); y = 0.36; } shield(g, routes[0], routes[0][1].length > 2 ? 0 : 0.06, y, 0.64); }
  else if (kind === GUIDE.GORE) { plate(0, 0, w, h, 0.1); g.fillStyle = WHITE; g.textAlign = 'center'; type(g, 'EXIT', w / 2, 0.36, w - 0.3, 0.34); type(g, exit, w / 2 - 0.24, 0.98, w - 0.85, 0.52); arrow(g, w - 0.36, 1, 0.5, side); }
  else {
    if (tab) { const t = Math.min(w, 1.25 + exit.length * 0.28); plate(side < 0 ? 0 : w - t, 0, t, tab + 0.02, 0.1); g.fillStyle = WHITE; g.textAlign = 'center'; type(g, `EXIT ${exit}`, (side < 0 ? 0 : w - t) + t / 2, tab / 2 + 0.03, t - 0.24, 0.34); }
    plate(0, tab, w, h); const W = w - (side ? 0.95 : 0), x0 = side < 0 ? 0.95 : 0, m = x0 + W / 2; const used = (routes.length ? SHIELD + 0.12 : 0) + (places.length + (note ? 1 : 0)) * ROW; let y = tab + (h - used) / 2;
    if (routes.length) { g.font = `800 0.42px ${FONT}`; const part = routes.map((r) => [r, SHIELD * (r[1].length > 2 ? 1.18 : 1), r[2] ? r[2].length * 0.27 : 0]), all = part.reduce((s, p) => s + p[1] + (p[2] ? p[2] + 0.14 : 0) + 0.18, -0.18); let x = m - all / 2; for (const [r, a, b] of part) { shield(g, r, x, y, SHIELD); x += a + 0.14; g.fillStyle = WHITE; g.textAlign = 'left'; if (b) { type(g, r[2], x, y + SHIELD / 2 + 0.03, b, 0.4); x += b; } x += 0.18; } y += SHIELD + 0.12; }
    g.fillStyle = WHITE; g.textAlign = 'center'; for (const p of places) { type(g, p, m, y + ROW / 2 + 0.02, W - PAD * 1.6, 0.5); y += ROW; } if (note) type(g, note, m, y + ROW / 2 + 0.02, W - PAD * 1.6, 0.42); if (side) arrow(g, side < 0 ? 0.58 : w - 0.58, tab + h / 2, 0.92, side);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return { t, w: S.w, h: H, body: S.h, tab: S.tab };
}
/** Text drawn at 100 px and scaled down: canvases round very small font sizes. */
function type(g, s, x, y, max, size) { g.save(); g.translate(x, y); g.scale(size / 100, size / 100); g.font = `800 100px ${FONT}`; g.fillText(s, 0, 0, (max / size) * 100); g.restore(); }

export class Guides {
  constructor(w, scene, renderer) {
    this.w = w; this.scene = scene; this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); this.live = new Map(); this.steel = new THREE.MeshLambertMaterial({ vertexColors: true }); this.wait = 0;
    this.items = (w.guides || []).map((q, i) => ({ i, x: q[0] / 10, z: q[1] / 10, h: q[2] / 100, kind: q[3], arm: q[4] / 10, y: q[5] / 100, panels: q[6], far: [900, 420, 260, 300][q[3]] })); restyle(new THREE.Mesh(undefined, this.steel));
  }
  build(o) {
    const root = new THREE.Group(), y0 = terrain(this.w, o.x, o.z), parts = [], up = o.y - y0, faces = o.panels.map((p) => face(p, o.kind, this.aniso)); root.position.set(o.x, y0, o.z); root.rotation.y = o.h; // local +z is the way of travel, +x its left
    const show = (f, x, y, z) => { const m = new THREE.MeshLambertMaterial({ map: f.t, emissiveMap: f.t, emissive: '#ffffff', transparent: false, alphaTest: 0.5 }), p = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), m); p.rotation.y = Math.PI; p.position.set(x, y + f.h / 2, z); p.userData.face = true; restyle(p); root.add(p); parts.push(box(f.w - 0.08, f.body - 0.08, 0.03, x, y + f.body / 2, z + 0.03, BACK)); };
    if (o.kind === GUIDE.OVERHEAD) {
      const W = faces.reduce((s, f) => s + f.w + 0.25, -0.25), low = up + CLEAR.over, mid = low + Math.max(...faces.map((f) => f.body)) / 2, end = o.arm + Math.sign(o.arm || 1) * W * 0.42; parts.push(tube(0.3, 0.2, mid + 0.75, 0, -0.3, 0.32), tube(0.45, 0.45, 0.5, 0, -0.3, 0.32));
      for (const y of [mid - 0.55, mid + 0.35]) parts.push(box(Math.abs(end), 0.16, 0.16, end / 2, y, 0.3)); const n = Math.max(2, Math.round(Math.abs(end) / 1.6)); for (let k = 1; k <= n; k++) { const x = (end * k) / n, g = new THREE.BoxGeometry(0.07, Math.hypot(0.9, end / n), 0.07); g.rotateZ(Math.atan2(end / n, 0.9) * (k % 2 ? 1 : -1)); g.translate(x - end / n / 2, mid - 0.1, 0.3); parts.push(tint(g, STEEL)); }
      let x = o.arm + W / 2; for (const f of faces) { show(f, x - f.w / 2, low, 0.12); x -= f.w + 0.25; }
    } else if (o.kind === GUIDE.SIDE) { const f = faces[0]; for (const s of [-1, 1]) parts.push(box(0.11, CLEAR.side + f.body, 0.11, s * f.w * 0.3, (CLEAR.side + f.body) / 2 - 0.2, 0.1)); show(f, 0, CLEAR.side, 0); }
    else { const low = o.kind === GUIDE.GORE ? 1.5 : 1.95, f = faces[0]; parts.push(box(0.07, low + f.h, 0.07, 0, (low + f.h) / 2 - 0.1, 0.07)); show(f, 0, low, 0); if (o.kind === GUIDE.ROUTE) parts.pop(); }
    const m = new THREE.Mesh(merge(parts), this.steel); m.castShadow = true; root.add(m); if (o.down !== undefined) { o.tip = 1; this.lean(o, root, 0); } this.scene.add(root); return root;
  }
  /** Knocked over: tips away from the car. Put back up when a new game starts. */
  fell(f) { const o = this.items[f.guide]; if (!f.broken) { o.down = undefined; this.live.get(o)?.rotation.set(0, o.h, 0); return; } o.down = f.dir; o.tip = 0; const r = this.live.get(o); if (r) this.lean(o, r, 0.02); }
  lean(o, r, dt) { o.tip = Math.min(1, o.tip + dt * 2.4 + o.tip * dt * 6); const a = o.tip * 1.5, ax = Math.cos(o.down), az = -Math.sin(o.down); r.quaternion.setFromAxisAngle(new THREE.Vector3(ax, 0, az), a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.h)); }
  drop(o) { const r = this.live.get(o); this.live.delete(o); this.scene.remove(r); r.traverse((m) => { m.geometry?.dispose(); if (m.userData.face) { m.material.map.dispose(); m.material.dispose(); } }); }
  /** Builds at most one sign per call, so a new one never costs a visible pause. */
  update(eye, dt, reach = 1) {
    for (const [o, r] of this.live) if (o.down !== undefined && o.tip < 1) this.lean(o, r, dt); for (const r of this.live.values()) for (const m of r.children) if (m.userData.face) m.material.emissiveIntensity = 0.16 + U.uNight.value * 0.34; if ((this.wait -= dt) > 0) return; this.wait = 0.12; let best = null, bd = 1e9;
    for (const o of this.items) { const d = Math.hypot(o.x - eye.x, o.z - eye.z), far = o.far * Math.max(0.6, reach); if (this.live.has(o)) { if (d > far * 1.12) this.drop(o); } else if (d < far && d < bd) { bd = d; best = o; } } if (best) this.live.set(best, this.build(best));
  }
}
