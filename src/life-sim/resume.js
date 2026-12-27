/** Who has hired you, what you have been turned down for, and when to come back. Only rules; runs in Node. */
import { DAY, HOUR, dayOf } from './clock.js';
/** The five kinds of interview. need: the least the work test must score. wait: days before another try after a no. */
export const LEVELS = [null,
  { name: 'Walk-in', rounds: 1, asks: 2, tasks: 2, need: 0, pass: 50, secs: 22, strict: 1, wait: 1 }, { name: 'Regular', rounds: 1, asks: 3, tasks: 3, need: 0, pass: 60, secs: 20, strict: 0.95, wait: 3 }, { name: 'Skilled', rounds: 1, asks: 4, tasks: 4, need: 0.6, pass: 70, secs: 18, strict: 0.85, wait: 7 }, { name: 'Professional', rounds: 2, asks: 4, tasks: 4, need: 0.7, pass: 80, secs: 16, strict: 0.77, wait: 30 }, { name: 'Top', rounds: 3, asks: 5, tasks: 5, need: 0.8, pass: 88, secs: 14, strict: 0.7, wait: 90 }];
const SET = { bags: 0, coffee: 1, library: 1, kitchen: 1, market: 1, deli: 1, games: 1, subs: 1, teriyaki: 1, pizza: 1, coffeebeans: 1, helpdesk: 2, pub: 2, post: 2, depot: 2, medical: 3, tech: 3, lead: 3, 't-lab': 3 };
/** 0 means no interview at all. Otherwise it follows from the pay of a four-hour shift. */
export const levelOf = (j) => SET[j.id] ?? (j.pay < 80 ? 1 : j.pay < 112 ? 2 : j.pay < 152 ? 3 : j.pay < 300 ? 4 : 5);
/** What hours, hiring and raises are counted by: a trade is hired place by place. */
export const seat = (j) => (j.trade ? `${j.id}@${j.place}`.slice(0, 80) : j.id);
export const LATE = 10, EARLY = 60, STRIKES = 3, SHUT = 60;

/** A number source that always gives the same numbers for the same words. */
export function seeded(text) { let h = 1779033703 ^ text.length; for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } let a = h >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const newResume = (seed = Math.floor(Math.random() * 1e9)) => ({ seed, hired: [], raise: {}, tries: {} });
const num = (v, most = 1e8) => (Number.isFinite(v) && v >= 0 ? Math.min(most, v) : 0);
/** Keep only what makes sense. `known`: is this the seat of a real job? `old`: seats already worked at in a save from before interviews. */
export function cleanResume(s, known, old = []) {
  const o = newResume(); if (!s || typeof s !== 'object' || Array.isArray(s)) { o.hired = [...new Set(old.filter(known))]; return o; } o.seed = Math.floor(num(s.seed, 1e9)); const ok = (k) => typeof k === 'string' && k.length <= 80 && known(k); o.hired = [...new Set((Array.isArray(s.hired) ? s.hired : []).filter(ok))].slice(0, 600);
  for (const k of o.hired) { const v = s.raise && Object.hasOwn(s.raise, k) ? num(s.raise[k], 0.1) : 0; if (v) o.raise[k] = v; } const T = s.tries && typeof s.tries === 'object' && !Array.isArray(s.tries) ? s.tries : {};
  for (const k of Object.keys(T).filter(ok).slice(0, 200)) { const t = T[k]; if (!t || typeof t !== 'object') continue; o.tries[k] = { ...blank(), round: Math.max(1, Math.round(num(t.round, 3))), n: Math.round(num(t.n, 1e4)), fails: Math.round(num(t.fails, 99)), at: num(t.at), until: num(t.until), again: !!t.again }; const a = t.answer; if (a && typeof a === 'object' && Array.isArray(a.parts)) o.tries[k].answer = { ready: num(a.ready), pass: !!a.pass, points: num(a.points, 100), mark: num(a.mark, 100), raise: num(a.raise, 0.1), near: !!a.near, parts: a.parts.slice(0, 3).filter((p) => p && typeof p.name === 'string').map((p) => ({ name: p.name.slice(0, 40), got: num(p.got, 100), of: num(p.of, 100) })), weak: String(a.weak || '').slice(0, 120) }; } return o;
}
const blank = () => ({ round: 1, n: 0, fails: 0, at: 0, until: 0, again: false, answer: null });
export const hired = (r, j) => levelOf(j) === 0 || r.hired.includes(seat(j));
export const raiseOf = (r, j) => 1 + (r.raise[seat(j)] || 0);
/** Where things stand with a job: in, now, early, book, booked, missed, shut, or wait for an answer. */
export function standing(r, j, now) {
  if (hired(r, j)) return 'in'; const t = r.tries[seat(j)], L = levelOf(j); if (t?.answer) return 'wait'; if (t && t.until > now) return 'shut'; if (L === 1) return 'now'; if (!t?.at) return 'book'; return now < t.at - EARLY ? 'booked' : now < t.at ? 'early' : now <= t.at + LATE ? 'now' : 'missed';
}
const file = (r, j) => (r.tries[seat(j)] ||= blank());
/** The next day, at a full hour in the working day. */
export function book(r, j, now) { const t = file(r, j), h = [10, 11, 13, 14, 15][Math.floor(seeded(`${r.seed}|${seat(j)}|at|${t.n}|${t.round}`)() * 5)]; t.at = (dayOf(now) + 1) * DAY + h * HOUR; t.until = 0; return t.at; }
const refuse = (t, j, now) => { t.fails++; t.at = 0; t.round = 1; t.until = (dayOf(now) + (t.fails % STRIKES === 0 ? SHUT : LEVELS[levelOf(j)].wait)) * DAY + 7 * HOUR; };
/** The attempt counts as failed from the moment it starts, so leaving halfway or reloading gains nothing. finish() puts it right. */
export function start(r, j, now) { const t = file(r, j), was = { round: t.round, fails: t.fails, at: t.at }; t.n++; refuse(t, j, now); return { ...was, n: t.n, late: was.at ? Math.max(0, now - was.at) : 0 }; }
/** 10 points before a word is said. */
export function impression(level, { late = 0, clean = 100, sporty = false, quality = 0 }) { return { late: late > 0 ? 0 : 3, clean: clean >= 50 ? 3 : 0, dressed: sporty && level > 1 ? 0 : 2, resume: quality >= [0, 0, 8, 25, 45, 65][level] ? 2 : 0 }; }
/** Points out of 100 for one round. talk and work are 0 to 1. */
export function judge(level, talk, work, first) {
  const L = LEVELS[level], sum = Object.values(first).reduce((a, b) => a + b, 0), parts = [{ name: 'Questions', got: Math.round(45 * talk), of: 45 }, { name: 'Work test', got: Math.round(45 * work), of: 45 }, { name: 'First impression', got: sum, of: 10 }], points = parts.reduce((a, p) => a + p.got, 0), short = work < L.need, pass = points >= L.pass && !short, low = [...parts].sort((a, b) => a.got / a.of - b.got / b.of)[0], over = points - L.pass;
  const why = !first.clean ? 'A shower first would have helped' : !first.late ? 'You were late' : !first.dressed ? 'Running clothes did not help' : 'A little more experience would help'; return { pass, points, mark: L.pass, near: !pass && !short && over >= -5, raise: pass && (over >= 25 || points >= 98) ? 0.1 : pass && (over >= 15 || points >= 95) ? 0.05 : 0, parts, weak: low.got >= low.of * 0.95 ? 'Nothing to fault' : low.name === 'Questions' ? 'The answers were the weak part' : low.name === 'Work test' ? 'The work test was the weak part' : why };
}
/** Writes the outcome down. Returns 'hired', 'next' (another round), 'near' (once more tomorrow), 'no', or 'wait' (they will call). */
export function finish(r, j, begun, res, now) { const t = file(r, j); Object.assign(t, { round: begun.round, fails: begun.fails, at: 0, until: 0 }); if (levelOf(j) > 2) { t.answer = { ...res, ready: (dayOf(now) + 1) * DAY + 9 * HOUR }; return 'wait'; } return decide(r, j, res, now); }
export function decide(r, j, res, now) {
  const k = seat(j), t = file(r, j); t.answer = null; if (res.pass) { if (t.round < LEVELS[levelOf(j)].rounds) { t.round++; book(r, j, now); return 'next'; } r.hired.push(k); if (res.raise) r.raise[k] = res.raise; delete r.tries[k]; return 'hired'; }
  if (res.near && !t.again) { t.again = true; t.until = 0; if (levelOf(j) > 1) book(r, j, now); else t.until = (dayOf(now) + 1) * DAY + 7 * HOUR; return 'near'; } refuse(t, j, now); return 'no';
}
/** Seats with an answer that has come in. */
export const answers = (r, now) => Object.keys(r.tries).filter((k) => r.tries[k].answer && r.tries[k].answer.ready <= now);
/** 0 to 100 from the work record alone. */
export function quality(c) { const n = Object.values(c.jobs).reduce((a, b) => a + b, 0), kinds = Object.keys(c.jobs).length, best = Object.values(c.best || {}); return Math.round(Math.min(45, n * 3) + Math.min(25, kinds * 5) + (best.length ? (best.reduce((a, b) => a + b, 0) / best.length) * 20 : 0) + (c.home ? 10 : 0)); }
