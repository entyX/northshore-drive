// Headless traffic run around a few real places: node tests/sim.mjs [seconds]
import { pathToFileURL } from 'node:url';
import { load } from './audit.mjs';
import { Ground } from '../src/physics.js';
import { Roads, Traffic } from '../src/traffic.js';

/** Do two real car bodies overlap? 10 cm is taken off every side, so a brush does not count. */
export function bodies(a, b, A, B) {
  const dx = b.x - a.x, dz = b.z - a.z; for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) { const ux = Math.sin(h), uz = Math.cos(h), r = (c, S) => Math.abs(Math.cos(c.h - h)) * (S.L / 2 - 0.1) + Math.abs(Math.sin(c.h - h)) * (S.W / 2 - 0.1); if (Math.abs(dx * ux + dz * uz) > r(a, A) + r(b, B)) return false; } return true;
}

/** Runs traffic with a fixed random seed. Returns average speed, share stopped, and the longest anyone sat still. */
export function simulate(w, roads, ground, { x, z, cars = 45, seconds = 180, seed = 7, each }) {
  const real = Math.random; let s = seed; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    const T = new Traffic(w, roads, ground, { add() {} }); T.max = cars; const dt = 1 / 30, focus = { x, z }, still = new Map(); let sum = 0, stop = 0, n = 0, worst = 0, worstCar = null, travelled = 0, over = 0, frozen = 0, frozenAt = null, crash = 0; const pairs = new Map(), gone = [], was = new Map();
    for (let i = 0; i < seconds * 30; i++) {
      T.update(dt, null, focus); each?.(T, i * dt); const now = new Set(T.list); for (const [c, d] of was) if (!now.has(c)) { was.delete(c); if (d < 330) gone.push(Math.round(d)); }
      for (const c of T.list) { const q = c.v < 0.3 ? (still.get(c) || 0) + dt : 0; still.set(c, q); const far = Math.hypot(c.x - x, c.z - z); was.set(c, far); if (far < 250 && q > 90 && q - dt <= 90) { frozen++; frozenAt ||= [Math.round(c.x), Math.round(c.z)]; } if (q > worst) { worst = q; worstCar = c; } if (i > 600) { sum += c.v; n++; if (c.v < 0.3) stop++; travelled += c.v * dt; } }
      if (i % 6 === 0) for (let a = 0; a < T.list.length; a++) for (let b = a + 1; b < T.list.length; b++) { const p = T.list[a], q = T.list[b]; if (Math.abs(p.x - q.x) < 13 && Math.abs(p.z - q.z) < 13 && Math.abs(p.y - q.y) < 2 && bodies(p, q, T.kinds[p.kind].spec, T.kinds[q.kind].spec)) { crash += 0.2; const k = `${p.id}-${q.id}`, o = pairs.get(k) || { s: 0, x: Math.round(p.x), z: Math.round(p.z) }; o.s += 0.2; pairs.set(k, o); } }
      if (i > 600 && i % 30 === 0) for (const a of T.list) for (const b of T.list) if (a !== b && Math.abs(a.y - b.y) < 2 && Math.hypot(a.x - b.x, a.z - b.z) < 1.6) over++;
    }
    return { mph: (sum / n) * 2.237, stopped: stop / n, worst, worstCar, cars: T.list.length, km: travelled / 1000, overlaps: over / 2, frozen, frozenAt, touching: pairs.size, crash, pairs, gone, T };
  } finally { Math.random = real; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const w = load(), roads = new Roads(w), ground = new Ground(w), find = (re) => { const p = w.pois.find((q) => re.test(q[0])); return p ? [p[2], p[3]] : [0, 0]; };
  for (const [name, x, z] of [['campus', 0, 0], ['downtown Bothell', ...find(/Bothell City Hall|City Hall/)], ['Bothell High', ...find(/^Bothell High/)], ['Canyon Park', 60, -4300], ['Woodinville High', ...find(/^Woodinville High/)]]) { const r = simulate(w, roads, ground, { x, z, seconds: +process.argv[2] || 180 }); console.log(name.padEnd(18), Math.round(x), Math.round(z), `${r.mph.toFixed(1)} mph, stopped ${(r.stopped * 100).toFixed(0)}%, longest wait ${r.worst.toFixed(0)} s, ${r.km.toFixed(1)} km, overlaps ${r.overlaps}, cars ${r.cars}`); }
}
