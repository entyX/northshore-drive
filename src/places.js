/** Key places: the ones the map highlights and can take you to at once. Positions come from the names on the map, so a new map moves them too. */
import { project } from './geo.js';
import { STARTS } from './settings.js';
import { out as shopOut, H } from './bikeshop.js';
import { NAME as STADIUM, GATE } from './stadium-plan.js';
/** [name on the map, kind, shorter name] */
const NAMED = [['Bothell Library', 'town'], ['McMenamins Anderson School', 'town'], ['Miner\'s Corner Park', 'park'], ['Bothell Landing Park', 'park'], ['Blyth Park', 'park'], ['Saint Edward State Park', 'park'], ['Centennial Park', 'park'], ['Rhododendron Park', 'park'], ['Wilmot Gateway Park', 'park'], ['Former Wayne Golf Course', 'park', 'Wayne Golf Course'], ['Northshore Concert Hall', 'town'], ['Woodinville', 'town', 'Downtown Woodinville'], ['Kenmore', 'town', 'Downtown Kenmore'], ['Canyon Park', 'town'], ['Thrashers Corner', 'town']];
export const KIND = { school: ['#4b2e83', 'S'], campus: ['#4b2e83', 'U'], park: ['#2c6a35', 'P'], town: ['#8a4b1c', 'T'], shop: ['#b3261e', 'B'] };
export function keyPlaces(w) {
  const door = shopOut(-1.7, 6); // the foot of the shop's front steps
  const out = [{ name: 'UW Bothell / Cascadia College', kind: 'campus', x: -53, z: 3 }, { name: 'Bicycle Centers of Bothell', kind: 'shop', x: door[0], z: door[1], stand: { x: door[0], z: door[1], h: H + Math.PI } }]; if (w.stadium) out.push({ name: STADIUM, kind: 'park', x: GATE.x, z: GATE.z, stand: GATE }); for (const s of STARTS) { if (s.freeway || s === STARTS[0]) continue; const [x, z] = project(w.origin, ...s.at); out.push({ name: s.name, kind: /School/.test(s.name) ? 'school' : 'town', x, z }); }
  for (const [name, kind, short] of NAMED) { const p = w.pois.find((q) => q[0] === name); if (p) out.push({ name: short || name, kind, x: p[2], z: p[3] }); } return out;
}
/** Where garage bays are wanted: the first places, every key place, then shops, schools and parks until none is far away. */
export function garagePlaces(w, keys) {
  const out = STARTS.filter((s) => s.bay).map((s) => [s.name, ...project(w.origin, ...s.at)]), far = (x, z, d) => out.every((q) => Math.hypot(q[1] - x, q[2] - z) > d), rank = { civic: 0, school: 1, park: 2, shop: 3, food: 4 };
  for (const k of keys) if (far(k.x, k.z, 420)) out.push([k.name, k.x, k.z]); for (const p of [...w.pois].filter((q) => q[1] in rank).sort((a, b) => rank[a[1]] - rank[b[1]])) if (far(p[2], p[3], 620)) out.push([p[0], p[2], p[3], 260]); return out;
}
