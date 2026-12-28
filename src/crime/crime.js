/**
 * Crime in the campaign's city: what can be stolen where, who sees it, the calls to 911, the case file, and Dell, who buys it all.
 * The rules are in rules.js, the mouse work in hands.js. The law (law.js) only hears of what an officer sees or a caller tells.
 */
import * as THREE from 'three';
import { terrain } from '../data.js';
import { arriveOnFoot } from '../arrive.js';
import { dollars } from '../career.js';
import { lacks } from '../licence.js';
import { PARTS } from '../looks.js';
import { hourOf, dayOf, dateText } from '../life-sim/clock.js';
import { wallNear, behind } from '../inside/visit.js';
import { Shelf, Pocket, Lock, Dash, Unbox } from './hands.js';
import { Justice } from './justice.js';
import { Prowl } from './prowl.js';
import { CRIMES, GOODS, goodOf, shelfOf, boxOf, hash, isNight, idFactor, notices, calls, newCrime, streak, keep, paysFor, cool, evidence, caseText, handBack, describe, fits } from './rules.js';
const hyp = Math.hypot, DELL = [3010, -1880], SHOPS = ['shop', 'food', 'civic', 'campus', 'school'], plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export class Crime {
  /** g: { camp, save, player, people, chase, cycles, act, talk, toast, scene, w, ground, roads, events, openWork, setRoute, fleet, photo } */
  constructor(g) {
    Object.assign(this, g); this.law = g.chase.law; this.calls = []; this.job = null; this.t = 0; this.seenBy = 0; this.boxes = new Map(); this.meshes = []; this.last = {}; this.marks = []; this.group = new THREE.Group(); this.scene.add(this.group);
    this.law.heed = (type, e) => this.happen(type, e); this.law.knows = (d) => this.known(d); this.law.met = () => { this.law.told = this.now(); };
    const s = arriveOnFoot(this.w, this.ground, this.roads, ...DELL), y = this.ground.height(s.x, s.z, terrain(this.w, s.x, s.z)); this.dell = { x: s.x, z: s.z, y, h: s.h + Math.PI, tag: 4417, open: () => this.camp.on && this.dealing }; (this.people.posts ||= []).push(this.dell);
    this.court = new Justice(this); this.prowl = new Prowl(this); this.act.also.push((W) => this.offer(W)); this.act.crime = this; this.events.on('start', () => this.reset()); this.events.on('mode', () => this.reset()); this.events.on('stars', ({ to }) => { if (!to) this.law.told = null; });
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.104, 20, 10, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: '#16191b', roughness: 0.95, side: THREE.DoubleSide })); mask.position.set(0, 0.115, 0.022); mask.scale.set(0.93, 1.2, 1.12); mask.visible = false; this.player.figure.head.add(mask); this.mask = mask;
  }
  get c() { return this.camp.on ? (this.save.slot.crime ||= newCrime()) : null; }
  get minute() { return this.camp.life.minute; } get night() { return isNight(this.minute); }
  /** A small crime is being done by hand. */
  get on() { return !!this.job; }
  get dealing() { const h = hourOf(this.minute); return h >= 17 || h < 4; }
  reset() { this.calls = []; this.job = null; this.boxes.clear(); this.at = null; this.law.told = null; this.last = {}; }

  // ---------------------------------------------------------- what the player looks like
  /** The clothes, the car and the covered face, as somebody would tell it to 911. */
  now() { const l = this.save.slot.look, P = this.player, v = P.driving ? P.car : null; return { top: PARTS.top.of[l.top], topColour: PARTS.topColour.colours[l.topColour], legs: PARTS.legs.of[l.legs], legsColour: PARTS.legsColour.colours[l.legsColour], masked: !!this.c?.masked, car: v ? { name: v.name, colour: v.color } : null, bike: !!P.riding }; }
  id(d = 5) { const l = this.save.slot.look; return idFactor({ masked: this.c.masked, night: this.night, d, hat: !!l.hat, glasses: l.glasses === 3 }); }
  /** Up to how many metres away an officer knows this is who they are looking for. */
  known() { const told = this.law.told; if (!told || !this.c) return 1e9; return told.unknown ? 16 : Math.max(16, 190 * fits(told, this.now()) * (this.night ? 0.75 : 1) * (this.camp.c.arrests > 2 ? 1.3 : 1)); /* they know the face of somebody they arrest often */ }

  // ---------------------------------------------------------- who sees it
  /** People who could notice something here: [person, chance]. Behind a wall nobody can. */
  *watchers(type, x, z, victim) { const night = this.night, masked = this.c.masked; for (const p of this.people.list) { if (p === victim || p.gone || p.dead || p.fall || p.cop || p.mind || p.post) continue; const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d > CRIMES[type].near) continue; const k = notices(type, { d, facing: d > 0.1 ? (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / d : 1, night, masked }); if (k > 0.02 && (d < 3 || this.law.sight(p.x, p.z, x, z))) yield [p, k]; } }
  /** For the prompt: how many are likely to see it. */
  count(type, x, z, victim) { const k = `${type}${victim?.id || ''}`; if (this.eyesK !== k || this.clock > (this.eyesAt || 0)) { this.eyesK = k; this.eyesAt = this.clock + 0.3; let n = this.law.eye ? 1 : 0; for (const [, q] of this.watchers(type, x, z, victim)) if (q > 0.3) n++; this.eyes = n; } return this.law.eye ? 'An officer can see you' : this.eyes ? `${plural(this.eyes, 'person', 'people')} can see you` : 'Nobody is looking'; }
  /** The name of a place whose camera covers this spot, or ''. The same places have cameras every day. */
  camera(x, z) { for (const p of this.w.pois) if (SHOPS.includes(p[1]) && hyp(p[2] - x, p[3] - z) < 42 && hash(p[2], p[3]) < 0.6) return p[0]; return ''; }
  street(x, z) { return this.camp.game.streetAt?.(x, z) || ''; }
  /**
   * A crime has been done at x, z. victim: the person it was done to. caught: somebody certainly saw it. place: for the report.
   * Tells the law at once when an officer saw it; otherwise those who noticed may phone.
   */
  happen(type, { x = this.player.body.x, z = this.player.body.z, victim = null, caught = false, place = '', car = null, indoors = false, quiet = false } = {}) {
    const c = this.c; if (!c) return; if (this.clock < (this.last[type] || 0)) return; this.last[type] = this.clock + (type === 'assault' || type === 'runDown' ? 5 : 0.2); const at = place || this.street(x, z), told = this.now(), minute = this.minute;
    if ((type === 'assault' || type === 'runDown') && !victim) victim = this.people.list.reduce((a, p) => { const d = hyp(p.x - x, p.z - z); return d < (type === 'assault' ? 2.6 : 6) && !p.cop && (!a || d < hyp(a.x - x, a.z - z)) ? p : a; }, null); const P = this.player;
    if (P.driving && !P.car.stolen && (caught || this.camera(x, z))) this.proof('plate', type, this.night ? 0.8 : 1, at);
    if (!indoors && this.law.eye) { this.proof('officer', type, Math.max(0.6, this.id()), at); this.law.told = told; this.law.commit(type, at, true); this.law.wake(CRIMES[type].wake || 0); return; }
    const cam = indoors ? '' : this.camera(x, z); if (cam) this.proof('camera', type, this.id(12), cam);
    let n = 0, saw = 0; const call = (p, wait, more = {}) => { if (n < 3) { n++; this.calls.push({ p, type, x, z, place: at, told, id: p ? this.id(hyp(p.x - x, p.z - z)) : this.id(), t: wait, full: wait, stage: 'look', car, ...more }); } };
    if (indoors) { if (caught) call(null, CRIMES[type].wait, { inside: true }); } else { if (victim && !victim.dead && !quiet && !victim.ghost) call(victim, CRIMES[type].wait + 2, { victim: true }); for (const [p, k] of this.watchers(type, x, z, victim)) { if (Math.random() > k) continue; saw++; if (Math.random() < calls(type, this.night)) call(p, CRIMES[type].wait * (0.7 + Math.random() * 0.8)); else if (!p.ghost && p.kind !== 'bike') { p.from = { x, z }; p.watch = 1.4; } } if (caught && !n) call(null, CRIMES[type].wait); }
    if (!n && type === 'killed') this.calls.push({ p: null, type, x, z, place: at, told: { unknown: true }, id: 0, t: 70 + Math.random() * 60, stage: 'found' }); if (!n && type === 'theft' && car) this.calls.push({ p: null, type, x, z, place: at, told: { unknown: true }, id: 0, t: 60 + Math.random() * 60, stage: 'found', car });
    if (n) this.chase.sign(indoors ? 'They are calling 911' : n > 1 ? `${n} people are calling 911` : 'Somebody saw you and is calling 911', 'Witness', 5); else if (!indoors) this.toast(saw ? `${plural(saw, 'person', 'people')} saw it, but nobody is calling` : cam ? `Nobody saw you, but ${cam} has a camera` : 'Nobody saw you');
  }
  proof(kind, type, id, place) { if (evidence(this.c, kind, type, id, this.minute, place)) { this.chase.sign('Any officer who recognises you will arrest you', 'Warrant for your arrest', 8); } this.save.write(); }
  /** A caller got through: police hear where, what, and what they look for. They do not hear where the player is now. */
  report(q) {
    const L = this.law, far = hyp(this.player.body.x - q.x, this.player.body.z - q.z); if (q.car) q.car.reported = true; if (q.id) this.proof(q.victim ? 'victim' : 'witness', q.type, q.id, q.place);
    if (q.stage === 'found') { this.chase.sign(q.car ? `Stolen: ${describe({ car: { name: q.car.name, colour: q.car.color } })}. Every patrol has the plate` : `Somebody found a body${q.place ? `, ${q.place}` : ''}`, 'Police radio', 7); if (q.car || far > 160) return; }
    const hot = L.stars && L.seen, was = L.told; L.commit(q.type, q.place ? `reported at ${q.place}` : 'reported', true); L.wake(CRIMES[q.type].wake || 0); if (hot) return; L.told = q.told.unknown && was ? was : q.told; L.last = { x: q.x, z: q.z }; L.seen = false; L.unseen = 4; L.coming = 80; this.chase.sign(q.told.unknown ? 'No description yet' : `Suspect: ${describe(q.told)}`, 'Police radio', 7); this.chase.firm = this.chase.clock + 6;
  }
  /** Those who are about to phone, and those on the phone. */
  phone(dt) {
    const b = this.player.body; let k = 0; this.calls = this.calls.filter((q) => {
      const p = q.p; if (p && (p.dead || p.fall || p.gone && hyp(p.x - b.x, p.z - b.z) < 60)) { if (p.fall && q.victim && !p.dead) return true; if (q.stage === 'call') this.toast('Their call was cut off'); return false; } if (this.talk.on && this.talk.who === q) return true;
      if (p && !p.ghost) { p.from = q.stage === 'call' ? { x: q.x, z: q.z } : { x: b.x, z: b.z }; p.watch = 0.4; p.with = null; if (q.stage === 'call' && p.stance?.name !== 'phone') p.stance = { name: 'phone', t: 0 }; }
      if ((q.t -= dt) > 0) { if (p && q.stage !== 'found') this.badge(k++, p, q); return true; } if (q.stage === 'look') { q.stage = 'call'; q.t = q.full = 6 + Math.random() * 3; return true; }
      if (p && !p.ghost) { p.stance = null; p.watch = 0; p.scare = 7; } this.report(q); return false;
    }); for (; k < this.marks.length; k++) this.marks[k].visible = false;
  }
  /** Over the head of a caller, filling up until they get through. */
  badge(i, p, q) {
    let s = this.marks[i]; if (!s) { const c = document.createElement('canvas'); c.width = c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false })); s.userData = { c, k: -1 }; this.group.add(s); this.marks.push(s); } s.visible = true; s.position.set(p.x, p.y + 2.25, p.z); s.scale.setScalar(Math.max(0.42, hyp(p.x - this.player.body.x, p.z - this.player.body.z) * 0.035));
    const on = q.stage === 'call', part = on ? 1 - q.t / q.full : 0, k = Math.round(part * 24) + (on ? 100 : 0); if (k === s.userData.k) return; s.userData.k = k; const g = s.userData.c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.beginPath(); g.arc(64, 64, 50, 0, 7); g.fillStyle = on ? '#b3261e' : '#8a5a00'; g.fill(); g.lineWidth = 11; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(); g.beginPath(); g.arc(64, 64, 50, -1.571, -1.571 + part * 6.283); g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = '800 44px Overpass, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(on ? '911' : '!', 64, 68); s.material.map.needsUpdate = true;
  }
  /** Talking a caller out of it. */
  plead(q) {
    const drop = (text) => { this.calls = this.calls.filter((o) => o !== q); if (!q.p.ghost) { q.p.stance = null; q.p.watch = 0; } this.talk.say('Passer-by', text, 3, 2); this.save.write(); }, worse = (text) => { q.stage = 'call'; q.t = Math.min(q.t, 2.5); this.talk.say('Passer-by', text, 3, 2); }, big = CRIMES[q.type].weight > 1.5, n = big ? 200 : 40, c = this.camp.c; const chance = (k, yes, no) => () => (Math.random() < k ? drop(yes) : worse(no));
    this.talk.open({ name: 'Passer-by', text: 'I saw what you did. I am calling the police.', cash: dollars(c.cash), who: q, options: [{ text: 'Pay them to forget it', sub: dollars(n), run: () => { if (c.cash < n) return worse('With what money?'); c.cash -= n; chance(big ? 0.6 : 0.88, 'I did not see a thing.', 'I will take that, and I am still calling.')(); } }, { text: 'Say it is not what it looks like', run: chance(big ? 0.12 : 0.4, 'Fine. But I am watching you.', 'It is exactly what it looks like.') }, { text: 'Tell them to walk away', run: chance(this.c.masked ? 0.6 : 0.42, 'All right! All right. I am going.', 'Help! Police!') }, { text: 'Leave them alone', run: () => {} }] });
  }

  // ---------------------------------------------------------- what E offers on the street
  offer(W) {
    const c = this.c; if (!c || this.on || !this.player.walking) return null; const law = this.court.offer(W); if (law) return law; const near = this.calls.find((q) => q.p && q.stage !== 'found' && !q.p.fall && hyp(q.p.x - W.x, q.p.z - W.z) < 2.3); if (near) return { d: 0, text: 'Talk to the caller', sub: 'Before they get through', run: () => this.plead(near) };
    const D = this.dell; if (D.who && !D.who.gone && !D.who.dead && hyp(D.who.x - W.x, D.who.z - W.z) < 2.4) return { d: 0.3, text: 'Talk to Dell', sub: 'He buys things and asks nothing', run: () => this.deal() };
    for (const q of this.boxes.values()) if (q && hyp(q.x - W.x, q.z - W.z) < 1.5) return { d: hyp(q.x - W.x, q.z - W.z), text: 'Take the package', sub: `Not yours. ${this.count('package', q.x, q.z)}`, run: () => this.grab(q) };
    if (W.speed < 2.6 && !this.law.stars) for (const p of this.people.list) { const dx = W.x - p.x, dz = W.z - p.z, d = hyp(dx, dz); if (d > 1.25 || Math.abs(p.y - W.y) > 1 || p.ghost || p.cop || p.mind || p.post || p.dead || p.fall || p.mad > 0 || p.scare > 0 || p.robbed || p.kind !== 'walk' && p.kind !== 'stand' || (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / (d || 1) > -0.25) continue; return { d: d + 0.5, text: 'Reach into their pocket', sub: this.count('pickpocket', p.x, p.z, p), run: () => this.pick(p) }; } return null;
  }
  start(job, station, title) { this.job = { ...job, station }; station.cfg.night = this.night; this.openWork(station, title); }
  pick(p) { const r = () => hash(p.tag, this.minute, this.calls.length + 1), cash = Math.round(8 + r() ** 2 * 170), items = [{ id: 'wallet', name: 'Wallet', value: cash, size: 1, color: '#5b3a24' }, ...(hash(p.tag, 7) < 0.7 ? [{ ...goodOf('phone'), size: 2 }] : []), ...(hash(p.tag, 9) < 0.18 ? [goodOf('rings')] : [])]; this.start({ type: 'pickpocket', p }, new Pocket({ items, look: p.tag % 60, sharp: this.c.masked && !this.night ? 1.4 : 1 }), 'Pickpocketing'); }
  /** A bike in a public rack belongs to somebody, and is locked. */
  locked(t) { const s = t?.slot; return this.c && s?.rack ? { text: `Break the lock on the ${this.cycles.title(t)}`, sub: `Not yours. ${this.count('bike', s.x, s.z)}`, run: () => this.start({ type: 'bike', t }, new Lock({ hard: t.kind === 'road' || t.kind === 'ebike' || t.kind === 'trail' ? 2 : t.kind === 'bmx' ? 0 : 1 }), 'Bike lock') } : null; }
  grab(q) { const c = this.c; if (!keep(c, 'package', q.name, 1, { holds: q.holds })) return this.toast('You cannot carry any more'); c.taken.push(q.key); if (c.taken.length > 60) c.taken.shift(); this.boxes.set(q.id, null); this.draw(); this.gain('package'); this.happen('package', { x: q.x, z: q.z, place: q.name, caught: hash(q.x, q.z, 5) < 0.12 }); if (hash(q.x, q.z, 3) < 0.4) this.proof('camera', 'package', this.id(2), `doorbell, ${q.name}`); this.toast('Package taken. Press I to open it'); this.save.write(); }
  /** What a crime that worked brings, more for several in a row. */
  gain() { const c = this.c, k = streak(c, this.minute); if (!c.met) { c.met = true; setTimeout(() => this.camp.on && this.talk.say('Text from an unknown number', 'Heard you have things to sell. Dell, in Grace, after 5 PM. Press I and I will show you where', 9, 2), 6000); } return k; }

  // ---------------------------------------------------------- in shops and restaurants
  lift(v) { const items = shelfOf(v.name, v.type), sharp = (this.c.masked ? 1.45 : 1) * (this.night ? 1 : 1.1); this.start({ type: 'shoplift', v }, new Shelf({ items, sharp, look: v.name.length * 7 % 60 }), `Shoplifting, ${v.name}`); }
  /** The way out of a restaurant with the bill still on the table. */
  bill(v, sum) {
    const c = this.camp.c, I = this.camp.inside, out = () => { I.tab = 0; this.save.write(); I.leave(); }; this.camp.sheet.open({ title: `The bill is ${dollars(sum)}`, sub: v.name, text: c.cash < sum ? `You have ${dollars(c.cash)}.` : '', rows: [{ text: 'Pay and leave', note: dollars(sum), off: c.cash < sum ? 'Not enough money' : '', run: () => { c.cash = Math.round((c.cash - sum) * 100) / 100; this.camp.chime(false); out(); } }, ...(c.cash < sum ? [{ text: 'Admit you cannot pay', note: 'It comes out of your next pay', run: () => { c.owed = Math.min(1e5, c.owed + sum); out(); } }] : []), { text: 'Walk out without paying', note: 'If the waiter sees you, they call the police', run: () => this.start({ type: 'dash', v, sum }, new Dash({ look: v.name.length * 5 % 60 }), `The bill, ${v.name}`) }], close: 'Stay' });
  }
  /** Left half way: whatever is in the hand by then counts. */
  quit() { const s = this.job?.station; if (s) this.finished(s); }
  finished(s) {
    const j = this.job, c = this.c, I = this.camp.inside; this.job = null; if (!j || !c || this.court.finished(j, s) || this.prowl.finished(j, s)) return; const got = s.took, sum = got.reduce((a, g) => a + g.value, 0);
    if (j.type === 'open') { c.goods.splice(c.goods.indexOf(j.g), 1); if (s.took.length && s.cfg.item.value) keep(c, s.cfg.item.id, j.g.from, 1); else if (!s.took.length) c.goods.push(j.g); this.save.write(); return; }
    if (j.type === 'shoplift') { const v = j.v, d = I.door || this.player.body, seen = s.caught || s.rings, at = { x: d.x, z: d.z, place: v.name, indoors: true }; if (!got.length) { if (s.caught) this.toast('They told you to get out'); return; } const k = this.gain(); for (const g of got) keep(c, g.id, v.name, k); this.happen('shoplift', { ...at, caught: seen }); if (Math.random() < (seen ? 1 : 0.35 + s.heed * 0.4)) this.proof('camera', 'shoplift', this.id(6), v.name); this.toast(s.rings && !s.caught ? 'The alarm at the door went off' : seen ? 'They saw you. Get out' : `${plural(got.length, 'thing')} in your jacket, worth ${dollars(sum)}`); if (seen) I.leave(); }
    else if (j.type === 'dash') { const d = I.door || this.player.body; if (!s.free && !s.caught) return; I.tab = 0; if (s.free) { this.gain(); this.toast(`You left without paying ${dollars(j.sum)}`); } this.happen('dash', { x: d.x, z: d.z, place: j.v.name, indoors: true, caught: s.caught || Math.random() < 0.3 + s.heed * 0.4 }); I.leave(); }
    else if (j.type === 'pickpocket') { const p = j.p; p.robbed = true; if (got.length) { const k = this.gain(); for (const g of got) if (g.id === 'wallet') { const n = Math.round(g.value * k); this.camp.c.cash += n; this.camp.flash(n); } else keep(c, g.id, 'a pocket', k); } if (got.length || s.caught) this.happen('pickpocket', { x: p.x, z: p.z, victim: s.caught ? p : null, caught: s.caught }); if (s.caught) this.people.fright(p, this.player.body, 7); }
    else if (j.type === 'bike') { const { t } = j; if (s.open) { this.gain(); this.player.mount(t); const r = this.player.ride; if (r) r.hot = true; } if (s.open || s.caught) this.happen('bike', { x: t.slot.x, z: t.slot.z, caught: s.caught }); }
    this.save.write();
  }

  // ---------------------------------------------------------- Dell
  get bike() { const D = this.dell; return this.cycles.rides.find((q) => q.hot && !q.rider && hyp(q.x - D.x, q.z - D.z) < 16); }
  deal(text) {
    const c = this.c, who = 'Dell', list = c.goods.filter((g) => g.id !== 'package' && g.value > 0), cash = (n) => { const p = this.camp.c; p.cash = Math.round((p.cash + n) * 100) / 100; c.sold += n; this.camp.flash(n); this.camp.chime(n > 80); this.save.write(); }; if (this.law.stars) return this.talk.say(who, 'Not with police behind you. Go away.', 3, 2);
    const all = list.reduce((a, g) => a + paysFor(c, g), 0), q = this.bike, worth = q && paysFor(c, { value: (GOODS[q.kind] || GOODS.bike)[1] }), options = []; if (all) options.push({ text: `Sell ${list.length > 1 ? `all ${list.length} things` : `the ${goodOf(list[0].id).name.toLowerCase()}`}`, sub: dollars(all), run: () => { c.goods = c.goods.filter((g) => !list.includes(g)); cash(all); this.deal('Pleasure. I never saw you.'); } });
    if (q) options.push({ text: `Sell the ${this.cycles.title(q).toLowerCase()}`, sub: dollars(worth), run: () => { this.cycles.remove(q); cash(worth); this.deal('Nice bike. Shame about the owner.'); } }); if (list.length > 1) for (const g of [...list].sort((a, b) => b.value - a.value).slice(0, 3)) options.push({ text: `Only the ${goodOf(g.id).name.toLowerCase()}`, sub: dollars(paysFor(c, g)), run: () => { c.goods.splice(c.goods.indexOf(g), 1); cash(paysFor(c, g)); this.deal('Good. What else?'); } }); options.unshift(...this.prowl.options(cash)); options.push({ text: 'That is all', run: () => {} });
    this.talk.open({ name: who, text: text || (c.file.warrant ? 'Your face is on a poster. I pay less for that.' : all || q || this.prowl.car ? 'Let me see it. I do not ask, you do not tell.' : 'You have nothing for me. Bring bikes, phones, cars, anything that sells.'), cash: dollars(this.camp.c.cash), who: this, options });
  }

  // ---------------------------------------------------------- pockets
  /** The card behind the I key: what is carried, the mask, and what police have. */
  pockets() {
    const c = this.c; if (!c || this.on) return false; if (c.jail) return this.court.jail.card(); const f = c.file, box = c.goods.find((g) => g.id === 'package'), names = {}; for (const g of c.goods) { const n = goodOf(g.id).name; names[n] = (names[n] || 0) + 1; } const have = Object.entries(names).map(([n, k]) => (k > 1 ? `${n} (${k})` : n)).join(', '), rows = [{ text: c.masked ? 'Uncover your face' : 'Cover your face', note: c.masked ? 'Now covered' : 'Harder to identify, but people pay attention', run: () => { c.masked = !c.masked; this.toast(c.masked ? 'Your face is covered' : 'Your face is uncovered'); this.save.write(); } }];
    if (box) rows.push({ text: 'Open a package', note: `From ${box.from}`, run: () => this.start({ type: 'open', g: box }, new Unbox({ item: goodOf(box.holds || 'socks') }), 'What is in it') }); if (c.met) rows.push({ text: 'Show me the way to Dell', note: this.dealing ? 'He is there now' : 'There from 5 PM to 4 AM', run: () => this.setRoute({ x: this.dell.x, z: this.dell.z, name: 'Dell' }) }); rows.push(...this.prowl.line()); if (c.goods.length) rows.push({ text: 'Throw it all away', note: 'Nothing to be caught with', run: () => { c.goods = []; this.save.write(); this.toast('Gone'); } });
    if (c.case || this.camp.c.record.length) rows.push({ text: 'Your court record', note: this.court.state === 'none' ? '' : `Court ${dateText(c.case.date)}`, run: () => this.court.show() });
    this.camp.sheet.open({ title: 'Your pockets', sub: caseText(f), text: `${have ? `You are carrying: ${have}.` : 'Nothing in them that is not yours.'}${f.lines.length ? ` Police have: ${f.lines.slice(-3).map((l) => l.what).join('; ')}.` : ''}`, rows, close: 'Close' }); return true;
  }
  /** After a ticket. Returns what to add to the news about it. */
  ticketed() { const n = this.c ? handBack(this.c) : 0; return n ? `They took back ${plural(n, 'stolen thing')}` : ''; }

  // ---------------------------------------------------------- packages on doorsteps
  survey(b) {
    const homes = this.camp.homes; if (!homes) return; const day = dayOf(this.minute), h = hourOf(this.minute); if (this.at && this.at[2] === day && hyp(this.at[0] - b.x, this.at[1] - b.z) < 30) return; this.at = [b.x, b.z, day]; if (h < 9) this.at = null; const was = this.boxes; this.boxes = new Map();
    let real = 0; if (h >= 9) for (const a of homes) { if (Math.abs(a.x - b.x) > 150 || Math.abs(a.z - b.z) > 150 || hash(a.x, a.z, day) > 0.11 || real > 9) continue; const id = `${day}:${Math.round(a.x)},${Math.round(a.z)}`; if (was.has(id)) { const o = was.get(id); this.boxes.set(id, o); if (o) real++; continue; } if (this.c.taken.includes(id)) continue; const s = arriveOnFoot(this.w, this.ground, this.roads, a.x, a.z, a.street), W = s.d < 40 && wallNear(this.w, this.ground, s.x, s.z, 8); if (!W || !behind(this.w, this.ground, W, s.x, s.z).locked) { this.boxes.set(id, null); continue; } const x = W.x + W.nx * 0.45, z = W.z + W.nz * 0.45, y = this.ground.height(x, z, terrain(this.w, x, z)); let n = 0; real++; this.boxes.set(id, { id, key: id, x, z, y, h: Math.atan2(W.nx, W.nz), name: a.name, holds: boxOf(() => hash(a.x, a.z, day, ++n)) }); }
    this.draw();
  }
  draw() { let i = 0; for (const q of this.boxes.values()) { if (!q) continue; let m = this.meshes[i++]; if (!m) { this.geo ||= new THREE.BoxGeometry(0.42, 0.28, 0.32).translate(0, 0.14, 0); this.tape ||= new THREE.BoxGeometry(0.425, 0.285, 0.05).translate(0, 0.14, 0); m = new THREE.Group(); const a = new THREE.Mesh(this.geo, new THREE.MeshLambertMaterial({ color: '#b98d5c' })); a.castShadow = true; m.add(a, new THREE.Mesh(this.tape, new THREE.MeshLambertMaterial({ color: '#dcc794' }))); this.group.add(m); this.meshes.push(m); } m.visible = true; m.position.set(q.x, q.y, q.z); m.rotation.y = q.h; } for (; i < this.meshes.length; i++) this.meshes[i].visible = false; }

  // ---------------------------------------------------------- every frame
  update(dt, going, live = going) {
    this.clock = (this.clock || 0) + dt; const c = this.c; this.group.visible = !!c && !this.camp.inside?.on; this.mask.visible = !!c?.masked; if (!c) { this.court.mark.visible = false; return; } if (!going || this.on) return; this.court.update(dt, live && !this.talk.on); const b = this.player.body, L = this.law; this.phone(dt); if (this.talk.on && (this.talk.who === this || this.calls.includes(this.talk.who))) { const o = this.talk.who === this ? this.dell : this.talk.who.p; if (hyp(o.x - b.x, o.z - b.z) > 4) this.talk.end(); }
    if ((this.t -= dt) > 0) return; this.t = 0.5; cool(c, this.minute); if (this.camp.inside?.on) return; this.survey(b); const o = L.eye, d = o ? hyp(o.x - b.x, o.z - b.z) : 1e9; if (L.stars || d > 1e8) return;
    if (this.player.driving && this.player.car.stolen && this.player.car.reported && d < 60) { L.told = this.now(); this.proof('officer', 'theft', this.id(d), this.street(b.x, b.z)); L.commit('theft', 'stolen plate', true); L.wake(4); } else if (this.player.driving && d < 45 && b.speed > 3 && !(this.asked > this.now()) && lacks(this.camp.c.licence, this.player.car.spec)) { this.asked = this.now() + 240; L.told = this.now(); L.commit('licence', '', true); L.wake(1); } else if (c.file.warrant && d < (c.masked ? 9 : this.player.driving ? 22 : 40) * (this.night ? 0.7 : 1)) { L.told = this.now(); L.commit('warrant', '', true); }
  }
}
