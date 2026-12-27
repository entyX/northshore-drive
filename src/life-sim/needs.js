/** What a body needs in the campaign: food, sleep and a wash, each 0 to 100. Slow on purpose: nobody has to eat every day. Runs in Node. */
import { HOUR, dayOf, hourOf, until } from './clock.js';
/** Hours from full to nothing. */
export const LASTS = { food: 5 * 24, energy: 42, clean: 5 * 24 };
export const NEEDS = { food: 'Food', energy: 'Energy', clean: 'Clean' };
/** Below LOW the screen mentions a need. Below WEAK the player can no longer run. */
export const LOW = 25, WEAK = 6;
export const HINTS = { food: 'You are getting hungry. Any restaurant will do', energy: 'You are getting tired. Find somewhere to sleep', clean: 'You could use a shower. Tips are smaller until you have one' };
/** Places to sleep and wash before there is a home. `energy` is the most a sleep there restores, `cost` is per night. */
export const PLACES = [
  { id: 'couch', kind: 'bed', place: 'Library Annex', at: [41, 67], name: 'Library couch', act: 'Sleep on the library couch', energy: 75, cost: 0 },
  { id: 'showers', kind: 'wash', place: 'Activities & Recreation Center (ARC)', at: [88, 32], name: 'ARC showers', act: 'Take a shower' },
  { id: 'inn', kind: 'bed', place: 'Country Inn & Suites', at: [407, -868], name: 'Country Inn & Suites', act: 'Take a room for the night', energy: 100, cost: 45, wash: true },
  { id: 'careers', kind: 'desk', place: 'CC1', at: [-5, -60], name: 'Cascadia careers desk', act: 'Practice an interview' },
];
/** Where you wake up after collapsing, and what that costs at most. */
export const CLINIC = { name: 'Northshore Medical Center', at: [806, -923], bill: 120, hours: 10 };

const clamp = (v) => Math.min(100, Math.max(0, v));
export const newLife = () => ({ minute: 8 * HOUR, food: 90, energy: 95, clean: 90 });
/** Keep only what makes sense. Imported saves are not trusted. */
export function cleanLife(s) {
  const o = newLife(); if (!s || typeof s !== 'object' || Array.isArray(s)) return o;
  if (Number.isFinite(s.minute) && s.minute >= 0) o.minute = Math.min(s.minute, 1e8); for (const k of Object.keys(NEEDS)) if (Number.isFinite(s[k])) o[k] = clamp(s[k]); return o;
}
/** Let time go by. Returns { low: needs that have just run low, days: midnights passed }. */
export function pass(l, minutes, asleep = false) {
  const was = { ...l }, low = []; l.minute += minutes;
  for (const k of Object.keys(NEEDS)) { if (asleep && k === 'energy') continue; l[k] = clamp(l[k] - (minutes / HOUR) * (100 / LASTS[k]) * (asleep ? 0.5 : 1)); if (was[k] >= LOW && l[k] < LOW) low.push(k); }
  return { low, days: dayOf(l.minute) - dayOf(was.minute) };
}
export const weak = (l) => l.food < WEAK || l.energy < WEAK;
/** What has run out completely, or null. Being dirty never knocks anyone over. */
export const spent = (l) => (l.food <= 0 ? 'food' : l.energy <= 0 ? 'energy' : null);
/** Customers tip less when you need a wash. */
export const tidy = (l) => (l.clean < LOW ? 0.9 : 1);

export function eat(l, items) { for (const i of items) { l.food = clamp(l.food + i.fill); l.energy = clamp(l.energy + (i.wake || 0)); } return pass(l, 20); }
export function wash(l) { const r = pass(l, 20); l.clean = 100; return r; }
/** Until seven in the morning when it is evening or night, else eight hours. */
export const sleepTime = (l) => { const h = hourOf(l.minute); return h >= 20 || h < 4 ? until(l.minute, 7) : 8 * HOUR; };
export function sleep(l, bed) { const r = pass(l, sleepTime(l), true); l.energy = Math.max(l.energy, bed.energy); if (bed.wash) l.clean = 100; return r; }
/** Taken to the clinic: fed, rested, and sent a bill of no more than you have. */
export function collapse(l, c) { const r = pass(l, CLINIC.hours * HOUR, true), bill = Math.min(c.cash, CLINIC.bill); l.food = Math.max(l.food, 60); l.energy = Math.max(l.energy, 85); c.cash -= bill; return { ...r, bill }; }
