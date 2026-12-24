// Real ground heights from the 1 m lidar grid (npm run photo:fetch), used by build-map.mjs when present.
// The difference to the coarse elevation tiles is stored on a 2 m grid and carried smoothly across gaps
// (under buildings, over water, past the edge of the scan), so there is never a step where the scan ends.
import { existsSync, readFileSync } from 'node:fs';
const FILE = new URL('../data/raw/lidar/ground.bin', import.meta.url), X0 = -5440, Z0 = -8000, W = 8960, H = 11840, S = 2;
/** Returns (x, z) => metres to add to `dem`, or null without lidar. */
export function lidarCorrection(dem) {
  if (!existsSync(FILE)) return null; const b = readFileSync(FILE), g = new Uint16Array(b.buffer, b.byteOffset, b.length / 2);
  let w = W / S, h = H / S, v = new Float32Array(w * h), k = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, n = 0; for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) { const u = g[(j * S + q) * W + i * S + p]; if (u) { s += (u - 10000) / 100; n++; } } if (n) { const d = s / n - dem(X0 + (i + 0.5) * S, Z0 + (j + 0.5) * S); if (Math.abs(d) < 25) { v[j * w + i] = d; k[j * w + i] = 1; } } }
  const levels = [{ w, h, v, k }]; while (w > 1 || h > 1) { // averages of known cells, coarser and coarser
    const a = levels[levels.length - 1], W2 = (w + 1) >> 1, H2 = (h + 1) >> 1, V = new Float32Array(W2 * H2), K = new Float32Array(W2 * H2); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, t = (j >> 1) * W2 + (i >> 1); V[t] += a.v[q] * a.k[q]; K[t] += a.k[q]; } for (let t = 0; t < V.length; t++) if (K[t]) { V[t] /= K[t]; K[t] = Math.min(1, K[t]); } levels.push({ w: W2, h: H2, v: V, k: K }); w = W2; h = H2; }
  const sample = (a, x, y) => { x = Math.min(a.w - 1, Math.max(0, x)); y = Math.min(a.h - 1, Math.max(0, y)); const i = Math.min(a.w - 2, Math.floor(x)), j = Math.min(a.h - 2, Math.floor(y)); if (i < 0 || j < 0) return a.v[Math.max(0, j) * a.w + Math.max(0, i)]; const f = x - i, e = y - j, q = j * a.w + i; return (a.v[q] * (1 - f) + a.v[q + 1] * f) * (1 - e) + (a.v[q + a.w] * (1 - f) + a.v[q + a.w + 1] * f) * e; };
  for (let l = levels.length - 2; l >= 0; l--) { const a = levels[l], up = levels[l + 1]; for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) { const q = j * a.w + i; if (!a.k[q]) a.v[q] = sample(up, (i - 0.5) / 2, (j - 0.5) / 2); } } // fill gaps from the coarser level
  const top = levels[0]; return (x, z) => sample(top, (x - X0) / S - 0.5, (z - Z0) / S - 0.5);
}
