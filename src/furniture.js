// Collision and breakaway state for everything that stands beside a road.
import { terrain } from './data.js';
import { GUIDE, panelSize } from './guide-signs.js';

// radius m, height m, mass kg, speed m/s at which the base shears off
const SPEC = { lamp: [0.1, 7.4, 110, 5], stop: [0.05, 2.9, 14, 1.5], yield: [0.05, 2.9, 14, 1.5], sign: [0.05, 3, 16, 1.5], blade: [0.05, 3.1, 12, 1.5], bus: [0.06, 2.9, 30, 2.5], pole: [0.18, 6.4, 420, 13] };
const CELL = 10;

export class Furniture {
  constructor(w) {
    this.w = w; this.cells = new Map(); this.items = new Map(); this.fallen = new Map(); this.listeners = []; this.turn = 0;
    const put = this.put = (o) => { const k = Math.floor(o.x / CELL) * 65536 + Math.floor(o.z / CELL); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push(o); this.items.set(`${o.kind}${o.id}`, o); };
    const add = (kind, list) => list?.forEach((s, id) => { if (kind === 'blade' && !s[6]) return; const [r, h, mass, breakAt] = SPEC[kind], o = { kind, id, x: s[0] / 10, z: s[1] / 10, r, h: kind === 'lamp' ? (h * (s[4] || 10)) / 10 : h, mass, breakAt, broken: false }; put(o); });
    add('lamp', w.lamps); add('stop', w.stops); add('yield', w.yields); add('sign', w.signs); add('blade', w.blades); add('bus', w.bus); add('pole', w.poles);
    // guide signs: gantry posts stop any car, signs on two legs give way at speed, shields snap like other small signs
    (w.guides || []).forEach((s, i) => { const h = s[2] / 100, legs = s[3] === GUIDE.SIDE ? [-0.3, 0.3].map((k) => k * panelSize(s[6][0], s[3]).w) : [0], [r, high, mass, breakAt] = [[0.3, 8, 900, 1e9], [0.08, 3.6, 60, 6], SPEC.sign, SPEC.sign][s[3]]; legs.forEach((l, k) => put({ kind: 'guide', id: i * 2 + k, guide: i, x: s[0] / 10 + Math.cos(h) * l, z: s[1] / 10 - Math.sin(h) * l, r, h: high, mass, breakAt, broken: false })); });
  }
  /** Deepest standing object touching a circle: [nx, nz, depth, item], or null. The normal points away from the object. */
  hit(x, z, r, y) {
    let best = null; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of this.cells.get((cx + a) * 65536 + cz + b) || []) {
      if (o.broken) continue; const dx = x - o.x, dz = z - o.z, rr = r + o.r, d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue;
      const g = (o.y ??= terrain(this.w, o.x, o.z)); if (y > g + o.h || y < g - 2) continue; const d = Math.sqrt(d2) || 0.01; if (!best || rr - d > best[2]) best = [dx / d, dz / d, rr - d, o];
    }
    return best;
  }
  /** Tell the object it was struck at (vx, vz) m/s by `mass` kg. Returns the factor to multiply the striker's velocity by if it broke, or 0 if it held and must be treated as a wall. */
  strike(o, vx, vz, mass = 1400) {
    const v = Math.hypot(vx, vz); if (o.broken) return 1; if (v < o.breakAt) return 0;
    o.broken = true; o.dir = Math.atan2(vx, vz); o.push = [vx, vz]; this.fallen.set(`${o.kind}${o.id}`, o); for (const f of this.listeners) f(o); const share = mass / (mass + o.mass); return share * Math.sqrt(Math.max(0, 1 - ((o.breakAt * 0.35) / v) ** 2));
  }
  reset() { this.turn++; const l = [...this.fallen.values()]; this.fallen.clear(); for (const o of l) { o.broken = false; for (const f of this.listeners) f(o); } }
  on(f) { this.listeners.push(f); }
}
/** One shared instance per loaded world. */
export const furnitureOf = (w) => (w.furniture ||= new Furniture(w));
