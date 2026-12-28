/**
 * The rules of the JSN update that need no screen: who BoyTiger is, the weapons and their prices, the wall puzzle
 * at Cascadia, and the odds of an incursion. Kept apart so the tests can check them.
 */

/** BoyTiger, BoyTiger1, BoyTiger_1, boy tiger... in any mode. Letters and digits only, case ignored. */
export const isBoyTiger = (...names) => names.some((n) => typeof n === 'string' && n.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith('boytiger'));

/** One chance in a million, rolled once a second of play. */
export const INCURSION_ODDS = 1e-6;
export const rollIncursion = (random = Math.random) => random() < INCURSION_ODDS;

/**
 * dmg: health a hit costs; rate: seconds between shots; mag: rounds before reloading; reload: seconds; spread: radians;
 * pellets: shots per pull; auto: keeps firing while held; price and ammo price in dollars, pack: rounds in a box of ammo.
 */
export const WEAPONS = {
  pistol: { name: 'Pistol', slot: 2, dmg: 34, rate: 0.24, mag: 12, reload: 1.3, spread: 0.012, range: 120, price: 450, ammo: 40, pack: 48, color: '#2a2c2f' },
  smg: { name: 'SMG', slot: 3, dmg: 21, rate: 0.075, mag: 30, reload: 1.8, spread: 0.032, range: 90, auto: true, price: 1400, ammo: 80, pack: 90, color: '#1f2124' },
  shotgun: { name: 'Shotgun', slot: 4, dmg: 15, rate: 0.85, mag: 6, reload: 2.3, spread: 0.075, range: 45, pellets: 8, price: 1800, ammo: 60, pack: 24, color: '#4a3324' },
  rifle: { name: 'Rifle', slot: 5, dmg: 42, rate: 0.11, mag: 30, reload: 2.1, spread: 0.007, range: 220, auto: true, price: 3200, ammo: 120, pack: 90, color: '#33372f' },
  rpg: { name: 'RPG', slot: 6, dmg: 0, rate: 1.4, mag: 1, reload: 2.6, spread: 0.004, range: 400, rocket: true, price: 12000, ammo: 500, pack: 3, color: '#4b5530' },
};
export const SLOTS = ['hands', 'pistol', 'smg', 'shotgun', 'rifle', 'rpg'];

/** BoyTiger's RPG: no reload, no counting rockets, and almost no wait between them. */
export const TIGER_RPG = { ...WEAPONS.rpg, name: 'RPG (BoyTiger)', rate: 0.12, reload: 0, mag: Infinity, endless: true };

/** What a weapon really does for this player. */
export const weaponFor = (id, tiger) => (id === 'rpg' && tiger ? TIGER_RPG : WEAPONS[id]);

// ------------------------------------------------------------ the wall at Cascadia

/** Lights Out on a 5 by 5 wall: pressing a tile flips it and the four beside it. */
export const N = 5;
export function press(grid, i) { const r = Math.floor(i / N), c = i % N, out = grid.slice(); for (const [a, b] of [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (a >= 0 && a < N && b >= 0 && b < N) out[a * N + b] ^= 1; return out; }
export const solved = (grid) => grid.every((v) => !v);
/** A puzzle that can always be solved: made by pressing tiles of a dark wall. Never fewer than `least` lit tiles. */
export function scramble(random = Math.random, presses = 13, least = 9) {
  for (;;) { let g = new Array(N * N).fill(0); const used = new Set(); while (used.size < presses) used.add(Math.floor(random() * N * N)); for (const i of used) g = press(g, i); if (g.reduce((a, b) => a + b, 0) >= least) return g; }
}

/** The second half: a line moved round the alphabet. The answer is its last word. */
export const PHRASES = ['THE EAGLE NESTS AT MIDNIGHT', 'THE MOTORCADE LEAVES FROM CANYON PARK', 'TRUST NOBODY AT THE BIKE SHOP', 'THE PACKAGE IS UNDER THE BRIDGE', 'WATCH THE RIVER AT DAWN'];
export const shift = (text, k) => text.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + k + 26) % 26) + 65));
export function cipher(random = Math.random) { const plain = PHRASES[Math.floor(random() * PHRASES.length)], k = 3 + Math.floor(random() * 20); return { plain, k, text: shift(plain, k), answer: plain.split(' ').pop() }; }
export const answers = (c, typed) => typeof typed === 'string' && typed.trim().toUpperCase().replace(/[^A-Z]/g, '') === c.answer;

// ------------------------------------------------------------ JSN's tryout
export const TRYOUT = { throws: 7, need: 5 };
export const madeTeam = (caught) => caught >= TRYOUT.need;

// ------------------------------------------------------------ what is kept, per mode and per campaign file
export const slotKey = (mode, file) => (mode === 'campaign' ? `campaign:${file?.made || file?.name || 0}` : mode);
export const freshLegend = () => ({ mighty: false, rift: false, planet: '', guns: {}, agent: 0, team: false, tried: 0 });
export function cleanLegend(o) {
  const f = freshLegend(); if (!o || typeof o !== 'object') return f; const guns = {};
  for (const k of Object.keys(WEAPONS)) { const g = o.guns?.[k]; if (g && typeof g === 'object') guns[k] = { ammo: Math.max(0, Math.min(9999, Math.floor(+g.ammo || 0))), mag: Math.max(0, Math.min(WEAPONS[k].mag, Math.floor(+g.mag || 0))) }; }
  return { mighty: !!o.mighty, rift: !!o.rift, planet: o.planet === 'saved' || o.planet === 'destroyed' ? o.planet : '', guns, agent: [0, 1, 2].includes(o.agent) ? o.agent : 0, team: !!o.team, tried: Math.max(0, Math.floor(+o.tried || 0)) };
}
