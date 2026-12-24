// Compiles house numbers into public/data/addresses.json.gz for the in-game address search.
//   Source: OpenStreetMap addr:* tags (ODbL, © OpenStreetMap contributors). Nothing else is used.
//   node scripts/build-addresses.mjs           build from data/raw
//   node scripts/build-addresses.mjs --fetch   first download data/raw/addresses.json from Overpass
// Only house number, street, city and postcode are read. Names of people or businesses are never kept.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BBOX, project } from './area.mjs';

const RAW = new URL('../data/raw/', import.meta.url), OUT = new URL('../public/data/addresses.json.gz', import.meta.url);

async function download() {
  const data = `[out:json][timeout:120][bbox:${BBOX.join(',')}];nwr["addr:housenumber"];out tags center qt;`;
  for (let wait = 15, k = 0; k < 5; k++, wait *= 2) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'local-map-builder/1.0' }, body: new URLSearchParams({ data }) }).catch((e) => ({ status: e.message }));
    if (r.ok) { const text = await r.text(); if (JSON.parse(text).remark) throw new Error('incomplete Overpass answer'); writeFileSync(new URL('addresses.json', RAW), text); console.log('downloaded', (text.length / 1e6).toFixed(1), 'MB'); return; }
    console.log('Overpass answered', r.status); if (k < 4) { console.log(`waiting ${wait} s`); await new Promise((s) => setTimeout(s, wait * 1000)); }
  }
  console.log('Overpass stayed busy: building from the raw map files instead');
}
if (process.argv.includes('--fetch')) await download();

const centre = (e) => {
  if (e.lat !== undefined) return [e.lat, e.lon]; if (e.center) return [e.center.lat, e.center.lon];
  const g = e.geometry || e.members?.find((m) => m.role === 'outer' && m.geometry)?.geometry; if (!g) return null;
  let a = 0, b = 0, n = 0; for (const p of g.slice(0, g.length > 1 ? -1 : 1)) if (p) { a += p.lat; b += p.lon; n++; } return n ? [a / n, b / n] : null;
};
const CITY = { Woodenville: 'Woodinville', Lynwood: 'Lynnwood' }, clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const seen = new Set(), groups = new Map(); let n = 0, skipped = 0;
for (const f of ['addresses', 'buildings', 'features', 'relations']) {
  const u = new URL(`${f}.json`, RAW); if (!existsSync(u)) continue; const before = n;
  for (const e of JSON.parse(readFileSync(u)).elements) {
    const t = e.tags, street = clean(t?.['addr:street']), nums = clean(t?.['addr:housenumber']); if (!nums) continue; const c = centre(e);
    if (!street || !c || c[0] < BBOX[0] || c[0] > BBOX[2] || c[1] < BBOX[1] || c[1] > BBOX[3]) { skipped++; continue; }
    const city = clean(t['addr:city']), zip = (/^\d{5}/.exec(t['addr:postcode'] || '') || [''])[0], [x, z] = project(...c).map((v) => Math.round(v * 10));
    for (const num of nums.split(/\s*[;,]\s*/)) {
      if (!/^\d+[ -]?[a-z\d-]*$/i.test(num)) { skipped++; continue; }
      const key = `${num}|${street}|${Math.round(x / 400)}|${Math.round(z / 400)}`; if (seen.has(key)) continue; seen.add(key); n++;
      const g = `${street}|${CITY[city] || city}|${zip}`; (groups.get(g) || groups.set(g, []).get(g)).push([num, x, z]);
    }
  }
  console.log(f, n - before, 'new addresses');
}
const rows = [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, l]) => { const [s, c, p] = k.split('|'); l.sort((a, b) => parseInt(a[0]) - parseInt(b[0]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1])); return [s, c, p, l.flat()]; });
const gz = gzipSync(JSON.stringify({ source: '© OpenStreetMap contributors, ODbL 1.0', count: n, groups: rows }), { level: 9 }); writeFileSync(OUT, gz);
console.log(n, 'addresses on', new Set(rows.map((r) => r[0])).size, 'streets,', skipped, 'skipped,', (gz.length / 1024).toFixed(0), 'KB');
