import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url)));
const w = JSON.parse(rd('world.json')), b = JSON.parse(rd('buildings.json'));
const hb = rd('height.bin'), H = new Uint16Array(hb.buffer, hb.byteOffset, hb.length / 2);
const ground = (x, z) => { const u = (x - w.x0) / w.cell, v = (z - w.z0) / w.cell, i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * w.gx + i; const s = (k) => H[k] / 200 + w.hMin; return (s(q) * (1 - f) + s(q + 1) * f) * (1 - g) + (s(q + w.gx) * (1 - f) + s(q + w.gx + 1) * f) * g; };
const named = (re) => w.pois.filter((p) => re.test(p[0]));

test('campus, city and high schools are present', () => {
  for (const re of [/UW1/, /UW2/, /^CC1/, /^CC2/, /^CC3/, /Discovery Hall/, /Innovation Hall/, /Bothell High/, /Inglemoor High/, /Woodinville High/, /North Creek High/, /Innovation Lab High/]) assert.ok(named(re).length, String(re));
  assert.ok(b.length > 37000); assert.ok(w.city.length);
});
test('bridges meet the ground and have drivable grades', () => {
  const step = [], grade = [], drive = [];
  for (const [i, e] of w.edges.entries()) if (e[8] & 1 && e[2] < 10) {
    const p = e[9], h = e[10]; for (let k = 1; k < h.length; k++) { const l = Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 10; if (l > 1) (e[2] <= 6 ? grade : drive).push([Math.abs(h[k] - h[k - 1]) / 100 / l, i]); }
    for (const [n, k] of [[e[0], 0], [e[1], h.length - 1]]) if (w.edges.some((f) => !(f[8] & 1) && f[2] < 10 && (f[0] === n || f[1] === n))) (e[2] <= 6 ? step : drive).push([h[k] / 100 - ground(p[2 * k] / 10, p[2 * k + 1] / 10), i, e[3] < 0 ? '' : w.names[e[3]]]);
  }
  step.sort((a, c) => Math.abs(c[0]) - Math.abs(a[0])); grade.sort((a, c) => c[0] - a[0]);
  console.log('worst abutment steps', step.slice(0, 8).map((s) => `${s[0].toFixed(2)}m ${s[2]}#${s[1]}`)); console.log('worst grades', grade.slice(0, 5));
  console.log('driveway decks with a step over 1 m:', drive.filter((d) => d.length === 3 && Math.abs(d[0]) > 1).length);
  assert.ok(Math.abs(step[0][0]) < 1, `step ${step[0]}`); assert.ok(grade[0][0] < 0.22, `service deck grade ${grade[0]}`); const pub = grade.find((g) => w.edges[g[1]][2] <= 5); assert.ok(pub[0] < 0.15, `street grade ${pub}`);
});
test('ground roads are drivable', () => {
  let bad = 0, n = 0;
  for (const e of w.edges) if (e[2] <= 5 && !(e[8] & 1)) { const p = e[9]; for (let k = 2; k < p.length; k += 2) { const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10; if (l < 4) continue; n++; if (Math.abs(ground(p[k] / 10, p[k + 1] / 10) - ground(p[k - 2] / 10, p[k - 1] / 10)) / l > 0.2) bad++; } }
  console.log('segments over 20% grade', bad, 'of', n); assert.ok(bad / n < 0.01);
});
test('main road network is connected', () => {
  const adj = w.nodes.map(() => []); for (const e of w.edges) if (e[2] < 10) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); }
  const seen = new Uint8Array(w.nodes.length); let best = 0, total = 0;
  for (let s = 0; s < adj.length; s++) if (!seen[s] && adj[s].length) { let c = 0; const st = [s]; seen[s] = 1; while (st.length) { const n = st.pop(); c++; for (const m of adj[n]) if (!seen[m]) { seen[m] = 1; st.push(m); } } total += c; best = Math.max(best, c); }
  console.log('largest network', best, '/', total); assert.ok(best / total > 0.93);
});
test('no earth banks stand on freeways, ramps or main roads', () => {
  // The whole paved width counts, not only the ends of each segment. The outer 60 m of the map has no terrain.
  const bad = new Map(), inside = (x, z) => x > w.x0 + 60 && z > w.z0 + 60 && x < w.x0 + (w.gx - 1) * w.cell - 60 && z < w.z0 + (H.length / w.gx - 1) * w.cell - 60;
  for (const [i, e] of w.edges.entries()) {
    if (e[2] > 4 || e[8] & 1) continue; const p = e[9], hw = e[6] / 10;
    for (let k = 2; k < p.length; k += 2) {
      const ax = p[k - 2] / 10, az = p[k - 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = Math.hypot(dx, dz), n = Math.floor(l / 2.5); if (n < 1) continue;
      for (const o of [-0.8, -0.4, 0, 0.4, 0.8]) for (let j = 1; j <= n; j++) {
        const at = (s) => [ax + dx * s - (dz / l) * o * hw, az + dz * s + (dx / l) * o * hw], a = at((j - 1) / n), b = at(j / n); if (!inside(...a) || !inside(...b)) continue;
        const g = Math.abs(ground(...b) - ground(...a)) / (l / n); if (g > 0.35 && g > (bad.get(i)?.[0] || 0)) bad.set(i, [g, Math.round(b[0]), Math.round(b[1]), e[2]]);
      }
    }
  }
  const list = [...bad].sort((a, c) => c[1][0] - a[1][0]); console.log('steep spots on main roads:', list.length, list.slice(0, 12).map(([i, s]) => `#${i} ${(s[0] * 100).toFixed(0)}% at ${s[1]},${s[2]}`).join(' | '));
  // One known spot: two ramps 2 m apart with 4 m between their heights, which needs a retaining wall and not ground.
  assert.ok(list.length <= 1, `${list.length} spots`); assert.ok(!list.length || list[0][1][0] < 0.45);
});
