/** Turns body descriptions into finished shapes as plain arrays, so the same code runs on the page and in body-worker.js. */
import * as THREE from 'three';
import { buildBody, buildWheel, toGeometry } from './bodies.js';
import { STYLE } from './fleet.js';

export const DRAWN = ['paint', 'trim', 'head', 'tail', 'amber', 'glass'];
export const styled = (c) => ({ ...STYLE[c.like || c.id], ...c });
/** Two cars with the same key have the same shape. */
export const keyOf = (c, lod) => { const { color, name, note, source, kind, tq, ratios, finish, damage, price, rank, scan, type, maker, model, simulated, zero60, ...shape } = styled(c); return lod + JSON.stringify(shape); };

const flat = { head: '#93a0a7', tail: '#8a1013', amber: '#b8651a' }, low = new THREE.Color('#12181c'), high = new THREE.Color('#4a5963'), q = new THREE.Color();
/** Glass brightens upwards, as if it caught the sky. */
const pane = (c, y) => q.lerpColors(low, high, Math.min(1, Math.max(0, (y - c.belt) / ((c.cabRoof || c.roof) - c.belt))));

/** A whole car as one low-cost geometry. `paint` is 1 on painted panels and 0 on glass, lamps, tyres and trim. */
export function simpleCar(c) {
  c = styled(c); const b = buildBody(c, 2), out = { p: [], c: [] }, mask = [];
  for (const k in b.bag) {
    const { p, c: own } = b.bag[k]; for (let i = 0; i < p.length; i += 3) {
      if (k === 'glass') pane(c, p[i + 1]); else if (flat[k]) q.set(flat[k]);
      out.p.push(p[i], p[i + 1], p[i + 2]); if (k === 'glass' || flat[k]) out.c.push(q.r, q.g, q.b); else out.c.push(own[i], own[i + 1], own[i + 2]); mask.push(k === 'paint' ? 1 : 0);
    }
  }
  const w = buildWheel(c.r, b.wd, b.rim, 2, false, b.dual); for (const { x, z } of b.axles) for (const s of [1, -1]) for (let i = 0; i < w.p.length; i += 9) { const v = s > 0 ? [0, 3, 6] : [0, 6, 3]; for (const j of v) out.p.push(s * (w.p[i + j] + x), w.p[i + j + 1] + c.r, w.p[i + j + 2] + z); for (let j = 0; j < 9; j++) out.c.push(w.c[i + j]); mask.push(0, 0, 0); }
  const g = toGeometry(out); g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(mask), 1)); return g;
}

/** The same car for the far side of a parking lot: corners closer than a hand's width or two are merged. */
export function tinyCar(c, cell = 0.3) {
  const g = simpleCar(c), P = g.attributes.position.array, C = g.attributes.color.array, M = g.attributes.paint.array, spots = new Map(), out = { p: [], c: [] }, mask = [], ids = [];
  for (let i = 0; i < M.length; i++) { const k = `${Math.round(P[i * 3] / cell)},${Math.round(P[i * 3 + 1] / cell)},${Math.round(P[i * 3 + 2] / (cell * 1.5))}`, s = spots.get(k) || spots.set(k, [0, 0, 0, 0]).get(k); for (let j = 0; j < 3; j++) s[j] += P[i * 3 + j]; s[3]++; ids.push(s); }
  for (let i = 0; i < M.length; i += 3) { const t = [ids[i], ids[i + 1], ids[i + 2]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; for (let j = 0; j < 3; j++) { const s = t[j]; out.p.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]); out.c.push(C[(i + j) * 3], C[(i + j) * 3 + 1], C[(i + j) * 3 + 2]); mask.push(M[i + j]); } }
  const o = toGeometry(out); o.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(mask), 1)); return o;
}

/**
 * A car a few metres away, for instanced drawing: the level 1 body and wheels in one geometry. `part` tells the material what
 * each corner is made of: 0 paint, 1 glass, 2 trim, 3 headlamp, 4 tail lamp, 5 amber, 6 wheel. The paint, glass and wheels
 * come first and `solid` counts them, because shadows need nothing else.
 */
export function nearCar(c) {
  c = styled(c); const b = buildBody({ ...c, empty: true }, 1), list = []; const add = (g, part, tint) => { const { position: p, normal: n, color: k } = g.attributes; const col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { if (tint) tint(p.getY(i)); else q.setRGB(k.getX(i), k.getY(i), k.getZ(i)); col[i * 3] = q.r; col[i * 3 + 1] = q.g; col[i * 3 + 2] = q.b; } list.push({ p: p.array, n: n.array, c: col, part }); };
  const lamps = { head: '#dfe6e8', tail: '#8a1013', amber: '#b8651a' }; add(toGeometry(b.bag.paint), 0); add(toGeometry(b.bag.glass), 1, () => q.setRGB(0.012, 0.018, 0.02));
  const w = buildWheel(c.r, b.wd, b.rim, 1, false, b.dual), pair = [toGeometry(w), toGeometry(w, 0.62, true)]; for (const { x, z } of b.axles) for (const s of [1, -1]) { const g = pair[s > 0 ? 0 : 1].clone(); g.translate(s * x, c.r, z); add(g, 6); }
  const solid = list.reduce((n, o) => n + o.p.length / 3, 0); add(toGeometry(b.bag.trim), 2); for (const [i, k] of ['head', 'tail', 'amber'].entries()) if (b.bag[k]) add(toGeometry(b.bag[k]), 3 + i, () => q.set(lamps[k]));
  const N = list.reduce((n, o) => n + o.p.length / 3, 0), g = new THREE.BufferGeometry(), join = (k) => { const a = new Float32Array(N * 3); let i = 0; for (const o of list) { a.set(o[k], i); i += o[k].length; } return new THREE.BufferAttribute(a, 3); }; g.setAttribute('position', join('p')); g.setAttribute('normal', join('n')); g.setAttribute('color', join('c'));
  const part = new Float32Array(N); let i = 0; for (const o of list) { part.fill(o.part, i, i + o.p.length / 3); i += o.p.length / 3; } g.setAttribute('part', new THREE.BufferAttribute(part, 1)); g.userData.solid = solid; return g;
}

const FORMS = { near: nearCar, mid: simpleCar, tiny: tinyCar };
/** Every geometry of one car at one level, by name. Levels 0 and 1 are for buildCar; near, mid and tiny are for crowds. */
export function shapeOf(c, level) {
  c = styled(c); if (FORMS[level]) return { geo: { all: FORMS[level](c) } }; const b = buildBody(c, level), geo = {}; for (const k of DRAWN) if (b.bag[k]) geo[k] = toGeometry(b.bag[k]); if (b.bag.helm) geo.helm = toGeometry(b.bag.helm);
  const heavy = b.dual, w = buildWheel(c.r, b.wd, b.rim, level, false, heavy); geo.left = toGeometry(w); geo.right = toGeometry(w, 0.62, true); if (heavy) { const d = buildWheel(c.r, b.wd, b.rim, level, true, true); geo.left2 = toGeometry(d); geo.right2 = toGeometry(d, 0.62, true); }
  return { geo, axles: b.axles, cabin: b.cabin };
}
/** For the trip between a worker and the page. */
export function pack(s) { const move = [], geo = {}; for (const k in s.geo) { const g = s.geo[k], a = (geo[k] = { solid: g.userData.solid, at: {} }); for (const n in g.attributes) { const { array, itemSize } = g.attributes[n]; a.at[n] = [array, itemSize]; move.push(array.buffer); } } return [{ geo, axles: s.axles, cabin: s.cabin }, move]; }
export function unpack(m) { const geo = {}; for (const k in m.geo) { const g = (geo[k] = new THREE.BufferGeometry()); if (m.geo[k].solid) g.userData.solid = m.geo[k].solid; for (const n in m.geo[k].at) g.setAttribute(n, new THREE.BufferAttribute(...m.geo[k].at[n])); } return { geo, axles: m.axles, cabin: m.cabin }; }
