/**
 * The part of a small crime that is done by hand, on the same bench as the jobs (work/bench.js): hold the mouse on a thing to do it,
 * and let go while somebody is looking. Runs in Node. After it is over: `caught`, `heed` 0..1 (how much was noticed) and `took`.
 */
import { Station, clamp } from '../work/station.js';
const BUSY = 0, TURN = 1, WATCH = 2, SAY = ['', 'Turning round', 'Looking at you'], usd = (n) => `$${n}`;
export class Sneak extends Station {
  constructor(cfg, o) { super({ n: 1, ...cfg }, o); this.limit = Infinity; this.heed = 0; this.caught = false; this.took = []; this.did = {}; this.eye = BUSY; this.eyeT = 2.4 + this.rnd() * 1.5; this.on = null; this.out = cfg.out || 'Walk away'; }
  get left() { return null; } get score() { return this.caught ? 0 : 1; }
  /** Somebody looks round every now and then, with a moment's warning. */
  watch(dt) { if ((this.eyeT -= dt) > 0) return; this.eye = (this.eye + 1) % 3; const k = this.cfg.sharp || 1; this.eyeT = this.eye === BUSY ? (2 + this.rnd() * 2.6) / k : this.eye === TURN ? 0.65 / Math.sqrt(k) : 0.9 + this.rnd() * 1.1 * k; if (this.eye === TURN) this.beep('tap'); }
  /** Doing it while they look. rate 1: noticed after about a second. */
  risk(dt, rate = 1) { if (this.end || this.caught) return; this.heed = Math.min(1, this.heed + dt * rate); if (this.heed >= 1) { this.caught = true; this.end = 1.5; this.say(this.cfg.shout || 'Hey! What are you doing?', 0); this.beep('bad'); } }
  /** The thing the hand is on. */
  act(id, phase, dt) { if (this.end || this.over) return; if (id === 'go') { if (phase === 'down') this.leave(); return; } if (phase === 'up') { this.on = null; this.lift?.(id); return; } if (phase === 'down') { this.on = id; this.touch?.(id); } else if (typeof dt === 'number') { this.on = id; this.work(id, dt); } }
  leave() { this.end = 0.3; }
  /** True when a job of `need` seconds has just been finished. */
  grow(id, dt, need) { const was = this.did[id] || 0; this.did[id] = Math.min(1, was + dt / need); return was < 1 && this.did[id] >= 1; }
  step(dt) { this.watch(dt); if (!this.on) this.heed = Math.max(0, this.heed - dt * 0.05); }
  panel() { return this.end ? null : { title: this.took.length ? `You have: ${this.took.map((g) => g.name.toLowerCase()).join(', ')}` : this.cfg.none || 'Nothing yet', buttons: [{ id: 'go', text: this.out }] }; }
  /** What the person who might see it looks like. */
  watcher(o) { return { kind: 'person', use: false, look: this.cfg.look ?? 11, tag: SAY[this.eye] || (this.heed > 0.05 ? 'Suspicious' : 'Busy'), loud: this.eye === WATCH, tagY: 1.95, bar: { mood: true, v: 1 - this.heed }, ...o }; }
}

/** A shelf in a shop, and somebody at the till. Dear things have an alarm tag that has to come off first. */
export class Shelf extends Sneak {
  constructor(cfg, o) { super({ out: 'Walk out', shout: 'Stop! Put that back!', none: 'Your pockets are empty', ...cfg }, o); this.rings = false; }
  work(id, dt) { const tag = /^pin(\d)$/.exec(id), i = +(tag ? tag[1] : id.slice(1)), g = this.cfg.items[i]; if (!g) return; if (this.eye === WATCH) return this.risk(dt, 1.15); if (this.eye === TURN) this.risk(dt, 0.15); if (tag) { if (this.grow(id, dt, 1.5)) { this.beep('scan'); this.say('The alarm tag is off', 0.8); } return; } if (this.grow(id, dt, 0.55 + g.size * 0.5)) { this.took.push(g); if (g.tagged && !(this.did[`pin${i}`] >= 1)) this.rings = true; this.beep('drop'); this.say(this.rings && g.tagged ? 'In your jacket, with the alarm tag still on it' : 'In your jacket', 0.6); } }
  things() {
    const l = [this.watcher({ id: 'clerk', x: 0.35, y: -1, z: -1.45, ry: [2.5, 1.2, 0][this.eye], tagY: 1.78 })]; this.cfg.items.forEach((g, i) => { const v = this.did[`g${i}`] || 0; if (v >= 1) return; const x = -1.12 + i * 0.45, pin = this.did[`pin${i}`] || 0; l.push({ id: `g${i}`, kind: 'good', shape: g.shape, color: g.color, x, y: v * 0.1, z: 0.05 + v * 0.3, big: true, use: true, held: true, tag: `${g.name}, ${usd(g.value)}`, bar: v ? { mood: true, v } : undefined }); if (g.tagged && pin < 1) l.push({ id: `pin${i}`, kind: 'box', w: 0.055, h: 0.055, d: 0.03, color: pin ? '#f2b01e' : '#f7f8f4', x: x + 0.02, y: 0.16 + v * 0.1, z: 0.16 + v * 0.3, use: true, tag: 'Alarm tag', bar: pin ? { mood: true, v: pin } : undefined }); }); return l;
  }
  hint() { return this.eye === WATCH ? 'Let go! They are looking at you' : 'Hold the mouse on something to slip it into your jacket. Take off white alarm tags first'; }
}

/** Behind somebody on the street: pull only while their coat swings clear. */
export class Pocket extends Sneak {
  constructor(cfg, o) { super({ shout: 'Hey! Thief!', none: 'Your hands are empty', ...cfg }, o); this.room = 'street'; this.view = { eye: [0.62, 1.42, 1.5], at: [0.02, 0.98, 0], half: 0.72 }; this.beat = this.rnd() * 6; this.eyeT += 1.5; }
  get swing() { return (Math.sin(this.beat) + 1) / 2; } band(g) { const w = 0.5 - g.size * 0.06 - g.value / 2600; return [0.5 - w / 2 + 0.12, 0.5 + w / 2 + 0.12]; }
  step(dt) { super.step(dt); this.beat += dt * (2.1 + 0.3 * (this.cfg.sharp || 1)); for (const k in this.did) if (this.did[k] < 1 && this.on !== k) this.did[k] = Math.max(0, this.did[k] - dt * 0.07); }
  work(id, dt) { const g = this.cfg.items[+id.slice(1)]; if (!g) return; if (this.eye === WATCH) return this.risk(dt, 1.4); const [a, b] = this.band(g), s = this.swing; if (s < a || s > b) return this.risk(dt, 0.42); if (this.grow(id, dt, 0.7 + g.size * 0.35)) { this.took.push(g); this.beep('good'); this.say(`You have the ${g.name.toLowerCase()}`, 0.9); if (this.took.length === this.cfg.items.length) this.end = 0.8; } }
  things() { const l = [this.watcher({ id: 'mark', x: 0, y: 0, z: 0, ry: Math.PI - [0, 0.8, 2.3][this.eye], march: 1.15, tagY: 1.62 })], X = [-0.1, 0.13, 0.02]; this.cfg.items.forEach((g, i) => { const v = this.did[`g${i}`] || 0; if (v >= 1) return; const [a, b] = this.band(g); l.push({ id: `g${i}`, kind: 'box', w: 0.1, h: 0.12, d: 0.025, color: g.color, x: X[i], y: 0.83 + v * 0.16, z: 0.2 + v * 0.03, use: true, tag: g.name, bar: { v: this.swing, a, b } }); }); return l; }
  hint() { return this.eye === WATCH ? 'Let go! They are looking round' : 'Hold the mouse on a thing while the mark is in the green, and let go outside it'; }
}

/** A bicycle lock with number rings. Each has one number where it gives. */
export class Lock extends Sneak {
  constructor(cfg, o) { super({ n: 3 + Math.min(2, cfg.hard || 0), shout: 'That is not your bike!', none: 'The bike is locked', look: 5, ...cfg }, o); this.room = 'street'; this.dials = Array.from({ length: this.goal }, () => ({ at: Math.floor(this.rnd() * 10), key: Math.floor(this.rnd() * 10), t: 0, set: false })); for (const d of this.dials) if (d.at === d.key) d.at = (d.at + 4) % 10; this.x = -4; this.rest = 2.5; }
  /** Somebody walks past instead of standing there. */
  watch(dt) { if (this.rest > 0) { this.rest -= dt; this.eye = BUSY; if (this.rest <= 0) { this.x = -4; this.beep('tap'); } return; } this.x += dt * 1.35; const a = this.x; this.eye = a < -2.1 || a > 1.5 ? BUSY : a < -1.35 ? TURN : WATCH; if (a > 4) this.rest = 1.5 + this.rnd() * 4; }
  close(d) { const a = Math.abs(d.at - d.key); return 1 - Math.min(a, 10 - a) / 5; }
  work(id, dt) { const d = this.dials[+id.slice(1)]; if (!d || d.set) return; if (this.eye === WATCH) return this.risk(dt, 0.8); if ((d.t += dt) < 0.3 - 0.025 * (this.cfg.hard || 0)) return; d.t = 0; d.at = (d.at + 1) % 10; this.beep('tap'); }
  lift(id) { const d = this.dials[+id.slice(1)]; if (!d || d.set || d.at !== d.key) return; d.set = true; this.marks.push(1); this.beep('scan'); if (this.dials.every((q) => q.set)) { this.open = true; this.say('It is open', 1); this.beep('good'); this.end = 1; } else this.say('That one gives', 0.8); }
  things() {
    const n = this.dials.length, set = this.dials.filter((d) => d.set).length, l = [{ id: 'body', kind: 'box', w: n * 0.3 + 0.24, h: 0.34, d: 0.16, color: '#22282b', x: 0, y: 0, z: -0.12 }, ...[-1, 1].map((k) => ({ id: `arm${k}`, kind: 'box', w: 0.05, h: 0.34, d: 0.05, color: '#aeb6ba', x: k * (n * 0.15 - 0.02), y: 0.24 + set * 0.035, z: -0.12 })), { id: 'bow', kind: 'box', w: n * 0.3 + 0.01, h: 0.05, d: 0.05, color: '#aeb6ba', x: 0, y: 0.56 + set * 0.035, z: -0.12 }]; if (this.rest <= 0) l.push(this.watcher({ id: 'passer', x: this.x, y: -1, z: -2.1, ry: this.eye === WATCH ? 0 : Math.PI / 2, tagY: 1.9 }));
    this.dials.forEach((d, i) => l.push({ id: `d${i}`, kind: 'dial', text: String(d.at), color: d.set ? '#2f9a5a' : '#d9dcd6', x: (i - (n - 1) / 2) * 0.3, y: 0.08, z: 0.02, use: !d.set, tag: d.set ? 'Set' : 'Hold to turn', bar: d.set ? undefined : { v: this.close(d) * 0.94 + 0.02, a: 0.88, b: 1 } })); return l;
  }
  panel() { return this.end ? null : { title: `${this.dials.filter((d) => d.set).length} of ${this.dials.length} rings set`, buttons: [{ id: 'go', text: this.out }] }; }
  hint() { return this.eye === WATCH ? 'Let go until they have passed' : 'Hold the mouse on a ring to turn it, and let go when the mark reaches the green'; }
}

/** From the table to the door of a restaurant without the waiter seeing you leave. */
export class Dash extends Sneak {
  constructor(cfg, o) { super({ out: 'Sit down again', shout: 'Excuse me! You have not paid!', none: 'You have not paid', ...cfg }, o); this.room = 'hall'; this.view = { eye: [0.1, 3, 6.4], at: [0.1, 0.8, -0.2], half: 4.5 }; this.x = -2.7; }
  work(id, dt) { if (id !== 'door') return; if (this.eye === WATCH) return this.risk(dt, 1.3); this.x = Math.min(3, this.x + dt * 0.95); if (this.x >= 3) { this.free = true; this.say('Out of the door', 1); this.beep('good'); this.end = 0.7; } }
  things() { return [this.watcher({ id: 'waiter', x: 0.3, y: 0, z: -2, ry: [Math.PI, 1.6, 0][this.eye] }), { id: 'me', kind: 'person', look: 'me', x: this.x, y: 0, z: 0.7, ry: Math.PI / 2 }, { id: 'a', kind: 'table', seats: 2, x: -3.6, y: 0, z: -0.6 }, { id: 'b', kind: 'table', seats: 4, x: -0.9, y: 0, z: -0.8 }, { id: 'c', kind: 'table', seats: 2, x: 1.9, y: 0, z: -0.9 }, { id: 'door', kind: 'box', w: 0.12, h: 2.05, d: 1, color: '#00634a', x: 3.7, y: 0, z: 0.7, use: true, tag: 'Hold to walk to the door' }]; }
  hint() { return this.eye === WATCH ? 'Stand still! The waiter is looking' : 'Hold the mouse on the door to walk, and let go when the waiter looks round'; }
}

/** Opening a box from a doorstep. Nobody is watching: this is only to find out what it is. */
export class Unbox extends Sneak {
  constructor(cfg, o) { super({ n: 3, out: 'Keep it', ...cfg }, o); this.view = { eye: [0, 0.95, 1.15], at: [0, 0.2, 0], half: 0.62 }; }
  watch() {}
  work(id, dt) { if (this.grow(id, dt, 0.55)) { this.marks.push(1); this.beep('drop'); if (this.marks.length === 3) { this.took = [this.cfg.item]; this.say(this.cfg.item.value > 99 ? 'Now that is worth something' : this.cfg.item.value < 10 ? 'Well. That was not worth it' : 'It will do', clamp(this.cfg.item.value / 100, 0.2, 1)); this.beep(this.cfg.item.value > 60 ? 'good' : 'fair'); } } }
  leave() { this.end = 0.1; }
  things() { const g = this.cfg.item, n = this.marks.length, l = [{ id: 'box', kind: 'box', w: 0.5, h: 0.26, d: 0.38, color: '#b98d5c', x: 0, y: 0, z: 0 }]; for (const i of [0, 1, 2]) { const v = this.did[`s${i}`] || 0; if (v < 1) l.push({ id: `s${i}`, kind: 'box', w: 0.5 * (1 - v * 0.9), h: 0.012, d: 0.07, color: '#e6d3a0', x: v * 0.22, y: 0.26, z: -0.12 + i * 0.12, use: true, tag: 'Tape' }); } if (n === 3) l.push({ id: 'in', kind: 'good', shape: g.shape, color: g.color, x: 0, y: 0.29, z: 0.02, big: true, tag: `${g.name}${g.value ? `, ${usd(g.value)}` : ', worth nothing'}` }); return l; }
  panel() { return this.marks.length < 3 || this.end ? null : { title: this.cfg.item.name, buttons: [{ id: 'go', text: this.cfg.item.value ? 'Keep it' : 'Throw it away' }] }; }
  hint() { return this.marks.length < 3 ? 'Hold the mouse on each strip of tape to pull it off' : 'Dell buys anything that is worth something'; }
}
