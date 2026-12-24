// The view from the driver's seat: roof lining, working dials and a map on the dash. Only the car you are sitting in has these.
import * as THREE from 'three';
import { restyle } from './restyle.js';
const TAU = Math.PI * 2, FROM = Math.PI * 0.78, SWEEP = Math.PI * 1.44;
/** Where a needle points, for a value on a scale that ends at top. */
export const needle = (v, top) => FROM + SWEEP * Math.min(1, Math.max(0, v / top));
/** The end of the speedometer: the first round number above what the car can do. */
export const dialTop = (spec) => Math.max(60, Math.ceil((spec.top * 2.237 * 1.08) / 20) * 20);

export class Cockpit {
  constructor() { this.vis = null; this.t = 0; this.canvas = null; }
  /** Fit to a car, or null to take everything out again. */
  fit(vis) {
    if (this.vis === vis) return; if (this.vis) { const T = this.trim; if (T.geometry === this.bare) T.geometry = this.full; else T.geometry.setDrawRange(0, Infinity); if (T.userData.stock === this.bare) T.userData.stock = this.full; // it may have been dented meanwhile
      this.group.removeFromParent(); for (const m of this.own) { m.material.dispose(); if (m !== this.lining) m.geometry.dispose(); } } this.vis = vis; if (!vis) return;
    if (!this.canvas) { const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t]; }; [this.canvas, this.dials] = make(640, 240); [this.map, this.screen] = make(320, 200); }
    const g = (this.group = new THREE.Group()), { cabin, body } = vis, paint = body.getObjectByName('paint'); this.lining = new THREE.Mesh(paint.geometry, new THREE.MeshLambertMaterial({ color: '#55554f', side: THREE.BackSide })); this.lining.receiveShadow = false; g.add(this.lining);
    const face = (tex, w, h, [x, y, z], tilt) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, y, z); m.rotation.set(tilt, Math.PI, 0, 'YXZ'); g.add(m); return m; };
    face(this.dials, 0.3, 0.1125, cabin.dials, 0); if (!vis.spec.bus) face(this.screen, 0.2, 0.125, cabin.screen, 0); restyle(g); body.add(g); this.t = 0; this.own = [...g.children];
    // Swap the fixed steering wheel for one that turns.
    this.trim = body.getObjectByName('trim'); this.full = this.trim.geometry; this.bare = new THREE.BufferGeometry(); for (const k in this.full.attributes) this.bare.setAttribute(k, this.full.attributes[k]); this.bare.setDrawRange(0, cabin.fixed); this.bare.boundingSphere = this.full.boundingSphere; this.trim.geometry = this.bare; const [x, y, z, t] = cabin.wheel, column = new THREE.Group(); column.position.set(x, y, z); column.rotation.x = t; this.helm = new THREE.Mesh(vis.helm, vis.mats.trim); column.add(this.helm); g.add(column);
  }
  /** s is the car, map the minimap to show on the screen, idle that no pedal is pressed. */
  update(dt, s, map, night, idle) {
    if (!this.vis) return; this.helm.rotation.z = -s.steer * 5.5; if ((this.t -= dt) > 0) return; this.t = 1 / 20; const c = this.canvas, spec = s.spec, top = dialTop(spec), red = spec.redline, ends = Math.ceil((red * 1.1) / 1000) * 1000, glow = night > 0.5, ink = glow ? '#ffd9a0' : '#eef1ec'; c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, 640, 240); c.textAlign = 'center'; c.textBaseline = 'middle';
    const dial = (x, v, max, step, label, warn = 1e9, show = (q) => q) => {
      c.lineWidth = 7; c.strokeStyle = '#30363a'; c.beginPath(); c.arc(x, 122, 104, 0, TAU); c.stroke(); if (warn < max) { c.strokeStyle = '#d2372b'; c.lineWidth = 9; c.beginPath(); c.arc(x, 122, 94, needle(warn, max), needle(max, max)); c.stroke(); }
      for (let q = 0; q <= max + 1e-6; q += step / 2) { const a = needle(q, max), long = Math.abs(q / step - Math.round(q / step)) < 1e-6, r = long ? 80 : 88; c.strokeStyle = ink; c.lineWidth = long ? 4 : 2; c.beginPath(); c.moveTo(x + Math.cos(a) * r, 122 + Math.sin(a) * r); c.lineTo(x + Math.cos(a) * 97, 122 + Math.sin(a) * 97); c.stroke(); if (long) { c.fillStyle = ink; c.font = '600 21px Overpass, sans-serif'; c.fillText(show(q), x + Math.cos(a) * 62, 124 + Math.sin(a) * 62); } }
      c.fillStyle = '#9aa39f'; c.font = '600 15px Overpass, sans-serif'; c.fillText(label, x, 176); const a = needle(v, max); c.strokeStyle = '#ff5a36'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - Math.cos(a) * 16, 122 - Math.sin(a) * 16); c.lineTo(x + Math.cos(a) * 84, 122 + Math.sin(a) * 84); c.stroke(); c.lineCap = 'butt'; c.fillStyle = '#23282b'; c.beginPath(); c.arc(x, 122, 13, 0, TAU); c.fill(); };
    const mph = s.speed * 2.237; dial(122, (s.rpm || 0) * red, ends, ends > 9000 ? 2000 : 1000, spec.electric ? 'MOTOR' : 'RPM x1000', red * 0.94, (q) => q / 1000); dial(518, mph, top, top > 170 ? 40 : 20, 'MPH');
    c.fillStyle = ink; c.font = '700 62px Overpass, sans-serif'; c.fillText(Math.round(mph), 320, 96); c.font = '600 40px Overpass, sans-serif'; c.fillStyle = '#ffcf40'; c.fillText(s.rev || s.vf < -0.5 ? 'R' : idle && s.speed < 0.3 ? 'N' : spec.electric ? 'D' : s.gear, 320, 160); this.dials.needsUpdate = true;
    if (map?.width && !spec.bus) { const m = this.map, k = Math.max(320 / map.width, 200 / map.height); m.fillStyle = '#1b2326'; m.fillRect(0, 0, 320, 200); m.drawImage(map, 160 - (map.width * k) / 2, Math.min(0, 100 - map.height * k * 0.62), map.width * k, map.height * k); if (glow) { m.fillStyle = 'rgba(8,14,20,.55)'; m.fillRect(0, 0, 320, 200); } this.screen.needsUpdate = true; }
  }
}
