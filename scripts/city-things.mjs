// What stands about in the rest of the city: play equipment, courts, ball fields, stadiums, yards, fences, power poles, hydrants, letter boxes.
// Positions of fences, hydrants, letter boxes, courts and fields are from OpenStreetMap. Yards, power poles and small things are placed by rule:
// a back yard is fenced, a letter box stands at the kerb, a pole stands every 45 m along the older through roads.
import { project } from './area.mjs';
export const QUERY = 'node[playground];way[playground];nwr[leisure=playground];nwr[leisure~"^(pitch|track|bleachers)$"];way[barrier~"^(fence|wall|hedge|retaining_wall)$"];node[emergency=fire_hydrant];node[amenity~"^(post_box|waste_basket|charging_station|vending_machine)$"];node[man_made~"^(flagpole|street_cabinet)$"];';
const TAU = Math.PI * 2, U = (h) => [Math.sin(h), Math.cos(h)], W = (h) => [Math.cos(h), -Math.sin(h)];
/** Longest edge gives the direction; returns centre, heading along the long side and both half sizes. */
function frame(r) {
  let l = 0, h = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > l) { l = d; h = Math.atan2(q[0] - p[0], q[1] - p[1]); } }
  const [ux, uz] = U(h), [vx, vz] = W(h); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, z] of r) { const a = x * ux + z * uz, b = x * vx + z * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const m = (a0 + a1) / 2, n = (b0 + b1) / 2, f = { x: m * ux + n * vx, z: m * uz + n * vz, h, a: (a1 - a0) / 2, b: (b1 - b0) / 2 }; if (f.b > f.a) { [f.a, f.b] = [f.b, f.a]; f.h += Math.PI / 2; } return f;
}
const at = (f, a, b) => { const [ux, uz] = U(f.h), [vx, vz] = W(f.h); return [f.x + ux * a + vx * b, f.z + uz * a + vz * b]; };

/** tools: { w, ground, roads, way, walls, clear, crowded, stand, lane, inside, water, rnd, osm, skip } → things for site.js */
export function cityThings({ w, ground, roads, way, walls, clear, crowded, lane, stand, inside, wet, rnd, osm, skip }) {
  const T = {}, put = (k, v) => (T[k] ||= []).push(v), rings = (k) => w.areas.filter((a) => w.kinds[a[0]] === k).map((a) => { const r = []; for (let i = 0; i < a[1].length; i += 2) r.push([a[1][i] / 10, a[1][i + 1] / 10]); return r; }).filter((r) => !skip(...r[0]));
  const spot = (k, x, z, r, v = [], paths = true) => { if (skip(x, z) || wet(x, z)) return null; const p = clear(x, z, r, paths); if (!p || wet(...p)) return null; put(k, [...p, ...v]); stand(...p); return p; };
  const near = (l, x, z, d) => (l || []).some((q) => Math.hypot(q[0] - x, q[1] - z) < d), b10 = w.bounds, inMap = (x, z) => x > b10[0] + 8 && x < b10[2] - 8 && z > b10[1] + 8 && z < b10[3] - 8;

  /** Nothing large may stand across a path or lane: checks a rectangle turned to heading h, `a` wide and `d` deep. */
  const open = (x, z, h, a, d, gap = 0.6) => { const [ux, uz] = U(h), [vx, vz] = W(h), n = Math.ceil(a), m = Math.ceil(d); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const s = (i / n - 0.5) * a, f = (j / m - 0.5) * d; if (way(x + vx * s + ux * f, z + vz * s + uz * f) < gap) return false; } return true; };
  // ---- mapped one by one
  const sports = [], O = (osm?.elements || []).map((e) => ({ t: e.tags || {}, node: e.type === 'node', g: (e.geometry || (e.lat ? [e] : [])).filter(Boolean).map((p) => project(p.lat, p.lon)) })).filter((e) => e.g.length); const fenced = [];
  for (const { t, g, node } of O) {
    const x = g.reduce((a, p) => a + p[0], 0) / g.length, z = g.reduce((a, p) => a + p[1], 0) / g.length; if (!inMap(x, z) || skip(x, z)) continue; const face = () => { const n = roads.nearest(x, z, 13, 0); return n ? Math.atan2(n.x - x, n.z - z) : 0; };
    if (t.leisure === 'pitch') sports.push([x, z, t.sport || '']); else if (t.barrier === 'fence' && g.length > 1) { const c = /chain|metal|wire/.test(t.fence_type || '') || !t.fence_type && t.height > 2; if (/wood|split/.test(t.fence_type || '')) put('cedar', [2, ...g.flat()]); else put('fence', [c ? 2.4 : 1.8, g]); fenced.push(...g); }
    else if (/^(wall|retaining_wall)$/.test(t.barrier) && g.length > 1) put('cedar', [3, ...g.flat()]); else if (t.barrier === 'hedge') for (let i = 1; i < g.length; i++) { const [ax, az] = g[i - 1], [bx, bz] = g[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8); for (let k = 0; k < n; k++) put('shrub', [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, 1.2, 0]); }
    else if (!node) continue; else if (t.emergency === 'fire_hydrant') spot('hydrant', x, z, 0.25, [face()]); else if (t.amenity === 'post_box') spot('postbox', x, z, 0.4, [face()]); else if (t.amenity === 'waste_basket') spot('bins', x, z, 0.6, [face()]); else if (t.man_made === 'flagpole') spot('flag', x, z, 0.3, [10]); else if (t.man_made === 'street_cabinet') spot('cabinet', x, z, 0.6, [face()]); else if (/vending|charging/.test(t.amenity)) spot('meter', x, z, 0.35, [face()]);
  }
  // ---- playgrounds: a tower with a slide, swings, small pieces, and seats for the grown-ups
  for (const r of rings('playground')) {
    const f = frame(r); if (f.a < 3.5 || f.b < 2.4) continue; const big = Math.min(f.a, 14), fits = (x, z, d) => [0, 1, 2, 3, 4, 5].every((k) => inside(r, x + Math.sin(k) * d, z + Math.cos(k) * d)) && !near(T._play, x, z, d + 2.4) && !walls(x, z, d) && open(x, z, 0, d * 2, d * 2), add = (k, d, v, tries = 30) => { for (let t = 0; t < tries; t++) { const [x, z] = at(f, (rnd() * 2 - 1) * big, (rnd() * 2 - 1) * Math.min(f.b, 11)); if (!fits(x, z, d)) continue; put(k, [x, z, ...v()]); (T._play ||= []).push([x, z]); stand(x, z); return true; } return false; }, turn = () => f.h + Math.floor(rnd() * 4) * (Math.PI / 2);
    const col = Math.floor(rnd() * 4); add('tower', 3, () => [turn(), col, rnd() < 0.5 ? 1 : 2]) || add('tower', 1.9, () => [f.h, col, 0]); if (f.a > 7) add('swings', 2.6, () => [turn(), f.a > 11 ? 4 : 2, col]); if (f.a > 9) { add('climber', 1.8, () => [turn(), col]); add('seesaw', 1.7, () => [turn(), col]); } add('spring', 0.8, () => [turn(), col]); if (f.a > 6) add('spring', 0.8, () => [turn(), (col + 1) % 4]); T._play = (T._play || []).slice(-40);
    for (const s of [-1, 1]) { const [x, z] = at(f, s * f.a * 0.5, s * (f.b + 1)); spot('seat', x, z, 0.7, [f.h + (s > 0 ? -Math.PI / 2 : Math.PI / 2)]); }
  }
  // ---- courts
  for (const r of rings('court')) {
    const f = frame(r), sport = sports.filter((q) => Math.hypot(q[0] - f.x, q[1] - f.z) < Math.max(6, f.b)).map((q) => q[2]).join(); const tennis = /tennis|pickle/.test(sport) && !/table/.test(sport) || !sport && f.a > 11.5 && f.b > 7.4 && f.a / f.b < 2.3 && f.a / f.b > 1.6; if (/skate|shoot|archery|batting/.test(sport)) continue;
    if (tennis) { const n = Math.max(1, Math.round((f.b * 2) / 17)); if (/pickle/.test(sport) && f.a < 10) put('net', [f.x, f.z, f.h, Math.min(6.1, f.b * 1.6), 0.9]); else for (let i = 0; i < n; i++) { const [x, z] = at(f, 0, f.b * ((2 * i + 1) / n - 1)); put('net', [x, z, f.h, Math.min(12.8, (f.b * 2) / n - 1), 0.95]); } if (f.a > 14 && !near(fenced, f.x, f.z, f.a + 6)) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => at(f, a * (f.a + 0.4), b * (f.b + 0.4))); put('fence', [2.9, c]); } }
    else if (/volley/.test(sport)) put('net', [f.x, f.z, f.h, Math.min(9.5, f.b * 2), 2.3]); else { const ends = f.a > 6.5 ? [-1, 1] : [1]; for (const s of ends) { const [x, z] = at(f, s * Math.min(f.a - 0.3, 14.3), 0); if (!walls(x, z, 0.4)) put('hoop', [x, z, f.h + (s > 0 ? Math.PI : 0)]); } }
  }
  // ---- pitches: goals at both ends, stands and lights where there is a running track
  const tracks = rings('track').map(frame);
  for (const r of rings('pitch')) {
    const f = frame(r), sport = sports.filter((q) => Math.hypot(q[0] - f.x, q[1] - f.z) < 12).map((q) => q[2]).join(), track = tracks.find((t) => Math.hypot(t.x - f.x, t.z - f.z) < 25), ratio = f.a / f.b; if (/baseball|skate|shoot|archery|batting|golf/.test(sport) || f.a < 9 || ratio > 2.9 || f.a > 90) continue; const small = f.a < 30, foot = track && f.a > 40;
    for (const s of [-1, 1]) { const [x, z] = at(f, s * Math.min(f.a - 1, foot ? 50 : 1e3), 0), h = f.h + (s > 0 ? Math.PI : 0); if (walls(x, z, 1)) continue; if (foot) put('goalpost', [...at(f, s * Math.min(f.a + 1.5, 55), 0), h]); if ((!small || /soccer/.test(sport)) && open(x, z, h, small ? 3.6 : 7.3, 1)) put('goal', [x, z, h, small ? 3.6 : 7.3, small ? 1.8 : 2.44]); }
    if (foot) { for (const s of [-1, 1]) { const [x, z] = at(track, 0, s * (track.b + 7)); if (![[-14, 0], [0, 0], [14, 0]].some(([a, b]) => { const p = at(track, a, s * (track.b + 7) + b); return walls(...p, 3) || lane(...p, 3); }) && open(x, z, track.h + Math.PI / 2, 34, 7)) put('bleachers', [x, z, track.h + (s > 0 ? -Math.PI / 2 : Math.PI / 2), s > 0 ? 34 : 18, s > 0 ? 9 : 5]); }
      for (const [a, b] of [[-32, 1], [32, 1], [-32, -1], [32, -1]]) spot('mast', ...at(track, a, b * (track.b + 4)), 0.6, [track.h + (b > 0 ? -Math.PI / 2 : Math.PI / 2), 22]); }
  }
  // ---- ball fields: the home plate is the corner two long straight sides share
  for (const r of rings('baseball')) {
    const f = frame(r); if (f.a < 14) continue; const cx = f.x, cz = f.z; let best = null, bs = 0; r.forEach((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), an = Math.acos(((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (la * lb || 1)); if (an < 0.9 || an > 2.1) return; const s = Math.min(la, lb) * Math.hypot(p[0] - cx, p[1] - cz); if (s > bs) { bs = s; best = p; } }); if (!best) continue;
    const h = Math.atan2(cx - best[0], cz - best[1]), k = Math.min(1, f.a / 45), P = (fwd, side) => { const [ux, uz] = U(h), [vx, vz] = W(h); return [best[0] + ux * fwd + vx * side, best[1] + uz * fwd + vz * side]; }; const o = near(fenced, ...best, 9);
    { let set = false; for (const wide of [1, 0.75, 0.55]) for (const fwd of [1.5, 3, 4.5]) { const a = (15 * k + 3) * wide; if (set || walls(...P(fwd + 0.5, 0), 2) || !open(...P(fwd + 0.9, 0), h, a, 3.4)) continue; put('backstop', [...P(fwd, 0), h, a, 5]); set = true; } } put('plates', [...P(7, 0), h, Math.max(14, 27.4 * k)]); for (const s of [-1, 1]) { const q = P(11, s * (13 * k + 3)); if (!walls(...q, 2.5) && way(...q) > 2.5) put('dugout', [...q, h - s * 0.9 - s * Math.PI / 2 + (s > 0 ? 0 : 0), 7 * k + 1]); const e = P(3, s * (13 * k + 5)); if (!walls(...e, 3) && open(...e, h - s * 0.55, 6, 4)) put('bleachers', [...e, h - s * 0.55, 5, 4]); }
    if (!o && f.a > 25) for (const s of [-1, 1]) { const line = [P(6, s * 9), P(30 * k + 6, s * (30 * k + 9))]; if (!line.some((p) => way(...p) < 1)) put('fence', [1.3, line]); }
  }
  // ---- houses: a fenced back yard, things in it, a letter box and bins at the front
  const homes = [], H = 20, grid = new Map(), gk = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4), taken = (x, z, h) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of grid.get(gk(x + a * 4, z + b * 4)) || []) if (Math.hypot(q[0] - x, q[1] - z) < 1.7 && Math.abs(Math.sin(q[2] - h)) < 0.5) return true; return false; };
  w.buildings.forEach((b, id) => { if (b[0] !== 0) return; const r = []; for (let i = 0; i < b[6].length; i += 2) r.push([b[6][i] / 10, b[6][i + 1] / 10]); const f = frame(r), A = f.a * f.b * 4; if (A < 75 || A > 520 || !inMap(f.x, f.z) || skip(f.x, f.z)) return; const n = roads.nearest(f.x, f.z, 6, 0); if (!n || n.d > 45) return; homes.push([f, n, id]); });
  const mail = new Set(), boxed = (x, z) => { for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) if (mail.has(gk(x + a * 4, z + b * 4))) return true; return false; }; // neighbours share a post
  const other = (x, z, id) => { for (const i of ground.near(x, z)) if (i !== id && ground.inside(w.buildings[i][6], x * 10, z * 10)) return true; return false; }, any = (x, z) => other(x, z, -1);
  for (const [f, n, id] of homes) {
    const dx = n.x - f.x, dz = n.z - f.z; let h = f.h, a = f.a, b = f.b; const best = [0, 1, 2, 3].map((k) => f.h + (k * Math.PI) / 2).sort((p, q) => Math.cos(q - Math.atan2(dx, dz)) - Math.cos(p - Math.atan2(dx, dz)))[0]; if (Math.abs(Math.sin(best - f.h)) > 0.5) [a, b] = [b, a]; h = best; const P = (fwd, side) => { const [ux, uz] = U(h), [vx, vz] = W(h); return [f.x + ux * fwd + vx * side, f.z + uz * fwd + vz * side]; };
    const probe = (g, most) => { for (let d = 1; d <= most; d += 1) if (other(...g(d), id) || way(...g(d)) < 0.8) return d / 2; return most; }, depth = Math.min(11, probe((d) => P(-a - d, 0), 24) - 0), gl = Math.min(3.2, probe((d) => P(-a + 1, b + d), 7)), gr = Math.min(3.2, probe((d) => P(-a + 1, -b - d), 7)), yard = depth > 3.4, style = rnd() < 0.8 ? 0 : 1;
    if (yard && rnd() < 0.62) { // short stretches, left out where something is in the way or a neighbour's fence already stands
      const c = [P(-a + 2.4, b), P(-a + 2.4, b + gl), P(-a - depth, b + gl), P(-a - depth, -b - gr), P(-a + 2.4, -b - gr), P(-a + 2.4, -b)]; let run = null; const end = () => { if (run && run.length >= 4) put('cedar', [style, ...run]); run = null; };
      for (let i = 1; i < c.length; i++) { const [ax, az] = c[i - 1], [bx, bz] = c[i], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 2.4)), dir = Math.atan2(bx - ax, bz - az); let was = null; for (let k = 0; k < m; k++) { const p = [ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m], q = [ax + ((bx - ax) * (k + 1)) / m, az + ((bz - az) * (k + 1)) / m], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (other(mx, mz, id) || way(mx, mz) < 0.7 || way(...q) < 0.5 || lane(mx, mz, 1) || wet(mx, mz) || taken(mx, mz, dir)) { end(); was = null; continue; } const key = gk(mx, mz); (grid.get(key) || grid.set(key, []).get(key)).push([mx, mz, dir]); if (!run) run = [...p, ...q]; else if (was) run.splice(-2, 2, ...q); else run.push(...q); was = q; } }
      end();
    }
    const ok = (p, r) => !any(...p) && !walls(...p, r) && !crowded(...p, r + 0.5) && way(...p) > r && !wet(...p), set = (k, p, r, v) => { if (!ok(p, r)) return false; put(k, [...p, ...v]); stand(...p); return true; };
    if (yard && depth > 5) { const back = -a - depth + 1.8, u = rnd(); if (u < 0.2) set('hut', P(back + 0.3, (rnd() < 0.5 ? 1 : -1) * (b - 0.6)), 1.6, [h, Math.floor(rnd() * 4)]); if (u > 0.12 && u < 0.2) set('trampoline', P(-a - depth / 2, 0), 2, []); else if (u > 0.3 && u < 0.36) set('swings', P(-a - depth / 2, 0), 2.2, [h, 2, 0]); if (rnd() < 0.22) set('cafe', P(-a - 2.2, (rnd() - 0.5) * b), 1.1, [rnd() * TAU]); }
    const side = rnd() < 0.5 ? 1 : -1; if (rnd() < 0.5) set('wheelie', P(a - 1.6, side * (b + 0.55)), 0.5, [h + side * Math.PI / 2, rnd() < 0.6 ? 3 : 2]); if (rnd() < 0.07) set('stack', P(-a + 1.6, -side * (b + 0.45)), 0.5, [h - side * Math.PI / 2]);
    for (const s of [-1, 1]) if (rnd() < 0.7) for (let k = 0; k < 2; k++) { const p = P(a + 0.55 + rnd() * 0.3, s * (b - 0.3 - k * 1.1)); if (!any(...p) && way(...p) > 0.5 && !crowded(...p, 0.8)) put('shrub', [...p, 0.6 + rnd() * 0.5, rnd() < 0.2 ? 2 : rnd() < 0.7 ? 1 : 3]); }
    const e = w.edges[n.e], hw = e[6] / 10, l = Math.hypot(dx, dz) || 1, m = [0.75, 1.2, 1.8, 2.4, 3, 3.6].map((o) => [n.x - (dx / l) * (hw + o), n.z - (dz / l) * (hw + o)]).find((q) => way(...q) > 0.6); if (m && e[2] >= 4 && e[2] <= 6 && l > hw + 5 && !boxed(...m) && !walls(...m, 0.3) && !crowded(...m, 0.7) && !any(...m)) { mail.add(gk(...m)); put('mailbox', [...m, Math.atan2(dx, dz), 1 + Math.floor(rnd() * 3)]); stand(...m); }
  }
  // ---- along the roads: hydrants, green power boxes, and poles with wires on the older through roads
  w.edges.forEach((e, i) => {
    if (e[8] & 1 || e[2] < 2 || e[2] > 5) return; const p = e[9], hw = e[6] / 10, L = roads.len[i]; let run = 0; const step = 45; let last = null; const poles = e[2] >= 3 && e[2] <= 4, sd = (Math.floor((p[0] + p[1]) / 9000) & 1) ? 1 : -1;
    for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2] / 10, az = p[k - 1] / 10, bx = p[k] / 10, bz = p[k + 1] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue; const ux = (bx - ax) / l, uz = (bz - az) / l;
      for (; run < l; run += step) { const cx = ax + ux * run, cz = az + uz * run; if (!inMap(cx, cz) || skip(cx, cz) || L < 30) { last = null; continue; } const S = (o, s) => [cx + uz * o * s, cz - ux * o * s];
        if (poles) { const q = [2.6, 3.4, 4.4].map((o) => S(hw + o, sd)).find((v) => !any(...v) && !walls(...v, 0.35) && way(...v) > 0.35 && !wet(...v) && !near((T.pole || []).slice(-400), ...v, 24)); if (q) { const heading = Math.atan2(ux, uz), v = [...q, heading, 0]; put('pole', v); stand(...q); } }
        const u = rnd(); if (u < 0.14 && !near(T.hydrant, cx, cz, 110)) spot('hydrant', ...S(hw + 0.9, -sd), 0.25, [Math.atan2(uz * sd, -ux * sd)]); else if (u < 0.24) spot('cabinet', ...S(hw + 2.6, -sd), 0.6, [Math.atan2(uz * sd, -ux * sd)]); }
      run -= l; }
  });
  // wires run between neighbouring poles that face the same way
  const P = T.pole || []; const used = new Set(); P.forEach((p, i) => { let b = -1, bd = 62; for (let j = 0; j < P.length; j++) { if (j === i) continue; const q = P[j], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd && d > 18 && (q[0] - p[0]) * Math.sin(p[2]) + (q[1] - p[1]) * Math.cos(p[2]) > d * 0.8 && Math.abs(Math.sin(q[2] - p[2])) < 0.6) { bd = d; b = j; } } if (b >= 0 && !used.has(`${b},${i}`)) { used.add(`${i},${b}`); put('wire', [p[0], p[1], P[b][0], P[b][1], Math.sin(p[2]) * Math.sin(P[b][2]) + Math.cos(p[2]) * Math.cos(P[b][2]) > 0 ? 1 : -1, p[2], P[b][2]]); } });
  // trolley shelters in big car parks
  for (const r of rings('parking')) { const f = frame(r); if (f.a < 32 || f.b < 16) continue; for (const [a, b] of [[-0.35, 0.3], [0.35, -0.3]]) { const [x, z] = at(f, f.a * a, f.b * b); if (inside(r, x, z) && !walls(x, z, 2.4) && !lane(x, z, 1.5) && open(x, z, f.h, 2.8, 4.6)) put('corral', [x, z, f.h]); } }
  delete T._play; return T;
}
