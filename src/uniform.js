// What the people who come after the player wear, in the form walkers.js draws people. Bothell officers: dark navy, a peaked cap
// with a badge, gold badge and name plate, shoulder patches, a radio with its microphone, and a duty belt with holster and cuffs.
// SWAT: charcoal, plate carrier, ballistic helmet with goggles, rifle. National Guard: the same in olive and tan.
const pack = (c) => parseInt(c.slice(1), 16), SKINS = ['#f1c9a5', '#d9a47a', '#b57b50', '#8a5a3a', '#5f3d29'], HAIRS = ['#17130f', '#2a1d15', '#4a3322'], bits = (...k) => k.reduce((n, i) => n + 2 ** i, 1);
/** Parts of walkers.js: hair 3, long hair 4, cap 6, badges 15, belt 16, armour 17, helmet 18, rifle 19, pistol in hand 20, label 21, sleeve patches 22. */
const KIT = { patrol: bits(3, 6, 15, 16, 22), vest: bits(3, 6, 15, 16, 17, 21, 22), swat: bits(16, 17, 18, 19, 21), guard: bits(16, 17, 18, 19, 22) };
const CLOTH = { patrol: ['#1b2740', '#161d2c', '#111315', '#0f1218'], vest: ['#1b2740', '#161d2c', '#111315', '#0f1218'], swat: ['#4a5055', '#434a4f', '#17181a', '#25292c'], guard: ['#6e6a4e', '#66634a', '#8a7a58', '#4d4b36'] };
/** How they hold what they carry: walkers.js gestures. */
export const AIM = { rifle: 4, pistol: 5 };
/** id: any number that stays the same for one officer. corps: patrol, vest (patrol with armour), swat or guard. drawn: pistol in hand. */
export const uniform = (id, corps = 'patrol', drawn = false) => { const [top, legs, boots, trim] = CLOTH[corps].map(pack), long = id % 5 === 3 && KIT[corps] === KIT.patrol, armed = corps === 'swat' || corps === 'guard'; return { c: [top, legs, boots, pack(SKINS[(id * 7) % 5])], d: [trim, pack(HAIRS[id % 3]), KIT[corps] + (drawn && !armed ? 2 ** 20 : 0) + (long ? 2 ** 4 - 2 ** 3 : 0), 0.5], tall: 0.98 + (id % 4) * 0.02, wide: armed ? 1.12 : 1.06, gesture: armed ? AIM.rifle : 0, paint: '#23272b' }; };
