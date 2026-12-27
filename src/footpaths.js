/** Where people can walk and ride: mapped footways, campus paths, steps, footbridges, trails and the places where they meet a road. No drawing here. */
import { terrain } from './data.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), CELL = 100, cell = (i, j) => (i + 512) * 1024 + j + 512;
/** People per 100 m of path, by time of day. School hours follow the daytime settings. */
export const HOURS = { day: { all: 1, food: 1, school: 1, trail: 1 }, golden: { all: 0.6, food: 1.1, school: 0.25, trail: 0.8 }, rain: { all: 0.55, food: 0.6, school: 1, trail: 0.3 }, night: { all: 0.07, food: 0.22, school: 0, trail: 0.03 } };
/** Bicycle Centres of Bothell, on Beardslee Boulevard. */
export const SHOP = [-3, -667];
export const schoolHours = (time) => (HOURS[time] || HOURS.day).school > 0.5;

export class FootNet {
  constructor(w, ground, roads) {
    Object.assign(this, { w, ground, roads }); this.cells = new Map(); this.out = new Map(); this.known = new Map(); this.spots = new Map(); this.busyAt = new Map(); this.trails = new Set(); w.names.forEach((n, i) => { if (/\bTrail$|^Eastrail$/.test(n)) this.trails.add(i); });
    w.edges.forEach((e, i) => { if (e[2] < 10 || e[2] > 14) return; const p = e[9]; for (const [n, d] of [[e[0], 1], [e[1], -1]]) (this.out.get(n) || this.out.set(n, []).get(n)).push([i, d]); let last = -1; for (let k = 0; k < p.length; k += 2) { const c = cell(Math.floor(p[k] / 1000), Math.floor(p[k + 1] / 1000)); if (c === last) continue; last = c; const l = this.cells.get(c) || this.cells.set(c, []).get(c); if (l[l.length - 1] !== i) l.push(i); } });
    for (const p of w.pois) { const c = cell(Math.floor(p[2] / CELL), Math.floor(p[3] / CELL)); (this.spots.get(c) || this.spots.set(c, []).get(c)).push(p); }
  }
  isTrail(i) { const e = this.w.edges[i]; return e[2] === 12 || this.trails.has(e[3]); }
  /** Paths with a point within about `r` metres. */
  near(x, z, r) { const o = new Set(), n = Math.ceil(r / CELL), a = Math.floor(x / CELL), b = Math.floor(z / CELL); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const e of this.cells.get(cell(a + i, b + j)) || []) o.add(e); return o; }
  /** Length, clearness and road crossings of a path, worked out the first time someone wants to use it. */
  info(i) {
    let I = this.known.get(i); if (I) return I; const e = this.w.edges[i], p = e[9], n = p.length / 2, at = new Float32Array(n); for (let k = 1; k < n; k++) at[k] = at[k - 1] + Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 10;
    I = { i, len: at[n - 1], at, hw: e[6] / 10, ok: true, cross: [], bridge: !!(e[8] & 1), room: [e[6] / 10 - 0.25, e[6] / 10 - 0.25] }; // room: how far off the middle one can walk, right when going forwards and right when going back
    this.known.set(i, I); const g = this.ground, q = [0, 0, 0]; let inside = 0;
    const near = new Map(); if (!I.bridge) for (let k = 0; k < p.length; k += 2) for (const [r, m] of this.roads.grid.get(`${Math.floor(p[k] / 1000)},${Math.floor(p[k + 1] / 1000)}`) || []) { const f = this.w.edges[r]; if (f[2] <= (e[2] === 14 ? 7 : 6) && !(f[8] & 1)) near.set(r * 4096 + m, [r, m]); }
    const segs = [...near.values()].map(([r, m]) => { const f = this.w.edges[r], o = f[9], ax = o[m - 2] / 10, az = o[m - 1] / 10, dx = o[m] / 10 - ax, dz = o[m + 1] / 10 - az; return { r, ax, az, dx, dz, l2: dx * dx + dz * dz || 1, hw: f[6] / 10 }; }); let y = e[10] ? e[10][0] / 100 : terrain(this.w, p[0] / 10, p[1] / 10), open = null;
    for (let s = 0, end = false; !end; s += 0.8) {
      if (s >= I.len) { s = I.len; end = true; } this.at(I, 1, s, 0, q); y = g.height(q[0], q[1], y);
      for (const b of g.near(q[0], q[1])) if (!g.pass.has(b) && g.inside(this.w.buildings[b][6], q[0] * 10, q[1] * 10) && y < terrain(this.w, q[0], q[1]) + this.w.buildings[b][1] / 10) { inside++; break; }
      if (!inside) for (const k of [0, 1]) for (const m = k ? 1 : -1; I.room[k] > -0.45 && g.hit(q[0] + Math.cos(q[2]) * I.room[k] * m, q[1] - Math.sin(q[2]) * I.room[k] * m, 0.24, y);) I.room[k] -= 0.2;
      let best = null, bd = 1e9; for (const S of segs) { const t = clamp(((q[0] - S.ax) * S.dx + (q[1] - S.az) * S.dz) / S.l2, 0, 1), d = Math.hypot(q[0] - S.ax - S.dx * t, q[1] - S.az - S.dz * t); if (d < S.hw + 0.1 && d - S.hw < bd) { bd = d - S.hw; best = [S, d]; } }
      if (best) { if (!open) open = { a: s, b: s, mid: 1e9, road: -1, h: 0, hw: 0, x: 0, z: 0 }; open.b = s; if (best[1] < open.mid) Object.assign(open, { mid: best[1], road: best[0].r, h: Math.atan2(best[0].dx, best[0].dz), hw: best[0].hw, x: q[0], z: q[1] }); } if (open && (!best || end)) { if (open.mid < 1.2) I.cross.push(open); open = null; } // a path that only runs along the kerb is not a crossing
    }
    for (const c of I.cross) { c.y = terrain(this.w, c.x, c.z); c.len = c.b - c.a; c.light = this.signal(c); } if (inside > 1) I.ok = false; return I;
  }
  /** The signal that governs cars on this crossing, if any. */
  signal(c) { let b = null, bd = 32; for (const j of this.roads.junctions) { if (j.kind === 1) continue; for (const n of j.nodes) { const q = this.w.nodes[n], d = Math.hypot(q[0] / 10 - c.x, q[1] / 10 - c.z); if (d < bd && d < c.hw + 26) { bd = d; b = n; } } } return b; }
  /** Point and heading `s` metres along a path travelled in direction `d`, `off` metres to the right. */
  at(I, d, s, off, o) {
    const p = this.w.edges[I.i][9], t = clamp(d > 0 ? s : I.len - s, 0, I.len), at = I.at; let k = 1; while (k < at.length - 1 && at[k] < t) k++; const ax = p[2 * k - 2] / 10, az = p[2 * k - 1] / 10, dx = p[2 * k] / 10 - ax, dz = p[2 * k + 1] / 10 - az, l = at[k] - at[k - 1] || 1, f = (t - at[k - 1]) / l, h = d > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz); o[0] = ax + dx * f - Math.cos(h) * off; o[1] = az + dz * f + Math.sin(h) * off; o[2] = h; return o;
  }
  deck(I, d, s) { const h = this.w.edges[I.i][10]; if (!h) return undefined; const t = clamp((d > 0 ? s : I.len - s) / (I.len || 1), 0, 1) * (h.length - 1), k = Math.min(h.length - 2, Math.floor(t)); return (h[k] + (h[k + 1] - h[k]) * (t - k)) / 100; }
  /** Closest path to a point: { i, s } measured forwards. */
  attach(x, z, reach = 60) { let b = null, bd = reach; const q = [0, 0, 0]; for (const i of this.near(x, z, reach)) { const I = this.info(i); if (!I.ok || I.len < 1) continue; for (let s = 0; s <= I.len; s += Math.max(1, I.len / 60)) { this.at(I, 1, s, 0, q); const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; b = { i, s, d }; } } } return b; }
  /** What draws people here: { all, food, school, trail } in people per 100 m. */
  busy(i) {
    let v = this.busyAt.get(i); if (v) return v; const p = this.w.edges[i][9], m = Math.floor(p.length / 4) * 2, x = p[m] / 10, z = p[m + 1] / 10, a = Math.floor(x / CELL), b = Math.floor(z / CELL); let campus = 0, food = 0, school = 0, park = 0;
    for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const q of this.spots.get(cell(a + j, b + k)) || []) { const d = Math.hypot(q[2] - x, q[3] - z), near = (r) => Math.max(0, 1 - d / r); if (q[1] === 'campus') campus += near(170); else if (q[1] === 'school') school += near(200); else if (q[1] === 'food' || q[1] === 'shop') food += near(90); else if (q[1] === 'park') park += near(180); else if (q[1] === 'civic') food += near(80); }
    v = { all: 0.14 + Math.min(1, park) * 0.7, food: Math.min(3.2, food * 0.45), school: Math.min(3.4, campus * 1.15) + Math.min(1.2, school), trail: this.isTrail(i) ? 0.55 : 0 }; this.busyAt.set(i, v); return v;
  }
  /** The share of people here who are on wheels: most on trails, round the bike shop, and by schools and campuses. */
  wheels(i) { let v = (this.wheelsAt ||= new Map()).get(i); if (v !== undefined) return v; const e = this.w.edges[i][9], m = Math.floor(e.length / 4) * 2, d = Math.hypot(e[m] / 10 - SHOP[0], e[m + 1] / 10 - SHOP[1]), b = this.busy(i); v = Math.min(0.6, (this.isTrail(i) ? 0.45 : 0.05) + 0.42 * Math.max(0, 1 - d / 900) + Math.min(0.13, b.school * 0.07) + Math.min(0.05, b.food * 0.03)); this.wheelsAt.set(i, v); return v; }
  density(i, time) { const b = this.busy(i), H = HOURS[time] || HOURS.day; return b.all * H.all + b.food * H.food + b.school * (H.school * 0.9 + H.all * 0.1) + b.trail * H.trail; }
  /** The next path at the end of this one: mostly onward, never into a building. `want(i)` weighs the choice. */
  next(I, d, random, want) {
    const e = this.w.edges[I.i], n = d > 0 ? e[1] : e[0], q = [0, 0, 0], h = this.at(I, d, I.len, 0, q)[2]; let tot = 0; const o = [];
    for (const [i, k] of this.out.get(n) || []) { if (i === I.i && k === -d) continue; const J = this.info(i); if (!J.ok || J.len < 0.3) continue; const t = Math.abs(wrap(this.at(J, k, 0, 0, q)[2] - h)), v = (want ? want(i) : 1) * (t < 0.7 ? 3 : t < 1.8 ? 1 : 0.08) * (this.w.edges[i][2] === 14 ? 0.7 : 1); if (v <= 0) continue; tot += v; o.push([v, J, k]); }
    let r = random() * tot; for (const c of o) if ((r -= c[0]) <= 0) return { I: c[1], d: c[2] }; return o.length ? { I: o[0][1], d: o[0][2] } : null;
  }
}
