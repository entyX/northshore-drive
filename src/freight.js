/** Freight: a company lends a truck, a loaded trailer stands in its yard, and it has to get to another yard. campaign.js runs the job. */
import { hitchOf } from './tow.js';
import { room } from './depots.js';
import { TRAILERS, TRUCKS } from './catalog.js';
const hyp = Math.hypot;
/** Where loads of each kind go: [name, x, z]. */
export const YARDS = {
  tflat: [['Plywood Supply', -4052, 332], ['The Home Depot', 1006, 56], ['calportland', -4635, 270], ['Sunbelt Rentals', 2762, -914]],
  treefer: [['Fred Meyer', -1102, -5233], ['Safeway', -4198, 99], ['QFC', -1521, -554], ['Safeway Canyon Park', -1053, -5532], ['Target', 2801, 134]],
  tlow: [['Pacific Topsoils', -3690, 440], ['calportland', -4635, 270], ['Puget Sound Energy', 765, -1512], ['Matheus Lumber', 2597, 2015]],
};
/** Which yard is next, never the one just left. n: how many of these were done. */
export const yardFor = (kind, from, n) => { const l = YARDS[kind].filter(([, x, z]) => hyp(x - from.x, z - from.z) > 1200); return l[n % l.length]; };

export class Freight {
  /** F: { w, ground, roads, fleet, towing } */
  constructor(F) { Object.assign(this, F); this.truck = this.trailer = null; }
  /** Room for the trailer in the yard it goes to: { x, z, name } or null. */
  goal(kind, from, n) { const spec = TRAILERS.find((c) => c.type === kind); for (let i = 0; i < 4; i++) { const y = yardFor(kind, from, n + i), p = room(this.w, this.ground, this.roads, y[1], y[2], spec, [], 170); if (p) return { x: p.x, z: p.z, name: y[0] }; } return null; }
  /** A truck and the loaded trailer near (x, z). False when there is no room. */
  ready(kind, x, z) {
    this.clear(); const spec = TRAILERS.find((c) => c.type === kind), truck = TRUCKS.find((c) => c.type === 'daycab'), used = this.fleet.list.filter((v) => hyp(v.sim.x - x, v.sim.z - z) < 200).map((v) => ({ x: v.sim.x, z: v.sim.z, h: v.sim.h, half: v.spec.L / 2 + 0.4, r: v.spec.W / 2 + 0.35 })), p = room(this.w, this.ground, this.roads, x, z, spec, used, 170); if (!p) return false; const add = (c, q) => this.fleet.add(c, c.color, q.x, q.z, q.h, { keepsake: true, company: true });
    this.trailer = add(spec, p); used.push(p); const q = room(this.w, this.ground, this.roads, p.x, p.z, truck, used, 170); if (!q) { this.clear(); return false; } this.truck = add(truck, q); return true;
  }
  get here() { const l = this.fleet.list; return !!this.trailer && l.includes(this.trailer); }
  /** Is the trailer standing where it should, behind the player's truck? */
  arrived(s, car) { const t = this.trailer; return !!t && !!car && this.towing.chain(car).includes(t) && hyp(t.sim.x - s.x, t.sim.z - s.z) < 24 && car.sim.speed < 0.6; }
  /** The job is over: what was lent goes away once nobody is near. */
  done() { for (const v of [this.truck, this.trailer]) if (v) { v.keepsake = v.company = false; v.free = true; } this.truck = this.trailer = null; }
  clear() { for (const v of [this.truck, this.trailer]) if (v && this.fleet.list.includes(v)) { if (this.towing.player.car === v) { v.keepsake = v.company = false; v.free = true; continue; } if (v.towedBy) this.towing.drop(v.towedBy, true); if (v.towing) this.towing.drop(v, true); this.fleet.remove(v); } this.truck = this.trailer = null; }
}
export const canHaul = (spec, kind) => hitchOf(spec)?.kind === TRAILERS.find((c) => c.type === kind)?.tow[0];
