// Draws every road sign and street name onto canvases when the game starts. Own artwork following public US MUTCD layouts.
import * as THREE from 'three';
import { ATLAS, CELLS, SIGN, panels, bladeText, bladeWidth, BLADE_H } from './signs.js';

const RED = '#ad1a24', YEL = '#fdc50b', LIME = '#c9e018', BLK = '#121212', WHT = '#f6f6f1', FONT = 'Overpass, "Highway Gothic", Arial, sans-serif';
const size = {}; for (const t of Object.values(SIGN)) for (const v of t === SIGN.SPEED ? [15, 20, 25, 30, 35, 40, 45, 50, 55, 60] : t === SIGN.CURVE_L ? [10, 15, 20, 25, 30, 35, 40, 45] : [1]) for (const [c, w, h] of panels(t, v)) size[c] = [w * 100, h * 100];

const poly = (g, p, fill, stroke, lw) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } };
const plate = (g, W, H, fill, edge, r = 4, inset = 1.4, lw = 1.5) => { g.fillStyle = fill; g.beginPath(); g.roundRect(0, 0, W, H, r); g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = lw; g.beginPath(); g.roundRect(inset, inset, W - 2 * inset, H - 2 * inset, r * 0.75); g.stroke(); } };
const text = (g, s, x, y, h, max, col, weight = 800) => { g.fillStyle = col; g.font = `${weight} ${h / 0.7}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(s).width, k = Math.min(1, max / m); g.save(); g.translate(x, y + h / 2); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); };
const diamond = (g, W, col) => { const c = W / 2; const d = (i) => [[c, i], [W - i, c], [c, W - i], [i, c]]; poly(g, d(1), col); poly(g, d(4.2), null, BLK, 1.6); };
const line = (g, p, lw, col = BLK, cap = 'butt') => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const head = (g, x, y, a, s, col = BLK) => { g.save(); g.translate(x, y); g.rotate(a); poly(g, [[0, -s], [s * 0.82, s * 0.45], [-s * 0.82, s * 0.45]], col); g.restore(); };
const octagon = (c, r) => Array.from({ length: 8 }, (_, i) => [c + Math.cos((i + 0.5) * Math.PI / 4) * r, c + Math.sin((i + 0.5) * Math.PI / 4) * r]);
function person(g, x, y, s, dir = 1) { g.save(); g.translate(x, y); g.scale(s * dir, s); g.fillStyle = BLK; g.beginPath(); g.arc(1, -21, 4.3, 0, 7); g.fill(); line(g, [[0, -14], [-1, 2]], 7.5, BLK, 'round'); line(g, [[0, -14], [8, -6], [12, -7]], 3.2, BLK, 'round'); line(g, [[0, -14], [-8, -6], [-9, 1]], 3.2, BLK, 'round'); line(g, [[-1, 2], [6, 11], [8, 22]], 4.4, BLK, 'round'); line(g, [[-1, 2], [-4, 13], [-11, 21]], 4.4, BLK, 'round'); g.restore(); }

const ART = {
  stop(g, W) { const c = W / 2, R = c / Math.cos(Math.PI / 8); poly(g, octagon(c, R - 0.4), WHT); poly(g, octagon(c, R - 2.6), RED); text(g, 'STOP', c, c, 25, W * 0.78, WHT); },
  allway(g, W, H) { plate(g, W, H, RED, WHT, 1.6, 0.9, 0.8); text(g, 'ALL WAY', W / 2, H / 2, 7.6, W * 0.84, WHT); },
  yield(g, W, H) { poly(g, [[3, 3], [W - 3, 3], [W / 2, H - 3]], RED, RED, 5); poly(g, [[17, 11.5], [W - 17, 11.5], [W / 2, H - 21]], WHT, WHT, 3); text(g, 'YIELD', W / 2, 20.5, 8, 34, RED); },
  noenter(g, W) { plate(g, W, W, WHT, null, 3); g.fillStyle = RED; g.beginPath(); g.arc(W / 2, W / 2, W * 0.465, 0, 7); g.fill(); g.fillStyle = WHT; g.fillRect(W * 0.17, W * 0.435, W * 0.66, W * 0.13); text(g, 'DO NOT', W / 2, W * 0.285, 9.5, W * 0.56, WHT); text(g, 'ENTER', W / 2, W * 0.715, 9.5, W * 0.56, WHT); },
  wrongway(g, W, H) { plate(g, W, H, RED, WHT); text(g, 'WRONG', W / 2, H * 0.3, 17, W * 0.82, WHT); text(g, 'WAY', W / 2, H * 0.7, 17, W * 0.82, WHT); },
  merge(g, W) { diamond(g, W, YEL); const c = W / 2; line(g, [[c - 5, W * 0.76], [c - 5, W * 0.34]], 9); head(g, c - 5, W * 0.31, 0, 14); g.strokeStyle = BLK; g.lineWidth = 7.5; g.beginPath(); g.moveTo(c + 19, W * 0.72); g.quadraticCurveTo(c + 18, W * 0.57, c - 4, W * 0.5); g.stroke(); },
  signalahead(g, W) { diamond(g, W, YEL); const c = W / 2; g.fillStyle = BLK; g.beginPath(); g.roundRect(c - 12.5, c - 31, 25, 62, 5); g.fill(); ['#e0251b', '#ffb51c', '#23b257'].forEach((q, i) => { g.fillStyle = q; g.beginPath(); g.arc(c, c - 19.5 + i * 19.5, 8, 0, 7); g.fill(); }); },
  stopahead(g, W) { diamond(g, W, YEL); const c = W / 2; g.save(); g.translate(c - 17, c - 5); poly(g, octagon(17, 18.4), WHT); poly(g, octagon(17, 17), RED); g.restore(); line(g, [[c, c - 9], [c, c - 22]], 7); head(g, c, c - 24, 0, 11); },
  ped(g, W) { diamond(g, W, LIME); person(g, W / 2, W / 2, 1.2); },
  hump(g, W) { diamond(g, W, YEL); text(g, 'SPEED', W / 2, W * 0.41, 12, W * 0.55, BLK); text(g, 'HUMP', W / 2, W * 0.6, 12, W * 0.55, BLK); },
  arrow(g, W, H) { plate(g, W, H, LIME, BLK, 2.5, 1.2, 1.1); line(g, [[W * 0.76, H * 0.2], [W * 0.36, H * 0.68]], 5); head(g, W * 0.33, H * 0.72, -2.27, 9); },
  schoolx(g, W) { const p = (i) => [[W / 2, i], [W - i, W * 0.42], [W - i, W - i], [i, W - i], [i, W * 0.42]]; poly(g, p(1), LIME); poly(g, p(4), null, BLK, 1.5); person(g, W * 0.38, W * 0.63, 0.98); person(g, W * 0.67, W * 0.68, 0.78); },
  schoolspeed(g, W, H) { plate(g, W, H, WHT, BLK, 3); g.fillStyle = LIME; g.beginPath(); g.roundRect(2.6, 2.6, W - 5.2, 24, 2); g.fill(); line(g, [[2, 27], [W - 2, 27]], 1.2); text(g, 'SCHOOL', W / 2, 15, 12, W * 0.82, BLK); text(g, 'SPEED', W / 2, 38, 11, W * 0.78, BLK); text(g, 'LIMIT', W / 2, 53, 11, W * 0.78, BLK); text(g, '20', W / 2, 80, 29, W * 0.8, BLK); text(g, 'WHEN', W / 2, 104, 8, W * 0.75, BLK, 700); text(g, 'FLASHING', W / 2, 115.5, 8, W * 0.84, BLK, 700); },
  endschool(g, W, H) { plate(g, W, H, WHT, BLK, 3); text(g, 'END', W / 2, H * 0.2, 12, W * 0.8, BLK); text(g, 'SCHOOL', W / 2, H * 0.48, 12, W * 0.82, BLK); text(g, 'ZONE', W / 2, H * 0.76, 12, W * 0.8, BLK); },
};
for (const n of [15, 20, 25, 30, 35, 40, 45, 50, 55, 60]) ART[`speed${n}`] = (g, W, H) => { plate(g, W, H, WHT, BLK, 3); text(g, 'SPEED', W / 2, 13.5, 10.5, W * 0.76, BLK); text(g, 'LIMIT', W / 2, 28, 10.5, W * 0.76, BLK); text(g, String(n), W / 2, 55, 29, W * 0.8, BLK); };
for (const n of [10, 15, 20, 25, 30, 35, 40, 45]) ART[`adv${n}`] = (g, W, H) => { plate(g, W, H, YEL, BLK, 3); text(g, String(n), W / 2, H * 0.39, 20, W * 0.8, BLK); text(g, 'MPH', W / 2, H * 0.78, 7.5, W * 0.7, BLK, 700); };
for (const [k, s] of [['L', 1], ['R', -1]]) {
  ART[`oneway${k}`] = (g, W, H) => { plate(g, W, H, BLK, WHT, 2.5, 1.4, 1); const p = [[5, H / 2], [21, 5], [21, 9.5], [W - 5, 9.5], [W - 5, H - 9.5], [21, H - 9.5], [21, H - 5]].map(([x, y]) => [s > 0 ? x : W - x, y]); poly(g, p, WHT); text(g, 'ONE WAY', W / 2 + s * 6, H / 2, 7.6, W * 0.6, BLK); };
  ART[`curve${k}`] = (g, W) => { diamond(g, W, YEL); const c = W / 2; g.strokeStyle = BLK; g.lineWidth = 8.5; g.lineCap = 'butt'; g.beginPath(); g.moveTo(c + s * 8, W * 0.76); g.lineTo(c + s * 8, W * 0.62); g.quadraticCurveTo(c + s * 8, W * 0.45, c - s * 7, W * 0.35); g.stroke(); head(g, c - s * 9, W * 0.335, -s * 0.95, 12.5); };
  ART[k === 'L' ? 'noleft' : 'noright'] = (g, W) => { plate(g, W, W, WHT, BLK, 3, 1, 0.8); const c = W / 2; g.strokeStyle = BLK; g.lineWidth = 6.5; g.beginPath(); g.moveTo(c + s * 7, W * 0.74); g.lineTo(c + s * 7, W * 0.52); g.quadraticCurveTo(c + s * 7, W * 0.4, c - s * 6, W * 0.4); g.stroke(); head(g, c - s * 9, W * 0.4, -s * Math.PI / 2, 9.5); g.strokeStyle = RED; g.lineWidth = 5.5; g.beginPath(); g.arc(c, c, W * 0.4, 0, 7); g.moveTo(c - W * 0.28, c - W * 0.28); g.lineTo(c + W * 0.28, c + W * 0.28); g.stroke(); };
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const finish = (t, aniso) => { t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

export function signAtlas(aniso = 8) {
  const { cols, rows, px } = ATLAS, c = canvas(cols * px, rows * px), g = c.getContext('2d');
  CELLS.forEach((k, i) => { const [W, H] = size[k], m = 4; g.save(); g.translate((i % cols) * px + m, Math.floor(i / cols) * px + m); g.scale((px - 2 * m) / W, (px - 2 * m) / H); ART[k](g, W, H); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return finish(t, aniso);
}
export const BLADES = { cols: 8, rows: 128, w: 256, h: 32 };
/** One-channel atlas of street names. Returns the texture and the cell number for each name index. */
export function bladeAtlas(w, aniso = 8) {
  const { cols, rows, w: cw, h: ch } = BLADES, c = canvas(cols * cw, rows * ch), g = c.getContext('2d', { willReadFrequently: true }), cell = new Map(); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  const use = (n) => { if (n < 0 || cell.has(n) || cell.size >= cols * rows) return; const i = cell.size; cell.set(n, i); const s = bladeText(w.names[n]), W = bladeWidth(w.names[n]) * 100, H = BLADE_H * 100; g.save(); g.beginPath(); g.rect((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); g.clip(); g.translate((i % cols) * cw, Math.floor(i / cols) * ch); g.scale(cw / W, ch / H); g.strokeStyle = '#fff'; g.lineWidth = 0.9; g.beginPath(); g.roundRect(1.1, 1.1, W - 2.2, H - 2.2, 2); g.stroke(); text(g, s, W / 2, H / 2 - 0.3, 11, W - 9, '#fff', 700); g.restore(); };
  for (const b of w.blades) { use(b[3]); use(b[5]); } for (const p of w.poles) use(p[7]);
  const src = g.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = src[i * 4];
  const t = new THREE.DataTexture(a, c.width, c.height, THREE.RedFormat); return { map: finish(t, aniso), cell };
}
