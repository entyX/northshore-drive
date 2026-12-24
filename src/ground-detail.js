// Close-up detail for the ground: one repeating picture, drawn once in code. Red is grass blades, green is soil and gravel,
// blue is concrete grain. Every channel averages to middle grey, so from far away it changes nothing.
import * as THREE from 'three';
const SIZE = 512;
/** Small repeatable random numbers. */
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Short strokes, dark ones first, that wrap round the edges. */
function blades(v, r) {
  v.fill(0.2); const n = 15000;
  for (let i = 0; i < n; i++) {
    let x = r() * SIZE, y = r() * SIZE, a = r() * 6.283; const l = 9 + r() * 17, bend = (r() - 0.5) * 0.09, tone = 0.18 + 0.72 * (i / n) ** 0.8 * (0.55 + 0.45 * r());
    for (let k = 0; k < l; k++) { const t = tone * (0.6 + 0.4 * (k / l)), xi = x & (SIZE - 1), yi = y & (SIZE - 1); v[yi * SIZE + xi] = t; if (k < l * 0.65) v[yi * SIZE + ((xi + 1) & (SIZE - 1))] = t * 0.86; x += Math.cos(a) + SIZE; y += Math.sin(a) + SIZE; a += bend; }
  }
}
/** Pebbles of mixed sizes, lit from one side, on fine grit. */
function pebbles(v, r) {
  for (let i = 0; i < v.length; i++) v[i] = 0.3 + r() * 0.25;
  for (let i = 0; i < 5200; i++) { const cx = r() * SIZE, cy = r() * SIZE, q = 1.2 + r() ** 3 * 5.5, tone = 0.3 + r() * 0.45; for (let y = -Math.ceil(q); y <= q; y++) for (let x = -Math.ceil(q); x <= q; x++) { const d = Math.hypot(x, y * 1.25) / q; if (d < 1) v[((cy + y) & (SIZE - 1)) * SIZE + ((cx + x) & (SIZE - 1))] = tone * (1 - d * d * 0.35) + (x + y) / q * -0.09; } }
}
/** Fine sand grain with a few dark pits. */
function grain(v, r) {
  for (let i = 0; i < v.length; i++) v[i] = 0.42 + r() * 0.16;
  for (let i = 0; i < 2600; i++) { const x = r() * SIZE | 0, y = r() * SIZE | 0, t = r() < 0.7 ? 0.2 : 0.75; v[y * SIZE + x] = t; v[y * SIZE + ((x + 1) & (SIZE - 1))] = t; }
}
/** The three patterns as one array of red, green, blue, alpha bytes. */
export function detailBytes() {
  const out = new Uint8Array(SIZE * SIZE * 4).fill(255), v = new Float32Array(SIZE * SIZE);
  [blades, pebbles, grain].forEach((draw, c) => { draw(v, dice(71 + c)); let m = 0; for (const a of v) m += a / v.length; for (let i = 0; i < v.length; i++) out[i * 4 + c] = Math.max(0, Math.min(255, Math.round((v[i] - m + 0.5) * 255))); });
  return out;
}
export function detailTexture() {
  const t = new THREE.DataTexture(detailBytes(), SIZE, SIZE); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
