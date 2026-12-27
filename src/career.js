/**
 * Rules and numbers of Campaign Mode: jobs, pay, rent, car prices and what to do next. No drawing and no world here, so it runs in Node.
 * The shops are real places on the map; the jobs, wages and prices are made up for the game.
 */
import { ALL_CARS, tierOf } from './cars.js';
const T = (type, text) => ({ type, text });
/**
 * kind 'shift': a short round of tasks at one place. kind 'run': carry something to one or more addresses.
 * need: { shifts, car, home }. reach: how far a run goes, in metres. A better job is one that wants a home address.
 */
export const JOBS = [
  { id: 'coffee', kind: 'shift', place: 'Gold Brew', at: [27, 211], role: 'Barista', pay: 58, tasks: [T('stop', 'Pull the shot'), T('fill', 'Steam the milk to the line'), T('fill', 'Pour the cup, not too full'), T('stop', 'Stop the grinder'), T('keys', 'Call out the order')] },
  { id: 'library', kind: 'shift', place: 'Campus Library', poi: 'Library 2', at: [38, 12], role: 'Shelving books', pay: 52, tasks: [T('keys', 'Sort by call number'), T('keys', 'Shelve the returns'), T('stop', 'Stop the book cart'), T('keys', 'Find the missing volume')] },
  { id: 'kitchen', kind: 'shift', place: 'Food Lab', at: [-191, -256], role: 'Kitchen hand', pay: 64, tasks: [T('stop', 'Flip the patties'), T('keys', 'Plate the orders'), T('fill', 'Fill the soup to the line'), T('stop', 'Take the fries out in time'), T('keys', 'Clear the pass')] },
  { id: 'market', kind: 'shift', place: 'Quad Market', at: [-240, -262], role: 'Stocker', pay: 60, tasks: [T('keys', 'Scan the boxes'), T('stop', 'Park the pallet jack'), T('keys', 'Face the shelves'), T('fill', 'Fill the ice bin')] },
  { id: 'helpdesk', kind: 'shift', place: 'UW Bothell IT Helpdesk', at: [23, 18], role: 'Help desk', pay: 82, need: { shifts: 3 }, tasks: [T('keys', 'Reset a password'), T('stop', 'Catch the right log line'), T('keys', 'Talk someone through the menu'), T('stop', 'Restart it at the right moment'), T('keys', 'Close the ticket')] },
  { id: 'deli', kind: 'shift', place: 'Bothell Deli & Grocery', at: [-778, 23], role: 'Counter help', pay: 70, tasks: [T('stop', 'Slice it just thick enough'), T('keys', 'Build the sandwich'), T('fill', 'Fill the coffee urn'), T('keys', 'Ring it up')] },
  { id: 'games', kind: 'shift', place: "Zulu's Board Game Cafe", at: [-813, -22], role: 'Game host', pay: 74, tasks: [T('keys', 'Set up the board'), T('fill', 'Pour the hot chocolate'), T('keys', 'Explain the rules'), T('stop', 'Catch the rolling die')] },
  { id: 'pub', kind: 'shift', place: 'Beardslee Public House', at: [-13, -678], role: 'Server', pay: 88, need: { shifts: 5 }, tasks: [T('fill', 'Pour the root beer to the line'), T('keys', 'Carry four plates'), T('stop', 'Balance the tray'), T('keys', 'Split the bill'), T('fill', 'Top up the water')] },
  { id: 'bags', kind: 'run', place: 'P.O.D Provisions On Demand', at: [29, 84], role: 'Bag delivery on foot', item: 'grocery bag', foot: true, pay: 18, rate: 34, reach: [180, 650] },
  { id: 'subs', kind: 'run', place: 'Tubs Gourmet Subs', at: [-662, -5], role: 'Sandwich delivery', item: 'box of subs', need: { car: true }, pay: 34, rate: 15, reach: [900, 2600] },
  { id: 'teriyaki', kind: 'run', place: 'Bento Teriyaki', at: [-1480, -596], role: 'Dinner delivery', item: 'dinner order', need: { car: true }, pay: 36, rate: 15, reach: [1000, 3400] },
  { id: 'pizza', kind: 'run', place: 'Garlic Jims Pizza', at: [1171, -118], role: 'Pizza delivery', item: 'stack of pizzas', need: { car: true }, pay: 38, rate: 15, reach: [1000, 3200] },
  { id: 'coffeebeans', kind: 'run', place: 'Dg Coffee', at: [-484, 204], role: 'Bean delivery', item: 'sack of beans', need: { car: true, shifts: 2 }, pay: 48, rate: 16, reach: [2200, 5200] },
  { id: 'post', kind: 'run', place: 'Bothell Post Office', at: [-618, -107], role: 'Parcel round, four stops', item: 'parcels', need: { car: true, home: true }, pay: 96, rate: 17, reach: [500, 1500], stops: 4 },
  { id: 'depot', kind: 'run', place: 'The Home Depot', at: [1002, 56], role: 'Building supplies', item: 'building supplies', need: { car: true, home: true }, pay: 104, rate: 19, reach: [2500, 6500], truck: true },
  { id: 'medical', kind: 'run', place: 'Northshore Medical Center', at: [806, -923], role: 'Lab courier', item: 'cooler of samples', need: { car: true, home: true, shifts: 6 }, pay: 138, rate: 20, reach: [2500, 7000], hurry: 0.82 },
  { id: 'tech', kind: 'shift', place: 'Cascadia College', at: [-53, -63], role: 'Campus IT technician', pay: 158, need: { home: true, shifts: 6 }, tasks: [T('keys', 'Patch the switch'), T('stop', 'Swap the drive between writes'), T('keys', 'Trace the cable'), T('stop', 'Bring the server back up'), T('keys', 'Write it all down')] },
  { id: 'lead', kind: 'shift', place: 'Beardslee Public House', at: [-13, -678], role: 'Shift lead', pay: 172, need: { home: true, job: ['pub', 2] }, tasks: [T('keys', 'Seat a party of twelve'), T('stop', 'Time the kitchen'), T('fill', 'Change the keg'), T('keys', 'Handle a complaint'), T('keys', 'Close out the till')] },
];
export const jobOf = (id) => JOBS.find((j) => j.id === id) || null, better = (j) => !!j.need?.home;
/** Rent is due every `every` days. */
export const HOME = { id: 'edition', name: 'The Edition', at: [-894, -158], movein: 900, rent: 300, every: 7 };
export const LOT = { id: 'lot', name: 'Used car lot', at: [-1517, 247] };
const TRUCKS = ['hauler', 'ranger10', 'transit15', 'npr', 'crestline'];
const PRICES = { versa12: 700, ranger10: 1100, impreza12: 1250, corolla14: 1400, wren: 1500, civic16: 1650, alder: 2700, crv17: 2900, outback18: 3200, transit15: 3400, cascade: 4200, npr: 4500, hauler: 4800, model3: 5200, wrx18: 7800, rx350: 8600, heron: 9800, camaro16: 10900, m3: 13500, crestline: 14800, marlow: 24000, charger69: 29500, corvette20: 32000, osprey: 58000 };
export const price = (c) => PRICES[c.id] ?? Math.round((c.power / c.mass) * 1000) * tierOf(c) ** 2 * 15;
/** What the lot sells, cheapest first. Nobody sells buses. */
export const STOCK = ALL_CARS.filter((c) => !c.bus).sort((a, b) => price(a) - price(b));
export const CHEAPEST = price(STOCK[0]);
export const dollars = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

// ------------------------------------------------------------ the record kept in a save
export const newCareer = () => ({ cash: 0, earned: 0, jobs: {}, last: [], home: null, rentDay: 0, owed: 0, run: null, best: {} });
const whole = (v, most) => (Number.isFinite(v) ? Math.min(most, Math.max(0, Math.round(v))) : 0), near = (v) => Number.isFinite(v) && Math.abs(v) < 1e5, own = (o, k) => (o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined);
/** Keep only what makes sense. Imported saves are not trusted. */
export function cleanCareer(s) {
  const o = newCareer(); if (!s || typeof s !== 'object' || Array.isArray(s)) return o; o.cash = whole(s.cash, 1e7); o.earned = whole(s.earned, 1e9); o.owed = whole(s.owed, 1e5); for (const j of JOBS) { const n = whole(own(s.jobs, j.id), 1e6); if (n) o.jobs[j.id] = n; const b = own(s.best, j.id); if (b > 0 && b <= 1) o.best[j.id] = b; }
  o.last = (Array.isArray(s.last) ? s.last : []).filter((k) => typeof k === 'string' && jobOf(k)).slice(-2); if (s.home === HOME.id) { o.home = HOME.id; o.rentDay = whole(s.rentDay, 1e6) || HOME.every; } const r = s.run, j = r && typeof r === 'object' ? jobOf(r.job) : null;
  if (j?.kind === 'run' && Array.isArray(r.stops)) { const stops = r.stops.filter((p) => p && near(p.x) && near(p.z) && typeof p.name === 'string').slice(0, 6).map((p) => ({ x: p.x, z: p.z, name: p.name.slice(0, 60) })); if (stops.length) o.run = { job: j.id, stops, done: whole(r.done, stops.length - 1), pay: whole(r.pay, 5000), par: Math.max(20, whole(r.par, 7200)), t: whole(r.t, 1e5), bumps: whole(r.bumps, 99) }; }
  return o;
}
export const worked = (c, f = () => true) => JOBS.reduce((n, j) => n + (f(j) ? c.jobs[j.id] || 0 : 0), 0);
/** Why this job is not open right now, or ''. */
export function closed(c, j, cars) {
  const n = j.need || {}; if (c.run) return 'Finish your delivery first'; if (n.car && !cars) return 'You need a car for this'; if (n.home && !c.home) return 'They want someone with a home address'; if (n.home && c.owed) return `Pay the ${dollars(c.owed)} you owe in rent first`;
  if (n.shifts && worked(c) < n.shifts) return `Do ${n.shifts - worked(c)} more ${n.shifts - worked(c) === 1 ? 'job' : 'jobs'} first`; if (n.job && (c.jobs[n.job[0]] || 0) < n.job[1]) return `Work ${n.job[1]} ${jobOf(n.job[0]).role.toLowerCase()} shifts here first`;
  return j.kind === 'shift' && c.last.length === 2 && c.last.every((k) => k === j.id) ? 'No more hours here today. Try another place, or come back tomorrow' : '';
}

// ------------------------------------------------------------ pay
/** score 0 to 1 over the whole shift. Half the wage is safe, and good work earns tips. */
export const shiftPay = (j, score) => Math.round(j.pay * (0.6 + 0.4 * score) + j.pay * 0.35 * Math.max(0, score - 0.6) / 0.4);
/** What a run of `metres` is worth before tips, and how long it should take. */
export function offer(j, metres, spec = null) { const km = metres / 1000, truck = j.truck && spec && TRUCKS.includes(spec.id); return { pay: Math.round((j.pay + j.rate * km) * (truck ? 1.3 : 1)), par: Math.round((j.foot ? metres / 2.7 + 35 : metres / 8.5 + 50 * (j.stops || 1)) * (j.hurry || 1)), truck: !!truck }; }
/** The tip: 40% on time, melting away until twice the time, less for every hard knock on the way. */
export const tip = (r) => Math.round(r.pay * 0.4 * Math.min(1, Math.max(0, 2 - r.t / r.par)) * Math.max(0, 1 - r.bumps * 0.2));
/** Pays for a finished job. What was owed in rent comes off first. */
export function finish(c, j, amount) {
  c.jobs[j.id] = (c.jobs[j.id] || 0) + 1; c.earned += amount; c.last = [...c.last, j.id].slice(-2); const back = Math.min(c.owed, amount); c.owed -= back; c.cash += amount - back; return { amount, back };
}
/** Takes the rent for every week that has come due by `day`. Returns { rent, short }. */
export function payRent(c, day) {
  const out = { rent: 0, short: 0 }; if (!c.home) return out;
  while (day >= c.rentDay) { c.rentDay += HOME.every; const short = Math.max(0, HOME.rent - c.cash); out.rent += HOME.rent; out.short += short; c.owed += short; c.cash = Math.max(0, c.cash - HOME.rent); } return out;
}
export function buy(c, slot, spec) { const p = price(spec); if (spec.bus || slot.owned.includes(spec.id) || c.cash < p) return false; c.cash -= p; slot.owned.push(spec.id); slot.car = spec.id; return true; }
export function rent(c, day = 0) { if (c.home || c.cash < HOME.movein) return false; c.cash -= HOME.movein; c.home = HOME.id; c.rentDay = day + HOME.every; return true; }
/** A new day, or a night's sleep: every place has hours again. */
export const rest = (c) => { c.last = []; };

// ------------------------------------------------------------ what to do next
/** { id, text, note, part (0 to 1 or null), at (place id or null), intro } worked out from the record alone, so it can never get stuck. */
export function objective(c, slot) {
  const own = slot.owned.length > 0, G = (id, text, note, at = null, part = null, intro = true) => ({ id, text, note, at, part, intro }), have = (n) => `${dollars(c.cash)} of ${dollars(n)}`;
  if (!worked(c)) return G('first', 'Get your first job', 'Walk to Gold Brew and work a shift', 'coffee'); if (!worked(c, (j) => j.kind === 'run')) return G('bag', 'Deliver a bag on foot', 'Pick it up at Provisions On Demand', 'bags');
  if (!own) return c.cash < CHEAPEST ? G('save', 'Save up for a used car', have(CHEAPEST), null, c.cash / CHEAPEST) : G('buy', 'Buy your first car', 'The used car lot is on Bothell Way', 'lot');
  if (!worked(c, (j) => j.kind === 'run' && j.need?.car)) return G('drive', 'Make a delivery by car', 'Pick one up at Tubs Gourmet Subs', 'subs'); if (!c.home) return c.cash < HOME.movein ? G('deposit', 'Save up for an apartment', have(HOME.movein), null, c.cash / HOME.movein) : G('rent', 'Rent your own place', `${HOME.name} has one free`, 'home');
  if (!worked(c, better)) return G('better', 'Take a better job', 'The post office wants a driver', 'post'); const next = STOCK.find((s) => !slot.owned.includes(s.id) && price(s) > Math.max(...slot.owned.map((id) => PRICES[id] || 0)));
  return next ? G('free', 'Bothell is yours', `Next car up: ${next.model}, ${have(price(next))}`, null, Math.min(1, c.cash / price(next)), false) : G('free', 'Bothell is yours', 'You own the best of the lot', null, null, false);
}
