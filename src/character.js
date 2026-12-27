/** An original person built from code: rigid, overlapping limbs posed by a small procedural animator. */
import * as THREE from 'three';
import { gait, turns, overlay, spread, local, N } from './rig.js';
export const OUTFITS = [
  { name: 'Hoodie and jeans', top: '#3f6b5a', trim: '#d9d5c7', legs: '#2f3f57', shoes: '#e8e6df', hood: true },
  { name: 'Rain shell', top: '#d08a1e', trim: '#2a2f33', legs: '#3b3f42', shoes: '#4a3a2c', hood: true, pack: '#2f4858', long: true },
  { name: 'Flannel and work trousers', top: '#8a3230', trim: '#2b2a2c', legs: '#6b5a41', shoes: '#3a2b20', check: true },
  { name: 'Running kit', top: '#2f6d9a', trim: '#f0efe9', legs: '#1f2428', shoes: '#e0532f', shorts: true, tee: true },
];
export const SKINS = ['#f0cdb0', '#d9a57f', '#b57a52', '#8a5636', '#5b3824'];
export const HAIRS = ['Short', 'Tied back', 'Cap'];
const HAIR = ['#2a1d15', '#4a2f1c', '#17130f'], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const THIGH = 0.43, SHIN = 0.41, ANKLE = 0.075, HIP = THIGH + SHIN + ANKLE;

/** Closed tube through oval rings: [y, half width, half depth, x, z, colour]. */
function tube(rings, seg = 12) {
  const pos = [], col = [], idx = [], c = new THREE.Color(), all = [[rings[0][0], 0.001, 0.001, rings[0][3], rings[0][4], rings[0][5]], ...rings, [rings.at(-1)[0], 0.001, 0.001, rings.at(-1)[3], rings.at(-1)[4], rings.at(-1)[5]]];
  for (const [y, a, b, x = 0, z = 0, k = '#ffffff'] of all) { c.set(k); for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2, s = Math.sin(t), q = Math.cos(t), e = 0.86; pos.push(x + Math.sign(s) * Math.abs(s) ** e * a, y, z + Math.sign(q) * Math.abs(q) ** e * b); col.push(c.r, c.g, c.b); } }
  const up = rings.at(-1)[0] > rings[0][0]; for (let r = 0; r + 1 < all.length; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + ((i + 1) % seg), d = a + seg, e = b + seg; up ? idx.push(a, b, e, a, e, d) : idx.push(a, e, b, a, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Character {
  constructor(look = {}) { this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }); this.phase = 0; this.t = 0; this.run = 0; this.move = 0; this.airT = 0; this.crouch = 0; this.sit = 0; this.P = new Float32Array(N); this.q = new Float32Array(52); this.dress(look); }
  part(parent, x, y, z, ...geos) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); for (const q of geos) { const m = new THREE.Mesh(q, this.mat); m.castShadow = true; g.add(m); } return g; }
  dress({ outfit = 0, skin = 1, hair = 0, wear = null, tint = null }) {
    this.root.traverse((o) => o.geometry?.dispose()); this.root.clear(); const o = wear || OUTFITS[outfit] || OUTFITS[0], s = SKINS[skin] || SKINS[1], h = tint || HAIR[skin % 3], T = o.top, L = o.legs, sleeve = o.tee ? s : T, dark = new THREE.Color(T).multiplyScalar(0.78).getStyle();
    this.hips = this.part(this.root, 0, HIP, 0, tube([[-0.1, 0.125, 0.1, 0, 0, L], [-0.03, 0.168, 0.118, 0, -0.008, L], [0.06, 0.155, 0.108, 0, 0, L], [0.1, 0.148, 0.102, 0, 0, L]], 16));
    const hem = o.long ? -0.1 : -0.015, C = (y) => (o.check && Math.round(y * 25) % 2 ? o.trim : T);
    this.chest = this.part(this.hips, 0, 0.07, 0, tube([[hem, 0.166, 0.122, 0, 0, dark], [hem + 0.035, 0.17, 0.124, 0, 0, dark], [hem + 0.04, 0.166, 0.12, 0, 0, C(0)], [0.12, 0.15, 0.108, 0, 0.002, C(0.12)], [0.2, 0.16, 0.114, 0, 0.004, C(0.2)], [0.29, 0.178, 0.122, 0, 0.004, C(0.29)], [0.36, 0.19, 0.114, 0, -0.004, C(0.36)], [0.405, 0.186, 0.1, 0, -0.01, C(0.4)], [0.435, 0.15, 0.086, 0, -0.013, C(0.42)], [0.462, 0.092, 0.072, 0, -0.014, T], [0.475, 0.06, 0.06, 0, -0.012, o.trim]], 18));
    if (o.hood) this.part(this.chest, 0, 0.43, -0.07, tube([[-0.06, 0.07, 0.035, 0, -0.02, dark], [0, 0.12, 0.062, 0, 0, T], [0.045, 0.1, 0.055, 0, 0.012, T], [0.07, 0.06, 0.03, 0, 0.02, dark]], 12));
    if (o.pack) this.part(this.chest, 0, 0.1, -0.19, tube([[0, 0.115, 0.06, 0, 0, o.pack], [0.05, 0.14, 0.085, 0, 0, o.pack], [0.24, 0.135, 0.08, 0, 0.006, o.pack], [0.32, 0.09, 0.05, 0, 0.02, o.pack]], 12), ...[1, -1].map((k) => tube([[0.0, 0.016, 0.012, k * 0.1, 0.31, o.trim], [0.2, 0.018, 0.012, k * 0.105, 0.318, o.trim], [0.31, 0.018, 0.02, k * 0.1, 0.27, o.trim], [0.34, 0.018, 0.05, k * 0.09, 0.17, o.trim]], 6)));
    this.head = this.part(this.chest, 0, 0.47, -0.01, tube([[-0.03, 0.052, 0.054, 0, 0, s], [0.05, 0.048, 0.052, 0, 0.008, s]], 10), tube([[0.035, 0.03, 0.036, 0, 0.05, s], [0.055, 0.05, 0.062, 0, 0.032, s], [0.09, 0.064, 0.082, 0, 0.018, s], [0.14, 0.073, 0.092, 0, 0.012, s], [0.19, 0.074, 0.094, 0, 0.006, s], [0.235, 0.062, 0.08, 0, 0, s], [0.262, 0.035, 0.046, 0, -0.002, s]], 16), tube([[0.105, 0.012, 0.012, 0, 0.106, s], [0.115, 0.014, 0.018, 0, 0.108, s], [0.155, 0.007, 0.008, 0, 0.1, s]], 6), ...[1, -1].flatMap((k) => [tube([[0.11, 0.008, 0.014, k * 0.074, 0.002, s], [0.15, 0.01, 0.02, k * 0.076, -0.002, s]], 6), tube([[0.149, 0.012, 0.004, k * 0.03, 0.098, '#f4f2ee'], [0.163, 0.012, 0.004, k * 0.03, 0.098, '#f4f2ee']], 8), tube([[0.15, 0.0062, 0.004, k * 0.03, 0.1015, '#2b2019'], [0.162, 0.0062, 0.004, k * 0.03, 0.1015, '#2b2019']], 8), tube([[0.174, 0.017, 0.005, k * 0.031, 0.096, h], [0.18, 0.015, 0.005, k * 0.031, 0.095, h]], 6)]), tube([[0.082, 0.02, 0.005, 0, 0.093, '#a5604f'], [0.089, 0.022, 0.005, 0, 0.095, '#a5604f']], 8));
    const cap = hair === 2, hc = cap ? o.trim : h; this.head.add(new THREE.Mesh(tube([[cap ? 0.185 : 0.09, 0.066, 0.06, 0, -0.035, hc], [0.15, 0.08, 0.076, 0, -0.026, hc], [0.2, 0.082, 0.092, 0, cap ? 0.004 : -0.01, hc], [0.25, 0.07, 0.084, 0, 0, hc], [0.282, 0.038, 0.05, 0, -0.004, hc]].slice(cap ? 2 : 0), 14), this.mat)); if (cap) this.head.add(new THREE.Mesh(tube([[0.197, 0.06, 0.055, 0, 0.115, hc], [0.207, 0.06, 0.055, 0, 0.11, hc]], 12), this.mat)); if (hair === 1) this.head.add(new THREE.Mesh(tube([[0.02, 0.018, 0.016, 0, -0.13, h], [0.09, 0.032, 0.03, 0, -0.125, h], [0.17, 0.03, 0.03, 0, -0.108, h], [0.2, 0.014, 0.016, 0, -0.09, h]], 10), this.mat));
    this.arms = [1, -1].map((k) => { const up = this.part(this.chest, k * 0.176, 0.372, -0.008, tube([[0.058, 0.026, 0.034, -k * 0.022, 0, T], [0.04, 0.046, 0.052, -k * 0.012, 0, T], [0.005, 0.06, 0.063, 0, 0, T], [-0.04, 0.057, 0.06, k * 0.003, 0, T], [-0.1, 0.05, 0.053, 0, 0, T], [-0.15, 0.047, 0.05, 0, 0, T], ...(o.tee ? [[-0.152, 0.038, 0.041, 0, 0, s]] : []), [-0.27, 0.04, 0.043, 0, 0, sleeve], [-0.3, 0.036, 0.038, 0, 0, sleeve]])), low = this.part(up, 0, -0.275, 0, tube([[0.02, 0.036, 0.038, 0, 0, sleeve], [-0.05, 0.041, 0.043, 0, 0, sleeve], [-0.2, 0.033, 0.035, 0, 0, sleeve], [-0.23, 0.033, 0.035, 0, 0, o.tee ? s : dark]])), hand = this.part(low, 0, -0.235, 0, tube([[0.015, 0.024, 0.028, 0, 0, s], [-0.03, 0.022, 0.04, 0, 0.003, s], [-0.085, 0.021, 0.042, 0, 0.006, s], [-0.13, 0.017, 0.034, -k * 0.006, 0.01, s], [-0.165, 0.011, 0.02, -k * 0.012, 0.014, s]], 10), tube([[-0.02, 0.012, 0.013, 0, 0.035, s], [-0.09, 0.009, 0.01, -k * 0.008, 0.056, s]], 6)); return { up, low, hand, k }; });
    this.legs = [1, -1].map((k) => { const up = this.part(this.hips, k * 0.088, 0, 0, tube([[0.05, 0.07, 0.085, 0, 0, L], [-0.04, 0.086, 0.096, 0, 0, L], [-0.2, 0.074, 0.083, 0, 0, L], ...(o.shorts ? [[-0.27, 0.078, 0.085, 0, 0, L], [-0.272, 0.058, 0.064, 0, 0, s]] : []), [-0.37, 0.056, 0.062, 0, 0, o.shorts ? s : L], [-0.45, 0.053, 0.058, 0, 0, o.shorts ? s : L]])), c = o.shorts ? s : L, low = this.part(up, 0, -THIGH, 0, tube([[0.03, 0.052, 0.057, 0, 0, c], [-0.08, 0.054, 0.062, 0, -0.01, c], [-0.17, 0.05, 0.057, 0, -0.012, c], [-0.33, o.shorts ? 0.033 : 0.047, o.shorts ? 0.037 : 0.053, 0, -0.004, o.shorts ? '#f0efe9' : c], [-0.39, o.shorts ? 0.034 : 0.05, o.shorts ? 0.038 : 0.057, 0, 0, o.shorts ? '#f0efe9' : c]])), S = o.shoes, foot = this.part(low, 0, -SHIN, 0, tube([[-ANKLE, 0.042, 0.128, 0, 0.055, '#2a2826'], [-0.052, 0.046, 0.134, 0, 0.055, '#2a2826'], [-0.05, 0.045, 0.13, 0, 0.053, S], [-0.02, 0.042, 0.1, 0, 0.028, S], [0.015, 0.038, 0.056, 0, -0.004, S], [0.03, 0.036, 0.048, 0, -0.006, S]], 14)); return { up, low, foot, k }; });
  }
  setEnv(tex) { this.mat.envMap = tex; this.mat.envMapIntensity = 0.5; this.mat.needsUpdate = true; }
  /** a: { speed, air, landed, sit 0..1, reach 0..1, grade, act: { name, t, side } a clip from rig.js laid over walking } */
  pose(dt, a) {
    this.t += dt; const k = (r) => 1 - Math.exp(-dt * r), sp = a.speed; this.move += (clamp(sp / 1.4, 0, 1) - this.move) * k(12); this.run += (clamp((sp - 2.4) / 2.6, 0, 1) - this.run) * k(9); this.airT += ((a.air ? 1 : 0) - this.airT) * k(14); this.crouch = Math.max(this.crouch - dt * 3.2, a.landed ? clamp(a.landed / 9, 0, 0.6) : 0); this.sit += ((a.sit || 0) - this.sit) * k(16);
    this.phase = (this.phase + (sp * dt) / mix(1.45, 2.75, this.run)) % 1; const br = Math.sin(this.t * 1.7), P = gait(this.P, { phase: this.phase, M: this.move, R: this.run, A: this.airT, S: this.sit, crouch: this.crouch, grade: a.grade, reach: a.reach, br, t: this.t, low: a.low });
    if (a.stance) overlay(P, a.stance.name, a.stance.t, a.stance.side || -1, this.move);
    if (a.act) overlay(P, a.act.name, a.act.t, a.act.side, this.move); this.chest.scale.set(1, 1, 1 + br * 0.012 * (1 - this.move)); this.set(turns(P, this.q), P);
  }
  /** The joints in the order of rig.js. */
  get joints() { const [l, r] = this.arms, [a, b] = this.legs; return [this.hips, this.chest, this.head, l.up, l.low, r.up, r.low, a.up, a.low, a.foot, b.up, b.low, b.foot]; }
  /** Local turns of all joints, and where the hips are above the root. */
  set(q, hip) { this.joints.forEach((g, i) => g.quaternion.fromArray(q, i * 4)); this.hips.position.set(hip[0], hip[1], hip[2]); }
  /** Where every joint is right now, to start a fall from. */
  spread(root) { const q = new Float32Array(52); this.joints.forEach((g, i) => g.quaternion.toArray(q, i * 4)); return spread(q, this.hips.position.toArray(), root); }
  /** Joints given in the world, from a fall. */
  show(world) { this.root.position.set(world.p[0], world.p[1], world.p[2]); this.root.rotation.set(0, 0, 0); this.set(local(world.q, this.q), [0, 0, 0]); }
}
