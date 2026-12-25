// Bridges for people. Their heights are first worked out on bare ground, before road embankments are built up around them.
// Here they are fitted to the finished ground: a pavement on a road bridge lies level with that road, and every other end meets its path.
const near = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), a[2] + (b[2] - a[2]) * t, dx, dz]; };
/** comps are groups of joined bridges, groundAt the finished ground. Returns what was changed. */
export function levelFootDecks({ edges, nodes, comps, groundAt }) {
  const C = 40, grid = new Map(), done = { groups: 0, beside: 0, raised: 0, most: 0 };
  edges.forEach((f, j) => { if (f.bridge && f.cls <= 6) for (let k = 1; k < f.d.length; k++) { const key = `${Math.floor(f.d[k][0] / C)},${Math.floor(f.d[k][1] / C)}`; (grid.get(key) || grid.set(key, []).get(key)).push([j, k]); } });
  /** Height of a road deck running alongside, if there is one. */
  const beside = (e, x, z, ux, uz) => { let best = 1e9, h; const gx = Math.floor(x / C), gz = Math.floor(z / C); for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const [j, k] of grid.get(`${gx + q},${gz + r}`) || []) { const f = edges[j]; if (f.level !== e.level) continue; const [d, y, dx, dz] = near(x, z, f.d[k - 1], f.d[k]); if (d - f.hw - e.hw < (e.cls === 12 ? 2 : 4) && d < best && Math.abs(dx * ux + dz * uz) > 0.92 * Math.hypot(dx, dz)) { best = d; h = y; } } return h; };
  for (const c of comps) {
    if (!c.e.every((i) => edges[i].cls >= 7)) continue; const held = new Map(), P = [], at = new Map(), ends = new Set(c.e.flatMap((i) => [edges[i].a, edges[i].b])); // each point of each deck, joined at the nodes
    const id = (i, k) => { const e = edges[i], n = k === 0 ? e.a : k === e.d.length - 1 ? e.b : -1, key = n >= 0 ? `n${n}` : `${i},${k}`; let v = at.get(key); if (v === undefined) { v = P.length; at.set(key, v); P.push({ x: e.d[k][0], z: e.d[k][1], h: e.d[k][2], n, by: [], add: 0 }); } return v; };
    for (const i of c.e) { const e = edges[i]; for (let k = 1; k < e.d.length; k++) { const a = id(i, k - 1), b = id(i, k), l = Math.max(0.5, e.d[k][3] - e.d[k - 1][3]); P[a].by.push([b, 1 / l]); P[b].by.push([a, 1 / l]); }
      if (e.cls >= 10) for (let k = 0; k < e.d.length; k++) { const p = e.d[Math.max(0, k - 1)], q = e.d[Math.min(e.d.length - 1, k + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, h = beside(e, e.d[k][0], e.d[k][1], (q[0] - p[0]) / l, (q[1] - p[1]) / l); if (h !== undefined) { held.set(id(i, k), h); done.beside++; } } }
    const meet = [...ends].filter((n) => nodes[n].e.some((j) => !edges[j].bridge)), off = meet.filter((n) => { const v = at.get(`n${n}`); return held.has(v) && Math.abs(held.get(v) - groundAt(nodes[n].x, nodes[n].z)) >= 1.5; });
    if (off.length > 1 && off.length === meet.length) held.clear(); // a trail with a bridge of its own next to the road's
    for (const n of ends) { const v = at.get(`n${n}`), meets = nodes[n].e.some((j) => !edges[j].bridge), g = groundAt(nodes[n].x, nodes[n].z); if (held.has(v) && Math.abs(held.get(v) - g) < 1.5 || !held.has(v) && (meets || nodes[n].e.length === 1) && g > P[v].h - (meets ? 1.5 : 0)) held.set(v, g); }
    if (!held.size) continue; for (const [v, h] of held) P[v].add = h - P[v].h; const free = P.filter((_, v) => !held.has(v)); for (const p of free) p.least = Math.max(0, groundAt(p.x, p.z) + 0.03 - p.h); const mean = [...held.keys()].reduce((s, v) => s + P[v].add, 0) / held.size; for (const p of free) p.add = mean;
    for (let it = 0; it < 1200 && free.length; it++) for (const p of free) { let s = 0, w = 0; for (const [q, k] of p.by) { s += P[q].add * k; w += k; } if (w) p.add = Math.max(p.least, s / w); }
    let most = 0; for (const p of P) { most = Math.max(most, Math.abs(p.add)); } if (most < 0.05) continue; done.groups++; done.most = Math.max(done.most, most); if (P.some((p) => p.add > 0.3)) done.raised++;
    for (const i of c.e) edges[i].d.forEach((p, k) => { p[2] = P[id(i, k)].h + P[id(i, k)].add; }); for (const n of ends) nodes[n].h = P[at.get(`n${n}`)].h + P[at.get(`n${n}`)].add;
  }
  return done;
}
