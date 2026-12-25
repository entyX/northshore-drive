/** Draws the shop names of one tile into a single picture, on one mesh. */
import * as THREE from 'three';
import { LOOKS, look, short } from './shop-names.js';
import { shopMaterial } from './materials.js';
const FONTS = ['800 60px Overpass, sans-serif', '700 60px Georgia, "Times New Roman", serif', 'italic 700 60px Georgia, "Times New Roman", serif'], ROW = 72, WIDE = 1024;
/** Packs the boards into rows. boards: [x, y, z, normal x, normal z, width, height, name]. Returns [x, row, width in pixels] for each and the number of rows. */
export function pack(boards) { const at = boards.map((b, i) => [i, Math.min(WIDE, Math.ceil((b[5] / b[6]) * ROW))]).sort((a, b) => b[1] - a[1]), rows = [], out = []; for (const [i, w] of at) { let r = rows.findIndex((u) => u + w <= WIDE); if (r < 0) { r = rows.length; rows.push(0); } out[i] = [rows[r], r, w]; rows[r] += w; } return { cells: out, rows: rows.length }; }
export function shopSigns(boards, aniso) {
  const { cells, rows } = pack(boards), c = document.createElement('canvas'), H = rows * ROW, P = [], N = [], T = [], I = []; c.width = WIDE; c.height = H; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  boards.forEach(([x, y, z, nx, nz, w, h, name], i) => {
    const [px, r, pw] = cells[i], [back, ink, font] = LOOKS[look(name)], text = short(name), py = r * ROW; g.fillStyle = `#${back.toString(16).padStart(6, '0')}`; g.fillRect(px, py, pw, ROW); g.save(); g.beginPath(); g.rect(px, py, pw, ROW); g.clip(); g.fillStyle = ink; g.font = FONTS[font];
    const k = Math.min(0.78, (pw - 28) / g.measureText(text).width); g.translate(px + pw / 2, py + ROW / 2 + (font ? 0 : 4 * k)); g.scale(k, Math.min(0.78, k * 1.35)); g.fillText(text, 0, 0); g.restore();
    const q = P.length / 3, u0 = (px + 1) / WIDE, u1 = (px + pw - 1) / WIDE, v0 = 1 - (py + ROW - 1) / H, v1 = 1 - (py + 1) / H; // seen from outside, right is (nz, -nx)
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + (nz * s * w) / 2, y + (t * h) / 2, z - (nx * s * w) / 2); N.push(nx, 0, nz); T.push(s < 0 ? u0 : u1, t < 0 ? v0 : v1); } I.push(q, q + 1, q + 2, q, q + 2, q + 3);
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); b.setIndex(I); b.computeBoundingSphere();
  const m = new THREE.Mesh(b, shopMaterial(map)); m.receiveShadow = true; return m;
}
