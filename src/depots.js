/**
 * Work vehicles at the places they belong to: engines at the fire stations, buses in the school district yard, trucks at the
 * waste company. The places are real; what stands there is our own guess. A vehicle appears when the player comes near and
 * goes again when nobody touched it.
 */
import { specOf } from './cars.js';
import { TRAILERS, TRUCKS, MOTOS } from './catalog.js';
import { surface, terrain } from './data.js';
const hyp = Math.hypot, IN = 230, OUT = 300;
/** [name, x, z, types] */
export const DEPOTS = [
  ['Fire Station 42', -441, -214, ['firetruck', 'fireladder', 'ambulance', 'firechief']], ['Fire Station 51', -3952, 93, ['firetruck', 'ambulance', 'firebrush']], ['Fire Station 44', -3491, -3434, ['firetruck', 'ambulance']], ['Fire Station 45', -1501, -4447, ['firetruck', 'firerescue']], ['Fire Station 22', -3967, -5736, ['firetruck', 'firetanker', 'ambulanceb']],
  ['Bothell Police Department', -1033, -132, ['polsuv', 'polpickup', 'mpolice', 'polvan']], ['Northshore School District yard', -956, -4935, ['schoolbus', 'schoolbus', 'schoolbus', 'shortbus', 'schoolbus']], ['Waste Management', 2951, -603, ['garbageside', 'garbage', 'recycling', 'garbageside']],
  ['Bothell post office', -618, -107, ['mail', 'mail', 'mail']], ['Kenmore post office', -4503, 36, ['mail', 'mail']], ['Woodinville post office', 2353, 471, ['mail', 'mail']], ['U-Haul', -4450, 174, ['boxtruck', 'boxtruck', 'hivan']], ['Puget Sound Energy', 411, -1423, ['bucket', 'utility', 'utility']], ['Puget Sound Energy north', 765, -1512, ['bucket', 'utility']],
  ['Northshore Utility District', -4276, -280, ['utility', 'sweeper', 'plow']], ['Northshore Medical Center', 806, -923, ['ambulance', 'ambulanceb']], ['FedEx', 2548, 629, ['stepvan', 'hivan']], ['The UPS Store', -4284, 186, ['stepvan']], ['Hungry Buzzard', -1148, -7032, ['rollback', 'flatbed']], ['Sunbelt Rentals', 2762, -914, ['flatbed', 'ladderpickup', 'utility', 'skid', 'miniex', 'forklift', 'boomlift', 'tcargo']], ['Ride Motorsports', 2688, -679, ['msport', 'mcruiser', 'mnaked', 'madventure', 'mscooter']],
  ['calportland', -4635, 270, ['mixerb', 'dump', 'mixer', 'loader', 'haul']], ['Pacific Topsoils', -3690, 440, ['dump', 'loader', 'dump', 'skid']], ['Matheus Lumber', 2597, 2015, ['forklift', 'semi', 'tflat']], ['Costco', 3224, -2144, ['treefer', 'daycab', 'tbox', 'forklift']], ['Target', 2801, 134, ['tpup', 'tpup', 'daycab']], ['The Home Depot', 1006, 56, ['tflat', 'forklift', 'tutility']], ['Fred Meyer', -1102, -5233, ['treefer', 'esemi']], ['Safeway Fuel Station', -4164, 211, ['ttank', 'semi']],
  ['21 Acres', 2573, 1130, ['tractor', 'combine']], ['SiteOne Landscape Supply', 2838, -633, ['backhoe', 'tutility']], ['Canyon Park building site', -84, -3406, ['crane', 'excavator', 'dozer', 'hauler', 'grader']], ['SR 522 road works', -4052, 332, ['roller', 'grader', 'paver', 'tlow', 'tlog']], ['Grand Event Rentals', -639, -4284, ['camper', 'tcargo']], ['Sports Cars International', -1564, 421, ['tcars', 'semi']],
];
/** The same vehicle in the same place for everybody. */
export function fleetOf([name, , , types]) { const n = {}; return types.map((t) => { const all = [...TRUCKS, ...MOTOS, ...TRAILERS].filter((c) => c.type === t), plain = all.filter((c) => !/correction|hauler|sewer|news|signal|carrier|checkpoint/i.test(c.model)), l = plain.length ? plain : all, i = (n[t] = (n[t] ?? -1) + 1); let h = 7; for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; h >>>= 0; return l[(h + i) % l.length]; }); }

/** Room for a vehicle near (x, z): level, dry, out of the lanes, clear of walls, trees, stalls and what is in `used`. */
export function room(w, ground, roads, x, z, c, used, reach = 130) {
  const r = c.W / 2 + 0.35, half = c.L / 2 + 0.4, near = roads.nearest(x, z, 120, 2), a0 = near ? near.h ?? 0 : 0, m = c.mid || 0;
  for (let i = 0; i < 1500; i++) { const d = 2.1 * Math.sqrt(i), a = i * 2.4; if (d > reach) return null; const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (surface(w, px, pz) !== 1) continue; const y = terrain(w, px, pz);
    turn: for (const q of [Math.PI / 2, 0]) { const h = a0 + q, s = Math.sin(h), g = Math.cos(h); if (Math.abs(terrain(w, px + s * half, pz + g * half) - terrain(w, px - s * half, pz - g * half)) > half * 0.16) continue; if (used.some((u) => apart(px, pz, h, half, r, u) < 0.4)) continue; for (let o = -half + r; o <= half - r + 0.01; o += Math.min(r, half - r || 1)) { const cx = px + s * (o + m), cz = pz + g * (o + m); if (ground.hit(cx, cz, r, y) || surface(w, cx, cz) === 3) continue turn; const n = roads.nearest(cx, cz, 14, 1); if (n && w.edges[n.e][2] <= 6 && n.d < w.edges[n.e][6] / 10 + r + 0.3) continue turn; } return { x: px, z: pz, h, half, r }; } } return null;
}
/** Least distance between two parked rows of circles. */
function apart(x, z, h, half, r, u) { let b = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const p = ((half - r) * i) / 2, q = ((u.half - u.r) * j) / 2; b = Math.min(b, hyp(x + Math.sin(h) * p - u.x - Math.sin(u.h) * q, z + Math.cos(h) * p - u.z - Math.cos(u.h) * q) - r - u.r); } return b; }

export class Depots {
  /** taken(k): a friend has this one. */
  constructor({ w, ground, roads, fleet }) { Object.assign(this, { w, ground, roads, fleet }); this.list = DEPOTS.map((d, i) => ({ i, name: d[0], x: d[1], z: d[2], specs: fleetOf(d), spots: null, out: new Map() })); this.t = 0; this.gone = new Set(); }
  reset() { for (const d of this.list) { for (const v of d.out.values()) if (this.fleet.list.includes(v) && v.depot) this.fleet.remove(v); d.out.clear(); } this.gone.clear(); }
  update(dt, x, z, active) {
    if ((this.t -= dt) > 0) return; this.t = 0.4; let work = 1;
    for (const d of this.list) { const far = hyp(d.x - x, d.z - z); if (far > OUT) { for (const [k, v] of d.out) { if (v === active || !v.depot) { d.out.delete(k); continue; } this.fleet.remove(v); d.out.delete(k); } if (far > 700) for (const k of [...this.gone]) if (k.startsWith(`${d.i}/`)) this.gone.delete(k); continue; } if (far > IN) continue; d.spots ||= [];
      for (let i = 0; i < d.specs.length && work > 0; i++) { const k = `${d.i}/${i}`, v = d.out.get(k); if (v) { if (v.depot && v !== active && this.fleet.loaned.has(`dep${k}`)) { this.fleet.remove(v); d.out.delete(k); continue; } if (v.depot && (v === active || !v.locked || !this.fleet.list.includes(v))) { v.depot = null; v.stolen ||= v === active; this.gone.add(k); } continue; } if (this.gone.has(k) || this.fleet.loaned.has(`dep${k}`)) continue; const c = d.specs[i]; if (d.spots.length <= i) { work--; d.spots.push(room(this.w, this.ground, this.roads, d.x, d.z, c, d.spots.filter(Boolean))); continue; } const p = d.spots[i]; if (!p) continue; work--; const car = this.fleet.add(c, c.color, p.x, p.z, p.h, { locked: true, depot: d.name, dep: `dep${k}` }); d.out.set(k, car); } }
  }
}
export const depotCars = () => DEPOTS.flatMap((d) => fleetOf(d)).map((c) => specOf(c.id));
