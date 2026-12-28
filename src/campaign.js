/** Campaign Mode in the world: where the jobs are, shifts and deliveries in progress, the car lot, the apartment, and what the screen shows. */
import { within as atShop } from './bikeshop.js';
import { near as inGrounds } from './stadium-plan.js';
import * as THREE from 'three';
import { terrain } from './data.js';
import { arriveOnFoot, standable } from './arrive.js';
import { loadAddresses } from './address.js';
import { title } from './cars.js';
import { DEALERS, MECHANICS } from './motors.js';
import { JOBS, HOME, jobOf, closed, shiftPay, offer, tip, finish, payRent, buy, rent, rest, price, dollars, objective, worked, spend, cents } from './career.js';
import { workFor } from './work/kits.js';
import { openings } from './work/trades.js';
import { PACE, HOUR, dayOf, dateText, timeText } from './life-sim/clock.js';
import { NEEDS, LOW, WEAK, HINTS, PLACES, CLINIC, CAR_BED, pass, weak, spent, tidy, eat, wash, sleep, sleeps, rested, collapse } from './life-sim/needs.js';
import { hired, levelOf, raiseOf } from './life-sim/resume.js';
import { Hiring } from './life-sim/hiring.js';
import { menuFor, driveThru, listed, bill, STAFF_MEAL } from './life-sim/food.js';
import { rim, pointTo } from './maps.js';
import { visitOf, wallNear, behind, doorText } from './inside/visit.js';
import { Jail } from './crime/jailer.js';
import { OFFICES, Tests, lacks } from './licence.js';
const $ = (s) => document.querySelector(s), REACH = 3.2, WINDOW = 24, SHIFT = 4 * HOUR, LOOKS = { shift: ['#f2b01e', '#14201c', '$'], run: ['#2f7fd6', '#ffffff', '▣'], lot: ['#c4372e', '#ffffff', '⛍'], fix: ['#5a646b', '#ffffff', 'x'], home: ['#00634a', '#ffffff', '⌂'], food: ['#7a4a21', '#ffffff', '¶'], bed: ['#4b4fa3', '#ffffff', 'z'], wash: ['#1f7f93', '#ffffff', '~'], desk: ['#2c5f4c', '#ffffff', '?'], test: ['#1f4fa3', '#ffffff', 'L'], court: ['#12395c', '#ffffff', '§'], drop: ['#ff6a2b', '#ffffff', '↓'] };
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`, miles = (m) => (m < 300 ? `${Math.round((m * 3.28) / 50) * 50}\u00a0ft` : `${(m / 1609.3).toFixed(1)}\u00a0mi`);

function badge(kind) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), [back, ink, t] = LOOKS[kind]; g.fillStyle = back; g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill(); g.stroke(); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath();
  if (kind === 'shift' || kind === 'test' || kind === 'desk' || kind === 'court') { g.font = '800 84px Overpass, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 71); } else if (kind === 'run') { g.rect(38, 44, 52, 44); g.moveTo(38, 58); g.lineTo(90, 58); g.moveTo(64, 44); g.lineTo(64, 58); g.stroke(); } else if (kind === 'lot') { g.moveTo(30, 78); g.lineTo(34, 62); g.lineTo(48, 58); g.lineTo(56, 44); g.lineTo(78, 44); g.lineTo(90, 60); g.lineTo(99, 64); g.lineTo(99, 78); g.closePath(); g.stroke(); for (const x of [48, 82]) { g.beginPath(); g.arc(x, 80, 8, 0, 7); g.fill(); } } else if (kind === 'fix') { g.lineWidth = 13; g.lineCap = 'round'; g.moveTo(42, 88); g.lineTo(74, 56); g.stroke(); g.lineWidth = 10; g.beginPath(); g.arc(81, 47, 14, -0.2, 4.6); g.stroke(); } else if (kind === 'food') { for (const x of [36, 45, 54]) { g.moveTo(x, 32); g.lineTo(x, 50); } g.moveTo(36, 50); g.quadraticCurveTo(45, 66, 54, 50); g.moveTo(45, 58); g.lineTo(45, 96); g.moveTo(80, 96); g.lineTo(80, 32); g.quadraticCurveTo(66, 44, 68, 66); g.lineTo(80, 66); g.stroke(); } else if (kind === 'bed') { g.moveTo(30, 42); g.lineTo(30, 88); g.moveTo(30, 76); g.lineTo(98, 76); g.lineTo(98, 88); g.moveTo(98, 76); g.lineTo(98, 62); g.lineTo(56, 62); g.lineTo(56, 74); g.stroke(); g.beginPath(); g.arc(44, 62, 6, 0, 7); g.fill(); } else if (kind === 'wash') { g.moveTo(38, 94); g.lineTo(38, 44); g.quadraticCurveTo(40, 32, 58, 34); g.quadraticCurveTo(70, 36, 70, 50); g.moveTo(54, 52); g.lineTo(88, 52); g.stroke(); g.beginPath(); for (const [x, y] of [[58, 66], [72, 66], [86, 66], [60, 82], [73, 82], [86, 82]]) { g.moveTo(x, y); g.lineTo(x - 1, y + 7); } g.stroke(); } else if (kind === 'home') { g.moveTo(34, 64); g.lineTo(64, 36); g.lineTo(94, 64); g.moveTo(44, 58); g.lineTo(44, 90); g.lineTo(84, 90); g.lineTo(84, 58); g.stroke(); } else { g.moveTo(64, 34); g.lineTo(64, 90); g.moveTo(42, 68); g.lineTo(64, 92); g.lineTo(86, 68); g.stroke(); }
  return c; }

/** Hotel rooms are given up at eleven, the next day if it is late already. */
const checkout = (m) => { const d = (dayOf(m) + 1) * 24 * HOUR + 11 * HOUR; return d; };
/** Where people are let out after an arrest. */
const STATION = { name: 'Bothell Police Department', at: [-1033, -132] };

export class Campaign {
  /** tools: { game, save, w, ground, roads, scene, player, cams, fleet, sound, toast, events, setRoute, openLot, openOrder, openWork, openResult, putAt, pad } */
  constructor(tools) {
    Object.assign(this, tools); this.target = null; this.t = 0; this.goal = ''; this.badges = Object.fromEntries(Object.keys(LOOKS).map((k) => { const c = badge(k), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return [k, { c, m: new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }) }]; })); this.group = new THREE.Group(); this.group.visible = false; this.scene.add(this.group);
    const spot = ([x, z], poi, name) => { const p = this.w.pois.filter((q) => q[0] === (poi || name) && Math.hypot(q[2] - x, q[3] - z) < 60)[0], [a, b] = p ? [p[2], p[3]] : [x, z], s = arriveOnFoot(this.w, this.ground, this.roads, a, b); return { x: s.x, z: s.z, h: s.h }; }, places = new Map();
    for (const j of JOBS) { const k = `${j.place}`; let p = places.get(k); if (!p) places.set(k, (p = { id: j.id, name: j.place, poi: j.poi, kind: j.kind, jobs: [], ...spot(j.at, j.poi, j.place) })); p.jobs.push(j); } this.places = [...places.values(), ...DEALERS.map((d) => ({ id: d.id, name: d.name, kind: 'lot', jobs: [], ...spot(d.at) })), ...MECHANICS.map((d) => ({ id: d.id, name: d.name, kind: 'fix', jobs: [], ...spot(d.at) })), ...OFFICES.map((d) => ({ ...d, kind: 'test', jobs: [], ...spot(d.at) })), { id: 'home', name: HOME.name, kind: 'home', jobs: [], ...spot(HOME.at, null, HOME.name) }, ...PLACES.map((p) => ({ ...p, jobs: [], ...spot(p.at, p.place) }))]; this.clinic = spot(CLINIC.at, CLINIC.name); this.station = spot(STATION.at, STATION.name); this.events.on('stars', ({ to }) => { if (this.c) { this.c.wanted = to; this.save.write(); } });
    this.eats = this.w.pois.filter((p) => p[1] === 'food').map((p) => ({ id: `food:${p[0]}`, kind: 'food', name: p[0], jobs: [], x: p[2], z: p[3], drive: driveThru(p[0]) })); const own = new Set(JOBS.map((j) => j.place)), open = openings(this.w.pois, own); for (const o of open) if (o.kind === 'food') { const e = this.eats.find((q) => q.name === o.name && q.x === o.x && q.z === o.z); if (e) e.work = o.job; } this.works = open.filter((o) => o.kind !== 'food').map((o) => ({ id: `work:${o.name}`, name: o.name, kind: 'shift', jobs: [o.job], x: o.x, z: o.z })); this.near = []; this.hold = 0; this.hiring = new Hiring(this);
    // two shops can share one doorstep; keep their markers apart
    this.places.forEach((p, i) => this.apart(p, this.places.slice(0, i)));
    const ring = new THREE.RingGeometry(0.85, 1.1, 40).rotateX(-Math.PI / 2), beam = new THREE.CylinderGeometry(0.9, 0.9, 60, 20, 1, true).translate(0, 30, 0); const mark = this.makeMark = (p, kind) => { const g = new THREE.Group(), y = terrain(this.w, p.x, p.z), hex = LOOKS[kind][0], r = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })), s = new THREE.Sprite(this.badges[kind].m); r.position.y = 0.16; s.position.y = 2.7; s.scale.setScalar(0.95); g.add(r, s); g.position.set(p.x, y, p.z); g.userData.s = s; this.group.add(g); return g; };
    for (const p of this.places) p.mark = mark(p, p.kind); this.drop = mark({ x: 0, z: 0 }, 'drop'); this.drop.add(new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: LOOKS.drop[0], transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false }))); this.drop.visible = false;
    const bag = (this.bag = new THREE.Group()); bag.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.24), new THREE.MeshLambertMaterial({ color: '#b08a5b' })), new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.06, 0.245), new THREE.MeshLambertMaterial({ color: '#8a6a44' }))); bag.children[1].position.y = 0.1; bag.position.set(0, 1.12, 0.36); bag.visible = false; this.player.figure.root.add(bag);
    this.events.on('collision', ({ speed }) => { const r = this.c?.run; if (r && speed > 3 && this.player.driving) { r.bumps++; this.toast('Careful! That knock costs you some of the tip'); } }); $('#c-gain').onanimationend = () => $('#c-gain').classList.remove('on'); 
  }
  /** Move a marker off any other one it stands on. */
  apart(a, others) { for (const b of others) { if (Math.hypot(a.x - b.x, a.z - b.z) > 5) continue; for (let r = 6; r < 16; r += 2) { const n = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [b.x + Math.sin(q * 0.785) * r, b.z + Math.cos(q * 0.785) * r]).find(([x, z]) => standable(this.w, this.ground, this.roads, x, z) && others.every((o) => Math.hypot(o.x - x, o.z - z) > 5)); if (n) { [a.x, a.z] = n; return; } } } }
  get on() { return this.save.mode === 'campaign'; }
  /** The record in the save, or undefined in the other modes. */
  get c() { return this.on ? this.save.slot.career : undefined; }
  /** The clock and needs in the save, or undefined in the other modes. */
  get life() { return this.on ? this.save.slot.life : undefined; }
  /** Too hungry or tired to run. */
  get weak() { const l = this.life; return !!l && weak(l); }
  get carrying() { return !!this.c?.run && this.player.walking && !jobOf(this.c.run.job).haul; }
  get cars() { return this.save.slot.owned.length; }
  /** Nobody serves, hires or puts up someone the police are after. */
  get wanted() { return !!this.c && this.c.wanted > 0; }
  /** Serving time: src/crime/jailer.js. */
  get jail() { return !!this.c && !!this.crime?.c?.jail; }
  /** What the player wears right now. */
  get look() { const l = this.save.slot.look; return this.jail ? Jail.suit(l) : l; }
  leave() { this.job = null; this.hiring.at = null; this.target = null; this.goal = ''; this.orderAt = null; this.bag.visible = false; }
  /** Why the player may not jump across the map in this mode. Moving a few steps, as when a car is brought round, is fine. */
  refuse(trip) { const b = this.player.body; if (this.on && trip.driving && !this.cars) return 'You do not have a car yet'; return this.on && Math.hypot(trip.x - b.x, trip.z - b.z) > 60 ? 'No shortcuts in the campaign. Walk there, or drive' : ''; }

  /** Called whenever a game begins: from the menu, on a change of mode, or with an imported save. */
  resume() {
    this.leave(); if (!this.on) return; this.homes || this.asked || (this.asked = loadAddresses(import.meta.env.BASE_URL, this.w).then((b) => { this.homes = [...b.streets.values()].flatMap((s) => (s.at ? [] : s.list.map((a) => ({ x: a.x, z: a.z, name: b.label(a), street: s.name })))); }).catch((e) => { console.warn('addresses', e); this.asked = null; })); if (this.c.run) this.lead();
  }
  // ---------------------------------------------------------- E
  prompt() {
    const t = this.target, c = this.c; if (c && !t && this.carBed) return this.game.pad.used ? null : { key: 'E', text: 'Sleep in the car', sub: 'You are getting tired' }; if (!t || !c) return null; if (t.kind === 'food') return this.player.driving && this.game.pad.used ? null : { key: 'E', text: this.player.driving ? 'Order at the drive-through' : 'Order food', sub: t.name }; if (t === 'drop' && this.player.driving) return { key: 'E', text: 'Leave the trailer here', sub: c.run.stops[c.run.done].name }; if (!this.player.walking) return null; if (t === 'drop') return { key: 'E', text: `Hand over the ${jobOf(c.run.job).item}`, sub: c.run.stops[c.run.done].name };
    if (t.kind === 'lot') return { key: 'E', text: 'Look at the cars', sub: `${t.name}. You have ${dollars(c.cash)}` }; if (t.kind === 'test') return { key: 'E', text: this.c.licence?.[t.give] ? 'Licensing office' : 'Take a licence test', sub: `${t.name}. ${t.sub}` }; if (t.kind === 'fix') return { key: 'E', text: 'Car repairs', sub: `${t.name}. Bring your car` }; if (t.kind === 'home' && !c.home) return { key: 'E', text: `Rent an apartment, ${dollars(HOME.movein)}`, sub: c.cash < HOME.movein ? `You have ${dollars(c.cash)}` : `Then ${dollars(HOME.rent)} rent every week` };
    if (t.locked) return this.carNear?.() ? null : { key: 'E', text: this.crime?.c ? 'Look for a way in' : 'Locked', sub: `${t.name}, locked` }; if (t.kind === 'wall' && this.carNear?.()) return null; const d = this.door(t); return { key: 'E', text: t.kind === 'home' ? 'Go home' : d.text, sub: t.kind === 'home' ? 'A bed, a shower and a kitchen of your own' : d.sub };
  }
  /** What is behind a door, worked out once for each. */
  visit(t) { return (t.inside ||= visitOf(this.w, this.ground, [...this.places, ...this.eats, ...this.works], t)); }
  door(t) { const v = this.visit(t); return doorText(v, this.life.minute, v.jobs.some((j) => this.expects(j))); }
  /** Waiting for the player, for an interview. */
  expects(j) { return levelOf(j) > 1 && ['now', 'early'].includes(this.hiring.state(j)); }
  money(n) { return dollars(n); }
  /** Step in from the street. */
  goIn(t) {
    const v = this.visit(t), d = this.door(t); if (d.shut && this.crime?.c && this.crime.prowl.shut(v, d, { x: t.x, z: t.z })) return; if (d.shut) return this.toast(`${d.sub}. The door is locked`); const b = this.player.walker, at = t.kind === 'wall' ? b : t, wall = wallNear(this.w, this.ground, at.x, at.z, 25), h = wall && wall.d > 0.05 ? Math.atan2(wall.nx, wall.nz) : b.h + Math.PI; this.target = null; this.inside.enter(v, { x: at.x, z: at.z, y: this.ground.height(at.x, at.z, b.y), h });
  }
  /** A job as something to press E for. */
  jobLine(j, place) { const why = closed(this.c, j, this.cars), d = !why && this.hiring.door(j), pay = `${j.kind === 'shift' ? 'about' : 'from'} ${dollars(this.hiring.pay(j))}`; return { text: d ? d.text : j.kind === 'shift' ? `Work a shift: ${j.role}` : j.role, sub: d ? d.sub : why || `${j.kind === 'shift' ? 'Four hours, ' : ''}${pay}`, run: () => this.jobKey(j, place) }; }
  jobKey(j, place) { const why = closed(this.c, j, this.cars); if (why) this.toast(why); else if (!hired(this.c.resume, j)) this.hiring.ask(j); else if (j.kind === 'shift') this.begin(j); else this.load(j, place); }
  /** Several jobs under one roof. */
  askWork(v) { this.sheet.open({ title: 'Work here', sub: v.name, rows: v.jobs.map((j) => { const l = this.jobLine(j, v.place), why = closed(this.c, j, this.cars), stop = !why && this.hiring.door(j)?.stop; return { text: j.role, note: this.hiring.line(j) || `${j.kind === 'shift' ? 'About' : 'From'} ${dollars(this.hiring.pay(j))}`, off: why || (stop ? l.sub : ''), run: l.run }; }) }); }
  shower() { this.report(wash(this.life)); this.dark(); this.toast('Clean again'); this.save.write(); }
  /** The desk of a hotel: a room until eleven the next morning. */
  hotel(v) {
    const c = this.c, l = this.life, b = v.bed; if (c.room?.id === b.id && l.minute < c.room.until) return { text: 'Go up to your room', sub: `Yours until ${timeText(c.room.until)}, ${dateText(c.room.until)}`, run: () => this.inside.upstairs(v) };
    return { text: `Take a room, ${dollars(b.cost)}`, sub: c.cash < b.cost ? `You have ${dollars(c.cash)}` : 'A real bed and a shower', run: () => { if (!spend(c, b.cost)) return this.toast(`A room costs ${dollars(b.cost)}, and you have ${dollars(c.cash)}`); c.room = { id: b.id, until: checkout(l.minute) }; this.chime(false); this.save.write(); this.inside.upstairs(v); } };
  }
  wardrobe() { this.game.closet(); }
  /** Food that has been paid for is eaten. */
  ate(items, walking) { const l = this.life; this.report(eat(l, items)); this.toast(`${walking ? 'Eaten on the way: ' : ''}${listed(items)}. ${l.food > 90 ? 'You are full' : l.food > 55 ? 'That hit the spot' : 'You could eat more'}`); this.save.write(); }
  /** Returns true when the key was used here. */
  down() {
    const t = this.target, c = this.c; if (!c) return false; if (!t && this.carBed) { this.bed(CAR_BED); return true; } if (t && t !== 'drop' && this.wanted) { this.toast('Lose the police first'); return true; } if (t?.kind === 'food' && this.player.driving) { this.orderAt = { name: t.name }; this.openOrder(); return true; } if (t === 'drop' && this.player.driving) { const F = this.game.freight; F.towing.drop(this.player.car); F.done(); this.handOver(); return true; } if (!t || !this.player.walking) return false; if (t === 'drop') { this.handOver(); return true; } if (t.kind === 'lot') { this.openLot(t.id); return true; } if (t.kind === 'test') { (this.tests ||= new Tests({ sheet: this.sheet, toast: this.toast, career: this, save: this.save, dollars })).ask(t); return true; } if (t.kind === 'fix') { this.toast('Drive your car here to have it repaired'); return true; }
    if (t.kind === 'home' && !c.home) { this.moveIn(); return true; } if (t.kind === 'wall' && this.carNear?.()) return false; if (t.locked && this.crime?.c) this.crime.prowl.home(t); else if (t.locked) this.toast(t.name === 'Garage' ? 'The garage is locked' : 'Homes are locked. Nobody has asked you in'); else this.goIn(t); return true;
  }
  moveIn() { const c = this.c; if (!rent(c, dayOf(this.life.minute))) return this.toast(`You need ${dollars(HOME.movein)} to move in`); this.chime(true); this.toast('Welcome home. Better jobs are open to you now'); this.save.write(); }

  // ---------------------------------------------------------- the clock, eating and sleeping
  /** Black out for a moment. The light outside changes while nothing can be seen. */
  dark() { this.hold = 0.5; const v = $('#fade'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 800); }
  /** What time going by has brought: midnight, rent day, a need running low. */
  report(r) {
    const c = this.c, said = []; if (r.days) { rest(c); const q = payRent(c, dayOf(this.life.minute)); if (q.rent) said.push(q.short ? `Rent was due and you are ${dollars(q.short)} short` : `${dollars(q.rent)} rent paid`); }
    if (r.low.length) said.push(HINTS[r.low[0]]); if (said.length) setTimeout(() => this.on && this.toast(said.join('. ')), r.days || this.hold ? 2700 : 0);
  }
  /** How long to sleep, and what it does. */
  bed(p) {
    if (this.jail) return this.crime.court.jail.bunk();
    const c = this.c, l = this.life; if (c.cash < p.cost) return this.toast(`A room costs ${dollars(p.cost)}, and you have ${dollars(c.cash)}`); const list = p.hotel ? sleeps(l).slice(-1) : sleeps(l);
    this.sheet.open({ title: p.name, sub: timeText(l.minute), text: `Your energy is ${Math.round(l.energy)} of 100.${p.energy < 100 ? ` You never sleep as well here as in a real bed: ${p.energy} is the most you will wake up with.` : ''}`, rows: list.map((s) => ({ text: s.text, note: `${p.cost ? `${dollars(p.cost)}, energy` : 'Energy'} ${Math.round(rested(l, p, s.minutes / HOUR))}`, off: rested(l, p, s.minutes / HOUR) - l.energy < 1 && !p.wash ? 'You are not tired' : '', run: () => this.asleep(p, s.minutes) })), close: 'Get up', quit: () => this.inside.getUp() });
  }
  asleep(p, minutes) { const c = this.c, l = this.life; if (!spend(c, p.cost)) return; this.dark(); this.report(sleep(l, p, minutes)); if (minutes > 5 * HOUR) rest(c); this.toast(`${timeText(l.minute)}, ${dateText(l.minute)}. ${minutes <= HOUR ? 'A short nap' : l.energy < 60 ? 'You slept a little' : 'You slept well'}`); this.save.write(); }
  /** In your own car, parked. */
  get carBed() { const P = this.player; return !!this.c && P.driving && P.car.sim.speed < 0.3 && !P.car.stolen && this.save.slot.owned.includes(P.car.spec.id) && this.life.energy < 60 && !this.c.run; }
  /** The police have the player: booking, bail and court are in crime/justice.js. */
  jailed(stolen, e) { if (this.c) this.crime.court.begin({ ...e, stolen }); }
  fined(n) { const c = this.c; if (!c) return; const no = this.player.driving ? lacks(c.licence, this.player.car.spec) : '', f = Math.min(c.cash, 80 * Math.max(1, n) + (no ? 250 : 0)); c.cash = cents(c.cash - f); const back = this.crime?.ticketed() || ''; if (f || back) this.toast([f ? `Fined ${dollars(f)}${no ? `. You need a ${no} for this` : ''}` : '', back].filter(Boolean).join('. ')); this.save.write(); }
  /** Out of food or energy: wake up in the clinic. */
  faint(why) {
    const c = this.c, l = this.life; this.inside?.close(); this.game.chase?.reset(); c.wanted = 0; if (c.run) { c.run = null; } this.game.route = null; if (this.player.driving) this.player.car.sim.reset(); const r = collapse(l, c); this.dark(); this.putAt(this.clinic); this.report(r); rest(c); this.toast(`You passed out ${why === 'food' ? 'from hunger' : 'from tiredness'} and woke up in the clinic.${r.bill ? ` The bill is ${dollars(r.bill)}` : ''}`); this.save.write();
  }
  /** Fill the order screen for the place the player stands at. */
  order() {
    const p = this.orderAt, m = menuFor(p.name), picked = new Set(), eatIt = $('#order-eat'), show = () => { [...$('#order-list').children].forEach((b, i) => b.setAttribute('aria-pressed', String(picked.has(i)))); const sum = bill([...picked].map((i) => m.items[i])), short = !p.tab && sum > this.c.cash; eatIt.disabled = !picked.size || short; eatIt.textContent = !picked.size ? 'Pick something' : short ? `${dollars(sum)}, and you have ${dollars(this.c.cash)}` : sum ? (p.tab ? `Order, ${dollars(sum)} on the bill` : `Pay ${dollars(sum)}`) : p.done ? 'Take it' : 'Eat'; }; $('#order-name').textContent = p.name; $('#order-kind').textContent = `You have ${dollars(this.c.cash)}`;
    this.pick1 = (i) => { if (i >= m.items.length) return; if (!picked.delete(i)) picked.add(i); show(); }; $('#order-list').replaceChildren(...m.items.map((q, i) => { const b = document.createElement('button'), k = document.createElement('kbd'), s = document.createElement('span'), f = document.createElement('i'); b.type = 'button'; k.textContent = i + 1; s.textContent = q.name; f.textContent = q.cost ? `$${q.cost.toFixed(2)}` : 'Free'; b.append(k, s, f); b.onclick = () => this.pick1(i); return b; }));
    this.eatNow = () => { const items = [...picked].sort((a, b) => a - b).map((i) => m.items[i]); if (!items.length || !p.tab && !spend(this.c, bill(items))) return; p.tab?.(bill(items)); this.orderDone(); this.chime(false); this.save.write(); if (p.done) p.done(items); else { this.dark(); this.ate(items); } }; eatIt.onclick = this.eatNow; $('#order-close').onclick = () => this.orderDone(); show(); $('#order-list').firstChild.focus();
  }
  /** From a counter, a table or a machine indoors. done(items) gets what was paid for. */
  /** tab(sum): it goes on a bill instead, to be paid on the way out. */
  menu(name, done, tab = null) { this.orderAt = { name, done, tab }; this.openOrder(); }
  orderKey(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (n) this.pick1(n[1] - 1); else if (code === 'KeyE') this.eatNow(); else return false; return true; }
  /** The gamepad moves over the menu one line at a time. */
  orderMove(d) { const l = [...$('#order-list').children], i = l.indexOf(document.activeElement); l[(Math.max(0, i) + d + l.length) % l.length].focus(); }
  /** The few shops and places to eat worth showing: the nearest ones, with a doorstep found the first time they come close. */
  eatsNear(b) {
    const l = [...this.eats, ...this.works].map((p) => [Math.hypot(p.x - b.x, p.z - b.z), p]).filter((q) => q[0] < 260).sort((a, q) => a[0] - q[0]).slice(0, 14).map((q) => q[1]), late = l.find((p) => !p.mark);
    if (late) { const s = arriveOnFoot(this.w, this.ground, this.roads, late.x, late.z); late.x = s.x; late.z = s.z; this.apart(late, [...this.places, ...this.eats.filter((q) => q.mark), ...this.works.filter((q) => q.mark)]); late.mark = this.makeMark(late, late.kind); } for (const p of this.near) if (!l.includes(p)) p.mark.visible = false; this.near = l.filter((p) => p.mark);
  }

  // ---------------------------------------------------------- shifts
  /** Start work: the bench shows it, and nothing else in the city moves until it is over. */
  begin(j) { this.job = j; this.target = null; const s = workFor(j.id, this.c.jobs[j.id] || 0), t = `${j.role}, ${j.place}`; this.openWork(s, t); this.together?.begin(j, s, t); }
  quit() { if (this.crime?.on) return this.crime.quit(); if (this.together?.quit()) return; if (this.hiring.at) return this.hiring.walkOut(); if (!this.job) return; this.job = null; this.together?.end(0); this.toast('You left early, so there is no pay'); }
  /** The shift ran to its end: four hours pass and the pay comes in. */
  worked(station) { if (this.crime?.on) return this.crime.finished(station); if (this.hiring.at) return this.hiring.next(station); const { score } = station, j = this.job; if (!j) return; this.job = null; this.shift(j, score, this.together?.end(score) || 1); }
  /** A shift worked at a friend's counter pays the same. */
  helped(j, score, team) { this.closeBoard(); this.shift(j, score, team); }
  shift(j, score, team) { const l = this.life; this.c.best[j.id] = Math.max(this.c.best[j.id] || 0.01, score); const pay = Math.round(shiftPay(j, score) * tidy(l) * team * raiseOf(this.c.resume, j)), fed = l.food < 80 && this.eats.some((p) => p.name === j.place); this.dark(); this.report(pass(l, SHIFT)); if (fed) l.food = Math.min(100, l.food + STAFF_MEAL.fill); this.paid(j, pay, `${score > 0.9 ? 'Great shift' : score > 0.6 ? 'Good shift' : 'Shift done'}, ${Math.round(score * 100)}%.${fed ? ' A staff meal too.' : ''}`); }
  paid(j, amount, line) { const r = finish(this.c, j, amount); this.chime(amount > 80); let t = `${line} ${dollars(amount)}`; if (r.back) t += `, ${dollars(r.back)} of it for what you owed`; this.toast(t); this.save.write(); this.flash(amount); this.events.emit('paid', { job: j.id, amount }); }
  flash(n) { const e = $('#c-gain'); e.textContent = `+${dollars(n)}`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  chime(big) { const c = this.sound.ctx; if (!c) return; [659, 880, ...(big ? [1319] : [])].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); o.connect(g).connect(this.sound.comp); o.start(t); o.stop(t + 0.42); }); }

  // ---------------------------------------------------------- deliveries
  /** Real addresses at a sensible distance, each where a person can stand, the last leg starting where the one before ended. */
  pick(j, from) { const list = this.homes || [], stops = []; let at = from, total = 0; for (let n = 0; n < (j.stops || 1); n++) { let got = null; const near = list.filter((q) => { const d = Math.hypot(q.x - at.x, q.z - at.z); return d >= j.reach[0] / 1.35 && d <= j.reach[1] / 1.2; }); for (let t = 0; t < 60 && near.length && !got; t++) { const q = near[Math.floor(Math.random() * near.length)], d = Math.hypot(q.x - at.x, q.z - at.z), p = arriveOnFoot(this.w, this.ground, this.roads, q.x, q.z, q.street); if (p.d > 30 || stops.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 80)) continue; const r = this.roads.route(at, p), len = r ? r.len : 0; if (!r || len > j.reach[1] * 1.7 || len < j.reach[0] * 0.6) continue; got = { x: p.x, z: p.z, name: q.name }; total += Math.max(len, d); } if (!got) return null; stops.push(got); at = got; } return { stops, metres: total }; }
  load(j, place) {
    if (j.haul) return this.haul(j, place); if (!this.homes) return this.toast('Still looking up addresses. Try again in a moment'); const p = this.pick(j, place); if (!p) return this.toast('Nothing to deliver right now. Try again'); const spec = this.game.lastCar()?.spec || null, o = offer(j, p.metres, spec); o.pay = Math.round(o.pay * raiseOf(this.c.resume, j)); this.c.run = { job: j.id, stops: p.stops, done: 0, pay: o.pay, par: o.par, t: 0, bumps: 0 }; this.together?.share(this.c.run); this.lead(); this.toast(`${dollars(o.pay)} plus tip: ${p.stops.length > 1 ? `${p.stops.length} stops, ${miles(p.metres)}` : `${p.stops[0].name}, ${miles(p.metres)}`}${o.truck ? '. Your truck earns 30% more' : ''}`); this.save.write();
  }
  /** Freight: a truck and its trailer are lent, and have to reach another yard. */
  haul(j, place) {
    const F = this.game.freight, g = F.goal(j.haul, place, this.c.jobs[j.id] || 0); if (!g || !F.ready(j.haul, place.x, place.z)) return this.toast('The yard is full right now. Come back in a while'); const r = this.roads.route(place, g), metres = r?.len || Math.hypot(g.x - place.x, g.z - place.z) * 1.3, o = offer(j, metres); this.c.run = { job: j.id, stops: [g], done: 0, pay: Math.round(o.pay * raiseOf(this.c.resume, j)), par: o.par, t: 0, bumps: 0 }; this.lead(); this.toast(`${dollars(this.c.run.pay)} plus tip. Your truck and the trailer stand in the yard. Hook up and take it to ${g.name}, ${miles(metres)}`); this.save.write();
  }
  /** The trailer behind the truck, or a new one after the game was closed on the way. */
  freight() { const r = this.c.run, j = r && jobOf(r.job), F = this.game.freight; if (!F) return; if (!j?.haul) { if (F.trailer) F.done(); return; } if (!F.here && !(this.late > performance.now())) { this.late = performance.now() + 15000; if (F.ready(j.haul, ...j.at)) this.toast(`Your truck and trailer stand at ${j.place}`); } }
  lead() { const r = this.c?.run; if (!r) return; const s = r.stops[r.done]; this.setRoute({ x: s.x, z: s.z, name: s.name }); }
  /** A friend close by has taken a delivery: this player gets the same one. */
  shared(run, name) { if (this.c.run || this.job || this.hiring.at) return; this.c.run = run; this.toast(`${name} shares a delivery with you. First stop: ${run.stops[0].name}`); this.lead(); this.save.write(); }
  /** by: the friend who did it for both. */
  handOver(by = '') { const r = this.c.run, j = jobOf(r.job); r.done++; if (!by) this.together?.stop(r); if (r.done < r.stops.length) { this.chime(false); this.toast(`${by ? `${by} delivered one. ` : ''}${r.stops.length - r.done} to go. Next: ${r.stops[r.done].name}`); this.lead(); this.save.write(); return; } const extra = Math.round(tip(r) * tidy(this.life)); this.c.run = null; this.game.route = null; this.target = null; this.paid(j, r.pay + extra, by ? `${by} delivered it.` : extra > r.pay * 0.3 ? 'Right on time.' : extra ? 'Delivered.' : 'Delivered late, no tip.'); }
  giveUp() { const r = this.c?.run; if (!r) return; this.c.run = null; this.game.route = null; this.toast('Delivery handed back, no pay'); this.save.write(); }

  // ---------------------------------------------------------- the lot: the garage screen asks these
  priceOf(spec) { return price(spec); }
  /** Pays a bill if there is enough, and money that comes in. */
  bill(n) { if (!spend(this.c, n)) return false; this.chime(false); return true; }
  /** Something that has to be paid now: what is not in hand is let go. */
  fee(n) { if (this.c) this.c.cash = cents(Math.max(0, this.c.cash - n)); }
  earn(n) { if (!this.c) return; this.c.cash = cents(this.c.cash + n); this.chime(true); this.flash(n); }
  buy(spec) { const first = !this.cars; if (!buy(this.c, this.save.slot, spec)) return false; this.chime(true); this.save.write(); this.toast(first ? `Your first car: ${title(spec)}` : `${title(spec)} is yours`); return true; }

  // ---------------------------------------------------------- the town map asks these
  closeBoard() { this.boardClosed?.(); }

  // ---------------------------------------------------------- every frame
  /** What maps draw: [x, z, kind]. Places with nothing to offer yet are left out. */
  pins() { const c = this.c; if (!c) return []; const l = c.run ? [] : [...this.near, ...this.places].filter((p) => !p.jobs.length || p.jobs.some((j) => !closed(c, j, this.cars))).map((p) => [p.x, p.z, p.kind]); if (c.run) { const s = c.run.stops[c.run.done]; l.push([s.x, s.z, 'drop']); } const law = this.crime?.court; if (law?.goal && !this.jail) l.push([law.door.x, law.door.z, 'court']); return l; }
  map(g, at) { const b = this.player.body; for (const [x, z, k] of this.pins()) { const [px, py] = at(x, z), out = rim(px, py); if (out) { if (k === 'drop') pointTo(g, out, Math.hypot(x - b.x, z - b.z), '#b3261e'); continue; } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.badges[k].c, px - 16, py - 16, 32, 32); } }
  /** Behind a menu in a shared game: the town's clock and a delivery go on, but nobody gets hungry from reading a menu. */
  wait(dt) { const l = this.life, was = Object.fromEntries(Object.keys(NEEDS).map((k) => [k, l[k]])), gone = pass(l, dt * PACE); Object.assign(l, was); if (gone.days) this.report({ ...gone, low: [] }); if (this.c.run) this.c.run.t += dt; }
  update(dt, live, going = live) {
    this.crime?.update(dt, going, live);
    const c = this.c; this.group.visible = !!c; if ($('#career').hidden === !!c) $('#career').hidden = !c; if (!c) { if (this.bag.visible) this.bag.visible = false; return; } const P = this.player, b = P.body; this.bag.visible = !!c.run && P.walking && !jobOf(c.run.job).haul; if (!live) { if (going) this.wait(dt); return; }
    const l = this.life, gone = pass(l, dt * PACE); if (gone.days || gone.low.length) this.report(gone); this.hold = Math.max(0, this.hold - dt); if ((P.walking || P.driving) && !this.hold) { const why = spent(l); if (why) return this.faint(why); }
    if (c.run) c.run.t += dt; if (this.inside?.on) { this.target = null; this.group.visible = false; if ((this.t -= dt) <= 0) { this.t = 0.2; if (!this.hold && !this.jail) this.hiring.update(); this.show(c, b, c.run?.stops[c.run.done]); } return; }
    const T = (this.clock = (this.clock || 0) + dt), s = c.run?.stops[c.run.done]; this.drop.visible = !!s; if (s) { this.drop.position.set(s.x, terrain(this.w, s.x, s.z), s.z); this.drop.userData.s.position.y = 2.7 + Math.sin(T * 2) * 0.12; } this.target = null; const hauling = s && jobOf(c.run.job).haul; if (hauling && P.driving && this.game.freight?.arrived(s, P.car)) this.target = 'drop'; let bd = REACH; if (this.target) { /* the trailer has arrived */ } else if (P.walking && !P.walker.air) { if (s && !hauling) { if (Math.hypot(s.x - b.x, s.z - b.z) < REACH + 0.6) this.target = 'drop'; } if (!this.target) for (const p of s ? this.near : [...this.places, ...this.near]) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; this.target = p; } } if (!this.target) this.target = this.wall(b); } else if (P.driving && b.speed < 0.6) { bd = WINDOW; for (const p of this.near) { const d = p.drive ? Math.hypot(p.x - b.x, p.z - b.z) : 99; if (d < bd) { bd = d; this.target = p; } } }
    if ((this.t -= dt) > 0) return; this.t = 0.2; this.eatsNear(b); this.freight(); if (!this.hold && !this.jail) this.hiring.update(); for (const p of [...this.places, ...this.near]) { const d = Math.hypot(p.x - b.x, p.z - b.z), open = !p.jobs.length || p.jobs.some((j) => !closed(c, j, this.cars)); p.mark.visible = p.kind === 'food' || (d < 420 && !c.run && open); p.mark.userData.s.position.y = 2.7; p.mark.userData.s.scale.setScalar(Math.min(4.5, Math.max(0.7, d * 0.035))); p.mark.userData.s.visible = d > (P.driving ? 16 : 5); } if (s) { const d = Math.hypot(s.x - b.x, s.z - b.z), q = this.drop.userData.s; q.scale.setScalar(Math.min(7, Math.max(0.7, d * 0.035))); q.visible = d > 5; } this.show(c, b, s);
  }
  /** The building the player has walked up to, if any: looked up five times a second. */
  wall(b) { if (atShop(b.x, b.z, -5) || inGrounds(b.x, b.z)) return null; /* the bike shop and the stadium are walked into */ if (Math.abs(this.clock - (this.walled || 0)) > 0.2) { this.walled = this.clock; const a = wallNear(this.w, this.ground, b.x, b.z, 1.15); if (!a) this.wallAt = null; else if (this.wallAt?.i !== a.i || Math.hypot(this.wallAt.x - b.x, this.wallAt.z - b.z) > 6) this.wallAt = { ...behind(this.w, this.ground, a, b.x, b.z), i: a.i }; } return this.wallAt || null; }
  show(c, b, s) {
    const set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; }, o = objective(c, this.save.slot), l = this.life; set('#c-cash', dollars(c.cash)); set('#c-time', `${timeText(l.minute - (l.minute % 5))}, ${dateText(l.minute)}`); const low = Object.keys(NEEDS).filter((k) => l[k] < LOW), n = $('#c-needs'), key = low.map((k) => k + (l[k] < WEAK * 2)).join(); if (n._k !== key) { n._k = key; n.hidden = !low.length; n.replaceChildren(...low.map((k) => { const q = document.createElement('span'); q.textContent = { food: 'Hungry', energy: 'Tired', clean: 'Needs a wash' }[k]; if (l[k] < WEAK * 2) q.className = 'bad'; return q; })); } if (c.run) { const r = c.run, left = r.par - r.t; set('#c-goal', r.stops.length > 1 ? `Stop ${r.done + 1} of ${r.stops.length}: ${s.name}` : `Deliver to ${s.name}`); set('#c-note', left > 0 ? `${clock(left)} left for the full tip, ${miles(Math.hypot(s.x - b.x, s.z - b.z))} away` : `The tip is shrinking, ${miles(Math.hypot(s.x - b.x, s.z - b.z))} away`); this.part(Math.max(0, left / r.par), left < 0); return; }
    const trip = this.crime?.court.goal || this.outdoors?.goal; if (trip) { set('#c-goal', trip.text); set('#c-note', trip.note); this.part(trip.part, false); return; }
    const p = o.at && this.places.find((q) => q.id === o.at || q.jobs.some((j) => j.id === o.at)); set('#c-goal', o.text); const here = p && this.inside?.on && (this.inside.v.place === p || this.inside.v.jobs.some((j) => p.jobs.includes(j))); set('#c-note', here ? (p.kind === 'home' ? 'You are here' : 'Ask at the sign with the $') : p && Math.hypot(p.x - b.x, p.z - b.z) > 20 ? `${o.note}, ${miles(Math.hypot(p.x - b.x, p.z - b.z))}` : o.note); this.part(o.part, false);
    if (this.goal !== o.id) { const old = this.goal; this.goal = o.id; const e = $('#career'); e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); if (p && (!old || !this.game.route)) this.setRoute({ x: p.x, z: p.z, name: p.name }); if (o.id === 'free' && old) this.toast('That was the introduction. Bothell is yours now'); }
  }
  part(v, late) { const e = $('#c-bar'); e.hidden = v === null || v === undefined; if (!e.hidden) { e.firstChild.style.transform = `scaleX(${Math.min(1, v).toFixed(3)})`; e.classList.toggle('late', late); } }
}
