/** The rules of serving time: how a day goes, time off for good work, noodles and respect, trouble, the hole, and the way out through the laundry. Runs in Node. */
import { DAY, HOUR, dayOf, hourOf } from '../life-sim/clock.js';
export const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
export const JAIL = 'North County Detention Center', ORANGE = '#d9661f';
/** Work: up to two turns a day, each four hours. A perfect turn takes half a day off the sentence. */
export const WORK = { kitchen: { name: 'Wash dishes', where: 'Kitchen' }, laundry: { name: 'Sort the laundry', where: 'Laundry' }, books: { name: 'Shelve books', where: 'Library corner' } };
export const TURN = 4 * HOUR, TURNS = 2, OPENS = 8, WORKED = 17, LIGHTS = 21, CLUB = 3, HOLD = 200, AGAIN = 500, LOSE = 28 * DAY, HELP = 4, KNOWS = 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v, top, low = 0) => (Number.isFinite(v) ? clamp(Math.round(v), low, top) : low);
/**
 * from, until: minutes. days: what the judge gave. to: 'court' while waiting for a hearing. off: minutes taken off for work. did, games: turns and games today.
 * laundry: turns in the laundry. kept: the landlord holds the apartment. asked: the lawyer has tried. gave: the last day noodles were given away.
 */
export const newJail = (now, n, to = '') => ({ from: Math.round(now), until: Math.round(now + n * DAY), days: n, to, off: 0, day: dayOf(now), did: 0, games: 0, noodles: 2, respect: 0, laundry: 0, kept: false, asked: false, gave: -1 });
export function cleanJail(j) {
  if (!j || typeof j !== 'object' || !Number.isFinite(j.from) || !Number.isFinite(j.until) || !(j.until > j.from)) return null;
  return { from: num(j.from, 1e8), until: num(j.until, 1e8), days: num(j.days, 9999, 1), to: j.to === 'court' ? 'court' : '', off: num(j.off, 1e7), day: num(j.day, 1e6), did: num(j.did, TURNS), games: num(j.games, CLUB), noodles: num(j.noodles, 999), respect: num(j.respect, 10, -5), laundry: num(j.laundry, 999), kept: j.kept === true, asked: j.asked === true, gave: num(j.gave, 1e6, -1) };
}
export const left = (j, now) => Math.max(0, j.until - now);
/** "9 days", "5 hours": what is still to serve. */
export function leftText(j, now) { const m = left(j, now); return m >= DAY ? days(Math.round(m / DAY)) : `${Math.max(1, Math.ceil(m / HOUR))} ${m > HOUR ? 'hours' : 'hour'}`; }
/** The most that can be worked off: a third of the sentence. Nothing before there is a sentence. */
export const most = (j) => (j.to ? 0 : Math.floor((j.days * DAY) / 3));
export function today(j, now) { const d = dayOf(now); if (j.day !== d) { j.day = d; j.did = j.games = 0; } return j; }
/** Why nothing can be done now, or ''. */
export function idle(j, now, game = false) { today(j, now); const h = hourOf(now); return h < OPENS || h >= (game ? LIGHTS : WORKED) ? `Not before ${OPENS}:00 AM` : game ? (j.games >= CLUB ? 'Enough for today' : '') : j.did >= TURNS ? 'You have worked enough today' : ''; }
/** A turn of work is over. Returns { noodles, off } gained. */
export function worked(j, kind, score, now) {
  today(j, now).did++; if (kind === 'laundry') j.laundry++; const s = clamp(score, 0, 1), noodles = Math.round(s * 3), off = s < 0.3 ? 0 : Math.max(0, Math.min(most(j) - j.off, Math.round((s * DAY) / 2))); j.noodles += noodles; j.off += off; j.until -= off; if (s > 0.8) j.respect = Math.min(10, j.respect + 1); return { noodles, off };
}
/** Days in a cell alone: all good time is gone, and more may come on top. */
export function hole(j, more = 0) { j.until += j.off + (j.to ? 0 : more * DAY); if (!j.to) j.days += more; j.off = 0; }
/** The lawyer asks the judge once more. roll 0..1. Returns the days it took off. */
export function again(j, roll) { j.asked = true; if (roll > 0.65) return 0; const n = Math.max(1, Math.round(j.days * 0.2)); j.until -= n * DAY; return n; }
/** How likely somebody starts trouble after something was done today. Respected people are left alone. */
export const trouble = (j) => clamp(0.24 - j.respect * 0.03, 0.03, 0.35);
/** Somebody wants two packets. how: 'pay', 'stand' or 'tell'. Returns { text, hole }. */
export function answer(j, how, roll) {
  if (how === 'pay') { j.noodles = Math.max(0, j.noodles - 2); j.respect = Math.max(-5, j.respect - 1); return { text: 'They walk off with your noodles', hole: false }; }
  if (how === 'tell') { j.respect = Math.max(-5, j.respect - 2); return { text: 'A guard sends them away. The others saw who told', hole: false }; }
  if (roll < 0.45 + j.respect * 0.06) { j.respect = Math.min(10, j.respect + 2); return { text: 'You look at each other for a long time. Then they laugh and walk off', hole: false }; }
  return { text: 'It gets loud, and the guards come. A day alone for both of you', hole: true };
}
export const standing = (j) => (j.respect >= 7 ? 'Respected' : j.respect >= 3 ? 'Known' : j.respect >= 0 ? 'New here' : 'Avoided');
/** Somebody will keep the guard talking: out of respect, or for noodles. */
export const helped = (j) => j.respect >= 5 || j.noodles >= HELP;

// ---------------------------------------------------------- twenty-one
const FACES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['♠', '♥', '♣', '♦'];
export const newDeck = (rnd) => { const d = SUITS.flatMap((s) => FACES.map((f) => ({ f, s, red: s === '♥' || s === '♦' }))); for (let i = d.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [d[i], d[k]] = [d[k], d[i]]; } return d; };
/** What a hand is worth: an ace counts eleven until that is too much. */
export function count(hand) { let n = 0, a = 0; for (const c of hand) { const i = FACES.indexOf(c.f); if (!i) a++; n += i ? Math.min(10, i + 1) : 11; } while (n > 21 && a--) n -= 10; return n; }
