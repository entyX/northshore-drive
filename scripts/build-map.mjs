// Compiles data/raw into the compact game files in public/data.
import { lidarCorrection } from './ground.mjs';
import { levelFootDecks } from './footdecks.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { PNG } from 'pngjs';
import { BBOX, ORIGIN, project, unproject, tileXY, demTiles } from './area.mjs';
import { furnish } from './furniture.mjs';
import { destOf } from './guides.mjs';
import { alignMerges, levelMerges, mergeList } from './merge.mjs';
import { partHalves } from './halves.mjs';

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const RAW = new URL('../data/raw/', import.meta.url), OUT = new URL('../public/data/', import.meta.url);
const load = (n) => JSON.parse(readFileSync(new URL(n, RAW))).elements;

let seed = 20261223;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dm = (v) => Math.round(v * 10);

// ---------------------------------------------------------------- extent
const CHUNK = 320, CELL = 5;
const [west, south] = project(BBOX[0], BBOX[1]), [east, north] = project(BBOX[2], BBOX[3]);
const cx0 = Math.floor(west / CHUNK), cx1 = Math.ceil(east / CHUNK), cz0 = Math.floor(north / CHUNK), cz1 = Math.ceil(south / CHUNK);
const X0 = cx0 * CHUNK, Z0 = cz0 * CHUNK, W = (cx1 - cx0) * CHUNK, H = (cz1 - cz0) * CHUNK;
const GX = W / CELL + 1, GZ = H / CELL + 1;
const inWorld = (x, z) => x > X0 && z > Z0 && x < X0 + W && z < Z0 + H;

// ---------------------------------------------------------------- elevation
const tiles = new Map();
for (const { x, y } of demTiles()) tiles.set(`${x}_${y}`, PNG.sync.read(readFileSync(new URL(`dem/${x}_${y}.png`, RAW))).data);
const ts = [...tiles.keys()].map((k) => k.split('_').map(Number));
const tx0 = Math.min(...ts.map((t) => t[0])), tx1 = Math.max(...ts.map((t) => t[0])), ty0 = Math.min(...ts.map((t) => t[1])), ty1 = Math.max(...ts.map((t) => t[1]));
const DW = (tx1 - tx0 + 1) * 256, DH = (ty1 - ty0 + 1) * 256, demA = new Float32Array(DW * DH);
for (const [k, d] of tiles) {
  const [tx, ty] = k.split('_').map(Number);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const p = (j * 256 + i) * 4;
    demA[((ty - ty0) * 256 + j) * DW + (tx - tx0) * 256 + i] = d[p] * 256 + d[p + 1] + d[p + 2] / 256 - 32768;
  }
}
const tileAt = (x, z) => {
  const [a, b] = tileXY(...unproject(x, z));
  const u = clamp((a - tx0) * 256 - 0.5, 0, DW - 1.001), v = clamp((b - ty0) * 256 - 0.5, 0, DH - 1.001);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * DW + i;
  return (demA[q] * (1 - f) + demA[q + 1] * f) * (1 - g) + (demA[q + DW] * (1 - f) + demA[q + DW + 1] * f) * g;
};
const lidar = lidarCorrection(tileAt), demAt = lidar ? (x, z) => tileAt(x, z) + lidar(x, z) : tileAt;
const ground = new Float32Array(GX * GZ);
for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) ground[j * GX + i] = demAt(X0 + i * CELL, Z0 + j * CELL);
const bilinear = (arr, x, z) => {
  const u = clamp((x - X0) / CELL, 0, GX - 1.001), v = clamp((z - Z0) / CELL, 0, GZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * GX + i;
  return (arr[q] * (1 - f) + arr[q + 1] * f) * (1 - g) + (arr[q + GX] * (1 - f) + arr[q + GX + 1] * f) * g;
};
log('elevation', GX, 'x', GZ);

// ---------------------------------------------------------------- source features
const buildingsRaw = load('buildings.json').filter((e) => e.type === 'way');
const features = load('features.json').filter((e) => e.type !== 'relation');
const relations = load('relations.json');
const signsRaw = existsSync(new URL('signs.json', RAW)) ? load('signs.json') : []; // optional: npm run map:fetch signs
const toPts = (g) => g.map((p) => project(p.lat, p.lon));

function stitch(members) {
  const segs = members.filter((m) => m.geometry?.length > 1).map((m) => m.geometry.map((p) => [p.lat, p.lon])), rings = [];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (segs.length) {
    let ring = segs.pop();
    for (let found = true; found && !same(ring[0], ring[ring.length - 1]);) {
      found = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], end = ring[ring.length - 1];
        if (same(s[0], end)) ring = ring.concat(s.slice(1));
        else if (same(s[s.length - 1], end)) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        segs.splice(i, 1); found = true; break;
      }
    }
    if (ring.length > 3) rings.push(ring.map((p) => project(...p)));
  }
  return rings;
}
const M = 200;
function clipRing(r) {
  if (r.every(([x, z]) => x > X0 - M && z > Z0 - M && x < X0 + W + M && z < Z0 + H + M)) return r;
  for (const [ax, lim, s] of [[0, X0 - M, 1], [0, X0 + W + M, -1], [1, Z0 - M, 1], [1, Z0 + H + M, -1]]) {
    const o = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], da = (a[ax] - lim) * s, db = (b[ax] - lim) * s;
      if (da >= 0) o.push(a);
      if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    r = o;
    if (r.length < 3) return null;
  }
  return r;
}
const areaOf = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
const centroid = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const open = (r) => { const a = r[0], b = r[r.length - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 ? r.slice(0, -1) : r; };

// ---------------------------------------------------------------- rasters (2.5 m)
const RC = 2.5, RW = W / RC, RH = H / RC;
function fillPoly(rings, fn) {
  let z0 = Infinity, z1 = -Infinity;
  for (const r of rings) for (const p of r) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const j0 = clamp(Math.floor((z0 - Z0) / RC), 0, RH), j1 = clamp(Math.ceil((z1 - Z0) / RC), 0, RH), xs = [];
  for (let j = j0; j < j1; j++) {
    const z = Z0 + (j + 0.5) * RC; xs.length = 0;
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      const a = r[k], b = r[i];
      if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = clamp(Math.ceil((xs[k] - X0) / RC - 0.5), 0, RW), b = clamp(Math.ceil((xs[k + 1] - X0) / RC - 0.5), 0, RW);
      for (let i = a; i < b; i++) fn(j * RW + i);
    }
  }
}
function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l, 0, 1) : 0;
  return [Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t), t];
}
function strokeLine(pts, hw, fn) {
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    const i0 = clamp(Math.floor((Math.min(a[0], b[0]) - hw - X0) / RC), 0, RW), i1 = clamp(Math.ceil((Math.max(a[0], b[0]) + hw - X0) / RC), 0, RW);
    const j0 = clamp(Math.floor((Math.min(a[1], b[1]) - hw - Z0) / RC), 0, RH), j1 = clamp(Math.ceil((Math.max(a[1], b[1]) + hw - Z0) / RC), 0, RH);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++)
      if (segDist(X0 + (i + 0.5) * RC, Z0 + (j + 0.5) * RC, a, b)[0] <= hw) fn(j * RW + i);
  }
}
const rIdx = (x, z) => { const i = Math.floor((x - X0) / RC), j = Math.floor((z - Z0) / RC); return i < 0 || j < 0 || i >= RW || j >= RH ? -1 : j * RW + i; };

// ---------------------------------------------------------------- land areas
// Paint order is array order.
const KINDS = ['residential', 'commercial', 'industrial', 'school', 'farm', 'park', 'golf', 'grass', 'scrub', 'wetland', 'wood', 'garden', 'sand', 'dirt', 'playground', 'paved', 'parking', 'track', 'pitch', 'court', 'baseball', 'pool', 'water'];
const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
function areaKind(t) {
  const { landuse: l, natural: n, leisure: s, amenity: a } = t;
  if (n === 'water' || l === 'basin' && t.basin !== 'detention') return 'water';
  if (n === 'wetland') return 'wetland';
  if (n === 'wood' || l === 'forest') return 'wood';
  if (n === 'scrub' || n === 'heath') return 'scrub';
  if (n === 'sand' || n === 'beach' || t.golf === 'bunker') return 'sand';
  if (n === 'grassland') return 'grass';
  if (s === 'pitch') return /baseball|softball/.test(t.sport) ? 'baseball' : /tennis|basketball|pickleball|skateboard/.test(t.sport) ? 'court' : 'pitch';
  if (s === 'track') return 'track';
  if (s === 'swimming_pool') return 'pool';
  if (s === 'playground') return 'playground';
  if (s === 'golf_course') return 'golf';
  if (s === 'garden' || l === 'flowerbed') return 'garden';
  if (s === 'park' || s === 'nature_reserve' || s === 'dog_park') return 'park';
  if (a === 'parking' && !/underground|multi-storey|rooftop/.test(t.parking)) return 'parking';
  if (/^(school|college|university|kindergarten)$/.test(a)) return 'school';
  if (t.highway === 'pedestrian' && t.area === 'yes') return 'paved';
  if (/^(grass|meadow|recreation_ground|village_green|cemetery)$/.test(l)) return 'grass';
  if (l === 'residential') return 'residential';
  if (l === 'commercial' || l === 'retail') return 'commercial';
  if (l === 'industrial' || l === 'depot') return 'industrial';
  if (l === 'construction' || l === 'brownfield') return 'dirt';
  if (/^(farmland|farmyard|orchard|vineyard|plant_nursery|greenhouse_horticulture)$/.test(l)) return 'farm';
  return null;
}
const areas = [], streams = [], spaces = [];
const addArea = (t, rings) => {
  const k = areaKind(t); if (!k || t.building) return;
  rings = rings.map(open).map(clipRing).filter((r) => r && r.length > 2);
  if (rings.length) areas.push({ k: K[k], rings, size: Math.abs(areaOf(rings[0])), t });
};
for (const e of features) {
  if (e.type !== 'way' || !e.geometry) continue;
  const pts = toPts(e.geometry), closed = pts.length > 3 && e.geometry[0].lat === e.geometry.at(-1).lat && e.geometry[0].lon === e.geometry.at(-1).lon, t = e.tags;
  if (t.amenity === 'parking_space' && closed) spaces.push(open(pts));
  else if (closed && !/tree_row|cliff|coastline/.test(t.natural)) addArea(t, [pts]);
  if (/^(stream|river|ditch)$/.test(t.waterway) && !t.tunnel) streams.push({ pts, w: t.waterway === 'river' ? 9 : t.waterway === 'stream' ? 1.1 : 0.7 });
}
let cityRings = [];
for (const e of relations) {
  const m = e.members.filter((m) => m.type === 'way');
  if (e.id === 237656) { cityRings = stitch(m.filter((q) => q.role !== 'inner')); continue; }
  if (!e.tags.building) addArea(e.tags, [...stitch(m.filter((q) => q.role !== 'inner')), ...stitch(m.filter((q) => q.role === 'inner'))]);
}
areas.sort((a, b) => a.k - b.k || b.size - a.size);
const zone = new Uint8Array(RW * RH).fill(255); // last-painted area kind
const lot = new Uint8Array(RW * RH); // land use only, for classifying buildings
for (const a of areas) { fillPoly(a.rings, (i) => { zone[i] = a.k; }); if (a.k <= K.farm) fillPoly(a.rings, (i) => { lot[i] = a.k + 1; }); }
for (const s of streams) strokeLine(s.pts, Math.max(s.w, 1.3), (i) => { zone[i] = K.water; });
log('areas', areas.length);

// ---------------------------------------------------------------- roads
// cls: 0 motorway 1 ramp 2 primary 3 secondary 4 tertiary 5 residential 6 service 7 driveway/aisle | 10 footway 11 path 12 cycleway 13 steps 14 crossing 15 rail
const CLS = { motorway: 0, trunk: 0, motorway_link: 1, trunk_link: 1, primary: 2, primary_link: 1, secondary: 3, secondary_link: 1, tertiary: 4, tertiary_link: 1, residential: 5, unclassified: 5, living_street: 5, service: 6 };
const names = [], nameIdx = new Map();
const nameId = (n) => { if (!n) return -1; if (!nameIdx.has(n)) { nameIdx.set(n, names.length); names.push(n); } return nameIdx.get(n); };
const ways = [];
for (const e of features) {
  if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
  const t = e.tags; let cls = CLS[t.highway];
  if (t.area === 'yes' || t.highway === 'construction' || t.highway === 'proposed') continue;
  if (cls === undefined) {
    if (/^(rail|light_rail)$/.test(t.railway)) cls = 15; // an old railway that is now a trail, such as the Burke-Gilman, is a trail
    else if (t.highway === 'footway') cls = t.footway === 'crossing' ? 14 : 10;
    else if (t.highway === 'pedestrian') cls = 10;
    else if (t.highway === 'path') cls = 11;
    else if (t.highway === 'cycleway') cls = 12;
    else if (t.highway === 'steps') cls = 13;
    else if (t.highway === 'track') cls = 11;
    else continue;
  }
  if (cls === 6 && /driveway|parking_aisle|drive-through|emergency_access/.test(t.service)) cls = 7;
  if (t.tunnel === 'yes' && cls >= 10) continue;
  const oneway = cls < 10 && (t.oneway === 'yes' || t.oneway === '1' || t.oneway === '-1' || t.junction === 'roundabout' || t.junction === 'circular' || cls === 0);
  let lanes = parseInt(t.lanes) || (cls === 0 ? 3 : cls === 1 ? 1 : cls >= 6 ? 1 : oneway ? 1 : 2);
  lanes = clamp(lanes, oneway || cls >= 6 ? 1 : 2, 8);
  let split = null; // lanes [with the line, against it, shared turn lane] where the map gives them
  if (!oneway && cls <= 4) {
    const num = (k) => parseInt(t[k]) || 0, per = (k) => (t[k] ? t[k].split('|').length : 0), both = num('lanes:both_ways'); let f = num('lanes:forward') || per('turn:lanes:forward'), b = num('lanes:backward') || per('turn:lanes:backward');
    if (f && b && !parseInt(t.lanes)) lanes = clamp(f + b + both, 2, 8); if (f && !b) b = lanes - f - both; else if (b && !f) f = lanes - b - both; const mid = lanes - f - b; if (f > 0 && b > 0 && (mid === 0 || mid === 1)) split = [f, b, mid];
  }
  let hw = cls === 0 ? lanes * 1.8 + 2 : cls === 1 ? lanes * 1.9 + 1 : cls <= 4 ? lanes * 1.7 + 0.8 : cls === 5 ? Math.max(4, lanes * 1.7) : cls === 6 ? 3 : cls === 7 ? (t.service === 'parking_aisle' ? 3 : 1.9)
    : cls === 10 ? (t.highway === 'pedestrian' ? 2.4 : 1) : cls === 11 ? 0.8 : cls === 12 ? 1.6 : cls === 13 ? 1.2 : cls === 14 ? 1.5 : 1.6;
  if (parseFloat(t.width) > 1 && cls >= 6) hw = clamp(parseFloat(t.width) / 2, 0.7, 8);
  const ll = e.geometry.map((p) => `${p.lat},${p.lon}`);
  const pts = toPts(e.geometry);
  if (t.oneway === '-1') { ll.reverse(); pts.reverse(); }
  const bridge = !!t.bridge && t.bridge !== 'no';
  const mph = parseInt(t.maxspeed) || [60, 40, 35, 35, 30, 25, 15, 10][cls] || 0;
  const turn = (v) => v ? v.split('|').map((q) => (/left/.test(q) && !/merge/.test(q) ? 1 : 0) | (/through/.test(q) ? 2 : 0) | (/(^|;|_)right/.test(q) && !/merge/.test(q) ? 4 : 0)) : null;
  const turns = cls <= 5 && t.oneway !== '-1' ? [turn(oneway ? t['turn:lanes'] : t['turn:lanes:forward']), turn(oneway ? null : t['turn:lanes:backward'])] : null;
  ways.push({ turns, split, id: e.id, guess: cls < 10 && !(parseInt(t.maxspeed) > 0), round: /^(roundabout|circular|mini_roundabout)$/.test(t.junction), flip: t.oneway === '-1', cls, lanes, oneway, hw, ll, pts, bridge, level: parseInt(t.layer) || (bridge ? 1 : 0), name: nameId(t.name || t.ref), mph, aisle: t.service === 'parking_aisle', crossing: t.crossing, ref: t.ref, dest: cls <= 1 ? destOf(t) : null });
}
// split into edges
const use = new Map(), sig = new Set();
for (const w of ways) if (w.cls < 10) w.ll.forEach((k, i) => use.set(k, (use.get(k) || 0) + (i && i < w.ll.length - 1 ? 2 : 1)));
for (const e of features) if (e.type === 'node') {
  const k = `${e.lat},${e.lon}`;
  if (e.tags.highway === 'traffic_signals' && use.has(k)) sig.add(k);
}
const nodes = [], nodeIdx = new Map(), edges = [];
const nodeOf = (k, p) => { let i = nodeIdx.get(k); if (i === undefined) { i = nodes.length; nodeIdx.set(k, i); nodes.push({ key: k, x: p[0], z: p[1], sig: sig.has(k), e: [] }); } return i; };
for (const w of ways) {
  const cut = [0];
  for (let i = 1; i < w.ll.length - 1; i++) if (w.cls < 10 && (use.get(w.ll[i]) > 2 || sig.has(w.ll[i]))) cut.push(i);
  cut.push(w.ll.length - 1);
  for (let c = 1; c < cut.length; c++) {
    const pts = w.pts.slice(cut[c - 1], cut[c] + 1), ll = w.ll.slice(cut[c - 1], cut[c] + 1);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < 0.2) continue;
    const e = { ...w, pts, ll, len, a: nodeOf(ll[0], pts[0]), b: nodeOf(ll.at(-1), pts.at(-1)) };
    nodes[e.a].e.push(edges.length); nodes[e.b].e.push(edges.length); edges.push(e);
  }
}
log('edges', edges.length, 'nodes', nodes.length);

// densify; d = [x, z, h, s]
for (const e of edges) {
  const d = [[...e.pts[0], 0, 0]]; let s = 0;
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1], b = e.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 6));
    for (let k = 1; k <= n; k++) d.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0, s + (l * k) / n]);
    s += l;
  }
  e.d = d;
}
log('halves of divided streets moved apart [pieces, most m]', JSON.stringify(partHalves(edges, nodes)));
{ const m = alignMerges(edges, nodes); log('ramps set beside their road', m.merges, 'split roads', m.splits); }
// OSM often ends a bridge right beside the road below. The deck really runs on until its bank is clear of that road.
{
  const at = new Map(), C = 40, CLEAR = 9; let grown = 0;
  edges.forEach((e, i) => { if (!e.bridge && (e.cls <= 5 || e.cls === 12)) for (let k = 1; k < e.d.length; k++) { const key = `${Math.floor(e.d[k][0] / C)},${Math.floor(e.d[k][1] / C)}`; if (!at.has(key)) at.set(key, []); at.get(key).push([i, k]); } });
  const above = (p, f, u, v) => { // is p, on edge f, high up beside a lower road, or over a trail that passes below?
    const gx = Math.floor(p[0] / C), gz = Math.floor(p[1] / C), y = demAt(p[0], p[1]);
    for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const [j, k] of at.get(`${gx + q},${gz + r}`) || []) { const g = edges[j]; if (g === f || g.bridge) continue; const a = g.d[k - 1], b = g.d[k], [d, t] = segDist(p[0], p[1], a, b); if (g.cls === 12) { const dx = b[0] - a[0], dz = b[1] - a[1], ux = v[0] - u[0], uz = v[1] - u[1]; const up = y - demAt(a[0] + dx * t, a[1] + dz * t); if (up > 2 && d < g.hw + 2 + Math.min(12, up * 1.8) && Math.abs(dx * ux + dz * uz) < 0.8 * Math.hypot(dx, dz) * Math.hypot(ux, uz)) return true; continue; } if (d < f.hw + g.hw + CLEAR && y - demAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) > 0.9 + Math.max(0, d - g.hw - 4) * 0.35) return true; }
    return false;
  };
  const ends = (ok) => edges.filter((e) => e.bridge && ok(e)).flatMap((e) => [[e.a, e.level, 0], [e.b, e.level, 0]]);
  const extend = (ok, holds, most) => { const todo = ends(ok); while (todo.length) {
    const [n, level, run] = todo.pop();
    for (const j of [...nodes[n].e]) {
      const f = edges[j]; if (f.bridge || !ok(f) || run > most) continue; const fwd = f.a === n, D = fwd ? f.d : [...f.d].reverse(), s = (p) => (fwd ? p[3] : f.len - p[3]);
      let k = 0; while (k < D.length && holds(D[k], f, D[Math.max(0, k - 1)], D[Math.min(D.length - 1, k + 1)])) k++; if (!k) continue; grown++;
      if (k >= D.length - 1 || f.len - s(D[k]) < 8) { f.bridge = true; f.level = Math.max(level, f.level); todo.push([fwd ? f.b : f.a, level, run + f.len]); continue; }
      const m = nodes.length, i = fwd ? k : f.d.length - 1 - k; nodes.push({ x: D[k][0], z: D[k][1], sig: false, e: [] });
      const part = (d0) => { const o = d0[0][3], d = d0.map((p) => [p[0], p[1], 0, p[3] - o]); return { d, len: d.at(-1)[3], pts: d.map((p) => [p[0], p[1]]), ll: d.map((p) => f.ll[f.pts.findIndex((v) => Math.hypot(v[0] - p[0], v[1] - p[1]) < 0.01)] ?? '') }; };
      const first = { ...f, ...part(f.d.slice(0, i + 1)), b: m }, second = { ...f, ...part(f.d.slice(i)), a: m };
      const deck = fwd ? first : second; deck.bridge = true; deck.level = Math.max(level, f.level); const id = edges.length;
      edges[j] = first; edges.push(second); nodes[f.b].e[nodes[f.b].e.indexOf(j)] = id; nodes[m].e.push(j, id);
      f.d.forEach((_, q) => { if (q) { const key = `${Math.floor(f.d[q][0] / C)},${Math.floor(f.d[q][1] / C)}`; at.set(key, (at.get(key) || []).filter((v) => v[0] !== j || v[1] !== q)); } });
      for (const [e, v] of [[first, j], [second, id]]) if (!e.bridge) e.d.forEach((p, q) => { if (q) { const key = `${Math.floor(p[0] / C)},${Math.floor(p[1] / C)}`; if (!at.has(key)) at.set(key, []); at.get(key).push([v, q]); } });
    }
  } };
  extend((e) => e.cls <= 6, above, 90); log('bridge ends extended past the road below', grown); grown = 0;
  // a pavement stays on the bridge for as long as the road beside it does
  const decks = new Map(); for (const e of edges) if (e.bridge && e.cls <= 6) for (let k = 1; k < e.d.length; k++) { const key = `${Math.floor(e.d[k][0] / C)},${Math.floor(e.d[k][1] / C)}`; (decks.get(key) || decks.set(key, []).get(key)).push([e, k]); }
  extend((e) => e.cls >= 10 && e.cls < 15 && e.cls !== 14, (p, f, u, v) => { const gx = Math.floor(p[0] / C), gz = Math.floor(p[1] / C), ux = v[0] - u[0], uz = v[1] - u[1], l = Math.hypot(ux, uz) || 1; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const [e, k] of decks.get(`${gx + q},${gz + r}`) || []) { const a = e.d[k - 1], b = e.d[k], dx = b[0] - a[0], dz = b[1] - a[1], [d, t] = segDist(p[0], p[1], a, b); if (d < e.hw + f.hw + 4 && t > 0 && t < 1 && Math.abs(dx * ux + dz * uz) > 0.92 * l * Math.hypot(dx, dz)) return true; } return false; }, 150); log('pavements kept on their bridge', grown);
}
// node heights: average over a small ring removes DEM noise
for (const n of nodes) { let s = 0; for (let k = 0; k < 8; k++) s += demAt(n.x + Math.cos(k * 0.785) * 5, n.z + Math.sin(k * 0.785) * 5); n.h = (s / 8 + demAt(n.x, n.z)) / 2; }
const groundProfile = (e) => {
  const d = e.d, n = d.length; for (const p of d) p[2] = demAt(p[0], p[1]);
  d[0][2] = nodes[e.a].h; d[n - 1][2] = nodes[e.b].h;
  for (let it = 0; it < 14; it++) for (let i = 1; i < n - 1; i++) d[i][2] = d[i][2] * 0.5 + (d[i - 1][2] + d[i + 1][2]) * 0.25;
  const G = e.cls === 0 ? 0.09 : e.cls === 1 ? 0.12 : 0; if (!G || n < 3) return; // freeways cut and fill instead of following the hillside
  const up = d.map((p) => p[2]), lo = [...up], A = up[0], B = up[n - 1], S = Math.max(G, Math.abs(B - A) / e.len);
  for (let i = 1; i < n; i++) { const l = S * (d[i][3] - d[i - 1][3]); up[i] = Math.min(up[i], up[i - 1] + l); lo[i] = Math.max(lo[i], lo[i - 1] - l); }
  for (let i = n - 2; i >= 0; i--) { const l = S * (d[i + 1][3] - d[i][3]); up[i] = Math.min(up[i], up[i + 1] + l); lo[i] = Math.max(lo[i], lo[i + 1] - l); }
  d.forEach((p, i) => { const a = S * p[3], b = S * (e.len - p[3]); p[2] = clamp((up[i] + lo[i]) / 2, Math.max(A - a, B - b), Math.min(A + a, B + b)); });
};
// bridge components
const bridgeEdges = edges.map((e, i) => i).filter((i) => edges[i].bridge), comp = new Map(), comps = [];
for (const s of bridgeEdges) {
  if (comp.has(s)) continue; const c = { e: [], level: 0 }, st = [s]; comp.set(s, c);
  while (st.length) { const i = st.pop(); c.e.push(i); c.level = Math.max(c.level, edges[i].level); for (const n of [edges[i].a, edges[i].b]) for (const j of nodes[n].e) if (edges[j].bridge && !comp.has(j)) { comp.set(j, c); st.push(j); } }
  comps.push(c);
}
comps.sort((a, b) => a.level - b.level);
// segment grid for crossing tests
const SG = 40, segGrid = new Map();
edges.forEach((e, i) => { for (let k = 1; k < e.d.length; k++) { const key = `${Math.floor(e.d[k][0] / SG)},${Math.floor(e.d[k][1] / SG)}`; if (!segGrid.has(key)) segGrid.set(key, []); segGrid.get(key).push([i, k]); } });
const cross = (a, b, c, d) => {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
};
const abutments = [...new Set(bridgeEdges.filter((i) => edges[i].cls < 10).flatMap((i) => [edges[i].a, edges[i].b]))].filter((n) => nodes[n].e.some((j) => !edges[j].bridge && edges[j].cls < 10));
// an abutment often sits on the lip of a ravine; trust the road a little way back instead
for (const n of abutments) {
  let top = -1e9;
  for (const j of nodes[n].e) { const e = edges[j]; if (e.bridge || e.cls > 5) continue; for (const p of e.d) { const s = e.a === n ? p[3] : e.len - p[3]; if (s > 4 && s < 19) top = Math.max(top, demAt(p[0], p[1]) - 0.06 * s); } }
  if (top > nodes[n].h + 2) nodes[n].h = top;
}
for (const n of nodes) n.h0 = n.h;
for (const e of edges) if (!e.bridge) { groundProfile(e); e.g0 = e.d.map((p) => p[2]); }
const MAXLIFT = 5;
let raised = 0;
const G = 0.08; // steepest approach we build
function raiseNode(n, h, foot) { // lift an abutment and spread the grade down its approaches
  const hq = [[n, Math.min(h, nodes[n].h0 + MAXLIFT)]];
  while (hq.length) {
    const [m, v0] = hq.pop(), v = Math.min(v0, nodes[m].h0 + MAXLIFT); if (v <= nodes[m].h) continue; nodes[m].h = v;
    for (const j of nodes[m].e) { const f = edges[j]; if (f.bridge || f.cls >= 10 && !foot) continue; hq.push([f.a === m ? f.b : f.a, v - G * f.len]); f.lift = true; }
  }
}
const dirAt = (n) => { const e = edges[nodes[n].e.find((j) => edges[j].bridge)], p = e.a === n ? [e.d[0], e.d[1]] : [e.d.at(-1), e.d.at(-2)], l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1; return [(p[1][0] - p[0][0]) / l, (p[1][1] - p[0][1]) / l, e.cls]; };
for (let pass = 0; pass < 4; pass++) for (const [ci, c] of comps.entries()) {
  // side-by-side ramps share one embankment
  if (pass === 1 && ci === 0) for (const n of abutments) for (const m of abutments) {
    if (n === m || nodes[m].h < nodes[n].h + 0.3 || Math.hypot(nodes[n].x - nodes[m].x, nodes[n].z - nodes[m].z) > 7) continue;
    const u = dirAt(n), v = dirAt(m); if (u[2] === v[2] && u[0] * v[0] + u[1] * v[1] > 0.9) raiseNode(n, nodes[m].h, false);
  }
  const inner = new Map(), fixed = new Set();
  for (const i of c.e) for (const n of [edges[i].a, edges[i].b]) (nodes[n].e.some((j) => !edges[j].bridge) || nodes[n].e.length === 1 ? fixed : inner).add ? fixed.add(n) : inner.set(n, 1);
  for (const n of [...fixed]) if (!nodes[n].e.some((j) => !edges[j].bridge) && nodes[n].e.length > 1) { fixed.delete(n); inner.set(n, 1); }
  // clearance constraints
  const mins = [];
  // culverts and other very short decks just follow the road
  if (c.e.reduce((q, i) => q + edges[i].len, 0) > 16) for (const i of c.e) {
    const e = edges[i];
    for (let k = 1; k < e.d.length; k++) {
      const a = e.d[k - 1], b = e.d[k], gx = Math.floor(b[0] / SG), gz = Math.floor(b[1] / SG);
      for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const [j, m] of segGrid.get(`${gx + q},${gz + r}`) || []) {
        const f = edges[j]; if (f.level >= e.level || j === i || f.cls >= 10 && f.cls !== 15) continue;
        const h = cross(a, b, f.d[m - 1], f.d[m]); if (!h) continue;
        const ya = f.g0 ? f.g0[m - 1] : f.d[m - 1][2], yb = f.g0 ? f.g0[m] : f.d[m][2], need = ya + (yb - ya) * h[1] + (f.cls < 10 && f.cls !== 7 || f.cls === 15 ? 5.9 : 3.2);
        mins.push([i, k, need]);
      }
    }
  }
  const reach = (i, along) => { // distance along the decks to each abutment
    const dist = new Map([[edges[i].a, along], [edges[i].b, edges[i].len - along]]), q = [edges[i].a, edges[i].b];
    while (q.length) { const n = q.pop(); if (fixed.has(n)) continue; for (const j of nodes[n].e) { const f = edges[j]; if (!f.bridge) continue; const o = f.a === n ? f.b : f.a, v = dist.get(n) + f.len; if (v < (dist.get(o) ?? 1e9)) { dist.set(o, v); q.push(o); } } }
    return [...dist].filter(([n]) => fixed.has(n));
  };
  // raise abutments when the grade to reach clearance would be too steep
  if (pass < 3) for (const [i, k, need] of mins) {
    for (const [n, s] of reach(i, edges[i].d[k][3])) {
      const h = need - G * s; if (h <= nodes[n].h + 0.05 || nodes[n].h >= nodes[n].h0 + MAXLIFT) continue; raised++;
raiseNode(n, h, edges[i].cls >= 10);
    }
  }
  // never lift one end of a deck so far that the deck itself becomes too steep
  for (const i of c.e) for (const [n] of reach(i, 0)) for (const j of nodes[n].e) if (edges[j].bridge) for (const [m, s] of reach(j, edges[j].a === n ? 0 : edges[j].len)) {
    const top = nodes[m].h + 0.12 * s; if (m !== n && nodes[n].h > top) nodes[n].h = Math.max(nodes[n].h0, top);
  }
  for (const e of edges) if (e.lift && !e.bridge) {
    groundProfile(e); const ha = nodes[e.a].h, hb = nodes[e.b].h;
    e.d.forEach((p, k) => { p[2] = Math.min(Math.max(p[2], ha - G * p[3], hb - G * (e.len - p[3])), Math.max(p[2], e.g0[k] + MAXLIFT)); });
  }
  const lim = new Map();
  for (const [i, k, h] of mins) for (const q of [k - 1, k]) { const key = i * 4096 + q; let v = h; for (const [n, s] of reach(i, edges[i].d[q][3])) v = Math.min(v, nodes[n].h + 0.1 * s); lim.set(key, Math.max(lim.get(key) ?? -1e9, v)); }
  // relax
  for (const n of inner.keys()) nodes[n].h = Math.max(nodes[n].h, ...nodes[n].e.map((j) => nodes[edges[j].a === n ? edges[j].b : edges[j].a].h));
  for (const i of c.e) { const e = edges[i]; for (const p of e.d) p[2] = nodes[e.a].h + ((nodes[e.b].h - nodes[e.a].h) * p[3]) / e.len; }
  for (let it = 0; it < 1500; it++) {
    for (const n of inner.keys()) { let s = 0, w = 0; for (const j of nodes[n].e) { const f = edges[j], p = f.a === n ? f.d[1] : f.d[f.d.length - 2], l = f.a === n ? p[3] : f.len - p[3], q = 1 / Math.max(0.5, l); s += p[2] * q; w += q; } nodes[n].h = s / w; }
    for (const i of c.e) {
      const e = edges[i], d = e.d, n = d.length; d[0][2] = nodes[e.a].h; d[n - 1][2] = nodes[e.b].h;
      for (let k = 1; k < n - 1; k++) { d[k][2] = (d[k - 1][2] + d[k + 1][2]) / 2; const m = lim.get(i * 4096 + k); if (m > d[k][2]) d[k][2] = m; }
    }
  }
}
{ const lifts = nodes.map((n, i) => [n.h - demAt(n.x, n.z), i]).filter(([, i]) => nodes[i].e.some((j) => !edges[j].bridge && edges[j].cls < 10)).sort((a, b) => b[0] - a[0]);
  log('bridges', comps.length, 'components, abutment raises', raised, '| highest lifts (m)', lifts.slice(0, 6).map((l) => l[0].toFixed(1)).join(' '), '| over 2 m:', lifts.filter((l) => l[0] > 2).length); }

log('ramps levelled with their road [node, m, touching, fade, length]', JSON.stringify(levelMerges(edges, nodes)));
// grade terrain to the roads
const besideRoad = new Float32Array(GX * GZ).fill(1e9); // metres from the edge of the nearest road on the ground
{
  const sw = new Float32Array(GX * GZ), sh = new Float32Array(GX * GZ), bl = new Float32Array(GX * GZ), cap = new Float32Array(GX * GZ).fill(1e9), end = new Uint8Array(GX * GZ), side = new Float32Array(GX * GZ).fill(1e9), capAt = new Float32Array(GX * GZ).fill(1e9);
  const abut = new Set(); for (const i of bridgeEdges) if (edges[i].cls < 10) { abut.add(edges[i].a); abut.add(edges[i].b); }
  for (const e of edges) {
    if (e.bridge || e.cls >= 10 && e.cls !== 12 && e.cls !== 15) continue;
    const flat = e.hw + (e.cls === 7 ? 2.5 : 4.2), fall = e.cls >= 7 ? 5 : e.cls <= 1 ? 14 : 9, R = flat + fall;
    for (let k = 1; k < e.d.length; k++) {
      const a = e.d[k - 1], b = e.d[k];
      const i0 = clamp(Math.ceil((Math.min(a[0], b[0]) - R - X0) / CELL), 0, GX), i1 = clamp(Math.floor((Math.max(a[0], b[0]) + R - X0) / CELL) + 1, 0, GX);
      const j0 = clamp(Math.ceil((Math.min(a[1], b[1]) - R - Z0) / CELL), 0, GZ), j1 = clamp(Math.floor((Math.max(a[1], b[1]) + R - Z0) / CELL) + 1, 0, GZ);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const [d, t] = segDist(X0 + i * CELL, Z0 + j * CELL, a, b); if (d > R) continue;
        const near = e.cls < 10 && d < e.hw + 6 && (abut.has(e.a) && a[3] < 12 || abut.has(e.b) && e.len - b[3] < 12);
        const q = j * GX + i; side[q] = Math.min(side[q], d - e.hw); if (e.cls <= 7) besideRoad[q] = Math.min(besideRoad[q], d - e.hw);
        if (e.cls <= 5 && t > 0 && t < 1 && d < e.hw + 9) { const v = a[2] + (b[2] - a[2]) * t + 0.4 + Math.max(0, d - e.hw - 5); if (v < cap[q]) { cap[q] = v; capAt[q] = d - e.hw; } } // an embankment never spills onto the road beside it
        if (near) end[q] = 1; const u = clamp((R - d) / fall, 0, 1), w = 1 / (0.4 + Math.max(0, d - e.hw)) ** 3 * (e.cls >= 7 ? 0.3 : 1) * (near ? 400 : 1);
        sw[q] += w; sh[q] += w * (a[2] + (b[2] - a[2]) * t); bl[q] = Math.max(bl[q], u * u * (3 - 2 * u));
      }
    }
  }
  for (let q = 0; q < sw.length; q++) if (sw[q]) ground[q] = Math.min(end[q] && capAt[q] < side[q] + 0.5 ? cap[q] : 1e9, ground[q] + (sh[q] / sw[q] - ground[q]) * bl[q]);
}
const asDrawn = (x, z) => { const u = clamp((x - X0) / CELL, 0, GX - 1.001), v = clamp((z - Z0) / CELL, 0, GZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * GX + i, b = ground[q + GX], d = ground[q + 1], c = ground[q + GX + 1]; return f + g < 1 ? ground[q] + f * (d - ground[q]) + g * (b - ground[q]) : c + (1 - f) * (b - c) + (1 - g) * (d - c); }; // two triangles per cell, as terrain() in src/data.js
{ // trails lie level from side to side, at the height they have along their middle, even at the foot of a road's embankment; right beside a road, the road decides
  const line = (e) => { const P = []; e.d.forEach((b, k) => { const a = e.d[k - 1], n = a ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)) : 1; for (let q = 1; q <= n; q++) { const x = a ? a[0] + ((b[0] - a[0]) * q) / n : b[0], z = a ? a[1] + ((b[1] - a[1]) * q) / n : b[1]; P.push([x, z, asDrawn(x, z)]); } }); for (let it = 0; it < 6; it++) for (let k = 1; k < P.length - 1; k++) P[k][2] = P[k][2] * 0.5 + (P[k - 1][2] + P[k + 1][2]) * 0.25; return P; };
  const house = new Uint8Array(GX * GZ); for (const b of buildingsRaw) { // the ground a building stands on keeps its shape
    const P = toPts(b.geometry), R = CELL * 1.2; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.max(0, Math.ceil((z0 - R - Z0) / CELL)); j < GZ && Z0 + j * CELL <= z1 + R; j++) for (let i = Math.max(0, Math.ceil((x0 - R - X0) / CELL)); i < GX && X0 + i * CELL <= x1 + R; i++) { const x = X0 + i * CELL, z = Z0 + j * CELL; let near = false, inside = false; for (let k = 1; k < P.length && !near; k++) { const a = P[k - 1], b = P[k]; if (segDist(x, z, a, b)[0] < R) near = true; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; } if (near || inside) house[j * GX + i] = 1; } }
  const best = new Map(), trails = edges.filter((e) => !e.bridge && e.cls >= 10 && e.cls <= 12).map((e) => [e, line(e)]); for (const [e, P] of trails) { const flat = e.hw + CELL * 0.75, R = flat + 5; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k];
    for (let j = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - R - Z0) / CELL)); j < GZ && Z0 + j * CELL <= Math.max(a[1], b[1]) + R; j++) for (let i = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - R - X0) / CELL)); i < GX && X0 + i * CELL <= Math.max(a[0], b[0]) + R; i++) { const [d, t] = segDist(X0 + i * CELL, Z0 + j * CELL, a, b), q = j * GX + i, o = best.get(q); if (house[q] && e.cls !== 12) continue; if (d <= R && (!o || d < o[0])) best.set(q, [d, a[2] + (b[2] - a[2]) * t, clamp((R - d) / 5, 0, 1)]); } } }
  let moved = 0; for (const [q, [, h, u]] of best) { const free = clamp((besideRoad[q] - 2.5) / 2.5, 0, 1), k = u * u * (3 - 2 * u) * free; if (Math.abs(h - ground[q]) * k > 0.1) moved++; ground[q] += (h - ground[q]) * k; } log('trails levelled', best.size, 'points,', moved, 'moved');
}
{ // the ground never pokes through a deck; close to its edge it may rise again
  let cut = 0; const own = new Map(); for (const e of edges) if (!e.bridge && e.cls <= 7) for (const p of e.d) { const k = `${Math.round((p[0] - X0) / CELL)},${Math.round((p[1] - Z0) / CELL)}`; if (!own.has(k) || own.get(k) < p[2]) own.set(k, p[2]); }
  for (const e of edges) if (e.bridge && e.cls <= 7) {
    const best = new Map(), last = e.d.length - 1, R = e.hw + CELL * 1.45; for (let k = 1; k <= last; k++) { // each grid point answers to the nearest part of the deck
      const a = e.d[k - 1], b = e.d[k], l = b[3] - a[3] || 1; for (let j = Math.ceil((Math.min(a[1], b[1]) - R - Z0) / CELL); j <= (Math.max(a[1], b[1]) + R - Z0) / CELL; j++) for (let i = Math.ceil((Math.min(a[0], b[0]) - R - X0) / CELL); i <= (Math.max(a[0], b[0]) + R - X0) / CELL; i++) {
        if (i < 0 || j < 0 || i >= GX || j >= GZ) continue; const x = X0 + i * CELL, z = Z0 + j * CELL, [d, t] = segDist(x, z, a, b); if (d > R) continue; const u = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l / l, past = Math.max(k === 1 ? -u * l : 0, k === last ? (u - 1) * l : 0, 0); if (past > CELL * 1.45) continue;
        const q = j * GX + i, o = best.get(q); if (!o || d < o[0]) best.set(q, [d, a[2] + (b[2] - a[2]) * t - 0.03 + past * 0.1, `${i},${j}`]);
      }
    }
    for (const [q, [d, y, key]] of best) { if (ground[q] <= y || besideRoad[q] < 0.5 && d > e.hw + 0.5 || (own.get(key) ?? -1e9) > y + 2.5) continue; cut++; ground[q] = y; }
  } log('ground lowered under decks', cut);
}
log('footbridges fitted to the finished ground', JSON.stringify(levelFootDecks({ edges, nodes, comps, groundAt: asDrawn })));
log('terrain graded');

// ---------------------------------------------------------------- buildings
const STY = { house: 0, apartment: 1, campus: 2, retail: 3, office: 4, industrial: 5, shed: 6, church: 7, garage: 8, canopy: 9, glass: 10, mobile: 11 };
// Storeys are estimates where OSM has none (footprints are OSM).
const CAMPUS = { UW1: 4, UW2: 4, CC1: 3, CC2: 3, CC3: 3, LB1: 3, LBA: 3, LB2: 3, DISC: 4, INV: 4, VSMT: 5, UWBB: 3, ARC: 2, HH: 2, NECC: 2, VRRC: 2 };
const road2 = []; // named street segments for house fronts
edges.forEach((e, i) => { if (e.cls >= 2 && e.cls <= 5) road2.push(i); });
const rg = new Map();
for (const i of road2) for (const p of edges[i].d) { const key = `${Math.floor(p[0] / 50)},${Math.floor(p[1] / 50)}`; if (!rg.has(key)) rg.set(key, []); rg.get(key).push(p); }
const nearestRoad = (x, z) => { let b = null, bd = 1e9; const gx = Math.floor(x / 50), gz = Math.floor(z / 50); for (let q = -2; q < 3; q++) for (let r = -2; r < 3; r++) for (const p of rg.get(`${gx + q},${gz + r}`) || []) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = p; } } return b; };
const buildings = [], pois = [];
function addBuilding(t, rings) {
  rings = rings.map(open).filter((r) => r.length > 2); if (!rings.length) return;
  const [x, z] = centroid(rings[0]); if (!inWorld(x, z)) return;
  if (t['building:part'] && !t.building && !t.height && !t['building:levels']) return;
  if (areaOf(rings[0]) < 0) rings[0].reverse(); for (const r of rings.slice(1)) if (areaOf(r) > 0) r.reverse();
  const area = Math.abs(areaOf(rings[0])), L = lot[rIdx(x, z)] - 1, b = t.building || 'yes'; if (area < 4) return;
  let s;
  if (/^(house|detached|semidetached_house|terrace|farm|bungalow)$/.test(b)) s = STY.house;
  else if (/^(apartments|dormitory|residential|hotel)$/.test(b)) s = area < 260 && b === 'residential' ? STY.house : STY.apartment;
  else if (/^(static_caravan|mobile_home)$/.test(b)) s = STY.mobile;
  else if (/^(roof|carport)$/.test(b) || t.amenity === 'fuel' && area < 700) s = STY.canopy;
  else if (/^(garage|garages|shed|dugout|toilets|hut|boathouse|tent)$/.test(b)) s = STY.shed;
  else if (/^(greenhouse)$/.test(b)) s = STY.glass;
  else if (b === 'parking' || /Parking Garage/.test(t.name) || t.amenity === 'parking') s = STY.garage;
  else if (/church|chapel|temple|mosque/.test(b) || t.amenity === 'place_of_worship') s = STY.church;
  else if (/school|university|college|kindergarten/.test(b) || /school|university|college|library/.test(t.amenity)) s = STY.campus;
  else if (b === 'retail' || t.shop || /fast_food|restaurant|cafe|bank|pharmacy|pub|bar|cinema|veterinary|post_office/.test(t.amenity)) s = STY.retail;
  else if (/industrial|warehouse|hangar|storage_tank/.test(b)) s = STY.industrial;
  else if (b === 'office') s = STY.office;
  else if (area < 45) s = STY.shed;
  else if (L === K.school) s = STY.campus;
  else if (b === 'commercial' || L === K.commercial) s = area > 5000 ? STY.industrial : area > 1300 ? STY.office : STY.retail;
  else if (L === K.industrial) s = STY.industrial;
  else s = area < 420 ? STY.house : area < 1600 ? STY.apartment : STY.office;
  let lev = CAMPUS[t.ref] || parseFloat(t['building:levels']) || (/^V/.test(t.ref || '') || /Hall \(V/.test(t.name) ? 5 : /Parking Garage/.test(t.name) ? 4 : 0), ht = CAMPUS[t.ref] ? 0 : parseFloat(t.height) || 0;
  if (ht > 90) ht = 0;
  if (!ht && lev) ht = lev * (s === STY.house ? 2.9 : s === STY.garage ? 3.1 : s === STY.campus ? 4.1 : 3.3) + (s === STY.house ? 0 : 0.8);
  if (!ht) { const r = rnd(); ht = [area > 95 && r < 0.72 ? 5.6 : 3.1, area > 500 ? 9.9 : 6.6, area > 900 ? 8.4 : 5, 5.2, 8.6, 8.2, 2.6, 7, 10, 4.6, 3.4, 2.8][s]; }
  else if (s === STY.house && !t['building:levels']) ht = Math.max(2.8, ht > 6.5 ? ht - 2 : ht > 4 ? ht - 0.6 : ht); // tagged height is to the ridge
  let min = parseFloat(t.min_height) || 0;
  if (/Skybridge/i.test(t.name)) { min = 5; ht = Math.max(ht, 12); }
  let front = -1;
  if (s === STY.house || s === STY.retail || s === STY.mobile) {
    const p = nearestRoad(x, z);
    if (p) {
      const r = rings[0], dx = p[0] - x, dz = p[1] - z, dl = Math.hypot(dx, dz) || 1; let best = 0;
      for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], ex = c[0] - a[0], ez = c[1] - a[1], l = Math.hypot(ex, ez), v = Math.max(0, (ez * dx - ex * dz) / (l * dl || 1)) ** 3 * Math.min(l, 9); if (l > 4 && v > best) { best = v; front = i; } }
    }
  }
  buildings.push([s, dm(ht), dm(min), t.name ? nameId(t.name) : -1, Math.floor(rnd() * 256), front, ...rings.map((r) => r.flatMap((p) => [dm(p[0]), dm(p[1])]))]);
  if (s !== STY.canopy) fillPoly(rings, (i) => { zone[i] = 250; });
  if (t.name && t.name !== 'UW Bothell' && t.name !== 'Skybridge') pois.push([t.name, s === STY.campus ? 'campus' : 'building', x, z, ht]);
}
for (const e of buildingsRaw) if (e.geometry?.length > 3) addBuilding(e.tags, [toPts(e.geometry)]);
for (const e of relations) if (e.tags.building) {
  const m = e.members.filter((q) => q.type === 'way'), outer = stitch(m.filter((q) => q.role !== 'inner')), inner = stitch(m.filter((q) => q.role === 'inner'));
  if (outer.length === 1) addBuilding(e.tags, [outer[0], ...inner]); else outer.forEach((o) => addBuilding(e.tags, [o]));
}
log('buildings', buildings.length);

// ---------------------------------------------------------------- final surface raster
for (const e of edges) if (!e.bridge) { const v = e.cls < 10 ? 251 : 252; strokeLine(e.pts, Math.max(e.hw, 1.3), (i) => { if (zone[i] !== 250 && !(v === 252 && zone[i] === 251)) zone[i] = v; }); }

// parking stalls and parked cars
const stalls = [], stallGrid = new Set();
const addStall = (x, z, a, p) => { const key = `${Math.round(x / 1.9)},${Math.round(z / 1.9)}`; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) if (stallGrid.has(`${Math.round(x / 1.9) + q},${Math.round(z / 1.9) + r}`)) return; stallGrid.add(key); stalls.push([dm(x), dm(z), Math.round(a * 100), rnd() < p ? 1 + Math.floor(rnd() * 60) : 0]); };
for (const s of spaces) { let l = 0, a = 0; for (let i = 0; i < s.length; i++) { const p = s[i], q = s[(i + 1) % s.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > l) { l = d; a = Math.atan2(q[0] - p[0], q[1] - p[1]); } } const c = centroid(s); if (l > 4 && l < 9 && zone[rIdx(...c)] !== 250) addStall(...c, a, 0.5); }
for (const e of edges) if (e.aisle && e.len > 12) {
  let next = 6;
  for (let k = 1; k < e.d.length; k++) { const a = e.d[k - 1], b = e.d[k], l = b[3] - a[3], ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    for (; next < b[3] && next < e.len - 6; next += 2.75) for (const sd of [-1, 1]) {
      const t = next - a[3], ox = -uz * sd, oz = ux * sd, x = a[0] + ux * t + ox * (e.hw + 2.6), z = a[1] + uz * t + oz * (e.hw + 2.6);
      if ([0.4, 2.6, 4.9].every((o) => { const i = rIdx(a[0] + ux * t + ox * (e.hw + o), a[1] + uz * t + oz * (e.hw + o)); return i >= 0 && (zone[i] === K.parking || o < 1 && zone[i] === 251); }) && zone[rIdx(x, z)] === K.parking) addStall(x, z, Math.atan2(ox, oz), 0.42);
    } }
}
log('stalls', stalls.length, 'cars', stalls.filter((s) => s[3]).length);

// trees
const trees = []; // x, z, type(0 fir 1 cedar 2 maple 3 shrub), size m
const under = new Uint8Array(RW * RH); for (const e of edges) if (e.bridge) strokeLine(e.pts, e.hw + 3, (i) => { under[i] = 1; });
const clear = (x, z, r) => { if (under[rIdx(x, z)]) return false; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const i = rIdx(x + a, z + b); if (i < 0 || zone[i] >= 250 || zone[i] === K.water || zone[i] >= K.sand && zone[i] <= K.pool) return false; } return true; };
for (const e of features) if (e.type === 'node' && e.tags.natural === 'tree') { const [x, z] = project(e.lat, e.lon), i = rIdx(x, z); if (i >= 0 && !under[i] && zone[i] !== 250 && zone[i] !== 251) trees.push([x, z, e.tags.leaf_type === 'needleleaved' ? 0 : 2, 6 + rnd() * 6]); }
const DENS = { [K.wood]: 1, [K.wetland]: 0.12, [K.scrub]: 0.35, [K.park]: 0.16, [K.residential]: 0.13, [K.school]: 0.05, [K.commercial]: 0.06, [K.industrial]: 0.03, [K.golf]: 0.07, [K.grass]: 0.03, [K.farm]: 0.02, 255: 0.16 };
const ST = 8;
for (let z = Z0; z < Z0 + H; z += ST) for (let x = X0; x < X0 + W; x += ST) {
  const px = x + rnd() * ST, pz = z + rnd() * ST, i = rIdx(px, pz); if (i < 0) continue; const k = zone[i], p = DENS[k]; if (!p) { continue; }
  // clumping keeps yards from looking evenly sprinkled
  const cl = k === K.wood ? 1 : 0.45 + 1.1 * (0.5 + 0.5 * Math.sin(px / 47 + Math.sin(pz / 61) * 2) * Math.cos(pz / 39));
  if (rnd() > p * cl || !clear(px, pz, k === K.wood ? 2.2 : 3.4)) continue;
  const r = rnd(), wet = k === K.wetland || k === K.scrub;
  const type = wet ? (r < 0.5 ? 3 : 2) : k === K.wood ? (r < 0.55 ? 0 : r < 0.75 ? 1 : 2) : r < 0.4 ? 0 : r < 0.55 ? 1 : r < 0.88 ? 2 : 3;
  trees.push([px, pz, type, type === 3 ? 1.5 + rnd() * 1.5 : type === 2 ? 6 + rnd() * (k === K.wood ? 12 : 7) : (k === K.wood ? 15 : 9) + rnd() * 16]);
}
log('trees', trees.length);

// ---------------------------------------------------------------- signals, signs, lamps, bus stops
const roadside = furnish({ edges, nodes, features, extra: signsRaw, relations, project, inWorld, heightAt: (x, z) => bilinear(ground, x, z), isWater: (x, z) => zone[rIdx(x, z)] === K.water, buildings, stalls, trees, log });

// ---------------------------------------------------------------- places
const seen = new Set(pois.map((p) => p[0]));
const poiKind = (t) => t.amenity === 'school' ? 'school' : /college|university/.test(t.amenity) ? 'campus' : /restaurant|fast_food|cafe|pub|bar|ice_cream/.test(t.amenity) ? 'food' : t.shop ? 'shop' : t.leisure === 'park' || t.leisure === 'nature_reserve' ? 'park' : t.amenity === 'fuel' ? 'fuel' : /library|townhall|police|fire_station|post_office|hospital|clinic|cinema|theatre|bank/.test(t.amenity) ? 'civic' : t.place ? 'area' : null;
for (const e of features) {
  const t = e.tags; if (!t?.name) continue; const kind = poiKind(t); if (!kind || seen.has(t.name) && kind !== 'food' && kind !== 'shop') continue;
  const [x, z] = e.type === 'node' ? project(e.lat, e.lon) : centroid(toPts(e.geometry)); if (!inWorld(x, z)) continue; seen.add(t.name); pois.push([t.name, kind, x, z, 6]);
}
for (const e of relations) if (e.tags.name && !e.tags.building) { const kind = poiKind(e.tags); if (kind && !seen.has(e.tags.name)) { const r = stitch(e.members.filter((m) => m.type === 'way'))[0]; if (r) { const [x, z] = centroid(r); if (inWorld(x, z)) pois.push([e.tags.name, kind, x, z, 6]); } } }

// ---------------------------------------------------------------- write
const save = (n, buf) => { const g = gzipSync(buf, { level: 9 }); writeFileSync(new URL(n, OUT), g); log(n, (g.length / 1e6).toFixed(2), 'MB'); };
let hMin = Infinity; for (const h of ground) hMin = Math.min(hMin, h); hMin = Math.floor(hMin) - 1;
const h16 = new Uint16Array(ground.length); for (let i = 0; i < h16.length; i++) h16[i] = Math.round((ground[i] - hMin) * 50) * 4; // 2 cm steps compress much better
save('height.bin.gz', Buffer.from(h16.buffer));
// surface codes at 5 m: 0 soft ground, 1 road, 2 paved, 3 water
const surf = new Uint8Array((RW / 2) * (RH / 2));
for (let j = 0; j < RH / 2; j++) for (let i = 0; i < RW / 2; i++) { let w = 0, r = 0, p = 0; for (const o of [0, 1, RW, RW + 1]) { const k = zone[j * 2 * RW + i * 2 + o]; if (k === K.water) w++; else if (k === 251) r++; else if (k === 252 || k === K.parking || k === K.paved || k === K.court) p++; } surf[j * (RW / 2) + i] = r ? 1 : w >= 3 ? 3 : p ? 2 : 0; }
save('surface.bin.gz', Buffer.from(surf.buffer));
const tb = Buffer.alloc(trees.length * 5); trees.forEach(([x, z, t, s], i) => { tb.writeUInt16LE(clamp(Math.round((x - X0) * 4), 0, 65535), i * 5); tb.writeUInt16LE(clamp(Math.round((z - Z0) * 4), 0, 65535), i * 5 + 2); tb[i * 5 + 4] = t | (clamp(Math.round(s / 0.75), 1, 63) << 2); });
save('trees.bin.gz', tb);
const flat = (r) => r.flatMap((p) => [dm(p[0]), dm(p[1])]);
// Roadside records (positions in dm, headings in radians x 100, facing the way the reader travels):
//   lamps [x, z, heading to the road, arm dm, height x 10]   bus [x, z, heading]
//   stops, yields [x, z, heading, edge, dir, all-way, stop line dm before the edge ends]
//   signs [x, z, heading, SIGN type, value]   blades [x, z, heading A, name A, heading B, name B, own post, else index of the stop sign that carries it]
//   poles [x, z, heading, arm dm, junction, phase, head offsets dm, cross street name, edge, dir]
//   guides: see src/guide-signs.js
//   junctions [x, z, kind (0 normal, 1 ramp meter, 2 crossing), green ds per phase, yellow ds, all-red ds, offset ds, phase headings, nodes]
//   control [edge, dir, kind (0 signal, 1 stop, 2 all-way, 3 yield, 4 give way without a sign), stop line dm, junction, phase]
//   merges [node, shared road, main or left branch, ramp or right branch, side of the ramp looking away from the shared road: 1 right, -1 left, 0 two halves of a split road]
//   turns [edge, dir, per lane from the left: 1 left + 2 straight on + 4 right]
const turns = []; edges.forEach((e, i) => { if (!e.turns) return; for (const [k, dir, n] of [[0, 1, e.b], [1, -1, e.a]]) if (e.turns[k]?.some(Boolean) && nodes[n].e.filter((j) => edges[j].cls <= 5).length > 2) turns.push([i, dir, e.turns[k]]); }); log('turn arrows on', turns.length, 'approaches');
//   splits [edge, lanes a to b, lanes b to a, shared turn lane in the middle] where the two directions do not simply get half each
const splits = []; edges.forEach((e, i) => { const [f, b, c] = e.split || []; if (f && (f !== e.lanes >> 1 || b !== e.lanes >> 1 || c !== (e.lanes > 2 ? e.lanes & 1 : 0))) splits.push([i, f, b, c]); }); log('streets with their own lane split', splits.length);
const world = {
  origin: ORIGIN, chunk: CHUNK, cell: CELL, x0: X0, z0: Z0, w: W, h: H, gx: GX, gz: GZ, hMin, bounds: [west, north, east, south].map(Math.round), names,
  nodes: nodes.map((n) => [dm(n.x), dm(n.z), n.sig ? 1 : 0]),
  // a, b, class, name, lanes, oneway, halfwidth(dm), mph, flags(1 bridge, 2 aisle, 4 marked crossing, 8 guessed speed limit, 16 roundabout), points, heights(cm, bridges only)
  edges: edges.map((e) => [e.a, e.b, e.cls, e.name, e.lanes, e.oneway ? 1 : 0, dm(e.hw), e.mph, (e.bridge ? 1 : 0) | (e.aisle ? 2 : 0) | (e.cls === 14 && !/unmarked|no/.test(e.crossing || 'no') ? 4 : 0) | (e.guess ? 8 : 0) | (e.round ? 16 : 0), ...(e.bridge ? [flat(e.d), e.d.map((p) => Math.round(p[2] * 100))] : [flat(e.pts)])]),
  streams: streams.map((s) => [dm(s.w), flat(s.pts)]), city: cityRings.map(flat), stalls,
  ...roadside, turns, splits, merges: mergeList(edges, nodes), pois: pois.map((p) => [p[0], p[1], Math.round(p[2]), Math.round(p[3]), Math.round(p[4])]), kinds: KINDS,
  areas: areas.map((a) => [a.k, ...a.rings.map(flat)]),
};
save('world.json.gz', JSON.stringify(world));
save('buildings.json.gz', JSON.stringify(buildings));
