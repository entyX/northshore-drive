/**
 * Benches, tables, bins, letter boxes, park signs and wooden fences give way when something heavy or fast enough hits them.
 * Their collision circles stay in the ground's grid and carry the thing they belong to (circle.item); a broken thing's circles sink out of reach.
 * What flies off is the drawn shape itself, cut into groups of its own boards and bars, with splinters cut by three-pinata.
 */
// mass kg, speed m/s at which a car breaks it, how many pieces, colour of splinters, how many splinters
export const SPEC = {
  bench: [45, 3, 5, '#8a6746', 7], table: [75, 4, 6, '#8a6746', 9], seat: [45, 3, 5, '#8f6c49', 7], bins: [30, 1.6, 2, '#3a4043', 0], wheelie: [16, 1.1, 1, '#4c5154', 0], mailbox: [12, 1.6, 2, '#7c6650', 3], cafe: [22, 1.4, 4, '#3c4447', 0], stack: [120, 2.6, 9, '#8a6a48', 5],
  kiosk: [80, 4, 6, '#6f4f36', 7], parksign: [120, 5, 6, '#35543f', 9], dogpost: [14, 1.8, 2, '#2f6b45', 0], guidepost: [22, 2.6, 2, '#6f4f36', 4], bbq: [28, 3.2, 2, '#2b2e2f', 0], rail: [40, 2.6, 4, '#7b6350', 6], cedar: [38, 2.8, 5, '#a0744c', 8], hut: [260, 6.5, 9, '#8a5a44', 12],
  lantern: [90, 4.5, 4, '#2c3436', 0], pennant: [18, 2, 3, '#8d9597', 0], tub: [110, 3.6, 5, '#8f6c49', 6], aboard: [9, 1.2, 2, '#8f6c49', 2], parasol: [30, 1.6, 6, '#8f6c49', 4], fitness: [70, 4, 4, '#8f6c49', 5], bikefix: [35, 3.2, 3, '#c8551f', 0], carving: [160, 6, 5, '#9a6b43', 8], clock: [220, 7, 5, '#2f5136', 0],
};
export const PANEL = 2.4;
/** Records which circles belong to which thing. addSite calls `of` before it adds the circles of a thing. */
export class Breakables {
  constructor() { this.items = 0; this.gaps = new Map(); }
  of(kind, q, x, z, extra) { const s = SPEC[kind]; if (!s) return null; return { kind, id: `b${this.items++}`, site: true, q, x, z, r: 0.2, h: 1, mass: s[0], breakAt: s[1], broken: false, circles: [], loose: (hit) => this.scatter?.(q.panel || q, kind, hit), ...extra }; }
  /** Broken: out of reach. Mended: back in place. */
  change(o) {
    for (const c of o.circles) { c.h0 ??= c[3]; c[3] = o.broken ? -99 : c.h0; } if (o.gap) { const [k, i] = o.gap, s = this.gaps.get(k) || new Set(); if (o.broken) s.add(i); else s.delete(i); this.gaps.set(k, s); } else o.q.gone = o.broken; this.redraw?.(o);
  }
  attach(furniture) { this.F = furniture; furniture?.on((o) => { if (o.site) this.change(o); }); return this; }
}
export const fenceKey = (ax, az, bx, bz) => `${ax},${az},${bx},${bz}`;

/** Groups the parts of a drawn shape, given as [start, end) ranges of its corners, into `n` clumps around parts far from each other. */
export function clumps(p, parts, n) {
  const mid = parts.map(([a, b]) => { let x = 0, y = 0, z = 0; for (let i = a; i < b; i += 3) { x += p[i]; y += p[i + 1]; z += p[i + 2]; } const c = 3 / (b - a); return [x * c, y * c, z * c]; }), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, seeds = [0]; while (seeds.length < Math.min(n, parts.length)) { let best = -1, bd = 1e-4; mid.forEach((m, i) => { const d = Math.min(...seeds.map((s) => d2(m, mid[s]))); if (d > bd) { bd = d; best = i; } }); if (best < 0) break; seeds.push(best); }
  const out = seeds.map(() => []); mid.forEach((m, i) => { let k = 0, bd = 1e9; seeds.forEach((s, j) => { const d = d2(m, mid[s]); if (d < bd) { bd = d; k = j; } }); out[k].push(parts[i]); }); return out.filter((l) => l.length);
}
