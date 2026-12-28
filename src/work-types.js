/**
 * Motorcycles and work vehicles: what they are built like and who may drive them. These have realistic bodies at every graphics
 * level and no drawn shape of their own, so their size comes from body-sizes.js. Weights, power and grip are our own estimates
 * for the class, except where a row of the list has a published figure.
 */
/** Two wheels: [bodies, kg with a rider on it, hp, grip, fastest m/s, engine speed against a small car's, how common in a lot, scale] */
export const MOTO = {
  msport: [['msport', 'msportb'], 260, 65, 1.12, 58, 1.7, 3], msuper: [['msuper', 'msport', 'msportb'], 285, 175, 1.24, 79, 1.95, 1.6], mhyper: [['msuper', 'msportb'], 325, 205, 1.2, 86, 1.6, 0.5], mnaked: [['mnaked', 'mstreet'], 275, 90, 1.12, 62, 1.5, 3],
  melectric: [['mstreet', 'mnaked'], 305, 105, 1.1, 52, 1, 0.6], mstreet: [['mstreet'], 270, 70, 1.1, 56, 1.4, 1], mcruiser: [['mcruiser', 'mbobber'], 385, 78, 0.92, 48, 0.85, 3], mmuscle: [['mbobber', 'mcruiser'], 370, 125, 0.98, 60, 1.05, 0.8],
  mtouring: [['mtouring'], 465, 92, 0.92, 50, 0.85, 1.6], madventure: [['madventure'], 330, 110, 1, 56, 1.25, 1.6], mretro: [['mclassic', 'mcafe'], 290, 65, 1, 50, 1.1, 1.4], mscrambler: [['mscrambler'], 270, 72, 1, 50, 1.15, 1], mdual: [['mscrambler', 'mdirt'], 235, 42, 0.98, 41, 1.2, 1.6],
  mdirt: [['mdirt'], 185, 45, 0.98, 36, 1.5, 0.3], mvespa: [['mvespa'], 205, 14, 0.95, 28, 1.15, 1], mscooter: [['mscooter'], 215, 18, 0.95, 31, 1.2, 1.6], mmini: [['mstreet', 'mscooter'], 190, 11, 0.96, 26, 1.25, 1], mpolice: [['mpolice'], 440, 120, 1, 58, 0.95, 0],
};
/** How a body sits on each: hands [y, z], seat [y, z], feet [y, z], metres from the middle between the axles; back leaning, hands apart. */
const RIDE = {
  msport: [1.12, 0.43, 0.95, -0.33, 0.38, -0.22, 0.75], msportb: [1.16, 0.42, 0.93, -0.34, 0.38, -0.22, 0.72], msuper: [1.17, 0.47, 0.95, -0.31, 0.39, -0.22, 0.75], mnaked: [1.25, 0.33, 0.89, -0.34, 0.36, -0.12, 0.42], mstreet: [1.18, 0.3, 0.95, -0.32, 0.36, -0.1, 0.38], mcruiser: [1.18, 0.33, 0.76, -0.57, 0.33, 0.12, -0.02, 0.38], mbobber: [1.25, 0.35, 0.81, -0.33, 0.33, 0.12, 0.08, 0.36], mtouring: [1.31, 0.31, 0.84, -0.48, 0.3, 0.02, 0.04, 0.38], madventure: [1.33, 0.28, 0.98, -0.46, 0.36, -0.06, 0.14, 0.38], mscrambler: [1.21, 0.27, 0.86, -0.37, 0.36, -0.08, 0.24, 0.36], mclassic: [1.14, 0.31, 0.86, -0.43, 0.34, -0.06, 0.26], mcafe: [1.15, 0.41, 0.8, -0.37, 0.36, -0.2, 0.6, 0.3], mdirt: [1.32, 0.25, 1.1, -0.23, 0.42, -0.06, 0.26, 0.37], mvespa: [1.12, 0.25, 0.9, -0.43, 0.35, 0.1, 0.06, 0.3], mscooter: [1.1, 0.24, 0.9, -0.36, 0.38, 0.06, 0.08, 0.3], mpolice: [1.19, 0.33, 0.94, -0.39, 0.33, 0.05, 0.08, 0.38],
  quad: [1.25, 0.4, 1.08, -0.2, 0.46, 0.02, 0.24, 0.36],
};
export const rideOf = (body) => { const q = RIDE[body]; if (!q) return undefined; const [gy, gz, sy, sz, fy, fz, lean, gx = 0.33] = q; return { grip: [gx, gy, gz], seat: [sy - 0.06, sz], crank: [fy, fz + 0.05, 0], lean }; };

/** Four wheels and more: [engine from, kg, hp, grip, fastest m/s, how common in a lot]. The body has the name of the type unless it is given. */
export const WORK = {
  quad: ['civic16', 390, 48, 0.86, 29, 0.2], utv: ['civic16', 760, 90, 0.9, 32, 0], golfcart: ['model3', 480, 12, 0.85, 8.5, 0],
  firetruck: ['shuttle', 17500, 450, 0.72, 31, 0], fireladder: ['shuttle', 22000, 500, 0.7, 30, 0], firerescue: ['shuttle', 14000, 400, 0.74, 32, 0], firebrush: ['npr', 7800, 330, 0.8, 34, 0], firetanker: ['shuttle', 19000, 400, 0.68, 29, 0], firechief: ['crestline', 2750, 355, 0.95, 52, 0], ambulance: ['npr', 5600, 330, 0.82, 40, 0], ambulanceb: ['transit15', 4300, 275, 0.84, 42, 0],
  polpickup: ['hauler', 2700, 400, 0.96, 52, 0], polvan: ['transit15', 3300, 300, 0.88, 44, 0], polsuv: ['crestline', 2500, 400, 1.02, 58, 0], swat: ['npr', 8200, 330, 0.8, 34, 0], ranger: ['cascade', 2350, 290, 0.94, 48, 0],
  schoolbus: ['shuttle', 11500, 240, 0.68, 29, 0], shortbus: ['npr', 6200, 300, 0.76, 33, 0], citybus: ['shuttle', 12800, 280, 0.68, 29, 0], doubledecker: ['shuttle', 15500, 330, 0.64, 28, 0], coach: ['shuttle', 17500, 450, 0.68, 34, 0], partybus: ['shuttle', 12500, 330, 0.68, 31, 0], shuttlebus: ['npr', 6600, 325, 0.76, 36, 0.25],
  garbage: ['shuttle', 17000, 350, 0.66, 27, 0], garbageside: ['shuttle', 17000, 350, 0.66, 27, 0], recycling: ['shuttle', 15500, 330, 0.66, 27, 0], sweeper: ['npr', 8500, 210, 0.7, 25, 0], plow: ['shuttle', 15500, 400, 0.84, 28, 0], bucket: ['shuttle', 13500, 300, 0.68, 29, 0],
  utility: ['hauler', 4600, 420, 0.86, 44, 1.2], mail: ['versa12', 1700, 90, 0.88, 28, 0], stepvan: ['npr', 5400, 260, 0.76, 32, 0.2], evvan: ['modelx', 3900, 320, 0.88, 36, 0.4], hivan: ['transit15', 3100, 280, 0.87, 43, 2.4], reefer: ['npr', 5200, 215, 0.76, 33, 0.3], boxtruck: ['npr', 6200, 240, 0.74, 33, 0.7], beverage: ['npr', 7600, 260, 0.72, 32, 0.15], armored: ['npr', 8200, 300, 0.72, 32, 0.1], flatbed: ['npr', 5600, 325, 0.76, 36, 0.4],
  foodtruck: ['npr', 6300, 230, 0.74, 31, 0.3], icecream: ['npr', 3900, 190, 0.78, 32, 0.1], ladderpickup: ['hauler', 2450, 325, 0.92, 48, 2.6], plowpickup: ['hauler', 3500, 420, 0.92, 44, 0.3], rollback: ['npr', 7800, 325, 0.74, 34, 0.25], wrecker: ['npr', 6400, 330, 0.76, 36, 0.35], bigwrecker: ['shuttle', 19500, 565, 0.7, 31, 0], rotator: ['shuttle', 26000, 600, 0.68, 30, 0],
  stretch: ['crestline', 3300, 380, 0.92, 50, 0.1], hearse: ['camaro16', 2500, 310, 0.95, 52, 0.06], motorhomec: ['npr', 6300, 325, 0.76, 36, 0.5], motorhomea: ['shuttle', 12800, 360, 0.68, 32, 0.08], campervan: ['transit15', 3600, 275, 0.86, 42, 0.7], taxi: ['alder', 1720, 203, 1, 52, 1.4],
};
/** With a siren and lights. fire, police or ambulance. */
export const SIREN = { firetruck: 'fire', fireladder: 'fire', firerescue: 'fire', firebrush: 'fire', firetanker: 'fire', firechief: 'fire', ambulance: 'ambulance', ambulanceb: 'ambulance', polpickup: 'police', polvan: 'police', polsuv: 'police', swat: 'police', mpolice: 'police', ranger: 'police' };
/** Passengers sit in these; the door is at the front. */
export const BUSES = new Set(['schoolbus', 'shortbus', 'citybus', 'doubledecker', 'coach', 'partybus', 'shuttlebus']);
/** The driver sits over the front wheels, behind a flat nose. The rest have a bonnet: [how far back from the nose the windscreen is, as a share of the length]. */
const FLAT = new Set(['firetruck', 'fireladder', 'firerescue', 'citybus', 'doubledecker', 'coach', 'partybus', 'garbage', 'garbageside', 'recycling', 'sweeper', 'stepvan', 'motorhomea', 'foodtruck', 'icecream', 'golfcart', 'utv', 'mail']);
/** Where the eyes of the driver are: [x to the left, y, z ahead of the middle between the axles]. */
export function eyeOf(type, [L, , H, , , mid]) { const front = mid + L / 2, tall = H > 2.6, back = FLAT.has(type) ? (tall ? 1.5 : L * 0.42) : tall ? 2.6 : L * 0.42; return [BUSES.has(type) || tall ? 0.62 : 0.38, tall ? Math.min(2.35, H * 0.7) : H * 0.76, front - back]; }
export const openBack = new Set(['flatbed', 'rollback', 'wrecker', 'bigwrecker', 'ladderpickup', 'plowpickup', 'polpickup', 'utility', 'bucket', 'golfcart', 'utv', 'quad', 'plow']);
