// The two halves of a divided street are mapped as separate lines, often closer together than their lanes are wide.
// This moves each half outwards by its share of the overlap, eased in along the street, and takes whatever joins it along.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), SLOPE = 0.06, MOST = 2.4, FADE = 22, CELL = 40;
/** edges need d = [x, z, 0, metres along], cls, oneway, hw, a, b. Returns [streets moved, longest move]. */
export function partHalves(edges, nodes) {
  const half = (e) => e.oneway && e.cls <= 4 && !e.round, G = new Map(), put = (k, v) => (G.get(k) || G.set(k, []).get(k)).push(v);
  for (const e of edges) if (half(e)) for (let k = 1; k < e.d.length; k++) { const a = e.d[k - 1], b = e.d[k], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, r = 24; for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++) put(`${i},${j}`, [e, a, b]); }
  /** Overlap with the opposite half at a point travelled in direction u. */
  const lack = (e, x, z, ux, uz) => { let D = 1e9, w = 0; for (const [f, a, b] of G.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) { if (f === e || Math.abs((f.level || 0) - (e.level || 0)) > 0) continue; const vx = b[0] - a[0], vz = b[1] - a[1], l = Math.hypot(vx, vz); if (l < 0.05) continue; const t = ((x - a[0]) * vx + (z - a[1]) * vz) / l / l; if (t < -0.02 || t > 1.02 || (vx * ux + vz * uz) / l > -0.85) continue; const d = (x - a[0] - vx * t) * -uz + (z - a[1] - vz * t) * ux; if (d > -0.5 && d < D) { D = d; w = f.hw; } } return w ? e.hw + w + 0.15 - D : 0; };
  const heading = (e, end) => { const D = e.d, n = D.length, a = end ? D[Math.max(0, n - 4)] : D[0], b = end ? D[n - 1] : D[Math.min(n - 1, 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // which piece of a street carries on into which
  const next = new Map(), prev = new Map(); nodes.forEach((n, i) => { const I = n.e.filter((j) => half(edges[j]) && edges[j].b === i), O = n.e.filter((j) => half(edges[j]) && edges[j].a === i), L = []; for (const p of I) for (const q of O) { if (p === q) continue; const u = heading(edges[p], true), v = heading(edges[q], false); L.push([u[0] * v[0] + u[1] * v[1] - Math.abs(edges[p].hw - edges[q].hw) * 0.01, p, q]); } L.sort((a, b) => b[0] - a[0]); for (const [c, p, q] of L) if (c > 0.85 && !next.has(p) && !prev.has(q)) { next.set(p, q); prev.set(q, p); } });
  const push = nodes.map(() => [0, 0]), way = nodes.map(() => null), own = new Map(), seen = new Set(); let moved = 0, most = 0;
  edges.forEach((e0, i0) => {
    if (!half(e0) || seen.has(i0)) return; let i = i0; const ring = new Set([i]); while (prev.has(i) && !ring.has(prev.get(i))) { i = prev.get(i); ring.add(i); } const C = []; for (let j = i; j !== undefined && !seen.has(j); j = next.get(j)) { seen.add(j); C.push(j); }
    const P = []; let s = 0; C.forEach((j, c) => { const D = edges[j].d; D.forEach((p, k) => { if (k) s += Math.hypot(p[0] - D[k - 1][0], p[1] - D[k - 1][1]); P.push({ j, k, s, x: p[0], z: p[1] }); }); });
    P.forEach((p, k) => { let a = k, b = k; while (a > 0 && p.s - P[a].s < 4) a--; while (b < P.length - 1 && P[b].s - p.s < 4) b++; const dx = P[b].x - P[a].x, dz = P[b].z - P[a].z, l = Math.hypot(dx, dz) || 1; p.u = [dx / l, dz / l]; p.v = clamp(lack(edges[p.j], p.x, p.z, dx / l, dz / l) / 2, 0, MOST); });
    if (P.every((p) => p.v < 0.05)) return; const end = P[P.length - 1].s, W = P.map((p) => p.v);
    for (let k = 1; k < P.length; k++) W[k] = Math.max(W[k], W[k - 1] - (P[k].s - P[k - 1].s) * SLOPE); for (let k = P.length - 2; k >= 0; k--) W[k] = Math.max(W[k], W[k + 1] - (P[k + 1].s - P[k].s) * SLOPE);
    P.forEach((p, k) => { W[k] = Math.min(W[k], p.s * SLOPE, (end - p.s) * SLOPE); }); const V = P.map((p, k) => { let t = 0, n = 0; for (let q = k; q >= 0 && p.s - P[q].s < 12; q--) { const g = 12 - (p.s - P[q].s); t += W[q] * g; n += g; } for (let q = k + 1; q < P.length && P[q].s - p.s < 12; q++) { const g = 12 - (P[q].s - p.s); t += W[q] * g; n += g; } return Math.min(t / n, p.s * SLOPE, (end - p.s) * SLOPE); });
    P.forEach((p, k) => { const v = [-p.u[1] * V[k], p.u[0] * V[k]]; (own.get(p.j) || own.set(p.j, []).get(p.j))[p.k] = v; most = Math.max(most, V[k]); }); moved += C.length;
    C.forEach((j, c) => { const e = edges[j], o = own.get(j); if (c) { push[e.a][0] += o[0][0]; push[e.a][1] += o[0][1]; way[e.a] = heading(e, false); } });
  });
  edges.forEach((e, i) => {
    const A = push[e.a], B = push[e.b], o = own.get(i); if (!o && !A[0] && !A[1] && !B[0] && !B[1]) return; const D = e.d, len = D[D.length - 1][3], n = D.length - 1, side = (n, end) => { const u = heading(e, end), v = way[n]; return !o && v && Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.8; }, /* a slip road runs beside the street at first: it goes along in full, then eases back */ g0 = side(e.a, false), h0 = side(e.b, true), fade = (q, on) => (on ? Math.min(1, Math.max(0, (len - q) / (len * 0.55))) : Math.max(0, 1 - q / Math.min(FADE, len))), ra = [A[0] - (o?.[0][0] || 0), A[1] - (o?.[0][1] || 0)], rb = [B[0] - (o?.[n][0] || 0), B[1] - (o?.[n][1] || 0)]; let s = 0;
    const N = D.map((p, k) => { const g = fade(p[3], g0), h = fade(len - p[3], h0); return [p[0] + (o?.[k][0] || 0) + ra[0] * g + rb[0] * h, p[1] + (o?.[k][1] || 0) + ra[1] * g + rb[1] * h]; });
    e.d = N.map((p, k) => { if (k) s += Math.hypot(p[0] - N[k - 1][0], p[1] - N[k - 1][1]); return [p[0], p[1], 0, s]; }); e.len = s; e.moved = true;
  });
  nodes.forEach((n, i) => { n.x += push[i][0]; n.z += push[i][1]; }); return [moved, +most.toFixed(2)];
}
