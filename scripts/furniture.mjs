// Everything that stands beside a road: signals, signs, lamps, bus stops, street name blades.
// One placement function (spot + search) decides where each may stand, using exact distances.
import { SIGN } from '../src/signs.js';
import { planGuides } from './guides.mjs';

const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dm = (v) => Math.round(v * 10), h100 = (a) => Math.round(wrap(a) * 100);
/** Kinds of junction control, stored in world.json `control`. */
export const CTL = { SIGNAL: 0, STOP: 1, ALLWAY: 2, YIELD: 3, GIVE: 4 };
export const KERB = 0.6; // nothing may stand closer to a lane than this

class Grid {
  constructor(size) { this.s = size; this.m = new Map(); }
  add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / this.s); i <= Math.floor(x1 / this.s); i++) for (let j = Math.floor(z0 / this.s); j <= Math.floor(z1 / this.s); j++) { const k = i * 65536 + j; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(v); } }
  at(x, z) { return this.m.get(Math.floor(x / this.s) * 65536 + Math.floor(z / this.s)) || []; }
}
const segment = (x, z, s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz, t = l ? clamp(((x - s.ax) * dx + (z - s.az) * dz) / l, 0, 1) : 0; return [Math.hypot(x - s.ax - dx * t, z - s.az - dz * t), t]; };

export function furnish({ edges, nodes, features, extra, relations, project, inWorld, heightAt, isWater, buildings, stalls, trees, log }) {
  // ------------------------------------------------------------ obstacles
  const lanes = new Grid(30), rails = new Grid(30), feet = new Grid(30), solid = new Grid(30), points = new Grid(10);
  edges.forEach((e, i) => {
    const road = e.cls < 10, m = e.hw + (road ? 16 : 3); if (e.cls === 15 && e.bridge) return;
    for (let k = 1; k < e.d.length; k++) { const a = e.d[k - 1], b = e.d[k], s = { e: i, k, ax: a[0], az: a[1], bx: b[0], bz: b[1], ha: a[2], hb: b[2], hw: e.hw, deck: e.bridge }; (road ? lanes : e.cls === 15 ? rails : feet).add(Math.min(s.ax, s.bx) - m, Math.min(s.az, s.bz) - m, Math.max(s.ax, s.bx) + m, Math.max(s.az, s.bz) + m, s); }
  });
  for (const b of buildings) { if (b[2] > 35) continue; const r = b[6]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); z0 = Math.min(z0, r[k + 1]); z1 = Math.max(z1, r[k + 1]); } solid.add(x0 / 10 - 2, z0 / 10 - 2, x1 / 10 + 2, z1 / 10 + 2, r); }
  const addPoint = (x, z, r, kind) => points.add(x - 6, z - 6, x + 6, z + 6, { x, z, r, kind });
  for (const [x, z, t] of trees) addPoint(x, z, t === 3 ? 0.7 : 0.45, 'tree');

  /** Metres from the nearest lane edge (negative inside), and that segment. Decks count only if the object would reach them. */
  function laneGap(x, z, y, height, max = 9) {
    let d = 1e9, seg = null;
    for (const s of lanes.at(x, z)) { if (edges[s.e].cls > max) continue; const [q, t] = segment(x, z, s), g = q - s.hw; if (g >= d) continue; if (s.deck) { const h = s.ha + (s.hb - s.ha) * t; if (h > y + height + 1.4 || h < y - 1.2) continue; } d = g; seg = s; }
    return [d, seg];
  }
  function inBuilding(x, z, r) {
    for (const p of solid.at(x, z)) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const s = { ax: p[j] / 10, az: p[j + 1] / 10, bx: p[i] / 10, bz: p[i + 1] / 10 }; if (segment(x, z, s)[0] < r) return true; if ((s.az > z) !== (s.bz > z) && x < ((s.ax - s.bx) * (z - s.bz)) / (s.az - s.bz) + s.bx) c = !c; } if (c) return true; }
    return false;
  }
  // parked cars whose body reaches into a lane leave the stall empty
  let towed = 0;
  for (const s of stalls) if (s[3]) { const x = s[0] / 10, z = s[1] / 10, a = s[2] / 100; if ([[0, 0.7], [1.9, 0.1], [-1.9, 0.1]].some(([d, g]) => { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; return laneGap(px, pz, heightAt(px, pz), 1.5)[0] < g; })) { s[3] = 0; towed++; } else for (const d of [-1.5, 0, 1.5]) addPoint(x + Math.sin(a) * d, z + Math.cos(a) * d, 1.1, 'car'); }

  /** Would legal traffic drive past a sign at (x, z) whose readers head along `h`? It counts only if the street carries on beyond the sign. */
  function facesLegal(x, z, h) {
    const ux = Math.sin(h), uz = Math.cos(h), beyond = (e, dir, k) => { for (let q = k, far = 0; q >= 0 && q < e.d.length && far < 70; q += dir) { if ((e.d[q][0] - x) * ux + (e.d[q][1] - z) * uz > 0) return true; const n = e.d[q + dir]; if (n) far += Math.hypot(n[0] - e.d[q][0], n[1] - e.d[q][1]); } return false; };
    for (let b = 2; b < 32; b += 2) { const X = x - ux * b, Z = z - uz * b; for (const s of lanes.at(X, Z)) { const e = edges[s.e]; if (e.cls > 5 || segment(X, Z, s)[0] > s.hw + 2.2) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, c = (dx * ux + dz * uz) / (Math.hypot(dx, dz) || 1); if (c > 0.88 && beyond(e, 1, s.k) || !e.oneway && c < -0.88 && beyond(e, -1, s.k - 1)) return true; } }
    return false;
  }
  /** Can an object of radius r and height h stand here? */
  function spot(x, z, o, strict = true) {
    if (!inWorld(x, z)) return false; const y = heightAt(x, z), r = o.r ?? 0.1;
    if (laneGap(x, z, y, o.h ?? 3)[0] < KERB + r + 0.08 || isWater(x, z)) return false; // 8 cm covers rounding to decimetres
    for (const p of points.at(x, z)) { const sep = p.kind === 'tree' || p.kind === 'car' ? 0.35 : p.kind === o.kind ? o.same ?? 1.2 : 1.2; if (Math.hypot(p.x - x, p.z - z) < p.r + r + sep) return false; }
    if (inBuilding(x, z, r + 0.4) || rails.at(x, z).some((s) => segment(x, z, s)[0] < 2.35 + r)) return false;
    if (o.fits && !o.fits(x, z, y)) return false;
    if (strict) { if (o.y !== undefined && Math.abs(y - o.y) > 1.6) return false; for (const s of feet.at(x, z)) if (!s.deck && segment(x, z, s)[0] < s.hw + r - 0.15) return false; }
    return true;
  }
  const claim = (x, z, o) => { addPoint(x, z, o.r ?? 0.1, o.kind); return [x, z]; };
  /** First clear spot in a list of candidates, avoiding walking space and steep banks if possible. */
  function search(cand, o) { for (const strict of [true, false]) for (const [x, z] of cand) if (spot(x, z, o, strict)) return claim(x, z, o); return null; }

  // ------------------------------------------------------------ road helpers; u is the travel direction, right is (-uz, ux)
  function at(i, dir, s) { const e = edges[i], q = dir > 0 ? s : e.len - s, d = e.d; let k = 1; while (k < d.length - 1 && d[k][3] < q) k++; const a = d[k - 1], b = d[k], l = b[3] - a[3] || 1, t = clamp((q - a[3]) / l, 0, 1); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, ux: ((b[0] - a[0]) / l) * dir, uz: ((b[1] - a[1]) / l) * dir }; }
  const headAt = (i, dir, s) => { const p = at(i, dir, s); return Math.atan2(p.ux, p.uz); };
  const endOf = (i, dir) => (dir > 0 ? edges[i].b : edges[i].a), startOf = (i, dir) => endOf(i, -dir);
  const inHead = (i, dir) => { const e = edges[i], a = at(i, dir, Math.max(0, e.len - 9)), b = at(i, dir, e.len); return Math.atan2(b.x - a.x, b.z - a.z); };
  const outHead = (i, dir) => wrap(inHead(i, -dir) + Math.PI);
  const drive = nodes.map((n) => n.e.filter((j) => edges[j].cls < 10));
  const arrivals = (n, max = 6) => drive[n].flatMap((j) => { const e = edges[j], o = []; if (e.cls > max) return o; if (e.b === n) o.push([j, 1]); if (e.a === n && !e.oneway) o.push([j, -1]); return o; });
  const exits = (n, max = 6) => drive[n].flatMap((j) => { const e = edges[j], o = []; if (e.cls > max) return o; if (e.a === n) o.push([j, 1]); if (e.b === n && !e.oneway) o.push([j, -1]); return o; });
  /** Slides along the road first, then steps outward. side 1 is the right of travel. `own`: never nearer to another street, where the wrong drivers would read it. */
  function beside(i, dir, s, o) {
    const e = edges[i]; if (e.bridge) return null; const c = [], side = o.side ?? 1, out = o.out ?? 1.25, slide = o.slide ?? 8;
    for (let q = 0; q <= (o.reach ?? 4); q += 0.5) for (let a = 0; a <= slide; a += 1.5) for (const g of a ? [-1, 1] : [1]) { const v = s + a * g * (o.back ? -1 : 1); if (o.back && a && g < 0 && a > 3) continue; if (v < 0.5 || v > e.len - 0.5) continue; const p = at(i, dir, v), w = (e.hw + out + q) * side; const X = p.x - p.uz * w, Z = p.z + p.ux * w; if (o.own && out + q > laneGap(X, Z, p.y, 3, 5)[0] + 0.8) continue; c.push([X, Z]); }
    const p = at(i, dir, clamp(s, 0, e.len)); return search(c, { ...o, y: p.y });
  }
  // streets as runs: the straightest continuation in both directions
  const key = (i, dir) => i * 2 + (dir > 0 ? 1 : 0), nextOf = new Map(), prevOf = new Map();
  {
    const best = (list, h, i) => { let b = null, bt = 0.65; for (const [j, d, hh] of list) { if (j === i) continue; const e = edges[i], f = edges[j], t = Math.abs(wrap(hh - h)) + (e.name === f.name ? 0 : 0.3) + (e.cls === f.cls ? 0 : 0.1); if (t < bt) { bt = t; b = [j, d]; } } return b; }, cand = new Map();
    edges.forEach((e, i) => { if (e.cls > 5) return; for (const dir of e.oneway ? [1] : [1, -1]) { cand.set(key(i, dir), best(exits(endOf(i, dir), 5).map(([j, d]) => [j, d, outHead(j, d)]), inHead(i, dir), i)); } });
    for (const [k, v] of cand) if (v) { const i = k >> 1, dir = k & 1 ? 1 : -1, b = best(arrivals(startOf(...v), 5).map(([j, d]) => [j, d, inHead(j, d)]), outHead(...v), v[0]); if (b && b[0] === i && b[1] === dir) { nextOf.set(k, v); prevOf.set(key(...v), [i, dir]); } }
  }
  const ctl = new Map(); // key -> { kind, back, j, phase }
  /** Walk back up the street from the end of an edge. Stops at another controlled junction. */
  function upstream(i, dir, dist, min) { let left = dist, done = 0; for (;;) { const e = edges[i]; if (left <= e.len - 1) return [i, dir, e.len - left]; done += e.len; const p = prevOf.get(key(i, dir)); if (!p || ctl.has(key(...p)) && ctl.get(key(...p)).kind < 3) return done > min ? [i, dir, 3] : null; left -= e.len; [i, dir] = p; } }

  // marked crosswalks, for stop lines
  const zebra = new Grid(30); edges.forEach((e) => { if (e.cls === 14 && !/unmarked|no/.test(e.crossing || 'no')) for (let k = 1; k < e.d.length; k++) { const a = e.d[k - 1], b = e.d[k]; zebra.add(Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1, [a, b]); } });
  const cross = (a, b, c, d) => { const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0; if (Math.abs(den) < 1e-9) return -1; const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den; return u >= 0 && u <= 1 && t >= 0 && t <= 1 ? t : -1; };
  const zebraOn = (i, dir, from, to) => { let best = null; for (let s = from; s < to; s += 1) { const a = at(i, dir, s), b = at(i, dir, Math.min(to, s + 1)); for (const [c, d] of zebra.at(a.x, a.z)) { const t = cross([a.x, a.z], [b.x, b.z], c, d); if (t >= 0) { best = s + t; if (best !== null) return best; } } } return best; };
  /** Distance from the end of the edge back to the stop line: clear of the cross street and any crosswalk. */
  function setback(i, dir) {
    const e = edges[i], n = endOf(i, dir), h = inHead(i, dir); let b = 1;
    for (const j of drive[n]) { if (j === i || edges[j].cls > 6) continue; const f = edges[j], a = Math.abs(Math.sin(h - (f.a === n ? outHead(j, 1) : outHead(j, -1)))); if (a > 0.35) b = Math.max(b, Math.min(f.hw / a + (e.hw * Math.sqrt(1 - a * a)) / a * 0.5, f.hw * 1.7) + 1.2); }
    const z = zebraOn(i, dir, Math.max(0, e.len - b - 9), e.len); if (z !== null) b = Math.max(b, e.len - z + 2.7);
    return clamp(b, 0.5, Math.max(0.5, e.len * 0.6));
  }

  // ------------------------------------------------------------ signals: one controller per real junction
  const tagOf = new Map(); for (const f of [...features, ...extra]) if (f.type === 'node' && f.tags?.highway === 'traffic_signals') tagOf.set(`${f.lat},${f.lon}`, f.tags);
  const sig = nodes.map((n, i) => i).filter((i) => nodes[i].sig && drive[i].length > 1), meter = new Set(sig.filter((i) => tagOf.get(nodes[i].key)?.traffic_signals === 'ramp_meter' || drive[i].length === 2 && drive[i].every((j) => edges[j].cls === 1)));
  const root = new Map(sig.map((i) => [i, i])), find = (i) => { while (root.get(i) !== i) i = root.get(i); return i; };
  const near = (n, lim) => { const dist = new Map([[n, 0]]), q = [n]; while (q.length) { const m = q.pop(); for (const j of drive[m]) { const e = edges[j]; if (e.cls > 6 || e.cls === 6 && e.len > 30) continue; const o = e.a === m ? e.b : e.a, v = dist.get(m) + e.len; if (v < lim && v < (dist.get(o) ?? 1e9)) { dist.set(o, v); q.push(o); } } } return dist; };
  for (const i of sig) if (!meter.has(i)) for (const [j] of near(i, 48)) if (root.has(j) && !meter.has(j)) root.set(find(i), find(j));
  const groups = new Map(); for (const i of sig) { const r = find(i); if (!groups.has(r)) groups.set(r, new Set()); groups.get(r).add(i); }
  const junctionOf = new Map(), junctions = [], masts = [];
  for (const N of groups.values()) {
    const isMeter = meter.has([...N][0]);
    // the other corners of a divided junction are often untagged
    if (!isMeter) for (let grew = true; grew;) { grew = false; for (const n of [...N]) for (const j of drive[n]) { const e = edges[j], o = e.a === n ? e.b : e.a; if (e.cls > 5 || e.len > 26 || N.has(o) || drive[o].filter((k) => edges[k].cls <= 5).length < 3) continue; const h = outHead(j, e.a === n ? 1 : -1), split = [n, o].every((q) => drive[q].some((k) => edges[k].oneway && !edges[k].round)); if (split && drive[o].some((k) => k !== j && edges[k].cls <= 5 && edges[k].oneway && Math.abs(Math.sin(outHead(k, edges[k].a === o ? 1 : -1) - h)) > 0.75)) { N.add(o); grew = true; } } }
    // where the lights are tagged at the stop lines, the crossing itself lies between them
    if (!isMeter) for (let grew = true; grew;) { grew = false; const sides = new Map(); for (const n of N) for (const j of drive[n]) { const e = edges[j], o = e.a === n ? e.b : e.a; if (e.cls > 5 || e.len > 30 || N.has(o) || sig.includes(o)) continue; (sides.get(o) || sides.set(o, new Set()).get(o)).add(n); } for (const [o, s] of sides) if (s.size > 1 && drive[o].filter((k) => edges[k].cls <= 5).length > 2) { N.add(o); grew = true; } }
    // a side street just before the lights is held by them too: there is no room to wait in between
    if (!isMeter) for (const n of [...N]) for (const [j, d] of arrivals(n, 5)) { const o = startOf(j, d); if (edges[j].len < 12 && !N.has(o) && !junctionOf.has(o) && !sig.includes(o)) N.add(o); }
    const app = []; for (const n of N) for (const [j, d] of arrivals(n)) if (!N.has(startOf(j, d))) app.push({ i: j, dir: d, n, h: inHead(j, d), e: edges[j] });
    if (!app.length) continue; app.sort((a, b) => a.e.cls - b.e.cls || b.e.lanes - a.e.lanes || a.i - b.i || a.dir - b.dir);
    const ph = []; for (const a of app) { let g = ph.find((p) => Math.abs(Math.cos(a.h - p.h)) > (p.name === a.e.name && a.e.name >= 0 ? 0.5 : 0.75)); if (!g && ph.length === 3) g = [...ph].sort((p, q) => Math.abs(Math.cos(a.h - q.h)) - Math.abs(Math.cos(a.h - p.h)))[0]; if (!g) ph.push((g = { h: a.h, name: a.e.name, cls: a.e.cls })); a.phase = ph.indexOf(g); }
    let cx = 0, cz = 0; for (const n of N) { cx += nodes[n].x / N.size; cz += nodes[n].z / N.size; }
    const id = junctions.length, mid = ph.length === 1 && [...N].every((n) => drive[n].length === 2), fast = Math.max(...app.map((a) => a.e.mph));
    const green = ph.map((p, k) => (k ? (p.cls <= 3 ? 190 : 150) + (N.size > 2 ? 40 : 0) : p.cls <= 2 ? 330 : 260)); if (green.length === 1) { green.push(mid ? 100 : 120); ph.push({ h: ph[0].h + Math.PI / 2 }); }
    junctions.push({ x: cx, z: cz, kind: isMeter ? 1 : mid ? 2 : 0, green, yellow: fast >= 40 ? 45 : 36, red: N.size > 1 ? 25 : 15, offset: Math.round((id * 137.5) % 500), axes: ph.map((p) => h100(p.h)), nodes: [...N] });
    for (const n of N) junctionOf.set(n, id); for (const a of app) { a.back = setback(a.i, a.dir); ctl.set(key(a.i, a.dir), { kind: CTL.SIGNAL, back: a.back, j: id, phase: a.phase }); }
    // one mast per approach direction; parallel ramps and slip lanes share it
    const used = []; for (const a of app) if (a.e.cls <= 6) { const p = at(a.i, a.dir, a.e.len); if (used.some((b) => Math.abs(wrap(a.h - b.h)) < 0.45 && Math.hypot(p.x - b.p.x, p.z - b.p.z) < 16)) continue; a.p = p; used.push(a); masts.push({ ...a, j: id, N: [...N], used }); }
  }
  // clears the ends of short links inside a junction, where turning cars must give way
  junctions.forEach((J) => { for (const n of J.nodes) for (const [i, d] of arrivals(n)) if (J.nodes.includes(startOf(i, d)) && !ctl.has(key(i, d))) ctl.set(key(i, d), { kind: CTL.GIVE, back: Math.min(setback(i, d), edges[i].len * 0.35), j: junctions.indexOf(J), phase: 9 }); });

  const poles = [], lostPoles = [];
  const hull = (N, x, z) => { if (N.length < 3) return false; const P = N.map((n) => nodes[n]).sort((a, b) => Math.atan2(a.x - x, a.z - z) - Math.atan2(b.x - x, b.z - z)); let gap = 0; for (let i = 0; i < P.length; i++) { const a = Math.atan2(P[i].x - x, P[i].z - z), b = Math.atan2(P[(i + 1) % P.length].x - x, P[(i + 1) % P.length].z - z); gap = Math.max(gap, (b - a + TAU) % TAU); } return gap < Math.PI; };
  for (const m of masts) {
    const { e, i, dir, p, h } = m, ux = Math.sin(h), uz = Math.cos(h), J = junctions[m.j]; let far = 0;
    for (const n of m.N) { const dx = nodes[n].x - p.x, dz = nodes[n].z - p.z, f = dx * ux + dz * uz, l = Math.abs(dz * ux - dx * uz); if (l > 26 || f < -4) continue; let hw = 0; for (const j of drive[n]) if (edges[j].cls <= 6 && Math.abs(Math.sin(h - outHead(j, edges[j].a === n ? 1 : -1))) > 0.5) hw = Math.max(hw, edges[j].hw); far = Math.max(far, f + hw); }
    const per = e.oneway ? e.lanes : e.split?.[dir > 0 ? 0 : 1] || Math.max(1, Math.floor(e.lanes / 2)), sh = e.oneway && e.hw > 5 ? 1.6 : 0.5, lw = e.cls >= 5 ? e.hw : ((e.hw - sh) * 2) / Math.max(1, e.lanes), lat = Array.from({ length: per }, (_, k) => (e.cls >= 5 && !e.oneway ? e.hw * 0.45 : e.cls >= 5 ? 0 : e.hw - sh - lw * (0.5 + k))), left = lat.at(-1);
    const o = { r: 0.2, h: 6.4, kind: 'pole', same: 1.5, y: heightAt(p.x, p.z) }, cand = []; for (let a = -4; a <= 14; a += 1) for (let q = 0; q <= 12; q += 0.75) cand.push([Math.abs(a - 1) * 0.9 + q, p.x + ux * (far + 1 + a) - uz * (e.hw + 1.2 + q), p.z + uz * (far + 1 + a) + ux * (e.hw + 1.2 + q)]);
    if (J.kind) cand.length = 0; // meters and mid-block crossings use a post at the stop line
    cand.sort((a, b) => a[0] - b[0]); const ok = cand.map((c) => c.slice(1)).filter(([x, z]) => !hull(m.N, x, z)); let s = search(ok, o);
    if (!s) s = beside(i, dir, e.len - m.back, { ...o, slide: 9, reach: 8, back: true }); if (!s) { lostPoles.push(m); continue; }
    const L = (s[1] - p.z) * ux - (s[0] - p.x) * uz, heads = lat.map((v) => L - v).filter((v) => v > 0.8 && v < 17), arm = clamp(L - left + 0.4, 2.2, 17); if (!heads.length) heads.push(arm - 0.4);
    const street = junctions[m.j].nodes.flatMap((n) => drive[n]).map((j) => edges[j]).filter((f) => f.cls >= 2 && f.cls <= 5 && f.name >= 0 && f.name !== e.name).sort((a, b) => a.cls - b.cls)[0];
    poles.push([dm(s[0]), dm(s[1]), h100(h), dm(arm), m.j, m.phase, heads.map(dm), street && !J.kind ? street.name : -1, i, dir]);
  }

  // ------------------------------------------------------------ stop and yield control
  const byPt = new Map(); edges.forEach((e, i) => { if (e.cls < 10) e.ll.forEach((k, j) => { if (!byPt.has(k)) byPt.set(k, []); byPt.get(k).push([i, j]); }); });
  const deg = (n) => drive[n].filter((j) => edges[j].cls <= 7).length, along = (e, j) => { let s = 0; for (let q = 1; q <= j; q++) s += Math.hypot(e.pts[q][0] - e.pts[q - 1][0], e.pts[q][1] - e.pts[q - 1][1]); return s; };
  /** Follow a street from a point to the junction it controls. Returns [edge, dir, distance before its end]. */
  function toJunction(i, dir, s) { let left = edges[i].len - s; for (let hop = 0; hop < 4; hop++) { const n = endOf(i, dir); if (deg(n) !== 2 || junctionOf.has(n)) return [i, dir, left, n]; const x = exits(n, 7).find(([j]) => j !== i); if (!x || edges[x[0]].len > 60) return [i, dir, left, n]; [i, dir] = x; left = null; } return null; }
  let atSignal = 0;
  const control = (i, dir, kind, back) => { const n = endOf(i, dir), k = key(i, dir); if (junctionOf.has(n)) { atSignal++; return false; } const old = ctl.get(k); if (old && old.kind <= kind && !(kind === CTL.ALLWAY)) return false; ctl.set(k, { kind, back: back === null || back === undefined || back > 22 || back < 1.5 ? setback(i, dir) : back }); return true; };
  const allWay = new Set(), minorOf = (n) => { const A = arrivals(n, 7), top = Math.min(...A.map(([j]) => edges[j].cls)), low = A.filter(([j]) => edges[j].cls > top); return low.length ? low : A.filter(([j, d]) => !drive[n].some((k) => k !== j && Math.abs(wrap(inHead(j, d) - outHead(k, edges[k].a === n ? 1 : -1))) < 0.6)); };
  const osmNodes = new Map(); for (const f of [...features, ...extra]) if (f.type === 'node' && f.tags) { const k = `${f.lat},${f.lon}`; osmNodes.set(k, { ...osmNodes.get(k), ...f.tags }); }
  for (const [k, t] of osmNodes) {
    const kind = t.highway === 'stop' || t.traffic_sign === 'stop' && byPt.has(k) ? CTL.STOP : t.highway === 'give_way' ? CTL.YIELD : -1; if (kind < 0 || !byPt.has(k)) continue;
    const [i, j] = byPt.get(k)[0], e = edges[i], n = j === 0 ? e.a : j === e.ll.length - 1 ? e.b : -1, hits = [];
    if (n >= 0 && deg(n) > 2) { if (t.stop === 'all') allWay.add(n); for (const [q, d] of minorOf(n)) hits.push([q, d, null, n]); }
    else {
      const s = along(e, j), way = /forward|both/.test(t.direction || t['stop:direction']) ? 1 : 0, bk = /backward|both/.test(t.direction || t['stop:direction']) ? 1 : 0, dirs = []; if (way) dirs.push(e.flip ? -1 : 1); if (bk) dirs.push(e.flip ? 1 : -1);
      if (!dirs.length) dirs.push(e.oneway || e.len - s < s ? 1 : -1); for (const d of dirs) { if (e.oneway && d < 0) continue; const r = toJunction(i, d, d > 0 ? s : e.len - s); if (r) { hits.push(r); if (t.stop === 'all') allWay.add(r[3]); } }
    }
    for (const [q, d, left] of hits) control(q, d, kind, left);
  }
  for (const n of allWay) if (!junctionOf.has(n)) for (const [i, d] of arrivals(n)) control(i, d, CTL.ALLWAY, ctl.get(key(i, d))?.back);
  const tagged = [...ctl.values()].filter((c) => c.kind > 0 && c.kind < 4).length, merges = [];
  nodes.forEach((_, n) => {
    if (junctionOf.has(n) || allWay.has(n) || drive[n].length < 3) return; const A = arrivals(n), E = drive[n].filter((j) => edges[j].cls <= 6); if (E.length < 3) return; const ring = E.some((j) => edges[j].round);
    // the main street is the straightest, most important pair of legs
    let main = null, bs = 1e9; for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) { const e = edges[E[a]], f = edges[E[b]], t = Math.PI - Math.abs(wrap(outHead(E[a], e.a === n ? 1 : -1) - outHead(E[b], f.a === n ? 1 : -1))), sc = t * 1.2 + e.cls + f.cls + (e.name === f.name ? 0 : 0.6); if (t < 0.8 && sc < bs) { bs = sc; main = [E[a], E[b], Math.max(e.cls, f.cls), outHead(E[a], e.a === n ? 1 : -1)]; } }
    for (const [i, d] of A) {
      const e = edges[i]; if (e.round || ctl.has(key(i, d))) continue; if (ring) { control(i, d, CTL.YIELD); continue; } if (!main || main[0] === i || main[1] === i) continue;
      const cls = main[2], turn = Math.abs(Math.sin(inHead(i, d) - main[3])), prev = startOf(i, d), median = e.len < 30 && drive[n].some((j) => edges[j].oneway && edges[j].name >= 0 && drive[prev].some((k) => k !== i && edges[k].name === edges[j].name));
      if (cls <= 1 && e.cls <= 1) { if (cls === 0 && e.cls === 1) merges.push([n, i, d]); control(i, d, CTL.GIVE, 2); }
      else if (e.cls === 1 || e.oneway && turn < 0.6) control(i, d, turn > 0.7 ? CTL.STOP : e.name >= 0 && edges[main[0]].name === e.name ? CTL.GIVE : CTL.YIELD);
      else if (median || turn < 0.4 || e.name >= 0 && e.name === edges[main[0]].name && e.name === edges[main[1]].name) control(i, d, CTL.GIVE);
      else if (e.cls <= 4 || e.cls === 5 && cls <= 4 || e.cls === 6 && cls <= 3 && e.len > 25) control(i, d, CTL.STOP);
      else control(i, d, CTL.GIVE);
    }
  });

  // ------------------------------------------------------------ signs
  const stops = [], yields = [], signs = [], blades = [], lost = {}; const miss = (k) => { lost[k] = (lost[k] || 0) + 1; };
  const post = { r: 0.05, h: 3, kind: 'sign', same: 5 };
  const put = (type, value, i, dir, s, o = {}) => { const e = edges[i], p = beside(i, dir, s, { ...post, own: true, out: e.cls <= 1 ? 2 : 1.25, ...o }); if (!p) { miss(type); return null; } signs.push([dm(p[0]), dm(p[1]), h100(headAt(i, dir, clamp(s, 0, e.len)) + (o.turn || 0)), type, value]); return p; };
  for (const [k, c] of ctl) if (c.kind >= 1 && c.kind <= 3) { const i = k >> 1, dir = k & 1 ? 1 : -1, e = edges[i], p = beside(i, dir, e.len - c.back, { ...post, same: 2.5, slide: 9, back: true }); if (!p) { miss(c.kind === 3 ? 'yield' : 'stop'); continue; } (c.kind === 3 ? yields : stops).push([dm(p[0]), dm(p[1]), h100(inHead(i, dir)), i, dir, c.kind === CTL.ALLWAY ? 1 : 0, dm(c.back)]); }

  // bus stops and mapped lamps keep their mapped position when it is clear, otherwise they move to the kerb
  const frame = (x, z, max) => { const [, s] = laneGap(x, z, heightAt(x, z), 6, max); if (!s) return null; const e = edges[s.e], t = segment(x, z, s)[1], a = e.d[s.k - 1], b = e.d[s.k], q = a[3] + (b[3] - a[3]) * t, dir = (x - s.ax) * (s.bz - s.az) - (z - s.az) * (s.bx - s.ax) > 0 ? -1 : 1; return { i: s.e, dir, s: dir > 0 ? q : e.len - q, x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, hw: e.hw }; };
  const settle = (x, z, o, max) => { if (spot(x, z, o, false)) return claim(x, z, o); const f = frame(x, z, 7); return f && beside(f.i, f.dir, f.s, o); };
  const face = (x, z, max) => { const f = frame(x, z, max); return f ? { a: Math.atan2(f.x - x, f.z - z), gap: Math.hypot(f.x - x, f.z - z) - f.hw, cls: edges[f.i].cls } : null; };
  const bus = [], lamps = []; let lampsMoved = 0;
  // the bench stands beside the post (see busShape), so its corners must be clear as well
  const bench = (x, z, y) => { const q = face(x, z, 6), a = q ? q.a : 0, c = Math.cos(a), n = Math.sin(a); for (const lx of [0.6, 1.4, 2.2]) for (const lz of [-0.25, -0.75]) { const X = x + c * lx + n * lz, Z = z - n * lx + c * lz; if (laneGap(X, Z, y, 1)[0] < 0.3 || inBuilding(X, Z, 0.15) || rails.at(X, Z).some((s) => segment(X, Z, s)[0] < 2.2) || points.at(X, Z).some((p) => p.kind === 'tree' && Math.hypot(p.x - X, p.z - Z) < p.r + 0.1)) return false; } return true; };
  for (const f of features) if (f.type === 'node' && f.tags?.highway === 'bus_stop') { const [x, z] = project(f.lat, f.lon); if (!inWorld(x, z)) continue; const p = settle(x, z, { r: 0.25, h: 3, kind: 'bus', out: 1.3, slide: 12, reach: 4, fits: bench }); if (!p) { miss('bus stop'); continue; } const q = face(...p, 6); bus.push([dm(p[0]), dm(p[1]), q ? h100(q.a) : 0]); }
  const lamp = (p) => {
    const q = face(...p, 7); if (q && q.gap < 9) { const tall = q.cls <= 1 ? 14 : q.cls <= 4 ? 12 : 10; lamps.push([dm(p[0]), dm(p[1]), h100(q.a), dm(clamp(q.gap + (q.cls <= 4 ? 1.4 : 0.9), 1.2, 4.2)), tall]); return; }
    let b = 1e9, a = 0; for (const s of feet.at(...p)) { const [d, t] = segment(...p, s); if (d < b) { b = d; a = Math.atan2(s.ax + (s.bx - s.ax) * t - p[0], s.az + (s.bz - s.az) * t - p[1]); } } lamps.push([dm(p[0]), dm(p[1]), h100(a), 12, 7]); // path light
  };
  const lampO = { r: 0.12, h: 9, kind: 'lamp', same: 4, out: 1.2, slide: 12, reach: 5 };
  for (const f of features) if (f.type === 'node' && f.tags?.highway === 'street_lamp') { const [x, z] = project(f.lat, f.lon); if (!inWorld(x, z)) continue; const ok = spot(x, z, { ...lampO, same: 1 }, false), p = settle(x, z, { ...lampO, same: 1 }); if (!p) { miss('mapped lamp'); continue; } if (!ok) lampsMoved++; lamp(p); }
  const mapped = lamps.length;

  // --- along each street, in the direction of travel
  const schools = []; for (const f of features) if (f.type === 'way' && f.tags?.amenity === 'school' && f.geometry) schools.push(f.geometry.map((p) => project(p.lat, p.lon))); for (const r of relations) if (r.tags?.amenity === 'school') for (const m of r.members) if (m.geometry && m.role !== 'inner') schools.push(m.geometry.map((p) => project(p.lat, p.lon)));
  const schoolGrid = new Grid(60); for (const r of schools) for (let k = 1; k < r.length; k++) { const s = { ax: r[k - 1][0], az: r[k - 1][1], bx: r[k][0], bz: r[k][1] }; schoolGrid.add(Math.min(s.ax, s.bx) - 60, Math.min(s.az, s.bz) - 60, Math.max(s.ax, s.bx) + 60, Math.max(s.az, s.bz) + 60, s); }
  const schoolNear = (x, z, r) => schoolGrid.at(x, z).some((s) => segment(x, z, s)[0] < r);
  const runs = [], seen = new Set(), walk = (i, dir) => { const parts = []; let len = 0, c = [i, dir]; while (c && !seen.has(key(...c))) { seen.add(key(...c)); parts.push([...c, len]); len += edges[c[0]].len; c = nextOf.get(key(...c)); } if (parts.length) runs.push({ parts, len }); };
  const directed = []; edges.forEach((e, i) => { if (e.cls <= 5 && !e.round) { directed.push([i, 1]); if (!e.oneway) directed.push([i, -1]); } }); for (const [i, d] of directed) if (!prevOf.has(key(i, d))) walk(i, d); for (const [i, d] of directed) walk(i, d);
  const zones = [], POSTED = new Set([15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
  for (const R of runs) {
    const locate = (S) => { let q = R.parts[0]; for (const p of R.parts) if (p[2] <= S) q = p; else break; return [q[0], q[1], clamp(S - q[2], 0, edges[q[0]].len)]; };
    // school zones: 20 mph when flashing, where the street runs along school grounds
    let inn = -1, out = 0; if (edges[R.parts[0][0]].cls >= 2 && R.len > 300) for (let S = 0; S <= R.len; S += 8) { const [i, d, s] = locate(S), p = at(i, d, s), n = !edges[i].bridge && schoolNear(p.x, p.z, 26); if (n) { if (inn < 0) inn = S; out = S; } if (inn >= 0 && (!n && S - out > 90 || S + 8 > R.len)) { if (out - inn > 60) zones.push([R, inn, out]); inn = -1; } }
    // posted limits: where the limit starts, then at intervals. Only limits that are really tagged.
    let last = -1e9, cur = 0; for (const [i, d, S0] of R.parts) { const e = edges[i]; if (e.guess || e.cls === 1 || !POSTED.has(e.mph)) continue; const gap = e.cls === 0 ? 1600 : e.cls <= 3 ? 800 : 700; if (e.mph !== cur || S0 + e.len / 2 - last > gap) { if (e.len < 24) continue; const s = Math.min(e.len - 8, e.mph === cur ? e.len / 2 : 32); if (e.cls === 5 && e.mph === 25 && R.len < 350) { cur = e.mph; continue; } if (put(SIGN.SPEED, e.mph, i, d, s, { slide: 24 })) { last = S0 + s; cur = e.mph; } } }
    // curves that need slowing for
    let prev = -1e9; const cls = edges[R.parts[0][0]].cls; if (cls >= 1 && cls <= 5 && R.len > 60) {
      const H = []; for (let S = 0; S <= R.len; S += 5) { const [i, d, s] = locate(S), p = at(i, d, s); H.push([p.x, p.z]); } const hd = H.map((p, k) => { const a = H[Math.max(0, k - 2)], b = H[Math.min(H.length - 1, k + 2)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); });
      for (let k = 3; k < hd.length - 3; k++) {
        const [i] = locate(k * 5), mph = edges[i].mph; if (edges[i].round || edges[i].cls === 5 && mph < 30) continue; const curv = (a) => Math.abs(wrap(hd[a + 3] - hd[a - 3])) / 30, lim = (g) => Math.sqrt(9.81 * 0.32 / Math.max(g, 1e-4)) * 2.237; if (lim(curv(k)) > mph - 9) continue;
        let q = k, tight = 0; while (q < hd.length - 3 && lim(curv(q)) <= mph - 5) tight = Math.max(tight, curv(q++)); const turn = wrap(hd[Math.min(hd.length - 1, q + 2)] - hd[Math.max(0, k - 3)]), stopHere = R.parts.some(([a, b, S]) => ctl.get(key(a, b))?.kind < 3 && S + edges[a].len > k * 5 - 15 && S + edges[a].len < q * 5 + 15), adv = clamp(Math.floor(lim(tight) / 5) * 5, 10, 45);
        if (Math.abs(turn) > 0.45 && !stopHere && k * 5 - prev > 110) { const S = Math.max(4, k * 5 - 60); if (k * 5 - S > 20) { const [a, b, s] = locate(S); put(turn > 0 ? SIGN.CURVE_L : SIGN.CURVE_R, adv, a, b, s, { slide: 12 }); } } prev = q * 5; k = q + 1;
      }
    }
  }
  for (const [R, a, b] of zones) { const locate = (S) => { let q = R.parts[0]; for (const p of R.parts) if (p[2] <= S) q = p; else break; return [q[0], q[1], clamp(S - q[2], 0, edges[q[0]].len)]; }; for (const [S, t] of [[Math.max(3, a - 25), SIGN.SCHOOL_ZONE], [Math.min(R.len - 3, b + 20), SIGN.END_SCHOOL]]) { const [i, d, s] = locate(S); put(t, 20, i, d, s, { slide: 20 }); } }

  // --- ahead of junctions
  for (const [k, c] of ctl) if (c.kind <= 2) { const i = k >> 1, dir = k & 1 ? 1 : -1, e = edges[i]; if (e.cls > 5 || c.kind === 0 && (junctions[c.j].kind === 1 || e.mph < 35) || c.kind > 0 && e.mph < 30) continue; const u = upstream(i, dir, c.back + (e.mph >= 45 ? 150 : e.mph >= 35 ? 105 : 70), 60); if (u && !edges[u[0]].bridge) put(c.kind ? SIGN.STOP_AHEAD : SIGN.SIGNAL_AHEAD, 0, ...u, { slide: 20 }); }
  for (const [n, ri] of merges) { const m = arrivals(n, 0).sort((a, b) => Math.abs(wrap(inHead(...a) - inHead(ri, 1))) - Math.abs(wrap(inHead(...b) - inHead(ri, 1))))[0]; if (!m) continue; const u = upstream(...m, 170, 80); if (u) put(SIGN.MERGE, 0, ...u, { slide: 50, reach: 6 }); }
  // wrong-way protection on exit ramps that end at a street
  edges.forEach((e, i) => { if (e.cls !== 1 || !e.oneway || e.len < 25 || !drive[e.b].some((j) => edges[j].cls >= 2 && edges[j].cls <= 5 && Math.abs(Math.sin(inHead(i, 1) - outHead(j, edges[j].a === e.b ? 1 : -1))) > 0.6)) return; const b = ctl.get(key(i, 1))?.back ?? setback(i, 1); const o = (s) => { const h = headAt(i, -1, clamp(s, 0, e.len)); return { slide: 12, fits: (x, z) => !facesLegal(x, z, h) }; }; for (const side of [1, -1]) put(SIGN.NO_ENTRY, 0, i, -1, b + 5, { ...o(b + 5), side, slide: 9 }); const w = Math.min(e.len - 6, b + 45); if (w > b + 20) put(SIGN.WRONG_WAY, 0, i, -1, w, o(w)) || put(SIGN.WRONG_WAY, 0, i, -1, w, { ...o(w), side: -1 }); });
  // ONE WAY, facing drivers who reach a one-way street
  const across = (i, dir, type) => { const e = edges[i], h = inHead(i, dir), p = at(i, dir, e.len), n = endOf(i, dir), ux = Math.sin(h), uz = Math.cos(h); let hw = 2; for (const j of drive[n]) if (Math.abs(Math.sin(h - outHead(j, edges[j].a === n ? 1 : -1))) > 0.6) hw = Math.max(hw, edges[j].hw); const c = []; for (let a = 0; a <= 5; a += 1) for (const q of [e.hw * 0.4, -e.hw * 0.4, e.hw + 1, -e.hw - 1, e.hw + 3, -e.hw - 3]) c.push([p.x + ux * (hw + 1.2 + a) - uz * q, p.z + uz * (hw + 1.2 + a) + ux * q]); const s = search(c, { ...post, same: 3, y: heightAt(p.x, p.z) }); if (!s) { miss(type); return; } signs.push([dm(s[0]), dm(s[1]), h100(h), type, 0]); };
  nodes.forEach((_, n) => { const O = exits(n, 5).filter(([j]) => edges[j].oneway && edges[j].cls >= 2 && !edges[j].round); if (!O.length || drive[n].some((j) => edges[j].round)) return; for (const [i, d] of arrivals(n, 5)) { if (edges[i].round || edges[i].cls === 1) continue; const h = inHead(i, d), o = O.find(([j, q]) => j !== i && edges[j].name !== edges[i].name && Math.abs(Math.sin(outHead(j, q) - h)) > 0.75); if (o) across(i, d, wrap(outHead(...o) - h) > 0 ? SIGN.ONEWAY_L : SIGN.ONEWAY_R); } });
  // turn restrictions from OSM relations
  const wayEdges = new Map(); edges.forEach((e, i) => { if (e.cls <= 5) (wayEdges.get(e.id) || wayEdges.set(e.id, []).get(e.id)).push(i); }); const banned = new Set();
  for (const r of extra) if (r.type === 'relation' && /^no_(left|right)_turn$/.test(r.tags?.restriction || '')) { const from = r.members.find((m) => m.role === 'from'), via = r.members.find((m) => m.role === 'via' && m.type === 'node'); if (!from || !via) continue; const n = nodes.findIndex((q) => q.key === `${via.lat},${via.lon}`), a = n >= 0 && arrivals(n, 5).find(([j]) => wayEdges.get(from.ref)?.includes(j)); if (!a) continue; const t = /left/.test(r.tags.restriction) ? SIGN.NO_LEFT : SIGN.NO_RIGHT, k = `${key(...a)},${t}`; if (banned.has(k)) continue; banned.add(k); const e = edges[a[0]]; put(t, 0, ...a, Math.max(1, e.len - (ctl.get(key(...a))?.back ?? setback(...a)) - 3), { slide: 10, same: 2 }); }
  // crosswalks where drivers have no signal or stop sign
  const crossed = []; edges.forEach((e, i) => {
    if (e.cls < 2 || e.cls > 5 || e.bridge || e.round) return; for (const dir of e.oneway ? [1] : [1, -1]) {
      const c = ctl.get(key(i, dir)), end = c && c.kind < 4 ? e.len - 16 : e.len; for (let s = 0; s < end; s += 12) { const z = zebraOn(i, dir, s, Math.min(end, s + 12)); if (z === null) continue; const p = at(i, dir, z), school = schoolNear(p.x, p.z, 110); if (!school && e.cls === 5 || crossed.some((q) => q[2] === dir && Math.hypot(q[0] - p.x, q[1] - p.z) < 14)) continue; const from = ctl.get(key(i, -dir)); if (from && from.kind < 3 && z < from.back + 4) continue; crossed.push([p.x, p.z, dir]); put(school ? SIGN.SCHOOL_CROSSING : SIGN.PED, 0, i, dir, z - 2.2, { slide: 4, back: true }); }
    } });
  // speed humps
  for (const [k, t] of osmNodes) if (/^(hump|table|cushion)$/.test(t.traffic_calming) && byPt.has(k)) { const [i, j] = byPt.get(k)[0], e = edges[i]; if (e.cls > 5) continue; const s = along(e, j); for (const d of e.oneway ? [1] : [1, -1]) put(SIGN.HUMP, 0, i, d, Math.max(1, (d > 0 ? s : e.len - s) - 25), { slide: 10 }); }

  // --- street name blades: on the stop sign if there is one, otherwise on their own post
  const corner = new Map(); for (const s of stops) { const n = endOf(s[3], s[4]); if (!corner.has(n)) corner.set(n, s); } const named = new Grid(60), pairs = [];
  nodes.forEach((q, n) => {
    if (junctionOf.has(n)) return; const S = new Map(); for (const j of drive[n]) { const e = edges[j]; if (e.cls >= 2 && e.cls <= 5 && e.name >= 0 && !e.round && !S.has(e.name)) S.set(e.name, outHead(j, e.a === n ? 1 : -1)); } if (S.size < 2) return; const [A, B] = [...S], tag = `${Math.min(A[0], B[0])},${Math.max(A[0], B[0])}`; if (Math.abs(Math.sin(A[1] - B[1])) < 0.3 || named.at(q.x, q.z).includes(tag) || !inWorld(q.x, q.z)) return; pairs.push([n, A, B]); named.add(q.x - 45, q.z - 45, q.x + 45, q.z + 45, tag);
  });
  for (const [n, A, B] of pairs) { const q = nodes[n], s = corner.get(n); let p = s && [s[0] / 10, s[1] / 10]; if (!p) { const hw = Math.max(...drive[n].map((j) => edges[j].hw)), c = []; for (let r = hw + 1.4; r < hw + 9; r += 0.8) for (let a = 0; a < 16; a++) c.push([q.x + Math.sin(a * 0.3927 + A[1] + 0.785) * r, q.z + Math.cos(a * 0.3927 + A[1] + 0.785) * r]); p = search(c, { ...post, same: 2, y: heightAt(q.x, q.z) }); } if (!p) { miss('blade'); continue; } blades.push([dm(p[0]), dm(p[1]), h100(A[1]), A[0], h100(B[1]), B[0], s ? 0 : 1, s ? stops.indexOf(s) : -1]); }

  // --- lamps between the mapped ones. Divided roads are lit from their outer edge, never the median.
  const lit = new Grid(40), crowded = (x, z) => lit.at(x, z).some((q) => Math.hypot(q[0] - x, q[1] - z) < 24), light = (x, z) => lit.add(x - 24, z - 24, x + 24, z + 24, [x, z]); for (const l of lamps) if (l[4] >= 10) light(l[0] / 10, l[1] / 10);
  const lampGrid = new Set(lamps.map((l) => `${Math.round(l[0] / 400)},${Math.round(l[1] / 400)}`));
  edges.forEach((e, i) => { if (e.cls > 5 || e.bridge) return; const gap = e.cls <= 1 ? 70 : e.cls <= 4 ? 48 : 75; let side = 1; for (let s = gap / 2; s < e.len; s += gap) { const a = at(i, 1, s), w = (e.hw + 1.2) * side, k = `${Math.round((a.x - a.uz * w) / 40)},${Math.round((a.z + a.ux * w) / 40)}`; if (lampGrid.has(k) || crowded(a.x - a.uz * w, a.z + a.ux * w)) { side = -side; continue; } const p = beside(i, 1, s, { ...lampO, out: e.cls <= 1 ? 2 : 1.2, side: e.oneway && e.cls <= 4 ? 1 : side }); side = -side; if (!p) { miss('lamp'); continue; } lampGrid.add(k); light(...p); lamp(p); } });

  const kinds = Object.fromEntries(Object.entries(SIGN).map(([k, v]) => [k, signs.filter((s) => s[3] === v).length]).filter((q) => q[1]));
  log('signals', junctions.length, 'junctions', poles.length, 'masts', lostPoles.length, 'without room | tagged stop/yield approaches', tagged, 'of', [...ctl.values()].filter((c) => c.kind > 0 && c.kind < 4).length, '| ignored at signals', atSignal);
  log('signs', JSON.stringify(kinds), 'stops', stops.length, 'all-way', stops.filter((s) => s[5]).length, 'yields', yields.length, 'blades', blades.length);
  log('lamps', mapped, 'mapped', lampsMoved, 'moved +', lamps.length - mapped, 'generated | bus', bus.length, '| cars removed from lanes', towed, '| no room', JSON.stringify(lost));
  const control2 = [...ctl].map(([k, c]) => [k >> 1, k & 1 ? 1 : -1, c.kind, dm(c.back), c.j ?? -1, c.phase ?? 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  /** Is a bridge deck close overhead, within `r` metres and `h` metres above y? */
  const deckNear = (x, z, y, r, h) => { for (let a = -r; a <= r; a += r / 2) for (let b = -r; b <= r; b += r / 2) for (const s of lanes.at(x + a, z + b)) if (s.deck && segment(x, z, s)[0] < s.hw + r * 0.5) { const [, t] = segment(x, z, s), k = s.ha + (s.hb - s.ha) * t; if (k > y + 2 && k < y + h + 3) return true; } return false; };
  const guides = planGuides({ edges, nodes, junctions: extra.filter((f) => f.tags?.highway === 'motorway_junction'), project, inWorld, log, tools: { at, headAt, beside, laneGap, spot, claim, search, arrivals, exits, outHead, prevOf, key, endOf, deckNear, heightAt } });
  return { lamps, stops, yields, signs, blades, bus, poles, guides, control: control2, junctions: junctions.map((J) => [dm(J.x), dm(J.z), J.kind, J.green, J.yellow, J.red, J.offset, J.axes, J.nodes]) };
}
