/**
 * Where the bigger jobs start in the city: a locked home, a closed shop, the till of an open one, and Dell's list of cars.
 * The rules and the mouse games are in breakin.js; what others see and what police hear goes through crime.js.
 */
import { dollars } from '../career.js';
import { known, rankName, rankOf, specOf, title } from '../cars.js';
import { condition, hurtOf } from '../motors.js';
import { DAY, dayOf } from '../life-sim/clock.js';
import { hash, keep } from './rules.js';
import { Latch, Loot, Till, homeNow, signs, haul, markOf, hitLately, AT, numberOf, tillOf, trust, carPays, ORDER_DAYS } from './breakin.js';
const hyp = Math.hypot, SHOPS = ['market', 'shop', 'store', 'cafe', 'fast', 'diner', 'bar', 'salon', 'office', 'workshop'];

export class Prowl {
  constructor(crime) { this.C = crime; }
  get camp() { return this.C.camp; } get c() { return this.C.c; }
  get busy() { return this.C.law.stars ? 'Police are looking for you' : ''; }
  mark(n, at) { const c = this.c; c.taken.push(markOf(n, at, this.C.minute)); if (c.taken.length > 60) c.taken.shift(); }
  hit(n, at) { return hitLately(this.c.taken, n, at, this.C.minute); }

  // ---------------------------------------------------------- homes
  /** E at the wall of a private home. t: { i, name, x, z } */
  home(t) {
    const C = this.C, garage = t.name === 'Garage', q = homeNow(t.i, C.minute, garage), at = { x: t.x, z: t.z }, off = this.busy; if (this.hit(t.i, AT.home)) return this.camp.toast('They have new locks since the last time');
    const force = { text: garage ? 'Force the side door' : 'Force the back door', note: C.count('burglary', t.x, t.z), off: off || (q.who === 'awake' ? 'Somebody is up and about' : ''), run: () => C.start({ type: 'latch', to: { ...at, q, i: t.i, name: t.name } }, new Latch({ hard: q.hard }), t.name) };
    this.camp.sheet.open({ title: t.name, sub: 'It is locked, and it is not yours', text: signs(q, C.minute), rows: [...(garage ? [] : [{ text: 'Ring the doorbell', note: 'To see if anybody comes', run: () => C.talk.say(q.who === 'out' ? 'The doorbell' : 'Somebody inside', q.who === 'out' ? 'Nobody comes to the door.' : q.who === 'awake' ? 'Yes? No, thank you, we do not need anything.' : 'Do you know what time it is? Go away!', 4, 2) }]), { text: 'Try the handle', note: 'Some people forget to lock up', off: force.off, run: () => (q.open ? this.inside({ ...at, q, i: t.i, name: t.name }) : C.toast('Locked')) }, force], close: 'Walk away' });
  }
  inside(o) {
    const q = o.q, C = this.C; let n = 0; const rnd = () => hash(o.i, dayOf(C.minute), 31, ++n), sleeper = q.who === 'asleep'; this.mark(o.i, AT.home);
    C.start({ type: 'home', to: o }, new Loot({ items: haul(q.garage ? 'garage' : 'home', rnd, q.rich), time: q.alarm ? 26 : sleeper ? 48 : 38, alarm: q.alarm, sleeper, dog: q.dog, late: sleeper ? 'Feet on the stairs. Out!' : '', sharp: sleeper ? 1.15 : 0.8, look: (o.i * 7) % 60 }), q.garage ? 'In the garage' : 'In somebody else\'s home');
  }

  // ---------------------------------------------------------- shops
  /** A shop that is shut. v: the visit, d: its door text. Returns false when there is nothing to do here. */
  shut(v, d, at) {
    const C = this.C; if (!SHOPS.includes(v.type)) return false; const n = numberOf(v.name), again = this.hit(n, AT.shop);
    this.camp.sheet.open({ title: v.name, sub: d.sub, text: 'The door is locked and the lights are off. There is an alarm box on the wall.', rows: [{ text: 'Force the back door', note: again ? '' : C.count('burglary', at.x, at.z), off: this.busy || (again ? 'New locks since the last time' : ''), run: () => C.start({ type: 'latch', to: { ...at, v, n } }, new Latch({ hard: 1, shop: true, shout: 'Hey! They are closed!' }), v.name) }], close: 'Come back later' }); return true;
  }
  after(o) { const C = this.C; let k = 0; const rnd = () => hash(o.n, dayOf(C.minute), 37, ++k), safe = 40 + Math.round(tillOf(o.v.name, o.v.type, C.minute) * 1.3 / 10) * 10; this.mark(o.n, AT.shop); C.start({ type: 'shop', to: o }, new Loot({ items: haul(o.v.type === 'market' ? 'market' : 'other', rnd, 0.6), time: 30, alarm: true, safe }), `${o.v.name}, after hours`); }
  /** The line on the sheet at the shelves of an open shop. */
  row(v) { const n = numberOf(v.name), off = this.busy || (this.hit(n, AT.till) ? 'They have not forgotten you' : ''); return { text: 'Rob the till', note: 'You have no weapon, only nerve', off, run: () => this.rob(v, n) }; }
  rob(v, n) { this.mark(n, AT.till); this.C.start({ type: 'till', v }, new Till({ sum: tillOf(v.name, v.type, this.C.minute), look: v.name.length * 7 % 60 }), `The till, ${v.name}`); }

  // ---------------------------------------------------------- what came of it
  /** Returns true when the job was one of these. */
  finished(j, s) {
    const C = this.C, c = this.c, camp = this.camp; if (!['latch', 'home', 'shop', 'till'].includes(j.type)) return false; const o = j.to, cash = Math.round((s.cash || 0) * 100) / 100, say = (t) => C.toast(t);
    if (j.type === 'latch') { if (s.caught) C.happen('burglary', { ...o, caught: true, place: o.v?.name || '' }); else if (s.open) setTimeout(() => { if (camp.on && !C.on && this.c && !C.law.stars) o.v ? this.after(o) : this.inside(o); }, 350); C.save.write(); return true; }
    let put = 0; const got = s.took, k = got.length || cash ? C.gain() : 1; for (const g of got) if (keep(c, g.id, o?.v?.name || (o ? 'a home' : ''), k)) put++; if (cash) { camp.c.cash = Math.round((camp.c.cash + cash) * 100) / 100; camp.flash(cash); }
    const have = [cash && dollars(cash), put && `${put} thing${put > 1 ? 's' : ''} in your bag`].filter(Boolean).join(' and '), full = put < got.length ? '. You could not carry the rest' : '';
    if (j.type === 'till') { const d = camp.inside.door || C.player.body; if (!cash && !s.caught && !s.silent) { C.save.write(); say('You mumble something about the weather'); return true; } C.happen('robbery', { x: d.x, z: d.z, place: j.v.name, indoors: true, caught: true }); C.proof('camera', 'robbery', C.id(5), j.v.name); if (s.silent && !s.caught) for (const q of C.calls) if (q.inside) q.t = Math.min(q.t, 0.5); say(have ? `${have}. Now run` : 'Nothing. Run'); camp.inside.leave(); C.save.write(); return true; }
    const loud = s.rings || s.caught; if (!loud && !got.length && !cash) { C.save.write(); return true; } C.happen('burglary', { x: o.x, z: o.z, place: o.v?.name || '', caught: loud }); if (o.v) C.proof('camera', 'burglary', C.id(7), o.v.name); else if (s.caught) C.proof('victim', 'burglary', C.id(4), C.street(o.x, o.z));
    if (have) say(`${have}${full}${loud ? '. Get away from here' : ''}`); C.save.write(); return true;
  }

  // ---------------------------------------------------------- cars for Dell
  get order() { const q = this.c?.order; if (q && (q.by < this.C.minute || !known(q.car))) this.c.order = null; return this.c?.order || null; }
  /** Stolen cars standing near him. */
  get car() { const D = this.C.dell, id = this.order?.car, l = this.C.fleet.list.filter((v) => v.stolen && !v.keepsake && v.spec.class !== 'work' && v !== this.C.player.car && hyp(v.sim.x - D.x, v.sim.z - D.z) < 28); return l.find((v) => v.spec.id === id) || l[0] || null; }
  worth(v) { return carPays(v.spec.price, condition(hurtOf(v)), this.order?.car === v.spec.id); }
  /** A car that really stands in some parking space, some way off. */
  find() {
    const F = this.C.fleet, D = this.C.dell, top = trust(this.c.cars), fit = (s, k) => { const x = s[0] / 10, z = s[1] / 10, d = hyp(x - D.x, z - D.z); if (d < 500 || d > 6500 || !F.parked(k)) return null; const spec = F.specAt(s), t = rankOf(spec); return t <= top && t >= Math.max(0, top - 3) && !spec.bus && !spec.police && !spec.only ? { car: spec.id, x: Math.round(x), z: Math.round(z), t } : null; };
    if (top >= 12) { const l = [...F.rare.keys()].map((k) => fit(F.byStall.get(k), k)).filter((q) => q?.t >= 12); if (l.length) return l[Math.floor(Math.random() * l.length)]; } const all = [...F.byStall]; for (let n = 0; n < 400; n++) { const [k, s] = all[Math.floor(Math.random() * all.length)], q = fit(s, k); if (q) return q; } return null;
  }
  /** What Dell adds to his list of answers. pay(n): hands over money. */
  options(pay) {
    const C = this.C, c = this.c, v = this.car, q = this.order, l = []; if (v) { const n = this.worth(v), mine = q?.car === v.spec.id; l.push({ text: `Hand over the ${v.name}`, sub: `${dollars(n)}${condition(hurtOf(v)) < 0.97 ? `, damaged: ${Math.round(condition(hurtOf(v)) * 100)}% of what it was worth` : ''}`, run: () => { C.fleet.remove(v); if (mine) { c.order = null; c.cars++; } pay(n); C.deal(mine ? (trust(c.cars) > trust(c.cars - 1) ? 'Exactly right. I will trust you with better ones now.' : 'Exactly right. Come back for the next one.') : 'Not what anybody asked for, but it has wheels.'); } }); }
    if (!q) l.push({ text: 'Ask if he needs a car', sub: 'He knows people who do', run: () => this.ask() }); return l;
  }
  ask() { const C = this.C, q = this.find(); if (!q) return C.deal('Not today. Ask me tomorrow.'); const street = C.street(q.x, q.z), spec = specOf(q.car); this.c.order = { car: q.car, x: q.x, z: q.z, street, by: Math.round(C.minute + ORDER_DAYS * DAY) }; C.save.write(); C.setRoute({ x: q.x, z: q.z, name: title(spec) }); C.deal(`Somebody wants a ${title(spec)}. I saw one${street ? ` near ${street}` : ' over there'}. It is a ${rankName(spec)}, so ${dollars(carPays(spec.price, 1, true))} if you bring it whole, and less for every dent. You have ${ORDER_DAYS} days, and do not bring police.`); }
  /** The line behind the I key. */
  line() { const q = this.order; if (!q) return []; const spec = specOf(q.car), left = Math.max(1, Math.ceil((q.by - this.C.minute) / DAY)); return [{ text: `Show me the ${title(spec)}`, note: `Dell pays ${dollars(carPays(spec.price, 1, true))}, ${left} day${left > 1 ? 's' : ''} left`, run: () => this.C.setRoute({ x: q.x, z: q.z, name: title(spec) }) }]; }
}
