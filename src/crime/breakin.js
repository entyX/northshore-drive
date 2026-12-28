/**
 * Bigger jobs: homes and closed shops at night, the till of an open shop, and cars that Dell has a buyer for.
 * Rules first, then the parts done by hand. No drawing, so it runs in Node. Nobody is ever armed: a robbery is talk and nerve.
 */
import { DAY, hourOf, dayOf, dateText } from '../life-sim/clock.js';
import { Sneak } from './hands.js';
import { hash, goodOf, isNight } from './rules.js';

// ---------------------------------------------------------- who is at home, and what there is
const weekend = (m) => /^S/.test(dateText(m));
/** A home as it is right now, the same for everybody: `who` is out, awake or asleep. i: the building. */
export function homeNow(i, minute, garage = false) {
  const d = dayOf(minute), h = hourOf(minute), r = hash(i, d, h < 8 ? 1 : h < 17 ? 2 : h < 23 ? 3 : 4), who = garage ? 'out' : h >= 8 && h < 17 ? (r < (weekend(minute) ? 0.45 : 0.85) ? 'out' : 'awake') : h >= 17 && h < 23 ? (r < 0.3 ? 'out' : 'awake') : r < 0.15 ? 'out' : 'asleep';
  return { who, garage, alarm: !garage && hash(i, 21) < 0.35, dog: !garage && hash(i, 22) < 0.2, open: hash(i, d, 23) < 0.12, rich: hash(i, 24), hard: hash(i, 25) < 0.4 ? 1 : 0 };
}
/** What can be told from the path. Only true things, but not all of them. */
export function signs(q, minute) {
  if (q.garage) return 'A side door, and nobody about.'; const dark = isNight(minute), l = [q.who === 'awake' ? (dark ? 'The lights are on and a television is talking.' : 'There is a car outside and music in the kitchen.') : q.who === 'asleep' ? 'All the lights are off. A car is outside.' : dark ? 'All the lights are off, and there is no car.' : 'No car outside, and yesterday\'s paper is on the step.'];
  if (q.alarm) l.push('A sticker on the window says there is an alarm.'); if (q.dog) l.push('There is a dog bowl by the step.'); return l.join(' ');
}
const HOME = ['laptop', 'phone', 'rings', 'watch', 'console', 'speaker', 'headphones', 'perfume', 'wine', 'shades', 'coffee', 'sneakers', 'candle', 'silver', 'camera', 'jewels'], GARAGE = ['tools', 'bits', 'speaker', 'sneakers', 'dogfood', 'saw', 'wine', 'paper'], SHOP = { market: ['wine', 'steak', 'razor', 'vitamins', 'coffee', 'phone'], other: ['laptop', 'watch', 'headphones', 'speaker', 'shades', 'perfume', 'phone', 'shirt'] };
/** Six things to find. The better the home, the more of the dear ones; `hid` ones are in a drawer. rnd: 0..1 */
export function haul(kind, rnd, rich = 0.5) {
  const l = [...(kind === 'home' ? HOME : kind === 'garage' ? GARAGE : SHOP[kind] || SHOP.other)], out = []; while (out.length < 6 && l.length) { const n = 1 + (rnd() < rich ? 1 : 0), pick = Array.from({ length: n }, () => Math.floor(rnd() * l.length)).sort((a, b) => goodOf(l[b]).value - goodOf(l[a]).value)[0]; out.push(goodOf(l.splice(pick, 1)[0])); }
  return out.map((g, i) => ({ ...g, hid: i % 2 === 1 }));
}
/** Places are left alone for a week after they were hit. n tells kinds of places apart. */
export const markOf = (n, at, minute) => `${dayOf(minute)}:${Math.round(n)},${at}`;
export const hitLately = (taken, n, at, minute) => taken.some((k) => { const [d, rest] = k.split(':'); return rest === `${Math.round(n)},${at}` && dayOf(minute) - +d < 7; });
export const AT = { home: -99001, shop: -99002, till: -99003 };
export const numberOf = (name) => [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 900001, 7);
/** What is in a till: more in the evening, when the day has been paid in. */
export const tillOf = (name, type, minute) => Math.round((type === 'market' ? 170 : 260) + hash(numberOf(name), dayOf(minute)) * (type === 'market' ? 330 : 420) + (hourOf(minute) >= 17 ? 150 : 0));

// ---------------------------------------------------------- cars to order
/** The highest rank of car Dell trusts somebody with, by how many he has had from them. */
export const trust = (cars) => [5, 6, 8, 9, 10, 11, 13, 14, 15, 17][Math.min(9, cars)];
/** What he pays: about a quarter of the price for one that was ordered, far less for one that was not, and less again for a damaged one. worth: 0.2 to 1. */
export const carPays = (price, worth = 1, ordered = false) => Math.max(40, Math.round((price * (ordered ? 0.27 : 0.14) * Math.max(0.1, Math.min(1, worth))) / 10) * 10);
export const ORDER_DAYS = 3;

// ---------------------------------------------------------- by hand
/** A door that is locked: hold to push the latch, and let go in the green. Too far makes a noise. */
export class Latch extends Sneak {
  constructor(cfg, o) { super({ n: 3 + (cfg.hard || 0), shout: 'Hey! That is not your house!', none: 'The door is locked', look: 23, ...cfg }, o); this.room = 'street'; this.view = { eye: [0.45, 1.6, 3.5], at: [0.1, 1.12, 0], half: 1.7 }; this.v = 0; this.x = -4; this.rest = 3; this.spot(); }
  spot() { const a = 0.45 + this.rnd() * 0.36; this.band = [a, a + 0.15 - 0.03 * (this.cfg.hard || 0)]; }
  watch(dt) { if (this.rest > 0) { this.rest -= dt; this.eye = 0; if (this.rest <= 0) { this.x = -4; this.beep('tap'); } return; } this.x += dt * 1.35; const a = this.x; this.eye = a < -2.1 || a > 1.5 ? 0 : a < -1.35 ? 1 : 2; if (a > 4) this.rest = 2 + this.rnd() * 4; }
  step(dt) { super.step(dt); if (!this.on) this.v = Math.max(0, this.v - dt * 1.6); }
  work(id, dt) { if (id !== 'latch' || this.open) return; if (this.eye === 2) return this.risk(dt, 0.9); this.v += dt * (0.5 + this.marks.length * 0.09); if (this.v > 1) { this.v = 0; this.on = null; this.beep('bad'); this.say('That was loud', 0.2); this.risk(1, 0.26); } }
  lift() { const [a, b] = this.band, v = this.v; if (v < 0.12 || this.open) return; this.v = 0; if (v < a || v > b) { this.beep('fair'); this.say(v < a ? 'Not far enough' : 'Too far', 0.4); return; } this.marks.push(1); this.beep('scan'); this.spot(); if (this.marks.length >= this.goal) { this.open = true; this.say('The door is open', 1); this.beep('good'); this.end = 0.8; } else this.say('It moved', 0.8); }
  things() {
    const w = this.cfg.shop ? '#7f8d93' : '#a4573c', l = [{ id: 'wall', kind: 'box', w: 5, h: 3, d: 0.1, color: this.cfg.shop ? '#9a8f80' : '#b8c0b4', x: 0, y: 0, z: -0.25 }, { id: 'frame', kind: 'box', w: 1.2, h: 2.25, d: 0.06, color: '#eceae0', x: 0, y: 0, z: -0.18 }, { id: 'door', kind: 'box', w: 1, h: 2.12, d: 0.06, color: w, x: this.open ? -0.35 : 0, y: 0, z: -0.14 }, { id: 'pane', kind: 'box', w: 0.6, h: 0.55, d: 0.02, color: '#2a3a44', x: this.open ? -0.35 : 0, y: 1.35, z: -0.105 }, { id: 'latch', kind: 'box', w: 0.26, h: 0.13, d: 0.05, color: '#f0c65a', x: 0.33 - this.v * 0.07, y: 0.98, z: -0.08, use: !this.open, tag: this.open ? 'Open' : 'Hold to push the latch', bar: this.open ? undefined : { v: Math.min(1, this.v), a: this.band[0], b: this.band[1], wide: true } }];
    if (this.rest <= 0) l.push(this.watcher({ id: 'passer', x: this.x, y: 0, z: 0.35, ry: this.eye === 2 ? Math.PI : Math.PI / 2, tagY: 1.9 })); return l;
  }
  panel() { return this.end ? null : { title: `${this.marks.length} of ${this.goal} times moved`, buttons: [{ id: 'go', text: this.out }] }; }
  hint() { return this.eye === 2 ? 'Let go until they have passed' : 'Hold the mouse on the latch, and let go when the mark is in the green'; }
}

const PLACES = [[-1.75, 0.76, -0.5], [-1.0, 0.76, -0.5], [-0.2, 0.76, -0.5], [0.55, 0.76, -0.5], [1.35, 0.76, -0.5], [2.1, 0.76, -0.5]], BAG = 9;
/**
 * Inside: open drawers and fill the bag before the time is up. cfg: items, time (seconds), sleeper, dog, alarm, safe (dollars, in shops).
 * After it: took, cash, rings (the alarm went off or the owner came back) and caught (somebody saw your face).
 */
export class Loot extends Sneak {
  constructor(cfg, o) { super({ time: 40, shout: cfg.dog ? 'The dog wakes the whole street' : 'Who is there? I am calling the police!', none: 'The bag is empty', out: 'Get out', ...cfg }, o); this.room = 'hall'; this.view = { eye: [0.2, 2.3, 5.4], at: [0.2, 0.92, -0.8], half: 3.7 }; this.t0 = this.cfg.time; this.rings = false; this.cash = 0; this.v = 0; this.safe = 0; this.way = 1; }
  get full() { return this.took.reduce((a, g) => a + g.size, 0); }
  watch(dt) { if (this.cfg.sleeper || this.cfg.dog) super.watch(dt); else this.eye = 0; }
  step(dt) { super.step(dt); if (this.end || this.over) return; const was = this.t0; this.t0 = Math.max(0, was - dt); if (Math.ceil(was) !== Math.ceil(this.t0) && this.t0 < 10) this.beep('tap'); if (!this.t0) { this.rings = true; this.end = 1.4; this.beep('bad'); this.say(this.cfg.alarm ? 'The alarm is ringing. Out!' : this.cfg.late || 'A car door. They are back!', 0); } this.v += dt * this.way * (0.85 + this.safe * 0.25); if (this.v > 1 || this.v < 0) { this.v = Math.max(0, Math.min(1, this.v)); this.way *= -1; } }
  work(id, dt) {
    if (this.eye === 2) return this.risk(dt, 1.1); if (id === 'alarm') { if (this.grow(id, dt, 4)) { this.t0 += 16; this.beep('good'); this.say('The alarm waits a little longer', 0.9); } return; }
    if (id === 'safe') { if (this.safe >= 3) return; if (this.v > 0.36 && this.v < 0.64) { if (this.grow(`turn${this.safe}`, dt, 0.8)) { this.safe++; this.beep('scan'); if (this.safe === 3) { this.cash = this.cfg.safe; this.beep('good'); this.say(`The safe is open: $${this.cash}`, 1); } } } else this.did[`turn${this.safe}`] = Math.max(0, (this.did[`turn${this.safe}`] || 0) - dt * 0.9); return; }
    const i = +id.slice(1), g = this.cfg.items[i]; if (!g) return; if (id[0] === 'd') { if (this.grow(id, dt, 0.8)) this.beep('tap'); return; } if (this.full + g.size > BAG) { if (!this.did[id]) this.say('The bag is too full for that', 0.3); this.did[id] ||= 0.01; return; } if (this.grow(id, dt, 0.5 + g.size * 0.45)) { this.took.push(g); this.beep('drop'); this.say(`In the bag: ${g.name.toLowerCase()}`, 0.7); }
  }
  things() {
    const shop = this.cfg.safe !== undefined, wood = shop ? '#7f898c' : '#6e4b32', l = [{ id: 'chest', kind: 'box', w: 4.6, h: 0.74, d: 0.62, color: wood, x: 0.15, y: 0, z: -0.62 }, { id: 'top', kind: 'box', w: 4.7, h: 0.03, d: 0.7, color: shop ? '#c4cac8' : '#8a6244', x: 0.15, y: 0.73, z: -0.6 }];
    this.cfg.items.forEach((g, i) => { const [x, y, z] = PLACES[i], o = g.hid ? this.did[`d${i}`] || 0 : 1, v = this.did[`g${i}`] || 0; if (g.hid) l.push({ id: `d${i}`, kind: 'box', w: 0.62, h: 0.26, d: 0.5, color: shop ? '#99a3a6' : '#94694a', x, y: 0.42, z: -0.5 + o * 0.32, use: o < 1, tag: o < 1 ? 'Drawer' : undefined, bar: o && o < 1 ? { mood: true, v: o } : undefined }); if (o >= 1 && v < 1) l.push({ id: `g${i}`, kind: 'good', shape: g.shape, color: g.color, x, y: (g.hid ? 0.69 : y) + v * 0.12, z: (g.hid ? 0 : z) + v * 0.2, big: true, use: true, held: true, tag: `${g.name}, $${g.value}`, bar: v > 0.02 ? { mood: true, v } : undefined }); });
    if (this.cfg.alarm && !(this.did.alarm >= 1)) l.push({ id: 'alarm', kind: 'box', w: 0.26, h: 0.34, d: 0.06, color: Math.ceil(this.t0 * 2) % 2 ? '#e4e8e4' : '#e2b8b2', x: -2.75, y: 1.3, z: -1.2, use: true, tag: 'Alarm: hold for more time', bar: this.did.alarm ? { mood: true, v: this.did.alarm } : undefined });
    if (shop) { l.push({ id: 'safe', kind: 'box', w: 0.62, h: 0.72, d: 0.5, color: this.safe >= 3 ? '#2f9a5a' : '#2b3438', x: 3, y: 0.75, z: -0.7, use: this.safe < 3, tag: this.safe >= 3 ? 'Empty' : `Safe, ${this.safe} of 3`, bar: this.safe >= 3 ? undefined : { v: this.v, a: 0.36, b: 0.64, wide: true } }, { id: 'stand', kind: 'box', w: 0.75, h: 0.74, d: 0.6, color: '#59656a', x: 3, y: 0, z: -0.7 }); }
    if (this.cfg.sleeper || this.cfg.dog) l.push(this.watcher({ id: 'who', x: -0.6, y: 0, z: -2.6, ry: [Math.PI, 1.5, 0][this.eye], tag: this.eye === 2 ? 'Listening' : this.eye === 1 ? 'Something moved' : this.cfg.dog && !this.cfg.sleeper ? 'Neighbour with a dog' : 'Half asleep' })); return l;
  }
  panel() { return this.end ? null : { title: `${this.cfg.alarm ? 'Alarm in' : 'Time'} ${Math.ceil(this.t0)} s. Bag ${this.full} of ${BAG}${this.cash ? `, $${this.cash}` : ''}`, buttons: [{ id: 'go', text: this.out }] }; }
  hint() { return this.eye === 2 ? 'Let go! Not a sound' : this.cfg.safe !== undefined ? 'Hold the mouse on things to take them. Hold the safe only while the mark is in the green' : 'Hold the mouse on drawers and things. Get out before the time is up'; }
}

/**
 * The till of an open shop: talk, and nothing else. Hold the mouse on the clerk to press them. Too calm and they stop filling the bag,
 * too scared and they scream. Now and then a hand goes to the alarm button: click it in time.
 */
export class Till extends Sneak {
  constructor(cfg, o) { super({ sum: 300, none: 'The bag is empty', out: 'Take the bag and go', ...cfg }, o); this.fear = 0.3; this.cash = 0; this.part = 0; this.hand = 0; this.next = 4 + this.rnd() * 3; this.silent = false; this.stopped = 0; this.lines = 0; this.view = { eye: [0.28, 1.0, 2.5], at: [0.28, 0.3, -0.4], half: 1.6 }; }
  watch() {}
  get band() { return [0.45, 0.78]; }
  step(dt) {
    if (this.end || this.over) return; const [a, b] = this.band; if (this.on !== 'clerk') this.fear = Math.max(0, this.fear - dt * 0.13); if (this.fear >= a && this.fear <= b && !this.hand) { this.part = Math.min(1, this.part + dt / 17); this.cash = Math.round((this.cfg.sum * this.part) / 5) * 5; if (this.part >= 1) { this.end = 1; this.beep('good'); this.say('That is all there is!', 1); } }
    if (this.hand) { if ((this.hand -= dt) <= 0) { this.hand = 0; this.next = 5 + this.rnd() * 4; if (!this.silent) { this.silent = true; this.say('Did they press something?', 0.2); } } } else if (!this.silent && (this.next -= dt) <= 0) { this.hand = 1.5; this.beep('tap'); }
  }
  touch(id) { if (id === 'button' && this.hand) { this.hand = 0; this.stopped++; this.next = 4 + this.rnd() * 4; this.beep('scan'); this.say('"Hands on the counter."', 0.8); } else if (id === 'clerk') this.say(['"The money. In the bag."', '"Nobody gets hurt. Keep going."', '"Faster."', '"Look at the till, not at me."'][this.lines++ % 4], 0.6); }
  work(id, dt) { if (id !== 'clerk') return; this.fear += dt * 0.42; if (this.fear >= 1) { this.fear = 1; this.caught = true; this.end = 1.5; this.beep('bad'); this.say('"Help! Somebody help!"', 0); } }
  things() {
    const [a, b] = this.band, ok = this.fear >= a && this.fear <= b, l = [{ id: 'clerk', kind: 'person', look: this.cfg.look ?? 11, x: -0.1, y: -1, z: -0.85, ry: 0, use: true, tag: this.fear > b ? 'About to scream' : ok ? 'Filling the bag' : 'Playing for time', loud: this.fear > b, tagY: 1.86, bar: { v: this.fear, a, b, wide: true } }, { id: 'till', kind: 'box', w: 0.46, h: 0.3, d: 0.36, color: '#2f383c', x: 0.62, y: 0, z: -0.2 }, { id: 'drawer', kind: 'box', w: 0.42, h: 0.07, d: 0.34, color: '#88949a', x: 0.62, y: 0.01, z: ok ? 0.1 : -0.1 }, { id: 'bag', kind: 'good', shape: 'bag', color: '#3a2f27', x: -0.55, y: 0, z: 0.1, big: true, tag: `$${this.cash}` }];
    l.push({ id: 'button', kind: 'box', w: 0.13, h: 0.06, d: 0.13, color: this.hand ? '#e0372c' : '#6d2621', x: 1.12, y: 0, z: 0, use: this.hand > 0, tag: this.hand ? 'Their hand! Click it' : undefined, bar: this.hand ? { mood: true, v: this.hand / 1.5 } : undefined }); return l;
  }
  panel() { return this.end ? null : { title: `$${this.cash} in the bag`, buttons: [{ id: 'go', text: this.out }] }; }
  hint() { return this.hand ? 'They are reaching for the alarm. Click it!' : this.fear > this.band[1] ? 'Let go! They are about to scream' : 'Hold the mouse on the clerk to press them, and keep the mark in the green'; }
}
