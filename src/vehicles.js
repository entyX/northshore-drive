// Real makes and models by name and published figures; the body shapes are our own and carry no logos.
import * as THREE from 'three';
import { buildBody, buildWheel, toGeometry } from './bodies.js';
import { STYLE } from './fleet.js';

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

// Building a body takes tens of milliseconds, so shapes are kept and shared between cars of one kind. Oldest go first.
const kept = new Map(), KEEP = 24, DRAWN = ['paint', 'trim', 'head', 'tail', 'amber', 'glass'];
const keyOf = (c, lod) => { const { color, name, note, source, kind, tq, ratios, ...shape } = c; return lod + JSON.stringify(shape); };
function shapes(c, lod) {
  const key = keyOf(c, lod); let s = kept.get(key); if (s) { kept.delete(key); kept.set(key, s); return s; }
  const b = buildBody(c, lod), geo = {}; for (const k of DRAWN) if (b.bag[k]) geo[k] = toGeometry(b.bag[k]);
  const heavy = b.dual, w = buildWheel(c.r, b.wd, b.rim, lod, false, heavy), d = heavy ? buildWheel(c.r, b.wd, b.rim, lod, true, true) : w;
  s = { geo, axles: b.axles, wheel: [toGeometry(w), toGeometry(w, 0.62, true)] }; s.rear = heavy ? [toGeometry(d), toGeometry(d, 0.62, true)] : s.wheel;
  kept.set(key, s); if (kept.size > KEEP) { const [old, o] = kept.entries().next().value; kept.delete(old); for (const g of [...Object.values(o.geo), ...o.wheel, ...o.rear]) g.dispose(); } return s;
}
const styled = (c) => ({ ...STYLE[c.id], ...c });

/**
 * A car to look at closely. level 0 is the player's car, 1 is for others nearby; police cars take 1 unless told otherwise.
 * Ten draw calls: six materials and four wheels. Colour comes from c.color and finish from c.finish.
 */
export function buildCar(c, env, level = c.level ?? (c.police ? 1 : 0)) {
  c = styled(c); const S = shapes(c, level), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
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
  const wm = std({ vertexColors: true, roughness: 0.48, metalness: 0.35 }), wheels = [];
  for (const [i, z] of [1, -1].entries()) for (const s of [1, -1]) { const steer = new THREE.Group(), m = new THREE.Mesh((i ? S.rear : S.wheel)[s > 0 ? 0 : 1], wm); m.castShadow = !level; steer.position.set(s * S.axles[i].x, c.r, (z * c.wb) / 2); steer.add(m); root.add(steer); wheels.push({ steer, spin: m, front: z > 0 }); }
  // Shared shapes stay; only what this car changed or owns goes, such as dented copies.
  return { root, body, wheels, mats, spec: c, dispose() { body.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); for (const k in mats) mats[k].dispose(); wm.dispose(); } };
}
/**
 * Single low-cost mesh for parked cars and traffic; instance colour tints the paint. The `paint` attribute is 1 on painted
 * panels and 0 on glass, lamps, tyres and trim, for materials that want to keep the tint off those.
 */
export function simpleCar(c) {
  c = styled(c); const b = buildBody(c, 2), out = { p: [], c: [] }, mask = [], flat = { head: '#93a0a7', tail: '#8a1013', amber: '#b8651a' }, low = new THREE.Color('#12181c'), high = new THREE.Color('#4a5963'), q = new THREE.Color();
  for (const k in b.bag) {
    const { p, c: own } = b.bag[k]; for (let i = 0; i < p.length; i += 3) {
      if (k === 'glass') q.lerpColors(low, high, Math.min(1, Math.max(0, (p[i + 1] - c.belt) / ((c.cabRoof || c.roof) - c.belt)))); else if (flat[k]) q.set(flat[k]); // glass brightens upwards, as if it caught the sky
      out.p.push(p[i], p[i + 1], p[i + 2]); if (k === 'glass' || flat[k]) out.c.push(q.r, q.g, q.b); else out.c.push(own[i], own[i + 1], own[i + 2]); mask.push(k === 'paint' ? 1 : 0);
    }
  }
  const w = buildWheel(c.r, b.wd, b.rim, 2, false, b.dual); for (const { x, z } of b.axles) for (const s of [1, -1]) for (let i = 0; i < w.p.length; i += 9) { const v = s > 0 ? [0, 3, 6] : [0, 6, 3]; for (const j of v) out.p.push(s * (w.p[i + j] + x), w.p[i + j + 1] + c.r, w.p[i + j + 2] + z); for (let j = 0; j < 9; j++) out.c.push(w.c[i + j]); mask.push(0, 0, 0); }
  const g = toGeometry(out); g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(mask), 1)); return g;
}
