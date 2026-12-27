/** The two talks after an arrest, done on the same bench as the work: the photo and the detective's questions, and the hearing in court. */
import { Station, clamp } from '../work/station.js';
import { PARTS, anyLook, packLook } from '../looks.js';
import { CHARGES, LAWYERS, claims, reply, hearing, weigh, jury, verdict, judgeOf, strength, caseWords } from './court.js';
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]), low = (t) => t[0].toLowerCase() + t.slice(1), names = (types) => list(types.map((t, i) => (i ? low(CHARGES[t].name) : CHARGES[t].name))), days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`, usd = (n) => `$${n.toLocaleString('en-US')}`;
export { names, days, usd };
/** Somebody dressed for work or for court: no bags and no hats. colour: of the top, by its place in the list. */
const SUIT = {}, suit = (n, colour) => (SUIT[`${n}|${colour}`] ||= packLook({ ...anyLook(n), hat: 0, bag: 0, top: PARTS.top.of.indexOf('Blazer'), topColour: colour, legs: PARTS.legs.of.indexOf('Dress trousers'), legsColour: 2 })), plain = (n) => (SUIT[n] ||= packLook({ ...anyLook(n), hat: 0, bag: 0 }));

/** A photo for the record, then three claims from a detective. Some are true, some are made up to see what comes out. k: the case, changed by the answers. */
export class Custody extends Station {
  constructor(k, o) { super({ n: 3, limit: 1e6, wall: '#65737a' }, o); Object.assign(this, { k, room: 'book', out: 'Say nothing more', phase: 'photo', i: -1, at: 0, flash: 0, asks: claims(k, this.rnd), view: { eye: [-1.6, 1.5, 2.1], at: [-1.6, 1.32, 0], half: 1.05 } }); }
  get left() { return null; }
  get q() { return this.asks[this.i]; }
  step(dt) {
    this.at += dt; if (this.phase !== 'photo') { const p = Math.min(1, dt * 3), to = { eye: [1.55, 1.62, 2.15], at: [1.55, 1.02, -0.6] }; for (const n of ['eye', 'at']) this.view[n] = this.view[n].map((v, j) => v + (to[n][j] - v) * p); this.view.half += (1.45 - this.view.half) * p; }
    if (this.phase === 'flash' && this.at > 1.1) { this.phase = 'think'; this.at = 0; } else if (this.phase === 'gap' && this.at > 1.9) this.next(); else if (this.phase === 'ask' && this.at > 16) this.say1('silent', 'You say nothing. They wait');
  }
  next() { this.at = 0; if (++this.i >= this.asks.length) { this.phase = 'end'; this.end = 0.2; } else this.phase = 'ask'; }
  say1(how, text) { const r = reply(this.k, this.q, how); this.phase = 'gap'; this.at = 0; this.mark(r === 'fooled' ? 1 : r === '' ? 0.6 : 0, text || { fooled: 'They look at each other. They had nothing', caught: 'They turn the screen around. It was true, and now you have lied', admitted: 'They write it all down', '': 'They wait. Then they turn the page' }[r]); this.end = 0; if (r === 'admitted') this.i = 9; }
  act(id, phase) {
    if (phase !== 'down') return; if (this.phase === 'photo' && /^pose\d$/.test(id)) { this.k.mug = +id.slice(4); this.phase = 'flash'; this.at = 0; this.beep('scan'); } else if (id === 'ready' && this.phase === 'think') this.next();
    else if (this.phase === 'ask') { if (id === 'law') { this.beep('bell'); this.say('The questions stop until your lawyer is here', 0.6); this.phase = 'end'; this.end = 1.8; } else if (['silent', 'lie', 'yes'].includes(id)) this.say1(id); }
  }
  things() { const t = this.phase === 'photo' || this.phase === 'flash'; return [{ id: 'me', kind: 'person', look: 'me', x: t ? -1.6 : 0.85, y: 0, z: t ? 0 : 0.7, ry: t ? [0, 0.75, -0.75][this.phase === 'flash' ? this.k.mug : 0] : Math.PI - 0.5 }, { id: 'cop', kind: 'person', look: suit(17, 1), x: 1.6, y: 0, z: -1.15, ry: 0 }, { id: 'pc', kind: 'laptop', x: 2.15, y: 0.76, z: -0.3 }, { id: 'cv', kind: 'sheet', x: 1.5, y: 0.76, z: -0.2 }]; }
  panel() {
    const p = this.phase; if (p === 'photo') return { talk: true, title: 'Stand against the wall. This photo stays on your record', buttons: [{ id: 'pose0', text: 'Look at the camera' }, { id: 'pose1', text: 'Turn to the left' }, { id: 'pose2', text: 'Turn to the right' }] };
    if (p === 'think') { const known = this.k.bits.filter((b) => b.place || !this.k.bits.some((q) => q.type === b.type && q.place)), seen = [...new Map(known.map((b) => [`${b.type}${b.place}`, `${CHARGES[b.type].name}${b.place ? `, ${b.place}` : ''}`])).values()].slice(0, 5); return { talk: true, title: 'You do not have to say anything, and you can ask for a lawyer.', list: ['What you really did, and where:', ...seen, 'Some of what the detective says will be made up.'], buttons: [{ id: 'ready', text: 'I am ready' }] }; }
    return p === 'ask' ? { talk: true, title: `“${this.q.text}.”`, time: 1 - this.at / 16, buttons: [{ id: 'silent', text: 'Say nothing' }, { id: 'lie', text: 'That was not me' }, { id: 'yes', text: 'Yes, that was me' }, { id: 'law', text: 'I want a lawyer' }] } : null;
  }
  tickets() { return this.phase === 'photo' || this.phase === 'flash' ? [] : [{ id: 't', title: 'What it does', mood: null, lines: [{ text: 'Nothing: safe, and changes nothing', done: false }, { text: 'Deny something made up: a weaker case', done: false }, { text: 'Deny something true: a stronger case', done: false }, { text: 'Admit it: a sure conviction, a shorter sentence', done: false }] }]; }
  hint() { return { photo: 'Pick how you want to be remembered', flash: '', think: 'Remember this. They will not show it again', ask: 'Is it true? Think about the place', gap: '', end: '' }[this.phase]; }
}

/** The hearing. deal: what the prosecutor offers. The outcome is in `result`: { how, outcomes }. */
export class Hearing extends Station {
  constructor(k, { deal, plea }, o) {
    const l = hearing(k, o?.rnd || Math.random); super({ n: l.length, limit: 1e6, wall: '#6b4b32' }, o); Object.assign(this, { k, deal, plea, l, room: 'court', out: 'Let your lawyer finish', phase: 'charges', i: -1, at: 0, minds: jury(this.rnd), left1: new Map(k.bits.map((b) => [b, b.w])), judge: judgeOf(k), skill: LAWYERS[k.lawyer].skill, result: null, view: { eye: [0.15, 2.2, 4.7], at: [-0.75, 1.3, -1.5], half: 3.9 } }); this.beep('bell');
  }
  get left() { return null; }
  get q() { return this.l[this.i]; }
  sure(type) { let s = 0; for (const [b, w] of this.left1) if (b.type === type) s += w; return clamp(s); }
  step(dt) { this.at += dt; if (this.phase === 'say' && this.at > 6) this.ask(); else if (this.phase === 'ask' && this.at > 14) this.answer(null); else if (this.phase === 'gap' && this.at > 1.9) this.next(); else if (this.phase === 'jury' && this.at > 3) this.decide(); }
  next() { this.at = 0; if (++this.i >= this.l.length) this.phase = 'jury'; else { this.phase = 'say'; this.beep('tap'); } }
  /** A good lawyer now and then rules two answers out. */
  ask() { this.at = 0; this.phase = 'ask'; this.cards = this.q.cards; if (this.rnd() < this.skill * 0.75) { const wrong = this.cards.filter((c) => c.v < 1).slice(0, 2); this.cards = this.cards.filter((c) => !wrong.includes(c)); this.say('Your lawyer crosses two answers out', 0.8); } }
  answer(c) { const v = c ? c.v : 0; this.left1.set(this.q.bit, weigh(this.q.bit, v, this.skill)); this.phase = 'gap'; this.at = 0; this.mark(v || 0.1, !c ? 'You waited too long' : v === 1 ? 'The jury looks at each other. That worked' : v ? 'True, but it is not the weak spot' : 'The judge asks you to stop'); this.end = 0; }
  decide() { const o = {}; for (const t of this.k.types) o[t] = verdict(this.sure(t), this.minds) ? 'convicted' : 'acquitted'; this.finish('trial', o); }
  finish(how, outcomes) { this.result = { how, outcomes }; this.phase = 'end'; this.end = 1.6; const bad = Object.values(outcomes).some((o) => o === 'convicted' || o === 'plea'); this.say(how === 'trial' ? (bad ? 'Guilty' : 'Not guilty') : 'The judge accepts it', bad ? 0.2 : 1); this.beep(bad ? 'bad' : 'good'); }
  /** Walking out of the talk leaves the rest to the lawyer. */
  rest() { if (this.result) return; for (const q of this.l.slice(Math.max(0, this.i))) if (this.left1.get(q.bit) === q.bit.w) this.left1.set(q.bit, weigh(q.bit, 0.25, this.skill)); this.decide(); }
  act(id, phase) {
    if (phase !== 'down') return; if (this.phase === 'charges') { const T = this.k.types; if (id === 'fight') this.next(); else if (id === 'deal') this.finish('deal', { ...Object.fromEntries(T.map((t) => [t, 'dismissed'])), [this.deal.type]: 'plea' }); else if (id === 'plea') this.finish('plea', Object.fromEntries(T.map((t) => [t, 'plea']))); }
    else if (id === 'on' && this.phase === 'say' && this.at > 0.4) this.ask(); else if (this.phase === 'ask' && /^card\d$/.test(id)) this.answer(this.cards[+id.slice(4)]);
  }
  things() {
    const w = this.phase === 'say' || this.phase === 'ask' ? this.q : null, top = this.k.types[0], s = this.sure(top), P = (id, look, x, y, z, ry = 0, more = {}) => ({ id, kind: 'person', look, x, y, z, ry, ...more }), out = [P('judge', suit(this.judge.look, 0), 0, 0.62, -3.05), P('me', 'me', 1.75, 0, 0.75, Math.PI), P('law', suit({ public: 40, main: 12, alder: 27 }[this.k.lawyer], 4), 1.05, 0, 0.75, Math.PI), P('pro', suit(5, 1), -1.15, 0, 0.6, Math.PI)];
    this.minds.forEach((m, i) => out.push(P(`j${i}`, plain(44 + i * 3), -3.55 + (i % 2) * 0.62, (1 - (i % 2)) * 0.26, -2.35 + Math.floor(i / 2) * 0.85, Math.PI / 2, this.phase === 'charges' ? {} : { tagY: 1.95, bar: { mood: true, v: clamp(1 - s / m / 2, 0.04) } }))); if (w) out.push(P('w', plain({ camera: 23, witness: 31, victim: 36 }[w.bit.kind] || 17), 2.15, 0.2, -2.2, -0.35, { from: [4.6, 0, -2.2] })); return out;
  }
  panel() {
    const p = this.phase, d = this.deal, g = this.plea, w = (s) => `${s.days ? `${days(s.days)} in jail` : s.held ? 'no jail if you stay out of trouble' : 'no jail'}, ${usd(s.fine)} fine`; if (p === 'charges') return { talk: true, title: `${this.judge.name}: “${names(this.k.types)}. How do you plead?”`, list: this.k.types.slice(0, 5).map((t) => `${CHARGES[t].name}: the case against you is ${low(caseWords(strength(this.k, t)))}`), buttons: [{ id: 'fight', text: 'Not guilty. Let the jury decide' }, ...(this.k.types.length > 1 || d.days < g.days || d.fine < g.fine ? [{ id: 'deal', text: `Take the deal: only ${low(CHARGES[d.type].name)}, ${w(d)}` }] : []), { id: 'plea', text: `Guilty: ${w(g)}` }] };
    if (p === 'say') return { talk: true, title: `“${this.q.text}”`, list: [`${this.q.who}, about ${low(CHARGES[this.q.bit.type].name)}${this.q.bit.place ? `, ${this.q.bit.place}` : ''}`], buttons: [{ id: 'on', text: 'Go on' }] }; if (p === 'ask') return { talk: true, title: 'What is wrong with that?', time: 1 - this.at / 14, buttons: this.cards.map((c, i) => ({ id: `card${i}`, text: c.text })) }; return p === 'jury' ? { talk: true, title: 'The jury talks it over', buttons: [] } : null;
  }
  tickets() { return [{ id: 't', title: this.judge.name, mood: null, lines: [{ text: this.judge.word, done: false }, { text: `Your lawyer: ${LAWYERS[this.k.lawyer].name}`, done: false }] }]; }
  hint() { return { charges: 'A deal is certain. A jury is not', say: 'Listen for the weak spot. Four of the six jurors decide, and a green bar is on your side', ask: 'Pick the answer that fits what was just said', gap: '', jury: '', end: '' }[this.phase]; }
}
