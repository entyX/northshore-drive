// Downloads the public-domain USGS NAIP photo of the map area in near infrared, red and green, 2 m per pixel, for finding trees
// where there is no lidar (build-canopy.mjs). Output: data/raw/canopy/<column>-<row>.jpg and tiles.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { unproject } from './area.mjs';
export const X0 = -5440, Z0 = -8000, TW = 2240, TH = 1973.34, NX = 4, NZ = 4, PX = 1120, PZ = 987; // metres and pixels of one tile
const OUT = new URL('../data/raw/canopy/', import.meta.url), merc = (x, z) => { const [la, lo] = unproject(x, z); return [(lo * 20037508.342789244) / 180, Math.log(Math.tan(((90 + la) * Math.PI) / 360)) * 6378137]; };
await mkdir(OUT, { recursive: true }); const jobs = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (!existsSync(new URL(`${i}-${j}.jpg`, OUT))) jobs.push([i, j]); let bytes = 0;
await Promise.all(Array.from({ length: 3 }, async () => { for (let q; (q = jobs.shift());) for (let t = 1; ; t++) try {
  const [i, j] = q, a = merc(X0 + i * TW, Z0 + (j + 1) * TH), b = merc(X0 + (i + 1) * TW, Z0 + j * TH), r = await fetch(`https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox=${[...a, ...b].map((v) => v.toFixed(2))}&bboxSR=3857&imageSR=3857&size=${PX},${PZ}&bandIds=3,0,1&format=jpg&compressionQuality=92&f=image`, { headers: { 'User-Agent': 'local-map-builder/1.0' }, signal: AbortSignal.timeout(60000) }); if (!r.ok || !/image/.test(r.headers.get('content-type'))) throw new Error(`${r.status}`);
  const f = Buffer.from(await r.arrayBuffer()); bytes += f.length; await writeFile(new URL(`${i}-${j}.jpg`, OUT), f); break; } catch (e) { if (t > 9) throw e; await new Promise((f) => setTimeout(f, 2500 * t)); } }));
await writeFile(new URL('tiles.json', OUT), JSON.stringify({ X0, Z0, TW, TH, NX, NZ, PX, PZ })); console.log((bytes / 1e6).toFixed(1), 'MB');
