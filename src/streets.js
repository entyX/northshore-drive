/**
 * What makes a street or the edge of a park worth driving past: lanterns with banners, planters, sandwich boards, café tables, timber
 * gateways, wash houses, carved wood, trail exercise posts, bike repair stands. Places come from streets.json (scripts/build-streets.mjs);
 * every shape is original. Drawn and made solid by site.js like everything else there.
 */
import { terrain } from './data.js';
const IRON = '#2c3436', STONE = '#8d897e', SLAB = '#b7b3a8', CEDAR = '#6f4f36', WOOD = '#8f6c49', STEEL = '#8d9597', CREAM = '#efe8d2', FIR = '#2f5136', GLOW = '#fff6d6';
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const CLOTH = ['#1f5f8c', '#a5322c', '#2f6b45', '#c98a1e', '#5a3f86'];
/** Joins the streets to the loaded world, after the parks. */
export function addStreets(w, s) { if (s?.things) { w.sites.push({ name: 'Streets', box: [0, 0, 0, 0], areas: [], things: s.things }); if (w.parks) w.parks.tables = [...w.parks.tables, ...(s.tables || [])]; } return w; }
export const streetWords = (T) => [...(T.gateway || []).map((q) => q[3]), ...(T.aboard || []).map((q) => q[4]), ...(T.wash?.length ? ['RESTROOMS'] : [])].filter(Boolean);

/** Collisions: [kind, radius, height] of everything that is one round obstacle. */
export const STREET_SOLID = [['lantern', 0.14, 4], ['pennant', 0.1, 5], ['tub', 0.5, 1], ['aboard', 0.3, 1], ['parasol', 0.6, 1], ['carving', 0.4, 2.2], ['fitness', 0.5, 2], ['bikefix', 0.2, 1.4], ['clock', 0.25, 4]];
export function streetSolids(T, w, { add, slab, tag }) {
  for (const [k, r, h] of STREET_SOLID) for (const q of T[k] || []) { tag(k, q); add(q[0], q[1], r, h); tag(null); }
  for (const q of T.wash || []) slab(q, 7, 4.4, 3.2);
  for (const [x, z, h, , wide] of T.gateway || []) for (const s of [-1, 1]) add(x + Math.cos(h) * s * wide / 2, z - Math.sin(h) * s * wide / 2, 0.32, 3.6);
}
export const STREET = {
  /** Fluted iron post with an acorn lamp; `kind` 0 plain, 1 with a pair of banners, 2 with hanging baskets. */
  lantern(k, [x, z, h, kind, c], { y }) {
    k.at(x, y(x, z), z, h).post(0, -0.2, 0, 0.75, 0.15, IRON, 8, 0.1).post(0, 0.5, 0, 3.1, 0.062, IRON, 8, 0.05).post(0, 0.5, 0, 0.07, 0.13, IRON, 8).post(0, 3.55, 0, 0.12, 0.05, IRON, 8, 0.17).ball(0.36, 0.52, 0.36, 0, 3.95, 0, GLOW, 1).post(0, 4.14, 0, 0.16, 0.19, IRON, 8, 0.02);
    if (kind === 1) for (const s of [-1, 1]) k.bar(0, 3.35, 0, s * 0.72, 3.35, 0, 0.018, IRON, 5).bar(0, 2.05, 0, s * 0.72, 2.05, 0, 0.018, IRON, 5).box(0.52, 1.26, 0.02, s * 0.42, 2.7, 0, CLOTH[c]).box(0.52, 0.2, 0.026, s * 0.42, 2.2, 0, CREAM).box(0.24, 0.24, 0.028, s * 0.42, 2.92, 0, CREAM, { roll: 0.785 });
    if (kind === 2) for (const s of [-1, 1]) { k.bar(0, 3.05, 0, s * 0.58, 3.15, 0, 0.018, IRON, 5).bar(s * 0.55, 3.15, 0, s * 0.55, 2.8, 0, 0.008, IRON, 3).ball(0.36, 0.26, 0.36, s * 0.55, 2.64, 0, '#4a3a2c', 1).ball(0.5, 0.32, 0.5, s * 0.55, 2.8, 0, FIR, 1, 0.3); for (let i = 0; i < 5; i++) k.ball(0.08, 0.08, 0.08, s * 0.55 + Math.sin(i * 1.26) * 0.26, 2.84, Math.cos(i * 1.26) * 0.26, i % 2 ? '#b3282d' : CREAM, 0); }
  },
  /** Tall feather flag beside a park road. */
  pennant(k, [x, z, h, c], { y }) { k.at(x, y(x, z), z, h).post(0, -0.2, 0, 5, 0.04, STEEL, 7, 0.022).post(0, 0, 0, 0.14, 0.22, SLAB, 9); for (let i = 0; i < 7; i++) { const t = i / 6, a = 0.62 * Math.sin(Math.min(1, 0.25 + t * 1.1) * Math.PI * 0.62); k.box(a, 0.5, 0.018, a / 2 + 0.03, 1.55 + i * 0.49, 0.03 * Math.sin(i * 1.3), i === 5 ? CREAM : CLOTH[c], { turn: 0.06 * Math.sin(i * 1.7) }); } },
  /** Planter: a stone tub or a cedar box with a small conifer and winter berries. */
  tub(k, [x, z, h, v], { y }) {
    k.at(x, y(x, z), z, h); if (v) { k.box(0.95, 0.56, 0.95, 0, 0.3, 0, WOOD).box(1.02, 0.07, 1.02, 0, 0.6, 0, CEDAR); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.1, 0.62, 0.1, a * 0.46, 0.3, b * 0.46, CEDAR); for (const e of [0.2, 0.4]) k.box(0.965, 0.014, 0.965, 0, e, 0, '#5d4a37'); } else k.post(0, 0, 0, 0.58, 0.36, SLAB, 12, 0.5).post(0, 0.56, 0, 0.08, 0.54, '#c6c2b7', 12);
    k.post(0, 0.6, 0, 0.03, 0.42, '#463627', 10); const t = 0.9 + 0.7 * hash(x, z); if (hash(z, x) < 0.6) for (let i = 0; i < 4; i++) k.post(0, 0.72 + (t * i) / 4.4, 0, t / 2.6, 0.4 - i * 0.085, i % 2 ? '#35593c' : FIR, 8, 0.06); else k.ball(0.8, 0.7, 0.8, 0, 0.95, 0, '#3c5c3a', 1, 0.25);
    for (let i = 0; i < 9; i++) k.ball(0.085, 0.085, 0.085, Math.sin(i * 0.7) * 0.36, 0.72 + 0.06 * hash(i, x), Math.cos(i * 0.7) * 0.36, i % 3 ? '#b3282d' : CREAM, 0);
  },
  aboard(k, [x, z, h, c, word], { y, text }) { const g = y(x, z); k.at(x, g, z, h); for (const s of [-1, 1]) k.box(0.62, 1.02, 0.03, 0, 0.5, s * 0.17, '#262b2a', { tip: -s * 0.2 }).box(0.68, 0.06, 0.05, 0, 0.99, s * 0.07, WOOD).box(0.4, 0.1, 0.034, 0, 0.42, s * 0.187, CLOTH[c], { tip: -s * 0.2 }).box(0.44, 0.018, 0.034, 0, 0.6, s * 0.153, CREAM, { tip: -s * 0.2 }); for (const q of [0, Math.PI]) text(word, x, g + 0.78, z, h + q, 0.13, 0.155, '#f2ead2'); },
  /** Café table, two chairs and an umbrella. */
  parasol(k, [x, z, h, c], { y }) {
    k.at(x, y(x, z), z, h).post(0, 0, 0, 0.05, 0.3, IRON, 9).post(0, 0, 0, 2.5, 0.025, STEEL, 6).post(0, 0.72, 0, 0.035, 0.42, '#c8b28c', 14); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.bar(0, 2.46, 0, Math.sin(a) * 1.3, 2.06, Math.cos(a) * 1.3, 0.012, STEEL, 3); }
    k.post(0, 2.08, 0, 0.42, 1.38, CLOTH[c], 8, 0.04).post(0, 1.98, 0, 0.1, 1.4, CREAM, 8, 1.38).ball(0.09, 0.09, 0.09, 0, 2.55, 0, WOOD, 0);
    for (const s of [-1, 1]) { k.box(0.42, 0.04, 0.42, s * 0.78, 0.45, 0, WOOD).box(0.04, 0.42, 0.42, s * 0.98, 0.72, 0, WOOD, { roll: -s * 0.12 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.post(s * 0.78 + a * 0.18, 0, b * 0.18, 0.45, 0.014, IRON, 4); }
  },
  /** Timber arch over a path, with the name of the park across it. */
  gateway(k, [x, z, h, name, wide], { y, text }) {
    const g = Math.max(y(x + Math.cos(h) * wide / 2, z - Math.sin(h) * wide / 2), y(x - Math.cos(h) * wide / 2, z + Math.sin(h) * wide / 2), y(x, z)), l = Math.min(wide - 0.5, name.length * 0.17 + 0.5), s0 = Math.min(0.28, (l - 0.3) / (name.length * 0.62)); k.at(x, g, z, h);
    for (const s of [-1, 1]) { const u = (s * wide) / 2; k.box(0.74, 1.25, 0.74, u, 0.3, 0, STONE); for (let i = 0; i < 4; i++) k.box(0.8 - 0.06 * hash(i, u), 0.2, 0.8 - 0.05 * hash(u, i), u, -0.02 + i * 0.27, 0, i % 2 ? '#7a766c' : '#99948a', { tone: 0.9 + 0.2 * hash(x, i) }); k.box(0.86, 0.1, 0.86, u, 0.98, 0, SLAB).post(u, 0.9, 0, 2.75, 0.17, CEDAR, 10).bar(u, 2.55, 0, u - s * 0.85, 3.4, 0, 0.09, WOOD, 7); }
    k.bar(-wide / 2 - 0.5, 3.5, 0, wide / 2 + 0.5, 3.5, 0, 0.16, CEDAR, 10).bar(-wide / 2 - 0.3, 3.05, 0, wide / 2 + 0.3, 3.05, 0, 0.07, WOOD, 8).box(l, 0.5, 0.1, 0, 3.03, 0, '#35543f').box(l + 0.08, 0.05, 0.14, 0, 3.3, 0, WOOD).box(l + 0.08, 0.05, 0.14, 0, 2.76, 0, WOOD);
    for (const e of [-1, 1]) k.box(wide + 1.5, 0.07, 0.62, 0, 3.86, e * 0.27, '#4a4038', { tip: e * 0.42 }); for (const q of [0, Math.PI]) text(name, x, g + 3.03, z, h + q, s0, 0.075, CREAM);
  },
  /** Park wash house: stone below, cedar above, metal roof with deep eaves, two doors. */
  wash(k, [x, z, h], { y, text }) {
    const g = Math.max(y(x + 3, z), y(x - 3, z), y(x, z + 3), y(x, z - 3)); k.at(x, g, z, h).box(8.4, 0.5, 6.2, 0, -0.2, 0.3, SLAB).box(7, 1.15, 4.4, 0, 0.6, 0, STONE); for (let i = 0; i < 26; i++) for (const e of [-1, 1]) k.box(0.42, 0.2, 0.04, -3.2 + (i % 13) * 0.53 + (i > 12 ? 0.2 : 0), 0.35 + (i > 12 ? 0.42 : 0) + 0.1 * hash(i, 1), e * 2.21, hash(i, x) > 0.5 ? '#7a766c' : '#a09a8e'); k.box(6.9, 1.6, 4.3, 0, 1.95, 0, WOOD); for (let i = 0; i < 17; i++) for (const e of [-1, 1]) k.box(0.05, 1.56, 0.05, -3.3 + i * 0.412, 1.95, e * 2.16, CEDAR);
    for (const e of [-1, 1]) k.box(8.6, 0.1, 3.45, 0, 3.42, e * 1.5, '#3f5a4c', { tip: e * 0.42 }).box(3.4 - 0.2, 0.55, 0.1, e * 0, 2.95, e * 2.1, CEDAR); for (let i = 0; i < 15; i++) for (const e of [-1, 1]) k.box(0.04, 0.05, 3.45, -4.2 + i * 0.6, 3.49, e * 1.5, '#4f6d5d', { tip: e * 0.42 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(0.16, 0.36, 3.5 - i * 1.05, s * 3.4, 2.9 + i * 0.33, 0, WOOD);
    for (const s of [-1, 1]) k.box(1.12, 2.2, 0.09, s * 1.9, 1.15, 2.2, '#2f4a55').box(1.28, 0.12, 0.12, s * 1.9, 2.3, 2.22, CREAM).box(0.36, 0.36, 0.1, s * 1.9, 1.65, 2.22, CREAM).box(0.05, 0.2, 0.14, s * 1.9 + 0.42, 1.1, 2.24, STEEL).post(s * 3.9, 0, 3, 3.05, 0.1, CEDAR, 8).box(0.9, 0.42, 0.06, s * 3.52, 2.3, 0, '#9fc0cc', { turn: Math.PI / 2 }); k.box(2, 0.34, 0.08, 0, 2.35, 2.24, '#35543f').ball(0.2, 0.16, 0.2, 0, 2.72, 2.35, GLOW, 1); text('RESTROOMS', x + Math.sin(h) * 2.24, g + 2.35, z + Math.cos(h) * 2.24, h, 0.2, 0.06, CREAM);
  },
  /** Carved cedar on a stump: a leaping salmon, a heron or a bear. */
  carving(k, [x, z, h, v], { y }) {
    const C = '#9a6b43', D = '#6d4a2f', L = '#c39a6b'; k.at(x, y(x, z), z, h).post(0, -0.2, 0, 0.75, 0.46, D, 11, 0.4).post(0, 0.54, 0, 0.02, 0.38, L, 11);
    if (v === 0) { for (let i = 0; i < 9; i++) { const t = i / 8, a = -0.5 + t * 2.1, r = 0.1 + 0.17 * Math.sin(Math.min(1, t * 1.15) * Math.PI); k.ball(r * 1.1, r * 2.2, r * 2, 0, 0.85 + Math.sin(a) * 0.75, -0.55 + t * 1.15, i % 2 ? C : '#a87850', 1); } k.box(0.05, 0.5, 0.34, 0, 0.5, -0.62, D, { tip: 0.5 }).box(0.05, 0.28, 0.3, 0, 1.75, 0.02, D, { tip: 0.4 }).ball(0.05, 0.05, 0.05, 0.1, 1.72, 0.55, '#1c1a17', 0).ball(0.05, 0.05, 0.05, -0.1, 1.72, 0.55, '#1c1a17', 0); }
    else if (v === 1) { for (const s of [-1, 1]) k.post(s * 0.09, 0.55, 0, 0.75, 0.025, D, 5); k.ball(0.38, 0.44, 0.86, 0, 1.42, -0.05, C, 2).bar(0, 1.5, 0.28, 0, 1.95, 0.42, 0.075, C, 7, 0.055).bar(0, 1.93, 0.42, 0, 2.3, 0.3, 0.055, C, 7).ball(0.15, 0.15, 0.24, 0, 2.34, 0.36, L, 1).bar(0, 2.33, 0.42, 0, 2.28, 0.86, 0.03, D, 5, 0.005).box(0.34, 0.06, 0.6, 0, 1.45, -0.42, D, { tip: 0.4 }); }
    else { k.ball(0.8, 1.05, 0.72, 0, 1.08, 0, C, 2, 0.06).ball(0.52, 0.5, 0.5, 0, 1.78, 0.08, C, 2).ball(0.26, 0.2, 0.3, 0, 1.7, 0.32, L, 1).ball(0.08, 0.06, 0.06, 0, 1.75, 0.46, '#1c1a17', 0); for (const s of [-1, 1]) k.ball(0.17, 0.17, 0.1, s * 0.2, 2.02, 0.05, D, 1).ball(0.05, 0.05, 0.05, s * 0.11, 1.86, 0.3, '#1c1a17', 0).bar(s * 0.34, 1.35, 0.1, s * 0.2, 1.02, 0.42, 0.11, D, 7).ball(0.3, 0.26, 0.5, s * 0.26, 0.68, 0.24, D, 1); }
  },
  /** Exercise posts along a trail: pull-up bars, a balance beam or a step. */
  fitness(k, [x, z, h, v], { y }) { const g = '#2f62a8'; k.at(x, y(x, z), z, h).box(3.2, 0.06, 2.2, 0, 0.02, 0, '#6b5a48'); if (v === 0) { for (const s of [-1, 0, 1]) k.post(s * 1.2, 0, 0, s ? 2.3 : 2, 0.055, g, 8); k.bar(-1.2, 2.22, 0, 0, 1.95, 0, 0.022, STEEL, 6).bar(0, 1.95, 0, 1.2, 2.22, 0, 0.022, STEEL, 6); } else if (v === 1) k.box(3, 0.14, 0.18, 0, 0.42, 0.3, WOOD).post(-1.2, 0, 0.3, 0.36, 0.07, g, 7).post(1.2, 0, 0.3, 0.36, 0.07, g, 7).box(2.4, 0.14, 0.18, 0, 0.28, -0.4, WOOD).post(0, 0, -0.4, 0.22, 0.07, g, 7); else for (const [a, t] of [[-0.9, 0.28], [0, 0.45], [0.9, 0.62]]) k.post(a, 0, 0, t, 0.26, WOOD, 11).post(a, t, 0, 0.02, 0.25, '#c39a6b', 11); k.box(0.08, 1.5, 0.08, 1.55, 0.75, -0.9, CEDAR).box(0.5, 0.6, 0.04, 1.55, 1.45, -0.86, '#e9e4d4').box(0.5, 0.12, 0.045, 1.55, 1.69, -0.86, g); },
  bikefix(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).box(0.5, 0.05, 0.5, 0, 0.03, 0, STEEL).box(0.2, 1.4, 0.16, 0, 0.72, 0, '#c8551f').box(0.62, 0.07, 0.07, 0, 1.36, 0.06, IRON).box(0.17, 0.4, 0.03, 0, 1.08, 0.09, CREAM).bar(0.34, 0.05, 0, 0.34, 0.8, 0, 0.03, IRON, 6).bar(0.22, 0.82, 0, 0.46, 0.82, 0, 0.02, IRON, 5); for (let i = 0; i < 4; i++) k.bar(-0.09 + i * 0.06, 0.84, 0.1, -0.09 + i * 0.06, 0.5, 0.12, 0.009, STEEL, 3); },
  /** Four-faced street clock. */
  clock(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).box(0.7, 0.5, 0.7, 0, 0.22, 0, SLAB).post(0, 0.4, 0, 0.5, 0.2, FIR, 8, 0.11).post(0, 0.9, 0, 2.5, 0.085, FIR, 8).post(0, 3.3, 0, 0.18, 0.1, FIR, 8, 0.3).box(0.84, 0.86, 0.84, 0, 3.9, 0, FIR).post(0, 4.33, 0, 0.36, 0.5, FIR, 4, 0.03); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a); k.box(0.68, 0.68, 0.02, s * 0.43, 3.9, c * 0.43, GLOW, { turn: a }).box(0.035, 0.27, 0.02, s * 0.45 + c * 0.05, 4.0, c * 0.45 - s * 0.05, IRON, { turn: a, roll: 0.5 }).box(0.045, 0.2, 0.02, s * 0.45 - c * 0.06, 3.96, c * 0.45 + s * 0.06, IRON, { turn: a, roll: -0.9 }); } },
};
export const STREET_SMALL = ['aboard', 'bikefix', 'fitness', 'tub', 'parasol'];

// What stands in hundreds of places is drawn once for each look it can have and then copied. Something about to break is drawn anew, so that its boards are known.
const made = new Map(), FEW = { lantern: ([, , , kind, c]) => [kind, c], pennant: ([, , , c]) => [c], tub: ([x, z, , v]) => [v, Math.floor(hash(x, z) * 6)], parasol: ([, , , c]) => [c], carving: ([, , , v]) => [v], fitness: ([, , , v]) => [v], bikefix: () => [], clock: () => [] };
for (const [name, look] of Object.entries(FEW)) { const draw = STREET[name]; STREET[name] = (k, q, o) => { if (k.marks) return draw(k, q, o); const id = `${name},${look(q)}`; let m = made.get(id); if (!m) { m = new k.constructor(); draw(m, [name === 'tub' ? look(q)[1] * 1.37 : 0, 0, 0, ...q.slice(3)], { ...o, y: () => 0 }); if (name === 'tub') for (let i = 0; i < m.p.length; i += 3) m.p[i] -= look(q)[1] * 1.37; made.set(id, m); } k.at(q[0], o.y(q[0], q[1]), q[1], q[2]).stamp(m); }; }
