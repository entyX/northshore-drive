/** From an arrest to the end of the case, in the world: the station, bail, the court date, the hearing, the sentence, and the record. The rules are in court.js. */
import { arriveOnFoot } from '../arrive.js';
import { dollars, arrest, charge, rest, spend } from '../career.js';
import { packLook } from '../looks.js';
import { DAY, HOUR, dateText, timeText } from '../life-sim/clock.js';
import { jail, pass } from '../life-sim/needs.js';
import { seeded } from '../life-sim/resume.js';
import { settle } from './rules.js';
import { CHARGES, CLASSES, LAWYERS, BOND, FEE, SHUT, newCase, bailFor, courtDate, dateState, missCourt, sentence, dealFor, close, convictions, clearable, outcomeText, heaviest } from './court.js';
import { Custody, Hearing, names, days } from './trial.js';
import { Jail } from './jailer.js';
const hyp = Math.hypot, COURT = { name: 'Bothell Municipal Court', at: [-1003, -100] }, when = (m) => `${dateText(m)} at ${timeText(m)}`, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export class Justice {
  /** g: the Crime this belongs to. */
  constructor(g) { this.g = g; this.jail = new Jail(this); this.t = 0; this.told = 0; const p = g.w.pois.find((q) => q[0] === COURT.name) || [0, 0, ...COURT.at], s = arriveOnFoot(g.w, g.ground, g.roads, p[2], p[3]); this.door = { x: s.x, z: s.z, h: s.h }; this.mark = g.camp.makeMark(this.door, 'court'); this.mark.visible = false; }
  get camp() { return this.g.camp; } get c() { return this.g.c; } get k() { return this.c?.case; } get now() { return this.camp.life.minute; } get record() { return this.camp.c.record; }
  get state() { return dateState(this.k, this.now); }
  /** Taken in. e: what law.js knows: { types, ran, onFoot }. turned: they came by themselves. */
  begin(e = {}, turned = false) {
    const c = this.c, C = this.camp, was = c.case, k = newCase({ file: c.file, types: e.types, goods: c.goods.length, ran: e.ran || 0, onFoot: e.onFoot !== false, minute: this.now, was }), n = settle(c); this.g.calls = []; arrest(C.c); C.game.route = null; C.hiring.at = null; if (turned) k.gave = true;
    if (!k.types.length) { C.dark(); C.report(jail(C.life)); rest(C.c); C.putAt(C.station); C.save.write(); return C.sheet.open({ title: 'Free to go', sub: when(this.now), text: 'You spent a night in a cell. They could not say what you did, so there is no case.', close: 'Walk out' }); }
    c.case = k; this.note = [n ? `${n === 1 ? 'The stolen thing' : `The ${n} stolen things`} you had went back.` : '', e.stolen ? 'So did the car.' : '', was?.paid ? 'Your bail money is lost.' : ''].filter(Boolean).join(' '); C.save.write(); this.g.start({ type: 'custody' }, new Custody(k, { rnd: seeded(`${k.at}|talk`) }), 'Bothell Police Department');
  }
  /** A talk of ours has ended, also when it was cut short. Returns true when it was one of ours. */
  finished(j, s) { if (j.type === 'jail') { this.jail.finished(j, s); return true; } if (j.type === 'custody') { this.cell(); return true; } if (j.type !== 'hearing') return false; s.rest(); this.end(s.result); return true; }
  /** The night after an arrest. */
  cell() { const C = this.camp, k = this.k; if (!k) return; C.dark(); C.report(jail(C.life)); rest(C.c); C.putAt(C.station); k.bail = bailFor(k, this.record); k.date = courtDate(this.now); k.stage = 'bail'; C.save.write(); this.bail(); }
  bail() {
    const C = this.camp, k = this.k, c = C.c, b = k.bail, out = (text) => { k.stage = 'out'; C.save.write(); C.chime(false); C.toast(`${text}. Court: ${when(k.date)}`); }, bond = Math.ceil((b || 0) * BOND), short = (n) => (c.cash < n ? `You have ${dollars(c.cash)}` : ''), rows = []; this.told = 0;
    if (b === 0) rows.push({ text: 'Promise to come back and leave', note: 'No bail', run: () => out('You are out') }); else if (b) rows.push({ text: `Pay bail, ${dollars(b)}`, note: 'You get it back in court', off: short(b), run: () => { spend(c, b); k.paid = b; out('Bail paid'); } }, { text: `Northshore Bail Bonds, ${dollars(bond)}`, note: 'They pay it and keep your money', off: short(bond), run: () => { spend(c, bond); out('The bond office paid'); } });
    if (b !== 0) rows.push({ text: 'Wait in a cell for your day in court', note: days(Math.round((k.date - this.now) / DAY)), run: () => { k.stage = 'held'; k.served = Math.round((k.date - this.now) / DAY); this.jail.begin((k.date - this.now) / DAY, 'court'); } });
    C.sheet.open({ title: b === null ? 'No bail' : b ? `Bail is ${dollars(b)}` : 'Released until court', sub: `${when(this.now)}, ${C.station.name || 'Bothell Police Department'}`, text: `Charged with: ${names(k.types)}. ${this.note || ''} Your day in court is ${when(k.date)}. If you miss it, there will be a warrant.`.replace(/ +/g, ' '), rows, close: 'Decide later', quit: () => { this.t = 0.6; } }); this.note = '';
  }
  /** Hours on a bench outside the courtroom. Days in jail are in jailer.js. */
  serve(minutes) { const C = this.camp, l = C.life, c = C.c; C.dark(); C.report({ ...pass(l, minutes, true), low: [] }); l.food = Math.max(l.food, 60); l.energy = Math.max(l.energy, 85); l.clean = Math.max(l.clean, 60); rest(c); }
  /** Who speaks for you. Then the hearing starts. */
  lawyers() {
    const C = this.camp, k = this.k; C.sheet.open({ title: 'Who speaks for you?', sub: COURT.name, text: `You are charged with: ${names(k.types)}. A better lawyer rules out wrong answers more often, and weakens everything said against you.`, rows: Object.entries(LAWYERS).map(([id, L]) => ({ text: L.name, note: L.cost ? `${dollars(L.cost)}. ${L.note}` : L.note, off: C.c.cash < L.cost ? `${dollars(L.cost)}, and you have ${dollars(C.c.cash)}` : '', run: () => { spend(C.c, L.cost); k.lawyer = id; C.save.write(); this.g.start({ type: 'hearing' }, new Hearing(k, { deal: dealFor(k, this.record), plea: sentence(k, k.types, 'plea', this.record) }, { rnd: seeded(`${k.at}|court`) }), COURT.name); } })), close: 'Not yet', quit: () => { this.t = 0.6; } });
  }
  end({ how, outcomes }) {
    const C = this.camp, c = this.c, k = this.k, bad = k.types.filter((t) => ['convicted', 'plea'].includes(outcomes[t])), s = sentence(k, bad, how, this.record), W = c.watch, broke = bad.length && W.days && k.at < W.until ? W.days : 0, back = k.paid, inside = s.days + broke, was = k.stage; close(this.record, k, outcomes, { ...s, days: inside }, this.now, packLook(C.save.slot.look)); c.case = null; c.file.warrant = false; if (back) C.c.cash = Math.round((C.c.cash + back) * 100) / 100; const owed = bad.length ? charge(C.c, s.fine) : 0; if (!inside) { C.dark(); C.report(pass(C.life, 2 * HOUR)); } if (bad.length) c.watch = { until: this.now + s.watch * DAY, days: s.held };
    if (inside) this.jail.begin(inside); else C.putAt(this.door); C.save.write(); if (!bad.length) C.chime(true); const gone = k.types.length - bad.length, text = !bad.length ? `The jury did not believe it. You leave without a conviction${was === 'held' ? '' : ', and nobody can hold this against you'}.` : [`${how === 'trial' ? 'The jury found you guilty of' : 'You pleaded guilty to'}: ${names(heaviest(bad))}.${gone ? (how === 'trial' ? ' They did not believe the rest.' : ' The rest was dropped.') : ''}`, `The fine is ${dollars(s.fine)}${owed ? `, and ${dollars(owed)} of it comes off your next pay` : ''}.`, inside ? `You go to jail for ${days(inside)}${broke ? `, ${broke} of them left over from last time` : ''}. Good work there takes up to a third off.` : s.held ? `No jail, but if you are convicted again within ${days(s.watch)}, ${days(s.held)} in jail come on top.` : 'You already served your time.', 'It is on your record, and some employers will ask.'].filter(Boolean).join(' ');
    C.sheet.open({ title: bad.length ? 'Guilty' : 'Not guilty', sub: when(this.now), text: `${text}${back ? ` You got your ${dollars(back)} bail back.` : ''}`, rows: bad.length ? [{ text: 'See your record', run: () => this.show() }] : [], close: inside ? 'Go to your cell' : 'Walk out' });
  }

  // ---------------------------------------------------------- on the street
  offer(W) {
    const k = this.k, D = this.door, S = this.camp.station; if (this.g.law.stars) return null;
    if (hyp(D.x - W.x, D.z - W.z) < 2.6) { const st = this.state; if (st === 'now') return { d: 0.1, text: 'Go in for your case', sub: names(k.types), run: () => this.lawyers() }; if (st === 'near') return { d: 0.1, text: 'Wait for your case', sub: `It starts ${when(k.date)}`, run: () => { this.serve(Math.max(0, k.date - this.now)); this.lawyers(); } }; if (k && st === 'far') return { d: 0.1, text: 'You have a court date', sub: `Come back ${when(k.date)}`, run: () => this.camp.toast(`Your case is ${when(k.date)}`) }; if (convictions(this.record).length) return { d: 0.1, text: 'Ask to clear your record', sub: `${dollars(FEE)} for each conviction`, run: () => this.clerk() }; }
    if (this.c.file.warrant && hyp(S.x - W.x, S.z - W.z) < 2.6) return { d: 0.1, text: 'Turn yourself in', sub: 'The judge will remember that you did', run: () => this.begin({}, true) }; return null;
  }
  clerk() {
    const C = this.camp, R = this.record, l = convictions(R).slice(-8); C.sheet.open({ title: 'Clear your record', sub: COURT.name, text: 'After enough days without trouble, a judge can clear a conviction. Employers will not see it any more.', rows: l.map((r) => ({ text: CHARGES[r.type].name, note: dollars(FEE), off: clearable(R, r, this.now, !!this.k) || (C.c.cash < FEE ? `You have ${dollars(C.c.cash)}` : ''), run: () => { spend(C.c, FEE); r.gone = true; C.chime(true); C.toast(`${CHARGES[r.type].name}: cleared`); C.save.write(); } })), close: 'Leave' });
  }
  /** The court record, with the last photo on top. */
  show() {
    const C = this.camp, R = this.record, k = this.k, W = this.c.watch, box = el('div', 'rap'), last = [...R].reverse().find((r) => r.look), look = last?.look || packLook(C.save.slot.look), n = convictions(R).length; if (C.c.arrests || last) { const p = el('img'); p.alt = 'Your police photo'; p.src = this.g.photo(look, k?.mug ?? last?.face ?? 0); const f = el('figure'); f.append(p, el('figcaption', '', 'Bothell Police')); box.append(f); }
    const ul = el('ul'); if (k) for (const t of k.types) { const e = el('li', 'open'); e.append(el('b', '', CHARGES[t].name), el('span', '', `${CLASSES[CHARGES[t].cls].name}, ${k.stage === 'missed' ? 'wanted for missing court' : 'waiting for court'}`)); ul.append(e); } for (const r of [...R].reverse()) { const e = el('li', r.gone ? 'gone' : ''); e.append(el('b', '', CHARGES[r.type].name), el('span', '', `${outcomeText(r)}, ${dateText(r.at)}${r.days ? `, ${days(r.days)}` : ''}${r.fine ? `, ${dollars(r.fine)} fine` : ''}`)); ul.append(e); } if (!ul.children.length) ul.append(el('li', '', 'Nothing here')); box.append(ul);
    C.sheet.open({ title: 'Your court record', sub: `${n ? `${n} ${n === 1 ? 'conviction' : 'convictions'}` : 'No convictions'}, ${C.c.arrests || 'no'} ${C.c.arrests === 1 ? 'arrest' : 'arrests'}`, text: [k?.stage === 'out' ? `Court: ${when(k.date)}, ${COURT.name}.` : '', W.until > this.now ? `On probation until ${dateText(W.until)}.` : ''].filter(Boolean).join(' '), body: box, rows: k?.stage === 'out' ? [{ text: 'Show me the way to court', run: () => this.way() }] : [], close: 'Close' });
  }
  way() { this.camp.setRoute({ x: this.door.x, z: this.door.z, name: COURT.name }); }
  /** What the corner of the screen says when court is close. */
  get goal() { if (this.jail.j) return this.jail.goal; const s = this.state; return s === 'now' || s === 'near' ? { text: s === 'now' ? 'Go to court now' : 'Your day in court', note: s === 'now' ? `${COURT.name}, before ${timeText(this.k.date + SHUT)}` : `${COURT.name}, ${when(this.k.date)}`, part: null } : null; }
  update(dt, live) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; const k = this.k, C = this.camp, st = this.state; if (this.jail.j) { this.mark.visible = false; return this.jail.update(live); } this.mark.userData.s.visible = hyp(this.door.x - C.player.body.x, this.door.z - C.player.body.z) > 5; this.mark.visible = !!this.c && !C.c.run && (st !== 'none' || !k && convictions(this.record).length > 0) && hyp(this.door.x - C.player.body.x, this.door.z - C.player.body.z) < 420; if (!k || !live || C.inside?.on && k.stage === 'out' && st !== 'missed') return;
    if (k.stage === 'booked') this.cell(); else if (k.stage === 'bail') this.bail(); else if (k.stage === 'held') this.lawyers(); else if (st === 'missed') { missCourt(k, this.now); this.c.file.warrant = true; this.g.chase.sign('You missed your day in court', 'Warrant for your arrest', 8); C.save.write(); } else if ((st === 'near' || st === 'now') && this.told !== st) { this.told = st; C.toast(st === 'now' ? `Court is open. Be there before ${timeText(k.date + SHUT)}` : `Court: ${when(k.date)}`); if (!C.c.run && !C.game.route) this.way(); }
  }
  /** The shared clock has jumped ahead by whole days: nobody misses court because a friend slept. */
  shift(n) { const c = this.c; if (!c) return; this.jail.shift(n); if (c.case?.date) c.case.date += n * DAY; if (c.watch.until) c.watch.until += n * DAY; }
}
