// Downloads source data into data/raw. Only needed to refresh the map.
//   Map data:  OpenStreetMap via Overpass (ODbL, © OpenStreetMap contributors)
//   Elevation: AWS Open Data "Terrain Tiles" (USGS 3DEP and others)
import { mkdir, writeFile, access } from 'node:fs/promises';
import { BBOX, DEM_Z, demTiles } from './area.mjs';

const RAW = new URL('../data/raw/', import.meta.url);
const UA = { 'User-Agent': 'local-map-builder/1.0' };
const head = `[out:json][timeout:120][bbox:${BBOX.join(',')}];`;
const QUERIES = {
  buildings: `${head}(way["building"];way["building:part"];);out tags geom qt;`,
  features: `${head}(way["highway"];way["railway"~"rail|light_rail"];node["highway"~"traffic_signals|stop|street_lamp|bus_stop|crossing"];way["waterway"];nw["natural"];nw["landuse"];nw["leisure"];nw["amenity"];nw["shop"];nw["tourism"];node["place"];way["barrier"];);out tags geom qt;`,
  signs: `${head}(node["highway"~"^(stop|give_way|traffic_signals|mini_roundabout|turning_circle|motorway_junction|speed_camera)$"];node["traffic_sign"];nw["traffic_calming"];node["crossing"];relation["type"="restriction"];);out body geom qt;`,
  relations: `${head}(relation["building"]["type"="multipolygon"];relation["natural"]["type"="multipolygon"];relation["landuse"]["type"="multipolygon"];relation["leisure"]["type"="multipolygon"];relation["amenity"]["type"="multipolygon"];relation(237656););out body geom qt;`,
};

async function overpass(name) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST', headers: UA, body: new URLSearchParams({ data: QUERIES[name] }),
    });
    if (r.ok) {
      const text = await r.text();
      if (JSON.parse(text).remark) throw new Error(`${name}: incomplete Overpass answer`);
      await writeFile(new URL(`${name}.json`, RAW), text);
      console.log(name, (text.length / 1e6).toFixed(1), 'MB');
      return;
    }
    console.log(name, r.status, 'retrying');
    await new Promise((s) => setTimeout(s, 5000 * attempt));
  }
  throw new Error(`Could not fetch ${name}`);
}

async function dem() {
  const jobs = demTiles();
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let t; (t = jobs.pop());) {
      const file = new URL(`dem/${t.x}_${t.y}.png`, RAW);
      if (await access(file).then(() => true, () => false)) continue;
      const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${DEM_Z}/${t.x}/${t.y}.png`);
      if (!r.ok) throw new Error(`DEM ${t.x}/${t.y}: ${r.status}`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
    }
  }));
  console.log('elevation ok');
}

await mkdir(new URL('dem/', RAW), { recursive: true });
const only = process.argv[2];
if (only) await overpass(only);
else await Promise.all([dem(), overpass('buildings'), overpass('features').then(() => overpass('relations')).then(() => overpass('signs'))]);
