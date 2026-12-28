/**
 * What follows an arrest in the campaign: charges, how strong the case is, bail, lawyers, the sentence, and the record that stays.
 * Rules only, no drawing, so it runs in Node. The offences and amounts are simplified for the game and are not legal advice.
 */
import { CRIMES } from './rules.js';
import { DAY, HOUR, dayOf } from '../life-sim/clock.js';
/** Kinds of offence, small to large: { name, bail in dollars or null for none at all, clean days before it can be cleared or null for never }. */
export const CLASSES = { small: { name: 'Misdemeanor', bail: 0, clear: 10 }, gross: { name: 'Gross misdemeanor', bail: 400, clear: 15 }, felony: { name: 'Felony', bail: 2500, clear: 45 }, grave: { name: 'Serious felony', bail: 9000, clear: 90 }, worst: { name: 'Most serious felony', bail: null, clear: null } };
const C = (name, cls, tag, days, fine) => ({ name, cls, tag, days, fine });
/** By the names law.js uses. days and fine: a first conviction after a trial, before the judge looks at anything else. */
export const CHARGES = {
  shoplift: C('Shoplifting', 'gross', 'theft', 3, 150), dash: C('Leaving without paying', 'small', 'theft', 2, 120), pickpocket: C('Theft from a person', 'gross', 'theft', 5, 250), package: C('Package theft', 'gross', 'theft', 4, 200), bike: C('Bicycle theft', 'gross', 'theft', 7, 350), goods: C('Having stolen property', 'small', 'theft', 2, 150),
  burglary: C('Burglary', 'felony', 'theft', 24, 900), robbery: C('Robbery', 'grave', 'violent', 45, 1800),
  theft: C('Car theft', 'felony', 'theft', 30, 1200), alarm: C('Attempted car theft', 'gross', 'theft', 8, 400), assault: C('Assault', 'gross', 'violent', 10, 500), runDown: C('Hitting a person with a car', 'felony', 'violent', 40, 1500), hitRun: C('Leaving the scene of a crash', 'gross', 'driving', 6, 500), killed: C('Killing a person', 'worst', 'violent', 240, 5000),
  copDown: C('Killing an officer', 'worst', 'violent', 360, 8000), officer: C('Assault on an officer', 'felony', 'violent', 35, 1200), ram: C('Ramming a patrol car', 'grave', 'violent', 60, 2500), flee: C('Fleeing from police', 'felony', 'driving', 20, 900), resist: C('Resisting arrest', 'small', 'order', 3, 200), skip: C('Failure to appear in court', 'gross', 'order', 6, 400), escape: C('Escape from jail', 'felony', 'order', 25, 800),
};
const RANK = Object.keys(CLASSES), rank = (type) => RANK.indexOf(CHARGES[type].cls), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const isFelony = (type) => rank(type) > 1;
/** The heaviest charge first. */
export const heaviest = (types) => [...types].sort((a, b) => rank(b) - rank(a) || CHARGES[b].days - CHARGES[a].days);

// ---------------------------------------------------------- the case
/** What kind of evidence a line in the case file is, and of which crime. */
const HEADS = { 'Camera footage': 'camera', 'A witness': 'witness', 'An officer saw it': 'officer', 'Your license plate': 'plate', 'The victim': 'victim' };
export function readLine(l) { const i = l.what.indexOf(': '), rest = l.what.slice(i + 2), type = Object.keys(CRIMES).find((k) => rest.startsWith(CRIMES[k].text)); return type && has(HEADS, l.what.slice(0, i)) ? { kind: HEADS[l.what.slice(0, i)], type, place: rest.slice(CRIMES[type].text.length + 2), w: clamp(l.pts / CRIMES[type].weight / 34, 0.12, 0.8) } : null; }
/**
 * The case after an arrest. file: the police file. types: offences of this chase. goods: how many stolen things were found.
 * ran: seconds spent running from police who could see it; giving up at once is remembered in court. Each piece of evidence: { kind, type, place, w }.
 */
export function newCase({ file, types = [], goods = 0, ran = 0, onFoot = true, minute = 0, was = null }) {
  const bits = [...(was?.bits || []), ...file.lines.map(readLine).filter(Boolean)], got = new Set([...(was?.types || []), ...bits.map((b) => b.type), ...types.filter((t) => has(CHARGES, t))]); if (ran > 12) got.add(onFoot ? 'resist' : 'flee'); if (goods) { const t = heaviest([...got].filter((k) => CHARGES[k].tag === 'theft'))[0]; if (!t) got.add('goods'); bits.push({ kind: 'goods', type: t || 'goods', place: '', w: 0.45 }); }
  for (const t of got) if (!bits.some((b) => b.type === t)) bits.push({ kind: 'officer', type: t, place: '', w: 0.75 }); // only the police know of it, and they saw it
  return { types: heaviest(got), bits: bits.slice(-16), at: Math.round(minute), stage: 'booked', gave: ran <= 12 && !was, said: 'silent', bail: 0, paid: 0, date: 0, lawyer: 'public', skips: was?.skips || 0, served: 0, mug: 0 };
}
/** 0 to 1 for one charge: how sure a jury would be with nothing said against it. */
export const strength = (k, type) => clamp(k.bits.reduce((a, b) => a + (b.type === type ? b.w : 0), 0));
export const caseWords = (v) => (v > 0.75 ? 'Very strong' : v > 0.5 ? 'Strong' : v > 0.3 ? 'Could go either way' : 'Weak');

// ---------------------------------------------------------- bail
export const convictions = (record) => record.filter((r) => !r.gone && (r.outcome === 'convicted' || r.outcome === 'plea'));
/** Dollars; 0 to be let go on a promise to come back; null to be held until court. */
export function bailFor(k, record) {
  if (k.types.some((t) => CLASSES[CHARGES[t].cls].bail === null) || k.skips > 1) return null; const n = convictions(record).length, sum = k.types.reduce((a, t, i) => a + CLASSES[CHARGES[t].cls].bail * (i ? 0.35 : 1), 0); if (!k.skips && !n && !isFelony(k.types[0])) return 0; return Math.round((Math.max(200, sum) * (1 + 0.35 * n) * (1 + k.skips)) / 50) * 50;
}
export const BOND = 0.1; // what a bail bond office keeps, for good
/** Ten in the morning on a weekday, two days on or more. */
export function courtDate(minute) { let d = dayOf(minute) + 2; while (d % 7 > 4) d++; return d * DAY + 10 * HOUR; }
export const OPEN = 2 * HOUR, SHUT = 7 * HOUR; // let in from eight, and marked as missing after five
/** none, far, near (the day before), now or missed. */
export function dateState(k, now) { if (!k?.date || k.stage !== 'out') return 'none'; return now > k.date + SHUT ? 'missed' : now >= k.date - OPEN ? 'now' : now >= k.date - DAY ? 'near' : 'far'; }
/** The day came and went: bail money is gone, and there is one more charge. */
export function missCourt(k, minute) { k.skips++; k.paid = 0; k.stage = 'missed'; if (!k.types.includes('skip')) { k.types.push('skip'); k.bits.push({ kind: 'officer', type: 'skip', place: '', w: 0.8 }); } k.types = heaviest(k.types); k.at = Math.round(minute); }

// ---------------------------------------------------------- lawyers and judges
export const LAWYERS = { public: { name: 'Public defender', cost: 0, skill: 0.35, note: 'Free, and has forty other cases' }, main: { name: 'Main Street Legal', cost: 600, skill: 0.6, note: 'Knows this court well' }, alder: { name: 'Alder & Finch', cost: 3500, skill: 0.88, note: 'The best in the county' } };
export const JUDGES = [{ name: 'Judge Okafor', look: 21, k: 1.25, first: 1, word: 'Tough on everybody' }, { name: 'Judge Moreau', look: 8, k: 0.95, first: 0.6, word: 'Kind to first offenders' }, { name: 'Judge Lindqvist', look: 33, k: 1, first: 1, word: 'Goes by the book' }];
export const judgeOf = (k) => JUDGES[Math.floor(k.at / 7) % JUDGES.length];

// ---------------------------------------------------------- the sentence
/**
 * guilty: the charges it is for. how: 'trial', 'plea' (guilty to all of it) or 'deal' (guilty to the heaviest only).
 * Returns { days to serve, fine, watch: days of probation, held: days that wait for the next arrest }.
 */
export function sentence(k, guilty, how, record) {
  if (!guilty.length) return { days: 0, fine: 0, watch: 0, held: 0 }; const n = convictions(record).length, J = judgeOf(k), l = heaviest(guilty), sum = (f) => l.reduce((a, t, i) => a + CHARGES[t][f] * (i ? 0.4 : 1), 0), f = J.k * (n ? 1 + 0.4 * Math.min(4, n) : J.first) * { trial: 1, plea: 0.7, deal: 0.6 }[how] * (k.said === 'confessed' ? 0.75 : k.said === 'lied' ? 1.1 : 1) * (k.gave ? 0.85 : 1), days = Math.max(1, Math.round(sum('days') * f)), fine = Math.round((sum('fine') * Math.min(2, f)) / 10) * 10;
  if (!n && !isFelony(l[0]) && !k.skips) return { days: 0, fine, watch: 14, held: days }; return { days: Math.max(0, days - k.served), fine, watch: isFelony(l[0]) ? 30 : 14, held: 0 };
}
/** What a prosecutor offers before a trial: only the heaviest charge, for less. */
export const dealFor = (k, record) => ({ type: k.types[0], ...sentence(k, [k.types[0]], 'deal', record) });

// ---------------------------------------------------------- the record
const MOST = 60; const OUT = { convicted: 'Found guilty', plea: 'Pleaded guilty', acquitted: 'Not guilty', dismissed: 'Dropped' };
export const outcomeText = (r) => (r.gone ? 'Cleared' : OUT[r.outcome]);
/** Writes the end of a case down. outcomes: { type: outcome }. */
export function close(record, k, outcomes, s, minute, look = '') { let first = true; for (const t of k.types) { const o = outcomes[t] || 'dismissed', bad = o === 'convicted' || o === 'plea'; record.push({ type: t, at: Math.round(minute), outcome: o, days: bad && first ? s.days || s.held : 0, fine: bad && first ? s.fine : 0, look, face: k.mug, gone: false }); if (bad) first = false; } while (record.length > MOST) record.splice(Math.max(0, record.findIndex((r) => r.gone || r.outcome === 'dismissed' || r.outcome === 'acquitted')), 1); }
export const cleanRecord = (l) => (Array.isArray(l) ? l : []).filter((r) => r && typeof r === 'object' && has(CHARGES, r.type) && has(OUT, r.outcome)).slice(-MOST).map((r) => ({ type: r.type, at: num(r.at, 1e8), outcome: r.outcome, days: num(r.days, 9999), fine: num(r.fine, 1e6), look: typeof r.look === 'string' && /^[0-9a-z]{0,40}$/.test(r.look) ? r.look : '', face: num(r.face, 2), gone: r.gone === true }));
const num = (v, m) => (Number.isFinite(v) && v > 0 ? Math.min(m, Math.round(v)) : 0);
const KINDS = [...Object.values(HEADS), 'goods', 'words'], STAGES = ['booked', 'bail', 'held', 'out', 'missed'];
export function cleanCase(k) {
  if (!k || typeof k !== 'object' || !Array.isArray(k.types)) return null; const types = [...new Set(k.types.filter((t) => has(CHARGES, t)))]; if (!types.length) return null;
  const bits = (Array.isArray(k.bits) ? k.bits : []).filter((b) => b && KINDS.includes(b.kind) && types.includes(b.type)).slice(-16).map((b) => ({ kind: b.kind, type: b.type, place: typeof b.place === 'string' ? b.place.replace(/[\p{C}]+/gu, ' ').slice(0, 90) : '', w: Number.isFinite(b.w) ? clamp(b.w) : 0.3 }));
  return { types: heaviest(types), bits, at: num(k.at, 1e8), stage: STAGES.includes(k.stage) ? k.stage : 'bail', gave: k.gave === true, said: ['silent', 'lied', 'confessed'].includes(k.said) ? k.said : 'silent', bail: k.bail === null ? null : num(k.bail, 1e6), paid: num(k.paid, 1e6), date: num(k.date, 1e8), lawyer: has(LAWYERS, k.lawyer) ? k.lawyer : 'public', skips: num(k.skips, 9), served: num(k.served, 999), mug: num(k.mug, 2) };
}
export const newWatch = () => ({ until: 0, days: 0 }), cleanWatch = (w) => ({ until: num(w?.until, 1e8), days: num(w?.days, 999) });
/** Why a conviction cannot be cleared yet, or ''. Any later one starts the wait again. */
export const FEE = 500;
export function clearable(record, r, now, busy = false) { const wait = CLASSES[CHARGES[r.type].cls].clear; if (wait === null) return 'This one stays for good'; if (busy) return 'Not with a case still open'; const last = Math.max(...convictions(record).map((q) => q.at + q.days * DAY)), left = Math.ceil((last + wait * DAY - now) / DAY); return left > 0 ? `${left} more ${left === 1 ? 'day' : 'days'} without trouble` : ''; }

// ---------------------------------------------------------- what employers think of it
/** Rules by job id: 'any' hires everyone. The rest follow from the kind of work. */
const RULES = { any: ['bags', 'kitchen', 'coffeebeans', 'subs', 'teriyaki', 'pizza', 'deli', 'coffee', 't-dishes', 't-wash', 't-thrift', 't-burgers', 't-pizza', 't-teriyaki', 't-tacos', 't-tires', 't-mechanic', 't-tea', 't-scoops', 't-barista', 't-bikes'], clean: ['t-teller', 't-pharmacy', 't-director', 't-lab', 'medical'], violent: ['library', 't-page', 't-vet', 't-server', 'pub', 'games'], felony: ['helpdesk', 'tech', 'lead', 'depot', 't-code', 't-electric'] };
export const ruleOf = (j) => Object.keys(RULES).find((k) => RULES[k].includes(j.id)) || 'theft';
/** Why this employer will not have somebody with this record, or ''. */
export function turnedDown(record, j) { if (!record?.length) return ''; const l = convictions(record), r = ruleOf(j); if (!l.length || r === 'any') return ''; const f = l.some((q) => isFelony(q.type)), t = l.some((q) => CHARGES[q.type].tag === 'theft'), v = l.some((q) => CHARGES[q.type].tag === 'violent'); return r === 'clean' ? 'They only hire people with a clean record' : r === 'theft' && t ? 'They do not hire anyone convicted of theft' : v && r !== 'theft' ? 'They do not hire anyone convicted of violence' : f && r === 'felony' ? 'They do not hire anyone with a felony' : ''; }

// ---------------------------------------------------------- what is said in court
/** For each kind of evidence, three things that may be wrong with it: [what is said, the answer to that]. */
export const FLAWS = {
  camera: [['The camera is above the door, so we see them from behind.', 'It never shows a face'], ['Its clock runs an hour late, but it is them.', 'The time on it is wrong'], ['It takes one picture every five seconds.', 'Too much is missing between the pictures']],
  witness: [['It was getting dark, but I know what I saw.', 'It was too dark to see a face'], ['I was on the other side of the road.', 'That is too far away to be sure'], ['I looked up when I heard the noise.', 'So you did not see how it began']],
  officer: [['I went round the corner after them and there they were.', 'You lost sight of them at the corner'], ['I wrote my report the next morning.', 'You wrote it down a day late'], ['The clothes were dark, as in the report.', 'Half the town wears dark clothes']],
  plate: [['That car was parked right outside.', 'A parked car does not say who drove it'], ['We could read five of the seven characters.', 'Part of a plate fits many cars'], ['It drove past a little before.', 'Driving past is not a crime']],
  victim: [['It all happened so fast.', 'There was no time to see a face'], ['The officer showed me one photo and I said yes.', 'One photo is not a choice'], ['My friend told me what they looked like.', 'Your friend saw it, and you did not']],
  goods: [['They could not show me a receipt.', 'Nobody keeps every receipt'], ['It is the same model as the one that is missing.', 'There are thousands of that model'], ['The serial number was scratched off.', 'Then nobody can say whose it was']],
  words: [['They told us after four hours in that room.', 'After four hours people say anything'], ['They asked for a lawyer, and then we talked some more.', 'You had to stop when they asked'], ['I wrote down roughly what was said.', 'Those are your words, not theirs']],
};
const WEAK = ['That is simply not true', 'Everybody makes mistakes', 'They are a good person, really', 'I do not like your tone'];
export const WHO = { camera: 'The shop owner', witness: 'A witness', officer: 'The officer', plate: 'The officer', victim: 'The victim', goods: 'The officer who searched you', words: 'The detective' };
/** The strongest pieces first, up to five: each with what is said and four answers, one of them right. */
export function hearing(k, rnd) {
  const mix = (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return [...k.bits].sort((a, b) => rank(b.type) - rank(a.type) || b.w - a.w).slice(0, 5).map((bit) => { const l = FLAWS[bit.kind], n = Math.floor(rnd() * l.length); return { bit, who: WHO[bit.kind], text: l[n][0], cards: mix([...l.map((q, i) => ({ text: q[1], v: i === n ? 1 : 0.15 })), { text: WEAK[Math.floor(rnd() * WEAK.length)], v: 0 }]) }; });
}
/** What is left of a piece of evidence. v: how good the answer was, 0 to 1. Even a silent client has a lawyer. */
export const weigh = (bit, v, skill) => bit.w * (1 - 0.72 * v) * (1 - 0.3 * skill);
/** Six people, each needing to be this sure. Four of them decide. */
export const jury = (rnd) => Array.from({ length: 6 }, () => 0.36 + rnd() * 0.28);
export const verdict = (sure, minds) => minds.filter((m) => sure > m).length >= 4;

// ---------------------------------------------------------- what a detective says
const PLACES = ['the bus stop on Bothell Way', 'the parking lot in Kenmore', 'the back of the pizza place', 'the park by the river', 'the gas station in Canyon Park'], SAY = { camera: 'We have you on camera', witness: 'Somebody saw you', officer: 'Our own officer saw you', plate: 'We have your license plate', victim: 'The victim picked you out', goods: 'We found it on you' };
/** Three claims. real: it is in the file, and the place is right. The others are made up, with a place where nothing happened. */
export function claims(k, rnd) {
  const real = k.bits.filter((b) => b.kind !== 'words').sort(() => rnd() - 0.5), out = [], used = new Set(); for (let i = 0; i < 3; i++) { const b = real[i % real.length], t = b.type, sure = i < real.length && (i === 0 ? rnd() < 0.7 : rnd() < 0.5), kinds = ['camera', 'witness', 'plate'].filter((q) => !k.bits.some((c) => c.kind === q && c.type === t)), kind = sure || !kinds.length ? b.kind : kinds[Math.floor(rnd() * kinds.length)]; let place = b.place; if (!sure) do place = PLACES[Math.floor(rnd() * PLACES.length)]; while (used.has(place)); used.add(place); out.push({ real: sure, type: t, kind, text: `${SAY[kind]}. ${CHARGES[t].name}${place ? `, ${place}` : ''}` }); } return out;
}
/** An answer's effect on the case: 'silent', 'lie', 'yes'. Returns what happened: 'caught', 'fooled', 'admitted' or ''. */
export function reply(k, c, how) {
  if (how === 'yes') { k.said = 'confessed'; k.bits.push({ kind: 'words', type: c.type, place: '', w: 0.7 }); if (k.bits.length > 16) k.bits.shift(); return 'admitted'; } if (how !== 'lie') return '';
  if (c.real) { if (k.said === 'silent') k.said = 'lied'; const b = k.bits.find((q) => q.type === c.type); if (b) b.w = clamp(b.w + 0.12); return 'caught'; } const b = k.bits.filter((q) => q.type === c.type).sort((p, q) => q.w - p.w)[0]; if (b) b.w = Math.max(0.05, b.w - 0.14); return 'fooled';
}
