/**
 * Floor plans: what is inside a building, worked out from what kind of place it is. No drawing here, so it runs in Node.
 * A room has its street door in the front wall at z = 0 and goes back to z = -D. x runs from -W/2 to W/2. Heading 0 looks out of the door.
 */
import { menuFor } from '../life-sim/food.js';
import { HOUR, hourOf } from '../life-sim/clock.js';
const PI = Math.PI, seedOf = (t) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }, rnd32 = (s) => () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Kinds of places: opening hours, and what the door says. */
export const TYPES = {
  cafe: { hours: [6, 21], what: 'Coffee shop' }, fast: { hours: [6, 24], what: 'Fast food' }, diner: { hours: [10, 23], what: 'Restaurant' }, bar: { hours: [11, 26], what: 'Bar' }, market: { hours: [6, 24], what: 'Grocery store' }, shop: { hours: [9, 21], what: 'Shop' }, salon: { hours: [9, 20], what: 'Salon' },
  bank: { hours: [9, 18], what: 'Bank' }, office: { hours: [7, 19], what: 'Office' }, clinic: { hours: [7, 21], what: 'Clinic' }, campus: { hours: [6, 23], what: 'Campus building' }, school: { hours: [7, 18], what: 'School' }, library: { hours: [7, 23], what: 'Library' }, gym: { hours: [5, 24], what: 'Gym' },
  hotel: { hours: [0, 24], what: 'Hotel' }, workshop: { hours: [7, 19], what: 'Workshop' }, store: { hours: [6, 20], what: 'Warehouse' }, church: { hours: [8, 21], what: 'Church' }, room: { hours: [0, 24], what: 'Hotel room' }, home: { hours: [0, 24], what: 'Your apartment' }, jail: { hours: [0, 24], what: 'Jail' },
};
const COUNTER = new Set(['Burgers', 'Chicken', 'Pizza', 'Sandwiches', 'Tacos and burritos', 'Teriyaki', 'Mediterranean', 'Deli and hot food']), SIPS = new Set(['Coffee', 'Bubble tea', 'Something sweet', 'Free for students']);
const RULES = [
  ['hotel', /hotel|\binn\b(?! public)|\bsuites\b|extended stay|lodge at|anderson school/i], ['church', /church|chapel|temple|ministr|lutheran|fellowship|synagogue|mosque/i], ['library', /library/i], ['gym', /fitness|\bgym\b|recreation center|pilates|yoga|crossfit|martial|karate|dance|climb|barre|training|swim/i], ['bank', /\bbank\b|becu|credit union|washington federal|first financial|^chase$|post office|mailbox|mail access|postal boxes|ups store|fedex/i],
  ['clinic', /medical|clinic|dental|dentist|urgent care|primary care|health|veterinar|pet hospital|animal hospital|optic|vision|chiro|therapy|dermatolog|spine|hearing|hospital|\bmd\b|orthodon/i], ['salon', /salon|barber|hair|nail|\bspa\b|massage|beauty|clips|supercuts|wax|lash|tan\b/i],
  ['workshop', /auto|tire|\blube\b|midas|pep boys|car wash|carstar|maaco|gerber|garage|import service|transmission|\bbike\b|bicycle|mechanic|glass$|fire station|station \d|sports car|electric supply/i], ['store', /storage|warehouse|rental|supply|lumber|plywood|moving|thermo fisher|bristol|icos|cephid|biologics|seattle genetics/i],
  ['market', /market|grocery|safeway|qfc|fred meyer|h mart|costco|trader joe|7-eleven|food mart|extramile|speedy|walmart|target|walgreens|rite aid|^76$|^shell$|ampm|jacksons|chevron|arco|dollar tree|bodega|bazar|home depot|mclendon/i], ['school', /school|academy|preschool|montessori|kindergarten|learning|tutor/i],
];
/** What kind of place this is, from its name, its kind on the map and the style of the building (as in buildings.json). */
export function typeOf(name, kind = 'building', style = 4) {
  if (kind === 'food') { for (const [t, re] of RULES) if ((t === 'market' || t === 'hotel') && re.test(name) && !/starbucks/i.test(name)) return t; const m = menuFor(name).title; return SIPS.has(m) ? 'cafe' : COUNTER.has(m) ? 'fast' : /\bbar\b|pub\b|public house|tavern|taproom|brew(ing|ery)|biergarten|cellar|distill|lounge/i.test(name) ? 'bar' : 'diner'; }
  for (const [t, re] of RULES) if (re.test(name)) return kind === 'campus' && t !== 'library' && t !== 'gym' ? 'campus' : t; if (kind === 'campus') return 'campus'; if (kind === 'school') return 'school'; if (kind === 'shop') return /cellars|winery|vintners/i.test(name) ? 'bar' : 'shop'; if (kind === 'civic') return 'office';
  return { 2: 'campus', 3: 'shop', 5: 'store', 7: 'church' }[style] || 'office';
}
/** Homes stay shut for now: houses, apartments, sheds, garages, mobile homes and open roofs. */
export const PRIVATE = new Set([0, 1, 6, 8, 9, 11]);
/** [opens, closes] in hours; past midnight counts on from 24. Fast food and some shops never close. */
export const hoursOf = (name, type) => (type === 'market' && /7-eleven|^76$|^shell$|ampm|extramile|chevron|safeway$/i.test(name) || /denny|jack in/i.test(name) || type === 'clinic' && /hospital|medical center|evergreenhealth/i.test(name) && !/animal|pet/i.test(name) ? [0, 24] : TYPES[type].hours);
export function isOpen([a, b], minute) { const h = hourOf(minute); return b - a >= 24 || h >= a && h < b || h + 24 < b; }
/** Minutes until the doors lock, or Infinity. */
export const closesIn = ([a, b], minute) => { if (b - a >= 24) return Infinity; const h = hourOf(minute), at = h + 24 < b ? h + 24 : h; return (b - at) * HOUR; };
export const hourText = (h) => { h = ((h % 24) + 24) % 24; return h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h > 12 ? h - 12 : h} ${h < 12 ? 'AM' : 'PM'}`; };

/** Footprint and height of everything that stands on the floor: [width, depth, top]. `l` is a length given with the thing. */
export const SIZE = {
  counter: (o) => [o.l, 0.72, 1.06], backbar: (o) => [o.l, 0.6, 1.0], table2: [0.72, 0.72, 0.75], table4: [1.25, 0.8, 0.75], high: [0.65, 0.65, 1.05], chair: [0.42, 0.42, 0.86], stool: [0.34, 0.34, 0.76], bench: [1.25, 0.6, 1.1], sofa: [1.95, 0.86, 0.8], armchair: [0.86, 0.86, 0.8], low: [1.05, 0.58, 0.4], plant: [0.42, 0.42, 1.5], bin: [0.5, 0.45, 1.05], ledge: (o) => [o.l, 0.38, 1.05],
  shelf: (o) => [o.l, 0.9, 1.55], wall: (o) => [o.l, 0.45, 2.1], fridge: (o) => [o.l, 0.72, 2.05], produce: [1.9, 1.05, 0.95], till: [0.75, 2.1, 0.98], rack: [1.4, 0.55, 1.4], display: [1.4, 0.85, 0.85], books: (o) => [o.l, 0.62, 2.15], desk: [1.4, 0.72, 0.75], study: [1.8, 0.95, 0.75], seat: [0.5, 0.5, 0.95], waiting: [1.7, 0.55, 0.85],
  bed: [1.6, 2.05, 0.6], night: [0.45, 0.42, 0.55], wardrobe: [1.3, 0.6, 2.1], shower: [1.05, 1.05, 2.1], toilet: [0.45, 0.7, 0.8], basin: [0.7, 0.5, 0.88], kitchen: (o) => [o.l, 0.64, 0.95], pod: [1.0, 2.1, 1.15], treadmill: [0.8, 1.85, 1.35], weights: [1.9, 0.5, 1.05], press: [0.6, 1.35, 0.55], lockers: (o) => [o.l, 0.45, 1.9], exam: [0.75, 1.9, 0.85], glass: (o) => [o.l, 0.08, 2.3], pew: (o) => [o.l, 0.6, 0.92], lectern: [0.6, 0.45, 1.2],
  lift: [2.1, 4.4, 1.4], chest: [0.95, 0.5, 1.1], tires: [0.72, 0.72, 1.05], pallets: (o) => [o.l, 1.05, 3.2], crate: [1.1, 1.1, 0.95], pool: [1.45, 2.55, 0.86], atm: [0.72, 0.6, 1.55], rope: (o) => [o.l, 0.12, 0.95], vending: [1.0, 0.82, 1.86], cooler: [0.34, 0.34, 1.15], podium: [0.6, 0.5, 1.1], styling: [0.66, 0.78, 1.05], partition: (o) => [o.l, 0.12, 9], lamp: [0.32, 0.32, 1.6], fireplace: [2, 0.45, 9],
  bunk: [0.95, 2.05, 1.75], bars: (o) => [o.l, 0.08, 2.6], washer: [0.72, 0.7, 0.98], trolley: [0.75, 1.2, 0.95],
};
export const sizeOf = (i) => { const s = SIZE[i.t]; return typeof s === 'function' ? s(i) : s; };
/** Seat height and how far the hips sit from the middle of the thing. */
const SEAT = { chair: 0.46, seat: 0.48, stool: 0.75, bench: 0.46, sofa: 0.43, armchair: 0.43, waiting: 0.45, styling: 0.55, pew: 0.45 };

class Room {
  constructor(type, name, W, D, H, r) { Object.assign(this, { type, name, W, D, H, r, items: [], spots: [], seats: [], staff: [], roam: [], glass: [], door: 0 }); }
  put(t, x, z, h = 0, o = {}) { const i = { t, x, z, h, ...o }; this.items.push(i); return i; }
  spot(kind, x, z, h = PI, o = {}) { const s = { kind, x, z, h, ...o }; this.spots.push(s); return s; }
  /** Somebody who works here: where they stand and look, and whether their hands are busy. */
  worker(x, z, h = 0, o = {}) { this.staff.push({ x, z, h, ...o }); }
  sit(t, x, z, h, o = {}) { if (o.item !== false) this.put(t, x, z, h, o); const s = { x, z, h, y: SEAT[t], table: null, ...o.seat }; this.seats.push(s); return s; }
  /** A table with chairs round it. Seats know where a plate goes. */
  table(t, x, z, n, turn = 0) {
    const i = this.put(t, x, z, turn, { food: true }), [w, d] = SIZE[t], c = Math.cos(turn), s = Math.sin(turn), at = (a, b) => [x + a * c + b * s, z - a * s + b * c], kind = t === 'high' ? 'stool' : 'chair', gap = 0.3, top = SIZE[t][2]; const spots = n === 2 ? [[0, d / 2 + gap, PI], [0, -d / 2 - gap, 0]] : n === 4 ? [[-w / 4, d / 2 + gap, PI], [w / 4, d / 2 + gap, PI], [-w / 4, -d / 2 - gap, 0], [w / 4, -d / 2 - gap, 0]] : [[0, d / 2 + gap, PI]];
    for (const [a, b, h] of spots) { const [X, Z] = at(a, b), [px, pz] = at(a, b - Math.sign(b) * (gap + Math.min(0.2, d / 3))); this.sit(kind, X, Z, h + turn, { seat: { table: { x: px, z: pz, y: top }, set: i } }); }
  }
  /** Two benches with a table between them, along z. */
  booth(x, z) { const i = this.put('table4', x, z, 0, { food: true }); for (const k of [1, -1]) { this.put('bench', x, z + k * 0.78, k > 0 ? PI : 0); for (const a of [-0.31, 0.31]) this.sit('bench', x + a, z + k * 0.72, k > 0 ? PI : 0, { item: false, seat: { table: { x: x + a, z: z + k * 0.2, y: 0.75 }, set: i, soft: true } }); } }
  couch(x, z, h, bed) { this.put('sofa', x, z, h); const c = Math.cos(h), s = Math.sin(h); for (const a of [-0.45, 0.45]) this.sit('sofa', x + a * c, z - a * s, h, { item: false, seat: { soft: true } }); if (bed) this.spot('bed', x + s * 0.85 + c * 1.05, z + c * 0.85 - s * 1.05, h + PI, { lie: [x, z, h + PI / 2, 0.5], ...bed }); }
  /** Counter, back bar, people behind it, and where to order, pick up and ask for work. */
  service(x, len, { style = 'cafe', staff = 2, z = -this.D + 2.05, pick = true } = {}) {
    this.put('counter', x, z, 0, { l: len, style }); this.put('backbar', x, -this.D + 0.36, 0, { l: len, style }); const a = x - len / 2, tx = a + len * 0.3; this.register = [tx, z]; this.spot('order', tx, z + 0.85, PI); if (pick) this.spot('pickup', a + len * 0.72, z + 0.85, PI, { on: [a + len * 0.72, z, 1.06] }); this.spot('work', x + len / 2 - 0.35, z + 0.85, PI); this.worker(tx, z - 0.72, 0, { role: 'till' }); if (staff > 1) this.worker(a + len * 0.72, z - 0.85, PI, { role: 'make' }); if (staff > 2) this.worker(x + len / 2 - 0.5, z - 0.8, PI, { role: 'make' }); this.roam.push([tx, z + 0.85]);
  }
  /** Tables on a grid inside a rectangle, never on the way in from the door. */
  tables(x0, x1, z0, z1, kinds) {
    const nx = Math.max(1, Math.floor((x1 - x0) / 2.25)), nz = Math.max(1, Math.floor((z1 - z0) / 2.35)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + dx * (i + 0.5), z = z0 + dz * (j + 0.5); if (Math.abs(x - this.door) < 1.5 && z > -2.6) continue; const k = kinds[Math.floor(this.r() * kinds.length)]; if (k === 2) this.table('table2', x, z, 2); else if (k === 4) this.table('table4', x, z, 4); else if (k === 'high') this.table('high', x, z, 2); }
  }
  plants(...l) { for (const [x, z] of l) this.put('plant', x, z, this.r() * 6, { kind: Math.floor(this.r() * 3) }); }
  /** Pictures and screens on a wall: side 'l', 'r' or 'b'. */
  hang(t, side, u, y = 1.65, o = {}) { const [x, z, h] = side === 'l' ? [-this.W / 2 + 0.03, u, PI / 2] : side === 'r' ? [this.W / 2 - 0.03, u, -PI / 2] : [u, -this.D + 0.03, 0]; this.put(t, x, z, h, { y, flat: true, ...o }); }
  art(...l) { for (const [s, u] of l) this.hang('art', s, u, 1.62, { n: Math.floor(this.r() * 12), w: 0.7 + this.r() * 0.5 }); }
}

const LAY = {
  cafe(R) {
    const { W, D } = R; R.door = W / 2 - 2.2; R.glass = [[-W / 2 + 0.4, R.door - 1.1], [R.door + 1.1, W / 2 - 0.4]]; R.service(-0.9, W - 3.6, { style: 'cafe' }); R.hang('menu', 'b', -0.9, 2.73, { w: 3.6 });
    const l = R.door - 1.6 + W / 2 - 0.7; R.put('ledge', -W / 2 + 0.5 + l / 2, -0.32, PI, { l }); for (let i = 0; i < Math.floor(l / 0.85); i++) { const x = -W / 2 + 0.95 + i * 0.85; R.sit('stool', x, -0.82, 0, { seat: { table: { x, z: -0.36, y: 1.05 } } }); }
    R.couch(W / 2 - 0.62, -D + 3.4, -PI / 2); R.put('low', W / 2 - 1.75, -D + 3.4, PI / 2); R.put('armchair', W / 2 - 1.8, -D + 4.75, PI); R.seats.push({ x: W / 2 - 1.8, z: -D + 4.75, h: PI, y: SEAT.armchair, table: null, soft: true }); R.tables(-W / 2 + 0.3, W / 2 - 3.2, -D + 3.4, -1.5, [2, 2, 4]); R.plants([W / 2 - 0.45, -D + 5.6], [-W / 2 + 0.4, -D + 3.1]); R.put('bin', W / 2 - 0.45, -1.5, -PI / 2); R.art(['l', -D / 2], ['r', -D + 3.4]); R.lamps = 'pendant';
  },
  fast(R) {
    const { W, D } = R; R.door = -W / 2 + 2.2; R.glass = [[-W / 2 + 0.4, R.door - 1.1], [R.door + 1.1, W / 2 - 0.4]]; R.service(0.6, W - 2.4, { style: 'fast', staff: 3 }); R.put('menu', 0.6, -R.D + 0.8, 0, { y: 2.6, flat: true, w: 5, lit: true });
    for (let z = -D + 4.4; z < -1.6; z += 2.45) R.booth(W / 2 - 0.85, z); for (let z = -D + 4.4; z < -3; z += 2.45) R.booth(-W / 2 + 0.85, z); R.tables(-W / 2 + 2.2, W / 2 - 2.0, -D + 3.8, -0.8, [4, 2, 4]); R.put('bin', -W / 2 + 0.4, -D + 2.9, PI / 2); R.art(['l', -D / 2], ['r', -D / 2 - 1]); R.lamps = 'panel';
  },
  diner(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.5, -1.2], [1.2, W / 2 - 0.5]]; R.waiter = true; R.put('podium', 1.5, -2, 0); R.worker(1.5, -2.6, 0, { role: 'host' }); R.spot('work', 1.5, -1.25, PI);
    const len = W * 0.45; R.put('counter', -W / 2 + len / 2 + 0.2, -D + 2.05, 0, { l: len, style: 'bar' }); R.put('backbar', -W / 2 + len / 2 + 0.2, -D + 0.36, 0, { l: len, style: 'bar' }); R.worker(-W / 2 + len / 2, -D + 1.25, 0, { role: 'bar' }); for (let x = -W / 2 + 0.7; x < -W / 2 + len; x += 0.8) R.sit('stool', x, -D + 2.72, PI, { seat: { table: { x, z: -D + 2.2, y: 1.06 } } });
    R.put('partition', W / 2 - 2.2, -D + 1.6, 0, { l: 4.4 }); R.kitchen = [W / 2 - 4.9, -D + 0.8]; R.hang('hatch', 'b', 0.6, 1.4); for (let z = -D + 3.3; z < -2; z += 2.45) R.booth(W / 2 - 0.85, z); for (let z = -D + 5; z < -2; z += 2.45) R.booth(-W / 2 + 0.85, z); R.tables(-W / 2 + 2.1, W / 2 - 2.1, -D + 3.9, -2.9, [4, 2]); R.plants([-W / 2 + 0.45, -0.5], [W / 2 - 0.45, -0.5]); R.art(['l', -D / 2], ['r', -D / 2], ['r', -D + 3], ['l', -D + 4.4]); R.worker(W / 2 - 4.3, -D + 2.8, 0, { role: 'waiter' }); R.lamps = 'pendant';
  },
  bar(R) {
    const { W, D } = R; R.door = W / 2 - 2; R.glass = [[-W / 2 + 0.8, R.door - 1.2]]; R.waiter = true; const len = W - 3; R.put('counter', -W / 2 + len / 2 + 0.2, -D + 2.05, 0, { l: len, style: 'bar' }); R.put('backbar', -W / 2 + len / 2 + 0.2, -D + 0.36, 0, { l: len, style: 'bar' }); R.worker(-W / 2 + len * 0.35, -D + 1.25, 0, { role: 'bar' }); R.worker(-W / 2 + len * 0.75, -D + 1.2, PI, { role: 'make' }); R.kitchen = [-W / 2 + len * 0.5, -D + 1.25]; R.spot('work', W / 2 - 1.6, -D + 2.4, -PI / 2);
    for (let x = -W / 2 + 0.7; x < -W / 2 + len - 0.2; x += 0.8) R.sit('stool', x, -D + 2.72, PI, { seat: { table: { x, z: -D + 2.2, y: 1.06 } } }); R.put('pool', -W / 2 + 2.2, -2.6, PI / 2); R.tables(-W / 2 + 4.2, W / 2 - 0.4, -D + 4, -2.2, ['high', 'high', 2]); R.hang('screen', 'l', -D / 2, 2.05, { w: 1.5 }); R.hang('dart', 'r', -D + 3.4, 1.73); R.art(['r', -D / 2 + 0.4], ['l', -1.3]); R.lamps = 'pendant'; R.dim = 0.72;
  },
  market(R) {
    const { W, D } = R; R.door = -W / 2 + 2.4; R.glass = [[-W / 2 + 0.4, R.door - 1.1], [R.door + 1.1, W / 2 - 0.4]]; R.put('fridge', 0, -D + 0.38, 0, { l: W - 1.2 }); R.put('fridge', W / 2 - 0.38, -D / 2 - 1.2, -PI / 2, { l: D - 6 });
    const n = Math.floor((W - 5.4) / 2.5); for (let i = 0; i < n; i++) { const x = -W / 2 + 3.5 + i * 2.5; R.put('shelf', x, -D / 2 - 1.2, PI / 2, { l: D - 6.6, kind: i % 4 }); R.roam.push([x + 1.25, -D / 2 - 0.4], [x + 1.25, -D + 2.6]); } for (const z of [-3.6, -5.6, -7.6]) R.put('produce', -W / 2 + 0.6, z, PI / 2, { wood: /depot|hardware|lumber|mclendon|tools?\b/i.test(R.name),  kind: Math.round(-z) % 3 }); R.roam.push([-W / 2 + 2, -5]); R.spot('browse', -W / 2 + 1.75, -5.6, -PI / 2);
    for (let i = 0; i < 2; i++) { const x = -0.2 + i * 2.6; R.put('till', x, -2.1, 0); R.worker(x + 0.85, -2.3, -PI / 2, { role: 'till' }); } R.spot('order', -1.05, -2.1, PI / 2); R.register = [-0.2, -2.1]; R.spot('work', 1.15, -3.55, 0); R.spot('pickup', -1.05, -1.35, PI / 2, { on: [-0.2, -1.5, 0.98] }); R.put('atm', W / 2 - 0.5, -1.2, -PI / 2); R.hang('sign', 'b', 0, 2.6, { text: R.name, w: 3.4 }); R.ledge = true; R.table('table2', W / 2 - 1.6, -2.9, 2); R.lamps = 'panel';
  },
  shop(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.4, -1.1], [1.1, W / 2 - 0.4]]; const k = Math.floor(R.r() * 3), clothes = /sport|ross|kohl|cloth|wear|boutique|fashion|bridal|thrift|value village|goodwill|oshkosh|carter|shoe|outfit|tj maxx|marshalls/i.test(R.name) || k === 0; R.put('wall', -W / 2 + 0.24, -D / 2 - 0.6, PI / 2, { l: D - 3, kind: k }); R.put('wall', W / 2 - 0.24, -D / 2 - 0.6, -PI / 2, { l: D - 3, kind: (k + 1) % 3 });
    for (const x of [-W / 4 + 0.1, W / 4 - 0.1]) for (let z = -2.6; z > -D + 3.4; z -= 2.1) { R.put(clothes ? 'rack' : 'display', x, z, 0, { kind: Math.floor(R.r() * 4) }); R.roam.push([x, z - 1.05]); } R.put('counter', 0, -D + 1.6, 0, { l: 2.6, style: 'shop' }); R.worker(-0.5, -D + 0.85, 0, { role: 'till' }); R.spot('work', 0.7, -D + 2.4, PI); R.spot('browse', -0.6, -D + 2.4, PI); R.hang('sign', 'b', 0, 2.45, { text: R.name, w: 2.8 }); R.plants([W / 2 - 0.5, -0.6]); R.lamps = 'track';
  },
  salon(R) {
    const { W, D } = R; R.door = W / 2 - 1.8; R.glass = [[-W / 2 + 0.4, R.door - 1.1]]; for (let i = 0, z = -2; z > -D + 1.2; z -= 1.75, i++) { R.hang('mirror', 'l', z, 1.5); R.put('styling', -W / 2 + 1.15, z, -PI / 2); R.seats.push({ x: -W / 2 + 1.15, z, h: -PI / 2, y: SEAT.styling, table: null }); if (i < 3) R.worker(-W / 2 + 1.95, z, -PI / 2, { role: 'make' }); } R.put('counter', W / 2 - 1.5, -D / 2 - 0.4, 0, { l: 2.2, style: 'shop' }); R.worker(W / 2 - 1.5, -D / 2 - 1.15, 0, { role: 'till' }); R.spot('work', W / 2 - 1.5, -D / 2 + 0.45, PI); R.put('waiting', W / 2 - 0.4, -1.6 - 1.2, -PI / 2); R.wait(W / 2 - 0.4, -2.8, -PI / 2); R.put('wall', W / 2 - 1.8, -D + 0.24, 0, { l: 3, kind: 1 }); R.plants([-W / 2 + 0.4, -0.5], [W / 2 - 0.4, -D + 1.2]); R.lamps = 'track';
  },
  bank(R) {
    const { W, D } = R, post = /post|mail|ups|fedex/i.test(R.name); R.door = 0; R.glass = [[-W / 2 + 0.5, -1.2], [1.2, W / 2 - 0.5]]; R.put('counter', -0.8, -D + 2.05, 0, { l: W - 3, style: post ? 'post' : 'bank' }); R.put('backbar', -0.8, -D + 0.36, 0, { l: W - 3, style: post ? 'post' : 'office' }); for (const x of [-W / 2 + 1.8, -0.4, W / 2 - 3.2]) R.worker(x, -D + 1.3, 0, { role: 'till' }); R.spot('browse', -0.4, -D + 2.9, PI); R.spot('work', W / 2 - 3.2, -D + 2.9, PI); for (const z of [-D + 4, -D + 5]) R.put('rope', -1.8, z, 0, { l: 3.2 });
    for (let i = 0; i < 2; i++) R.put('atm', -W / 2 + 0.45, -1.7 - i * 1.1, PI / 2); R.put('desk', W / 2 - 1.4, -D / 2 + 0.4, 0, { kind: 1 }); R.worker(W / 2 - 1.4, -D / 2 - 0.35, 0, { role: 'desk', sit: 0.48 }); R.put('seat', W / 2 - 1.4, -D / 2 - 0.35, 0); R.sit('chair', W / 2 - 1.4, -D / 2 + 1.1, PI); R.plants([W / 2 - 0.5, -0.6], [-W / 2 + 0.5, -D + 3.2]); R.hang('sign', 'b', -0.8, 2.5, { text: R.name, w: 3.4 }); R.art(['r', -D / 2]); R.lamps = 'panel';
  },
  office(R) {
    const { W, D } = R; R.door = -W / 2 + 2.4; R.glass = [[-W / 2 + 0.5, R.door - 1.2], [R.door + 1.2, W / 2 - 0.5]]; R.put('counter', -W / 2 + 2, -3.4, 0, { l: 2.4, style: 'desk' }); R.worker(-W / 2 + 2, -4.2, 0, { role: 'desk' }); R.spot('work', -W / 2 + 2.6, -2.55, PI); R.spot('browse', -W / 2 + 1.5, -2.55, PI); R.put('waiting', -W / 2 + 4.6, -0.45, PI); R.wait(-W / 2 + 4.6, -0.45, PI); R.hang('sign', 'l', -3.4, 2.3, { text: R.name, w: 2.2 });
    let busy = 0; for (let x = -W / 2 + 5.3; x < W / 2 - 1; x += 2.3) for (let z = -3.6; z > -D + 1.2; z -= 2.3) { R.put('desk', x, z, 0, { kind: 0 }); R.put('seat', x, z - 0.72, 0); if (R.r() < 0.6 && busy++ < 5) R.worker(x, z - 0.72, 0, { role: 'desk', sit: 0.48 }); else R.seats.push({ x, z: z - 0.72, h: 0, y: SEAT.seat, table: { x, z: z - 0.05, y: 0.75 } }); } R.put('cooler', -W / 2 + 0.35, -5.4, PI / 2); R.table('study', -W / 2 + 2.1, -D + 2, 4); R.hang('board', 'b', -W / 2 + 2.1, 1.5, { w: 2.2 }); R.plants([W / 2 - 0.5, -0.6], [-W / 2 + 0.45, -D + 0.5]); R.lamps = 'panel';
  },
  clinic(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.6, -1.2], [1.2, W / 2 - 0.6]]; R.put('counter', -W / 2 + 2.2, -4, 0, { l: 3, style: 'desk' }); R.worker(-W / 2 + 1.6, -4.8, 0, { role: 'desk' }); R.spot('browse', -W / 2 + 1.6, -3.15, PI); R.spot('work', -W / 2 + 2.9, -3.15, PI); for (const z of [-1.7, -3.6]) { R.put('waiting', W / 2 - 0.4, z, -PI / 2); R.wait(W / 2 - 0.4, z, -PI / 2); } R.put('waiting', -W / 2 + 0.4, -1.6, PI / 2); R.wait(-W / 2 + 0.4, -1.6, PI / 2);
    R.put('partition', W / 2 - 1.9, -5.4, 0, { l: 3.8 }); R.put('partition', -W / 2 + 1.9, -5.9, 0, { l: 3.8 }); for (const x of [W / 2 - 1.1, -W / 2 + 1.1]) { R.put('exam', x, -D + 1.7, 0); R.put('basin', x > 0 ? x - 1.8 : x + 1.8, -D + 0.3, 0); } R.worker(W / 2 - 2.1, -D + 1.7, PI / 2, { role: 'make' }); R.put('cooler', 1.8, -5.1, 0); R.plants([W / 2 - 0.5, -0.5]); R.hang('sign', 'b', 0, 2.3, { text: R.name, w: 2.8 }); R.art(['l', -D + 2], ['r', -D + 2.6], ['l', -2.6]); R.lamps = 'panel';
  },
  campus(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.4, -1.3], [1.3, W / 2 - 0.4]]; R.put('counter', 0, -D + 3.1, 0, { l: 3, style: 'desk' }); R.worker(-0.6, -D + 2.3, 0, { role: 'desk' }); R.spot('desk', -0.6, -D + 3.95, PI); R.spot('work', 0.8, -D + 3.95, PI); R.hang('sign', 'b', 0, 2.5, { text: R.name, w: 3.6 });
    const cot = { text: 'Lie down on the couch' }; R.couch(-W / 2 + 0.6, -2.4, PI / 2, cot); R.couch(-W / 2 + 0.6, -4.9, PI / 2, cot); R.put('low', -W / 2 + 1.75, -2.4, PI / 2); R.put('armchair', -W / 2 + 3, -2.4, -PI / 2); R.seats.push({ x: -W / 2 + 3, z: -2.4, h: -PI / 2, y: SEAT.armchair, table: null, soft: true }); if (R.pods) for (const z of [-D + 1.5, -D + 4]) { R.put('pod', -W / 2 + 1.3, z, PI / 2); R.spot('bed', -W / 2 + 2.75, z, -PI / 2, { text: 'Use the nap pod', lie: [-W / 2 + 1.3, z, PI / 2, 0.55], pod: true }); }
    R.put('partition', W / 2 - 4.5, -3.5, PI / 2, { l: 5, low: true, glass: true }); R.hang('board', 'r', -3.4, 1.5, { w: 3.2 }); for (const x of [W / 2 - 1.75, W / 2 - 3.25]) for (const z of [-1.5, -3.2, -4.9]) R.table('table2', x, z, 1, -PI / 2); for (const x of [W / 2 - 1.5, W / 2 - 4]) R.table('study', x, -D + 1.7 + (x > W / 2 - 2 ? 0 : 0.1), 4); R.put('vending', -W / 2 + (R.pods ? 4.2 : 1.2), -D + 0.45, 0); R.spot('vend', -W / 2 + (R.pods ? 4.2 : 1.2), -D + 1.35, PI); R.plants([-W / 2 + 0.45, -0.6], [-2.4, -D + 0.5]); R.hang('board', 'l', -D / 2 - 1.6, 1.55, { w: 1.6, cork: true }); R.roam.push([-1.4, -2.4], [1.6, -5.8], [-2.6, -D / 2 - 2]); R.lamps = 'panel';
  },
  school(R) {
    const { W, D } = R; R.door = -W / 2 + 2.4; R.glass = [[R.door + 1.4, W / 2 - 0.5]]; R.put('lockers', -W / 2 + 0.24, -D / 2 - 0.6, PI / 2, { l: D - 3.4 }); R.put('partition', -W / 2 + 4.4, -D / 2 - 1.2, PI / 2, { l: D - 2.6, low: true, glass: true }); const x0 = -W / 2 + 5.8; for (let x = x0; x < W / 2 - 1.8; x += 1.7) for (let z = -2.6; z > -D + 2.6; z -= 1.75) R.table('table2', x, z, 1, PI); R.hang('board', 'b', (x0 + W / 2 - 0.8) / 2, 1.5, { w: 3.6 }); R.put('desk', W / 2 - 1.6, -D + 1.3, 0, { kind: 1 }); R.worker(W / 2 - 2.8, -D + 1.2, 0, { role: 'make' }); R.put('vending', -W / 2 + 2.6, -D + 0.45, 0); R.spot('vend', -W / 2 + 2.6, -D + 1.35, PI); R.spot('work', -W / 2 + 3.5, -D + 1.5, PI / 2); R.hang('board', 'l', -1.2, 1.55, { w: 1.2, cork: true }); R.roam.push([-W / 2 + 2, -D / 2], [-W / 2 + 2.6, -D + 2.4]); R.lamps = 'panel';
  },
  library(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.5, -1.3], [1.3, W / 2 - 0.5]]; for (let i = 0, x = W / 2 - 1.2; i < 3; i++, x -= 1.9) { R.put('books', x, -D / 2 - 1.9, PI / 2, { l: D - 6.2 }); R.roam.push([x - 0.95, -D / 2 - 1.5]); } R.put('books', -W / 2 + 0.34, -D + 3.4, PI / 2, { l: 5 }); const cot = { text: 'Lie down on the couch' }; R.couch(-W / 2 + 0.62, -2.1, PI / 2, cot); R.couch(-W / 2 + 0.62, -4.7, PI / 2, cot); R.put('low', -W / 2 + 1.8, -2.1, PI / 2); R.put('lamp', -W / 2 + 0.35, -3.4, 0);
    R.put('counter', 2.9, -2.6, 0, { l: 2.6, style: 'desk' }); R.worker(2.6, -3.4, 0, { role: 'desk' }); R.spot('work', 3.5, -1.8, PI); R.spot('browse', 2.4, -1.8, PI); for (const z of [-D + 1.7, -D + 4.1]) R.table('study', -W / 2 + 2.9, z, 4, 0); if (W > 12) R.table('study', -0.6, -D + 1.7, 4); R.plants([W / 2 - 0.5, -0.5], [-W / 2 + 0.45, -0.5]); R.hang('sign', 'b', 0, 2.55, { text: R.name, w: 3 }); R.lamps = 'panel';
  },
  gym(R) {
    const { W, D } = R; R.door = W / 2 - 2.2; R.glass = [[-W / 2 + 0.4, R.door - 1.2]]; for (let x = -W / 2 + 1; x < R.door - 2; x += 1.35) { R.put('treadmill', x, -1.7, 0); if (R.r() < 0.45) R.worker(x, -1.95, 0, { role: 'run', y: 0.16 }); } R.put('counter', W / 2 - 1.5, -4.3, 0, { l: 2.4, style: 'desk' }); R.worker(W / 2 - 1.5, -5.1, 0, { role: 'desk' }); R.spot('browse', W / 2 - 1.9, -3.45, PI); R.spot('work', W / 2 - 1, -3.45, PI); R.put('weights', -W / 2 + 0.3, -5, PI / 2); R.put('weights', -W / 2 + 0.3, -7.1, PI / 2); for (const x of [-W / 2 + 2.4, -W / 2 + 4.4]) { R.put('press', x, -5.6, 0); R.roam.push([x + 0.95, -5.6]); } R.hang('mirror', 'l', -6, 1.5, { w: 4.2 });
    const n = 3; for (let i = 0; i < n; i++) { const x = W / 2 - 0.65 - i * 1.12; R.put('shower', x, -D + 0.6, 0); } R.spot('wash', W / 2 - 1.2, -D + 1.75, PI); R.put('lockers', -W / 2 + 2.2, -D + 0.24, 0, { l: 3.6 }); R.put('waiting', -W / 2 + 2.2, -D + 1.7, PI); R.lamps = 'panel';
  },
  hotel(R) {
    const { W, D } = R; R.door = 0; R.glass = [[-W / 2 + 0.5, -1.4], [1.4, W / 2 - 0.5]]; R.put('counter', 0, -D + 2, 0, { l: 4, style: 'hotel' }); R.worker(-0.8, -D + 1.2, 0, { role: 'desk' }); R.worker(1, -D + 1.2, 0, { role: 'desk' }); R.spot('checkin', -0.8, -D + 2.85, PI); R.spot('work', 1, -D + 2.85, PI); R.hang('sign', 'b', 0, 2.5, { text: R.name, w: 3.6 }); R.put('fireplace', -W / 2 + 0.22, -4, PI / 2); R.couch(-W / 2 + 2.9, -2.35, PI); R.couch(-W / 2 + 2.9, -5.65, 0); R.put('low', -W / 2 + 2.9, -4, 0); R.put('armchair', -W / 2 + 4.9, -4, -PI / 2); R.seats.push({ x: -W / 2 + 4.9, z: -4, h: -PI / 2, y: SEAT.armchair, table: null, soft: true });
    for (const [x, z] of [[W / 2 - 1.4, -2], [W / 2 - 3.6, -2.6], [W / 2 - 1.4, -4.6], [W / 2 - 3.6, -5.2]]) R.table('table2', x, z, 2); R.put('partition', W / 2 - 1.6, -D + 1.9, PI / 2, { l: 3.8 }); R.hang('elevator', 'b', W / 2 - 0.8, 0); R.plants([-W / 2 + 0.5, -0.6], [W / 2 - 0.5, -0.6], [-2.8, -D + 0.6]); R.put('lamp', -W / 2 + 0.5, -1.6, 0); R.art(['l', -7], ['r', -4]); R.lamps = 'pendant';
  },
  room(R) {
    const { W, D } = R; R.door = W / 2 - 1; R.door0 = 'inner'; R.view = 'b'; R.glass = []; R.put('bed', -W / 2 + 1.05, -D / 2 - 0.4, PI / 2); R.spot('bed', -W / 2 + 2.6, -D / 2 - 0.4, -PI / 2, { text: 'Go to bed', lie: [-W / 2 + 1.05, -D / 2 - 0.4, PI / 2, 0.62] }); R.put('night', -W / 2 + 0.3, -D / 2 + 0.75, PI / 2); R.put('night', -W / 2 + 0.3, -D / 2 - 1.55, PI / 2); R.put('desk', W / 2 - 0.45, -D / 2 - 0.5, -PI / 2, { kind: 1 }); R.put('seat', W / 2 - 1.15, -D / 2 - 0.5, PI / 2); R.seats.push({ x: W / 2 - 1.15, z: -D / 2 - 0.5, h: PI / 2, y: SEAT.seat, table: { x: W / 2 - 0.5, z: -D / 2 - 0.5, y: 0.75 } }); R.hang('screen', 'r', -D / 2 + 0.9, 1.45, { w: 1.2 }); R.put('partition', -W / 2 + 1.9, -2.05, 0, { l: 3.8, h: 0 }); R.put('partition', -W / 2 + 3.75, -1.8 / 2 + 0.35, PI / 2, { l: 1.1 }); R.put('shower', -W / 2 + 0.6, -0.65, PI / 2); R.put('toilet', -W / 2 + 1.75, -0.45, PI); R.put('basin', -W / 2 + 2.75, -0.32, PI); R.spot('wash', -W / 2 + 2, -1.45, -PI / 2); R.put('armchair', W / 2 - 0.7, -D + 0.75, -0.6); R.seats.push({ x: W / 2 - 0.7, z: -D + 0.75, h: -0.6, y: SEAT.armchair, table: null, soft: true }); R.art(['l', -D / 2 - 0.4]); R.lamps = 'warm';
  },
  home(R) {
    const { W, D } = R; R.door = W / 2 - 1.2; R.door0 = 'inner'; R.view = 'b'; R.put('kitchen', W / 2 - 0.34, -4, -PI / 2, { l: 3.4 }); R.spot('cook', W / 2 - 1.05, -4, PI / 2); R.table('table2', W / 2 - 2.7, -4.6, 2); R.couch(0.3, -D + 3.2, PI); R.put('low', 0.3, -D + 2.05, 0); R.put('fireplace', 0.3, -D + 0.25, 0, { tv: true }); R.spot('tv', 0.3, -D + 3.95, PI, { hide: true }); R.put('partition', -1.8, -D / 2 + 0.2, PI / 2, { l: D - 5 }); const bx = -W / 2; R.put('bed', bx + 1.06, -D + 2.6, PI / 2); R.spot('bed', bx + 2.6, -D + 2.6, -PI / 2, { text: 'Go to bed', lie: [bx + 1.06, -D + 2.6, PI / 2, 0.62] }); R.put('night', bx + 0.3, -D + 3.75, PI / 2); R.put('wardrobe', bx + 0.32, -D / 2 + 0.9, PI / 2); R.spot('dress', bx + 1.25, -D / 2 + 0.9, -PI / 2); R.put('partition', bx + 1.5, -2.75, 0, { l: 3 }); R.put('shower', bx + 0.62, -0.65, PI / 2); R.put('toilet', bx + 1.75, -0.45, PI); R.put('basin', bx + 0.35, -1.85, PI / 2); R.spot('wash', bx + 1.6, -1.45, -PI / 2); R.plants([W / 2 - 0.45, -D + 0.5]); R.put('lamp', 1.9, -D + 3.2, 0); R.art(['l', -D + 2.6], ['r', -D + 2.2], ['r', -1.3]); R.lamps = 'warm';
  },
  /** One hall: three cells on one side, tables in the middle, the kitchen and the laundry on the other. The way out is a steel gate. */
  jail(R) {
    const { W, D } = R, L = -W / 2, r = W / 2; R.door = 0; R.glass = []; R.put('gate', 0, -0.13, PI); R.worker(1.75, -0.75, PI, { role: 'guard' }); R.worker(0.5, -D + 0.6, 0, { role: 'guard' });
    for (let i = 0; i < 3; i++) { const z = -1.5 - i * 2.5; R.put('partition', L + 1.4, z, 0, { l: 2.8, h: 0 }); R.put('bunk', L + 1.07, z - 0.58, PI / 2); R.put('toilet', L + 0.42, z - 2.1, PI / 2); R.put('bars', L + 2.9, z - 0.62, PI / 2, { l: 1.2 }); if (i === 1) R.spot('bed', L + 1.5, z - 1.55, 0, { text: 'Lie down on your bunk', lie: [L + 1.07, z - 0.58, PI / 2, 0.5] }); else R.roam.push([L + 1.7, z - 1.7]); } R.put('partition', L + 1.4, -9, 0, { l: 2.8, h: 0 });
    R.hang('phone', 'l', -0.75, 1.35); R.spot('phone', L + 0.75, -0.75, -PI / 2); R.put('weights', L + 0.32, -D + 1.5, PI / 2); R.put('press', L + 2.1, -D + 1.4, 0); R.spot('lift', L + 2.1, -D + 2.65, PI); R.put('books', L + 5.3, -D + 0.34, 0, { l: 2.6 }); R.spot('books', L + 5.3, -D + 1.3, PI);
    R.put('counter', r - 2.5, -D + 2.05, 0, { l: 3.6, style: 'desk' }); R.put('backbar', r - 2.5, -D + 0.36, 0, { l: 3.6, style: 'fast' }); R.worker(r - 3.2, -D + 1.3, 0, { role: 'make' }); R.spot('tray', r - 3.4, -D + 2.95, PI); R.spot('kitchen', r - 1.5, -D + 2.95, PI);
    for (const z of [-3.2, -4, -4.8]) R.put('washer', r - 0.4, z, -PI / 2); R.spot('laundry', r - 1.3, -4, PI / 2); R.put('trolley', r - 0.75, -1.4, 0); R.spot('trolley', r - 1.65, -1.4, PI / 2); for (const [x, z] of [[-2.2, -4.2], [-2.2, -7.4], [2.2, -5.2]]) R.table('table4', x, z, 4); R.put('table2', 2.2, -8.1, 0); R.sit('chair', 2.2, -8.8, 0); R.spot('cards', 2.2, -7.45, PI);
    R.hang('sign', 'b', 0.6, 2.75, { text: R.name, w: 4 }); R.hang('board', 'r', -7.2, 1.55, { w: 1.6, cork: true }); R.roam.push([0.2, -3], [0.2, -6.3], [-3.9, -9.6], [r - 2.4, -6.8]); R.lamps = 'panel';
  },
  workshop(R) {
    const { W, D } = R, bikes = /bike|bicycle/i.test(R.name); R.door = -W / 2 + 2; R.glass = [[-W / 2 + 0.4, R.door - 1], [R.door + 1, -W / 2 + 4.4]]; R.put('counter', -W / 2 + 2, -4.2, 0, { l: 2.8, style: 'shop' }); R.worker(-W / 2 + 1.6, -5, 0, { role: 'desk' }); R.spot('browse', -W / 2 + 1.5, -3.35, PI); R.spot('work', -W / 2 + 2.7, -3.35, PI); R.put('waiting', -W / 2 + 0.4, -1.7, PI / 2); R.wait(-W / 2 + 0.4, -1.7, PI / 2); R.put('partition', -W / 2 + 4.7, -2.4, PI / 2, { l: 4.8, low: true, glass: true });
    for (let x = -W / 2 + 7, i = 0; x < W / 2 - 2; x += 3.5, i++) { R.put('lift', x, -D / 2 + 0.2, 0, { n: i, bikes }); R.worker(x + 1.55, -D / 2 + 0.2, -PI / 2, { role: 'make' }); } for (let x = -W / 2 + 1; x < W / 2 - 1; x += 2.2) R.put('chest', x, -D + 0.3, 0); for (const [x, z] of [[W / 2 - 0.5, -1], [W / 2 - 0.5, -1.9], [W / 2 - 0.5, -D + 1.6]]) R.put('tires', x, z, 0); R.roller = [-W / 2 + 5.4, W / 2 - 0.6]; R.lamps = 'panel';
  },
  store(R) {
    const { W, D } = R, lab = /thermo|bristol|icos|cephid|biologics|genetics|philips|sonosite|research/i.test(R.name); if (lab) { R.lab = true; } R.door = -W / 2 + 2; R.glass = [[R.door + 1, -W / 2 + 4.6]]; R.put('counter', -W / 2 + 2.2, -3.8, 0, { l: 2.8, style: 'desk' }); R.worker(-W / 2 + 1.8, -4.6, 0, { role: 'desk' }); R.spot('browse', -W / 2 + 1.7, -2.95, PI); R.spot('work', -W / 2 + 3, -2.95, PI);
    if (lab) { for (const z of [-3, -5.6, -8.2]) if (z > -D + 1.4) { R.put('counter', W / 2 - 3.4, z, 0, { l: 4.6, style: 'lab' }); R.worker(W / 2 - 4.4, z - 0.75, 0, { role: 'make', coat: true }); } R.put('fridge', -W / 2 + 2.6, -D + 0.38, 0, { l: 4 }); } else { for (let x = -W / 2 + 6.4, i = 0; x < W / 2 - 0.6; x += 3, i++) { R.put('pallets', x, -D / 2 - 1, PI / 2, { l: D - 4.6, n: i }); R.roam.push([x + 1.5, -D / 2]); } for (const [x, z] of [[-W / 2 + 1, -D + 1], [-W / 2 + 2.4, -D + 1.1]]) R.put('crate', x, z, 0.1); } R.lamps = 'panel';
  },
  church(R) {
    const { W, D } = R; R.door = 0; R.glass = []; for (let z = -2.6; z > -D + 4; z -= 1.35) for (const k of [1, -1]) { const l = W / 2 - 1.7, x = k * (0.95 + l / 2); R.put('pew', x, z, PI, { l }); for (let a = -l / 2 + 0.4; a < l / 2 - 0.2; a += 0.95) R.seats.push({ x: x + a, z: z - 0.03, h: PI, y: SEAT.pew, table: null }); } R.put('lectern', 0, -D + 1.8, 0); R.worker(0.9, -D + 1.6, 0, { role: 'host' }); R.spot('browse', 0, -D + 2.8, PI); R.spot('work', 1.5, -D + 2.8, PI); R.plants([-W / 2 + 0.6, -D + 0.6], [W / 2 - 0.6, -D + 0.6]); R.hang('stained', 'b', 0, 2.2, { w: 1.6 }); for (const z of [-3, -5.4]) { R.hang('stained', 'l', z, 1.9, { w: 0.8 }); R.hang('stained', 'r', z, 1.9, { w: 0.8 }); } R.lamps = 'warm';
  },
};
Room.prototype.wait = function (x, z, h) { const c = Math.cos(h), s = Math.sin(h); for (const a of [-0.55, 0, 0.55]) this.seats.push({ x: x + a * c, z: z - a * s, h, y: SEAT.waiting, table: null }); };
/** Smallest and largest width and depth, and the height of the ceiling. */
const SPACE = { cafe: [10, 12.5, 9, 10.5, 3.2], fast: [11.5, 14, 10.5, 12.5, 3.1], diner: [13, 15.5, 11.5, 13.5, 3.2], bar: [12, 14, 10, 12, 3], market: [14, 19, 13, 17, 3.8], shop: [9, 12, 9.5, 12.5, 3.3], salon: [8.5, 10, 8.5, 10.5, 3], bank: [11, 13, 10, 11.5, 3.3], office: [13, 16, 10.5, 12.5, 3], clinic: [10.5, 12.5, 10.5, 11.5, 2.9], campus: [15, 17, 12, 13.5, 3.7], school: [14, 16.5, 11, 13, 3.2], library: [13.5, 16, 12.5, 14.5, 3.7], gym: [13, 15.5, 11.5, 13, 3.8], hotel: [14, 16, 11, 12.5, 3.6], room: [6.4, 6.4, 7.6, 7.6, 2.7], home: [9.6, 9.6, 9.6, 9.6, 2.8], workshop: [16, 20, 11, 12.5, 4.4], store: [15.5, 19, 11.5, 13.5, 4.6], church: [10, 13, 12.5, 15, 5], jail: [16, 17, 13, 13.5, 3.7] };

/** The plan of one place. `area` is the building's footprint in square metres; the same name and spot always give the same room. */
export function planOf(name, type, area = 200, salt = 0) {
  const seed = (seedOf(name) + salt) >>> 0, r = rnd32(seed), [w0, w1, d0, d1, H] = SPACE[type], k = Math.min(1, Math.max(0, (area - w0 * d0) / (w1 * d1 * 1.5))), R = new Room(type, name, w0 + (w1 - w0) * k, d0 + (d1 - d0) * k, H, r); R.seed = seed; R.pods = /^CC2/.test(name); LAY[type](R);
  // half of the rooms are the other way round
  if (r() < 0.5 && !['room', 'home', 'jail'].includes(type)) { const flip = (o) => { o.x = -o.x; o.h = -o.h; }; R.items.forEach(flip); R.staff.forEach(flip); R.spots.forEach((s) => { flip(s); if (s.on) s.on[0] = -s.on[0]; if (s.lie) { s.lie[0] = -s.lie[0]; s.lie[2] = -s.lie[2]; } }); R.seats.forEach((s) => { flip(s); if (s.table) s.table.x = -s.table.x; }); R.roam.forEach((q) => { q[0] = -q[0]; }); R.glass = R.glass.map(([a, b]) => [-b, -a]); if (R.roller) R.roller = [-R.roller[1], -R.roller[0]]; R.door = -R.door; if (R.register) R.register[0] = -R.register[0]; if (R.kitchen) R.kitchen[0] = -R.kitchen[0]; R.flipped = true; }
  R.exit = { x: R.door, z: -0.55 }; R.solids = R.items.filter((i) => SIZE[i.t]).map((i) => { const [w, d, top] = sizeOf(i); return { x: i.x, z: i.z, s: Math.sin(i.h), c: Math.cos(i.h), w: w / 2, d: d / 2, top }; }); return R;
}

/** The room as something to walk in: what walker.js and camera.js ask of the ground. */
export class Floor {
  constructor(R) { this.R = R; this.flat = true; const m = 9; this.w = { bounds: [-R.W / 2 - m, -R.D - m, R.W / 2 + m, m] }; this.decks = new Map(); this.solid = new Map(); this.grip = 1; }
  height() { return 0; } kind() { return 1; } onDeck() { return false; } ceiling() { return this.R.H; }
  /** [nx, nz, depth] out of a wall or a piece of furniture taller than y, or null. */
  hit(x, z, r, y = 0) {
    const { W, D } = this.R; let best = null, bd = 0; const see = (nx, nz, d) => { if (d > bd) { bd = d; best = [nx, nz, d]; } }; see(1, 0, r - (x + W / 2)); see(-1, 0, r - (W / 2 - x)); see(0, 1, r - (z + D)); see(0, -1, r + z);
    for (const q of this.R.solids) { if (q.top <= y) continue; const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) + Math.abs(dz) > q.w + q.d + r + 0.1) continue; const a = dx * q.c - dz * q.s, b = dx * q.s + dz * q.c, ca = Math.max(-q.w, Math.min(q.w, a)), cb = Math.max(-q.d, Math.min(q.d, b)); let na = a - ca, nb = b - cb, l = Math.hypot(na, nb); if (l >= r) continue; let d; if (l > 1e-6) { na /= l; nb /= l; d = r - l; } else { const pa = q.w - Math.abs(a), pb = q.d - Math.abs(b); if (pa < pb) { na = Math.sign(a) || 1; nb = 0; d = pa + r; } else { na = 0; nb = Math.sign(b) || 1; d = pb + r; } } see(na * q.c + nb * q.s, -na * q.s + nb * q.c, d); }
    return best;
  }
  /** Which cells of a fine grid a person fits on, for finding the way. */
  get grid() { if (this._g) return this._g; const { W, D } = this.R, S = 0.25, nx = Math.ceil(W / S), nz = Math.ceil(D / S), ok = new Uint8Array(nx * nz); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) ok[i * nz + j] = this.hit((i + 0.5) * S - W / 2, -(j + 0.5) * S, 0.27, 0) ? 0 : 1; return (this._g = { S, nx, nz, ok }); }
  cell(x, z) { const { S, nx, nz } = this.grid; return [Math.min(nx - 1, Math.max(0, Math.floor((x + this.R.W / 2) / S))), Math.min(nz - 1, Math.max(0, Math.floor(-z / S)))]; }
  /** Closest free cell to a point, within a metre and a half. */
  free(x, z) { const { ok, nx, nz } = this.grid, [i, j] = this.cell(x, z); let best = null, bd = 99; for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const p = i + a, q = j + b, d = a * a + b * b; if (p < 0 || q < 0 || p >= nx || q >= nz || !ok[p * nz + q] || d >= bd) continue; bd = d; best = [p, q]; } return best; }
  /** A walk from one point to another as [[x, z], ...], or null. */
  path(x0, z0, x1, z1) {
    const { S, nx, nz, ok } = this.grid, a = this.free(x0, z0), b = this.free(x1, z1); if (!a || !b) return null; const from = new Int32Array(nx * nz).fill(-1), goal = b[0] * nz + b[1], q = [a[0] * nz + a[1]]; from[q[0]] = q[0]; for (let k = 0; k < q.length && from[goal] < 0; k++) { const c = q[k], i = Math.floor(c / nz), j = c % nz; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = i + u, r = j + v; if (p < 0 || r < 0 || p >= nx || r >= nz) continue; const n = p * nz + r; if (from[n] >= 0 || !ok[n] || u && v && !(ok[i * nz + r] && ok[p * nz + j])) continue; from[n] = c; q.push(n); } }
    if (from[goal] < 0) return null; const out = []; for (let c = goal; ; c = from[c]) { out.push([(Math.floor(c / nz) + 0.5) * S - this.R.W / 2, -((c % nz) + 0.5) * S]); if (from[c] === c) break; } out.reverse();
    const clear = (p, r) => { const n = Math.ceil(Math.hypot(r[0] - p[0], r[1] - p[1]) / 0.12); for (let i = 1; i < n; i++) if (this.hit(p[0] + ((r[0] - p[0]) * i) / n, p[1] + ((r[1] - p[1]) * i) / n, 0.27, 0)) return false; return true; }, s = [out[0]]; for (let i = 0; i < out.length - 1; ) { let j = out.length - 1; while (j > i + 1 && !clear(out[i], out[j])) j--; s.push(out[j]); i = j; } return s;
  }
}
/** How full a place is at this hour, 0 to 1. */
export const busy = (type, hour) => { const b = (m, w) => Math.exp(-(((hour - m) / w) ** 2)); return Math.min(1, { cafe: 0.25 + 0.7 * b(8.5, 2) + 0.4 * b(15, 2), bar: 0.15 + 0.85 * b(21, 3), diner: 0.12 + 0.75 * b(12.5, 1.4) + 0.88 * b(18.8, 1.8), fast: 0.2 + 0.7 * b(12.5, 1.4) + 0.7 * b(18.3, 1.8), campus: 0.1 + 0.8 * b(12, 4), school: 0.75 * b(11, 3.4), library: 0.15 + 0.6 * b(14, 4), church: 0.12, hotel: 0.2 + 0.25 * b(8, 1.5) + 0.25 * b(18, 3) }[type] ?? 0.15 + 0.5 * b(14, 4)); };
