// Original, fictional vehicles built from code.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, merge } from './shapes.js';

// L length, W width, belt/roof heights, z stations measured from the middle, +z is forward.
export const CARS = [
  { id: 'wren', name: 'Wren 1.6', kind: 'City hatch', note: 'Light and easy to place. Good first car.', L: 4.05, W: 1.76, sill: 0.24, belt: 0.93, hood: 0.86, deck: 0.98, roof: 1.5, wb: 2.52, r: 0.32, g: [-1.95, -1.55, 0.35, 1.05], mass: 1180, power: 96, top: 49, mu: 1.0, bias: 0.6, gears: 5, color: '#e0a52a', idle: 62 },
  { id: 'alder', name: 'Alder', kind: 'Family sedan', note: 'Calm, stable, comfortable on I-405.', L: 4.72, W: 1.84, sill: 0.24, belt: 0.92, hood: 0.88, deck: 0.98, roof: 1.45, wb: 2.8, r: 0.335, g: [-1.75, -0.95, 0.35, 1.2], mass: 1520, power: 150, top: 58, mu: 1.02, bias: 0.6, gears: 6, color: '#2f5d62', idle: 55 },
  { id: 'heron', name: 'Heron GT', kind: 'Sports coupe', note: 'Rear-drive and quick. Use the handbrake.', L: 4.4, W: 1.9, sill: 0.18, belt: 0.84, hood: 0.76, deck: 0.9, roof: 1.24, wb: 2.6, r: 0.345, g: [-1.75, -0.7, 0.05, 0.95], mass: 1430, power: 345, top: 80, mu: 1.18, bias: 0, gears: 7, color: '#b3261e', idle: 48 },
  { id: 'cascade', name: 'Ridgeline 4', kind: 'Trail SUV', note: 'Climbs grass, gravel and campus hills.', L: 4.75, W: 1.98, sill: 0.42, belt: 1.16, hood: 1.12, deck: 1.18, roof: 1.86, wb: 2.85, r: 0.41, g: [-2.2, -2.0, 0.45, 1.05], mass: 2150, power: 225, top: 52, mu: 0.95, bias: 0.5, gears: 8, color: '#6b7a4b', offroad: 1, idle: 46 },
  { id: 'hauler', name: 'Millwright', kind: 'Work pickup', note: 'Heavy, torquey, slow to stop.', L: 5.75, W: 2.02, sill: 0.42, belt: 1.14, hood: 1.12, deck: 1.1, roof: 1.86, wb: 3.65, r: 0.41, g: [-0.75, -0.55, 0.95, 1.5], mass: 2450, power: 260, top: 50, mu: 0.93, bias: 0.4, gears: 8, color: '#d8d8d2', offroad: 0.8, bed: true, idle: 40 },
  { id: 'shuttle', name: 'Slough Shuttle', kind: 'City bus', note: 'Twelve metres of patience.', L: 11.6, W: 2.5, sill: 0.35, belt: 1.35, hood: 1.35, deck: 1.35, roof: 3.05, wb: 6.1, r: 0.48, g: [-5.72, -5.7, 5.55, 5.72], mass: 11800, power: 240, top: 31, mu: 0.88, bias: 0, gears: 6, color: '#2b6d5b', bus: true, idle: 30 },
];
export const PAINTS = ['#e0a52a', '#2f5d62', '#b3261e', '#6b7a4b', '#d8d8d2', '#23272b', '#3a5a8c', '#7d8a94', '#6d2f4a', '#e8e4da'];

function loft(secs) { // secs: [z, [[x,y]...]] right half outline, mirrored
  const pos = [], n = secs[0][1].length, full = secs.map(([z, h]) => [...h.map(([x, y]) => [x, y, z]), ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y, z])]), m = full[0].length;
  const q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let s = 0; s + 1 < full.length; s++) for (let i = 0; i + 1 < m; i++) q(full[s][i], full[s][i + 1], full[s + 1][i + 1], full[s + 1][i]);
  for (const [f, rev] of [[full[0], 0], [full[full.length - 1], 1]]) for (let i = 0; i < n - 1; i++) { const a = f[i], b = f[i + 1], c = f[m - 2 - i], d = f[m - 1 - i]; if (i === n - 2) rev ? pos.push(...a, ...b, ...d) : pos.push(...a, ...d, ...b); else rev ? q(a, b, c, d) : q(a, d, c, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
const quadGeo = (list) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([a, b, c, d]) => [...a, ...b, ...c, ...a, ...c, ...d]), 3)); g.computeVertexNormals(); return g; };
const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); return g.translate(x, y, z); };

function parts(c) {
  const h = c.L / 2, w = c.W / 2, [g0, g1, g2, g3] = c.g, lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t)), P = { paint: [], glass: [], trim: [], head: [], tail: [], amber: [] };
  const topY = (z) => z > g3 ? lerp(c.belt + 0.02, c.hood - 0.1, ((z - g3) / (h - g3)) ** 1.6) : z < g0 ? lerp(c.deck, c.deck - 0.05, (g0 - z) / (h + g0 || 1)) : c.belt + 0.02;
  const zs = c.bus ? [-h, -h + 0.12, -h * 0.5, 0, h * 0.5, h - 0.16, h] : [-h, -h + 0.07, -h + 0.28, -c.wb / 2, g0, 0, g3, c.wb / 2, h - 0.42, h - 0.12, h].sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.04);
  P.paint.push(toCreasedNormals(loft(zs.map((z) => { const e = Math.max(0, (Math.abs(z) - (h - (c.bus ? 0.16 : 0.45))) / (c.bus ? 0.16 : 0.45)), k = w * (1 - (c.bus ? 0.05 : 0.13) * e ** 2.2), t = topY(z) - e ** 3 * (c.bus ? 0 : 0.1), s = c.sill + e ** 2 * 0.07; return [z, [[k * 0.9, s], [k * 0.985, s + 0.1], [k, lerp(s, t, 0.5)], [k * 0.985, lerp(s, t, 0.8)], [k * 0.93, t - 0.035], [k * 0.84, t], [0, t + 0.02]]]; })), 0.5));
  // cabin
  const bw = w * (c.bus ? 0.985 : 0.9), rw = w * (c.bus ? 0.95 : 0.73), by = c.belt - 0.02, ry = c.roof - 0.05, B = [[bw, by, g3], [-bw, by, g3], [-bw, by, g0], [bw, by, g0]], R = [[rw, ry, g2], [-rw, ry, g2], [-rw, ry, g1], [rw, ry, g1]];
  P.glass.push(quadGeo([[B[0], R[0], R[1], B[1]], [B[2], R[2], R[3], B[3]], [B[3], R[3], R[0], B[0]], [B[1], R[1], R[2], B[2]]]));
  const o = 0.012, pw = c.bus ? 0.09 : 0.075, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), pil = [];
  const strip = (a, b, dz, sx) => pil.push(sx > 0 ? [[a[0] + o, a[1], a[2] - dz], [b[0] + o, b[1], b[2] - dz], [b[0] + o, b[1], b[2] + dz], [a[0] + o, a[1], a[2] + dz]] : [[a[0] - o, a[1], a[2] + dz], [b[0] - o, b[1], b[2] + dz], [b[0] - o, b[1], b[2] - dz], [a[0] - o, a[1], a[2] - dz]]);
  const side = c.bus ? [0.0, 0.17, 0.34, 0.5, 0.66, 0.83, 1] : c.bed ? [0, 0.5, 1] : c.L > 4.5 && c.roof > 1.3 ? [0, 0.18, 0.55, 1] : c.roof < 1.3 ? [0, 1] : [0, 0.5, 1];
  for (const t of side) { const k = t === 0 ? pw : t === 1 ? -pw : 0; for (const s of [1, -1]) { const a = mix(s > 0 ? B[3] : B[2], s > 0 ? B[0] : B[1], t), b = mix(s > 0 ? R[3] : R[2], s > 0 ? R[0] : R[1], t); a[2] += k; b[2] += k; strip(a, b, t === 0 && !c.bus && !c.bed ? 0.12 : pw * 0.8, s); } }
  for (const [a, b, z] of [[B[0], R[0], 1], [B[1], R[1], 1], [B[2], R[2], -1], [B[3], R[3], -1]]) { const s = Math.sign(a[0]), q = [[a[0], a[1], a[2] + z * o], [b[0], b[1], b[2] + z * o], [b[0] - s * 0.07, b[1], b[2] + z * o], [a[0] - s * 0.07, a[1], a[2] + z * o]]; pil.push(s * z > 0 ? q : [q[3], q[2], q[1], q[0]]); }
  P.paint.push(quadGeo(pil));
  P.paint.push(toCreasedNormals(loft([[g1 - 0.05, 0.9, -0.03], [g1 + 0.1, 1, 0], [(g1 + g2) / 2, 1.01, 0.03], [g2 - 0.12, 1, 0], [g2 + 0.05, 0.92, -0.035]].map(([z, k, y]) => [z, [[rw * k, ry - 0.02 + y], [rw * k * 0.98, ry + 0.03 + y], [rw * k * 0.86, ry + 0.055 + y], [0, ry + 0.07 + y]]])), 0.6));
  // details
  const nose = topY(h - 0.2), lh = lerp(c.sill, nose, c.bus ? 0.32 : 0.74), th = c.bus ? 0.95 : lerp(c.sill, c.deck, 0.72);
  for (const s of [1, -1]) {
    P.head.push(box(c.bus ? 0.32 : 0.36, c.roof < 1.3 ? 0.07 : 0.12, 0.12, s * w * 0.66, lh, h - 0.055)); P.tail.push(box(c.bus ? 0.16 : 0.34, c.bus ? 0.4 : 0.11, 0.1, s * w * 0.7, th, -h + 0.045)); P.amber.push(box(0.1, 0.09, 0.1, s * w * 0.88, lh - 0.13, h - 0.13));
    P.trim.push(box(0.13, 0.13, 0.2, s * (bw + 0.13), c.belt + 0.1, g3 - (c.bus ? 0 : 0.32))); for (const z of [c.wb / 2, -c.wb / 2]) { const a = new THREE.CylinderGeometry(c.r * 1.17, c.r * 1.17, 0.05, 22).toNonIndexed(); a.deleteAttribute('uv'); a.rotateZ(Math.PI / 2); P.trim.push(a.translate(s * (w - 0.015), c.r + 0.02, z)); }
    P.trim.push(box(0.05, 0.09, c.wb - c.r * 2.6, s * (w * 0.93), c.sill + 0.02, 0)); if (!c.bus) P.trim.push(box(0.012, 0.03, 0.15, s * (w * 0.985 + 0.005), c.belt - 0.13, (g0 + g3) / 2 - 0.15));
  }
  P.trim.push(box(c.W * 0.52, (nose - c.sill) * 0.3, 0.06, 0, lerp(c.sill, nose, 0.4), h - 0.015), box(c.W * 0.7, 0.13, 0.08, 0, c.sill + 0.11, -h + 0.02), box(0.32, 0.16, 0.03, 0, lerp(c.sill, c.deck, 0.45), -h - 0.012), box(c.W * 0.8, 0.12, c.L * 0.9, 0, c.sill + 0.03, 0));
  if (c.bed) { P.trim.push(box(c.W * 0.78, 0.03, g0 + h - 0.35, 0, c.deck + 0.032, (g0 - h) / 2 - 0.02)); for (const s of [1, -1]) P.paint.push(box(0.1, 0.16, g0 + h - 0.1, s * w * 0.89, c.deck + 0.08, (g0 - h) / 2 - 0.02)); P.paint.push(box(c.W * 0.9, 0.16, 0.08, 0, c.deck + 0.08, -h + 0.08)); }
  if (c.id === 'cascade') { for (const s of [1, -1]) P.trim.push(box(0.05, 0.05, 1.9, s * rw * 0.85, c.roof + 0.09, -0.6)); P.trim.push(box(rw * 1.7, 0.04, 0.06, 0, c.roof + 0.09, 0), box(rw * 1.7, 0.04, 0.06, 0, c.roof + 0.09, -1.2)); }
  if (c.id === 'heron') { P.trim.push(box(c.W * 0.78, 0.03, 0.22, 0, c.deck + 0.17, -h + 0.2)); for (const s of [1, -1]) P.trim.push(box(0.04, 0.17, 0.1, s * w * 0.55, c.deck + 0.08, -h + 0.22)); }
  if (c.bus) P.amber.push(box(1.5, 0.24, 0.04, 0, c.roof - 0.25, h - 0.02));
  return P;
}
const wheelGeo = (r, wd) => {
  const cy = (rad, d, x, col, s = 24) => { const g = new THREE.CylinderGeometry(rad, rad, d, s); g.rotateZ(Math.PI / 2); return tint(g.translate(x, 0, 0), col); }, l = [cy(r, wd, 0, '#17181a'), cy(r * 0.66, wd + 0.012, 0, '#2b2d30'), cy(r * 0.15, wd + 0.04, 0, '#9aa0a3', 10)];
  for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(wd + 0.03, r * 0.58, r * 0.17); g.translate(0, r * 0.35, 0); g.rotateX((i / 5) * Math.PI * 2); l.push(tint(g, '#a9afb2')); } return merge(l);
};
const joined = (l) => merge(l.map((g) => { g = g.index ? g.toNonIndexed() : g; return g; }));

export function buildCar(c, env) {
  const P = parts(c), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mats = { paint: new THREE.MeshPhysicalMaterial({ color: c.color, metalness: 0.25, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }), glass: new THREE.MeshStandardMaterial({ color: '#0b1013', metalness: 0.4, roughness: 0.06, side: THREE.DoubleSide }), trim: new THREE.MeshStandardMaterial({ color: '#141618', roughness: 0.7 }), head: new THREE.MeshStandardMaterial({ color: '#dfe6e8', emissive: '#fff4dc', emissiveIntensity: 0.15, roughness: 0.2 }), tail: new THREE.MeshStandardMaterial({ color: '#5e0a0c', emissive: '#ff1a12', emissiveIntensity: 0.1, roughness: 0.3 }), amber: new THREE.MeshStandardMaterial({ color: '#b8651a', emissive: '#ff9320', emissiveIntensity: 0.1 }) };
  for (const k in P) { const m = new THREE.Mesh(joined(P[k]), mats[k]); m.castShadow = k !== 'head' && k !== 'tail'; body.add(m); mats[k].envMap = env; mats[k].envMapIntensity = k === 'paint' ? 0.55 : 0.8; }
  const wd = c.bus ? 0.3 : 0.23, wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, envMap: env }), g = wheelGeo(c.r, wd), wheels = [];
  for (const z of [1, -1]) for (const s of [1, -1]) { const steer = new THREE.Group(), m = new THREE.Mesh(g, wm); m.castShadow = true; steer.position.set(s * (c.W / 2 - wd / 2 + 0.03), c.r, (z * c.wb) / 2); steer.add(m); root.add(steer); wheels.push({ steer, spin: m, front: z > 0 }); }
  return { root, body, wheels, mats, dispose() { root.traverse((o) => o.geometry?.dispose()); for (const k in mats) mats[k].dispose(); } };
}
/** Single low-cost mesh for parked cars and traffic; instance color tints the paint. */
export function simpleCar(c) {
  const P = parts(c), col = { paint: '#ffffff', glass: '#10161a', trim: '#17191b', head: '#e6ecee', tail: '#8a1013', amber: '#b8651a' }, l = []; for (const k in P) for (const g of P[k]) l.push(tint(g, col[k]));
  for (const z of [1, -1]) for (const s of [1, -1]) for (const [r, d, k] of [[c.r, 0.22, '#141517'], [c.r * 0.6, 0.235, '#7f8588']]) { const g = new THREE.CylinderGeometry(r, r, d, 10); g.rotateZ(Math.PI / 2); l.push(tint(g.translate(s * (c.W / 2 - 0.08), c.r, (z * c.wb) / 2), k)); } return merge(l);
}
