// Downloads public-domain USGS aerial photo tiles (USGSImageryOnly, zoom 16, about 1.6 m per pixel)
// for the map area and stitches them. Output: data/raw/aerial/photo.bin (RGB) and photo.json.
import { mkdir, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { unproject } from './area.mjs';
const Z = 16, OUT = new URL('../data/raw/aerial/', import.meta.url), n = 2 ** Z;
const tile = (lat, lon) => { const r = (lat * Math.PI) / 180; return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n]; };
const a = tile(...unproject(-5440, -8000)), b = tile(...unproject(3520, 3840)), x0 = Math.floor(a[0]), y0 = Math.floor(a[1]), nx = Math.floor(b[0]) - x0 + 1, ny = Math.floor(b[1]) - y0 + 1, W = nx * 256, out = Buffer.alloc(W * ny * 256 * 3), jobs = [];
for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) jobs.push([x, y]); const total = jobs.length; let bytes = 0;
async function one([x, y]) {
  for (let t = 1; ; t++) try {
    const r = await fetch(`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${Z}/${y0 + y}/${x0 + x}`, { headers: { 'User-Agent': 'local-map-builder/1.0' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status));
    const f = Buffer.from(await r.arrayBuffer()); bytes += f.length; const { data, width, height } = jpeg.decode(f, { useTArray: true }); if (width !== 256 || height !== 256) throw new Error('size');
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const s = (j * 256 + i) * 4, d = ((y * 256 + j) * W + x * 256 + i) * 3; out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; } return;
  } catch (e) { if (t > 4) throw new Error(`tile ${x},${y}: ${e.message}`); await new Promise((f) => setTimeout(f, 600 * t)); }
}
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) await one(j); }));
await mkdir(OUT, { recursive: true }); await writeFile(new URL('photo.bin', OUT), out); await writeFile(new URL('photo.json', OUT), JSON.stringify({ z: Z, x0, y0, w: W, h: ny * 256 })); console.log(total, 'tiles', (bytes / 1e6).toFixed(1), 'MB', W, 'x', ny * 256);
