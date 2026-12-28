/** What is done by hand in jail: sorting laundry, a game of twenty-one for noodles, lifting weights, and the laundry cart. Runs in Node. */
import { Station } from '../work/station.js';
import { Sort } from '../work/sort.js';
import { KITS } from '../work/kits.js';
import { Sneak } from './hands.js';
import { newDeck, count, ORANGE } from './jail.js';
import { anyLook } from '../looks.js';
/** Somebody in the clothes of the place. */
const wears = (n, top, colour, low) => ({ ...anyLook(n), top, legs: 1, hat: 0, bag: 0, glasses: 0, suit: { topColour: colour, legsColour: low } });
const G = (name, bin, color, shape = 'bag') => ({ name, bin, color, shape }), packets = (n) => `${n} ${n === 1 ? 'packet' : 'packets'}`;
const LAUNDRY = { station: Sort, n: 12, wall: '#5c7480', top: '#9aa2a4', sheet: 'Laundry', bins: [{ id: 'suits', name: 'Uniforms', color: '#c65a1c' }, { id: 'sheets', name: 'Sheets', color: '#7f97a5' }, { id: 'towels', name: 'Towels', color: '#3f77b0' }, { id: 'guards', name: 'Guards', color: '#22344d' }, { id: 'mend', name: 'Mending', color: '#8a4a5a' }], goods: [G('Orange shirt', 'suits', ORANGE), G('Orange trousers', 'suits', '#c65a1c'), G('Bed sheet', 'sheets', '#eef0ec'), G('Pillowcase', 'sheets', '#dfe5e6'), G('Bath towel', 'towels', '#a9c4d6'), G('Dish towel', 'towels', '#8fb3c9'), G('Guard shirt', 'guards', '#22344d'), G('Guard jacket', 'guards', '#1a2536'), G('Torn shirt', 'mend', '#a8532a'), G('Sheet with a hole', 'mend', '#c9ccc4')] };
const KIT = { kitchen: KITS.dishes, laundry: LAUNDRY, books: KITS.books };
/** The bench for a turn of work. It is never as busy as a real job. */
export function turnOf(kind, o = {}) { const k = KIT[kind], s = new k.station({ ...k, n: { kitchen: 4, laundry: 12, books: 6 }[kind] }, { rank: 0, ...o }); s.out = 'Stop here'; return s; }

/** Twenty-one against somebody from the next cell. `net`: packets won, or lost when below nothing. */
export class Cards extends Station {
  constructor(cfg, o) { super({ n: 1, wall: '#5c7480', top: '#7d868b', ...cfg }, o); this.limit = Infinity; this.room = 'cell'; this.them = wears(this.cfg.look ?? 17, 0, ORANGE, ORANGE); this.out = 'Leave the table'; this.net = 0; this.phase = 'stake'; this.mine = []; this.his = []; this.wait = 0; this.view = { eye: [0, 1.05, 1.5], at: [0, 0.14, -0.2], half: 0.95 }; }
  get left() { return null; } get purse() { return this.cfg.noodles + this.net; }
  deal(n) { this.stake = n; this.deck = newDeck(this.rnd); this.mine = [this.deck.pop(), this.deck.pop()]; this.his = [this.deck.pop(), this.deck.pop()]; this.phase = count(this.mine) === 21 ? 'his' : 'mine'; this.wait = 0.8; this.beep('tap'); }
  act(id, phase) {
    if (phase !== 'down' || this.end || this.over) return; if (this.phase === 'stake') { const n = +id.slice(1); if (id === 'stop') this.end = 0.2; else if (n > 0 && n <= Math.min(3, this.purse)) this.deal(n); return; }
    if (this.phase === 'mine') { if (id === 'hit' || id === 'deck') { this.mine.push(this.deck.pop()); this.beep('tap'); if (count(this.mine) > 21) this.close(-1, 'Too many. You lose this one'); else if (count(this.mine) === 21) this.phase = 'his'; } else if (id === 'stand') { this.phase = 'his'; this.wait = 0.7; } } else if (this.phase === 'done') { if (id === 'stop' || this.purse < 1) this.end = 0.2; else if (id === 'more') { this.phase = 'stake'; this.mine = []; this.his = []; } }
  }
  /** They take cards until seventeen, one at a time so it can be followed. */
  step(dt) { if (this.phase !== 'his' || (this.wait -= dt) > 0) return; this.wait = 0.75; if (count(this.his) < 17) { this.his.push(this.deck.pop()); this.beep('tap'); return; } const a = count(this.mine), b = count(this.his); this.close(b > 21 || a > b ? 1 : a === b ? 0 : -1, b > 21 ? 'They have too many. You win' : a > b ? `${a} beats ${b}. You win` : a === b ? 'The same. Nobody wins' : `${b} beats ${a}. You lose`); }
  close(k, text) { this.net += k * this.stake; this.phase = 'done'; this.say(text, k > 0 ? 1 : k ? 0 : 0.5); this.beep(k > 0 ? 'good' : k ? 'bad' : 'fair'); }
  things() {
    const l = [{ id: 'them', kind: 'person', x: 0, y: -1, z: -0.95, look: this.them, use: false }], hide = this.phase === 'mine'; this.his.forEach((c, i) => l.push({ id: `h${i}`, kind: 'playing', x: (i - (this.his.length - 1) / 2) * 0.2, y: 0.002 + i * 0.002, z: -0.28, text: hide && i ? '' : `${c.f}${c.s}`, color: c.red ? '#b3261e' : '#14201c' })); this.mine.forEach((c, i) => l.push({ id: `m${i}`, kind: 'playing', x: (i - (this.mine.length - 1) / 2) * 0.2, y: 0.002 + i * 0.002, z: 0.2, text: `${c.f}${c.s}`, color: c.red ? '#b3261e' : '#14201c' }));
    l.push({ id: 'deck', kind: 'box', w: 0.16, h: 0.045, d: 0.22, color: '#24406b', x: 0.72, y: 0, z: -0.05, use: this.phase === 'mine', tag: this.phase === 'mine' ? 'Take a card' : undefined }); for (let i = 0; i < Math.min(6, this.purse); i++) l.push({ id: `n${i}`, kind: 'box', w: 0.13, h: 0.035, d: 0.13, color: i % 2 ? '#e8b23a' : '#d8412f', x: -0.78 + (i % 2) * 0.15, y: Math.floor(i / 2) * 0.037, z: 0.12, tag: i ? undefined : packets(this.purse) }); return l;
  }
  panel() {
    if (this.end) return null; const you = this.mine.length ? `You have ${count(this.mine)}` : ''; return { stake: { title: `How many packets of noodles? You have ${this.purse}`, buttons: [...[1, 2, 3].filter((n) => n <= this.purse).map((n) => ({ id: `b${n}`, text: packets(n) })), { id: 'stop', text: 'Leave the table' }] }, mine: { title: you, buttons: [{ id: 'hit', text: 'Take a card' }, { id: 'stand', text: 'Stop here' }] }, his: { title: `${you}. They take cards until 17`, buttons: [] }, done: { title: `You have ${packets(this.purse)}`, buttons: [...(this.purse > 0 ? [{ id: 'more', text: 'Play again' }] : []), { id: 'stop', text: 'That is enough' }] } }[this.phase];
  }
  hint() { return this.phase === 'mine' ? 'Get closer to 21 than they do, without going over' : ''; }
}

/** The bar goes up while the mouse is held. Let it go inside the green, and catch it before it falls on you. */
export class Lift extends Station {
  constructor(cfg, o) { super({ n: 6, limit: 70, wall: '#5c7480', top: '#5e676b', ...cfg }, o); this.out = 'Stop here'; this.room = 'cell'; this.v = 0; this.on = false; this.next(); this.view = { eye: [0, 0.85, 1.9], at: [0, 0.42, 0], half: 0.98 }; }
  next() { const w = 0.2 - this.marks.length * 0.018; this.a = 0.45 + this.rnd() * (0.5 - w); this.b = this.a + w; }
  act(id, phase) { if (this.end) return; if (phase === 'down') this.on = true; else if (phase === 'up' && this.on) { this.on = false; if (this.v < 0.15) return; const ok = this.v >= this.a && this.v <= this.b, near = Math.min(Math.abs(this.v - this.a), Math.abs(this.v - this.b)); this.mark(ok ? 1 : near < 0.08 ? 0.5 : 0, ok ? 'Clean' : this.v < this.a ? 'Not high enough' : 'Too far, that hurts'); this.next(); } }
  step(dt) { if (this.on) { this.v = Math.min(1, this.v + dt * (0.55 + this.marks.length * 0.06)); if (this.v >= 1) { this.on = false; this.mark(0, 'Too far, that hurts'); this.next(); } } else this.v = Math.max(0, this.v - dt * 1.5); }
  things() { const y = 0.12 + this.v * 0.62, tip = this.on ? Math.sin(this.t * 17) * 0.012 * this.v : 0; return [{ id: 'bar', kind: 'barbell', x: tip, y, z: 0, use: true, tag: this.on ? undefined : 'Hold to lift', bar: { v: this.v, a: this.a, b: this.b } }, ...[-1, 1].map((k) => ({ id: `s${k}`, kind: 'box', w: 0.07, h: 0.12, d: 0.3, color: '#2f383c', x: k * 0.5, y: 0, z: 0 }))]; }
  hint() { return this.on ? 'Let go when the mark is in the green' : 'Hold the mouse on the bar to lift it'; }
}

/** Into the laundry cart and under the sheets before the truck leaves, while the guard looks elsewhere. `free` when it worked. */
export class Cart extends Sneak {
  constructor(cfg, o) { super({ n: 1, out: 'Walk away', shout: 'Out of there! Hands where I can see them!', none: 'The laundry truck is at the door', look: wears(23, 6, '#22344d', '#1b2432'), sharp: cfg.help ? 0.72 : 1.15, wall: '#5c7480', ...cfg }, o); this.room = 'laundry'; this.view = { eye: [0.4, 2.7, 6], at: [0.4, 0.75, -0.3], half: 4.1 }; this.x = -2.4; this.time = this.full = cfg.help ? 48 : 36; this.roll = 0; }
  get in() { return this.x >= 1; } get under() { return [0, 1, 2].filter((i) => this.did[`s${i}`] >= 1).length; }
  step(dt) { if (this.roll) { this.roll += dt; this.eye = 0; if (this.roll > 3) { this.free = true; this.end = 0.4; } return; } super.step(dt); if ((this.time -= dt) > 0 || this.caught) return; this.say('The truck has left without you', 0); this.beep('bad'); this.end = 1.4; }
  work(id, dt) {
    if (this.roll) return; if (this.eye === 2) return this.risk(dt, 1.25); if (id === 'cart') { if (this.in) return; this.x = Math.min(1, this.x + dt * 0.85); if (this.in) { this.beep('drop'); this.say('You are in. Pull the sheets over you', 0.9); } return; }
    if (this.in && this.grow(id, dt, 1.2)) { this.beep('drop'); if (this.under === 3) { this.roll = 0.01; this.say('Nobody can see you. The cart starts to move', 1); this.beep('good'); } }
  }
  /** Lying in an open cart is seen too, only not at once. */
  watch(dt) { super.watch(dt); if (this.eye === 2 && this.in && this.under < 3) this.risk(dt, 0.12 * (3 - this.under)); }
  things() {
    const go = this.roll ? this.roll * 1.5 : 0, X = 1.9 + go, side = (k, w, d, x, z) => ({ id: `c${k}`, kind: 'box', w, h: 0.72, d, color: '#8fa1a8', x: X + x, y: 0.12, z: 0.5 + z, use: !this.in, as: 'cart', tag: undefined }), l = [this.watcher({ id: 'guard', x: -0.6, y: 0, z: -2, ry: [Math.PI, 1.6, 0][this.eye] }), { id: 'cart', kind: 'box', w: 1.5, h: 0.1, d: 0.9, color: '#6f8087', x: X, y: 0.1, z: 0.5, use: !this.in && !this.roll, tag: this.in ? undefined : 'Hold to walk to the cart' }, side(0, 1.5, 0.04, 0, -0.44), side(1, 1.5, 0.04, 0, 0.44), side(2, 0.04, 0.9, -0.74, 0), side(3, 0.04, 0.9, 0.74, 0)];
    if (!this.in) l.push({ id: 'me', kind: 'person', look: 'me', x: this.x, y: 0, z: 0.9, ry: Math.PI / 2, march: this.on === 'cart' && this.eye !== 2 ? 0.85 : 0 }); else if (this.under < 3) l.push({ id: 'head', kind: 'person', look: 'me', x: X - 0.2, y: -0.42, z: 0.5, ry: Math.PI / 2, sit: true, fast: true });
    for (let i = 0; i < 3; i++) { const v = this.did[`s${i}`] || 0; if (!this.in && !v) { l.push({ id: `s${i}`, kind: 'box', w: 0.42, h: 0.1, d: 0.6, color: ['#eef0ec', '#dfe5e6', '#cfd9dc'][i], x: X - 0.45 + i * 0.45, y: 0.74, z: 0.5 }); continue; } l.push({ id: `s${i}`, kind: 'box', w: 0.5, h: 0.12, d: 0.82, color: ['#eef0ec', '#dfe5e6', '#cfd9dc'][i], x: X - 0.48 + i * 0.48, y: 0.84, z: 0.5 + (1 - v) * 0.95, use: v < 1 && !this.roll, tag: v < 1 ? 'Sheet' : undefined, bar: v && v < 1 ? { mood: true, v } : undefined }); } return l;
  }
  panel() { return this.end || this.roll ? null : { title: `The truck leaves soon${this.cfg.help ? '. Somebody keeps the guard talking' : ''}`, time: Math.max(0, this.time / this.full), buttons: [{ id: 'go', text: this.out }] }; }
  hint() { return this.roll ? 'Lie still' : this.eye === 2 ? 'Let go! The guard is looking' : this.in ? 'Hold the mouse on each sheet to pull it over you' : 'Hold the mouse on the cart to walk there, and let go when the guard looks round'; }
}
