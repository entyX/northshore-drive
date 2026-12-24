// Real makes and models by name and published figures; the body shapes are our own and carry no logos.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, merge } from './shapes.js';

// L length, W width, belt/roof heights, z stations measured from the middle, +z is forward.
// body picks the window and light layout: hatch, sedan, coupe, suv, pickup or bus.
// Driving: bias is the front share of drive (1 front, 0 rear), cgf the front share of weight, cg its height, tq [rpm, Nm] at full
// throttle, stall the launch rpm, rear extra rear tyre grip, rratio the reverse ratio, shift the gear change in seconds, ei engine inertia. power is the peak in kW.
export const CARS = [
  { id: 'wren', name: 'Honda Fit', maker: 'Honda', model: 'Fit EX', year: 2015, drivetrain: 'FWD', tier: 1, body: 'hatch', kind: 'City hatch', note: 'Light and easy to place. Good first car.', L: 4.064, W: 1.702, sill: 0.24, belt: 0.94, hood: 0.87, deck: 0.99, roof: 1.524, wb: 2.53, r: 0.31, g: [-1.95, -1.55, 0.35, 1.05], mass: 1167, power: 97, top: 51, mu: 1.0, bias: 1, gears: 6, rear: 1.04, cgf: 0.62, cg: 0.53, tq: [[800, 100], [2000, 142], [3500, 153], [4600, 155], [6600, 140], [6900, 128]], idling: 800, stall: 2600, redline: 6900, ratios: [3.46, 1.87, 1.36, 1.05, 0.85, 0.69], final: 4.15, rratio: 3.4, shift: 0.15, ei: 0.08, color: '#e0a52a', idle: 62,
    source: 'Size, 130 hp at 6600 rpm and 114 lb-ft at 4600 rpm: Honda 2015 Fit press release (hondanews.com). 2573 lb manual EX: iseecars.com. 0-60 about 8.0 s: Car and Driver as quoted by dallasnews.com for the EX-L; other reports 7.7 to 8.8 s. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
  { id: 'alder', name: 'Toyota Camry', maker: 'Toyota', model: 'Camry SE 2.5', year: 2018, drivetrain: 'FWD', tier: 2, body: 'sedan', kind: 'Family sedan', note: 'Calm, stable, comfortable on I-405.', L: 4.895, W: 1.839, sill: 0.24, belt: 0.92, hood: 0.88, deck: 0.98, roof: 1.445, wb: 2.824, r: 0.335, g: [-1.81, -0.99, 0.36, 1.24], mass: 1546, power: 151, top: 58, mu: 1.02, bias: 1, gears: 8, rear: 1.04, cgf: 0.6, cg: 0.54, tq: [[750, 165], [1800, 222], [3500, 243], [5000, 249], [6600, 219], [6800, 200]], idling: 750, stall: 2100, redline: 6800, ratios: [5.52, 3.18, 2.05, 1.49, 1.24, 1, 0.8, 0.67], final: 2.8, rratio: 4.2, shift: 0.2, ei: 0.11, color: '#2f5d62', idle: 55,
    source: '203 hp, 184 lb-ft, 3409 lb and 0-60 in 7.9 s: Car and Driver SE test (autos.yahoo.com). Wheelbase 111.2 in, width 72.4 in, height 56.9 in: Car and Driver Camry sheet. Length 192.7 in for the SE, 192.1 in on other trims. Estimates: rpm of peak power and torque. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
  { id: 'heron', name: 'Ford Mustang', maker: 'Ford', model: 'Mustang GT', year: 2015, drivetrain: 'RWD', tier: 3, body: 'coupe', kind: 'Sports coupe', note: 'Rear-drive and quick. Use the handbrake.', L: 4.784, W: 1.916, sill: 0.2, belt: 0.92, hood: 0.84, deck: 0.98, roof: 1.381, wb: 2.72, r: 0.345, g: [-1.9, -0.76, 0.05, 1.03], mass: 1681, power: 324, top: 69, mu: 1.08, bias: 0, gears: 6, rear: 1.14, cgf: 0.53, cg: 0.53, tq: [[800, 350], [2000, 460], [4250, 542], [6500, 476], [7000, 430]], idling: 800, stall: 2600, redline: 7000, ratios: [3.66, 2.43, 1.69, 1.32, 1, 0.65], final: 3.55, rratio: 3.32, shift: 0.15, ei: 0.13, color: '#b3261e', idle: 48,
    source: '435 hp at 6500 rpm and 400 lb-ft at about 4250 rpm, 3705 lb: motormatchup.com and period tests. Wheelbase 2720, length 4784, width 1916, height 1381 mm and 155 mph: cars-data.com. 0-60 in 4.5 s: Car and Driver; Road & Track 4.6 s. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
  { id: 'cascade', name: 'Toyota 4Runner', maker: 'Toyota', model: '4Runner TRD Off-Road 4x4', year: 2020, drivetrain: '4WD', tier: 2, body: 'suv', kind: 'Trail SUV', note: 'Climbs grass, gravel and campus hills.', L: 4.859, W: 1.925, sill: 0.42, belt: 1.15, hood: 1.11, deck: 1.17, roof: 1.816, wb: 2.789, r: 0.39, g: [-2.25, -2.05, 0.46, 1.07], mass: 2155, power: 201, top: 50, mu: 0.95, bias: 0.5, gears: 5, cgf: 0.54, cg: 0.72, tq: [[650, 270], [1800, 335], [4400, 377], [5600, 343], [5900, 310]], idling: 650, stall: 2200, redline: 5900, ratios: [3.52, 2.04, 1.4, 1, 0.72], final: 3.73, rratio: 3.22, shift: 0.3, ei: 0.16, color: '#6b7a4b', offroad: 1, idle: 46,
    source: '270 hp at 5600 rpm, 278 lb-ft at 4400 rpm, 4750 lb: motormatchup.com. Wheelbase 109.8, length 191.3, width 75.8, height 71.5 in: 2020 TRD Off-Road listings. 0-60 about 7.7 s: 0-60specs.com, which credits Car and Driver for the same drivetrain; not checked at the original. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
  { id: 'hauler', name: 'Ford F-150', maker: 'Ford', model: 'F-150 SuperCrew 5.0 4x4', year: 2018, drivetrain: '4WD', tier: 2, body: 'pickup', kind: 'Work pickup', note: 'Long, strong and quicker than it looks.', L: 5.89, W: 2.029, sill: 0.42, belt: 1.18, hood: 1.16, deck: 1.14, roof: 1.92, wb: 3.683, r: 0.41, g: [-0.77, -0.56, 0.97, 1.54], mass: 2397, power: 295, top: 48, mu: 0.95, bias: 0.4, gears: 10, cgf: 0.57, cg: 0.74, tq: [[650, 370], [1800, 420], [3000, 470], [4500, 542], [5750, 490], [6300, 430]], idling: 650, stall: 2200, redline: 6300, ratios: [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1, 0.85, 0.69, 0.64], final: 3.55, rratio: 4, shift: 0.3, ei: 0.16, color: '#d8d8d2', offroad: 0.8, bed: true, idle: 40,
    source: '5284 lb and 0-60 in 5.9 s: Car and Driver 5.0 4x4 SuperCrew test (autos.yahoo.com). 395 hp at 5750 rpm: same model. Wheelbase 145.0, length 231.9, width 79.9, height 75.6 in: Car and Driver sheet for the 4x2 SuperCrew; the 4x4 stands slightly taller. Estimate: 400 lb-ft at 4500 rpm. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
  { id: 'shuttle', name: 'City Bus', maker: 'Generic', model: '40 ft low-floor bus', year: 2015, drivetrain: 'RWD', tier: 1, body: 'bus', kind: 'City bus', note: 'Twelve metres of patience.', L: 12.19, W: 2.59, sill: 0.35, belt: 1.35, hood: 1.35, deck: 1.35, roof: 2.95, wb: 7.214, r: 0.48, g: [-6.015, -5.995, 5.845, 6.015], mass: 13590, power: 246, top: 30, mu: 0.62, bias: 0, gears: 6, cgf: 0.36, cg: 1.15, tq: [[600, 800], [1100, 1490], [1500, 1490], [2000, 1175], [2200, 900]], idling: 600, stall: 1300, redline: 2200, ratios: [3.5, 1.9, 1.41, 1, 0.75, 0.65], final: 5.4, rratio: 2.9, shift: 0.4, ei: 1.2, color: '#2b6d5b', bus: true, idle: 30,
    source: 'Class figures for a 40 ft diesel low-floor bus: 284 in wheelbase, 102 in width, 116 in height and 29960 lb from the Gillig Low Floor pages on Wikipedia, 330 hp and 1100 lb-ft from the top of the Cummins transit bus range (cummins.com). Estimates: year and 0-60; no published 0-60 was found. Estimates: gear ratios, weight split, centre of gravity, tyre grip, top speed, torque curve between the published peaks.' },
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
  const side = c.bus ? [0.0, 0.17, 0.34, 0.5, 0.66, 0.83, 1] : { sedan: [0, 0.18, 0.55, 1], suv: [0, 0.18, 0.55, 1], coupe: [0, 1] }[c.body] || [0, 0.5, 1];
  for (const t of side) { const k = t === 0 ? pw : t === 1 ? -pw : 0; for (const s of [1, -1]) { const a = mix(s > 0 ? B[3] : B[2], s > 0 ? B[0] : B[1], t), b = mix(s > 0 ? R[3] : R[2], s > 0 ? R[0] : R[1], t); a[2] += k; b[2] += k; strip(a, b, t === 0 && !c.bus && !c.bed ? 0.12 : pw * 0.8, s); } }
  for (const [a, b, z] of [[B[0], R[0], 1], [B[1], R[1], 1], [B[2], R[2], -1], [B[3], R[3], -1]]) { const s = Math.sign(a[0]), q = [[a[0], a[1], a[2] + z * o], [b[0], b[1], b[2] + z * o], [b[0] - s * 0.07, b[1], b[2] + z * o], [a[0] - s * 0.07, a[1], a[2] + z * o]]; pil.push(s * z > 0 ? q : [q[3], q[2], q[1], q[0]]); }
  P.paint.push(quadGeo(pil));
  P.paint.push(toCreasedNormals(loft([[g1 - 0.05, 0.9, -0.03], [g1 + 0.1, 1, 0], [(g1 + g2) / 2, 1.01, 0.03], [g2 - 0.12, 1, 0], [g2 + 0.05, 0.92, -0.035]].map(([z, k, y]) => [z, [[rw * k, ry - 0.02 + y], [rw * k * 0.98, ry + 0.03 + y], [rw * k * 0.86, ry + 0.055 + y], [0, ry + 0.07 + y]]])), 0.6));
  // details
  const nose = topY(h - 0.2), lh = lerp(c.sill, nose, c.bus ? 0.32 : 0.74), th = c.bus ? 0.95 : lerp(c.sill, c.deck, 0.72);
  for (const s of [1, -1]) {
    P.head.push(box(c.bus ? 0.32 : 0.36, c.body === 'coupe' ? 0.07 : 0.12, 0.12, s * w * 0.66, lh, h - 0.055)); P.tail.push(box(c.bus ? 0.16 : 0.34, c.bus ? 0.4 : 0.11, 0.1, s * w * 0.7, th, -h + 0.045)); P.amber.push(box(0.1, 0.09, 0.1, s * w * 0.88, lh - 0.13, h - 0.13));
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
