// Freeway guide signs from the destinations mapped in OpenStreetMap: exits, ramp entrances and route markers.
import { GUIDE, CLEAR, panelSize, placeText } from '../src/guide-signs.js';
const dm = (v) => Math.round(v * 10), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), list = (s) => (s ? s.split(';').map((v) => v.trim()).filter((v) => v && v !== 'none') : []);
const route = (s) => { const m = /^(I|SR|US|WA)[ -]?(\d+)(?: (North|South|East|West))?$/.exec(s.trim()); return m && [m[1] === 'WA' ? 'SR' : m[1], m[2], (m[3] || '').toUpperCase()]; };

/** Tags of one road that matter for signs, or null. */
export function destOf(t) {
  if (!t.destination && !t['destination:ref'] && !t['destination:street']) return null; const refs = list(t['destination:ref']), routes = refs.map(route).filter(Boolean).slice(0, 2);
  const places = [...new Set([...list(t.destination), ...refs.filter((r) => !route(r)), ...list(t['destination:street'])].map(placeText))].slice(0, 3); return { routes, places };
}

export function planGuides({ edges, nodes, junctions, project, inWorld, tools, log }) {
  const { at, headAt, beside, laneGap, spot, claim, search, arrivals, exits, outHead, prevOf, key, endOf, deckNear, heightAt } = tools, out = [], used = [], count = [0, 0, 0, 0], none = {};
  const busy = (x, z, r) => used.some((u) => Math.hypot(u[0] - x, u[1] - z) < r), miss = (k) => { none[k] = (none[k] || 0) + 1; };
  const add = (p, h, kind, arm, y, panels) => { out.push([dm(p[0]), dm(p[1]), Math.round(wrap(h) * 100), kind, dm(arm), Math.round(y * 100), panels]); used.push(p); count[kind]++; };
  /** What the road after this one is signed for: its own tags, or those a little further on while there is no choice to make. */
  const info = (i, dir) => { let left = 450; for (const seen = new Set(); left > 0 && !seen.has(i);) { const e = edges[i]; if (e.dest && (e.dest.routes.length || e.dest.places.length)) return e.dest; seen.add(i); left -= e.len; const o = exits(endOf(i, dir), 6).filter(([j]) => j !== i); if (o.length !== 1 || edges[o[0][0]].cls > 1) return null; [i, dir] = o[0]; } return null; };
  /** `dist` metres back from the end of a road, following the same road: [edge, dir, metres from its start, metres really gone]. */
  const back = (i, dir, dist) => { let gone = 0; for (const seen = new Set();;) { const e = edges[i]; if (dist - gone < e.len - 1) return [i, dir, e.len - dist + gone, dist]; gone += e.len; seen.add(i); const p = prevOf.get(key(i, dir)); if (!p || seen.has(p[0])) return null; [i, dir] = p; } };
  /** `v` metres along a road and whatever it runs on into, as [edge, dir, metres]. */
  const ahead = (i, dir, v) => { for (let k = 0; k < 6; k++) { const e = edges[i]; if (v <= e.len) return [i, dir, v]; v -= e.len; const o = exits(endOf(i, dir), 2).filter(([j]) => j !== i && edges[j].cls === e.cls); if (o.length !== 1) return null; [i, dir] = o[0]; } return null; };
  const exitNo = new Map(), splits = [];

  /** Panels on an arm over the road. Tries a few places further back; never under a bridge. */
  function overhead(i, dir, dist, panels, side) {
    const size = panels.map((p) => panelSize(p, GUIDE.OVERHEAD)), W = size.reduce((s, p) => s + p.w + 0.25, -0.25), top = CLEAR.over + Math.max(...size.map((s) => s.h + s.tab));
    for (const more of [0, 12, 25, 40, 60, 85, 110]) {
      const b = back(i, dir, dist + more); if (!b) return null; const [j, d, s] = b, e = edges[j], a = at(j, d, s); if (e.bridge) continue;
      for (const g of side ? [side, -side] : [1]) {
        const p = beside(j, d, s, { r: 0.28, h: top, kind: 'guide', same: 25, side: g, out: 2.2, reach: 3, slide: 4 }); if (!p) continue;
        const lat = -(p[0] - a.x) * a.uz + (p[1] - a.z) * a.ux, along = (p[0] - a.x) * a.ux + (p[1] - a.z) * a.uz, mid = g * Math.max(0, e.hw - W / 2 - 0.4), q = at(j, d, Math.min(e.len, Math.max(0, s + along)));
        if (deckNear(q.x, q.z, q.y, 26, top) || busy(p[0], p[1], 45)) continue;
        add(p, headAt(j, d, s), GUIDE.OVERHEAD, lat - mid, q.y, panels); return more;
      }
    }
    return null;
  }
  /** A panel on two legs. Both legs must stand clear of every lane. */
  function standing(i, dir, s, panel, kind = GUIDE.SIDE) {
    const { w } = panelSize(panel, kind), h = headAt(i, dir, s), rx = -Math.cos(h) * w * 0.3, rz = Math.sin(h) * w * 0.3, fits = (x, z) => [-1, 1].every((g) => laneGap(x + rx * g, z + rz * g, heightAt(x, z), 3)[0] > 0.75) && !busy(x, z, 14);
    for (const side of [1, -1]) { const p = beside(i, dir, s, { r: 0.1, h: 4, kind: 'guide', same: 14, side, out: w / 2 + 0.7, reach: 4, slide: 14, fits }); if (p) { add(p, h, kind, 0, heightAt(...p), [panel]); return true; } } return false;
  }

  // --- where a freeway or a ramp divides
  nodes.forEach((q, n) => {
    if (!inWorld(q.x, q.z)) return;
    for (const [i, dir] of arrivals(n, 2)) {
      const e = edges[i]; if (!e.oneway) continue; const outs = exits(n, 2).filter(([j]) => j !== i && edges[j].oneway); if (outs.length < 2) continue; const ramps = outs.filter(([j]) => edges[j].cls === 1), main = outs.find(([j]) => edges[j].cls === e.cls && e.cls !== 1); if (!ramps.length) continue;
      const H = outs.map(([j, d]) => wrap(headAt(j, d, Math.min(edges[j].len, 40)) - headAt(i, dir, Math.max(0, e.len - 5)))), order = outs.map((o, k) => [H[k], o]).sort((a, b) => b[0] - a[0]).map((o) => o[1]); // from the left
      const sides = (o) => (order.indexOf(o) === 0 ? -1 : 1), panels = []; for (const o of order) { if (main && o === main) continue; const d = info(...o); if (d) panels.push([o, ['', d.routes, d.places, '', sides(o)]]); }
      if (!panels.length || !main && panels.length < 2 || !main && JSON.stringify(panels[0][1].slice(1, 3)) === JSON.stringify(panels.at(-1)[1].slice(1, 3))) continue; splits.push({ n, i, dir, main, panels, x: q.x, z: q.z });
    }
  });
  for (const j of junctions) { const [x, z] = project(j.lat, j.lon), s = splits.filter((v) => v.main).map((v) => [Math.hypot(v.x - x, v.z - z), v]).sort((a, b) => a[0] - b[0])[0]; if (j.tags.ref && s && s[0] < 45) exitNo.set(s[1], j.tags.ref); }
  for (const s of splits) { const no = exitNo.get(s); if (no) for (const [, p] of s.panels) p[0] = no; if (overhead(s.i, s.dir, 22, s.panels.map((p) => p[1]), s.main ? s.panels[0][1][4] : 0) === null) miss('exit'); }
  for (const s of splits) if (s.main && edges[s.i].cls === 0) for (const [m, note] of [[805, '1/2 MILE'], [402, '1/4 MILE']]) { if (!back(s.i, s.dir, m + 20)) continue; if (overhead(s.i, s.dir, m, s.panels.map(([, p]) => [p[0], p[1], p[2], note, 0]), 1) === null) miss('ahead'); break; }
  // the small sign in the gore, where ramp and road have parted
  for (const s of splits) if (s.main && exitNo.has(s)) for (const [[j, d], p] of s.panels) {
    let ok = false; const [m, md] = s.main; for (let v = 12; v < 260 && !ok; v += 3) { const A = ahead(j, d, v), B = ahead(m, md, v); if (!A || !B) break; const a = at(...A), b = at(...B), ra = edges[A[0]].hw, rb = edges[B[0]].hw, g = Math.hypot(a.x - b.x, a.z - b.z) - ra - rb; if (g < 2.9) continue; if (g > 18) break; const t = (rb + g / 2) / (g + ra + rb), x = b.x + (a.x - b.x) * t, z = b.z + (a.z - b.z) * t; if (!edges[A[0]].bridge && !edges[B[0]].bridge && spot(x, z, { r: 0.1, h: 3.2, kind: 'guide', same: 8 }, false) && !busy(x, z, 12)) { claim(x, z, { r: 0.1, kind: 'guide' }); add([x, z], headAt(...B), GUIDE.GORE, 0, heightAt(x, z), [[p[0], [], [], '', p[4]]]); ok = true; } } if (!ok) miss('gore');
  }
  // --- on-ramps from the streets
  edges.forEach((e, i) => { if (e.cls !== 1 || !e.oneway || !inWorld(e.d[0][0], e.d[0][1])) return; if (!arrivals(e.a, 5).some(([j]) => edges[j].cls >= 2 && j !== i)) return; const d = info(i, 1); if (!d?.routes.length) return; if (!standing(i, 1, Math.min(16, e.len * 0.6), ['', d.routes, d.places.slice(0, 2), '', 0])) miss('ramp'); });
  // --- route shields along the numbered roads
  const axis = (r) => (r === '405' || Number(r) % 2 ? 'z' : 'x'), shown = [];
  edges.forEach((e, i) => {
    const r = e.ref && e.ref.split(';').map(route).find(Boolean); if (!r || e.cls > 3 || e.round || e.len < 60) return;
    for (const dir of e.oneway ? [1] : [1, -1]) for (let s = 40; s < e.len - 15; s += 200) {
      const a = at(i, dir, s), v = axis(r[1]) === 'z' ? -a.uz : a.ux; if (Math.abs(v) < 0.45 || !inWorld(a.x, a.z)) continue; const way = axis(r[1]) === 'z' ? (v > 0 ? 'NORTH' : 'SOUTH') : v > 0 ? 'EAST' : 'WEST';
      if (shown.some((q) => q[2] === r[1] && q[3] === way && Math.hypot(q[0] - a.x, q[1] - a.z) < 1300)) continue; const p = beside(i, dir, s, { r: 0.05, h: 3, kind: 'sign', same: 6, own: true, out: e.cls <= 1 ? 2 : 1.3, slide: 12 }); if (!p) { miss('route'); continue; }
      shown.push([a.x, a.z, r[1], way]); add(p, headAt(i, dir, s), GUIDE.ROUTE, 0, heightAt(...p), [['', [[r[0], r[1], way]], [], '', 0]]);
    }
  });
  log('guide signs', count[0], 'overhead', count[1], 'at ramps', count[2], 'route shields', count[3], 'in gores | exits', splits.filter((s) => s.main).length, 'ramp splits', splits.filter((s) => !s.main).length, 'numbered', exitNo.size, '| no room', JSON.stringify(none)); return out;
}
