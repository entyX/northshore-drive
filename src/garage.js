/** The garage: a car on a turntable, what you own, and numbers measured from the driving model itself. */
import * as THREE from 'three';
import { ALL_CARS, isFree, tierOf, specOf, title } from './cars.js';
import { CarSim } from './physics.js';
import { PAINTS, buildCar } from './vehicles.js';
const $ = (s) => document.querySelector(s), FULL = { throttle: 1, brake: 0, steer: 0, hand: false };
const wheels = (c) => { const d = String(c.drivetrain ?? c.drive ?? '').toLowerCase(); return /awd|4wd|all|four/.test(d) ? 'All' : /rwd|rear/.test(d) ? 'Rear' : /fwd|front/.test(d) ? 'Front' : c.bus || c.bias < 0.3 ? 'Rear' : c.offroad ? 'All' : 'Front'; };

/** Runs the real vehicle model on an endless flat pad. */
export function measure(spec, ground) {
  if (measure.done.has(spec.id)) return measure.done.get(spec.id); const pad = Object.assign(Object.create(ground), { w: { ...ground.w, bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() }), dt = 1 / 60, s = new CarSim(pad); s.spec = spec; let t = 0, sixty = null, top = 0, was = 0, mark = 0;
  for (; t < 120; t += dt) { s.step(dt, FULL); if (sixty === null && s.vf >= 26.82) sixty = t; top = Math.max(top, s.vf); if (t - mark > 4) { if (top - was < 0.05 && t > 8) break; was = top; mark = t; } }
  s.reset(); s.vf = 26.82; const z = s.z; for (let i = 0; i < 1200 && s.vf > 0.05; i++) s.step(dt, { ...FULL, throttle: 0, brake: 1 }); const stop = Math.abs(s.z - z); s.reset(); s.vf = 15; let grip = 0; for (let i = 0; i < 240; i++) { s.step(dt, { ...FULL, throttle: 0.25, steer: 0.6 }); if (i > 60) grip = Math.max(grip, Math.abs(s.vf * s.r) / 9.81); }
  const r = { sixty, top: top * 2.237, stop: stop * 3.281, grip, hp: spec.power * 1.341, lb: spec.mass * 2.205, drive: wheels(spec) }; measure.done.set(spec.id, r); return r;
}
measure.done = new Map();

export class Garage {
  constructor({ ground, save, take, back }) { Object.assign(this, { ground, save, take }); this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#1b2421'); this.cam = new THREE.PerspectiveCamera(34, 1, 0.1, 100); this.a = 0.7; this.spin = 0; this.on = false; this.room(); $('#takecar').onclick = () => this.take(specOf(this.id), this.color(this.id)); $('#garageback').onclick = back; }
  room() {
    const S = this.scene, add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); S.add(o); return o; }, lam = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }); add(new THREE.CircleGeometry(16, 48).rotateX(-Math.PI / 2), lam('#3c4340')); this.table = add(new THREE.CylinderGeometry(3.6, 3.7, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#565e5a', roughness: 0.6, metalness: 0.2 }), 0, 0.06); this.ring = add(new THREE.TorusGeometry(3.62, 0.03, 8, 80).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2b01e' }), 0, 0.12);
    add(new THREE.CylinderGeometry(15.5, 15.5, 7, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#2a5a4a', roughness: 1, side: THREE.BackSide }), 0, 3.5); add(new THREE.CylinderGeometry(15.4, 15.4, 0.16, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#f7f8f4', side: THREE.BackSide }), 0, 1.5);
    S.add(new THREE.HemisphereLight('#eaf2f0', '#3a3f3a', 1.5)); for (const [x, z, i] of [[5, 5, 90], [-6, 3, 55], [0, -7, 60]]) { const l = new THREE.PointLight('#fff4e2', i, 30, 1.8); l.position.set(x, 5.5, z); S.add(l); }
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 10, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.6, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); this.shade = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 0, 0.13);
  }
  status(c) { return this.save.slot.owned.includes(c.id) ? 'owned' : isFree(c) ? 'free' : 'locked'; }
  color(id) { return this.save.slot.paint[id] || specOf(id).color; }
  open(env) { this.env = env; this.on = true; this.show(this.save.slot.car); }
  close() { this.on = false; }
  show(id) {
    this.id = id; const c = specOf(id), st = this.status(c), shut = st === 'locked', m = measure(c, this.ground), k = Math.max(1, c.L / 6); if (this.vis) { this.scene.remove(this.vis.root); this.vis.dispose(); } this.vis = buildCar({ ...c, color: this.color(id) }, this.env); this.vis.root.position.y = 0.12; this.scene.add(this.vis.root); this.shade.scale.set(c.W * 1.5, 1, c.L * 1.18); this.table.scale.set(k, 1, k); this.ring.scale.set(k, 1, k);
    if (shut) for (const q of Object.values(this.vis.mats)) { q.color.set('#0b0e0d'); q.emissiveIntensity = 0; q.envMapIntensity = 0.12; q.roughness = 0.9; if ('clearcoat' in q) q.clearcoat = 0; } if (shut) for (const q of this.vis.wheels) { q.spin.material.color.set('#0b0e0d'); q.spin.material.envMapIntensity = 0.1; }
    this.list(); $('#s-name').textContent = title(c, true); $('#s-note').textContent = shut ? (tierOf(c) >= 4 ? 'Locked. Very rare: look for one among the parked cars in the busiest lots, then bring it to a garage bay marked G.' : 'Locked. Find one parked in a large lot, open it, and bring it to a garage bay marked G.') : c.bus ? `${c.maker} ${c.model}. ${c.note}` : c.note;
    $('#s-stats').replaceChildren(...[['Power', `${Math.round(m.hp)} hp`], ['Weight', `${(Math.round(m.lb / 10) * 10).toLocaleString('en-US')} lb`], ['0 to 60 mph', m.sixty ? `${m.sixty.toFixed(1)} s` : 'never'], ['Top speed', `${Math.round(m.top)} mph`], ['60 to 0', `${Math.round(m.stop)} ft`], ['Cornering', `${m.grip.toFixed(2)} g`], ['Driven wheels', m.drive]].flatMap(([t, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.textContent = v; return [a, b]; }));
    const P = $('#paints'); P.hidden = shut; P.replaceChildren(...PAINTS.map((p) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `Paint ${p}`); b.setAttribute('aria-checked', String(p === this.color(id))); b.style.background = p; b.onclick = () => { this.save.slot.paint[id] = p; this.save.write(); this.vis.mats.paint.color.set(p); [...P.children].forEach((q) => q.setAttribute('aria-checked', String(q === b))); }; return b; })); const t = $('#takecar'); t.disabled = shut; t.textContent = shut ? 'Locked' : st === 'owned' ? 'Drive this car' : 'Test drive';
  }
  list() { const own = ALL_CARS.filter((c) => this.status(c) !== 'locked').length; $('#g-count').textContent = `${own} of ${ALL_CARS.length}`; $('#cars').replaceChildren(...ALL_CARS.map((c) => { const st = this.status(c), b = document.createElement('button'), n = document.createElement('b'), i = document.createElement('i'), s = document.createElement('small'); b.type = 'button'; b.dataset.id = c.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(c.id === this.id)); if (st === 'locked') b.classList.add('shut'); n.textContent = title(c); i.textContent = { owned: 'Owned', free: 'Free', locked: 'Locked' }[st]; i.className = st; s.textContent = c.bus ? c.model : [c.year, c.kind].filter(Boolean).join(', '); b.append(n, i, s); b.onclick = () => { this.show(c.id); $(`#cars [data-id="${c.id}"]`)?.focus(); }; return b; })); }
  drag(dx) { this.a -= dx * 0.008; this.spin = -2; }
  render(renderer, dt) { const c = specOf(this.id), r = Math.max(8.4, c.L * 1.75); this.spin = Math.min(1, this.spin + dt); this.a += dt * 0.22 * Math.max(0, this.spin); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); this.cam.position.set(Math.sin(this.a) * r, 1.6 + r * 0.17, Math.cos(this.a) * r); this.cam.lookAt(0, 0.62, 0); const e = renderer.toneMappingExposure; renderer.toneMappingExposure = 1; renderer.render(this.scene, this.cam); renderer.toneMappingExposure = e; }
}
