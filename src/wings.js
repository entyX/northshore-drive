// Splits building footprints into rectangular wings. Shared by the browser and the measuring script,
// so measured roofs always line up with the drawn ones.
export const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

/** Splits an L/T/U-shaped house into wings, each with its own ridge. */
export function wings(r) {
  let L = 0, a = 0, per = 0; const n = r.length; for (let i = 0; i < n; i++) { const p = r[i], q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); per += l; if (l > L) { L = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  const c = Math.cos(a), s = Math.sin(a), R = r.map(([x, z]) => [x * c + z * s, -x * s + z * c]); let ok = 0;
  for (let i = 0; i < n; i++) { const p = R[i], q = R[(i + 1) % n], dx = Math.abs(q[0] - p[0]), dz = Math.abs(q[1] - p[1]), l = Math.hypot(dx, dz); if (Math.min(dx, dz) < 0.16 * l) ok += l; }
  if (ok < per * 0.85) return null;
  const snap = (v) => { v = v.sort((x, y) => x - y); const o = [v[0]]; for (const x of v) if (x - o[o.length - 1] > 0.7) o.push(x); o[o.length - 1] = Math.max(o[o.length - 1], v[v.length - 1]); return o; };
  const X = snap(R.map((p) => p[0])), Z = snap(R.map((p) => p[1])), nx = X.length - 1, nz = Z.length - 1; if (nx < 1 || nz < 1 || nx > 11 || nz > 11) return null;
  const cell = [], cov = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { cell.push(inside(R, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2)); cov.push(false); }
  const out = []; for (let it = 0; it < 6; it++) { let best = null, ba = 5;
    for (let i0 = 0; i0 < nx; i0++) for (let j0 = 0; j0 < nz; j0++) { let lim = nz; for (let i1 = i0; i1 < nx; i1++) { let fresh = 0; for (let j = j0; j < lim; j++) if (!cell[j * nx + i1]) { lim = j; break; } if (lim <= j0) break; for (let i = i0; i <= i1; i++) for (let j = j0; j < lim; j++) if (!cov[j * nx + i]) fresh += (X[i + 1] - X[i]) * (Z[j + 1] - Z[j]); const A = (X[i1 + 1] - X[i0]) * (Z[lim] - Z[j0]); if (fresh > 3 && Math.min(X[i1 + 1] - X[i0], Z[lim] - Z[j0]) > 1.5 && A > ba) { ba = A; best = [i0, i1, j0, lim]; } } }
    if (!best) break; let [i0, i1, j0, j1] = [99, -1, 99, -1]; // keep only the part no earlier wing covers
    for (let i = best[0]; i <= best[1]; i++) for (let j = best[2]; j < best[3]; j++) { if (!cov[j * nx + i]) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } cov[j * nx + i] = true; } out.push([X[i0], X[i1 + 1], Z[j0], Z[j1 + 1]]); }
  if (!out.length) out.push([X[0], X[nx], Z[0], Z[nz]]); // too small to split
  return { out, back: (x, z) => [x * c - z * s, x * s + z * c] };
}
