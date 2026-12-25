/** Which shop has which front. Names and places come from OpenStreetMap; the lettering and colours are ours, not the shops' logos. */
/** Board colour, letter colour, typeface: the same for a name wherever it stands. */
export const LOOKS = [[0x27313a, '#f3eee0', 0], [0x6d2b26, '#f6ead2', 1], [0x2c4a3d, '#f2ecd8', 1], [0xe4dfd2, '#28323a', 0], [0x3a3f55, '#f4f1e8', 2], [0x8a6733, '#fbf4e2', 1], [0xeae6dc, '#7a2a22', 2], [0x1f4f66, '#f5f3ea', 0], [0xe9e4d6, '#24503c', 1], [0x232323, '#f0c768', 2]];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export const look = (name) => hash(name) % LOOKS.length;
export const boardColor = (name) => LOOKS[look(name)][0];
/** A name as a sign would show it: without the part after a dash. */
export const short = (name) => { const s = name.split(/ [-–—|] /)[0].trim(); return s.length >= 3 ? s : name; };
/** About how wide a name is, in letter heights. */
export const wide = (name) => Math.max(2.2, short(name).length * 0.74);

const reach = (r, x, z) => { let c = false, m = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) c = !c; } return c ? 0 : m; };
/** Building id -> the shops inside it. `around(x, z)` lists the buildings near a spot, `kinds` the building types that have shop fronts. */
export function shopsByBuilding(w, around, kinds) {
  const out = new Map(); if (!w.pois) return out;
  for (const [name, kind, x, z] of w.pois) { if (kind !== 'shop' && kind !== 'food') continue; let best = 5, id = -1; for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) for (const i of around(x + a, z + b)) { const d = reach(w.buildings[i][6], x, z); if (d < best) { best = d; id = i; } }
    if (id < 0 || !kinds.includes(w.buildings[id][0])) continue; const l = out.get(id) || out.set(id, []).get(id); if (!l.some((s) => s.name === name)) l.push({ name, x, z }); }
  return out;
}
/** Gives every shop the best free front. slots: [{ key, x, z, cost }], cost is how unlikely that wall is as a front, in metres. */
export function assign(shops, slots) {
  const pairs = []; shops.forEach((s, i) => slots.forEach((q, j) => { const d = Math.hypot(s.x - q.x, s.z - q.z) + q.cost; if (d < 60) pairs.push([d, i, j]); })); pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const done = new Set(), out = new Map(); for (const [, i, j] of pairs) { if (done.has(i) || out.has(slots[j].key)) continue; done.add(i); out.set(slots[j].key, shops[i].name); } return out;
}
