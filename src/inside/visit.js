/** Which room is behind a door in the city, what can be done there, and whether it is open. Runs in Node. */
import { typeOf, hoursOf, isOpen, closesIn, hourText, planOf, PRIVATE, TYPES } from './plans.js';
/** The name on the building: a bed or a job can go by another name than the house it is in. */
export const houseOf = (p) => p.poi || p.place || p.name;
/** The building whose wall is closest to a point: { i, d, area, style, nx, nz } with the way out of the wall, or null. */
export function wallNear(w, ground, x, z, max = 14) {
  let best = null; const seen = new Set(); for (const a of [0, -max, max]) for (const b of [0, -max, max]) for (const i of ground.near(x + a, z + b)) { if (seen.has(i)) continue; seen.add(i); const B = w.buildings[i], p = B[6]; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) { const ax = p[j] / 10, az = p[j + 1] / 10, dx = p[k] / 10 - ax, dz = p[k + 1] / 10 - az, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0, qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz); if (d < max && (!best || d < best.d)) best = { i, d, x: qx, z: qz }; } }
  if (!best) return null; const B = w.buildings[best.i], p = B[6]; let s = 0; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) s += p[j] * p[k + 1] - p[k] * p[j + 1]; const l = best.d || 1; return { ...best, style: B[0], name: B[3] > 0 ? w.names[B[3]] : '', area: Math.abs(s) / 200, nx: (x - best.x) / l, nz: (z - best.z) / l };
}
const LABEL = { office: 'Offices', shop: 'Shop', store: 'Warehouse', campus: 'Campus building', church: 'Church', school: 'School' };
/** What stands behind a wall the player has walked up to. */
export function behind(w, ground, wall, x, z) {
  const ring = w.buildings[wall.i][6]; let best = null, bd = 45; for (const p of w.pois) { const d = Math.hypot(p[2] - x, p[3] - z); if (d < bd && ['shop', 'food', 'civic', 'campus', 'school', 'building'].includes(p[1]) && ground.inside(ring, p[2] * 10, p[3] * 10)) { bd = d; best = p; } }
  const name = best?.[0] || wall.name; if (!name && PRIVATE.has(wall.style)) return { kind: 'wall', name: wall.style === 8 || wall.style === 6 ? 'Garage' : 'Private home', locked: true, x, z }; const type = typeOf(name || '', best?.[1] || 'building', wall.style); if (type === 'home' || PRIVATE.has(wall.style) && !best) return { kind: 'wall', name: name || 'Private home', locked: true, x, z };
  return { kind: 'wall', name: name || LABEL[type] || 'Offices', x, z, style: wall.style, poi: name || undefined };
}
/**
 * The visit for a target in the city. all: every place of the campaign with a doorstep or not.
 * Returns { name, type, plan, hours, jobs, food, bed, wash, desk, home, salt, place }.
 */
export function visitOf(w, ground, all, t) {
  if (t.kind === 'home') return { name: t.name, type: 'home', hours: [0, 24], plan: planOf(t.name, 'home'), jobs: [], home: true, wash: true, bed: { id: 'home', name: t.name, energy: 100, wash: true, cost: 0 }, place: t };
  const name = houseOf(t), here = all.filter((p) => p !== t && houseOf(p) === name && Math.hypot(p.x - t.x, p.z - t.z) < 90), list = [t, ...here], wall = wallNear(w, ground, t.x, t.z, 25), poi = w.pois.filter((p) => p[0] === name).sort((a, b) => Math.hypot(a[2] - t.x, a[3] - t.z) - Math.hypot(b[2] - t.x, b[3] - t.z))[0], jobs = [...new Set(list.flatMap((p) => [...(p.jobs || []), ...(p.work ? [p.work] : [])]))], beds = list.filter((p) => p.kind === 'bed');
  const eat = list.some((p) => p.kind === 'food') || poi?.[1] === 'food', kind = typeOf(t.poi === undefined && t.kind === 'wall' ? '' : name, eat ? 'food' : poi?.[1] || 'building', wall?.style ?? t.style ?? 4), type = beds.some((b) => b.hotel) ? 'hotel' : list.some((p) => p.kind === 'wash') ? 'gym' : eat && kind === 'hotel' ? 'diner' : kind, salt = Math.round(t.x / 60) * 31 + Math.round(t.z / 60), plan = planOf(name, type, wall?.area || 200, salt);
  return { name, type, plan, hours: hoursOf(name, type), jobs, food: eat, bed: beds[0] || null, wash: list.some((p) => p.kind === 'wash'), desk: list.some((p) => p.kind === 'desk'), what: TYPES[type].what, place: t };
}
/** expected: they are waiting for you, for an interview before opening time. */
export const openNow = (v, minute, expected = false) => expected || isOpen(v.hours, minute);
/** What the door says. */
export function doorText(v, minute, expected = false) { if (expected && !isOpen(v.hours, minute)) return { text: 'Go in', sub: `${v.name}, for your interview` }; if (!openNow(v, minute)) return { text: 'Closed', sub: `${v.name} opens at ${hourText(v.hours[0])}`, shut: true }; const left = closesIn(v.hours, minute); return { text: 'Go in', sub: `${v.name}${left === Infinity ? ', always open' : left < 60 ? `, closes in ${Math.max(1, Math.round(left))} minutes` : `, open until ${hourText(v.hours[1])}`}` }; }
