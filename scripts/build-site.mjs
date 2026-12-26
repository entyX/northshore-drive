// Campus detail: ground cover, planting, seats, lamps and structures at UW Bothell / Cascadia College and North Creek High School.
//   public/data/site.json.gz   what site.js and the tile builder draw. Trees, lamps, benches, tables and bike racks go into the
//   city's own files, so they behave like all others. Run last: after map:build, measure and life:build (npm run site:build).
//   npm run site:build -- --fetch   downloads the two campus extracts from OpenStreetMap again
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { project } from './area.mjs';
import { NORTH_CREEK, CAMPUS } from './sites.mjs';
import { cityThings, QUERY } from './city-things.mjs';
import { terrain, surface } from '../src/data.js';
import { Ground } from '../src/physics.js';
import { Roads } from '../src/traffic.js';
const RAW = new URL('../data/raw/', import.meta.url), PUB = new URL('../public/data/', import.meta.url), BOX = { 'site-campus': '47.7555,-122.1970,47.7645,-122.1855', 'site-northcreek': '47.8205,-122.1875,47.8290,-122.1755' };
mkdirSync(RAW, { recursive: true });
for (const [n, b] of Object.entries(BOX)) if (process.argv.includes('--fetch') || !existsSync(new URL(`${n}.json`, RAW))) for (let t = 1; ; t++) {
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'local-map-builder/1.0' }, body: new URLSearchParams({ data: `[out:json][timeout:60];nwr(${b});out tags geom qt;` }), signal: AbortSignal.timeout(90000) });
  if (r.ok) { const x = await r.text(); JSON.parse(x); writeFileSync(new URL(`${n}.json`, RAW), x); break; } if (t > 5) throw new Error(`Overpass ${r.status}`); await new Promise((f) => setTimeout(f, 15000 * t));
}
if (process.argv.includes('--fetch') || !existsSync(new URL('city-things.json', RAW))) try { // the city works without it, with fewer real details
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'local-map-builder/1.0' }, body: new URLSearchParams({ data: `[out:json][timeout:120][bbox:47.728,-122.262,47.832,-122.148];(${QUERY});out tags geom qt;` }), signal: AbortSignal.timeout(150000) }), x = await r.text(); JSON.parse(x); writeFileSync(new URL('city-things.json', RAW), x);
} catch (e) { console.warn('city details not downloaded:', e.message); }
const rd = (n) => gunzipSync(readFileSync(new URL(`${n}.gz`, PUB))), json = (n) => JSON.parse(rd(n)), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), save = (n, v) => { const b = gzipSync(v, { level: 9 }); writeFileSync(new URL(`${n}.gz`, PUB), b); return `${(b.length / 1e3).toFixed(0)} kB`; };
const world = json('world.json'), life = json('life.json'), old = existsSync(new URL('site.json.gz', PUB)) ? json('site.json').added : null, dm = (v) => Math.round(v * 10), h100 = (v) => Math.round(Math.atan2(Math.sin(v), Math.cos(v)) * 100);

// Take out what the last run added, so running again changes nothing.
const added = { lamps: [], benches: [], tables: [], racks: [], trees: [] }, drop = (list, was = []) => { const k = new Set(was.map(String)); return list.filter((q) => !k.has(String(q))); };
world.lamps = drop(world.lamps, old?.lamps); for (const k of ['benches', 'tables', 'racks']) life[k] = drop(life[k], old?.[k]);
const T = rd('trees.bin'), X0 = world.x0, Z0 = world.z0, gone = new Set((old?.trees || []).map(String)); let trees = []; for (let i = 0; i < T.length; i += 5) { const t = [T.readUInt16LE(i), T.readUInt16LE(i + 2), T[i + 4]]; if (!gone.has(String(t))) trees.push(t); }

const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const before = trees.length; trees = trees.filter(([x, z]) => !inside(NORTH_CREEK.clear, X0 + x / 4, Z0 + z / 4)); console.log('placeholder trees replaced', before - trees.length);
const w = Object.assign(world, { buildings: json('buildings.json'), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(0) }), ground = new Ground(w), roads = new Roads(w);
let s = 77; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const cells = new Map(), key = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`; for (const e of w.edges) if (!(e[8] & 1)) for (let k = 2, p = e[9]; k < p.length; k += 2) { const q = [p[k - 2] / 10, p[k - 1] / 10, p[k] / 10, p[k + 1] / 10, e[6] / 10], n = Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 10) + 1, seen = new Set(); for (let i = 0; i <= n; i++) { const c = key(q[0] + ((q[2] - q[0]) * i) / n, q[1] + ((q[3] - q[1]) * i) / n); if (!seen.has(c)) { seen.add(c); (cells.get(c) || cells.set(c, []).get(c)).push(q); } } }
/** Metres to the edge of the nearest road or path. */
const way = (x, z) => { let b = 99; for (const a of [-20, 0, 20]) for (const c of [-20, 0, 20]) for (const [ax, az, bx, bz, hw] of cells.get(key(x + a, z + c)) || []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t) - hw); } return b; };
const walls = (x, z, r) => !!ground.hit(x, z, r, terrain(w, x, z)), standing = new Map(), stand = (x, z) => { const k = key(x, z); (standing.get(k) || standing.set(k, []).get(k)).push([x, z]); }, crowded = (x, z, r) => { for (const a of [-20, 0, 20]) for (const b of [-20, 0, 20]) for (const q of standing.get(key(x + a, z + b)) || []) if (Math.hypot(q[0] - x, q[1] - z) < r) return true; return false; }; for (const [x, z] of trees) stand(X0 + x / 4, Z0 + z / 4);
let refused = 0; const hard = (site, x, z) => site.areas.some(([k, r]) => /plaza|tennis|court|asphalt|rubber/.test(k) && inside(r, x, z)) && !site.areas.some(([k, r]) => k === 'bed' && inside(r, x, z));
function tree(x, z, h, type, gap, seen = false) { if (walls(x, z, type === 3 ? 0.9 : 1.4) || surface(w, x, z) === 3 || way(x, z) < (type === 3 ? 0.7 : 0.9) || crowded(x, z, gap)) { if (seen) refused++; return false; } const t = [Math.round((x - X0) * 4), Math.round((z - Z0) * 4), type | (Math.min(63, Math.max(1, Math.round(h / 0.75))) << 2)]; trees.push(t); added.trees.push(t); stand(x, z); return true; }
const area = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, scatter = (r, n, f) => { const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs); for (let i = 0, t = 0; i < n && t < n * 30; t++) { const x = a + rnd() * (b - a), z = c + rnd() * (d - c); if (inside(r, x, z) && f(x, z) !== false) i++; } };

// ------------------------------------------------------------ OpenStreetMap
/** Turns the campus extract into the same kind of list as sites.mjs. */
function mapped(file, site) {
  const T = site.things, put = (k, v) => (T[k] ||= []).push(v), out = [[], [], []]; for (const e of JSON.parse(readFileSync(new URL(`${file}.json`, RAW))).elements) {
    const t = e.tags || {}, g = (e.geometry || (e.lat ? [e] : [])).filter(Boolean).map((p) => project(p.lat, p.lon)); if (!g.length) continue; const n = g.length, x = g.reduce((a, p) => a + p[0], 0) / n, z = g.reduce((a, p) => a + p[1], 0) / n, [x0, z0, x1, z1] = site.box; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const ring = e.type === 'way' && n > 3 && g[0][0] === g[n - 1][0] && g[0][1] === g[n - 1][1] ? g.slice(0, -1) : null;
    if (ring && !t.building && !t['building:part']) {
      if (t.landuse === 'flowerbed' || t.leisure === 'garden') out[2].push(['bed', ring]); else if (t.landuse === 'forest' || t.natural === 'wood') out[0].push(['grove', ring]); else if (t.landuse === 'grass') out[1].push(['lawn', ring]);
      else if (t.leisure === 'outdoor_seating') { out[2].push(['plaza', ring]); scatter(ring, Math.max(2, Math.round(area(ring) / 26)), (a, b) => { if ((T.cafe || []).some((q) => Math.hypot(q[0] - a, q[1] - b) < 3.4) || walls(a, b, 1)) return false; put('cafe', [a, b, rnd() * 6.28]); }); }
      else if (t.leisure === 'bleachers') { let l = 0, h = 0; g.slice(1).forEach((p, i) => { const d = Math.hypot(p[0] - g[i][0], p[1] - g[i][1]); if (d > l) { l = d; h = Math.atan2(p[0] - g[i][0], p[1] - g[i][1]); } }); const c = CENTRE(x, z); put('bleachers', [x, z, Math.sin(h + Math.PI / 2) * (c[0] - x) + Math.cos(h + Math.PI / 2) * (c[1] - z) > 0 ? h + Math.PI / 2 : h - Math.PI / 2, l, 4]); }
    }
    if (t.highway === 'steps' && n > 1) put('steps', [g, 2.2, t.handrail === 'yes' ? 1 : 0]); if (t.barrier === 'fence' && !/construction/.test(JSON.stringify(t))) put('fence', [/chain/.test(t.fence_type || '') ? 2.4 : 1.8, g]);
    if (e.type !== 'node') { if (t.tourism === 'artwork' && /Dragonfly/.test(t.name || '')) put('dragonfly', [x, z, 1.9]); continue; } const p = nearWay(x, z), h = p ? Math.atan2(p[0] - x, p[1] - z) : 0;
    if (t.natural === 'stone') put('boulder', [x, z, 0.7 + rnd() * 0.6]); else if (t.emergency === 'fire_hydrant') put('hydrant', [x, z, h]); else if (t.emergency === 'phone') put('phone', [x, z, h]); else if (t.information === 'board') put('board', [x, z, h, t.name || 'North Creek Wetland']); else if (t.barrier === 'bollard') put('bollard', [x, z]);
    else if (t.name === 'Veterans Archway') put('arch', [x, z, h]); else if (t.name === 'Secret Gnome') put('gnome', [x, z, h]); else if (t.artwork_type === 'sculpture') put('sculpture', [x, z, h]); else if (t.name === 'Dragonfly Statue') put('dragonfly', [x, z, 1.9]); else if (t['generator:source'] === 'solar') put('solar', [x, z, 0.42, 4.6, 5]);
    else if (t.amenity === 'payment_terminal' || t.amenity === 'vending_machine') put('meter', [x, z, h]); else if (t.natural === 'tree') tree(x, z, 7 + rnd() * 5, /needle/.test(t.leaf_type || '') ? 1 : 2, 3.6);
    else if (t.amenity === 'bench' && !t.indoor) site.benches.push([x, z, h]); else if (t.leisure === 'picnic_table') site.tables.push([x, z, h]);
  } site.areas = [...out[0], ...out[1], ...out[2], ...site.areas];
}
const FIELD = [110, -56], CENTRE = () => FIELD;
function nearWay(x, z) { let b = null, bd = 20; for (const a of [-20, 0, 20]) for (const c of [-20, 0, 20]) for (const [ax, az, bx, bz] of cells.get(key(x + a, z + c)) || []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd && d > 0.05) { bd = d; b = [px, pz]; } } return b; }

mapped('site-campus', CAMPUS);
const lane = (x, z, r) => { const n = roads.nearest(x, z, 7, 1); return n && n.d < w.edges[n.e][6] / 10 + r; };
/** The point itself or the closest clear spot within a few metres. */
function clear(x, z, r, paths = true) { for (let d = 0; d <= 4; d += 0.5) for (let k = 0; k < (d ? 10 : 1); k++) { const a = x + Math.cos(k * 0.6283) * d, b = z + Math.sin(k * 0.6283) * d; if (!walls(a, b, r) && !lane(a, b, r + 0.4) && !crowded(a, b, r + 0.35) && (!paths || way(a, b) > r * 0.6)) return [a, b]; } return null; }
for (const site of [NORTH_CREEK, CAMPUS]) {
  const nc = site === NORTH_CREEK, tooNear = (list, x, z, d) => list.some((q) => Math.hypot(q[0] / 10 - x, q[1] / 10 - z) < d);
  for (const [x, z, h, fir] of site.trees) tree(x, z, h * (0.9 + rnd() * 0.25), fir ? 1 : 2, 2.2, true);
  for (const [x, z, a] of site.lamps) { const p = clear(x, z, 0.25); if (!p || tooNear(world.lamps, ...p, 9)) continue; const l = [dm(p[0]), dm(p[1]), h100(a), 12, 7]; world.lamps.push(l); added.lamps.push(l); stand(...p); }
  for (const [k, r, min] of [['benches', 0.8, 1.6], ['tables', 1.1, 2.4], ['racks', 1.4, 5]]) for (const [x, z, a, n] of site[k]) { if (tooNear(life[k], x, z, min)) continue; const p = clear(x, z, r, k !== 'benches'); if (!p) { refused++; continue; } const o = k === 'benches' ? [dm(p[0]), dm(p[1]), h100(a), 1] : k === 'racks' ? [dm(p[0]), dm(p[1]), h100(a), n] : [dm(p[0]), dm(p[1]), h100(a)]; life[k].push(o); added[k].push(o); stand(...p); }
  if (nc) { const keep = site.things.boardwalk.flat(), off = (x, z, d) => { for (let i = 1; i < keep.length; i++) { const [ax, az] = keep[i - 1], dx = keep[i][0] - ax, dz = keep[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < d) return false; } return Math.hypot(x - 789, z + 7086) > 6 && Math.hypot(x - 733, z + 7170.5) > 15; };
    for (const [r, per, lo, hi, firs, bush] of site.groves) { const A = area(r) / 100; scatter(r, Math.round(A * per), (x, z) => off(x, z, 2.2) && !hard(site, x, z) && tree(x, z, lo + (hi - lo) * rnd(), rnd() < firs ? 1 : 2, 3.2)); scatter(r, Math.round(A * bush), (x, z) => off(x, z, 2) && !hard(site, x, z) && tree(x, z, 1.5 + rnd() * 1.5, 3, 1.6)); } }
  // shrubs and grasses in the beds; full-size trees already stand in most groves on the campus
  const shrubs = (site.things.shrub ||= []); for (const [k, r] of site.areas) if (k === 'bed' || k === 'rain' || k === 'hedge') scatter(r, Math.min(k === 'rain' ? 420 : 160, Math.round(area(r) / (k === 'hedge' ? 0.7 : k === 'rain' ? 3.2 : 1.9))), (x, z) => { if (way(x, z) < 0.35 || walls(x, z, 0.35) || lane(x, z, 0.4)) return; shrubs.push([x, z, k === 'hedge' ? 1.1 : 0.35 + rnd() * 0.5, k === 'hedge' ? 0 : Math.floor(rnd() * (k === 'rain' ? 2 : 5)) + (k === 'rain' ? 5 : 0)]); });
  else if (k === 'grove' && !nc) scatter(r, Math.min(26, Math.round(area(r) / 45)), (x, z) => { if (!hard(site, x, z)) tree(x, z, rnd() < 0.5 ? 1.8 + rnd() : 6 + rnd() * 6, rnd() < 0.55 ? 3 : 2, 3.4); });
  // things that stand on the ground move aside from walls and lanes
  for (const k of ['hydrant', 'phone', 'board', 'bollard', 'boulder', 'gnome', 'sculpture', 'meter', 'bins', 'flag', 'cafe']) site.things[k] = (site.things[k] || []).map((q) => { const p = clear(q[0], q[1], { boulder: 0.7, cafe: 1.1, sculpture: 1, bins: 0.7 }[k] || 0.3, !['bollard', 'cafe'].includes(k)); if (!p) { refused++; return null; } return [...p, ...q.slice(2)]; }).filter(Boolean);
}
// Paving counts as paved underfoot and for tyres.
const S = Buffer.from(rd('surface.bin')); for (const site of [NORTH_CREEK, CAMPUS]) for (const [k, r] of site.areas) if (/plaza|tennis|court|asphalt/.test(k)) { const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]); for (let z = Math.floor((Math.min(...zs) - Z0) / 5); z <= (Math.max(...zs) - Z0) / 5; z++) for (let x = Math.floor((Math.min(...xs) - X0) / 5); x <= (Math.max(...xs) - X0) / 5; x++) { const i = z * (w.gx - 1) + x; if (S[i] === 0 && inside(r, X0 + x * 5 + 2.5, Z0 + z * 5 + 2.5)) S[i] = 2; } }

const osm = existsSync(new URL('city-things.json', RAW)) ? JSON.parse(readFileSync(new URL('city-things.json', RAW))) : null, campus = (x, z) => [NORTH_CREEK, CAMPUS].some(({ box: b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
for (const l of world.lamps) stand(l[0] / 10, l[1] / 10); for (const l of [world.poles, world.signs, world.stops, world.bus, life.benches, life.tables]) for (const q of l) stand(q[0] / 10, q[1] / 10);
const city = cityThings({ w, ground, roads, way, walls, clear, crowded, lane, stand, inside, wet: (x, z) => surface(w, x, z) === 3, rnd, osm, skip: campus }), fine = new Set(['net', 'hoop', 'goal', 'goalpost', 'bleachers', 'backstop', 'plates', 'dugout', 'pole', 'wire', 'tower', 'fence']), tenth = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : Array.isArray(v) ? v.map(tenth) : v), compact = Object.fromEntries(Object.entries(city).map(([k, v]) => [k, fine.has(k) ? JSON.parse(JSON.stringify(v), (_, q) => (typeof q === 'number' ? Math.round(q * 100) / 100 : q)) : tenth(v)]));
console.log('city', save('city.json', JSON.stringify(compact)), Object.fromEntries(Object.entries(city).map(([k, v]) => [k, v.length])));
const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(round) : v), sites = [NORTH_CREEK, CAMPUS].map((q) => ({ name: q.name, box: q.box, areas: q.areas.map(([k, r]) => [k, r.flatMap(([x, z]) => [dm(x), dm(z)])]), things: round(q.things) }));
for (const k of ['buildings', 'H', 'S', 'treeBytes']) delete world[k]; const clean = {}; for (const k of Object.keys(json('world.json'))) clean[k] = world[k];
const tb = Buffer.alloc(trees.length * 5); trees.forEach(([x, z, t], i) => { tb.writeUInt16LE(x, i * 5); tb.writeUInt16LE(z, i * 5 + 2); tb[i * 5 + 4] = t; });
console.log(save('site.json', JSON.stringify({ sites, added })), save('trees.bin', tb), save('life.json', JSON.stringify(life)), save('world.json', JSON.stringify(clean)), save('surface.bin', S)); console.log(Object.fromEntries(Object.entries(added).map(([k, v]) => [k, v.length])), 'no room for', refused); for (const q of sites) console.log(q.name, 'areas', q.areas.length, Object.fromEntries(Object.entries(q.things).map(([k, v]) => [k, v.length])));
