/**
 * Rules and numbers of Campaign Mode: jobs, pay, rent, car prices and what to do next. No drawing and no world here, so it runs in Node.
 * The shops are real places on the map; the jobs, wages and prices are made up for the game.
 */
import { ALL_CARS } from './cars.js';
import { RANKS } from './catalog.js';
import { cleanLicence, newLicence } from './licence.js';
import { TRADES } from './work/trades.js';
import { LICENCES } from './catalog.js';
import { cleanResume, newResume, seat } from './life-sim/resume.js';
import { cleanRecord, turnedDown } from './crime/court.js';
/**
 * kind 'shift': the real work at one place, set up in work/kits.js. kind 'run': carry something to one or more addresses, or with `haul` a trailer to another yard.
 * need: { shifts, car, home }. reach: how far a run goes, in metres. A better job is one that wants a home address.
 */
export const JOBS = [
  { id: 'lumber', kind: 'run', haul: 'tflat', place: 'Matheus Lumber', at: [2597, 2015], role: 'Lumber truck driver', item: 'load of lumber', need: { licence: 'cdl' }, pay: 165, rate: 34, reach: [1200, 12000], hurry: 1.7 },
  { id: 'grocer', kind: 'run', haul: 'treefer', place: 'Costco', at: [3224, -2144], role: 'Grocery freight driver', item: 'trailer of groceries', need: { licence: 'cdl', shifts: 3 }, pay: 185, rate: 36, reach: [1200, 14000], hurry: 1.6 },
  { id: 'heavyhaul', kind: 'run', haul: 'tlow', place: 'SiteOne Landscape Supply', at: [2838, -633], role: 'Heavy haul driver', item: 'bulldozer', need: { licence: 'cdl', shifts: 8 }, pay: 260, rate: 44, reach: [1200, 14000], hurry: 1.9 },
  { id: 'coffee', kind: 'shift', place: 'Gold Brew', at: [27, 211], role: 'Barista', pay: 58 },
  { id: 'library', kind: 'shift', place: 'Campus Library', poi: 'Library 2', at: [38, 12], role: 'Shelving books', pay: 52 },
  { id: 'kitchen', kind: 'shift', place: 'Food Lab', at: [-191, -256], role: 'Kitchen hand', pay: 64 },
  { id: 'market', kind: 'shift', place: 'Quad Market', at: [-240, -262], role: 'Stocker', pay: 60 },
  { id: 'helpdesk', kind: 'shift', place: 'UW Bothell IT Helpdesk', at: [23, 18], role: 'Help desk', pay: 82, need: { shifts: 3 } },
  { id: 'deli', kind: 'shift', place: 'Bothell Deli & Grocery', at: [-778, 23], role: 'Counter help', pay: 70 },
  { id: 'games', kind: 'shift', place: "Zulu's Board Game Cafe", at: [-813, -22], role: 'Game host', pay: 74 },
  { id: 'pub', kind: 'shift', place: 'Beardslee Public House', at: [-13, -678], role: 'Server', pay: 88, need: { shifts: 5 } },
  { id: 'bags', kind: 'run', place: 'P.O.D Provisions On Demand', at: [29, 84], role: 'Bag delivery on foot', item: 'grocery bag', foot: true, pay: 18, rate: 34, reach: [180, 650] },
  { id: 'subs', kind: 'run', place: 'Tubs Gourmet Subs', at: [-662, -5], role: 'Sandwich delivery', item: 'box of subs', need: { car: true }, pay: 34, rate: 15, reach: [900, 2600] },
  { id: 'teriyaki', kind: 'run', place: 'Bento Teriyaki', at: [-1480, -596], role: 'Dinner delivery', item: 'dinner order', need: { car: true }, pay: 36, rate: 15, reach: [1000, 3400] },
  { id: 'pizza', kind: 'run', place: 'Garlic Jims Pizza', at: [1171, -118], role: 'Pizza delivery', item: 'stack of pizzas', need: { car: true }, pay: 38, rate: 15, reach: [1000, 3200] },
  { id: 'coffeebeans', kind: 'run', place: 'Dg Coffee', at: [-484, 204], role: 'Bean delivery', item: 'sack of beans', need: { car: true, shifts: 2 }, pay: 48, rate: 16, reach: [2200, 5200] },
  { id: 'post', kind: 'run', place: 'Bothell Post Office', at: [-618, -107], role: 'Parcel round, four stops', item: 'parcels', need: { car: true, home: true }, pay: 96, rate: 17, reach: [500, 1500], stops: 4 },
  { id: 'depot', kind: 'run', place: 'The Home Depot', at: [1002, 56], role: 'Building supplies', item: 'building supplies', need: { car: true, home: true }, pay: 104, rate: 19, reach: [2500, 6500], truck: true },
  { id: 'medical', kind: 'run', place: 'Northshore Medical Center', at: [806, -923], role: 'Lab courier', item: 'cooler of samples', need: { car: true, home: true, shifts: 6 }, pay: 138, rate: 20, reach: [2500, 7000], hurry: 0.82 },
  { id: 'tech', kind: 'shift', place: 'Cascadia College', at: [-53, -63], role: 'Campus IT technician', pay: 158, need: { home: true, shifts: 6 } },
  { id: 'lead', kind: 'shift', place: 'Beardslee Public House', at: [-13, -678], role: 'Shift lead', pay: 172, need: { home: true, job: ['pub', 2] } },
];
/** Jobs with one place of their own, then those that many places offer. */
export const ALL_JOBS = [...JOBS, ...TRADES];
export { seat };
export const jobOf = (id) => ALL_JOBS.find((j) => j.id === id) || null, better = (j) => !!j.need?.home;
/** Rent is due every `every` days. */
export const HOME = { id: 'edition', name: 'The Edition', at: [-894, -158], movein: 900, rent: 300, every: 7 };
export const LOT = { id: 'lot', name: 'Brooks Biddle Automotive', at: [-1517, 247] };
const TRUCKS = ['hauler', 'ranger10', 'transit15', 'npr', 'crestline'];
const hauls = (c) => TRUCKS.includes(c.id) || (/pickup|van|box|flatbed|utility|reefer/.test(c.type || '') && !c.bus && c.class !== 'moto');
export const price = (c) => c.price;
/** Everything dealers trade in, cheapest first. Nobody sells old city buses. What each dealer has this week is worked out in motors.js. */
export const STOCK = ALL_CARS.filter((c) => !c.bus && !c.only).sort((a, b) => price(a) - price(b));
/** There is always a car for less than this. */
export const CHEAPEST = RANKS[1][1];
/** Whole cents, so that sums stay exact. */
export const cents = (n) => Math.round(n * 100) / 100;
export const dollars = (n) => { const v = cents(n), odd = Math.abs(v - Math.round(v)) > 0.004; return `$${v.toLocaleString('en-US', odd ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}`; };

// ------------------------------------------------------------ the record kept in a save
export const newCareer = () => ({ cash: 0, earned: 0, jobs: {}, last: [], home: null, rentDay: 0, owed: 0, wanted: 0, arrests: 0, run: null, best: {}, record: [], resume: newResume(), licence: newLicence() });
const whole = (v, most) => (Number.isFinite(v) ? Math.min(most, Math.max(0, Math.round(v))) : 0), near = (v) => Number.isFinite(v) && Math.abs(v) < 1e5, own = (o, k) => (o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined);
/** Keep only what makes sense. Imported saves are not trusted. */
export function cleanCareer(s) {
  const o = newCareer(); if (!s || typeof s !== 'object' || Array.isArray(s)) return o; o.cash = Number.isFinite(s.cash) ? cents(Math.min(1e9, Math.max(0, s.cash))) : 0; o.wanted = whole(s.wanted, 5); o.arrests = whole(s.arrests, 1e4); o.earned = whole(s.earned, 1e9); o.owed = Number.isFinite(s.owed) ? cents(Math.min(1e5, Math.max(0, s.owed))) : 0; for (const j of ALL_JOBS) { const n = whole(own(s.jobs, j.id), 1e6); if (n) o.jobs[j.id] = n; const b = own(s.best, j.id); if (b > 0 && b <= 1) o.best[j.id] = b; }
  o.last = (Array.isArray(s.last) ? s.last : []).filter((k) => typeof k === 'string' && jobOf(k.split('@')[0])).map((k) => k.slice(0, 80)).slice(-2); if (s.room && typeof s.room === 'object' && typeof s.room.id === 'string' && Number.isFinite(s.room.until)) o.room = { id: s.room.id.slice(0, 20), until: Math.min(1e8, Math.max(0, s.room.until)) }; if (s.home === HOME.id) { o.home = HOME.id; o.rentDay = whole(s.rentDay, 1e6) || HOME.every; } const r = s.run, j = r && typeof r === 'object' ? jobOf(r.job) : null;
  if (j?.kind === 'run' && Array.isArray(r.stops)) { const stops = r.stops.filter((p) => p && near(p.x) && near(p.z) && typeof p.name === 'string').slice(0, 6).map((p) => ({ x: p.x, z: p.z, name: p.name.slice(0, 60) })); if (stops.length) o.run = { job: j.id, stops, done: whole(r.done, stops.length - 1), pay: whole(r.pay, 5000), par: Math.max(20, whole(r.par, 7200)), t: whole(r.t, 1e5), bumps: whole(r.bumps, 99) }; }
  o.licence = cleanLicence(own(s, 'licence')); o.record = cleanRecord(own(s, 'record')); o.resume = cleanResume(own(s, 'resume'), (k) => !!jobOf(k.split('@')[0]) && (!k.startsWith('t-') || k.includes('@')), [...Object.keys(o.jobs).filter((k) => !k.startsWith('t-')), ...o.last]); return o;
}
export const worked = (c, f = () => true) => ALL_JOBS.reduce((n, j) => n + (f(j) ? c.jobs[j.id] || 0 : 0), 0);
/** Why this job is not open right now, or ''. */
export function closed(c, j, cars) {
  const n = j.need || {}; if (c.run) return 'Finish your delivery first'; const no = turnedDown(c.record, j); if (no) return no; if (n.licence && !c.licence?.[n.licence]) return `You need a ${LICENCES[n.licence]}`; if (n.car && !cars) return 'You need a car for this'; if (n.home && !c.home) return 'They want someone with a home address'; if (n.home && c.owed) return `Pay the ${dollars(c.owed)} you owe first`;
  if (n.shifts && worked(c) < n.shifts) return `Do ${n.shifts - worked(c)} more ${n.shifts - worked(c) === 1 ? 'job' : 'jobs'} first`; if (n.job && (c.jobs[n.job[0]] || 0) < n.job[1]) return `Work ${n.job[1]} ${jobOf(n.job[0]).role.toLowerCase()} shifts here first`;
  return j.kind === 'shift' && c.last.length === 2 && c.last.every((k) => k === seat(j)) ? 'No more hours here today. Try another place, or come back tomorrow' : '';
}

// ------------------------------------------------------------ pay
/** score 0 to 1 over the whole shift. Half the wage is safe, and good work earns tips. */
export const shiftPay = (j, score) => Math.round(j.pay * (0.6 + 0.4 * score) + j.pay * 0.35 * Math.max(0, score - 0.6) / 0.4);
/** What a run of `metres` is worth before tips, and how long it should take. */
export function offer(j, metres, spec = null) { const km = metres / 1000, truck = j.truck && spec && hauls(spec); return { pay: Math.round((j.pay + j.rate * km) * (truck ? 1.3 : 1)), par: Math.round((j.foot ? metres / 2.7 + 35 : metres / 8.5 + 50 * (j.stops || 1)) * (j.hurry || 1)), truck: !!truck }; }
/** The tip: 40% on time, melting away until twice the time, less for every hard knock on the way. */
export const tip = (r) => Math.round(r.pay * 0.4 * Math.min(1, Math.max(0, 2 - r.t / r.par)) * Math.max(0, 1 - r.bumps * 0.2));
/** Pays for a finished job. What was owed in rent comes off first. */
export function finish(c, j, amount) {
  c.jobs[j.id] = (c.jobs[j.id] || 0) + 1; c.earned += amount; c.last = [...c.last, seat(j)].slice(-2); const back = Math.min(c.owed, amount); c.owed = cents(c.owed - back); c.cash = cents(c.cash + amount - back); return { amount, back };
}
/** Takes the rent for every week that has come due by `day`. Returns { rent, short }. */
export function payRent(c, day) {
  const out = { rent: 0, short: 0 }; if (!c.home) return out;
  while (day >= c.rentDay) { c.rentDay += HOME.every; const short = cents(Math.max(0, HOME.rent - c.cash)); out.rent += HOME.rent; out.short += short; c.owed = cents(c.owed + short); c.cash = cents(Math.max(0, c.cash - HOME.rent)); } return out;
}
export function buy(c, slot, spec) { const p = price(spec); if (spec.badge || spec.bus && !spec.only || slot.owned.includes(spec.id) || c.cash < p) return false; c.cash = cents(c.cash - p); slot.owned.push(spec.id); slot.car = spec.id; return true; }
export function rent(c, day = 0) { if (c.home || c.cash < HOME.movein) return false; c.cash = cents(c.cash - HOME.movein); c.home = HOME.id; c.rentDay = day + HOME.every; return true; }
/** Pays for something. False when there is not enough. */
export function spend(c, amount) { if (c.cash < amount) return false; c.cash = cents(c.cash - amount); return true; }
/** Caught by the police: any delivery is gone. What it costs is for the court (crime/court.js). */
export function arrest(c) { c.run = null; c.wanted = 0; c.arrests++; }
/** A fine or a bill that has to be paid: what is not in hand is owed, and comes off later pay. Returns what is still owed of it. */
export function charge(c, amount) { const now = Math.min(c.cash, amount), rest = cents(amount - now); c.cash = cents(c.cash - now); c.owed = Math.min(1e5, cents(c.owed + rest)); return rest; }
/** A new day, or a night's sleep: every place has hours again. */
export const rest = (c) => { c.last = []; };

// ------------------------------------------------------------ what to do next
/** { id, text, note, part (0 to 1 or null), at (place id or null), intro } worked out from the record alone, so it can never get stuck. */
export function objective(c, slot) {
  const own = slot.owned.length > 0, G = (id, text, note, at = null, part = null, intro = true) => ({ id, text, note, at, part, intro }), have = (n) => `${dollars(c.cash)} of ${dollars(n)}`;
  // a place that said no is skipped, so there is always one to walk to
  const first = jobOf(['coffee', 'library', 'kitchen', 'market', 'deli', 'games'].find((k) => c.resume.hired.includes(k) || !c.resume.tries[k]?.until) || 'coffee'); if (!worked(c)) return G('first', 'Get your first job', `Walk to ${first.place} and ${c.resume.hired.includes(first.id) ? 'work a shift' : 'ask for work'}`, first.id); if (!worked(c, (j) => j.kind === 'run')) return G('bag', 'Deliver a bag on foot', 'Pick it up at Provisions On Demand', 'bags');
  if (!own) return c.cash < CHEAPEST ? G('save', 'Save up for a used car', have(CHEAPEST), null, c.cash / CHEAPEST) : G('buy', 'Buy your first car', 'Brooks Biddle on Bothell Way sells old trade-ins', 'lot');
  if (!worked(c, (j) => j.kind === 'run' && j.need?.car)) return G('drive', 'Make a delivery by car', 'Pick one up at Tubs Gourmet Subs', 'subs'); if (!c.home) return c.cash < HOME.movein ? G('deposit', 'Save up for an apartment', have(HOME.movein), null, c.cash / HOME.movein) : G('rent', 'Rent your own place', `${HOME.name} has one free`, 'home');
  if (!worked(c, better)) return G('better', 'Take a better job', 'The post office wants a driver', 'post'); const best = Math.max(...slot.owned.map((id) => ALL_CARS.find((s) => s.id === id)?.price || 0)), step = RANKS.find(([, from]) => from > best * 1.2)?.[1] ?? Infinity, next = STOCK.find((s) => price(s) >= step && !slot.owned.includes(s.id));
  return next ? G('free', 'Bothell is yours', `A better car starts at ${dollars(price(next))}. You have ${dollars(c.cash)}`, null, Math.min(1, c.cash / price(next)), false) : G('free', 'Bothell is yours', 'You own the dearest car in town', null, null, false);
}
