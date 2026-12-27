/** Interviews in the world: asking at the door, turning up on time, the talk and the try-out, and the call that follows. */
import { ALL_JOBS, jobOf, closed, dollars, shiftPay } from '../career.js';
import { tryout } from '../work/kits.js';
import { HOUR, dateText, timeText } from './clock.js';
import { pass } from './needs.js';
import { sporty } from '../looks.js';
import { LEVELS, levelOf, seat, seeded, hired, raiseOf, standing, book, start, impression, judge, finish, decide, answers, quality } from './resume.js';
import { makeRound, Talk } from './interview.js';
const $ = (s) => document.querySelector(s), ROLES = Object.fromEntries(ALL_JOBS.map((j) => [j.id, j.role])), NOTICE = 3 * HOUR, when = (m) => `${dateText(m)} at ${timeText(m)}`, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
/** The job behind a seat such as 'pub' or 't-barista@Starbucks'. */
export const jobAtSeat = (k) => { const i = k.indexOf('@'), j = jobOf(i < 0 ? k : k.slice(0, i)); return j && i > 0 ? { ...j, place: k.slice(i + 1) } : j; };

export class Hiring {
  /** camp: the Campaign this belongs to. */
  constructor(camp) { this.camp = camp; this.at = null; this.told = 0; $('#result-ok').onclick = () => camp.boardClosed(); }
  get r() { return this.camp.c.resume; }
  get now() { return this.camp.life.minute; }
  state(j) { return standing(this.r, j, this.now); }
  /** What a shift brings on a normal day, with any better starting pay. */
  pay(j) { return Math.round((j.kind === 'shift' ? shiftPay(j, 0.7) : j.pay) * raiseOf(this.r, j)); }
  /** What to say at the door, or null for someone who works there. stop: nothing can be done here now. */
  door(j) {
    const s = this.state(j), t = this.r.tries[seat(j)], L = LEVELS[levelOf(j)]; if (s === 'in') return null; const role = j.role.toLowerCase();
    return { now: L === LEVELS[1] ? { text: `Ask for work: ${j.role}`, sub: 'A short talk and a try-out, on the spot' } : { text: `Go in for your interview: ${j.role}`, sub: L.rounds > 1 ? `Round ${t?.round || 1} of ${L.rounds}. You need ${L.pass} points of 100` : `You need ${L.pass} points of 100` }, book: { text: `Ask for an interview: ${j.role}`, sub: `${j.place}, about ${dollars(this.pay(j))} a shift` }, early: { text: 'Wait for your interview', sub: `It starts at ${timeText(t?.at)}` }, missed: { text: 'Ask for a new time', sub: `You missed your interview for ${role}` }, booked: { text: 'You have an interview here', sub: `Come back ${when(t?.at)}`, stop: true }, wait: { text: 'They are still deciding', sub: `They will call after ${when(t?.answer?.ready)}`, stop: true }, shut: { text: t?.fails ? `They said no: ${j.role}` : `One more try: ${j.role}`, sub: `${t?.fails ? 'Try again' : 'Come back'} from ${dateText(t?.until || 0)}`, stop: true } }[s];
  }
  /** The same for a line on the job board, or '' when there is nothing to add. */
  line(j) { const t = this.r.tries[seat(j)]; return { in: levelOf(j) ? 'You work here' : '', now: levelOf(j) > 1 ? `Your interview is now, until ${timeText(t?.at + 10)}` : 'Walk in and ask', book: 'Interview needed', booked: `Interview ${when(t?.at)}`, early: `Interview ${when(t?.at)}`, missed: 'You missed your interview. Ask for a new time', wait: 'They will call you', shut: `They said no. Try again from ${dateText(t?.until || 0)}` }[this.state(j)]; }
  /** E at the door of a place where you do not work yet. */
  ask(j) {
    const s = this.state(j), t = this.r.tries[seat(j)], d = this.door(j), C = this.camp; if (d.stop) return C.toast(d.sub); if (s === 'book' || s === 'missed') { const at = book(this.r, j, this.now); C.chime(false); C.toast(`Interview for ${j.role.toLowerCase()}: ${when(at)}. Come clean and on time`); C.save.write(); return; }
    if (s === 'early') { C.dark(); C.report(pass(C.life, Math.max(0, t.at - this.now))); } this.go(j);
  }
  go(j) {
    const C = this.camp, r = this.r, L = levelOf(j), begun = start(r, j, this.now), first = impression(L, { late: begun.late, clean: C.life.clean, sporty: sporty(C.save.slot.look), quality: quality(C.c) }); this.at = { j, begun, first, talk: null }; C.save.write(); this.talk(j, makeRound(j, { round: begun.round, n: begun.n, seed: r.seed, career: C.c, roles: ROLES }), LEVELS[L].rounds > 1 ? `Interview ${begun.round} of ${LEVELS[L].rounds}` : 'Interview');
  }
  talk(j, round, name, practice = false) { const L = levelOf(j) || 1; this.camp.target = null; this.camp.openWork(new Talk(round, { level: L, pass: LEVELS[L].pass, practice, look: Math.floor(seeded(seat(j))() * 60), title: `${j.role}, ${dollars(this.pay(j))} ${j.kind === 'shift' ? 'a shift' : 'and up'}` }), `${name}: ${j.role}, ${j.place}`); }
  /** The talk or the try-out has ended. */
  next(station) {
    const C = this.camp, a = this.at, { j } = a, r = this.r; if (a.practice) { this.at = null; C.report(pass(C.life, HOUR)); C.save.write(); return this.show({ j, title: 'Practice interview', said: station.score > 0.85 ? 'You are ready for the real thing.' : station.score > 0.6 ? 'Not bad. Listen closely, and match what the ad asks for.' : 'Come back and practice as often as you like.', parts: [{ name: 'Questions', got: Math.round(station.score * 45), of: 45 }] }); }
    if (a.talk === null) { a.talk = station.score; C.openWork(tryout(j, { n: a.begun.n, rnd: seeded(`${r.seed}|${seat(j)}|work|${a.begun.round}|${a.begun.n}`) }), `Try-out: ${j.role}, ${j.place}`); C.toast('Good. Now show them how you work'); return; }
    this.at = null; C.dark(); C.report(pass(C.life, levelOf(j) > 1 ? HOUR : HOUR / 2)); const res = judge(levelOf(j), a.talk, station.score, a.first); this.tell(j, res, finish(r, j, a.begun, res, this.now)); C.save.write();
  }
  /** Walking out. The attempt was written down as a no when it began. */
  walkOut() { const a = this.at; this.at = null; this.camp.save.write(); this.camp.toast(a.practice ? 'Practice over' : `You walked out. ${a.j.place} will not see you again before ${dateText(this.r.tries[seat(a.j)].until)}`); }
  tell(j, res, out) {
    const t = this.r.tries[seat(j)], L = LEVELS[levelOf(j)], more = raiseOf(this.r, j) - 1, said = { hired: `You got the job${more ? `, and they start you at ${Math.round(more * 100)}% more pay` : ''}. Ask at the same counter to start a shift.`, next: `You are through. Round ${t?.round} of ${L.rounds} is ${when(t?.at)}.`, near: `So close. They will see you once more ${t?.at ? when(t.at) : 'tomorrow'}.`, no: `They said no. You can try again from ${dateText(t?.until || 0)}.`, wait: `Thank you for coming in. They will call you after ${when(t?.answer?.ready || 0)}.` }[out];
    if (out === 'hired' || out === 'next') this.camp.chime(true); this.show({ j, said, good: out === 'hired' || out === 'next', ...(out === 'wait' ? {} : { res, parts: res.parts }) });
  }
  show({ j, title = '', said, good, res, parts = [] }) {
    $('#result-name').textContent = title || j.role; $('#result-place').textContent = title ? j.role : j.place; $('#result-said').textContent = said; $('#result').classList.toggle('good', !!good); $('#result-sum').textContent = res ? `${res.points} points. You needed ${res.mark}. ${res.weak}.` : ''; $('#result-sum').hidden = !res;
    $('#result-parts').replaceChildren(...parts.map((p) => { const e = el('label'), o = el('div'), u = el('u'); u.style.width = `${Math.round((p.got / p.of) * 100)}%`; o.append(u); e.append(el('span', '', p.name), el('i', '', `${p.got} of ${p.of}`), o); return e; })); this.camp.openResult(); $('#result-ok').focus();
  }

  // ---------------------------------------------------------- practice
  /** What to practise for: the next interview booked, then the last no, then the best job within reach. */
  goal() { const C = this.camp, T = this.r.tries, by = (f, v) => Object.keys(T).filter((k) => f(T[k])).sort((a, b) => v(T[a]) - v(T[b])).map(jobAtSeat)[0]; return by((t) => t.at > this.now, (t) => t.at) || by((t) => t.until, (t) => -t.until) || C.places.flatMap((p) => p.jobs).filter((j) => !hired(this.r, j) && !closed(C.c, j, C.cars)).sort((a, b) => levelOf(b) - levelOf(a))[0] || jobOf('coffee'); }
  /** Made from another seed, so it gives nothing away about the real one. */
  practice() { const j = this.goal(); this.at = { j, practice: true }; this.talk(j, makeRound(j, { n: Math.floor(this.now), seed: this.r.seed + 1, career: this.camp.c, roles: ROLES }), 'Practice', true); }

  // ---------------------------------------------------------- every now and then
  spot(k) { const C = this.camp, i = k.indexOf('@'); return i < 0 ? C.places.find((p) => p.jobs.some((j) => j.id === k)) : [...C.works, ...C.eats].find((p) => p.name.slice(0, 80 - i - 1) === k.slice(i + 1)); }
  update() {
    const C = this.camp, r = this.r; for (const k of Object.keys(r.tries)) { const t = r.tries[k], left = t.at - this.now; if (left > 0 && left < NOTICE && this.told !== t.at) { this.told = t.at; const p = this.spot(k); if (!p) continue; C.toast(`Interview at ${timeText(t.at)}: ${p.name}`); if (!C.c.run && Math.hypot(p.x - C.player.body.x, p.z - C.player.body.z) > 40) C.setRoute({ x: p.x, z: p.z, name: p.name }); } }
    // the phone only rings while the player stands still or walks
    const [k] = C.player.walking && !C.c.run ? answers(r, this.now) : [], j = k && jobAtSeat(k); if (!j) return; const res = r.tries[k].answer; this.tell(j, res, decide(r, j, res, this.now)); C.save.write();
  }
}
