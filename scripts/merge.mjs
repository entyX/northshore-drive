// OpenStreetMap joins a ramp to the middle of the road it leaves. Real lanes lie side by side there, so each branch is moved
// sideways at the node until together they fill the width of the shared road, and drifts back to its mapped line.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const softMax = (a, b, k = 1.5) => (a + b + Math.sqrt((a - b) ** 2 + k * k)) / 2;
const REACH = 260, dot = (a, b) => a[0] * b[0] + a[1] * b[1];

/** Changes the points of the edges. Marks edges with `ra` and `rb`: S shared road, M main branch, R ramp, L and T left and right halves of a split. */
export function alignMerges(edges, nodes) {
  const streets = nodes.map((n) => n.e.filter((i) => edges[i].cls <= 5)), done = { merges: 0, splits: 0 };
  const from = (e, n) => (e.a === n ? e.d : [...e.d].reverse()), mapped = edges.map((e) => e.d), before = (i, n) => (edges[i].a === n ? mapped[i] : [...mapped[i]].reverse());
  const heading = (D, reach = 15) => { let k = 1; while (k < D.length - 1 && Math.hypot(D[k][0] - D[0][0], D[k][1] - D[0][1]) < reach) k++; const x = D[k][0] - D[0][0], z = D[k][1] - D[0][1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  /** Points from the node along an edge and whatever carries straight on after it. */
  const chain = (i, n) => {
    const o = []; let len = 0, e = edges[i], own = 0; const seen = new Set();
    for (;;) {
      seen.add(e); const D = from(e, n); for (const p of D) { const q = o.at(-1), l = q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0; if (q && l < 0.05) continue; len += l; o.push([p[0], p[1], len]); } if (!own) own = o.length;
      if (len > REACH) break; n = e.a === n ? e.b : e.a; const L = o.length, a = o[Math.max(0, L - 3)], b = o[L - 1], u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / u, (b[1] - a[1]) / u]; let best = null, top = 0.9;
      for (const j of streets[n]) { const f = edges[j]; if (seen.has(f) || f.oneway !== e.oneway) continue; const v = dot(heading(from(f, n)), t) - Math.abs(f.hw - e.hw) * 0.01; if (v > top) { top = v; best = f; } } if (!best) break; e = best;
    } return o;
  };
  const at = (C, s) => { let k = 1; while (k < C.length - 1 && C[k][2] < s) k++; const a = C[k - 1], b = C[k], l = b[2] - a[2] || 1, t = clamp((s - a[2]) / l, 0, 1), x = (b[0] - a[0]) / l, z = (b[1] - a[1]) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, x, z]; };
  const foot = (C, x, z) => { let best = null; for (let k = 1; k < C.length; k++) { const a = C[k - 1], b = C[k], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l / l, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (!best || d < best.d - 1e-6) best = { d, s: a[2] + l * t, x: px, z: pz, ux: dx / l, uz: dz / l, end: k === C.length - 1 && t === 1 }; } best.side = (x - best.x) * -best.uz + (z - best.z) * best.ux; return best; };
  /** The edge and what simply continues it: splits in the data where only a tag changes. A few metres of ramp between two merges count too. */
  const run = (i, n) => {
    const o = []; let len = 0; for (;;) { const e = edges[i], fwd = e.a === n; o.push([e, fwd, len]); len += e.len; n = fwd ? e.b : e.a; const l = streets[n]; if (len > REACH || nodes[n].sig || l.length !== 2) return { o, len, hold: len < 15 && l.length === 3 && !nodes[n].sig }; const j = l.find((k) => k !== i); if (j === undefined || edges[j].oneway !== e.oneway || edges[j].round || o.some((q) => q[0] === edges[j])) return { o, len }; i = j; }
  };
  /** Moves the points along a run with fn(point, metres from the node), fading out before its far end. */
  const move = (i, n, fn) => {
    const { o, len, hold } = run(i, n), at0 = o.map(([e, fwd, s0]) => e.d.map((p) => { const s = s0 + (fwd ? p[3] : e.len - p[3]), q = fn(p, s); if (!q) return p; const w = hold ? 1 : 1 - ease((s / len - 0.4) / 0.6); return [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w]; }));
    o.forEach(([e], k) => { const D = at0[k]; let s = 0; e.d = D.map((p, q) => { if (q) s += Math.hypot(p[0] - D[q - 1][0], p[1] - D[q - 1][1]); return [p[0], p[1], 0, s]; }); e.len = s; e.moved = true; }); return len;
  };
  const role = (i, n, r) => { edges[i][edges[i].a === n ? 'ra' : 'rb'] = r; };
  const wide = (n) => Math.max(0, ...streets[n].map((i) => edges[i].hw));
  nodes.map((_, n) => n).filter((n) => streets[n].length === 3).sort((p, q) => wide(q) - wide(p) || p - q).forEach((n) => {
    const N = nodes[n], l = streets[n]; if (l.length !== 3 || N.sig || l.some((i) => edges[i].a === edges[i].b || edges[i].round)) return;
    const H = l.map((i) => heading(before(i, n))), k = [0, 1, 2].find((s) => { const [a, b] = [0, 1, 2].filter((q) => q !== s); return dot(H[s], H[a]) < -0.8 && dot(H[s], H[b]) < -0.8 && dot(H[a], H[b]) > 0.75; }); if (k === undefined) return;
    const S = edges[l[k]]; let [a, b] = [0, 1, 2].filter((q) => q !== k).map((q) => l[q]); if (!edges[a].oneway || !edges[b].oneway) return;
    const e0 = from(S, n)[0], ox = e0[0] - N.x, oz = e0[1] - N.z; if (Math.hypot(ox, oz) > 0.05) for (const i of [a, b]) { const L = Math.min(run(i, n).len, 160); move(i, n, (p, s) => { const u = 1 - ease(s / L); return [p[0] + ox * u, p[1] + oz * u]; }); } // the shared road was itself moved
    const A0 = chain(a, n), B0 = chain(b, n), far = Math.min(A0.at(-1)[2], B0.at(-1)[2], 60), pa = at(A0, far), pb = at(B0, far), sideOfB = Math.sign((pb[0] - pa[0]) * -pa[3] + (pb[1] - pa[1]) * pa[2]) || 1;
    if (!S.oneway) { // a two-way road opens into two carriageways
      if ((edges[a].a === n) === (edges[b].a === n)) return; const need = S.hw * 2 - edges[a].hw - edges[b].hw; if (need <= 0) return;
      const half = (C, O, sg) => (p, s) => { if (s > 150) return null; const q = at(O, s), c = at(C, s), mx = (c[0] + q[0]) / 2, mz = (c[1] + q[1]) / 2, h = Math.hypot(c[0] - q[0], c[1] - q[1]) / 2; let ux = c[2] + q[2], uz = c[3] + q[3]; const m = Math.hypot(ux, uz) || 1; ux /= m; uz /= m; const t = h > need / 2 + 3 ? h : softMax(h, need / 2, 0.6); const v = t * sg + (sideOfB * (edges[a].hw - edges[b].hw)) / 2 * (1 - ease(s / 60)); return t === h && s > 60 ? null : [mx - uz * v, mz + ux * v]; };
      const fa = half(A0, B0, -sideOfB), fb = half(B0, A0, sideOfB); move(a, n, fa); move(b, n, fb); role(l[k], n, 'S'); role(a, n, sideOfB > 0 ? 'L' : 'T'); role(b, n, sideOfB > 0 ? 'T' : 'L'); done.splits++; return;
    }
    const flows = [l[k], a, b].map((i) => (edges[i].a === n ? 1 : -1)); if (flows[1] !== flows[2] || flows[0] === flows[1]) return;
    const straight = (i) => -dot(H[k], H[l.indexOf(i)]); let sg = sideOfB; if (edges[b].hw > edges[a].hw + 0.1 || Math.abs(edges[b].hw - edges[a].hw) <= 0.1 && (edges[b].cls < edges[a].cls || edges[b].cls === edges[a].cls && straight(b) > straight(a))) { [a, b] = [b, a]; sg = -sg; }
    const M = edges[a], R = edges[b], shift = Math.max(0, S.hw - M.hw), fade = Math.min(run(a, n).len * 0.95, 40 + shift * 22), grow = S.cls <= 1 && M.cls <= 1 ? 0.13 : 0.6, C0 = chain(a, n);
    if (shift > 0.05) { // the main branch often already leans away from the ramp; count that towards the shift
      const [hx, hz] = H[k], o = C0[0]; let lean = 0; const leans = C0.map((p) => { if (p[2] < 90) lean = Math.max(lean, ((p[0] - o[0]) * hz - (p[1] - o[1]) * hx) * -sg); return [p[2], lean]; }), leanAt = (s) => { let q = 1; while (q < leans.length - 1 && leans[q][0] < s) q++; const [a0, a1] = leans[q - 1], [b0, b1] = leans[q]; return a1 + (b1 - a1) * clamp((s - a0) / (b0 - a0 || 1), 0, 1); };
      move(a, n, (p, s) => { if (s > fade) return null; const c = at(C0, s), v = shift * (1 - ease(s / fade)) - leanAt(s), u = -sg * (s < 1 ? shift : v > 4 ? v : softMax(v, 0, 0.8) - 0.4 * (1 - clamp(v / 4, 0, 1))); return [p[0] - c[3] * u, p[1] + c[2] * u]; });
    }
    const C = chain(a, n), want = Math.max(0, S.hw * 2 - M.hw - R.hw - (shift > 0 ? 0 : S.hw - M.hw));
    const loose = chain(b, n).find((p) => { if (p[2] < 15) return false; const f = foot(C, p[0], p[1]); return f.side * sg > want + 1.5; })?.[2] ?? REACH; // from here on the ramp is on its own, even if the road crosses it later
    move(b, n, (p, s) => {
      if (s > REACH - 20) return null; const f = foot(C, p[0], p[1]), d = f.side * sg; if (f.end || s > 40 && f.s < s * 0.5) return null; // the ramp has turned away
      const top = want + 0.2 + grow * s + 0.0015 * s * s, side = softMax(d, want, 1.2), out = s > loose ? 0 : Math.max(0, side - d) * (1 - ease((f.s - C.at(-1)[2] + 60) / 60)) * (1 - ease((s - REACH + 80) / 60)), far = Math.max(0, side - Math.max(top, want)), back = ((far * 3) / (far + 3)) * (1 - ease((s - 30) / 70)), by = (out - back) * sg;
      return [p[0] - f.uz * by, p[1] + f.ux * by];
    });
    role(l[k], n, 'S'); role(a, n, 'M'); role(b, n, 'R'); done.merges++;
  });
  for (const e of edges) if (e.moved) { const old = e.pts, ll = e.ll; e.pts = e.d.map((p) => [p[0], p[1]]); const s0 = [0]; for (let k = 1; k < old.length; k++) s0.push(s0[k - 1] + Math.hypot(old[k][0] - old[k - 1][0], old[k][1] - old[k - 1][1])); let c = 0; const at0 = []; old.forEach((p, k) => { if (k) c += Math.max(1, Math.ceil((s0[k] - s0[k - 1]) / 6)); at0.push(c); }); e.ll = e.pts.map(() => ''); ll.forEach((v, k) => { e.ll[at0[k]] = v; }); }
  return done;
}
/** [node, shared road, left or main branch, right branch or ramp, side of the ramp: 1 right, -1 left, 0 a road that splits] */
export function mergeList(edges, nodes) {
  const o = []; nodes.forEach((N, n) => { const by = {}; for (const i of N.e) { const r = edges[i].a === n ? edges[i].ra : edges[i].rb; if (r) by[r] = i; } if (by.S === undefined) return; if (by.L !== undefined && by.T !== undefined) o.push([n, by.S, by.L, by.T, 0]); else if (by.M !== undefined && by.R !== undefined) {
    const p = (i, k) => { const d = edges[i].d; return edges[i].a === n ? d[k] : d[d.length - 1 - k]; }, m0 = p(by.M, 0), m1 = p(by.M, 1), r0 = p(by.R, 0); o.push([n, by.S, by.M, by.R, (r0[0] - m0[0]) * -(m1[1] - m0[1]) + (r0[1] - m0[1]) * (m1[0] - m0[0]) >= 0 ? 1 : -1]); } }); return o;
}
/** A ramp and its road share one surface until they part, so the ramp takes the road's height there and returns to its own grade afterwards. */
export function levelMerges(edges, nodes, GRADE = 0.03) {
  const from = (e, n) => (e.a === n ? e.d : [...e.d].reverse()), done = [];
  for (const [n, , a, b, side] of mergeList(edges, nodes)) {
    if (!side) continue; const M = [], seen = new Set([a]); let m = n, e = edges[a]; for (let len = 0; ;) { for (const p of from(e, m)) M.push(p); len += e.len; m = e.a === m ? e.b : e.a; const next = nodes[m].e.filter((j) => edges[j].cls <= edges[a].cls && !seen.has(j) && edges[j].oneway); if (len > 300 || !next.length) break; const j = next.sort((p, q) => edges[p].cls - edges[q].cls || edges[q].hw - edges[p].hw)[0]; seen.add(j); e = edges[j]; }
    const foot = (p) => { let best = null; for (let k = 1; k < M.length; k++) { const c = M[k - 1], d = M[k], dx = d[0] - c[0], dz = d[1] - c[1], l2 = dx * dx + dz * dz; if (l2 < 0.01) continue; const t = clamp(((p[0] - c[0]) * dx + (p[1] - c[1]) * dz) / l2, 0, 1), h = Math.hypot(p[0] - c[0] - dx * t, p[1] - c[1] - dz * t); if (!best || h < best[0]) best = [h, c[2] + (d[2] - c[2]) * t]; } return best; };
    let i = b, at = n, s0 = 0, gap = 0, open = false, end = 0, off = 0, worst = 0; const path = [], plan = [];
    for (;;) { // measure how far the ramp is off while the two still touch
      const r = edges[i]; path.push(i); for (const p of from(r, at)) { const s = s0 + (r.a === at ? p[3] : r.len - p[3]); if (!open) { const [h, y] = foot(p); if (h > edges[a].hw + r.hw + 1) { open = true; end = s; off = gap; } else { gap = y - p[2]; worst = Math.abs(gap) > Math.abs(worst) ? gap : worst; } } plan.push([p, s, open ? null : gap]); }
      s0 += r.len; at = r.a === at ? r.b : r.a; const next = nodes[at].e.filter((j) => j !== i && edges[j].cls < 10); if (next.length !== 1 || path.length > 6 || open && s0 > end + Math.abs(off) / GRADE * 1.5) break; i = next[0]; }
    if (Math.abs(worst) < 0.12) continue; const L = Math.max(20, Math.min(s0 - end, (Math.abs(off) / GRADE) * 1.5));
    for (const [p, s, g] of plan) p[2] += g ?? off * (1 - ease((s - end) / L)); for (const j of path) { const r = edges[j]; for (const [q, p] of [[r.a, r.d[0]], [r.b, r.d.at(-1)]]) if (q !== n && nodes[q].e.every((v) => path.includes(v))) nodes[q].h = p[2]; } done.push([n, worst.toFixed(2), Math.round(end), Math.round(L), Math.round(s0)]);
  } return done;
}
