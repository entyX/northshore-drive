// Reads public USGS 3DEP lidar (King County 2021) and reduces it to three 1 m height maps:
//   hi  highest first return (tree tops, roof tops)
//   lo  lowest last return (roofs seen through trees, ground)
//   ground  points classified as bare earth
// Values are centimetres above sea level + 100 m, 0 = no data. Output: data/raw/lidar/{hi,lo,ground}.bin
import { mkdir, writeFile } from 'node:fs/promises';
import { Las } from 'copc';
import { createLazPerf } from 'laz-perf';
import { unproject, ORIGIN } from './area.mjs';

const EPT = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/WA_KingCo_1_2021';
const X0 = -5440, Z0 = -8000, W = 8960, H = 11840, DEPTH = +(process.env.DEPTH || 9), OUT = new URL('../data/raw/lidar/', import.meta.url);
const R = 6378137, D = Math.PI / 180, merc = (lat, lon) => [R * lon * D, R * Math.log(Math.tan(Math.PI / 4 + (lat * D) / 2))];
const get = async (path, type) => {
  for (let t = 1; ; t++) try { const r = await fetch(`${EPT}/${path}`, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`${r.status}`); return type === 'json' ? await r.json() : new Uint8Array(await r.arrayBuffer()); } catch (e) { if (t > 4) throw new Error(`${path}: ${e.message}`); await new Promise((f) => setTimeout(f, 800 * t)); }
};
const only = process.env.BOX?.split(',').map(Number) || [X0, Z0, X0 + W, Z0 + H]; // x0,z0,x1,z1 for a quick trial
const [mx0, my1] = merc(...unproject(only[0], only[1])), [mx1, my0] = merc(...unproject(only[2], only[3]));
const info = await get('ept.json', 'json'), [bx, by, , ex] = info.bounds, size = ex - bx;
const touches = (d, x, y) => { const s = size / 2 ** d, a = bx + x * s, b = by + y * s; return a < mx1 && a + s > mx0 && b < my1 && b + s > my0; };
const nodes = [], pages = ['0-0-0-0'];
while (pages.length) {
  const batch = pages.splice(0, 24), got = await Promise.all(batch.map((k) => get(`ept-hierarchy/${k}.json`, 'json')));
  got.forEach((h, i) => { for (const [k, n] of Object.entries(h)) { const [d, x, y] = k.split('-').map(Number); if (d > DEPTH || !touches(d, x, y)) continue; if (n === -1) { if (k !== batch[i]) pages.push(k); } else if (n > 0) nodes.push([k, n]); } });
}
const total = nodes.reduce((a, n) => a + n[1], 0); console.log('nodes', nodes.length, 'points', (total / 1e6).toFixed(1), 'M');
if (process.env.DRY) process.exit();
const hi = new Uint16Array(W * H), lo = new Uint16Array(W * H), gr = new Uint16Array(W * H), laz = await createLazPerf(), kx = R * D * Math.cos(ORIGIN[0] * D), kz = 111190;
let done = 0, used = 0, bytes = 0; const t0 = Date.now(), cls = {};
async function node([key]) {
  const file = await get(`ept-data/${key}.laz`); bytes += file.length;
  const head = Las.Header.parse(file), pts = await Las.PointData.decompressFile(file, laz), v = new DataView(pts.buffer, pts.byteOffset, pts.byteLength), L = head.pointDataRecordLength, [sx, sy, sz] = head.scale, [ox, oy, oz] = head.offset, v14 = head.pointDataRecordFormat >= 6;
  for (let i = 0, o = 0; i < head.pointCount; i++, o += L) {
    const c = v14 ? v.getUint8(o + 16) : v.getUint8(o + 15) & 31; if (c === 7 || c === 18) continue;
    const X = v.getInt32(o, true) * sx + ox, Y = v.getInt32(o + 4, true) * sy + oy, lon = X / R / D, lat = (2 * Math.atan(Math.exp(Y / R)) - Math.PI / 2) / D;
    const x = Math.floor((lon - ORIGIN[1]) * kx - X0), z = Math.floor(-(lat - ORIGIN[0]) * kz - Z0); if (x < 0 || z < 0 || x >= W || z >= H) continue;
    const h = Math.round((v.getInt32(o + 8, true) * sz + oz) * 100) + 10000; if (h < 9000 || h > 40000) continue; const q = z * W + x, rb = v.getUint8(o + 14), rn = v14 ? rb & 15 : rb & 7, nr = v14 ? rb >> 4 : (rb >> 3) & 7; cls[c] = (cls[c] || 0) + 1; used++;
    if (c === 2 && (!gr[q] || h < gr[q])) gr[q] = h; if (rn === 1 && h > hi[q]) hi[q] = h; if (rn >= nr && (!lo[q] || h < lo[q])) lo[q] = h;
  }
  if (++done % 500 === 0) console.log(`${done}/${nodes.length}`, (bytes / 1e6).toFixed(0), 'MB', ((Date.now() - t0) / 1000).toFixed(0), 's');
}
nodes.sort(() => 0); await Promise.all(Array.from({ length: 14 }, async () => { for (let n; (n = nodes.shift());) await node(n); }));
await mkdir(OUT, { recursive: true }); const tag = process.env.BOX ? 'trial_' : ''; await writeFile(new URL(`${tag}hi.bin`, OUT), hi); await writeFile(new URL(`${tag}lo.bin`, OUT), lo); await writeFile(new URL(`${tag}ground.bin`, OUT), gr);
console.log('points used', (used / 1e6).toFixed(1), 'M', (bytes / 1e6).toFixed(0), 'MB', ((Date.now() - t0) / 1000).toFixed(0), 's classes', JSON.stringify(cls));
