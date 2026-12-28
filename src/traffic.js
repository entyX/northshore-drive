import * as THREE from 'three';
import { terrain } from './data.js';
import { TRAFFIC, crowdOf, pickTraffic, pickVolt } from './crowd.js';
import { signalPole, signalArm, signalHead } from './shapes.js';
import { furnitureOf } from './furniture.js';
import { lanesIn } from './lanes.js';
import { propMaterial } from './materials.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const COLORS = ['#d9dadb', '#1d2023', '#7c858b', '#8c1d1b', '#24416e', '#bfc3c4', '#3c4a3f', '#a58a5a', '#e9e7e0', '#4a5560'].map((c) => new THREE.Color(c));
export const paintFor = (i) => COLORS[i % COLORS.length];

/** Kinds of junction control. GIVE is a give-way without a sign, such as a side street or a merge. */
export const CTL = { SIGNAL: 0, STOP: 1, ALLWAY: 2, YIELD: 3, GIVE: 4 };

/** Do two boxes overlap? Each is [x, z, heading] with half its length and half its width. */
function touch(a, al, aw, b, bl, bw) {
  const dx = b[0] - a[0], dz = b[1] - a[1], as = Math.sin(a[2]), ac = Math.cos(a[2]), bs = Math.sin(b[2]), bc = Math.cos(b[2]), c = Math.abs(as * bs + ac * bc), s = Math.abs(as * bc - ac * bs);
  return Math.abs(dx * as + dz * ac) < al + bl * c + bw * s && Math.abs(dx * ac - dz * as) < aw + bl * s + bw * c && Math.abs(dx * bs + dz * bc) < bl + al * c + aw * s && Math.abs(dx * bc - dz * bs) < bw + al * s + aw * c;
}

const chord = (f, b) => [(f[0] + b[0]) / 2, (f[1] + b[1]) / 2, Math.atan2(f[0] - b[0], f[1] - b[1])];

/** Road graph helpers: routing, nearest road, signals. */
export class Roads {
  constructor(w) {
    this.w = w; this.out = w.nodes.map(() => []); this.grid = new Map(); this.len = new Float32Array(w.edges.length);
    w.edges.forEach((e, i) => { if (e[2] >= 10) return; const p = e[9]; let l = 0; for (let k = 2; k < p.length; k += 2) { l += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10; for (const key of new Set([`${Math.floor(p[k] / 1000)},${Math.floor(p[k + 1] / 1000)}`, `${Math.floor(p[k - 2] / 1000)},${Math.floor(p[k - 1] / 1000)}`, `${Math.floor((p[k] + p[k - 2]) / 2000)},${Math.floor((p[k + 1] + p[k - 1]) / 2000)}`])) (this.grid.get(key) || this.grid.set(key, []).get(key)).push([i, k]); }
      this.len[i] = l; this.out[e[0]].push([i, 1, e[1]]); if (!e[5]) this.out[e[1]].push([i, -1, e[0]]); });
    // one controller per real junction, compiled into the map
    this.junctions = w.junctions.map((j, id) => { const green = j[3].map((g) => g / 10), yellow = j[4] / 10, red = j[5] / 10; return { id, x: j[0], z: j[1], kind: j[2], green, yellow, red, offset: j[6] / 10, axes: j[7].map((a) => a / 100), nodes: j[8], cycle: green.reduce((a, g) => a + g + yellow + red, 0) }; });
    this.sig = new Map(); for (const j of this.junctions) for (const n of j.nodes) this.sig.set(n, j);
    this.ctl = new Map(); for (const [e, d, kind, back, j, phase] of w.control) this.ctl.set(e * 2 + (d > 0 ? 1 : 0), { kind, back: back / 10, j, phase });
  }
  /** What governs the end of an edge: { kind, back, j, phase } with CTL kinds, or undefined. */
  control(edge, dir) { return this.ctl.get(edge * 2 + (dir > 0 ? 1 : 0)); }
  /** 2 green, 1 yellow, 0 red for one phase of a junction. */
  phase(id, phase, t) { const j = this.junctions[id]; if (j.kind === 1) return 2; let c = (t + j.offset) % j.cycle; for (let k = 0; k < j.green.length; k++) { const g = j.green[k]; if (c < g) return k === phase ? 2 : 0; c -= g; if (c < j.yellow) return k === phase ? 1 : 0; c -= j.yellow; if (c < j.red) return 0; c -= j.red; } return 0; }
  /** Signal shown at a node to someone travelling along `heading`. */
  light(n, heading, t) { const j = this.sig.get(n); if (!j) return 2; let b = 0, bd = -1; j.axes.forEach((a, k) => { const c = Math.abs(Math.cos(heading - a)); if (c > bd) { bd = c; b = k; } }); return this.phase(j.id, b, t); }
  nearest(x, z, max = 9, r = 1, y) {
    let best = null, bd = 1e9; const cx = Math.floor(x / 100), cz = Math.floor(z / 100);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const [i, k] of this.grid.get(`${cx + a},${cz + b}`) || []) { const e = this.w.edges[i]; if (e[2] > max) continue; const p = e[9], ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l2 = dx * dx + dz * dz; if (!l2) continue; const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), px = ax + dx * t, pz = az + dz * t; let d = Math.hypot(x - px, z - pz); if (y !== undefined && e[10]) d += Math.abs(e[10][k / 2 - 1] / 100 - y) * 3; if (d < bd) { bd = d; best = { e: i, k, x: px, z: pz, d, h: Math.atan2(dx, dz) }; } }
    return best;
  }
  route(from, to) { // A* on travel time; returns [x,z,...] in metres
    const w = this.w, S = this.nearest(from.x, from.z, 7, 4), T = this.nearest(to.x, to.z, 7, 5); if (!S || !T) return null;
    const cost = new Map(), prev = new Map(), heap = [], tx = T.x * 10, tz = T.z * 10, push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
    const H = (n) => Math.hypot(w.nodes[n][0] - tx, w.nodes[n][1] - tz) / 10 / 29, se = w.edges[S.e], te = w.edges[T.e], goals = new Set([te[0], te[1]]);
    if (S.e === T.e) return { pts: [from.x, from.z, S.x, S.z, T.x, T.z], len: Math.hypot(S.x - T.x, S.z - T.z), time: 5 };
    for (const n of se[5] ? [se[1]] : [se[0], se[1]]) { const c = Math.hypot(w.nodes[n][0] / 10 - S.x, w.nodes[n][1] / 10 - S.z) / 12; cost.set(n, c); push(n, c + H(n)); }
    let end = -1; const done = new Set(); while (heap.length) { const [, n] = pop(); if (done.has(n)) continue; done.add(n); if (goals.has(n) && (!te[5] || n === te[0])) { end = n; break; } for (const [i, dir, m] of this.out[n]) { const e = w.edges[i], c = cost.get(n) + this.len[i] / (e[7] * 0.447 * (e[2] === 7 ? 0.5 : 0.85)) + (w.nodes[m][2] ? 6 : 0.6); if (c < (cost.get(m) ?? 1e9)) { cost.set(m, c); prev.set(m, [n, i, dir]); push(m, c + H(m)); } } }
    if (end < 0) return null; const chain = []; let len = 0; for (let n = end; prev.has(n);) { const [p, i, d] = prev.get(n); chain.push([i, d]); len += this.len[i]; n = p; }
    const pts = [S.x, S.z]; for (const [i, d] of chain.reverse()) { const p = w.edges[i][9], n = p.length / 2; for (let k = 0; k < n; k++) { const q = d > 0 ? k : n - 1 - k; pts.push(p[2 * q] / 10, p[2 * q + 1] / 10); } } pts.push(T.x, T.z); return { pts, len, time: cost.get(end) };
  }
}

/**
 * A lane with its corners rounded, so cars curve through bends instead of turning on the spot. Each point is
 * [x, z, metres along, how fast a careful driver takes it].
 */
function rounded(P) {
  const o = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), t = Math.abs(wrap(Math.atan2(v[0], v[1]) - Math.atan2(u[0], u[1]))); if (!lu || !lv) continue; if (t < 0.012) { o.push(b); continue; }
    const cut = Math.min(lu * 0.48, lv * 0.48, 1.2 / Math.tan(t / 4)), n = Math.max(2, Math.ceil(Math.min(t / 0.05, cut * 1.3))); for (let k = 0; k <= n; k++) { const q = k / n, g = (1 - q) * (1 - q), h = 2 * q * (1 - q), j = q * q; o.push([g * (b[0] - (u[0] / lu) * cut) + h * b[0] + j * (b[0] + (v[0] / lv) * cut), g * (b[1] - (u[1] / lu) * cut) + h * b[1] + j * (b[1] + (v[1] / lv) * cut)]); } } // the cut never strays more than about 60 cm from the drawn corner
  o.push(P[P.length - 1]); const L = [[o[0][0], o[0][1], 0, 99]]; for (let i = 1; i < o.length; i++) { const d = Math.hypot(o[i][0] - L[L.length - 1][0], o[i][1] - L[L.length - 1][1]); if (d > 0.05 || i === o.length - 1) L.push([o[i][0], o[i][1], L[L.length - 1][2] + d, 99]); }
  const H = L.slice(1).map((p, i) => Math.atan2(p[0] - L[i][0], p[1] - L[i][1])); // the bend is measured over about 12 m, so one kink in the map does not make anyone brake
  for (let i = 1; i < L.length - 1; i++) { let a = i - 1, b = i; while (a > 0 && L[i][2] - L[a][2] < 6) a--; while (b < H.length - 1 && L[b + 1][2] - L[i][2] < 6) b++; const t = Math.abs(wrap(H[b] - H[a])), l = Math.max(8, (L[b + 1][2] + L[b][2] - L[a + 1][2] - L[a][2]) / 2); if (t > 0.02) L[i][3] = Math.max(4, Math.sqrt((2.6 * l) / t)); } return L;
}

/** Metres along lane `L` of the point closest to a car, looking near `s`. */
function beside(L, x, z, s) { let best = [1e9, s]; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (b[2] < s - 40 || a[2] > s + 40) continue; const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < best[0]) best = [d, a[2] + (b[2] - a[2]) * t]; } return best[1]; }
/** A point moved `x` metres to the right of the way it faces. */
const aside = (p, x) => (x ? [p[0] - Math.cos(p[2]) * x, p[1] + Math.sin(p[2]) * x, p[2]] : p);

/** How far before and behind its middle a car follows the lane: that rounds corners the map draws sharply. */
const RIGS = TRAFFIC.map((c, i) => (/^rig/.test(c.type) ? i : -1)).filter((i) => i >= 0);
const rest = (hl) => hl * (hl < 3.2 ? 0.95 : 0.6);

export class Traffic {
  constructor(w, roads, ground, scene) {
    this.w = w; this.roads = roads; this.ground = ground; this.list = []; this.ghosts = []; this.mates = []; this.steps = 0; this.max = 24; this.t = 0; this.on = true;
    this.kinds = TRAFFIC.map((spec) => ({ m: crowdOf(scene).ledger(spec), spec })); // drawn by crowd.js together with the parked cars
    const dot = (r) => new THREE.CircleGeometry(r, 10); this.lights = new THREE.InstancedMesh(dot(0.09), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), 400); this.lights.frustumCulled = false; scene.add(this.lights);
    const P = propMaterial(), many = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; scene.add(o); return o; }; this.poles = many(signalPole(), P, 160); this.arms = many(signalArm(), P, 160); this.hoods = many(signalHead(), P, 640); this.poles.castShadow = this.arms.castShadow = this.hoods.castShadow = true;
    this.bulbs = many(dot(0.135), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), 1920);
    this.masts = w.poles.map((p, id) => ({ id, x: p[0] / 10, z: p[1] / 10, h: p[2] / 100, arm: p[3] / 10, j: p[4], phase: p[5], heads: p[6].map((v) => v / 10) })); this.seen = null; this.shown = []; this.furniture = furnitureOf(w); this.furniture.on(() => { this.seen = null; }); this.id = 0;
    this.d = new THREE.Object3D(); this.c = new THREE.Color(); this.player = null; this.eye = null; this.obstacles = []; this.sirens = []; this.still = []; this.kinds[0].m.onBeforeRender = (_, __, cam) => { if (cam.isPerspectiveCamera) this.eye = cam; };
    this.deg = new Uint8Array(w.nodes.length); this.all = new Uint8Array(w.nodes.length); for (const e of w.edges) if (e[2] < 7) { this.all[e[0]]++; this.all[e[1]]++; } for (const e of w.edges) if (e[2] < 6) { this.deg[e[0]]++; this.deg[e[1]]++; } this.into = w.nodes.map(() => []); w.edges.forEach((e, i) => { if (e[2] < 6) { this.into[e[1]].push(i); if (e[0] !== e[1]) this.into[e[0]].push(i); } }); this.ring = new Map(); w.edges.forEach((e, i) => { if (!(e[8] & 16) || this.ring.has(i)) return; const R = { len: 0, most: 1 }, q = [i]; while (q.length) { const k = q.pop(); if (this.ring.has(k)) continue; this.ring.set(k, R); R.len += roads.len[k]; for (const n of [w.edges[k][0], w.edges[k][1]]) for (const j of this.into[n]) if (w.edges[j][8] & 16) q.push(j); } R.most = Math.max(1, Math.floor(R.len / 22)); }); this.movesAt = new Map(); this.tapers = new Map(); this.exits = new Map(); this.shyAt = new Map(); this.flows = new Map((w.merges || []).filter((m) => m[4]).map((m) => [m[0], m])); this.zoneAt = new Map(); this.sides = new Map(); this.owns = new Map(); this.hards = new Map(); // streets meeting at each node
  }
  lane(ei, dir, li) { // offset polyline for one lane
    const e = this.w.edges[ei], p = e[9], n = p.length / 2, hw = e[6] / 10, lanes = Math.max(1, e[4]), per = this.per(ei, dir), sh = e[5] && hw > 5 ? 1.6 : 0.5, lw = e[2] >= 5 ? hw : ((hw - sh) * 2) / lanes, off = e[5] ? hw - sh - lw * (0.5 + Math.min(li, per - 1)) : e[2] >= 5 ? hw * 0.45 : hw - sh - lw * (0.5 + Math.min(li, per - 1)), o = []; let s = 0;
    for (let k = 0; k < n; k++) { const q = dir > 0 ? k : n - 1 - k, a = dir > 0 ? Math.max(0, q - 1) : Math.min(n - 1, q + 1), b = dir > 0 ? Math.min(n - 1, q + 1) : Math.max(0, q - 1), dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1, x = p[2 * q] / 10 - (dz / l) * off, z = p[2 * q + 1] / 10 + (dx / l) * off; if (o.length) s += Math.hypot(x - o[o.length - 1][0], z - o[o.length - 1][1]); o.push([x, z, s]); } return rounded(o);
  }
  /** A semi with its trailer: those stay on the freeway, since they are too long for the corners in town. */
  rig(c) { return RIGS.includes(c.kind); }
  spawn(px, pz, any) {
    for (let t = 0; t < 12; t++) { const a = Math.random() * TAU, r = any ? 40 + Math.random() * 300 : 210 + Math.random() * 150, n = this.roads.nearest(px + Math.sin(a) * r, pz + Math.cos(a) * r, 5, 0); if (!n) continue; const e = this.w.edges[n.e]; if (e[2] === 5 && Math.random() < 0.6 || this.roads.len[n.e] < 14) continue; const dir = e[5] || Math.random() < 0.5 ? 1 : -1; if (this.ends(n.e, dir)) continue; const li = Math.min(Math.floor(Math.random() * 3), this.per(n.e, dir) - 1, this.taper(n.e, dir)), L = this.lane(n.e, dir, li), s = L[L.length - 1][2] * (0.15 + Math.random() * 0.5), q = this.at(L, s); if (Math.hypot(q[0] - px, q[1] - pz) < 38 || this.foci?.some((f) => Math.hypot(q[0] - f.x, q[1] - f.z) < 60) || this.list.some((c) => Math.hypot(c.x - q[0], c.z - q[1]) < (c.hl > 3.2 ? 19 : 13)) || this.still.some((o) => Math.hypot(o.x - q[0], o.z - q[1]) < 45)) continue;
      const volt = pickVolt(Math.random(), q[0], q[1], 0.32), big = e[2] === 0 && Math.random() < 0.08 && this.list.filter((q) => this.rig(q)).length < 5, kind = big ? RIGS[Math.floor(Math.random() * RIGS.length)] : volt ? TRAFFIC.indexOf(volt) : pickTraffic(Math.random(), e[2] === 5 || this.list.some((q) => q.hl > 5 && !this.rig(q))); // buses keep to the through roads, one at a time: two that meet on a narrow street can block it
      if (this.kinds[kind].spec.L > 6.4 && this.list.some((c) => Math.hypot(c.x - q[0], c.z - q[1]) < 25)) continue; // room for its length
      this.enter(n.e, dir, li, L, s, kind); return; }
  }
  /** Puts a car on a lane, `s` metres along. */
  enter(ei, dir, li, L, s, kind) {
      const e = this.w.edges[ei], q = this.at(L, s), c = { id: ++this.id, kind, legs: [], like: Math.floor(Math.random() * 3), arc: null, blk: null, past: null, yields: null, nudge: 0, aim: null, detour: null, pull: 0, pulled: 0, squeeze: 0, rev: 0, calm: 0, hl: this.kinds[kind].spec.L / 2, hw: this.kinds[kind].spec.W / 2, col: Math.floor(Math.random() * 97), e: ei, dir, li, L, s, v: e[7] * 0.3, x: q[0], z: q[1], h: q[2], y: 0, mood: 0.85 + Math.random() * 0.25, stun: 0, kx: 0, kz: 0, wait: 0, brake: false }; const hy = e[10]; c.y = hy ? hy[Math.floor(hy.length / 2)] / 100 : terrain(this.w, c.x, c.z); const g = this.leg(ei, dir, li, c); c.legs.push(g); if (this.choose(c, g)) c.v = Math.min(c.v, Math.sqrt(5 * Math.max(0, this.line(g) - s - c.hl))); this.list.push(c); return c;
  }
  /** Takes over a car that a friend's game was driving: onto the lane it is in, at the speed it has. False where no lane is close. */
  adopt(o) {
    const n = this.roads.nearest(o.x, o.z, 5, 0, o.y); if (!n || this.kinds[o.kind]?.spec !== (o.police ? this.kinds[o.kind]?.spec : o.spec)) return false; const e = this.w.edges[n.e], dir = e[5] || Math.cos(n.h - o.h) >= 0 ? 1 : -1; if (this.ends(n.e, dir) || this.roads.len[n.e] < 6) return false; let best = null, bd = 3.5;
    for (let li = 0; li < this.per(n.e, dir); li++) { const L = this.lane(n.e, dir, li); for (let i = 1; i < L.length; i++) { const a = L[i - 1], dx = L[i][0] - a[0], dz = L[i][1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((o.x - a[0]) * dx + (o.z - a[1]) * dz) / l, 0, 1), d = Math.hypot(o.x - a[0] - dx * t, o.z - a[1] - dz * t); if (d < bd) { bd = d; best = [li, L, a[2] + (L[i][2] - a[2]) * t]; } } }
    if (!best || best[1].at(-1)[2] - best[2] < 1.5) return false; const c = this.enter(n.e, dir, best[0], best[1], best[2], o.kind); Object.assign(c, { v: Math.max(0, o.v), col: o.col, police: o.police || undefined, y: o.y }); return c;
  }
  at(L, s) { let i = 1; while (i < L.length - 1 && L[i][2] < s) i++; const a = L[i - 1], b = L[i], t = (s - a[2]) / (b[2] - a[2] || 1), h = Math.atan2(b[0] - a[0], b[1] - a[1]), c = t < 0.5 ? L[i - 2] : L[i + 1], q = Math.min(t, 1 - t); let turn = 0; if (c && t > 0 && t < 1) { turn = wrap((t < 0.5 ? Math.atan2(a[0] - c[0], a[1] - c[1]) : Math.atan2(c[0] - b[0], c[1] - b[1])) - h); turn = Math.abs(turn) < 0.3 ? turn * (0.5 - q) : 0; } return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h + turn]; }
  /** The fastest a car should go now for the bends in the next `far` metres of a lane, from `s` on, that start `base` metres ahead. */
  bends(L, s, base, far) { let v = 99; for (let i = 1; i < L.length - 1; i++) { const d = L[i][2] - s; if (d < -3.5) continue; if (base + d > far) break; if (L[i][3] < 60) v = Math.min(v, Math.sqrt(L[i][3] * L[i][3] + 4 * Math.max(0, base + d))); } return v; }
  /** A stretch of lane to drive: entered `in` metres from its start, left `cut` metres before its end along `arc`. `ok` means the way through its junction is reserved. */
  leg(e, dir, li, c, plain) { if (!plain) li = Math.min(li, this.taper(e, dir)); const E = this.w.edges[e], L = this.lane(e, dir, li), S = this.kinds[c.kind].spec; return { e, dir, li: Math.min(li, this.per(e, dir) - 1), L, len: L[L.length - 1][2], n: dir > 0 ? E[1] : E[0], ctl: this.roads.control(e, dir), y: E[10] ? E[10][dir > 0 ? E[10].length - 1 : 0] / 100 : terrain(this.w, L[L.length - 1][0], L[L.length - 1][1]), in: 0, cut: 0, arc: null, turn: 0, side: 0, ok: false, tied: false, halt: 0, since: 0, hl: S.L / 2, hw: S.W / 2, sweep: null, meet: null, far: 0, slide: 0 }; }
  /** Lanes in one direction of a street. */
  per(ei, dir) { return lanesIn(this.w, ei, dir); }
  /** The innermost lane worth using: where a street continues with fewer lanes, drivers have already moved over. */
  taper(e, dir) { const k = e * 2 + (dir > 0 ? 1 : 0); let v = this.tapers.get(k); if (v === undefined) { this.tapers.set(k, 9); const E = this.w.edges[e], out = this.roads.out[dir > 0 ? E[1] : E[0]].filter(([i, d]) => i !== e && this.w.edges[i][2] < 6 && Math.abs(this.turnInto(e, dir, i)) < 2.4 && !this.back(e, dir, i, d)); const link = out.filter(([i]) => this.roads.len[i] < 32 && Math.abs(this.turnInto(e, dir, i)) < 0.4 && this.per(e, dir) > 1); /* the short way across a divided street, with fewer lanes: nobody merges in there */ v = Math.min(this.own(e), out.length !== 1 ? (link.length === 1 ? this.per(link[0][0], link[0][1]) - 1 : 9) : Math.min(this.per(out[0][0], out[0][1]) - 1, this.roads.len[out[0][0]] < 150 ? this.taper(out[0][0], out[0][1]) : 9)); this.tapers.set(k, v); } return v; }
  /** The innermost lane of a one-way road that stays on its own side where the opposite carriageway runs into it. */
  own(e) {
    let v = this.owns.get(e); if (v !== undefined) return v; v = this.ownLane(e); this.owns.set(e, v); return v;
  }
  /** The innermost lane worth taking where a street ends in a sharp corner with fewer lanes: nobody merges in the corner itself. */
  hard(e, dir) { const k = e * 2 + (dir > 0 ? 1 : 0); let v = this.hards.get(k); if (v === undefined) { const E = this.w.edges[e], out = this.roads.out[dir > 0 ? E[1] : E[0]].filter(([i, d]) => i !== e && this.w.edges[i][2] < 6 && Math.abs(this.turnInto(e, dir, i)) < 2.4 && !this.back(e, dir, i, d)); v = out.length === 1 && Math.abs(this.turnInto(e, dir, out[0][0])) >= 0.6 ? this.usable(out[0][0], out[0][1]) - 1 : 9; this.hards.set(k, v); } return v; }
  /** Lanes drivers really use on a street. */
  usable(e, dir) { return Math.min(this.per(e, dir), Math.max(0, this.own(e)) + 1); }
  ownLane(e) {
    const E = this.w.edges[e], per = this.per(e); if (!E[5] || E[8] & 16 || per < 2 || E[2] > 4) return 9; const p = E[9], hw = E[6] / 10, near = new Set(); let D = 1e9;
    for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = Math.hypot(dx, dz); if (!l) continue; const ux = dx / l, uz = dz / l;
      for (let s = 0; s <= l; s += Math.min(5, l / 2)) { const x = ax + ux * s, z = az + uz * s; near.clear(); for (const a of [-20, 20]) for (const b of [-20, 20]) for (const q of this.roads.grid.get(`${Math.floor((x + a) / 100)},${Math.floor((z + b) / 100)}`) || []) near.add(q);
        for (const [i, j] of near) { const F = this.w.edges[i]; if (i === e || !F[5] || F[2] > 4 || F[8] & 16) continue; const q = F[9], bx = q[j - 2] / 10, bz = q[j - 1] / 10, vx = q[j] / 10 - bx, vz = q[j + 1] / 10 - bz, m = Math.hypot(vx, vz) || 1, t = ((x - bx) * vx + (z - bz) * vz) / (m * m); if (t < 0 || t > 1 || (vx * ux + vz * uz) / m > -0.8) continue; if (E[10] && F[10] ? Math.abs(E[10][0] - F[10][0]) > 400 : false) continue;
          const d = (x - bx - vx * t) * -uz + (z - bz - vz * t) * ux; if (d > -1 && d < hw + F[6] / 10) D = Math.min(D, d); } } } // metres to the right of the other road's centre line
    let v = per - 1; while (v > 0 && hw - (hw > 5 ? 1.6 : 0.5) - ((hw - (hw > 5 ? 1.6 : 0.5)) * 2 / per) * (v + 0.5) < 1.1 - D / 2) v--; return v;
  }
  turnInto(e, dir, i) { const E = this.w.edges[e], p = E[9], n = p.length, q = this.w.edges[i][9], m = q.length, node = dir > 0 ? E[1] : E[0], a = dir > 0 ? Math.atan2(p[n - 2] - p[n - 4], p[n - 1] - p[n - 3]) : Math.atan2(p[0] - p[2], p[1] - p[3]), b = this.w.edges[i][0] === node ? Math.atan2(q[2] - q[0], q[3] - q[1]) : Math.atan2(q[m - 4] - q[m - 2], q[m - 3] - q[m - 1]); return wrap(b - a); }
  /** Does street `i` lead back the way the car came, as the other side of a divided road does? Looks 12 m either way, past any kink at the junction. */
  back(e, dir, i, d) { const from = (k, end) => { const p = this.w.edges[k][9], n = p.length, a = end ? n - 2 : 0, q = end ? -2 : 2; let b = a + q; while (b + q >= 0 && b + q < n && Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]) < 120) b += q; return [p[b] - p[a], p[b + 1] - p[a + 1]]; }, u = from(e, dir > 0), v = from(i, d < 0); return (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1) > 0.8; }
  /** Chooses streets until the plan reaches `dist` metres ahead of the car. */
  plan(c, dist) {
    let d = c.arc ? (1 - c.arc.t) * c.arc.l + c.legs[1].len - c.legs[1].in : c.legs[0].len - c.s; const from = c.arc ? 1 : 0;
    for (let i = from; i < 8; i++) { const g = c.legs[i]; if (i > from) d += g.len - g.in; if (!g.arc && !this.choose(c, g)) return; if (d > dist) return; }
  }
  /** Picks the street after `g` and shapes the turn into it. False where a one-way road leaves the map. */
  choose(c, g, to) {
    const w = this.w, e = w.edges[g.e], n = g.n, h = this.at(g.L, g.len)[2], per = this.per(g.e, g.dir), li = g.li; let next, m;
    const out = this.roads.out[n].filter(([i, d]) => !(i === g.e && d !== g.dir)); let opts = out.filter(([i]) => w.edges[i][2] < 6); if (!opts.length && (e[5] || e[2] === 6)) { opts = out.filter(([i]) => w.edges[i][2] === 6); const on = opts.filter(([, , m]) => this.roads.out[m].some(([i]) => w.edges[i][2] < 6)); if (on.length) opts = on; } // a one-way street may go on as a service road
    if (!opts.length) { if (e[5]) return false; next = this.leg(g.e, -g.dir, c.li, c); next.turn = 3; next.back = true; m = Math.min(8, g.len * 0.4); } // dead end: turn round
    else if (this.flows.has(n) && !w.nodes[n][2]) { // lanes carry on side by side here: each leads where it points
      const ways = opts.map(([i, d]) => ({ i, d, ...this.onto(g, i, d) })), near = Math.min(...ways.map((q) => q.off)), left = c.legs[0] === g && !c.arc ? g.len - c.s : g.len;
      let tot = 0; for (const q of ways) { const f = w.edges[q.i]; q.in = q.off < Math.max(2, near + 0.1); q.k = to === q.i ? 1e9 : (this.ends(q.i, q.d) ? 1e-4 : 1) * (f[2] === 1 ? (e[2] === 0 ? 0.25 : 1) : 2.2) * (f[2] && e[2] === 0 && this.rig(c) ? 1e-9 : 1) * (q.in ? 1 : c.miss || left < 150 ? 1e-9 : 0.6); tot += q.k; }
      let r = Math.random() * tot; const o = ways.find((q) => (r -= q.k) <= 0) || ways[0]; next = this.leg(o.i, o.d, o.li, c, true); next.far = o.off > 2 ? o.sg : 0; next.slide = o.x; /* move over in good time, even where every way lies to one side */ m = Math.min(3, g.len * 0.35, next.len * 0.35);
    } else { // lane 0 is the kerb lane: right turns from there, left turns from the inside
      let tot = 0; const W = opts.map(([i, d]) => { const f = w.edges[i], L = this.lane(i, d, c.li), sd = wrap(Math.atan2(L[1][0] - L[0][0], L[1][1] - L[0][1]) - h), t = Math.abs(sd), k = (this.ends(i, d) ? 1e-4 : 1) * (this.kinds[c.kind].spec.L > 8 && (f[2] === 5 && e[2] < 5 || f[8] & 16 && !(e[8] & 16)) ? 0.01 : 1) * (t > 2.4 || this.back(g.e, g.dir, i, d) ? 1e-7 : per > 1 && (sd < -0.5 && li > 0 || sd > 0.5 && li < per - 1) ? 1e-5 : (t < 0.6 ? 4 : 1) * (f[2] <= 4 ? 2.2 : 0.7) * (this.ring.has(g.e) && this.ring.has(i) ? 0.35 : 1) * (e[2] === 0 && f[2] === 1 ? 0.12 : 1) * (f[2] && e[2] === 0 && this.rig(c) ? 1e-9 : 1)); tot += k; return [k, i, d, sd]; }); let r = Math.random() * tot; const o = to !== undefined && W.find((q) => q[1] === to && q[0] > 0.01) || W.find((q) => (r -= q[0]) <= 0) || W[0];
      const line = Math.abs(o[3]) < 0.6 && e[2] < 6 && w.edges[o[1]][2] < 6 && (this.flowing(g) || this.deg[g.n] === 2) ? this.onto(g, o[1], o[2]) : null; next = this.leg(o[1], o[2], line ? line.li : c.like, c, !!line); if (line) { next.far = line.off > 2 ? line.sg : 0; next.slide = line.x; } next.side = o[3]; next.turn = Math.abs(o[3]); m = this.reach(g, next);
    }
    this.join(g, next, m, c.legs[c.legs.length - 2] || c.past); c.legs.push(next); return true;
  }
  /** The lane of street `i` that carries on from this one, how far off line it is, and to which side (1 right). */
  onto(g, i, d) {
    const [li, x] = this.beside(g.e, g.dir, i, d)[Math.min(g.li, this.per(g.e, g.dir) - 1)]; return { li, x, off: Math.abs(x), sg: x > 0 ? 1 : -1 };
  }
  /** For each lane of a street, the lane of the next one that lies in line with it, and how far to the right that is. All lanes move together where needed, so two never become one by accident. */
  beside(e, dir, i, d) {
    const key = `${e},${dir},${i},${d}`; let v = this.sides.get(key); if (v) return v; const n = this.per(e, dir), m = this.per(i, d), end = (li) => { const L = this.lane(e, dir, li); return this.at(L, L[L.length - 1][2]); }, h = end(0)[2], X = Array.from({ length: n }, (_, li) => { const a = end(li); return Array.from({ length: m }, (_, k) => { const b = this.lane(i, d, k)[0]; return (b[0] - a[0]) * -Math.cos(h) + (b[1] - a[1]) * Math.sin(h); }); });
    v = X.map((l) => l.reduce((b, x, k) => (Math.abs(x) < Math.abs(l[b]) - 0.01 ? k : b), 0)); if (v.some((k, li) => li && k <= v[li - 1])) { let best = null; for (let k = -n; k <= m; k++) { let off = 0, c = 0, lost = 0; for (let li = 0; li < n; li++) if (li + k >= 0 && li + k < m) { off += Math.abs(X[li][li + k]); c++; } else lost += li + k < 0 ? 1 : 0.5; if (!c) continue; const cost = off / c + lost * 0.35; if (!best || cost < best[0]) best = [cost, k]; } v = v.map((_, li) => clamp(li + best[1], 0, m - 1)); }
    v = v.map((k, li) => { k = Math.min(k, Math.max(0, this.own(i)), this.hard(i, d)); return [k, X[li][k]]; }); this.sides.set(key, v); return v;
  }
  /** Moves a car into another lane of the street it is on. Its body stays put and then drifts across. */
  shift(c, li) {
    const g = c.legs[0], G = this.leg(g.e, g.dir, li, c, true), p = this.at(g.L, c.s), s = beside(G.L, p[0], p[1], (c.s * G.len) / g.len), q = this.at(G.L, s), was = c.legs; G.in = g.in;
    c.nudge -= (q[0] - p[0]) * -Math.cos(q[2]) + (q[1] - p[1]) * Math.sin(q[2]); c.aim = 0; c.s = s; c.L = G.L; c.li = li; c.legs = [G]; c.moved = this.t; c.past = null; for (let j = 1; j < was.length; j++) { const l = c.legs[c.legs.length - 1]; if (!this.choose(c, l, was[j].e) || c.legs[j].e !== was[j].e) break; }
  }
  /** Is there room beside the car in lane `li`? */
  open(c, li) {
    const g = c.legs[0], way = g.li > li ? 1 : -1, all = this.player ? [...this.list, this.player] : this.list; for (const o of all) { if (o === c || Math.abs(o.x - c.x) > 80 || Math.abs(o.z - c.z) > 80 || Math.abs(o.y - c.y) > 6) continue; const f = (o.x - c.x) * Math.sin(c.h) + (o.z - c.z) * Math.cos(c.h), r = ((o.x - c.x) * -Math.cos(c.h) + (o.z - c.z) * Math.sin(c.h)) * way, v = o.v ?? o.speed ?? 0, joining = o.legs && !o.arc && o.legs[0].e === g.e && o.legs[0].dir === g.dir && o.legs[0].li === li; if (!joining && (r < 0.6 || r > 5.6) || Math.cos(o.h - c.h) < 0.7) continue; if (Math.abs(f) - (o.hl ?? 2.4) - c.hl < 3 + (f > 0 ? Math.max(0, c.v - v) : Math.max(0, v - c.v)) * 2.2) return false; } return true;
  }
  /** Changes lane in good time for an exit, or into a freer lane. Without a gap in time for its exit, a car stays on the road it is on. */
  steer(c) {
    if (c.arc || c.legs[0].ok || c.detour || c.pull) return; const g = c.legs[0], per = this.per(g.e, g.dir); let d = g.len - c.s, j = 1; for (; j < c.legs.length && !c.legs[j].far; j++) d += c.legs[j].len; const n = c.legs[j];
    if (n && d < 15 + c.v * 1.8) { c.miss = true; c.legs.length = j; c.legs[j - 1].arc = null; this.choose(c, c.legs[j - 1]); c.miss = false; if (c.legs[j]) c.legs[j].far = 0; return; }
    if (c.aim !== null || per < 2 || g.len - c.s < 15 + c.v * 2.5 || c.v < 3 || this.t < (c.moved || 0) + 2.5) return; const li = n ? g.li - n.far : g.li + Math.sign(Math.min(c.like, per - 1, this.taper(g.e, g.dir)) - g.li); if (li === g.li || li < 0 || li >= per || !this.open(c, li)) return;
    if (!n) { if (c.legs[1] && Math.abs(c.legs[1].side) > 0.5) return; } this.shift(c, li);
  }
  /** Metres before a merge at which the ramp's lane runs into the lane beside it. Roads that simply join at a junction share only its last few metres. */
  /** How far before the end of leg `g` its lane already shares the ground with a slip road, or a slip road with the lane beside it, where the map does not list a merge. */
  shared(g) {
    const E = this.w.edges, ramp = E[g.e][2] === 1; if (g.li || E[g.e][2] > 4 || this.flows.has(g.n) || g.ctl?.kind < CTL.YIELD) return 0; let most = 0;
    for (const i of this.into[g.n]) {
      const d = E[i][1] === g.n ? 1 : -1; if (i === g.e || (E[i][2] === 1) === ramp || E[i][2] > 4 || d < 0 && E[i][5]) continue; const M = this.lane(i, d, 0), lb = M[M.length - 1][2], h = this.at(g.L, g.len)[2]; if (Math.cos(this.at(M, lb)[2] - h) < 0.7) continue;
      for (let z = 0; z < 60 && z < g.len * 0.6; z += 2) { const b = this.at(g.L, g.len - z); let near = 9; for (let y = Math.max(0, z - 12); y <= z + 12 && y < lb; y += 1.5) { const a = this.at(M, lb - y); near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1])); } if (near < 2.5) most = Math.max(most, z + 2); }
    } return most;
  }
  zone(n) {
    let z = this.zoneAt.get(n); if (z !== undefined) return z; if (!this.flows.has(n)) return 8; const [, , A, B, sg] = this.flows.get(n), D = (i) => (this.w.edges[i][1] === n ? 1 : -1), a = this.lane(A, D(A), sg > 0 ? 0 : this.per(A, D(A)) - 1), b = this.lane(B, D(B), sg > 0 ? this.per(B, D(B)) - 1 : 0), la = a[a.length - 1][2], lb = b[b.length - 1][2];
    for (z = 0; z < 150 && z < lb; z += 3) { const q = this.at(b, lb - z); let near = 9; for (let y = Math.max(0, z - 12); y <= z + 12 && y < la; y += 2) { const p = this.at(a, la - y); near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1])); } if (near > 2.8) break; } this.zoneAt.set(n, z); return z;
  }
  /** Puts the cars that will share one lane after a merge into a single order, by when each would arrive. Everyone then follows the car ahead of it, whichever road that is on. */
  zip() {
    const Q = new Map(); for (const c of this.list) { c.zip = null; if (c.stun > 0) continue; let d = c.arc ? (1 - c.arc.t) * c.arc.l - c.legs[1].in : -c.s; for (let j = c.arc ? 1 : 0; j < c.legs.length - 1; j++) { const g = c.legs[j]; d += g.len; if (d > 45 + c.v * 5) break; const F = this.flows.get(g.n); if (F && c.legs[j + 1].e === F[1] || c.legs[j + 1].turn < 0.6 && this.usable(c.legs[j + 1].e, c.legs[j + 1].dir) < this.usable(g.e, g.dir) && this.flowing(g)) { const k = c.legs[j + 1].e * 8 + c.legs[j + 1].li; if (!Q.has(k)) Q.set(k, []); Q.get(k).push({ c, d, from: g.e * 8 + g.li, ramp: F?.[3] === g.e, e: g.e, n: g.n, wide: Math.abs(g.slide) > 1.5 ? g.len : 0 }); break; } } }
    for (const [k, l] of Q) {
      if (l.every((q) => q.from === l[0].from)) { for (const q of l) q.c.slot = null; continue; }
      const z = l.every((q) => q.e === l[0].e) ? 8 : Math.max(this.zone(l[0].n), ...l.map((q) => q.wide)); // a car that enters its lane from one side needs the room all along it
      for (const q of l) { const eta = this.t + q.d / Math.max(q.c.v, 5) + (q.ramp ? 0.8 : 0), out = q.d - q.c.hl > z + 3; if (q.c.slot?.k !== k || out && Math.abs(eta - q.c.slot.t) > 1.5) q.c.slot = { k, t: eta }; q.t = out ? q.c.slot.t : q.d / 1e3 - 1e3; }
      l.sort((a, b) => a.t - b.t || a.c.id - b.c.id); for (let i = 1; i < l.length; i++) { const q = l[i]; for (let j = i - 1; j >= 0; j--) if (l[j].from !== q.from) { const p = l[j]; q.c.zip = { o: p.c, gap: q.d - p.d - q.c.hl - p.c.hl - 2, line: q.d - q.c.hl - z }; break; } }
    }
  }
  /** Shapes the curve from one leg into the next, `m` metres either side of the junction. */
  join(g, next, m, prev) {
    const q = g.ctl; next.in = m; g.cut = q && q.kind < 4 ? Math.max(Math.min(0.6, m), Math.min(m, q.back + g.hl - 0.4)) : m; // never start the turn before the stop line
    if (!next.back) for (let i = 0; i < 2; i++) { // both ends of the curve lie clear of the point where the lanes meet, so nobody drives past it and hooks back
      const a = this.at(g.L, g.len - g.cut), b = this.at(next.L, next.in), dx = b[0] - a[0], dz = b[1] - a[1], det = Math.sin(a[2]) * Math.cos(b[2]) - Math.cos(a[2]) * Math.sin(b[2]); if (Math.abs(det) < 0.5) break;
      const s = (dx * Math.cos(b[2]) - dz * Math.sin(b[2])) / det, u = -(dx * Math.cos(a[2]) - dz * Math.sin(a[2])) / det; if (Math.abs(s) > 15 || Math.abs(u) > 15) break; if (s < 2.4) g.cut = Math.max(g.cut, Math.min(g.cut + 2.4 - s, g.len * 0.48)); if (u < 2.4) next.in = Math.max(next.in, Math.min(next.in + 2.4 - u, next.len * 0.48)); }
    const a = this.at(g.L, g.len - g.cut), b = this.at(next.L, next.in); if (next.slide) { b[0] += Math.cos(b[2]) * next.slide; b[1] -= Math.sin(b[2]) * next.slide; } // drive straight on, then drift into the lane
    const det = Math.sin(a[2]) * Math.cos(b[2]) - Math.cos(a[2]) * Math.sin(b[2]); let k = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (next.back) k = [k[0] + Math.sin(a[2]) * 7, k[1] + Math.cos(a[2]) * 7]; else if (Math.abs(det) > 0.2) { const s = ((b[0] - a[0]) * Math.cos(b[2]) - (b[1] - a[1]) * Math.sin(b[2])) / det; const x = a[0] + Math.sin(a[2]) * s, z = a[1] + Math.cos(a[2]) * s; if (s > 0 && s < 40 && (b[0] - x) * Math.sin(b[2]) + (b[1] - z) * Math.cos(b[2]) > 0) k = [x, z]; } // the lanes must meet before the exit, or the car would hook back
    const A = { a, b, k, l: 0, at: null }, at = [0]; let p = a; for (let t = 1; t <= 12; t++) { const o = this.bend(A, t / 12); A.l += Math.hypot(o[0] - p[0], o[1] - p[1]); at.push(A.l); p = o; } if (A.l > 0.3) A.at = at.map((v) => v / A.l); A.l = Math.max(0.3, A.l); if (next.back) this.loop(A, Math.min(3.2, this.w.edges[g.e][6] / 10 - 1.1)); g.arc = A; A.v = this.pace(g, next, prev?.arc); if (prev?.arc && g.len - g.cut - g.in < 2 * rest(g.hl)) A.v = prev.arc.v = Math.min(prev.arc.v, A.v); // two turns in one go
  }
  /** Turning round in a dead end: a little to the right, then all the way round to the left. */
  loop(A, R) {
    const { a, b } = A, fx = Math.sin(a[2]), fz = Math.cos(a[2]), sep = (b[0] - a[0]) * fz - (b[1] - a[1]) * fx, on = (b[0] - a[0]) * fx + (b[1] - a[1]) * fz; if (sep < 1 || Math.abs(on) > 1.5) return; R = Math.max(R, sep / 2 + 0.05); const c = (sep / 2 + R) / (2 * R), d = Math.acos(Math.min(1, c)), P = [], put = (u, v, h) => P.push([a[0] + fx * v + fz * u, a[1] + fz * v - fx * u, a[2] + h]); // u is metres to the left, v ahead
    const S = 2 * R * Math.sin(d), N = 8, M = 24; for (let i = 0; i < N; i++) { const t = (d * i) / N; put(-R + R * Math.cos(t), R * Math.sin(t), -t); } for (let i = 0; i <= M; i++) { const t = -d + ((Math.PI + 2 * d) * i) / M; put(sep / 2 - R * Math.cos(t), S + R * Math.sin(t), t); } for (let i = 1; i <= N; i++) { const t = d * (1 - i / N); put(sep + R - R * Math.cos(t), R * Math.sin(t) + (on * i) / N, Math.PI + t); }
    const l = [0]; for (let i = 1; i < P.length; i++) l.push(l[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); A.P = P; A.l = l.at(-1); A.at = l.map((v) => v / A.l);
  }
  /** A comfortable speed for a turn: how far the car's body swings within one and a half metres decides. */
  pace(g, next, was) { const slight = !next.back && Math.abs(wrap(g.arc.b[2] - g.arc.a[2])) < 0.4, A = g.arc, end = g.len - g.cut, path = (d) => d < 0 ? (was && end + d < g.in ? this.bend(was, Math.max(0, 1 + (end + d - g.in) / was.l)) : this.at(g.L, end + d)) : d < A.l ? this.bend(A, d / A.l) : aside(this.at(next.L, next.in + d - A.l), -next.slide), r = rest(g.hl), pose = (d) => chord(path(d + r), path(d - r))[2]; let k = 0, h = pose(-r - 0.75); for (let d = -r; d <= A.l + r; d += 0.75) { const q = pose(d); k = Math.max(k, Math.abs(wrap(q - h)) / 0.75); h = q; } return clamp(Math.sqrt((slight ? 5.5 : 5.2) / Math.max(k, 1e-3)), 2.2, 30); }
  reach(g, next) { return Math.min(this.deg[g.n] > 2 ? 7 : 4, g.len * 0.35, next.len * 0.35); }
  /** The ground covered by every movement through a node, for an ordinary car. */
  moves(n) {
    let M = this.movesAt.get(n); if (M) return M; this.movesAt.set(n, (M = [])); const w = this.w, car = { kind: 3 }; if (this.deg[n] < 3) return M;
    for (const i of this.into[n]) for (const d of w.edges[i][5] ? [1] : [1, -1]) if (w.edges[i][d > 0 ? 1 : 0] === n) for (let li = 0; li < Math.min(this.per(i, d), this.taper(i, d) + 1); li++) for (const [j, q] of this.roads.out[n]) { if (j === i || w.edges[j][2] > 5) continue; const g = this.leg(i, d, li, car, true), next = this.leg(j, q, li, car, true), side = wrap(this.at(next.L, 0)[2] - this.at(g.L, g.len)[2]); if ((Math.abs(side) > 2.4 || this.back(i, d, j, q)) && this.roads.out[n].filter(([v]) => v !== i && w.edges[v][2] < 6).length > 1 || this.per(i, d) > 1 && (side < -0.5 && li > 0 || side > 0.5 && li < this.per(i, d) - 1)) continue; g.plain = true; this.join(g, next, this.reach(g, next)); M.push([i, d, j, q, this.sweep({ legs: [g, next] }, g)]); }
    return M;
  }
  /** Extra metres to wait behind the line, so that a standing car is clear of everyone else's turns. */
  shy(g) {
    const long = g.hl > 3.2, hl = long ? g.hl : 2.4, key = `${g.e},${g.dir},${g.li},${long}`; let v = this.shyAt.get(key); if (v !== undefined) return v; v = 0; const nose = this.mark(g), min = Math.min(7, g.len * 0.35) + 2.4, nodes = new Set(this.roads.sig.get(g.n)?.nodes || [g.n]); for (const [i, , m] of this.roads.out[g.n]) if (this.roads.len[i] < 25) nodes.add(m);
    const M = [...nodes].flatMap((n) => this.moves(n)).filter(([i, d, j, q]) => !(i === g.e && d === g.dir) && !(j === g.e && q === g.dir)), hit = (s) => { const p = this.at(g.L, s - hl); return M.some((o) => o[4].some((b) => touch(p, hl, long ? g.hw : 0.95, b, 2.4, 1))); };
    for (let k = 0; k <= 12 && nose - k > min; k += 1) if (!hit(nose - k)) { v = k; break; } const both = this.shared(g); if (both > 10) v = Math.max(v, both - (g.len - nose)); this.shyAt.set(key, v); return v;
  }
  /** Does this street lead only off the map, along a one-way road? */
  ends(i, d, far = 0) {
    const k = i * 2 + (d > 0 ? 1 : 0); let v = this.exits.get(k); if (v !== undefined) return v; const e = this.w.edges[i], out = this.roads.out[d > 0 ? e[1] : e[0]].filter(([j]) => j !== i && this.w.edges[j][2] < 6);
    v = out.length ? far < 6 && out.every(([j, q]) => this.ends(j, q, far + 1)) : !!e[5] && !this.roads.out[d > 0 ? e[1] : e[0]].some(([j]) => this.w.edges[j][2] <= 6); if (!far) this.exits.set(k, v); return v;
  }
  /** A point on a turn, `t` being the share of its length driven, so cars keep an even speed through it. */
  bend(A, t) { if (A.P) { t = clamp(t, 0, 1); let i = 1; while (i < A.at.length - 1 && A.at[i] < t) i++; const p = A.P[i - 1], q = A.P[i], k = (t - A.at[i - 1]) / (A.at[i] - A.at[i - 1] || 1); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; } if (A.at && t > 0 && t < 1) { let i = 1; while (A.at[i] < t && i < 12) i++; t = (i - 1 + (t - A.at[i - 1]) / (A.at[i] - A.at[i - 1] || 1)) / 12; } const u = 1 - t; return [u * u * A.a[0] + 2 * u * t * A.k[0] + t * t * A.b[0], u * u * A.a[1] + 2 * u * t * A.k[1] + t * t * A.b[1], Math.atan2(u * (A.k[0] - A.a[0]) + t * (A.b[0] - A.k[0]), u * (A.k[1] - A.a[1]) + t * (A.b[1] - A.k[1]))]; }
  /** A point on the car's path, `d` metres further on and `n` to the right. Negative looks back over the road just driven. `lag`: how far this point is ahead of the car's middle, which is what starts to drift. */
  along(c, d, n = 0, lag = 0) {
    let i = 0, s = c.s, off = 0, run = 0; const drift = () => (off ? Math.sign(off) * Math.max(0, Math.abs(off) - this.slope(c) * Math.max(0, run - lag)) : 0); // a lane that starts to one side is reached a little later
    if (c.arc) { const r = c.arc.t * c.arc.l + d, g = c.legs[0]; if (r < 0) return this.behindAt(c, g.len - g.cut + r, n); if (r < c.arc.l) return aside(this.bend(c.arc, r / c.arc.l), n); d = r - c.arc.l; s = c.legs[++i].in; off = -c.legs[i].slide; }
    else if (d < 0) return this.behindAt(c, s + d, n);
    for (;;) { const g = c.legs[i], r = g.len - g.cut - s; if (!g.arc || d <= r) { run += d; return aside(this.at(g.L, s + d), drift() + n); } d -= r; run += r; if (d < g.arc.l) { run += d; return aside(this.bend(g.arc, d / g.arc.l), drift() + n); } d -= g.arc.l; run += g.arc.l; off = drift(); run = 0; s = c.legs[++i].in; off -= c.legs[i].slide; }
  }
  /** A point of the road just driven: `s` metres along the present lane, or on the turn that led into it. After a turn that ended beside the lane, it lies where the car really drove. */
  behindAt(c, s, n) {
    const g = c.legs[0], p = c.past, r = s - g.in, T = p?.trail; if (r >= 0 || !p) { if (T) { let i = T.length - 1; while (i > 0 && T[i][0] > s) i--; const a = T[i], b = T[i + 1] || [c.s, c.nudge]; n = a[1] + (b[1] - a[1]) * clamp((s - a[0]) / (b[0] - a[0] || 1), 0, 1); } return aside(this.at(g.L, s), n); }
    return aside(r > -p.arc.l ? this.bend(p.arc, 1 + r / p.arc.l) : this.at(p.L, p.len - p.cut + p.arc.l + r), T ? p.slid : n);
  }
  /** Remembers how far beside the lane the car drove, as far back as its rear, until it is back in the lane. */
  record(c, T) {
    while (T.length > 1 && T[T.length - 1][0] > c.s) T.pop(); if (c.s > T[T.length - 1][0] + 0.1) T.push([c.s, c.nudge]); const back = c.s - rest(c.hl); while (T.length > 1 && T[1][0] <= back) T.shift();
    if (c.aim === null && T[0][0] > c.legs[0].in && T.every((q) => Math.abs(q[1]) < 0.05)) c.past.trail = null;
  }
  /** Where the car's body will be, `d` metres further on. It rests on two points of the path, like a car on its axles, so it neither pivots on the spot nor swings out in bends. */
  ahead(c, d) {
    const r = rest(c.hl), n = this.offset(c, d), p = chord(this.along(c, d + r, n, r), this.along(c, d - r, n)); if (c.aim === null) return p;
    const lag = d > 0 ? wrap(c.h - this.ahead(c, 0)[2]) * Math.exp(-d * Math.min(0.8, 4 / Math.max(c.v, 1))) : 0; // the nose takes a moment to come round
    p[2] += lag - clamp((c.aim - n) / 0.9, -1, 1) * 0.75 * this.slope(c) * (c.past?.trail ? clamp((c.s + Math.max(0, d) - c.legs[0].in) / (2 * r), 0, 1) : 1); return p;
  }
  /** Metres to the right of the lane, `d` metres further on, while steering towards `c.aim`. */
  offset(c, d) { return c.aim === null ? c.nudge : c.nudge + clamp(c.aim - c.nudge, -this.slope(c) * Math.max(0, d), this.slope(c) * Math.max(0, d)); }
  /** Metres sideways per metre driven while changing position on the road. */
  slope(c) { return Math.min(0.4, (c.pull || c.detour ? 1.7 : 1.3) / Math.max(c.v, 0.1)); }
  /** The ground a car covers from its stop line until it is clear of the junction: [x, z, heading, metres from the start of the turn]. */
  sweep(c, g) {
    if (g.sweep) return g.sweep; const next = c.legs[c.legs.indexOf(g) + 1], end = g.len - g.cut, from = Math.min(end, Math.max(g.in, (g.plain ? this.mark(g) : this.line(g)) - g.hl)), P = [];
    const path = (d) => d < 0 ? this.at(g.L, end + d) : d < g.arc.l ? this.bend(g.arc, d / g.arc.l) : aside(this.at(next.L, next.in + d - g.arc.l), -next.slide), q = rest(g.hl);
    for (let d = from - end; d < g.arc.l + g.hl + 1; d += 1.2) P.push([...chord(path(d + q), path(d - q)), d]); return (g.sweep = P);
  }
  /** How far along o's turn the two paths still touch, or -1e9 if they never do. */
  meets(c, g, o, p) {
    let v = (g.meet ||= new Map()).get(p); if (v !== undefined) return v; v = -1e9; const A = this.sweep(c, g), B = this.sweep(o, p), r = g.hl + g.hw + p.hl + p.hw;
    if (Math.abs(A[0][0] - B[0][0]) < 60 && Math.abs(A[0][1] - B[0][1]) < 60) for (let i = B.length - 1; i >= 0 && v < -1e8; i--) for (const a of A) if (Math.abs(a[0] - B[i][0]) < r && Math.abs(a[1] - B[i][1]) < r && touch(a, g.hl, g.hw + 0.12, B[i], p.hl, p.hw + 0.12)) { v = B[i][3]; break; } g.meet.set(p, v); return v;
  }
  /** Places where cars can meet: junctions, lane drops and turning circles. Elsewhere a street merely continues. */
  gate(c, i) { const g = c.legs[i], n = c.legs[i + 1]; if (n && !n.back && n.turn < 0.6 && this.flowing(g) || this.ring.has(g.e)) return false; return !!g.ctl || this.deg[g.n] > 2 || this.all[g.n] > 2 && (this.w.edges[g.e][2] === 6 || !!n && this.w.edges[n.e][2] === 6) || !!n && (n.back || this.usable(n.e, n.dir) < this.usable(g.e, g.dir)); }
  /** Does the street run on through its end without stopping: a merge, an exit, or just a new stretch of the same road? */
  flowing(g) { return !this.w.nodes[g.n][2] && !(g.ctl?.kind < CTL.YIELD) && (this.flows.has(g.n) || this.deg[g.n] === 2 && !g.ctl); }
  /** Where the bumper waits, in metres from the start of the leg. */
  mark(g) { return g.ctl ? g.len - g.ctl.back - 0.6 : g.len - g.cut + g.hl - 0.3; }
  line(g) { return this.mark(g) - this.shy(g); }
  /** Is `o` standing still because of `c`, directly or through a queue? */
  waits(o, c) { for (let k = 0; o && k < 10; k++) { if (o.v > 0.3) return false; if (o.blk === c) return true; o = o.blk; } return false; }
  /** Does a path that is already reserved cross this one? */
  crossed(c, g, held) {
    const same = (p, q) => p.e === q.e && p.dir === q.dir && p.li === q.li, on = c.legs.slice(c.legs.indexOf(g) + 1), leads = (o) => same(o.legs[0], g) || !!o.past && same(o.past, g); // the car in front, from the same lane and going the same way, is followed, not crossed
    for (const o of this.list) {
      if (o === c || o.stun > 0 || Math.abs(o.x - c.x) > 90 || Math.abs(o.z - c.z) > 90) continue;
      for (let j = 0; j < o.legs.length && j < 5; j++) { const p = o.legs[j]; if (!p.ok || !p.arc || Math.abs(p.y - g.y) > 3 || p.e === g.e && p.dir === g.dir && p.li === g.li || leads(o) && on.some((q) => same(p, q))) continue; if ((j ? -99 : o.arc ? o.arc.t * o.arc.l : o.s - (p.len - p.cut)) < this.meets(c, g, o, p)) { if (this.waits(o, c)) { held?.push(o); break; } c.blk = o; return true; } }
    } return false;
  }
  /** Can the car leave the junction at the end of leg `i` again? Returns how many junctions it must reserve at once to be sure, or 0. Cars never stop inside a junction this way. */
  room(c, i) {
    let store = 0, used = 0; for (let j = i + 1; j < c.legs.length && j < i + 5; j++) {
      const E = c.legs[j]; if (!E.arc) return j - i; const to = (g) => g && g.e === E.e && g.dir === E.dir && g.li === E.li;
      for (const o of this.list) if (o !== c) for (let k = 0; k < o.legs.length && k < 5; k++) if (to(o.legs[k])) { if (!o.legs[k].ok && (k === 0 || o.legs[k - 1].ok || k === 1 && o.arc)) { used += 2 * o.hl + 2.4; c.blk = o; } break; }
      const gate = this.gate(c, j); store += (gate ? this.line(E) : E.len - E.cut + E.arc.l) - E.in; if (store - used >= 2 * c.hl + 0.5) return j - i; if (!gate) continue; if (used > 0) return 0;
      const q = E.ctl; if (q && q.kind <= CTL.ALLWAY) { if (q.kind === CTL.SIGNAL ? this.roads.phase(q.j, q.phase, this.t) !== 2 : c.wait < 15) return 0; if (q.kind) return j - i; } if (q && !this.clear(c, E, q, 3) || this.crossed(c, E)) return c.wait > 25 && !this.crossed(c, E) ? j - i : 0; store = 0;
    } return 1;
  }
  /** Where a car stands, or will stand if it is about to stop at a line. Null if it is moving on. */
  rest(o) {
    if (o.v <= 1.2 && !(o.arc && o.legs[1]?.ok)) return [o.x, o.z, o.h]; if (!o.legs) return null; let base = o.arc ? (1 - o.arc.t) * o.arc.l - o.legs[1].in : -o.s; const stop = o.v * o.v / 5.2 + 8;
    for (let j = o.arc ? 1 : 0; j < o.legs.length && j < 4; j++) { const g = o.legs[j]; if (!g.arc) return null; if (!g.ok && this.gate(o, j)) { const d = base + this.line(g) - o.hl; return d < stop ? this.ahead(o, Math.max(0, d)) : null; } base += g.len - g.cut + g.arc.l - o.legs[j + 1].in; if (base > stop) return null; } return null;
  }
  /** The pieces of road a car drives to get right across a junction from the end of leg `i`: over the short links between the two halves of a divided street. */
  across(c, i) { const o = [c.legs[i]]; for (let k = i + 1; k < c.legs.length && k < i + 4 && c.legs[k].arc && c.legs[k].len < 32; k++) o.push(c.legs[k]); return o; }
  /** Reserves the way through a junction, if nothing crosses it and there is somewhere to go. */
  free(c, i, hold, exit) {
    const g = c.legs[i], held = [], slack = c.wait > 40 ? -0.35 : c.wait > 20 ? -0.1 : 0.3; if (this.crossed(c, g, held)) return false;
    const R = this.ring.get(c.legs[i + 1].e); if (R && this.ring.get(g.e) !== R) { let inside = 0; for (const o of this.list) if (o !== c && o.legs.some((p, k) => this.ring.get(p.e) === R && (k === 0 || o.legs[k - 1].ok || o.arc && k === 1))) inside++; if (inside >= R.most || this.list.some((o) => o !== c && !o.arc && o.legs[1] && !o.legs[0].ok && o.wait > 30 && o.wait < 90 && o.wait > c.wait + 4 && this.ring.get(o.legs[1].e) === R && this.ring.get(o.legs[0].e) !== R)) return false; } // never fill a roundabout, and let the longest wait end first
    if (R && this.circling(c, g)) return false;
    const n = this.room(c, i); if (!n) return false;
    for (const o of this.list) { // take turns: side by side at once, otherwise with anyone who has waited very long
      if (o === c || o.arc || !o.legs[1] || !(o.wait > c.wait + 4) || Math.abs(o.x - c.x) > 60 || Math.abs(o.z - c.z) > 60) continue; const on = o.legs[2] && !this.gate(o, 0) ? 1 : 0, p = o.legs[on]; /* its line may be on the next short piece of road */ if (p.ok || !p.arc) continue; const beside = p.e === g.e && p.dir === g.dir; if (i > 0 && beside) continue; if (this.ring.has(g.e) && !this.ring.has(p.e)) continue; if (beside ? p.li === g.li : o.wait < 30 || o.wait > 120 || Math.abs(p.y - g.y) > 3 || p.ctl?.kind === CTL.SIGNAL && this.roads.phase(p.ctl.j, p.ctl.phase, this.t) !== 2) continue;
      if ((on ? o.legs[0].len - o.legs[0].cut + o.legs[0].arc.l - p.in : 0) + this.line(p) - o.s - o.hl < 1.5) for (let k = 0; k < n && c.legs[i + k].arc; k++) if (this.across(o, on).some((v) => this.meets(c, c.legs[i + k], o, v) > -1e8)) { c.blk = o; return false; }
    }
    for (let k = 1; k < n; k++) { const E = c.legs[i + k]; if (E.arc) exit += E.len - E.cut - E.in + E.arc.l; }
    for (const o of this.near(c, exit + 12)) { if (o.still && c.detour?.o === o) continue; const at = this.rest(o); if (!at || touch([c.x, c.z, c.h], c.hl, c.hw, at, o.hl, o.hw)) continue; for (let d = Math.max(0, hold); d < exit + g.hl + 1; d += 1.4) if (touch(this.ahead(c, d), g.hl, g.hw + slack, at, o.hl, o.hw) && !this.apart(c, d, o)) { if (o.still && this.around(c, o, d) !== null) break; c.blk = o; return false; } }
    for (let k = 1; k < n; k++) if (this.gate(c, i + k)) c.legs[i + k].ok = c.legs[i + k].tied = true; for (const o of held) o.yields = { c, g, t: this.t + 12 }; return true;
  }
  /** Is someone on the roundabout about to pass the place where `c` wants to drive in? */
  circling(c, g) { return !this.ring.has(g.e) && this.list.some((o) => o !== c && !(o.legs.includes(g)) && this.coming(o, g.n) < (c.wait > 25 ? 7 : 11) + (c.hl + o.hl - 4.4) * 2 + o.v * 1.6); }
  /** Metres a car in a roundabout still has to drive to pass node `n`, or a large number if it leaves before. Cars about to drive in count too. */
  coming(o, n) { let d = o.arc ? (1 - o.arc.t) * o.arc.l - o.legs[1].in : -o.s, on = false; for (let j = o.arc ? 1 : 0; j < o.legs.length; j++) { const p = o.legs[j]; if (this.ring.has(p.e)) on = true; else if (on || !p.ok || !o.legs[j + 1] || !this.ring.has(o.legs[j + 1].e)) return 1e9; else { d += p.len; continue; } d += p.len; if (p.n === n) return d > -o.hl ? d : 1e9; } return 1e9; }
  /** Shortens a wait so the standing car does not block a path someone else has reserved. */
  aside(c, g, hold) {
    if (hold > 25 || c.arc) return hold; for (const o of this.list) { if (o === c || o.blk === c || Math.abs(o.x - c.x) > 50 || Math.abs(o.z - c.z) > 50) continue; for (let j = 0; j < o.legs.length && j < 4; j++) { const p = o.legs[j]; if (!p.ok || !p.arc || Math.abs(p.y - g.y) > 3 || p.e === g.e && p.dir === g.dir && p.li === g.li) continue; const at = j ? -99 : o.arc ? o.arc.t * o.arc.l : o.s - (p.len - p.cut); for (const b of this.sweep(o, p)) { if (b[3] < at || Math.abs(b[0] - c.x) > hold + 9 || Math.abs(b[1] - c.z) > hold + 9) continue; for (let d = 0; d < hold; d += 1.2) if (touch(this.ahead(c, d), c.hl, c.hw + 0.35, b, p.hl, p.hw)) { if (d) hold = d - 1.2; break; } } } } return hold;
  }
  /** Is there a gap in the traffic that has priority? Drivers accept smaller gaps the longer they wait. */
  clear(c, g, q, need) {
    const next = c.legs[c.legs.indexOf(g) + 1], N = this.w.nodes[g.n], nx = N[0] / 10, nz = N[1] / 10, left = next.side > 0.5, h = g.arc.a[2]; need += Math.max(0, q.back - 4) / 5; need *= c.wait > 20 ? 0.45 : c.wait > 10 ? 0.7 : 1;
    for (const o of this.list) {
      if (o === c || o.stun > 0 || Math.abs(o.x - nx) > 100 || Math.abs(o.z - nz) > 100) continue; let b = o.arc ? (1 - o.arc.t) * o.arc.l - o.legs[1].in : -o.s;
      for (let j = o.arc ? 1 : 0; j < o.legs.length && j < 4; j++) {
        const p = o.legs[j]; if (!p.arc) break; const d = b + p.len, stop = b + this.line(p) - o.hl; if (d > 90) break; b = d - p.cut + p.arc.l - o.legs[j + 1].in; if (p.ok || p.n !== g.n || p.e === g.e && p.dir === g.dir) continue; const k = p.ctl, facing = Math.cos(p.arc.a[2] - h) < -0.7;
        if (k) { if (k.kind === CTL.SIGNAL) { const s = this.roads.phase(k.j, k.phase, this.t); if (s === 0 || s === 1 && stop + this.shy(p) + 1.2 > o.v * o.v / 9) continue; } /* it stops, or will stop, for the light */ else if (k.kind === CTL.ALLWAY && q.kind === CTL.ALLWAY) { if (p.since && p.since < (g.since || 1e9) && c.wait < 20 && this.meets(c, g, o, p) > -1e8) return false; continue; } else if (k.kind <= q.kind || q.kind === CTL.GIVE) continue; }
        if (facing && !(left && o.legs[j + 1].side < 0.5) || o.v < 0.4 || d / Math.max(o.v, 4) >= need) continue; if (this.meets(c, g, o, p) > -1e8) return false;
      }
    }
    const p = this.player; if (p) { const dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz), v = p.speed ?? 0; if (d < 90 && Math.abs(p.y - c.y) < 3 && Math.cos(p.h - c.h) < 0.85) { if (d < 9 && c.wait < 12 || v > 1.5 && (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / (d || 1) > 0.8 && d / v < need) return false; } }
    return true;
  }
  /** May the car pass the line `hold` metres ahead of its bumper? The answer sticks, except that a driver who can still stop does so when the light changes. */
  // `hold` counts to a point a little before the painted line, so a car waiting with its nose just past that point is still waiting.
  may(c, i, hold, exit, dt) {
    const g = c.legs[i], q = g.ctl, soon = c.v * c.v / 5.2 + 1 + c.v * dt * 2, next = c.legs[i + 1]; if ((g.ok || g.tied) && hold > c.v * c.v / 9 + 0.3 && this.ring.has(next.e) && this.circling(c, g)) return (g.tied = false); if (g.tied) return true;
    if (q && q.kind === CTL.SIGNAL) { const s = this.roads.phase(q.j, q.phase, this.t); const last = s === 1 && c.wait > 10 && (next.side > 0.5 || this.across(c, i).some((v) => c.legs[c.legs.indexOf(v) + 1]?.side > 0.5)) && hold < 2; /* waited all green for a gap: turn left as the oncoming cars stop */ if (s < 2 && !last && hold + (g.ok ? 0.5 : this.shy(g) + 1.2) > c.v * c.v / 9) return false; if (g.ok) return true; if (hold > soon) return false; return !(next.side > 0.5 && !this.clear(c, g, q, s === 1 ? 1.6 : 4)) && this.free(c, i, hold, exit); }
    if (g.ok) return true; if (q && q.kind <= CTL.ALLWAY) { if (hold < 1 && c.v < 0.6) { g.halt += dt; g.since ||= this.t; } if (g.halt < 1.2) return false; } if (hold > soon) return false;
    if (q ? !this.clear(c, g, q, q.kind <= CTL.ALLWAY ? 4.5 : q.kind === CTL.YIELD ? 3.6 : 3) : next.side > 0.5 && !this.clear(c, g, { kind: CTL.GIVE, back: 4 }, 3)) return false; return this.free(c, i, hold, exit);
  }
  /** Is `o` on another level where the car's path passes it, such as on a bridge overhead? */
  apart(c, d, o) {
    if (Math.abs(o.y - c.y) < 3) return false; let i = 0, s = c.s + d; if (c.arc) { s = d - (1 - c.arc.t) * c.arc.l + c.legs[1].in; i = 1; }
    for (; c.legs[i].arc && c.legs[i + 1] && s > c.legs[i].len; i++) s += c.legs[i + 1].in - c.legs[i].arc.l - (c.legs[i].len - c.legs[i].cut);
    const g = c.legs[i], h = this.w.edges[g.e][10]; if (!h) { const p = this.along(c, d); return Math.abs(terrain(this.w, p[0], p[1]) - o.y) > 3; }
    let k = 1; while (k < g.L.length - 1 && g.L[k][2] < s) k++; const at = (v) => h[g.dir > 0 ? v : h.length - 1 - v] / 100, a = g.L[k - 1][2], t = clamp((s - a) / (g.L[k][2] - a || 1), 0, 1); return Math.abs(at(k - 1) + (at(k) - at(k - 1)) * t - o.y) > 3;
  }
  /** Cars, and the player, whose bodies could matter within `reach` metres. */
  near(c, reach) { const o = []; for (const p of this.list) if (p !== c && Math.abs(p.x - c.x) < reach + 6 && Math.abs(p.z - c.z) < reach + 6 && Math.abs(p.y - c.y) < 3 + 0.25 * Math.hypot(p.x - c.x, p.z - c.z)) o.push(p); const p = this.player; if (p && Math.abs(p.x - c.x) < reach + 6 && Math.abs(p.z - c.z) < reach + 6 && Math.abs(p.y - c.y) < 3 + 0.25 * Math.hypot(p.x - c.x, p.z - c.z)) o.push({ y: p.y, x: p.x, z: p.z, h: p.h, hl: p.spec.L / 2, hw: p.spec.W / 2, v: Math.abs(p.speed ?? 0), id: 1e9 }); for (const q of this.still) if (Math.abs(q.x - c.x) < reach + 6 && Math.abs(q.z - c.z) < reach + 6 && Math.abs(q.y - c.y) < 3 + 0.25 * Math.hypot(q.x - c.x, q.z - c.z)) o.push(q); return o; }
  /** Finds a way round something standing in the lane: metres to the right (negative: left) of the lane, or null. */
  around(c, o, dist) {
    const R = Math.max(0, dist), p = this.along(c, R + c.hl + o.hl), rx = -Math.cos(p[2]), rz = Math.sin(p[2]), lat = (o.x - p[0]) * rx + (o.z - p[1]) * rz, t = Math.abs(wrap(o.h - p[2])), E = Math.abs(Math.cos(t)) * o.hw + Math.abs(Math.sin(t)) * o.hl + c.hw + 0.35, end = R + 2 * o.hl + 2 * c.hl + 2, was = c.aim;
    for (const n of [lat - E, lat + E, lat - E - 0.5, lat + E + 0.5].sort((a, b) => Math.abs(a) - Math.abs(b))) {
      if (o.car && this.list.some((v) => v !== c && v.detour?.o.car === o.car && (v.detour.n > lat) !== (n > lat))) continue; // everyone passes on the same side
      let ok = true; for (let d = R; d <= end && ok; d += 3) { const q = this.along(c, d), x = q[0] - Math.cos(q[2]) * n, z = q[1] + Math.sin(q[2]) * n, m = this.roads.nearest(x, z, 6, 1, c.y); ok = !!m && m.d <= this.w.edges[m.e][6] / 10 - c.hw + (this.w.edges[m.e][2] < 2 ? 1.5 : 0.5) + (c.wait > 12 ? 0.7 : 0); } if (!ok) continue;
      for (const v of this.player ? [...this.list, this.player] : this.list) { // anyone coming the other way, or overtaking, on the ground this needs
        if (v === c) continue; const sp = v.v ?? Math.abs(v.speed ?? 0); if (sp < 0.3 || Math.abs(v.x - c.x) > 200 || Math.abs(v.z - c.z) > 200) continue; const f = (v.x - c.x) * Math.sin(c.h) + (v.z - c.z) * Math.cos(c.h), facing = Math.cos(v.h - c.h); if (facing < -0.3 ? f < -5 || f > end + Math.max(sp, 6) * (end / 4.5 + 1.5) : facing < 0.3 || f > 6 || f < -8 - Math.max(0, sp - c.v) * 4) continue;
        const q = this.along(c, clamp(f, 0, 150)); if (Math.abs((v.x - q[0]) * -Math.cos(q[2]) + (v.z - q[1]) * Math.sin(q[2]) - n) < 2.5) { ok = false; break; }
      } if (!ok) continue;
      c.aim = n; const blk = c.blk, free = this.gap(c, end) >= end - 0.1; c.blk = blk; c.aim = was; if (free) return n;
    } return null;
  }
  /** Is a car with its siren on coming up behind, or towards, this one? */
  siren(c) {
    for (const p of this.sirens || []) { if (Math.abs(p.speed ?? 9) < 2 || Math.abs(p.y - c.y) > 5) continue; const dx = c.x - p.x, dz = c.z - p.z, f = dx * Math.sin(p.h) + dz * Math.cos(p.h); if (f > -4 && f < 60 && Math.abs(dx * Math.cos(p.h) - dz * Math.sin(p.h)) < 4 + f * 0.2 && Math.abs(Math.cos(c.h - p.h)) > 0.7) return true; } return false;
  }
  /** How far right of its lane a car can pull over here. */
  kerb(c) { const p = this.along(c, 6), m = this.roads.nearest(p[0], p[1], 6, 1, c.y); if (!m) return 0.5; const g = c.legs[0], off = Math.cos(m.h - p[2]) > 0 ? (p[0] - m.x) * -Math.cos(m.h) + (p[1] - m.z) * Math.sin(m.h) : (p[0] - m.x) * Math.cos(m.h) - (p[1] - m.z) * Math.sin(m.h); return clamp(this.w.edges[m.e][6] / 10 - c.hw - 0.15 - off, 0, g.li ? 1.4 : 2.4); }
  /** Metres of clear road before this car's body, following its own path, would touch another. */
  gap(c, look) {
    let best = look; const R = c.hl + c.hw;
    for (const o of c.wait > 15 || !this.giving?.length ? this.near(c, look + c.hl) : [...this.near(c, look + c.hl), ...this.giving.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) < look + 12 && Math.abs(q.y - c.y) < 3)]) {
      const B = [o.x, o.z, o.h], r = R + o.hl + o.hw; let d = 0;
      while (d < best) { const p = d ? this.ahead(c, d) : [c.x, c.z, c.h], m = Math.hypot(p[0] - o.x, p[1] - o.z); if (m < r && touch(p, c.hl, c.hw + 0.12, B, o.hl, o.hw)) break; d += Math.max(0.5, m - r); }
      // touching already: only driving apart helps
      if (o.give && d < Math.max(1, c.v * c.v / 6.5)) continue; // too close to stop gently
      if (d >= best || this.apart(c, d, o)) continue; if (d === 0) { const p = this.ahead(c, 1.5); if (Math.hypot(p[0] - o.x, p[1] - o.z) > Math.hypot(c.x - o.x, c.z - o.z) + 0.1) continue; }
      best = d; c.blk = o;
    }
    return best;
  }
  /** At the edge of the map, where a one-way road leaves it. */
  leaving(c) { const b = this.w.bounds; return Math.min(c.x - b[0], c.z - b[1], b[2] - c.x, b[3] - c.z) < 25; }
  /** Out of the player's sight: far away, or outside the camera's view. */
  hidden(c, d2) { if (d2 > 330 * 330) return true; const e = this.eye; if (!e || d2 < 40 * 40) return false; const m = e.matrixWorld.elements, dx = c.x - m[12], dz = c.z - m[14], d = Math.hypot(dx, dz), l = Math.hypot(m[8], m[10]) || 1; return d > 40 && -(dx * m[8] + dz * m[10]) / (d * l) < Math.cos(Math.min(1.5, Math.atan(Math.tan((e.fov * Math.PI) / 360) * e.aspect) + 0.25)); }
  /** A driver stuck at a junction for a while takes another way out of it. */
  reroute(c) { const j = c.arc ? 1 : 0, g = c.legs[j]; if (!g.arc || g.ok || this.line(g) - g.in < 0 || g.ctl?.kind === CTL.SIGNAL && this.roads.phase(g.ctl.j, g.ctl.phase, this.t) !== 2) return; const old = c.legs[j + 1]; if (old.back || this.roads.out[g.n].filter(([i]) => i !== g.e && this.w.edges[i][2] < 6).length < 2) return; c.legs.length = j + 1; g.arc = g.sweep = g.meet = null; for (let k = 0; k < 6; k++) { this.choose(c, g); if (c.legs[j + 1].e !== old.e) break; if (k < 5) { c.legs.length = j + 1; g.arc = null; } } }
  /** Cars that wait on each other in a ring. One of them backs up. */
  untangle(c) { const ring = [c]; let o = c.blk; while (o && o !== c && ring.length < 12 && !ring.includes(o)) { ring.push(o); o = o.blk; } if (o !== c || ring.length < 2) return; for (const r of ring.sort((a, b) => a.id - b.id)) if (this.retreat(r)) return; }
  /** Backs a standing car up, or first the cars queued behind it. */
  retreat(c, n = 0) { if (c.v > 0.1 || n > 30 || !c.legs) return false; if (c.rev > 0) return true; const at = {}; if (this.behind(c, at) > 1.5) { c.rev = 3.5; return true; } return c.wait > 15 && !!at.o && this.retreat(at.o, n + 1); }
  behind(c, at) { let d = 0; for (; d < 4; d += 0.5) { const x = c.x - Math.sin(c.h) * d, z = c.z - Math.cos(c.h) * d; for (const o of this.near(c, 14)) if ((o.x - c.x) * Math.sin(c.h) + (o.z - c.z) * Math.cos(c.h) < 0 && touch([x, z, c.h], c.hl + 0.3, c.hw, [o.x, o.z, o.h], o.hl, o.hw)) { if (at) at.o = o; return d - 0.5; } } return d; }
  update(dt, player, focus) {
    this.steps++; this.player = player; const solid = (p) => ({ x: p.x, y: p.y, z: p.z, h: p.h, hl: p.spec.L / 2, hw: p.spec.W / 2, v: 0, id: 1e9, still: true, car: p }); // parked cars, and police cars that have stopped
    this.still = [...(this.obstacles || []), ...(this.sirens || []).filter((p) => !this.obstacles?.includes(p) && p !== player), ...this.mates, ...this.ghosts.filter((p) => !this.sirens?.includes(p))].filter((p) => Math.abs(p.x - focus.x) < 470 && Math.abs(p.z - focus.z) < 470).map((p) => { const o = solid(p); if (Math.abs(p.speed ?? 0) > 1) { o.v = Math.abs(p.speed); o.still = false; } return o; });
    this.giving = []; for (const p of this.walkers || []) { if (Math.abs(p.x - focus.x) > 470 || Math.abs(p.z - focus.z) > 470) continue; if (p.crossing) this.still.push({ x: p.x, y: p.y, z: p.z, h: p.h, hl: 0.5 + p.speed * 0.6, hw: p.narrow || 0.45, v: p.narrow ? p.speed : 0, id: 1e9, still: false }); else if (p.waiting && p.at.light === null && !this.giving.some((o) => o.at === p.at)) this.giving.push({ at: p.at, x: p.at.x, y: p.at.y, z: p.at.z, h: p.at.h, hl: 0.9, hw: p.at.hw, v: 0, id: 1e9, still: false, give: true }); } // people on the road, and crossings where someone waits
    this.t += dt; const P = this.list, px = focus.x, pz = focus.z; const foci = this.foci?.length ? this.foci : null, most = foci?.some((f) => Math.hypot(f.x - px, f.z - pz) > 120) ? Math.round(this.max * 1.4) : this.max; if (this.on && P.length < most) { const f = foci && Math.random() < 0.5 ? foci[Math.floor(Math.random() * foci.length)] : focus; this.spawn(f.x, f.z, P.length < most * 0.6 && this.t < 3); } while (P.length > (this.on ? most + (this.mates.length ? 30 : 0) : 0)) P.pop();
    this.zip();
    for (let i = P.length - 1; i >= 0; i--) {
      const c = P[i]; let d2 = (c.x - px) ** 2 + (c.z - pz) ** 2; if (foci) for (const f of foci) d2 = Math.min(d2, (c.x - f.x) ** 2 + (c.z - f.z) ** 2); if (d2 > 430 * 430 || c.dead) { P.splice(i, 1); continue; }
      if (c.stun > 0) { c.stun -= dt; c.x += c.kx * dt; c.z += c.kz * dt; c.h += c.kr * dt; const f = Math.exp(-dt * 2.2); c.kx *= f; c.kz *= f; c.kr *= f; c.y = this.ground.height(c.x, c.z, c.y); if (c.stun <= 0) { if (d2 > 90 * 90 && this.hidden(c, d2)) c.dead = true; else c.stun = 1; } continue; }
      this.plan(c, c.v * (this.w.edges[c.e][2] < 2 ? 9 : 5) + 25); this.steer(c); const mph = (g) => this.w.edges[g.e][7] * 0.447 * c.mood * 0.92; let want = c.arc ? Math.min(mph(c.legs[0]), c.arc.v) : c.past?.arc && c.s - c.legs[0].in < rest(c.hl) * 0.8 ? Math.min(mph(c.legs[0]), c.past.arc.v) : mph(c.legs[0]), gap = 1e9, base = c.arc ? (1 - c.arc.t) * c.arc.l - c.legs[1].in : -c.s; c.blk = null; const look = Math.min(130, c.v * c.v / 5.2 + 9); let held = null; if (!c.arc) want = Math.min(want, this.bends(c.legs[0].L, c.s, 0, look));
      for (let j = c.arc ? 1 : 0; j < c.legs.length; j++) { // every junction within braking distance: turns, lights, signs, other people's turns
        const g = c.legs[j], q = g.ctl, turn = base + g.len - g.cut; if (base + (g.arc ? Math.min(g.in, this.line(g) - g.hl) : g.in) > look) break; if (!g.arc) { if (!this.leaving(c)) gap = Math.min(gap, base + g.len - c.hl); break; } const next = c.legs[j + 1]; want = Math.min(want, Math.sqrt(g.arc.v * g.arc.v + 4.4 * Math.max(0, turn)));
        if (this.gate(c, j)) { const hold = base + this.line(g) - c.hl; if (q && q.kind >= CTL.YIELD && !g.ok) want = Math.min(want, Math.sqrt((q.kind === CTL.YIELD ? 25 : 49) + 5 * Math.max(0, hold))); const was = c.blk; g.ok = this.t > (c.calm || 0) && this.may(c, j, hold, turn + g.arc.l, dt); if (!g.ok) { for (let k = j + 1; k < c.legs.length; k++) c.legs[k].ok = c.legs[k].tied = false; gap = Math.min(gap, Math.max(0, this.aside(c, g, hold))); held = c.blk; break; } c.blk = was; }
        base = turn + g.arc.l - next.in; want = Math.min(want, this.bends(next.L, 0, base, look));
      }
      if (this.siren(c)) { if (!c.pull) c.pulled = this.t; c.pull = this.t + 1.5; } else if (c.pull < this.t) c.pull = 0; const over = c.pull && this.t - c.pulled < 25; // pull over for a siren, but not for ever
      if (c.detour) { const o = c.detour.o = this.still.find((q) => q.car === c.detour.o.car); if (!o || (o.x - c.x) * Math.sin(c.h) + (o.z - c.z) * Math.cos(c.h) < -o.hl - c.hl - 0.5 || Math.hypot(o.x - c.x, o.z - c.z) > 60) c.detour = null; }
      if (c.detour) c.aim = c.detour.n; else if (over) { if (c.aim === null || c.aim <= 0) c.aim = this.kerb(c); } else if (c.aim !== null) c.aim = 0;
      c.blk = null; let body = this.gap(c, look + 3) - 2; if (c.blk?.still && body < look && c.blk !== c.detour?.o) { const o = c.blk, n = body < c.v * 2.5 + 14 ? this.around(c, o, body + 2) : null; if (n !== null) { c.detour = { o, n }; c.aim = n; c.blk = null; body = this.gap(c, look + 3) - 2; } else { if (body < 5 && c.wait > 2 && !c.rev && this.behind(c) > 1) c.rev = 6 - body; body = Math.max(Math.min(body, 0), body - 6); } }
      if (c.blk?.detour && !c.detour) body -= Math.min(c.hl > 3.2 ? 6 : 4.5, Math.max(0, body)); // hang back to see what the car in front is going round, with room to follow it
      if (c.detour) want = Math.min(want, 5); if (over && !c.arc && !(c.legs[0].ok && c.legs[0].len - c.s < 18) && c.s > c.legs[0].in + 2 * c.hl) { want = Math.min(want, Math.max(Math.abs(c.aim - c.nudge) < 0.2 ? 0 : 5, c.v - 4 * dt)); }
      if (over) c.calm = Math.max(c.calm, this.t + 0.3);
      if (c.v > 6 && !c.arc) for (const o of P) { // two lanes that become one: whoever is a little behind lets the other in, before the doors touch
        const x = o.x - c.x, z = o.z - c.z; if (o === c || o.stun > 0 || x * x + z * z > 80 || Math.abs(o.y - c.y) > 2 || Math.cos(o.h - c.h) < 0.94) continue; const A = c.legs[1], B = o.legs[1]; if (!(o.e === c.e && o.dir === c.dir || A && B && A.e === B.e && A.li === B.li)) continue; const f = x * Math.sin(c.h) + z * Math.cos(c.h), s = Math.abs(x * Math.cos(c.h) - z * Math.sin(c.h));
        if (s < c.hw + o.hw + 0.75 && s > 0.7 && Math.abs(f) < c.hl + o.hl + 1 && (f > 0.05 || f > -0.05 && c.id > o.id)) want = Math.min(want, Math.max(5, o.v - 4));
      }
      let lead = c.blk && c.blk.v > 1 && Math.cos(c.blk.h - c.h) > 0.8 ? c.blk.v : 0; if (gap < 1e8) want = Math.min(want, Math.sqrt(Math.max(0, gap) * 5.2)); if (body < gap) gap = body; else { c.blk = held; lead = 0; }
      if (c.zip) { const { o, gap: room, line } = c.zip, stop = Math.max(0, line), v = room > 0 ? Math.max(Math.sqrt(5.2 * stop), Math.sqrt(o.v * o.v * 0.85 + 5.2 * room)) : Math.min(Math.sqrt(5.2 * stop), Math.max(o.v * 0.85, 4)); if (v < want) { want = v; if (v < 0.5) { gap = Math.min(gap, 1); lead = 0; c.blk = o; } } } // merging: fall in behind the car whose turn it is first
      if (c.wait > 4 && c.blk?.blk === c && Math.cos(c.blk.h - c.h) < -0.6) c.squeeze = c.blk.squeeze = this.t + 8; if (c.aim === null) c.nudge += clamp((c.squeeze > this.t ? 1 : 0) - c.nudge, -0.2 * dt, 0.4 * dt); else { const most = this.slope(c) * c.v * dt * clamp(Math.abs(c.aim - c.nudge) / 0.9, 0.25, 1); c.nudge += clamp(c.aim - c.nudge, -most, most); if (c.aim === 0 && Math.abs(c.nudge) < 0.02) { c.aim = null; c.nudge = 0; } } // nose to nose: both keep right and squeeze past
      if (c.yields) { if (c.yields.t > this.t && c.yields.c.legs.includes(c.yields.g) && !c.yields.c.dead) { gap = 0; c.blk = c.yields.c; } else c.yields = null; }
      if (c.rev > 0) { // backing out of a knot
        const s = Math.min(c.rev, 1.2 * dt); c.rev -= s; c.v = 0; if (this.behind(c) < 0.6) c.rev = 0; else if (c.arc) { c.arc.t -= s / c.arc.l; if (c.arc.t <= 0) { c.arc = null; c.s = c.legs[0].len - c.legs[0].cut; } } else c.s = Math.max(c.legs[0].in, c.s - s); if (c.rev <= 0) { c.rev = 0; c.calm = this.t + 3; c.wait = 0; if (!c.arc) c.legs[0].ok = c.legs[0].tied = false; }
      } else {
        if (gap < 1e8) want = Math.min(want, Math.sqrt(Math.max(0, gap) * 5.2 + lead * lead * 0.8)); c.brake = want < c.v - 0.4 || want < 0.3; c.v += clamp(want - c.v, -8 * dt, 2.3 * dt); if (c.v < 0.3 && gap < 2) { c.wait += dt; if (c.wait > 6) this.untangle(c); if (c.wait > 20 && Math.floor(c.wait / 10) !== Math.floor((c.wait - dt) / 10)) this.reroute(c); if (c.wait > 45) c.dead = this.hidden(c, d2); } else c.wait = 0;
        let s = c.v * dt; while (s > 0) { if (c.arc) { const r = (1 - c.arc.t) * c.arc.l; if (s < r) { c.arc.t += s / c.arc.l; break; } s -= r; c.past = c.legs.shift(); const g = c.legs[0]; c.arc = null; c.e = g.e; c.dir = g.dir; c.L = g.L; c.s = g.in; if (g.slide) { c.past.slid = c.nudge; c.nudge -= g.slide; c.aim ??= 0; c.past.trail = [[c.s, c.nudge]]; } } else { const g = c.legs[0], r = g.len - g.cut - c.s; if (s < r) { c.s += s; break; } if (!g.arc) { c.s = g.len; c.v = 0; c.dead = this.hidden(c, d2) || this.leaving(c); break; } s -= r; c.s = g.len - g.cut; c.arc = { ...g.arc, t: 0 }; } }
      }
      if (c.past?.trail && !c.arc) this.record(c, c.past.trail);
      const fx = Math.sin(c.h), fz = Math.cos(c.h), [nx, nz, nh] = this.ahead(c, 0);
      c.x = nx; c.z = nz; const was = c.h; c.h += wrap(nh - c.h) * Math.min(1, dt * 9, c.aim === null ? 1 : Math.min(dt * 4, c.v * dt * 0.8)); c.r = wrap(c.h - was) / dt; const y = this.ground.height(c.x, c.z, c.y); c.y += (y - c.y) * Math.min(1, dt * 16); const f = this.ground.height(c.x + fx * 1.5, c.z + fz * 1.5, c.y), r = this.ground.height(c.x - fx * 1.5, c.z - fz * 1.5, c.y); if (Math.abs(f - r) < 1.5) c.p = Math.atan2(f - r, 3);
    }
    if (player) this.collide(player);
  }
  /** Takes a car out of the traffic, for good: { spec, color }. */
  release(c) { if (c.ghost) this.taken?.(c); if (c.prop) { c.dead = true; return { spec: c.spec, color: c.color }; } const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); c.dead = true; return { spec: this.kinds[c.kind].spec, color: `#${COLORS[c.col % COLORS.length].getHexString()}` }; }
  collide(p) {
    if (p.body) return; // the physics world sees to it
    for (const c of this.ghosts.length ? [...this.list, ...this.ghosts] : this.list) { if (Math.abs(c.y - p.y) > 2.2) continue; const S = c.ghost ? c.spec : this.kinds[c.kind].spec, reach = (p.spec.L + S.L) / 2 + 0.5; if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 > reach * reach) continue; let best = null;
      for (const i of [-1, -0.33, 0.33, 1]) for (const j of [-1, -0.33, 0.33, 1]) { const a = i * (p.spec.L / 2 - p.spec.W / 2), b = j * (S.L / 2 - S.W / 2), dx = p.x + Math.sin(p.h) * a - c.x - Math.sin(c.h) * b, dz = p.z + Math.cos(p.h) * a - c.z - Math.cos(c.h) * b, d = Math.hypot(dx, dz), dep = (p.spec.W + S.W) / 2 - d; if (dep > 0 && (!best || dep > best[2])) best = [dx / (d || 1), dz / (d || 1), dep, a]; }
      if (best) { const share = S.mass / (S.mass + p.spec.mass), n = p.bump(best[0], best[1], best[2] * share, best[3], 0.1); c.x -= best[0] * best[2] * (1 - share); c.z -= best[1] * best[2] * (1 - share); if (n > 1.2) { const k = n * clamp(p.spec.mass / S.mass, 0.3, 2.4) * 0.75; if (!(c.stun > 0)) { c.kx = Math.sin(c.h) * c.v * 0.5; c.kz = Math.cos(c.h) * c.v * 0.5; c.kr = 0; } c.kx -= best[0] * k; c.kz -= best[1] * k; c.kr = (c.kr || 0) + (Math.random() - 0.5) * n * 0.22; c.stun = 5; c.v = 0; } } }
  }
  draw(cam, night) {
    const cnt = this.kinds.map(() => 0), d = this.d; let l = 0; d.rotation.order = 'YXZ';
    for (const c of this.ghosts.length ? [...this.list, ...this.ghosts] : this.list) { if (c.police || c.prop || c.vis || cnt[c.kind] >= 80) continue; const K = this.kinds[c.kind], i = cnt[c.kind]++; d.position.set(c.x, c.y, c.z); d.rotation.set(-(c.p || 0), c.h, c.roll || 0); d.scale.setScalar(1); d.updateMatrix(); K.m.setMatrixAt(i, d.matrix); K.m.setColorAt(i, COLORS[c.col % COLORS.length]);
      if (l < 396) for (const [z, col, on] of [[1, '#fff2d2', night > 0.2], [-1, '#ff2015', night > 0.2 || c.brake]]) if (on) for (const s of [-1, 1]) { const S = K.spec, fx = Math.sin(c.h), fz = Math.cos(c.h), o = z * (S.L / 2 + 0.04), y = S.belt * 0.78; d.position.set(c.x + fx * o + fz * s * S.W * 0.34, c.y + y + Math.sin(c.p || 0) * o, c.z + fz * o - fx * s * S.W * 0.34); d.rotation.set(0, c.h, 0); d.scale.setScalar(z < 0 && c.brake ? 1.5 : 1.1); d.updateMatrix(); this.lights.setMatrixAt(l, d.matrix); this.lights.setColorAt(l++, this.c.set(col).multiplyScalar(z < 0 && !c.brake ? 0.55 : 1.4)); } }
    this.kinds.forEach((K, i) => { K.m.count = cnt[i]; K.m.instanceMatrix.needsUpdate = true; if (K.m.instanceColor) K.m.instanceColor.needsUpdate = true; }); this.lights.count = l; this.lights.instanceMatrix.needsUpdate = true; if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true;
    if (!this.seen || (this.seen.x - cam.x) ** 2 + (this.seen.z - cam.z) ** 2 > 400) { this.seen = { x: cam.x, z: cam.z }; this.stand(cam); }
    let b = 0, dirty = false; for (const m of this.shown) { const s = this.roads.phase(m.j, m.phase, this.t); if (m.lit !== s) { m.lit = s; dirty = true; for (let i = 0; i < m.n * 3; i++) { const k = i % 3; this.bulbs.setColorAt(b + i, this.c.set(['#ff2a1c', '#ffb01f', '#25e07a'][k]).multiplyScalar(s === 2 - k ? 1.5 : 0.07)); } } b += m.n * 3; } if (dirty) this.bulbs.instanceColor.needsUpdate = true;
  }
  /** Places the signal masts near the camera. They stay put until the camera has moved 20 m. */
  stand(cam) {
    const d = this.d, near = this.masts.map((m) => [(m.x - cam.x) ** 2 + (m.z - cam.z) ** 2, m]).filter((q) => q[0] < 640 * 640).sort((a, b) => a[0] - b[0]), fall = new THREE.Matrix4(), base = new THREE.Matrix4(); this.shown = []; let p = 0, h = 0, b = 0; d.rotation.order = 'YXZ';
    const set = (mesh, i, m, x, y, z, s = 1) => { const c = Math.cos(m.h), q = Math.sin(m.h); d.position.set(m.x + c * x + q * z, m.y + y, m.z - q * x + c * z); d.rotation.set(0, m.h, 0); d.scale.set(s, 1, 1); d.updateMatrix(); if (m.down) d.matrix.premultiply(fall); mesh.setMatrixAt(i, d.matrix); };
    for (const [, m] of near) {
      const heads = [...m.heads.map((v) => [v, 5.95]), [0.36, 3.1]]; if (p >= 160 || h + heads.length > 640) break; m.y ??= terrain(this.w, m.x, m.z); const o = this.furniture.items.get(`pole${m.id}`); m.down = o?.broken; if (m.down) fall.makeTranslation(m.x, m.y + 0.15, m.z).multiply(base.makeRotationAxis(new THREE.Vector3(Math.cos(o.dir), 0, -Math.sin(o.dir)), 1.5)).multiply(base.makeTranslation(-m.x, -m.y, -m.z)); // local +x is the driver's left
      set(this.poles, p, m, 0, 0, 0); set(this.arms, p++, m, 0, 0, 0, m.arm); m.lit = -1; m.n = heads.length; this.shown.push(m);
      for (const [x, y] of heads) { set(this.hoods, h++, m, x, y, 0); for (let k = 0; k < 3; k++) set(this.bulbs, b++, m, x, y + 0.34 - k * 0.34, -0.14); }
    }
    this.poles.count = this.arms.count = p; this.hoods.count = h; this.bulbs.count = b; if (!this.bulbs.instanceColor) this.bulbs.setColorAt(0, this.c.set('#000')); for (const m of [this.poles, this.arms, this.hoods, this.bulbs]) m.instanceMatrix.needsUpdate = true;
  }
}
