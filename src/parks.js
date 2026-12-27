/**
 * What makes a park a park: name signs, picnic shelters, notice boards, split-rail fences, play towers with ramps and slides that can be
 * climbed, fallen logs, drinking fountains. Positions come from parks.json (scripts/build-parks.mjs); every shape here is original. site.js draws
 * and adds these with the rest, so this file only holds the shapes, their collisions and how parks.json joins the world.
 */
import { terrain } from './data.js';
const TAU = Math.PI * 2, WOOD = '#8f6c49', CEDAR = '#6f4f36', LOG = '#7b6350', STONE = '#8d897e', SLAB = '#b7b3a8', STEEL = '#8d9597', DARK = '#33383b', GREEN = '#35543f', CREAM = '#efe8d2';
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

/** Joins the parks to the loaded world. `parks.clear` rings lose the play equipment placed there by rule; `parks.open` buildings are shelters, not houses. */
export function addParks(w, parks) {
  if (!parks?.sites) return w; const city = w.sites.at(-1).things; for (const k of ['tower', 'swings', 'climber', 'seesaw', 'spring', 'seat', 'bins']) if (city[k]) city[k] = city[k].filter((q) => !parks.clear.some((r) => inside(r, q[0] * 10, q[1] * 10)));
  for (const i of parks.open) { const b = w.buildings[i], x = b[6][0], z = b[6][1]; b[0] = 9; b[1] = 1; b[6] = [x, z, x + 1, z, x + 1, z + 1, x, z + 1]; }
  w.sites.push(...parks.sites); w.parks = parks; return w;
}
/** The parks' own benches and tables join the mapped ones, so people sit on them too. */
export function furnish(life, w) { if (w.parks && !life.parks) { life.parks = true; life.benches = [...life.benches, ...w.parks.benches]; life.tables = [...life.tables, ...w.parks.tables]; } return life; }

/** A line moved sideways by `o` (positive to the left of travel), with true corners. Points are [x, z, y]. */
export function beside(pts, o) {
  return pts.map(([x, z, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)], u = i ? [b[0] - a[0], b[1] - a[1]] : [c[0] - b[0], c[1] - b[1]], v = i < pts.length - 1 ? [c[0] - b[0], c[1] - b[1]] : u, lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, n = [u[1] / lu, -u[0] / lu], m = [v[1] / lv, -v[0] / lv], s = [n[0] + m[0], n[1] + m[1]], k = o / Math.max(0.35, (s[0] * n[0] + s[1] * n[1])); return [x + s[0] * k, z + s[1] * k, y]; });
}
const signWide = (name) => Math.max(2.2, name.length * 0.185 + 0.7);
export const pavilionTop = (w, [x, z, h, a, b]) => { let t = -1e9; for (const s of [-1, 1]) for (const e of [-1, 1]) t = Math.max(t, terrain(w, x + Math.cos(h) * s * a + Math.sin(h) * e * b, z - Math.sin(h) * s * a + Math.cos(h) * e * b)); return t + 0.06; };

/** Collisions and walkable surfaces, for addSite. A deck reaches 0.7 m past its ends, so level floors are given shorter. `add(x, z, r, h, top, low)`: with `top` and `low` a thing off the ground, by height above the sea. */
export function parkSolids(T, w, { add, wall, slab, deck, tag }) {
  for (const q of T.parksign || []) { const [x, z, h, name] = q; tag('parksign', q); const l = signWide(name) / 2, s = Math.cos(h) * l, k = -Math.sin(h) * l; wall(x - s, z - k, x + s, z + k, 0.18, 1.7); tag(null); }
  for (const q of T.kiosk || []) { const [x, z, h] = q; tag('kiosk', q); wall(x - Math.cos(h) * 0.9, z + Math.sin(h) * 0.9, x + Math.cos(h) * 0.9, z - Math.sin(h) * 0.9, 0.12, 2.2); tag(null); }
  for (const q of T.pavilion || []) { const [x, z, h, a, b] = q, y = pavilionTop(w, q), n = Math.max(1, Math.round(a / 2.4)); { const e = a - 0.65; deck(x - Math.cos(h) * e, z + Math.sin(h) * e, x + Math.cos(h) * e, z - Math.sin(h) * e, y, y, b); } for (let i = 0; i <= n; i++) for (const e of [-1, 1]) { const u = ((i / n) * 2 - 1) * (a - 0.5), v = e * (b - 0.5); add(x + Math.cos(h) * u + Math.sin(h) * v, z - Math.sin(h) * u + Math.cos(h) * v, 0.28, 2.6); } }
  for (const p of T.rail || []) { tag('rail', p, (p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2); wall(...p[0], ...p[1], 0.1, 1.05); tag(null); }
  for (const [k, r, h] of [['fountain', 0.28, 1], ['dogpost', 0.12, 1.4], ['bbq', 0.22, 1], ['guidepost', 0.1, 2.3], ['snag', 0.32, 6], ['stump', 0.4, 0.6], ['pump', 0.3, 1.1], ['chimes', 0.5, 1.5]]) for (const q of T[k] || []) { tag(k, q); add(q[0], q[1], r, h); tag(null); }
  for (const [x, z, h, l, r] of T.nurse || []) { const s = Math.sin(h) * (l / 2), k = Math.cos(h) * (l / 2); wall(x - s, z - k, x + s, z + k, r, r * 1.7); }
  for (const [x, z, h, l] of T.skeleton || []) { const s = Math.sin(h) * l * 0.3, k = Math.cos(h) * l * 0.3; wall(x - s, z - k, x + s, z + k, 0.3, 0.5); }
  for (const [x, z, h, a, t] of T.climbwall || []) wall(x - Math.cos(h) * a / 2, z + Math.sin(h) * a / 2, x + Math.cos(h) * a / 2, z - Math.sin(h) * a / 2, 0.12, t);
  const fence = (l) => { for (let i = 1; i < l.length; i++) { const [ax, az, ay] = l[i - 1], [bx, bz, by] = l[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35)); for (let k = 0; k <= n; k++) { const t = k / n, y = ay + (by - ay) * t; add(ax + (bx - ax) * t, az + (bz - az) * t, 0.09, 1, y + 1, y - 0.25); } } };
  for (const l of T.railing || []) fence(l);
  for (const [l, hw, kind, bare] of T.strip || []) { for (let i = 1; i < l.length; i++) deck(l[i - 1][0], l[i - 1][1], l[i][0], l[i][1], l[i - 1][2], l[i][2], hw); if (!bare) for (const s of [-1, 1]) fence(beside(l, s * (hw + 0.1)).filter((q, i) => kind !== 'slide' || i < l.length - 1)); }
  for (const [x, z, hx, hz, y, roof] of T.platform || []) { deck(x - hx + 0.5, z, x + hx - 0.5, z, y, y, hz); for (const a of [-1, 1]) for (const b of [-1, 1]) add(x + a * hx, z + b * hz, 0.12, 2, roof || y, terrain(w, x, z) - 1); }
}
/** Texts on the parks' boards, for the shared lettering picture. */
export const parkWords = (T) => [...(T.parksign || []).flatMap((q) => [q[3], q[4]]), ...(T.kiosk || []).map((q) => q[3]), ...(T.guidepost || []).flatMap((q) => q[3])].filter(Boolean);

const gable = (k, a, b, t, rise, hex, under = WOOD) => { const s = Math.hypot(b, rise), tip = Math.atan2(rise, b); for (const e of [-1, 1]) k.box(a * 2, 0.1, s + 0.1, 0, t + rise / 2 + 0.06, (e * b) / 2, hex, { tip: e * tip }).box(a * 2 - 0.16, 0.05, s, 0, t + rise / 2 - 0.02, (e * b) / 2, under, { tip: e * tip }); k.box(a * 2 + 0.04, 0.09, 0.26, 0, t + rise + 0.09, 0, hex, { tone: 0.8 }); };
/** Shapes for site.js: each gets a kit and stands itself at its place. */
export const PARK = {
  /** Two stout posts and a routed cedar board; larger parks stand it on a stone plinth. */
  parksign(k, [x, z, h, name, sub, big], { y, text }) {
    const g = y(x, z), l = signWide(name), t = big ? 0.45 : 0.55; k.at(x, g, z, h); if (big) { for (let i = 0, n = Math.round(l / 0.42); i < n; i++) for (const r of [0, 1]) k.box(0.4 + 0.06 * hash(i, r), 0.24, 0.72 - r * 0.08, (i - (n - 1) / 2) * 0.42 + (r ? 0.16 : 0), 0.04 + r * 0.23, 0, hash(i + r * 7, x) > 0.5 ? STONE : '#7a766c', { tone: 0.88 + 0.24 * hash(x, i + r) }); k.box(l + 0.4, 0.08, 0.84, 0, 0.42, 0, SLAB); }
    for (const s of [-1, 1]) k.post(s * (l / 2 + 0.06), -0.3, 0, 2.15 + t - 0.35, 0.13, CEDAR, 9).post(s * (l / 2 + 0.06), 1.85 + t - 0.35, 0, 0.1, 0.15, '#5a3f2b', 9, 0.06);
    k.box(l, 1.02, 0.12, 0, t + 0.62, 0, GREEN).box(l + 0.02, 0.07, 0.17, 0, t + 1.15, 0, WOOD).box(l + 0.02, 0.07, 0.17, 0, t + 0.1, 0, WOOD).box(l - 0.3, 0.018, 0.13, 0, t + 0.46, 0, CREAM);
    for (const q of [0, Math.PI]) { text(name, x, g + t + 0.79, z, h + q, 0.3, 0.075, CREAM); if (sub) text(sub, x, g + t + 0.28, z, h + q, 0.13, 0.075, '#d8cfa8'); }
  },
  /** Trailhead board under its own little roof. */
  kiosk(k, [x, z, h, name], { y, text }) {
    const g = y(x, z); k.at(x, g, z, h); for (const s of [-1, 1]) k.box(0.15, 2.5, 0.15, s * 0.95, 1.2, 0, CEDAR); k.box(1.75, 1.15, 0.07, 0, 1.45, 0, '#4d3b2b').box(1.62, 1.02, 0.09, 0, 1.45, 0, '#d9d3bd').box(0.72, 0.6, 0.1, -0.38, 1.36, 0, '#a9c09a').box(0.66, 0.05, 0.105, -0.38, 1.3, 0, '#7fa8bd', { roll: 0.3 }).box(0.03, 0.5, 0.105, -0.5, 1.36, 0, '#efe9d8', { roll: 0.5 });
    for (let i = 0; i < 4; i++) k.box(0.26, 0.2 + 0.1 * hash(i, x), 0.1, 0.18 + (i % 2) * 0.34, 1.58 - (i >> 1) * 0.36, 0, ['#f6f3ea', '#efe3b4', '#dfe8ef', '#f1d9cf'][i]); gable(k, 1.25, 0.55, 2.35, 0.34, '#4a4038'); for (const q of [0, Math.PI]) text(name, x, g + 1.87, z, h + q, 0.1, 0.055, '#37301f');
  },
  /** Open picnic shelter on a level slab: timber posts on stone feet, trusses, a green metal roof. */
  pavilion(k, q, { w }) {
    const [x, z, h, a, b, hex = '#46604f'] = q, y = pavilionTop(w, q), n = Math.max(1, Math.round(a / 2.4)), t = 2.75; k.at(x, y, z, h).box(a * 2, 0.9, b * 2, 0, -0.45, 0, SLAB).box(a * 2 - 0.02, 0.012, 0.03, 0, 0.003, 0, '#8f8b81'); for (let i = 1; i < a; i++) k.box(0.03, 0.012, b * 2 - 0.02, -a + i * 2, 0.003, 0, '#8f8b81', { tone: i * 2 < a * 2 ? 1 : 0 });
    for (let i = 0; i <= n; i++) { const u = ((i / n) * 2 - 1) * (a - 0.5); for (const e of [-1, 1]) { const v = e * (b - 0.5); k.box(0.52, 0.75, 0.52, u, 0.37, v, STONE).box(0.58, 0.06, 0.58, u, 0.77, v, SLAB).box(0.24, t - 0.7, 0.24, u, 0.75 + (t - 0.7) / 2, v, CEDAR); k.bar(u, t - 0.75, v, u, t - 0.05, v - e * 0.75, 0.05, WOOD, 4); } k.box(0.16, 0.24, b * 2 + 0.5, u, t, 0, WOOD).box(0.13, b * 0.42, 0.13, u, t + b * 0.21, 0, WOOD); for (const e of [-1, 1]) k.bar(u, t + 0.1, e * b * 0.55, u, t + b * 0.4, 0, 0.06, WOOD, 4); }
    for (const e of [-1, 1]) k.box(a * 2 - 0.4, 0.26, 0.18, 0, t + 0.2, e * (b - 0.5), WOOD); gable(k, a + 0.5, b + 0.6, t + 0.12, (b + 0.6) * 0.45, hex, '#a58660'); for (let u = -a - 0.3; u <= a + 0.35; u += 0.62) for (const e of [-1, 1]) k.box(0.035, 0.05, Math.hypot(b + 0.6, (b + 0.6) * 0.45), u, t + 0.12 + (b + 0.6) * 0.225 + 0.13, (e * (b + 0.6)) / 2, hex, { tip: e * Math.atan(0.45), tone: 1.15 });
  },
  /** Split-rail fence: rough posts, two rails that do not quite match. */
  rail(k, p, { y }) { k.at(0, 0, 0); for (let i = 0; i < p.length; i++) { const [x, z] = p[i], g = y(x, z); k.post(x, g - 0.2, z, 1.25 + 0.08 * hash(x, z), 0.085, LOG, 6); if (i) { const [a, b] = p[i - 1], f = y(a, b); for (const e of [0.42, 0.84]) k.bar(a, f + e + 0.05 * (hash(a, e) - 0.5), b, x, g + e + 0.05 * (hash(e, z) - 0.5), z, 0.055, hash(x, e) > 0.5 ? '#85705c' : '#75614f', 5); } } },
  /** Timber edging of a play area. */
  curb(k, r, { y }) { for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], [bx, bz] = r[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.4)), h = Math.atan2(bx - ax, bz - az); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, d = l / n, q = Math.sin(h) * d / 2, c = Math.cos(h) * d / 2; k.at(x, y(x, z), z, h).box(0.16, 0.26, d + 0.05, 0, 0, 0, '#8a7259', { tip: -Math.atan2(y(x + q, z + c) - y(x - q, z - c), d), tone: 0.9 + 0.2 * hash(x, z) }); } } },
  fountain(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).box(1.2, 0.08, 1.2, 0, 0, 0, SLAB).box(0.3, 0.92, 0.3, 0, 0.46, 0, '#3f5a49').ball(0.42, 0.18, 0.42, 0, 0.95, 0.06, '#b9bfc0', 2).box(0.22, 0.5, 0.22, 0.3, 0.25, 0, '#3f5a49').ball(0.32, 0.13, 0.32, 0.3, 0.54, 0.05, '#b9bfc0', 2).bar(0, 1, -0.06, 0, 1.08, 0.02, 0.014, STEEL, 5); },
  dogpost(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).box(0.09, 1.7, 0.09, 0, 0.8, 0, DARK).box(0.32, 0.36, 0.14, 0, 1.3, 0.09, '#2f6b45').box(0.26, 0.12, 0.012, 0, 1.36, 0.165, CREAM).box(0.3, 0.3, 0.02, 0, 1.68, 0.055, '#2f6b45').box(0.36, 0.5, 0.3, 0, 0.62, 0.2, '#2f6b45').box(0.4, 0.05, 0.34, 0, 0.89, 0.2, '#254f35'); },
  bbq(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).post(0, -0.1, 0, 0.8, 0.045, DARK, 6).box(0.56, 0.05, 0.42, 0, 0.72, 0, '#2b2e2f').box(0.56, 0.26, 0.04, 0, 0.84, -0.2, '#2b2e2f'); for (const s of [-1, 1]) k.box(0.04, 0.26, 0.42, s * 0.27, 0.84, 0, '#2b2e2f'); for (let i = 0; i < 7; i++) k.box(0.02, 0.015, 0.4, (i - 3) * 0.075, 0.93, 0, '#565b5d'); },
  /** Finger post at a fork of the trail. */
  guidepost(k, [x, z, h, names = []], { y, text }) { const g = y(x, z); k.at(x, g, z, h).box(0.14, 2.5, 0.14, 0, 1.15, 0, CEDAR); names.forEach((n, i) => { const l = n.length * 0.085 + 0.4, s = i % 2 ? -1 : 1, px = x + Math.cos(h) * s * l * 0.4, pz = z - Math.sin(h) * s * l * 0.4; k.at(x, g, z, h).box(l, 0.19, 0.06, s * l * 0.4, 2.15 - i * 0.26, 0.09, GREEN); text(n, px, g + 2.15 - i * 0.26, pz, h, 0.1, 0.125, CREAM); }); },
  /** Fallen trunk with moss along the top and ferny young growth, as in every wood here. */
  nurse(k, [x, z, h, l, r], { y }) { const s = Math.sin(h) * l / 2, c = Math.cos(h) * l / 2, a = y(x - s, z - c), b = y(x + s, z + c), m = Math.max(y(x, z), (a + b) / 2); k.at(x, m, z, h).bar(0, a - m + r * 0.75, -l / 2, 0, b - m + r * 0.6, l / 2, r, '#5f4d3e', 9, r * 0.72).ball(r * 2.5, r * 1.7, r, 0, a - m + r * 0.8, -l / 2, '#4c3d31', 1, 0.5); for (let i = 0; i < l * 1.2; i++) { const t = hash(i, x) - 0.5; k.ball(r * 1.3, r * 0.45, r * (1.6 + 2 * hash(z, i)), (hash(i, z) - 0.5) * r * 0.7, (a + b) / 2 - m + (b - a) * t + r * 1.45 - r * 0.25 * (t + 0.5), t * l * 0.92, i % 3 ? '#5d7440' : '#6d8548', 1, 0.3); } for (let i = 0; i < 3; i++) k.bar(0, r, (hash(i, 9) - 0.5) * l * 0.7, (i % 2 ? 1 : -1) * r * 2.2, r * (1.5 + hash(i, l)), (hash(i, 9) - 0.4) * l * 0.7, r * 0.14, '#5f4d3e', 5, r * 0.05); },
  snag(k, [x, z, t], { y }) { k.at(x, y(x, z), z, hash(x, z) * TAU).post(0, -0.3, 0, t, 0.36, '#74675a', 9, 0.17).ball(1, 0.5, 1, 0, 0.05, 0, '#56493d', 1, 0.5).bar(0, t * 0.96, 0, 0.16, t + 0.55, 0.05, 0.12, '#80715f', 5, 0.02); for (let i = 0; i < 6; i++) { const a = i * 2.4, u = t * (0.4 + 0.09 * i), e = 0.5 + 0.7 * hash(i, x); k.bar(0, u, 0, Math.sin(a) * e, u + 0.2, Math.cos(a) * e, 0.05, '#6a5d50', 5, 0.015); } },
  stump(k, [x, z, r], { y }) { k.at(x, y(x, z), z, hash(x, z) * TAU).post(0, -0.2, 0, 0.75, r, '#5e4c3d', 11, r * 0.88).post(0, 0.55, 0, 0.012, r * 0.84, '#a98d68', 11).ball(r * 1.1, 0.16, r * 1.3, r * 0.3, 0.56, -r * 0.2, '#62793f', 1, 0.3); for (let i = 0; i < 5; i++) k.bar(0, 0.12, 0, Math.sin(i * 1.26) * r * 1.8, -0.05, Math.cos(i * 1.26) * r * 1.8, r * 0.22, '#5e4c3d', 5, r * 0.08); },

  // ---- things to climb: heights are above the sea, so ramps, floors and slides meet
  /** Something long to walk on: a ramp, a stair, a bridge or a pair of slides. `bare` ones have their rails listed apart. */
  strip(k, [l, hw, kind, bare], { y }) {
    const slide = kind === 'slide', col = '#3f8f6d'; for (let i = 1; i < l.length; i++) {
      const [ax, az, ay] = l[i - 1], [bx, bz, by] = l[i], d = Math.hypot(bx - ax, bz - az), h = Math.atan2(bx - ax, bz - az), tip = -Math.atan2(by - ay, d), len = Math.hypot(d, by - ay), cx = (ax + bx) / 2, cz = (az + bz) / 2, cy = (ay + by) / 2; k.at(cx, cy, cz, h);
      if (slide) { for (const s of [-1, 1]) k.box(hw - 0.06, 0.05, len + 0.12, (s * hw) / 2, 0, 0, s > 0 ? col : '#d9a531', { tip }).box(0.07, 0.34, len + 0.12, s * hw, 0.14, 0, s > 0 ? col : '#d9a531', { tip }); k.box(0.07, 0.26, len + 0.12, 0, 0.1, 0, '#e8e2d0', { tip }); if (cy - y(cx, cz) > 0.7) k.post(0, y(cx, cz) - cy, 0, cy - y(cx, cz), 0.06, STEEL, 7); continue; }
      const step = kind === 'stairs' ? 0.28 : 0.19, n = Math.max(2, Math.round(d / step)); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; k.at(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, h).box(hw * 2, 0.05, d / n - (kind === 'bridge' ? 0.03 : 0.012), 0, -0.03, 0, hash(j, ax) > 0.5 ? WOOD : '#9b7853', { tip: kind === 'stairs' ? 0 : tip, tone: 0.88 + 0.22 * hash(az, j) }); } k.at(cx, cy, cz, h); for (const s of [-1, 1]) k.box(0.07, 0.24, len + 0.06, s * (hw - 0.04), -0.17, 0, CEDAR, { tip });
      if (kind === 'ramp') for (let j = 0, m = Math.max(1, Math.round(d / 2.4)); j <= m; j++) { const t = j / m, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, py = ay + (by - ay) * t, g = y(px, pz); if (py - g > 0.25) { k.at(px, g, pz, h); for (const s of [-1, 1]) k.box(0.13, py - g, 0.13, s * (hw - 0.1), (py - g) / 2, 0, CEDAR); } }
    }
    if (!slide && !bare) for (const s of [-1, 1]) PARK.railing(k, beside(l, s * (hw + 0.02)), { soft: kind === 'bridge' });
  },
  /** Handrail on uprights with thin bars; `soft` makes it a rope net for bridges. */
  railing(k, l, { soft }) { k.at(0, 0, 0); for (let i = 1; i < l.length; i++) { const [ax, az, ay] = l[i - 1], [bx, bz, by] = l[i], d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(d / 1.5)), P = (t) => [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t], line = (e, r, c) => k.bar(ax, ay + e, az, bx, by + e, bz, r, c, 5); for (let j = 0; j <= n; j++) { const [x, y, z] = P(j / n); k.post(x, y - 0.1, z, 1.1, 0.03, soft ? CEDAR : '#4b6a58', 6); } line(1, 0.032, soft ? '#c9b68c' : '#4b6a58'); line(0.12, 0.018, soft ? '#c9b68c' : '#4b6a58'); if (soft) line(0.55, 0.018, '#c9b68c'); for (let j = 0, m = Math.round(d / 0.24); j < m; j++) { const [x, y, z] = P((j + 0.5) / m); k.post(x, y + 0.12, z, 0.88, 0.0085, soft ? '#c9b68c' : '#5b7d69', 3); } } },
  /** A floor of a play tower on four posts, with a roof if it is the top one. */
  platform(k, [x, z, hx, hz, top, roof], { y }) { const n = Math.round(hx / 0.1), g = Math.min(y(x - hx, z), y(x + hx, z), y(x, z)) - 0.3; k.at(x, 0, z); for (let i = 0; i < n; i++) k.box((hx * 2) / n - 0.015, 0.05, hz * 2, -hx + ((i + 0.5) / n) * hx * 2, top - 0.03, 0, i % 3 ? WOOD : '#9b7853', { tone: 0.88 + 0.2 * hash(i, x) }); for (const s of [-1, 1]) { k.box(hx * 2 + 0.1, 0.24, 0.1, 0, top - 0.17, s * hz, CEDAR).box(0.1, 0.24, hz * 2, s * hx, top - 0.17, 0, CEDAR); for (const e of [-1, 1]) k.box(0.2, (roof || top + 1.1) - g, 0.2, s * hx, ((roof || top + 1.1) + g) / 2, e * hz, '#5f4632'); } if (roof) { k.at(x, roof - 0.1, z); gable(k, hx + 0.45, hz + 0.45, 0.05, (hz + 0.45) * 0.62, '#3f7a5c', '#a58660'); } },
  climbwall(k, [x, z, h, a, t], { y }) { k.at(x, y(x, z), z, h).box(a, t, 0.1, 0, t / 2, 0, '#b8a07a'); for (let i = 0; i < a * t * 2.4; i++) k.ball(0.15, 0.11, 0.12, (hash(i, 1) - 0.5) * (a - 0.3), 0.25 + hash(i, 5) * (t - 0.45), (i % 2 ? 1 : -1) * 0.07, ['#c23b33', '#e0a72e', '#2f62a8', '#46a36b'][i % 4], 1, 0.3); },
  firepole(k, [x, z, top], { y }) { k.at(x, y(x, z), z).post(0, 0, 0, top - y(x, z) + 2, 0.035, '#d0b13c', 9).bar(0, top - y(x, z) + 2, 0, 0, top - y(x, z) + 2, -0.75, 0.035, '#d0b13c', 7); },
  /** Bones in the sand: a spine with ribs, a long neck and tail and a skull, half buried. */
  skeleton(k, [x, z, h, l], { y }) { const B = '#e6dcc3', g = y(x, z), n = 30; k.at(x, g, z, h); let was = null; for (let i = 0; i <= n; i++) { const t = i / n, u = (t - 0.5) * l, bend = Math.sin(t * 5) * 0.35, up = 0.1 + 0.42 * Math.max(0, Math.sin(t * Math.PI)) ** 1.5 + (t > 0.86 ? (t - 0.86) * 2 : 0), r = 0.03 + 0.075 * Math.sin(t * Math.PI); k.ball(r * 2.6, r * 2.4, r * 2, bend, up, u, B, 1, 0.15); if (was) k.bar(...was, bend, up, u, r * 0.6, B, 5); if (i > 9 && i < 21) for (const s of [-1, 1]) { const w = 0.62 * Math.sin(((i - 9) / 12) * Math.PI) + 0.2; k.bar(bend, up, u, bend + s * w, up - 0.02, u - 0.05, 0.026, B, 5).bar(bend + s * w, up - 0.02, u - 0.05, bend + s * w * 0.86, -0.12, u - 0.1, 0.024, B, 5); } was = [bend, up, u]; } const [a, b, c] = was; k.ball(0.34, 0.3, 0.62, a, b + 0.04, c + 0.3, B, 2, 0.12).ball(0.2, 0.16, 0.4, a, b - 0.06, c + 0.62, B, 1, 0.1).ball(0.09, 0.09, 0.09, a + 0.14, b + 0.1, c + 0.28, '#3b342a').ball(0.09, 0.09, 0.09, a - 0.14, b + 0.1, c + 0.28, '#3b342a'); for (const u of [-0.12, 0.14]) for (const s of [-1, 1]) k.bar(s * 0.25, 0.3, u * l, s * 0.85, 0.04, u * l + 0.25, 0.05, B, 6).bar(s * 0.85, 0.04, u * l + 0.25, s * 1.15, 0.03, u * l + 0.85, 0.04, B, 6); },
  pump(k, [x, z, h], { y }) { k.at(x, y(x, z), z, h).box(1, 0.1, 1.6, 0, 0.02, 0.5, SLAB).post(0, 0, 0, 0.95, 0.09, '#2f62a8', 9).ball(0.22, 0.16, 0.22, 0, 0.98, 0, '#2f62a8').bar(0, 0.72, 0, 0, 0.62, 0.32, 0.045, '#2f62a8', 7).bar(0, 0.95, -0.05, 0, 1.2, -0.6, 0.025, STEEL, 6); for (const s of [-1, 1]) k.box(0.06, 0.16, 1.5, s * 0.22, 0.13, 1, '#8b8880'); },
  chimes(k, [x, z, h], { y }) { const g = y(x, z); k.at(x, g, z, h); for (const s of [-1, 1]) k.post(s * 0.95, -0.1, 0, 1.75, 0.06, '#4b6a58', 8); k.bar(-0.95, 1.6, 0, 0.95, 1.6, 0, 0.045, '#4b6a58', 7); for (let i = 0; i < 9; i++) k.post(-0.76 + i * 0.19, 1.45 - (1 - i * 0.06), 0, 1 - i * 0.06, 0.035, i % 2 ? '#c9cdcf' : '#d2b45a', 8); for (const [e, r] of [[1.5, 0.3], [2.05, 0.23], [2.5, 0.17]]) k.post(e, 0, 0, 0.55 + r, r * 0.9, '#b4532f', 12, r).post(e, 0.55 + r, 0, 0.02, r * 0.95, '#ddd6c4', 12); },
};
/** Parts too small to matter from afar. */
export const PARK_SMALL = ['curb', 'fountain', 'dogpost', 'bbq', 'guidepost', 'nurse', 'stump', 'skeleton', 'pump', 'chimes', 'rail', 'kiosk'];
/** Where a thing stands, for sorting into squares. */
export const parkSpot = { rail: (q) => q[0], curb: (q) => q[0], strip: (q) => q[0][0], railing: (q) => q[0] };
