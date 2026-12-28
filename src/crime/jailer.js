/** Serving time in the world: the hall you live in, what can be done there and what it brings, trouble, letting you out, and getting out. The rules are in jail.js, the games in yard.js. */
import { arriveOnFoot } from '../arrive.js';
import { dollars, rest, spend } from '../career.js';
import { DAY, HOUR, dayOf, hourOf, dateText, timeText, until } from '../life-sim/clock.js';
import { pass } from '../life-sim/needs.js';
import { planOf } from '../inside/plans.js';
import { JAIL, ORANGE, WORK, TURN, HOLD, AGAIN, LOSE, HELP, KNOWS, days, newJail, left, leftText, idle, worked, today, hole, again, trouble, answer, standing, helped } from './jail.js';
import { missCourt } from './court.js';
import { evidence, hash } from './rules.js';
import { Cards, Lift, Cart, turnOf } from './yard.js';
const packs = (n) => `${n} ${n === 1 ? 'packet' : 'packets'} of noodles`, some = (l) => l[Math.floor(Math.random() * l.length)], TRAY = [{ name: 'Scrambled eggs', fill: 40 }, { name: 'Coffee', fill: 4, wake: 6 }], ALONE = 3, MORE = 5;
const GUARD = ['Keep it moving', 'Work starts at eight. It counts, if you do it well', 'No running in the hall', 'Lights out at nine'], MATE = ['Noodles are money in here. Work, or win them at cards', 'Do your work well and they let you out sooner. A third off, at most', 'People leave you alone once they know you', 'Call your landlord before four weeks are up, or your place is gone', 'Nobody ever looks inside those laundry carts. Did you know that?', 'The food is free. That is the best thing I can say about it'];

export class Jail {
  /** court: the Justice this belongs to. */
  constructor(court) { this.court = court; this.event = 0; }
  get camp() { return this.court.camp; } get I() { return this.camp.inside; } get c() { return this.court.c; } get j() { return this.c?.jail; } get now() { return this.camp.life.minute; }
  /** What the player wears in here, without touching the clothes in the save. */
  static suit(look) { return { ...look, top: 0, legs: 1, hat: 0, bag: 0, suit: { topColour: ORANGE, legsColour: ORANGE } }; }
  /** n: days. to: 'court' while waiting for a hearing. */
  begin(n, to = '') { this.c.jail = newJail(this.now, n, to); this.event = 0; this.enter(); this.camp.save.write(); }
  enter() {
    const C = this.camp, S = C.station; C.dark(); C.putAt(S); C.game.route = null; this.v ||= { name: JAIL, type: 'jail', plan: planOf(JAIL, 'jail', 300), hours: [0, 24], jobs: [], bed: { id: 'bunk', name: 'Your bunk', energy: 90, cost: 0 }, place: {}, jail: this }; this.I.door = { ...S, y: C.player.walker.y }; this.I.show(this.v); C.player.figure.dress(C.look);
  }
  /** Out of the building and back in your own clothes. */
  out(p) { const C = this.camp; this.c.jail = null; this.event = 0; C.dark(); C.putAt(p); C.player.figure.dress(C.look); }

  // ---------------------------------------------------------- time
  /** Nobody starves in here. */
  care() { const l = this.camp.life; l.food = Math.max(l.food, 40); l.energy = Math.max(l.energy, 30); l.clean = Math.max(l.clean, 40); }
  pass(minutes, asleep = false) {
    const C = this.camp, j = this.j, l = C.life, m = Math.min(minutes, left(j, this.now)); C.dark(); C.report({ ...pass(l, m, asleep), low: [] }); if (asleep) { l.energy = Math.max(l.energy, 90); rest(C.c); } this.care(); if (C.c.home && !j.kept && this.now - j.from >= LOSE) { C.c.home = null; this.lost = true; } C.save.write(); if (!left(j, this.now)) this.release();
  }
  release() {
    const C = this.camp, j = this.j, n = Math.max(1, Math.round((this.now - j.from) / DAY)); this.out(C.station); if (j.to) { C.save.write(); return this.court.lawyers(); } const lost = this.lost; this.lost = false; C.save.write(); C.chime(true);
    C.sheet.open({ title: 'You are free', sub: `${dateText(this.now)} at ${timeText(this.now)}`, text: [`You served ${days(n)}.`, j.off >= HOUR ? `Good work took ${this.time(j.off)} off.` : '', lost ? 'Your apartment has gone to somebody else.' : '', 'It is on your record, and some employers will ask.'].filter(Boolean).join(' '), close: 'Walk out' });
  }
  time(m) { return m >= DAY ? days(Math.round(m / DAY)) : `${Math.round(m / HOUR)} hours`; }
  update(live) { const j = this.j; this.care(); if (!live || this.I.busy) return; if (!this.I.on || this.I.v !== this.v) return this.enter(); if (!left(j, this.now)) return this.release(); if (this.event && (this.event -= 0.5) <= 0) { this.event = 0; this.bother(); } }
  shift(n) { const j = this.j; if (!j) return; j.from += n * DAY; j.until += n * DAY; j.day += n; }

  // ---------------------------------------------------------- what E does
  gate() { return { text: 'The gate is locked', sub: `${leftText(this.j, this.now)} to go`, run: () => this.camp.toast(this.j.to ? 'You wait here until your day in court' : 'They open it when your time is up') }; }
  at(s) {
    const j = this.j, C = this.camp, I = this.I; if (!j || I.mine && s.kind !== 'bed') return null; const no = (why, o) => (why ? { ...o, sub: why, run: () => C.toast(why) } : o);
    if (WORK[s.kind]) return no(idle(j, this.now), { text: WORK[s.kind].name, sub: j.to ? 'Four hours, for noodles' : 'Four hours. Good work takes up to half a day off', run: () => this.play(s.kind, turnOf(s.kind), WORK[s.kind].where) });
    switch (s.kind) {
      case 'bed': return { text: s.text, sub: timeText(this.now), run: () => I.lieDown(s, this.v.bed) }; case 'tray': return { text: 'Take a tray', sub: 'Eggs and coffee, free', run: () => I.hand(TRAY) }; case 'phone': return { text: 'Use the phone', sub: 'Your landlord, your lawyer, the commissary', run: () => this.phone() };
      case 'cards': return no(idle(j, this.now, true) || (j.noodles < 1 ? 'You have no noodles to play for' : ''), { text: 'Play twenty-one', sub: `You have ${packs(j.noodles)}`, run: () => this.play('cards', new Cards({ noodles: j.noodles, look: 9 + (dayOf(this.now) * 7) % 40 }), 'Twenty-one') });
      case 'lift': return no(idle(j, this.now, true), { text: 'Lift weights', sub: 'People notice', run: () => this.play('lift', new Lift({}), 'Weights') }); case 'trolley': return j.laundry < KNOWS ? { text: 'A cart full of laundry', sub: 'A truck takes it away every day', run: () => C.toast(j.laundry ? 'One more day in the laundry, and you know when the truck comes' : 'Work in the laundry to find out when the truck comes') } : no(idle({ ...j, did: 0 }, this.now), { text: 'Look at the laundry cart', sub: 'You know when the truck leaves', run: () => this.plan() });
    } return null;
  }
  play(kind, station, title) { this.camp.crime.start({ type: 'jail', kind }, station, title); }
  finished({ kind }, s) {
    const j = this.j, C = this.camp; if (!j) return; if (kind === 'cart') return s.free ? this.escape() : s.caught ? this.alone('A guard pulled the sheets off you.', MORE) : undefined;
    if (WORK[kind]) { if (!s.marks.length) return; const r = worked(j, kind, s.score, this.now); C.toast([`${Math.round(s.score * 100)}%`, r.noodles ? packs(r.noodles) : 'No noodles for that', r.off ? `${this.time(r.off)} off your time` : ''].filter(Boolean).join(', ')); if (kind === 'laundry' && j.laundry === KNOWS) setTimeout(() => this.j && C.toast('You know when the laundry truck leaves now. Nobody looks into the cart'), 3600); this.stir(); return this.pass(TURN); }
    today(j, this.now).games++; if (kind === 'cards') { if (!s.net && !s.mine.length) { j.games--; return; } j.noodles += s.net; if (s.net > 1) j.respect = Math.min(10, j.respect + 1); C.toast(s.net > 0 ? `You won ${packs(s.net)}` : s.net ? `You lost ${packs(-s.net)}` : 'You come out even'); }
    else { if (!s.marks.length) { j.games--; return; } if (s.score > 0.6) j.respect = Math.min(10, j.respect + 1); C.toast(s.score > 0.6 ? 'Somebody nods at you' : 'Nobody saw that, you hope'); } this.stir(); this.pass(HOUR);
  }
  bunk() {
    const C = this.camp, j = this.j, m = left(j, this.now), go = (n) => () => { this.pass(n, true); if (this.j) C.toast(`${timeText(this.now)}, ${dateText(this.now)}. ${leftText(this.j, this.now)} to go`); }, night = until(this.now, 7), rows = [{ text: 'Sleep until 7:00 AM', run: go(night) }]; if (m > 8 * DAY) rows.push({ text: 'Let a week go by', run: go(7 * DAY) }); if (m > night) rows.push({ text: j.to ? 'Wait for your day in court' : 'Serve the rest', note: leftText(j, this.now), run: go(m) });
    C.sheet.open({ title: 'Your bunk', sub: `${timeText(this.now)}, ${dateText(this.now)}`, text: C.c.home && !j.kept && j.from + LOSE < j.until ? 'After four weeks in here your apartment goes to somebody else, unless you call your landlord.' : '', rows, close: 'Get up', quit: () => this.I.getUp() });
  }
  phone() {
    const C = this.camp, c = C.c, j = this.j, short = (n) => (c.cash < n ? `You have ${dollars(c.cash)}` : ''), rows = [{ text: 'Order five packets of noodles', note: '$10', off: short(10), run: () => { spend(c, 10); j.noodles += 5; C.save.write(); C.toast(`You have ${packs(j.noodles)}`); } }];
    if (c.home) rows.push({ text: 'Ask your landlord to hold the apartment', note: dollars(HOLD), off: j.kept ? 'They will hold it' : short(HOLD), run: () => { spend(c, HOLD); j.kept = true; C.save.write(); C.toast('They will hold it for you. Rent still has to be paid'); } });
    if (!j.to) rows.push({ text: 'Have your lawyer ask for less time', note: dollars(AGAIN), off: j.asked ? 'The judge has answered' : short(AGAIN), run: () => { spend(c, AGAIN); const n = again(j, Math.random()); C.save.write(); C.chime(n > 0); C.toast(n ? `The judge took ${days(n)} off` : 'The judge said no'); } }); C.sheet.open({ title: 'The phone', sub: `You have ${dollars(c.cash)}`, rows, close: 'Hang up' });
  }
  talk(p) {
    const C = this.camp, j = this.j; if (p.role === 'guard') return C.toast(some(GUARD)); const d = dayOf(this.now), rows = j.noodles && j.gave !== d ? [{ text: 'Give them a packet of noodles', note: `You have ${j.noodles}`, run: () => { j.noodles--; j.gave = d; j.respect = Math.min(10, j.respect + 1); C.save.write(); C.toast('They will remember that'); } }] : []; C.sheet.open({ title: 'Somebody from another cell', sub: `To them you are: ${standing(j).toLowerCase()}`, text: some(MATE), rows, close: 'Walk on' });
  }
  /** Behind the I key. */
  card() { const j = this.j, C = this.camp; C.sheet.open({ title: JAIL, sub: `${leftText(j, this.now)} to go`, text: [j.to ? 'You are waiting for your day in court.' : `You were given ${days(j.days)}.${j.off >= HOUR ? ` Good work has taken ${this.time(j.off)} off so far, and it can be a third at most.` : ' Good work takes up to a third off.'}`, `You have ${packs(j.noodles)}. ${standing(j)}.`].join(' '), rows: C.c.record.length ? [{ text: 'Your court record', run: () => this.court.show() }] : [], close: 'Close' }); return true; }
  get goal() { const j = this.j; return { text: j.to ? 'Waiting for court' : 'Serve your time', note: `${leftText(j, this.now)} to go${j.off >= HOUR ? `, ${this.time(j.off)} off for work` : ''}`, part: 1 - left(j, this.now) / (j.until - j.from) }; }

  // ---------------------------------------------------------- trouble
  /** Something was done today, and somebody may have noticed. */
  stir() { if (Math.random() < trouble(this.j)) this.event = 2; }
  bother() {
    const j = this.j, go = (how) => () => { const r = answer(j, how, Math.random()); if (r.hole) return this.alone(`${r.text}.`, 0, 1); this.camp.save.write(); this.camp.toast(r.text); }; this.camp.sheet.open({ title: 'Somebody stands in your way', sub: `You have ${packs(j.noodles)}`, text: '"Two packets. Then you can walk past."', rows: [{ text: 'Pay them', note: 'Two packets', off: j.noodles < 2 ? `You have ${j.noodles}` : '', run: go('pay') }, { text: 'Stand your ground', note: j.respect >= 3 ? 'They have heard of you' : 'It could go wrong', run: go('stand') }, { text: 'Tell a guard', note: 'Nobody likes that', run: go('tell') }], close: 'Turn round and go', quit: () => { j.respect = Math.max(-5, j.respect - 1); } });
  }
  /** A cell alone, and what was worked off is gone. */
  alone(why, more = 0, n = ALONE) { const j = this.j, had = j.off; hole(j, more); this.event = 0; this.pass(n * DAY, true); if (!this.j) return; this.camp.sheet.open({ title: 'A cell alone', sub: `${days(n)} later`, text: `${why}${had >= HOUR ? ` The ${this.time(had)} you had worked off are gone.` : ''}${more && !j.to ? ` The judge added ${days(more)}.` : ''} ${leftText(j, this.now)} to go.`, close: 'Go on' }); }

  // ---------------------------------------------------------- the way out
  plan() {
    const C = this.camp, j = this.j, go = (help) => () => { if (help && j.respect < 5) j.noodles -= HELP; C.save.write(); this.play('cart', new Cart({ help }), 'The laundry'); };
    C.sheet.open({ title: 'The laundry cart', sub: 'The truck is at the door', text: `Under the sheets there is room for one person. If they catch you it is ${days(ALONE)} in a cell alone, and ${days(MORE)} more. If it works, every officer in Bothell will look for you.`, rows: [{ text: 'Get into the cart', note: 'The guard is awake', run: go(false) }, { text: 'Have somebody talk to the guard first', note: j.respect >= 5 ? 'They like you' : `${HELP} packets`, off: helped(j) ? '' : `${HELP} packets, and you have ${j.noodles}`, run: go(true) }], close: 'Leave it' });
  }
  escape() {
    const C = this.camp, c = this.c, j = this.j, S = C.station, w = C.w, L = C.crime.law, rest1 = Math.max(1, Math.ceil(left(j, this.now) / DAY)), k = c.case; const far = w.pois.filter((p) => p[1] === 'shop' && Math.hypot(p[2] - S.x, p[3] - S.z) > 900 && Math.hypot(p[2] - S.x, p[3] - S.z) < 1700), p = far[Math.floor(hash(this.now) * far.length)], q = p ? arriveOnFoot(w, C.ground, C.roads, p[2], p[3]) : S;
    this.out(q); if (j.to && k) missCourt(k, this.now); else c.watch = { until: this.now + 400 * DAY, days: rest1 }; evidence(c, 'officer', 'escape', 1, this.now, JAIL); L.commit('escape', JAIL, true); L.wake(4); Object.assign(L, { told: { top: 'T-shirt', topColour: ORANGE, legs: 'Work trousers', legsColour: ORANGE, masked: false, car: null, bike: false }, last: { x: S.x, z: S.z }, seen: false, unseen: 4, coming: 60 }); C.save.write();
    C.sheet.open({ title: 'You are out', sub: p ? `Behind ${p[0]}` : '', text: `The truck stops and you climb out, in clothes from the pile. They have just counted, and one is missing. Police look for somebody in orange, so keep your distance until they give up. ${j.to ? 'Your case is still open.' : `The ${days(rest1)} you had left wait for you if you are ever convicted again.`}`, close: 'Go' });
  }
}
