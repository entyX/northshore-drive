// How the police think ahead: where the player is likely to go next, and the quickest way to get there first.
// Pure logic on the road graph, no driving and no drawing. police.js owns one Planner.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
/** What a driver with a siren averages on each road class, m/s: freeway, ramp, highway, main road ... car park. */
const PACE = [46, 21, 25, 23, 19, 14, 7, 5, 4, 4];

export class Planner {
  constructor(w, roads) {
    this.w = w; this.roads = roads; this.out = w.nodes.map(() => []); // like Roads.out, but knows the wrong way down a one-way street too
    const b = w.bounds, inside = (n) => !b || w.nodes[n][0] / 10 > b[0] + 30 && w.nodes[n][0] / 10 < b[2] - 30 && w.nodes[n][1] / 10 > b[1] + 30 && w.nodes[n][1] / 10 < b[3] - 30; // roads run on past the edge of the map, cars cannot
    w.edges.forEach((e, i) => { if (e[2] >= 8 || !inside(e[0]) || !inside(e[1])) return; this.out[e[0]].push([i, 1, e[1], 1]); if (!e[5]) this.out[e[1]].push([i, -1, e[0], 1]); else if (e[2] > 1) this.out[e[1]].push([i, -1, e[0], 3]); }); // never against a freeway or a ramp
  }
  time(i) { const e = this.w.edges[i]; return this.roads.len[i] / Math.min(PACE[e[2]] ?? 5, e[2] < 2 ? 50 : e[7] * 0.447 * 1.5 + 4); }
  /** The road someone is on: the right deck of a bridge, and the carriageway that runs their way. */
  locate(x, z, y, h, r = 1) {
    const w = this.w; let best = null, bd = 1e9; const cx = Math.floor(x / 100), cz = Math.floor(z / 100); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const [i, k] of this.roads.grid.get(`${cx + a},${cz + b}`) || []) {
      const e = w.edges[i]; if (e[2] >= 8) continue; const p = e[9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz; if (!l2) continue; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, d = hyp(x - px, z - pz), g = Math.atan2(dx, dz); let c = Math.max(0, d - e[6] / 10) + d * 0.1 + (e[2] > 5 ? 1.5 : 0); if (y !== undefined && e[10]) c += Math.abs(e[10][k / 2 - 1] / 100 - y) * 3; else if (y !== undefined && e[8] & 1) c += 4; if (h !== undefined) c += (e[5] ? 1 - Math.cos(g - h) : 1 - Math.abs(Math.cos(g - h))) * 2.5; if (c < bd) { bd = c; best = { e: i, k, x: px, z: pz, d, h: g, off: Math.max(0, d - e[6] / 10) }; }
    }
    if (best) { const e = w.edges[best.e], p = e[9]; let s = hyp(best.x - p[best.k - 2] / 10, best.z - p[best.k - 1] / 10); for (let k = 2; k < best.k; k += 2) s += hyp(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10; best.s = s; best.len = this.roads.len[best.e]; best.dir = h === undefined || Math.cos(best.h - h) >= 0 ? 1 : -1; } return best;
  }
  heading(i, dir, end) { const p = this.w.edges[i][9], n = p.length; const a = end === (dir > 0) ? n - 4 : 0; return Math.atan2(p[a + 2] - p[a], p[a + 3] - p[a + 1]) + (dir > 0 ? 0 : Math.PI); }
  /**
   * The way the player will most likely take: straight on, and on bigger roads rather than smaller ones.
   * Returns { at, steps: [{ node, m, e, dir }], pts } with m metres from the player to each junction.
   */
  future(p, metres = 900) {
    const at = this.locate(p.x, p.z, p.y, p.speed > 2 ? p.h : undefined); if (!at || at.off > 7) return null; const w = this.w, steps = [], chain = []; let e = at.e, dir = at.dir, m = dir > 0 ? at.len - at.s : at.s; const used = new Set([e]);
    for (let k = 0; k < 60; k++) {
      const E = w.edges[e], node = dir > 0 ? E[1] : E[0]; steps.push({ node, m, e, dir }); chain.push([e, dir]); if (m > metres) break; const h = this.heading(e, dir, true); let best = null, bc = 1.9; for (const [i, d, , wrong] of this.out[node]) { if (i === e || used.has(i) || wrong > 1) continue; const c = Math.abs(wrap(this.heading(i, d, false) - h)) + (w.edges[i][2] > E[2] ? 0.25 * Math.min(3, w.edges[i][2] - E[2]) : 0) + (E[3] && w.edges[i][3] === E[3] ? -0.3 : 0); if (c < bc) { bc = c; best = [i, d]; } } if (!best) break; [e, dir] = best; used.add(e); m += this.roads.len[e];
    } return { at, steps, chain };
  }
  /** Points of a chain of road pieces, from a place on the first one. */
  line(chain, from, to) {
    const w = this.w, o = []; chain.forEach(([i, d], c) => { const p = w.edges[i][9], n = p.length / 2; for (let k = 0; k < n; k++) { const q = d > 0 ? k : n - 1 - k; if (c === 0 && from && (d > 0 ? q * 2 < from.k : q * 2 > from.k - 2)) continue; if (c === chain.length - 1 && to && to.e === i && (d > 0 ? q * 2 >= to.k : q * 2 <= to.k - 2)) continue; o.push(p[2 * q] / 10, p[2 * q + 1] / 10); } }); return o;
  }
  /**
   * Quickest ways from a car to everywhere within `most` seconds.
   * Returns { from, cost: Map(node -> s), way(node) -> chain }. `until(nodes)`: stop early once all of these are reached.
   */
  reach(c, most = 60, until = []) {
    const w = this.w, S = this.locate(c.x, c.z, c.y, c.speed > 2 ? c.h : undefined, 1) || this.locate(c.x, c.z, undefined, undefined, 4); if (!S) return null; const cost = new Map(), prev = new Map(), done = new Set(), left = new Set(until), H = [];
    const push = (n, f) => { let i = H.length; H.push([f, n]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= f) break; H[i] = H[p]; i = p; } H[i] = [f, n]; }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1][0] < H[k][0]) k++; if (l[0] <= H[k][0]) break; H[i] = H[k]; i = k; } H[i] = l; } return r; };
    const E = w.edges[S.e], t = this.time(S.e) / (S.len || 1); for (const [n, d, m] of [[E[1], 1, S.len - S.s], [E[0], -1, S.s]]) { if (d < 0 && E[5] && E[2] <= 1) continue; const back = Math.cos(S.h + (d > 0 ? 0 : Math.PI) - c.h) < 0 ? 4 + (c.speed || 0) * 0.25 : 0, v = m * t * (d < 0 && E[5] ? 3 : 1) + back; if (v < (cost.get(n) ?? 1e9)) { cost.set(n, v); prev.set(n, [-1, S.e, d]); push(n, v); } }
    while (H.length) { const [f, n] = pop(); if (done.has(n)) continue; if (f > most) break; done.add(n); if (left.delete(n) && !left.size) break; const came = prev.get(n); for (const [i, d, m, wrong] of this.out[n]) { if (done.has(m)) continue; const v = f + this.time(i) * wrong + (i === came[1] ? 5 : w.nodes[n][2] ? 1.2 : 0.3); if (v < (cost.get(m) ?? 1e9)) { cost.set(m, v); prev.set(m, [n, i, d]); push(m, v); } } }
    return { from: S, cost, done, way: (n) => { const o = []; while (n !== -1) { const q = prev.get(n); if (!q || o.length > 900) return null; o.push([q[1], q[2]]); n = q[0]; } return o.reverse(); } };
  }
  /**
   * What one unit should drive. ahead: how many junctions of the player's likely way are already taken by others.
   * Returns { pts, kind: 'chase' | 'cut', node, eta, lead } or null.
   */
  plan(c, p, F, { cut = false, taken = new Set(), most = 70 } = {}) {
    if (!F) return null; const A = F.at, E = this.w.edges[A.e], ends = [E[0], E[1]], R = this.reach(c, most, cut ? [] : ends); if (!R) return null; const v = Math.max(p.speed || 0, 9), from = R.from, start = [from.x, from.z];
    const seat = F.chain.findIndex((q) => q[0] === from.e), gap = seat < 0 ? 1e9 : seat === 0 ? (from.s - A.s) * A.dir : F.steps[seat - 1].m + (F.chain[seat][1] > 0 ? from.s : from.len - from.s); if (gap < (E[2] <= 1 ? 2600 : 260) && gap > 0 && Math.cos(from.h + (F.chain[seat][1] > 0 ? 0 : Math.PI) - c.h) > 0) return { pts: [...start, ...this.line(F.chain.slice(seat, seat + 5), from)], kind: 'lead', eta: 0, gap }; // already ahead of them, going the same way: let them come
    if (cut) for (const q of F.steps) { if (taken.has(q.node) || q.m < 60) continue; const t = R.cost.get(q.node); if (t === undefined || !R.done.has(q.node) || t + 2.5 > q.m / v) continue; const way = R.way(q.node); if (way) return { pts: [...start, ...this.line(way, from)], kind: 'cut', node: q.node, eta: t, lead: q.m / v }; }
    const tail = this.line(F.chain.slice(0, 4), { k: A.k }); if (from.e === A.e && (A.dir > 0 ? A.s >= from.s - 4 : A.s <= from.s + 4)) return { pts: [...start, ...(A.dir > 0 ? this.line([[A.e, 1]], from, A) : this.line([[A.e, -1]], from, A)), A.x, A.z, ...tail], kind: 'chase', eta: 0 };
    if (from.e === A.e && !(E[5] && E[2] <= 1)) return { pts: [c.x, c.z, A.x, A.z], kind: 'chase', eta: 2 };
    let best = null, bt = 1e9; const rate = this.time(A.e) / (A.len || 1); for (const [n, d, m] of [[E[0], 1, A.s], [E[1], -1, A.len - A.s]]) { if (d < 0 && E[5] && E[2] <= 1) continue; const t = R.cost.get(n); if (t === undefined) continue; const f = t + m * rate * (d < 0 && E[5] ? 3 : 1) + (d !== A.dir && p.speed > 6 ? 3 : 0); if (f < bt) { bt = f; best = [n, d]; } } if (!best) { // no way up to them, as on a freeway that starts at the edge of the map: meet them as early as possible further on
      let b = null, bl = 1e9; const all = cut || most > 100 ? R : this.reach(c, 150); for (const q of F.steps) { const t = all.cost.get(q.node); if (t !== undefined && Math.max(0, t - q.m / v) * 3 + q.m / v < bl) { bl = Math.max(0, t - q.m / v) * 3 + q.m / v; b = q; } } const way = b && all.way(b.node); if (!way) return null; const i = F.steps.indexOf(b); return { pts: [...start, ...this.line([...way, ...F.chain.slice(i + 1, i + 5)], from)], kind: 'chase', eta: all.cost.get(b.node) }; }
    const way = R.way(best[0]); if (!way) return null; const last = way[way.length - 1]; if (last && last[0] === A.e) way.pop(); return { pts: [...start, ...(way.length ? this.line(way, from) : []), ...this.line([[A.e, best[1]]], null, A), A.x, A.z, ...(best[1] === A.dir ? tail : [])], kind: 'chase', eta: bt };
  }
}
