/** Winter weather. Everybody sees the same sky at the same moment, because it follows the clock and not chance. Runs in Node for tests. */
export const SNOWFALL = { auto: 'Comes and goes', clear: 'Lying snow only', snow: 'Snowing', blizzard: 'Blizzard' };
export const SPELL = 5 * 60e3, SHARE = { blizzard: 0.05, snow: 0.38 }; // a spell of weather lasts five minutes; the rest of the time it is dry
const hash = (n) => { let t = (n + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
export const spell = (n) => { const r = hash(n * 7919 + 13); return r < SHARE.blizzard ? 'blizzard' : r < SHARE.blizzard + SHARE.snow ? 'snow' : 'clear'; };
const FALL = { clear: 0, snow: 1, blizzard: 1 }, STORM = { clear: 0, snow: 0, blizzard: 1 };
/** How hard it snows and how much of a storm it is, both 0 to 1. Changes take 40 seconds. */
export function weatherAt(ms, choice = 'auto') {
  if (choice !== 'auto') return { fall: FALL[choice] ?? 0, storm: STORM[choice] ?? 0, kind: choice };
  const n = Math.floor(ms / SPELL), t = smooth((ms - n * SPELL) / 40e3), a = spell(n - 1), b = spell(n), mix = (o) => o[a] + (o[b] - o[a]) * t; return { fall: mix(FALL), storm: mix(STORM), kind: b };
}
/** Snow on the ground: always a light cover, more while it falls. Drizzle eats into it. */
export const cover = ({ fall, storm }, wet) => (wet ? 0.4 : 0.6 + 0.42 * fall + 0.75 * storm);
/** What is left of the grip of tyres and shoes on it. */
export const gripOf = ({ fall, storm }, wet) => (wet ? 0.98 : 0.94 - 0.06 * fall - 0.12 * storm);
/** Black ice: patches a few metres across that lie always in the same places. 0 on most of a road, up to 1 in the middle of a patch. */
const lattice = (i, j) => hash(i * 374761 + j * 668265), blob = (x, z, k) => { const i = Math.floor(x / k), j = Math.floor(z / k), u = smooth(x / k - i), v = smooth(z / k - j), a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
export const icy = (x, z) => smooth((blob(x, z, 11) * 0.75 + blob(x + 71, z - 37, 4) * 0.25 - 0.6) / 0.14);
