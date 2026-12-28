// Real makes and models by name and published figures; the body shapes are our own and carry no logos.
import * as THREE from 'three';
import { DRAWN, keyOf, shapeOf, styled, unpack } from './car-shapes.js';
import { dress, scanReady } from './scans.js';
export { simpleCar } from './car-shapes.js';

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


/** How each kind of paint takes the light. */
export const FINISHES = {
  solid: { metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0 },
  metallic: { metalness: 0.5, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0 },
  pearl: { metalness: 0.25, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.55 },
  matte: { metalness: 0.1, roughness: 0.78, clearcoat: 0, clearcoatRoughness: 0.6, iridescence: 0 },
};
/** Changes a built car's finish in place. */
export function setFinish(mats, name) { const f = FINISHES[name] || FINISHES.metallic, m = mats.paint; if (!!m.clearcoat !== !!f.clearcoat || !!m.iridescence !== !!f.iridescence) m.needsUpdate = true; Object.assign(m, f); m.iridescenceIOR = 1.6; m.iridescenceThicknessMinimum = 180; m.iridescenceThicknessMaximum = 420; }

// Building a body takes tens of milliseconds, so a worker does it ahead of time and shapes are shared between cars of one kind.
const kept = new Map(), KEEP = 40, asked = new Set(); let worker = null;
const hold = (key, s) => { kept.set(key, s); if (kept.size > KEEP) { const [old, o] = kept.entries().next().value; kept.delete(old); for (const g of Object.values(o.geo)) g.dispose(); } return s; };
const inPage = typeof Worker === 'undefined' || typeof document === 'undefined';
/** True once a car can be put on screen without a pause. Until then the shape is being made, and asking again costs nothing. */
export function ready(c, level = 0) {
  if (typeof level === 'number') { const s = scanReady(c, !level); if (c.only) return s; } else if (c.only) return true;
  if (inPage) return true; const key = keyOf(c, level); if (kept.has(key)) return true; if (asked.has(key)) return false; asked.add(key);
  if (!worker) { worker = new Worker(new URL('./body-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { if (!data.shape) return; asked.delete(data.key); if (!kept.has(data.key)) hold(data.key, unpack(data.shape)); }; worker.onerror = (e) => console.error('car shape worker', e.message); }
  worker.postMessage({ key, level, spec: JSON.parse(JSON.stringify(c)) }); return false;
}
/** The finished shape. Made on the spot when it is not ready. */
export function shapes(c, level) { const key = keyOf(c, level), s = kept.get(key); if (s) { kept.delete(key); kept.set(key, s); return s; } return hold(key, shapeOf(c, level)); }
/** Takes a single-geometry shape (near, mid or tiny) out of the cache for good, so nothing else throws it away. */
export function take(c, level) { const key = keyOf(c, level), s = kept.get(key) || shapeOf(c, level); kept.delete(key); return s.geo.all; }

/** What a vehicle with only a realistic body starts from, before that is here. */
const BARE = { geo: {}, axles: null, cabin: null }, NONE = new THREE.BufferGeometry();
/** Where the eyes of a rider are. */
const headOf = (R) => { const T = R.lean * 1.3 + 0.12; return [0, R.seat[0] + 0.145 + 0.62 * Math.cos(T), R.seat[1] + 0.62 * Math.sin(T) + 0.1]; };

/**
 * A car to look at closely. level 0 is the player's car, 1 is for others nearby; police cars take 1 unless told otherwise.
 * Ten draw calls: six materials and four wheels. Colour comes from c.color and finish from c.finish.
 */
export function buildCar(c, env, level = c.level ?? (c.police ? 1 : 0)) {
  c = styled(c); const S = c.only ? BARE : shapes(c, level), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.8, ...o });
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({ color: c.color, vertexColors: true, envMap: env, envMapIntensity: 0.8 }),
    glass: std({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.03, metalness: 0, envMapIntensity: 1 }),
    trim: std({ vertexColors: true, roughness: 0.5, metalness: 0.25 }),
    head: std({ color: '#dfe6e8', emissive: '#fff4dc', emissiveIntensity: 0.15, roughness: 0.2 }),
    tail: std({ color: '#7a0c0e', emissive: '#ff1a12', emissiveIntensity: 0.1, roughness: 0.12 }),
    amber: std({ color: '#b8651a', emissive: '#ff9320', emissiveIntensity: 0.1, roughness: 0.25 }),
  };
  setFinish(mats, c.finish || 'metallic');
  for (const k of DRAWN) if (S.geo[k]) { const m = new THREE.Mesh(S.geo[k], mats[k]); m.name = k; m.castShadow = k === 'paint' || (k === 'trim' && !level); m.receiveShadow = k === 'paint' || k === 'trim'; if (k === 'glass') m.renderOrder = 2; body.add(m); }
  const wm = std({ vertexColors: true, roughness: 0.48, metalness: 0.35 }), wheels = [], two = c.class === 'moto'; // two wheels lean with the rest
  for (const [i, z] of [1, -1].entries()) for (const s of [1, -1]) { const steer = new THREE.Group(), side = s > 0 ? 'left' : 'right', m = new THREE.Mesh((i && S.geo[`${side}2`]) || S.geo[side] || NONE, wm); if (two && s < 0) continue; m.castShadow = !level; steer.position.set(two ? 0 : s * (S.axles?.[i].x ?? c.W / 2 - 0.15), c.r, (z * c.wb) / 2); steer.add(m); (two ? body : root).add(steer); wheels.push({ steer, spin: m, front: z > 0 }); }
  // Shared shapes stay; only what this car changed or owns goes, such as dented copies.
  const vis = { root, body, wheels, cabin: c.only ? { eye: c.eye || headOf(c.rider) } : S.cabin, helm: S.geo.helm, mats, spec: c, dispose() { body.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); for (const k in mats) mats[k].dispose(); wm.dispose(); } };
  dress(vis, c); return vis;
}
