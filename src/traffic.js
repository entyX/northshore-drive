import * as THREE from 'three';
import { terrain } from './data.js';
import { CARS, simpleCar } from './vehicles.js';
import { signalPole, signalArm, signalHead } from './shapes.js';
import { furnitureOf } from './furniture.js';
import { propMaterial } from './materials.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const COLORS = ['#d9dadb', '#1d2023', '#7c858b', '#8c1d1b', '#24416e', '#bfc3c4', '#3c4a3f', '#a58a5a', '#e9e7e0', '#4a5560'].map((c) => new THREE.Color(c));
export const paintFor = (i) => COLORS[i % COLORS.length];

/** Kinds of junction control. GIVE is a give-way without a sign, such as a side street or a merge. */
export const CTL = { SIGNAL: 0, STOP: 1, ALLWAY: 2, YIELD: 3, GIVE: 4 };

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

export class Traffic {
  constructor(w, roads, ground, scene) {
    this.w = w; this.roads = roads; this.ground = ground; this.list = []; this.max = 24; this.t = 0; this.on = true;
    const M = propMaterial({ key: 'car' }); this.kinds = [0, 1, 3, 4, 5].map((i) => { const m = new THREE.InstancedMesh(simpleCar(CARS[i]), M, 80); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, COLORS[0]); scene.add(m); return { m, spec: CARS[i] }; });
    const dot = (r) => new THREE.CircleGeometry(r, 10); this.lights = new THREE.InstancedMesh(dot(0.09), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), 400); this.lights.frustumCulled = false; scene.add(this.lights);
    const P = propMaterial(), many = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; scene.add(o); return o; }; this.poles = many(signalPole(), P, 160); this.arms = many(signalArm(), P, 160); this.hoods = many(signalHead(), P, 640); this.poles.castShadow = this.arms.castShadow = this.hoods.castShadow = true;
    this.bulbs = many(dot(0.135), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), 1920);
    this.masts = w.poles.map((p, id) => ({ id, x: p[0] / 10, z: p[1] / 10, h: p[2] / 100, arm: p[3] / 10, j: p[4], phase: p[5], heads: p[6].map((v) => v / 10) })); this.seen = null; this.shown = []; this.furniture = furnitureOf(w); this.furniture.on(() => { this.seen = null; }); this.id = 0;
    this.d = new THREE.Object3D(); this.c = new THREE.Color();
  }
  lane(ei, dir, li) { // offset polyline for one lane
    const e = this.w.edges[ei], p = e[9], n = p.length / 2, hw = e[6] / 10, lanes = Math.max(1, e[4]), per = e[5] ? lanes : Math.max(1, Math.floor(lanes / 2)), sh = e[5] && hw > 5 ? 1.6 : 0.5, lw = e[2] >= 5 ? hw : ((hw - sh) * 2) / lanes, off = e[5] ? hw - sh - lw * (0.5 + Math.min(li, per - 1)) : e[2] >= 5 ? hw * 0.45 : hw - sh - lw * (0.5 + Math.min(li, per - 1)), o = []; let s = 0;
    for (let k = 0; k < n; k++) { const q = dir > 0 ? k : n - 1 - k, a = dir > 0 ? Math.max(0, q - 1) : Math.min(n - 1, q + 1), b = dir > 0 ? Math.min(n - 1, q + 1) : Math.max(0, q - 1), dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1, x = p[2 * q] / 10 - (dz / l) * off, z = p[2 * q + 1] / 10 + (dx / l) * off; if (o.length) s += Math.hypot(x - o[o.length - 1][0], z - o[o.length - 1][1]); o.push([x, z, s]); } return o;
  }
  spawn(px, pz, any) {
    for (let t = 0; t < 12; t++) { const a = Math.random() * TAU, r = any ? 40 + Math.random() * 300 : 210 + Math.random() * 150, n = this.roads.nearest(px + Math.sin(a) * r, pz + Math.cos(a) * r, 5, 0); if (!n) continue; const e = this.w.edges[n.e]; if (e[2] === 5 && Math.random() < 0.6 || this.roads.len[n.e] < 14) continue; const dir = e[5] || Math.random() < 0.5 ? 1 : -1, li = Math.floor(Math.random() * 3), L = this.lane(n.e, dir, li), s = L[L.length - 1][2] * (0.15 + Math.random() * 0.5), q = this.at(L, s); if (Math.hypot(q[0] - px, q[1] - pz) < 38 || this.list.some((c) => Math.hypot(c.x - q[0], c.z - q[1]) < 13)) continue;
      const k = Math.random(), kind = k < 0.28 ? 0 : k < 0.62 ? 1 : k < 0.84 ? 2 : k < 0.97 ? 3 : 4; const c = { id: ++this.id, go: false, halt: 0, since: 0, side: 0, kind, col: Math.floor(Math.random() * 97), e: n.e, dir, li, L, s, v: e[7] * 0.3, x: q[0], z: q[1], h: q[2], y: 0, mood: 0.85 + Math.random() * 0.25, stun: 0, kx: 0, kz: 0, wait: 0, brake: false }; const hy = e[10]; c.y = hy ? hy[Math.floor(hy.length / 2)] / 100 : terrain(this.w, c.x, c.z); this.pick(c); this.list.push(c); return; }
  }
  at(L, s) { let i = 1; while (i < L.length - 1 && L[i][2] < s) i++; const a = L[i - 1], b = L[i], t = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
  pick(c) { // choose the next street and shape the turn
    c.go = false; c.halt = 0; c.since = 0;
    const e = this.w.edges[c.e], n = c.dir > 0 ? e[1] : e[0], end = this.at(c.L, c.L[c.L.length - 1][2]), opts = this.roads.out[n].filter(([i, d]) => !(i === c.e && d !== c.dir) && this.w.edges[i][2] < 6); if (!opts.length) { // dead end: turn round, unless it is one-way or the edge of the map
      if (e[5]) { c.next = null; c.cut = 0.6; return; } const L = this.lane(c.e, -c.dir, c.li); c.cut = Math.min(4, L[L.length - 1][2] * 0.3); c.next = { e: c.e, dir: -c.dir, L, turn: 3, n, side: 0, back: true }; return;
    }
    const per = e[5] ? e[4] : Math.max(1, e[4] >> 1), li = Math.min(c.li, per - 1); // lane 0 is the kerb lane: right turns from there, left turns from the inside
    let tot = 0; const W = opts.map(([i, d]) => { const L = this.lane(i, d, c.li), h = Math.atan2(L[1][0] - L[0][0], L[1][1] - L[0][1]), sd = wrap(h - end[2]), t = Math.abs(sd), k = t > 2.6 ? 0.01 : per > 1 && (sd < -0.5 && li > 0 || sd > 0.5 && li < per - 1) ? 0.002 : (t < 0.6 ? 4 : 1) * (this.w.edges[i][2] <= 4 ? 2.2 : 0.7) * (e[2] === 0 && this.w.edges[i][2] === 1 ? 0.12 : 1); tot += k; return [k, i, d, L, t]; }); let r = Math.random() * tot; const o = W.find((q) => (r -= q[0]) <= 0) || W[0]; c.next = { e: o[1], dir: o[2], L: o[3], turn: o[4], n, side: wrap(Math.atan2(o[3][1][0] - o[3][0][0], o[3][1][1] - o[3][0][1]) - end[2]) };
    const m = this.roads.out[n].length > 2 ? Math.min(7, c.L[c.L.length - 1][2] * 0.35, o[3][o[3].length - 1][2] * 0.35) : 0.6; c.cut = m; const q = this.roads.control(c.e, c.dir); if (q && q.kind < 4) c.cut = Math.max(0.6, Math.min(m, q.back + this.kinds[c.kind].spec.L / 2 - 0.4)); // never start the turn before the stop line
  }
  /** Should this car hold at its stop line? `to` is the distance from its bumper to the line. */
  obey(c, q, to, dt) {
    if (c.go || to < -1.5) return false; const at = to < 1.6 && c.v < 0.6; if (at) { c.halt += dt; c.since ||= this.t; }
    if (q.kind === CTL.SIGNAL) {
      const s = this.roads.phase(q.j, q.phase, this.t); if (s === 0 || s === 1 && to > c.v * 1.3) return true; if (to > 16) return false;
      if (!this.room(c)) return true; const left = c.next && c.next.side > 0.5; if (left && !this.clear(c, q, s === 1 ? 1.6 : 4)) return true; if (to < 1.5) c.go = true; return false;
    }
    if (q.kind <= CTL.ALLWAY) { if (c.halt < 1.2 || !this.room(c) || !this.clear(c, q, 4.5)) return true; c.go = true; return false; }
    if (to > 18) return false; if (!this.room(c) || !this.clear(c, q, q.kind === CTL.YIELD ? 3.6 : 3)) return true; if (to < 3) c.go = true; return false;
  }
  /** Is there space beyond the junction? Keeps the box clear. */
  room(c) { const n = c.next; if (!n || c.wait > 30) return true; const need = c.cut + this.kinds[c.kind].spec.L + 3; for (const o of this.list) if (o !== c && !o.arc && o.e === n.e && o.dir === n.dir && o.v < 1.2 && o.s - this.kinds[o.kind].spec.L / 2 < need) return false; return true; }
  /** Is there a gap in the traffic that has priority? Drivers accept smaller gaps the longer they wait. */
  clear(c, q, need) {
    const n = c.next; if (!n) return true; const N = this.w.nodes[n.n], nx = N[0] / 10, nz = N[1] / 10, right = n.side < -0.5, left = n.side > 0.5; need += Math.max(0, q.back - 4) / 5; need *= c.wait > 20 ? 0.45 : c.wait > 10 ? 0.7 : 1;
    const crosses = (h, o) => { const r = wrap(h - c.h), a = Math.abs(r); return a < 0.5 ? false : a > 2.4 ? left || o.next.side > 0.5 && (o.go || !!o.arc) : right ? r < 0 : true; }; // r < 0: coming from the left
    for (const o of this.list) {
      if (o === c || o.stun > 0 || !o.next || Math.abs(o.y - c.y) > 3) continue; const mine = o.e === c.e && o.dir === c.dir;
      if (o.arc && o.next.n === n.n) { const same = o.next.e === n.e && o.next.dir === n.dir; if (mine || o.arc.t > 0.7 && !same || c.wait > 25) continue; if (same || crosses(o.arc.a[2], o)) return false; continue; }
      let e = o.e, dir = o.dir, h = o.h, d = o.L[o.L.length - 1][2] - o.s, same = o.next.e === n.e && o.next.dir === n.dir, go = o.go;
      if (o.next.n !== n.n) { // one short block away counts too
        const f = this.w.edges[o.next.e]; if ((o.next.dir > 0 ? f[1] : f[0]) !== n.n || mine) continue; const l = o.next.L[o.next.L.length - 1]; d += l[2]; e = o.next.e; dir = o.next.dir; h = this.at(o.next.L, l[2])[2]; same = false; go = false; if (e === c.e && dir === c.dir) continue;
      } else if (mine) continue;
      if (d > 90) continue; const p = this.roads.control(e, dir);
      if (p && !go) { if (p.kind === CTL.SIGNAL) { if (this.roads.phase(p.j, p.phase, this.t) === 0) continue; } else if (p.kind === CTL.ALLWAY && q.kind === CTL.ALLWAY) { if (o.since && o.since < c.since && c.wait < 20) return false; continue; } else if (p.kind <= q.kind || q.kind === CTL.GIVE) continue; }
      if (!same && !crosses(h, o)) continue; if (o.v < 0.4 && !go) continue; if (d / Math.max(o.v, 4) < need) return false;
    }
    const p = this.near; if (p) { const dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz), v = p.speed ?? 0; if (d < 90 && Math.abs(p.y - c.y) < 3 && Math.cos(p.h - c.h) < 0.85) { if (d < 9 && c.wait < 12 || v > 1.5 && (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / (d || 1) > 0.8 && d / v < need) return false; } }
    return true;
  }
  update(dt, player, focus) {
    this.near = player;
    this.t += dt; const P = this.list, px = focus.x, pz = focus.z; if (this.on && P.length < this.max) this.spawn(px, pz, P.length < this.max * 0.6 && this.t < 3); while (P.length > (this.on ? this.max : 0)) P.pop();
    for (let i = P.length - 1; i >= 0; i--) {
      const c = P[i], d2 = (c.x - px) ** 2 + (c.z - pz) ** 2; if (d2 > 430 * 430 || c.dead) { P.splice(i, 1); continue; } const spec = this.kinds[c.kind].spec;
      if (c.stun > 0) { c.stun -= dt; c.x += c.kx * dt; c.z += c.kz * dt; c.h += c.kr * dt; const f = Math.exp(-dt * 2.2); c.kx *= f; c.kz *= f; c.kr *= f; c.y = this.ground.height(c.x, c.z, c.y); if (c.stun <= 0) { if (d2 > 90 * 90) c.dead = true; else c.stun = 1; } continue; }
      const e = this.w.edges[c.e], total = c.L[c.L.length - 1][2], left = total - c.cut - c.s; let want = e[7] * 0.447 * c.mood * 0.92, gap = 1e9; const node = c.dir > 0 ? e[1] : e[0]; // look ahead: lights, turns, cars
      const ctl = c.arc || left > 70 ? null : this.roads.control(c.e, c.dir);
      if (!c.arc && left < 70) {
        if (ctl) { const to = total - ctl.back - c.s - spec.L / 2, stop = this.obey(c, ctl, to, dt); if (stop) gap = Math.min(gap, Math.max(0, to - 0.6)); if (ctl.kind >= CTL.YIELD && !c.go) want = Math.min(want, Math.sqrt((ctl.kind === CTL.YIELD ? 25 : 49) + 5 * Math.max(0, to))); }
        if (c.next && c.next.turn > 0.5) want = Math.min(want, Math.sqrt(30 + 2 * 2.2 * Math.max(0, left))); if (!c.next) gap = Math.min(gap, left + 8);
      }
      if (c.next && (c.arc || left < 45)) { // the next block may be too short to brake in, so read its stop line from here
        const q = this.roads.control(c.next.e, c.next.dir), l = c.next.L[c.next.L.length - 1][2]; if (q && q.kind <= CTL.ALLWAY && l < 45) { const to = (c.arc ? (1 - c.arc.t) * c.arc.l - c.arc.m : total - c.s) + l - q.back - spec.L / 2; if (to > -1 && (q.kind || this.roads.phase(q.j, q.phase, this.t) !== 2 && to > c.v * 1.1)) gap = Math.min(gap, Math.max(q.kind ? 0.5 : 0, to - 0.6)); } // creep on, so the stop itself happens on that block
      }
      const fx = Math.sin(c.h), fz = Math.cos(c.h), look = 9 + c.v * 1.9, see = (x, z, L2, h, o) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz; if (f < 0 || f > look + L2) return; const s = Math.abs(dx * fz - dz * fx), cross = f < 14 && Math.cos(h - c.h) < 0.5 && Math.cos(h - c.h) > -0.8; if (Math.cos(h - c.h) < -0.8 && (s > 1.2 || o && c.id < o.id)) return; if (cross && o && (o.v < 0.3 && !o.arc && s > 1.9 || c.arc && (!o.arc || o.id > c.id) && (s > 1.5 || f > 7 || c.wait > 6 && f > 3))) return; if (s < 1.75 + f * 0.012 || s < 3.4 && cross) gap = Math.min(gap, f - L2 - spec.L / 2 - 2.2); };
      for (const o of P) if (o !== c && Math.abs(o.y - c.y) < 3) see(o.x, o.z, this.kinds[o.kind].spec.L / 2, o.h, o); if (player && Math.abs(player.y - c.y) < 3) see(player.x, player.z, player.spec.L / 2, player.h);
      if (gap < 1e8) want = Math.min(want, Math.sqrt(Math.max(0, gap) * 5.2)); c.brake = want < c.v - 0.4 || want < 0.3; c.v += clamp(want - c.v, -8 * dt, 2.3 * dt); if (c.v < 0.3 && gap < 2) { c.wait += dt; if (c.wait > 45) c.dead = d2 > 6400; } else c.wait = 0;
      let nx, nz, nh; if (c.arc) { const A = c.arc; A.t += (c.v * dt) / A.l; if (A.t >= 1) { c.e = c.next.e; c.dir = c.next.dir; c.L = c.next.L; c.s = A.m; c.arc = null; this.pick(c); continue; } const t = A.t, u = 1 - t; nx = u * u * A.a[0] + 2 * u * t * A.k[0] + t * t * A.b[0]; nz = u * u * A.a[1] + 2 * u * t * A.k[1] + t * t * A.b[1]; nh = Math.atan2(u * (A.k[0] - A.a[0]) + t * (A.b[0] - A.k[0]), u * (A.k[1] - A.a[1]) + t * (A.b[1] - A.k[1])); }
      else { c.s += c.v * dt; if (c.s >= total - c.cut) { if (!c.next) { c.dead = d2 > 3600 || c.wait > 3; c.v = 0; c.s = total - c.cut; c.wait += dt; continue; } const a = this.at(c.L, total - c.cut), b = this.at(c.next.L, c.cut), det = Math.sin(a[2]) * Math.cos(b[2]) - Math.cos(a[2]) * Math.sin(b[2]); let k = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (c.next.back) k = [k[0] + Math.sin(a[2]) * 7, k[1] + Math.cos(a[2]) * 7]; else if (Math.abs(det) > 0.2) { const q = ((b[0] - a[0]) * Math.cos(b[2]) - (b[1] - a[1]) * Math.sin(b[2])) / det; if (q > 0 && q < 40) k = [a[0] + Math.sin(a[2]) * q, a[1] + Math.cos(a[2]) * q]; } c.arc = { a, b, k, t: 0, l: Math.max(0.5, Math.hypot(k[0] - a[0], k[1] - a[1]) + Math.hypot(b[0] - k[0], b[1] - k[1])), m: c.cut }; continue; } [nx, nz, nh] = this.at(c.L, c.s); }
      c.x = nx; c.z = nz; c.h += wrap(nh - c.h) * Math.min(1, dt * 9); const y = this.ground.height(c.x, c.z, c.y); c.y += (y - c.y) * Math.min(1, dt * 16); const f = this.ground.height(c.x + fx * 1.5, c.z + fz * 1.5, c.y), r = this.ground.height(c.x - fx * 1.5, c.z - fz * 1.5, c.y); if (Math.abs(f - r) < 1.5) c.p = Math.atan2(f - r, 3);
    }
    if (player) this.collide(player);
  }
  collide(p) {
    for (const c of this.list) { if (Math.abs(c.y - p.y) > 2.2) continue; const S = this.kinds[c.kind].spec, reach = (p.spec.L + S.L) / 2 + 0.5; if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 > reach * reach) continue; let best = null;
      for (const i of [-1, -0.33, 0.33, 1]) for (const j of [-1, -0.33, 0.33, 1]) { const a = i * (p.spec.L / 2 - p.spec.W / 2), b = j * (S.L / 2 - S.W / 2), dx = p.x + Math.sin(p.h) * a - c.x - Math.sin(c.h) * b, dz = p.z + Math.cos(p.h) * a - c.z - Math.cos(c.h) * b, d = Math.hypot(dx, dz), dep = (p.spec.W + S.W) / 2 - d; if (dep > 0 && (!best || dep > best[2])) best = [dx / (d || 1), dz / (d || 1), dep, a]; }
      if (best) { const share = S.mass / (S.mass + p.spec.mass), n = p.bump(best[0], best[1], best[2] * share, best[3], 0.1); c.x -= best[0] * best[2] * (1 - share); c.z -= best[1] * best[2] * (1 - share); if (n > 1.2) { const k = n * clamp(p.spec.mass / S.mass, 0.3, 2.4) * 0.75; if (!(c.stun > 0)) { c.kx = Math.sin(c.h) * c.v * 0.5; c.kz = Math.cos(c.h) * c.v * 0.5; c.kr = 0; } c.kx -= best[0] * k; c.kz -= best[1] * k; c.kr = (c.kr || 0) + (Math.random() - 0.5) * n * 0.22; c.stun = 5; c.v = 0; } } }
  }
  draw(cam, night) {
    const cnt = this.kinds.map(() => 0), d = this.d; let l = 0; d.rotation.order = 'YXZ';
    for (const c of this.list) { if (c.police) continue; const K = this.kinds[c.kind], i = cnt[c.kind]++; d.position.set(c.x, c.y, c.z); d.rotation.set(-(c.p || 0), c.h, 0); d.scale.setScalar(1); d.updateMatrix(); K.m.setMatrixAt(i, d.matrix); K.m.setColorAt(i, COLORS[c.col % COLORS.length]);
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
