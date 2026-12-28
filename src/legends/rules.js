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
/** Ranks in the campaign careers: points needed, pay for a shift or an assignment, and what the boss says on the day. */
export const COP_RANKS = [
  { name: 'Officer', xp: 0, pay: 260, note: 'Patrol, calls, traffic.' }, { name: 'Corporal', xp: 300, pay: 330, note: 'You lead on the street now.' }, { name: 'Sergeant', xp: 800, pay: 420, note: 'A squad of your own.' },
  { name: 'Lieutenant', xp: 1600, pay: 540, note: 'You run the shift.' }, { name: 'Captain', xp: 3000, pay: 700, note: 'A whole division answers to you.' }, { name: 'Chief of Police', xp: 5000, pay: 950, note: 'The department is yours.' },
];
export const SS_RANKS = [
  { name: 'Agent', xp: 0, pay: 900, note: '' }, { name: 'Special Agent', xp: 400, pay: 1250, note: 'Harder assignments, better pay.' }, { name: 'Senior Special Agent', xp: 1000, pay: 1700, note: 'You train the new ones.' },
  { name: 'Assistant Director', xp: 2000, pay: 2400, note: 'The field office is yours.' }, { name: 'Director', xp: 3500, pay: 3400, note: 'You run the Service.' },
];
export const rankFor = (ranks, xp) => { let r = 0; for (let i = 0; i < ranks.length; i++) if (xp >= ranks[i].xp) r = i; return r; };
/** The academy exam: simplified for the game, not legal advice. right: the index of the right answer. */
export const EXAM = [
  { q: 'A driver will not stop for your lights and siren. What comes first?', a: ['Ram the car at once', 'Call it in and follow at a safe distance', 'Let it go and tell nobody'], right: 1 },
  { q: 'Before you question someone you have arrested, you tell them...', a: ['Their rights, including the right to stay silent', 'Nothing until the trial', 'That talking gets them a lighter sentence'], right: 0 },
  { q: 'Speed limit on a residential street in Bothell unless signed?', a: ['25 mph', '45 mph', '60 mph'], right: 0 },
  { q: 'A school bus has its red lights flashing and stop arm out. You...', a: ['Pass slowly on the left', 'Stop until the lights go off', 'Honk so the children hurry'], right: 1 },
  { q: 'At a crash, what do you do first?', a: ['Write the tickets', 'Make the scene safe and check for injuries', 'Move the cars before anyone looks'], right: 1 },
  { q: 'You may search a car without a warrant when...', a: ['You are curious', 'The driver agrees, or there is probable cause', 'It is an expensive car'], right: 1 },
  { q: 'Somebody is hurt and calls for help. You...', a: ['Give first aid and call for medics', 'Wait for them to stand up', 'Take a statement first'], right: 0 },
  { q: 'Force you use must be...', a: ['As much as you like', 'Reasonable for the threat in front of you', 'Always the most you have'], right: 1 },
  { q: 'A driver at a stop is calm and polite. You...', a: ['Keep it calm, explain the stop and let them go when done', 'Draw your weapon', 'Tow the car anyway'], right: 0 },
];
export const PASS = 5;
export const freshLegend = () => ({ mighty: false, rift: false, planet: '', guns: {}, agent: 0, team: false, tried: 0, cop: { rank: -1, xp: 0 }, ss: { rank: 0, xp: 0 } });
export function cleanLegend(o) {
  const f = freshLegend(); if (!o || typeof o !== 'object') return f; const guns = {};
  for (const k of Object.keys(WEAPONS)) { const g = o.guns?.[k]; if (g && typeof g === 'object') guns[k] = { ammo: Math.max(0, Math.min(9999, Math.floor(+g.ammo || 0))), mag: Math.max(0, Math.min(WEAPONS[k].mag, Math.floor(+g.mag || 0))) }; }
  return { mighty: !!o.mighty, rift: !!o.rift, planet: o.planet === 'saved' || o.planet === 'destroyed' ? o.planet : '', guns, agent: [0, 1, 2].includes(o.agent) ? o.agent : 0, team: !!o.team, tried: Math.max(0, Math.floor(+o.tried || 0)), cop: track(o.cop, COP_RANKS, -1), ss: track(o.ss, SS_RANKS, 0) };
}

function track(t, ranks, none) { const xp = Math.max(0, Math.min(1e7, Math.floor(+t?.xp || 0))), hired = Number.isInteger(t?.rank) && t.rank >= 0; return { rank: none < 0 && !hired ? -1 : Math.min(rankFor(ranks, xp), ranks.length - 1), xp }; }
