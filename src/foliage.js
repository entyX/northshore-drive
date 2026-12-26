// Leaves for trees near the camera, drawn once in code. The left half of the picture is a fir branch seen from above, lying
// from the trunk (left) to its tip; the right half is a clump of broad leaves. Red is where there is leaf, green is how light it is.
import * as THREE from 'three';
const N = 256, F = 512; // finished and drawing size of one half
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A round brush stroke whose width and lightness change along its length. */
function stroke(a, s, x0, y0, x1, y1, w0, w1, l0, l1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) + 1; for (let k = 0; k <= n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, w = w0 + (w1 - w0) * t, q = Math.ceil(w); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (i * i + j * j > w * w) continue; const u = Math.round(x + i), v = Math.round(y + j); if (u < 0 || v < 0 || u >= F || v >= F) continue; a[v * F + u] = 1; s[v * F + u] = l0 + (l1 - l0) * t; } }
}
function branch(a, s, r) {
  const mid = F / 2, wide = (u) => Math.min(1, 0.3 + u * 3.6) * (1 - u) ** 0.72 * 0.97 + 0.03; stroke(a, s, 0, mid, F * 0.96, mid, 5, 1.5, 0.3, 0.55);
  for (let i = 0; i < 54; i++) { const u = 0.015 + (i / 54) * 0.95, e = i % 2 ? 1 : -1, len = wide(u) * mid * (0.8 + 0.25 * r()), lean = 0.62 + 0.3 * r(), x0 = u * F, tone = 0.5 + 0.3 * r(), n = Math.ceil(len / 5.5); let x = x0, y = mid;
    for (let k = 0; k < n; k++) { const t = k / n, dx = Math.cos(1.25 - t * 0.5) * lean * 7, dy = e * 5.2, nx = x + dx, ny = y + dy; stroke(a, s, x, y, nx, ny, 1.5, 1.2, 0.36, 0.45); const h = Math.atan2(dy, dx), l = (17 + 8 * r()) * (1 - t * 0.45); for (const g of [-1, 1]) { const b = h + g * (0.75 + 0.35 * r()); stroke(a, s, x, y, x + Math.cos(b) * l, y + Math.sin(b) * l, 2, 0.8, tone * 0.75, tone + 0.28 * t + 0.12); } x = nx; y = ny; } }
}
function clump(a, s, r) {
  const n = 300; for (let i = 0; i < n; i++) { const d = r() ** 0.62 * 0.88, h = r() * 6.283, cx = F / 2 + Math.cos(h) * d * F / 2, cy = F / 2 + Math.sin(h) * d * F / 2, b = h + (r() - 0.5) * 2.6, L = 17 + r() * 13, tone = 0.38 + 0.5 * (i / n) + 0.14 * r(), c = Math.cos(b), q = Math.sin(b); if (cx < 32 || cy < 32 || cx > F - 32 || cy > F - 32) continue;
    for (let j = -Math.ceil(L); j <= L; j++) for (let k = -Math.ceil(L); k <= L; k++) { const u = (k * c + j * q) / L, v = (-k * q + j * c) / L; if (Math.abs(v) > 0.5 * (1 - u * u) * (1.1 - 0.35 * u)) continue; const p = Math.round(cy + j) * F + Math.round(cx + k); a[p] = 1; s[p] = Math.min(1, tone * (Math.abs(v) < 0.035 ? 1.14 : v > 0 ? 1 : 0.86)); } }
}
/** A limb that forks again and again, thinner each time. Angles are from the x axis. */
function fork(a, s, r, x, y, h, l, w, deep, bend = 0.5, lift = 0) {
  const n = 4; let px = x, py = y, g = h; for (let k = 0; k < n; k++) { g += (r() - 0.5) * bend * 0.6 + lift; const nx = px + (Math.cos(g) * l) / n, ny = py + (Math.sin(g) * l) / n, a0 = w * (1 - 0.1 * k), tone = 0.42 + 0.22 * r(); stroke(a, s, px, py, nx, ny, a0, a0 * 0.9, tone, tone); px = nx; py = ny; if (deep > 0 && k > 0 && r() < 0.85) fork(a, s, r, px, py, g + (r() < 0.5 ? -1 : 1) * (0.45 + 0.5 * r()), l * (0.5 + 0.22 * r()), Math.max(0.8, w * 0.55), deep - 1, bend, lift); }
  if (deep > 0) for (const e of [-1, 1]) fork(a, s, r, px, py, g + e * (0.2 + 0.35 * r()), l * (0.6 + 0.15 * r()), Math.max(0.8, w * 0.62), deep - 1, bend, lift);
}
/** A spray of bare twigs growing from the left edge, and a whole leafless tree standing on the bottom edge. */
const spray = (a, s, r) => { fork(a, s, r, 4, F / 2, 0, F * 0.36, 5, 4, 0.5); fork(a, s, r, F * 0.2, F / 2, 0.6, F * 0.25, 3.4, 3, 0.5); fork(a, s, r, F * 0.2, F / 2, -0.6, F * 0.25, 3.4, 3, 0.5); };
const whole = (a, s, r) => { stroke(a, s, F / 2, 8, F / 2 + 3, F * 0.42, 9.5, 6.5, 0.5, 0.5); for (let i = 0; i < 10; i++) { const y = F * (0.24 + 0.022 * i), e = i % 2 ? 1 : -1; fork(a, s, r, F / 2, y, Math.PI / 2 + e * (1.02 - i * 0.075 + 0.2 * r()), F * (0.2 + 0.012 * i), 4.6, 4, 0.45, -e * 0.03); } fork(a, s, r, F / 2 + 3, F * 0.42, Math.PI / 2, F * 0.24, 6, 4, 0.35); };
export const twigBytes = () => foliageBytes([spray, whole], 21);
/** Both halves side by side as red, green, blue, alpha bytes. */
export function foliageBytes(halves = [branch, clump], seed = 5) {
  const out = new Uint8Array(N * 2 * N * 4).fill(255);
  halves.forEach((draw, half) => { const a = new Float32Array(F * F), s = new Float32Array(F * F); draw(a, s, dice(seed + half)); let m = 0, c = 0; for (let i = 0; i < a.length; i++) if (a[i]) { m += s[i]; c++; } m /= c;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let cover = 0, tone = 0; for (const p of [0, 1, F, F + 1]) { const i = y * 2 * F + x * 2 + p; cover += a[i]; tone += a[i] ? s[i] : 0; } if (y < 3 || y > N - 4 || x > N - 4 || half && x < 3) cover = 0; const i = (y * N * 2 + x + half * N) * 4; out[i] = Math.round(cover * 63.75); out[i + 1] = Math.round((cover ? tone / cover : m) * 255); } });
  return { data: out, width: N * 2, height: N };
}
export function foliageTexture(bytes = foliageBytes()) { const { data, width, height } = bytes, t = new THREE.DataTexture(data, width, height); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
