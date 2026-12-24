// Headless traffic run around a few real places: node tests/sim.mjs [seconds]
import { pathToFileURL } from 'node:url';
import { load } from './audit.mjs';
import { Ground } from '../src/physics.js';
import { Roads, Traffic } from '../src/traffic.js';

/** Runs traffic with a fixed random seed. Returns average speed, share stopped, and the longest anyone sat still. */
export function simulate(w, roads, ground, { x, z, cars = 45, seconds = 180, seed = 7, each }) {
  const real = Math.random; let s = seed; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    const T = new Traffic(w, roads, ground, { add() {} }); T.max = cars; const dt = 1 / 30, focus = { x, z }, still = new Map(); let sum = 0, stop = 0, n = 0, worst = 0, worstCar = null, travelled = 0, over = 0;
    for (let i = 0; i < seconds * 30; i++) {
      T.update(dt, null, focus); each?.(T, i * dt);
      for (const c of T.list) { const q = c.v < 0.3 ? (still.get(c) || 0) + dt : 0; still.set(c, q); if (q > worst) { worst = q; worstCar = c; } if (i > 600) { sum += c.v; n++; if (c.v < 0.3) stop++; travelled += c.v * dt; } }
      if (i > 600 && i % 30 === 0) for (const a of T.list) for (const b of T.list) if (a !== b && Math.abs(a.y - b.y) < 2 && Math.hypot(a.x - b.x, a.z - b.z) < 1.6) over++;
    }
    return { mph: (sum / n) * 2.237, stopped: stop / n, worst, worstCar, cars: T.list.length, km: travelled / 1000, overlaps: over / 2, T };
  } finally { Math.random = real; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const w = load(), roads = new Roads(w), ground = new Ground(w), find = (re) => { const p = w.pois.find((q) => re.test(q[0])); return p ? [p[2], p[3]] : [0, 0]; };
  for (const [name, x, z] of [['campus', 0, 0], ['downtown Bothell', ...find(/Bothell City Hall|City Hall/)], ['Bothell High', ...find(/^Bothell High/)], ['Canyon Park', 60, -4300], ['Woodinville High', ...find(/^Woodinville High/)]]) { const r = simulate(w, roads, ground, { x, z, seconds: +process.argv[2] || 180 }); console.log(name.padEnd(18), Math.round(x), Math.round(z), `${r.mph.toFixed(1)} mph, stopped ${(r.stopped * 100).toFixed(0)}%, longest wait ${r.worst.toFixed(0)} s, ${r.km.toFixed(1)} km, overlaps ${r.overlaps}, cars ${r.cars}`); }
}
