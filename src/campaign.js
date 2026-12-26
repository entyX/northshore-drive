/** Campaign Mode in the world: where the jobs are, shifts and deliveries in progress, the car lot, the apartment, and what the screen shows. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { arriveOnFoot, standable } from './arrive.js';
import { loadAddresses } from './address.js';
import { specOf, title } from './cars.js';
import { JOBS, HOME, LOT, jobOf, better, closed, shiftPay, offer, tip, finish, buy, rent, rest, price, dollars, objective, worked } from './career.js';
import { Shift, praise } from './shift.js';
const $ = (s) => document.querySelector(s), REACH = 3.2, LOOKS = { shift: ['#f2b01e', '#14201c', '$'], run: ['#2f7fd6', '#ffffff', '▣'], lot: ['#c4372e', '#ffffff', '⛍'], home: ['#00634a', '#ffffff', '⌂'], drop: ['#ff6a2b', '#ffffff', '↓'] };
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`, miles = (m) => (m < 300 ? `${Math.round((m * 3.28) / 50) * 50} ft` : `${(m / 1609.3).toFixed(1)} mi`);

function badge(kind) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), [back, ink, t] = LOOKS[kind]; g.fillStyle = back; g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill(); g.stroke(); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath();
  if (kind === 'shift') { g.font = '800 84px Overpass, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 71); } else if (kind === 'run') { g.rect(38, 44, 52, 44); g.moveTo(38, 58); g.lineTo(90, 58); g.moveTo(64, 44); g.lineTo(64, 58); g.stroke(); } else if (kind === 'lot') { g.moveTo(30, 78); g.lineTo(34, 62); g.lineTo(48, 58); g.lineTo(56, 44); g.lineTo(78, 44); g.lineTo(90, 60); g.lineTo(99, 64); g.lineTo(99, 78); g.closePath(); g.stroke(); for (const x of [48, 82]) { g.beginPath(); g.arc(x, 80, 8, 0, 7); g.fill(); } } else if (kind === 'home') { g.moveTo(34, 64); g.lineTo(64, 36); g.lineTo(94, 64); g.moveTo(44, 58); g.lineTo(44, 90); g.lineTo(84, 90); g.lineTo(84, 58); g.stroke(); } else { g.moveTo(64, 34); g.lineTo(64, 90); g.moveTo(42, 68); g.lineTo(64, 92); g.lineTo(86, 68); g.stroke(); }
  return c; }

export class Campaign {
  /** tools: { game, save, w, ground, roads, scene, player, cams, fleet, sound, toast, events, setRoute, openLot, setTime, pad } */
  constructor(tools) {
    Object.assign(this, tools); this.target = null; this.shift = null; this.t = 0; this.goal = ''; this.badges = Object.fromEntries(Object.keys(LOOKS).map((k) => { const c = badge(k), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return [k, { c, m: new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }) }]; })); this.group = new THREE.Group(); this.group.visible = false; this.scene.add(this.group);
    const spot = ([x, z], poi, name) => { const p = this.w.pois.filter((q) => q[0] === (poi || name) && Math.hypot(q[2] - x, q[3] - z) < 60)[0], [a, b] = p ? [p[2], p[3]] : [x, z], s = arriveOnFoot(this.w, this.ground, this.roads, a, b); return { x: s.x, z: s.z, h: s.h }; }, places = new Map();
    for (const j of JOBS) { const k = `${j.place}`; let p = places.get(k); if (!p) places.set(k, (p = { id: j.id, name: j.place, kind: j.kind, jobs: [], ...spot(j.at, j.poi, j.place) })); p.jobs.push(j); } this.places = [...places.values(), { id: 'lot', name: LOT.name, kind: 'lot', jobs: [], ...spot(LOT.at) }, { id: 'home', name: HOME.name, kind: 'home', jobs: [], ...spot(HOME.at, null, HOME.name) }];
    // two shops can share one doorstep; keep their markers apart
    for (let i = 0; i < this.places.length; i++) for (let k = 0; k < i; k++) { const a = this.places[i], b = this.places[k]; if (Math.hypot(a.x - b.x, a.z - b.z) > 5) continue; for (let r = 6; r < 16; r += 2) { const n = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [b.x + Math.sin(q * 0.785) * r, b.z + Math.cos(q * 0.785) * r]).find(([x, z]) => standable(this.w, this.ground, this.roads, x, z)); if (n) { [a.x, a.z] = n; break; } } }
    const ring = new THREE.RingGeometry(0.85, 1.1, 40).rotateX(-Math.PI / 2), beam = new THREE.CylinderGeometry(0.9, 0.9, 60, 20, 1, true).translate(0, 30, 0); const mark = (p, kind) => { const g = new THREE.Group(), y = terrain(this.w, p.x, p.z), hex = LOOKS[kind][0], r = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })), s = new THREE.Sprite(this.badges[kind].m); r.position.y = 0.16; s.position.y = 2.7; s.scale.setScalar(0.95); g.add(r, s); g.position.set(p.x, y, p.z); g.userData.s = s; this.group.add(g); return g; };
    for (const p of this.places) p.mark = mark(p, p.kind); this.drop = mark({ x: 0, z: 0 }, 'drop'); this.drop.add(new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: LOOKS.drop[0], transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false }))); this.drop.visible = false;
    const bag = (this.bag = new THREE.Group()); bag.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.24), new THREE.MeshLambertMaterial({ color: '#b08a5b' })), new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.06, 0.245), new THREE.MeshLambertMaterial({ color: '#8a6a44' }))); bag.children[1].position.y = 0.1; bag.position.set(0, 1.12, 0.36); bag.visible = false; this.player.figure.root.add(bag);
    this.events.on('collision', ({ speed }) => { const r = this.c?.run; if (r && speed > 3 && this.player.driving) { r.bumps++; this.toast('Careful! That knock costs you some of the tip'); } }); this.events.on('state', ({ to }) => { if (to !== 'walking' && this.shift) this.quit(); }); $('#c-gain').onanimationend = () => $('#c-gain').classList.remove('on'); $('#jobs-close').onclick = () => this.closeBoard(); $('#jobs').onpointerdown = (e) => { if (e.target.id === 'jobs') this.closeBoard(); };
  }
  get on() { return this.save.mode === 'campaign'; }
  /** The record in the save, or undefined in the other modes. */
  get c() { return this.on ? this.save.slot.career : undefined; }
  get busy() { return !!this.shift; }
  get carrying() { return !!this.c?.run && this.player.walking; }
  get cars() { return this.save.slot.owned.length; }
  leave() { this.shift = null; this.target = null; this.goal = ''; $('#shift').hidden = true; this.bag.visible = false; }
  /** Why the player may not jump across the map in this mode. Moving a few steps, as when a car is brought round, is fine. */
  refuse(trip) { const b = this.player.body; if (this.on && trip.driving && !this.cars) return 'You do not have a car yet'; return this.on && Math.hypot(trip.x - b.x, trip.z - b.z) > 60 ? 'No shortcuts in the campaign. Walk there, or drive' : ''; }

  /** Called whenever a game begins: from the menu, on a change of mode, or with an imported save. */
  resume() {
    this.leave(); if (!this.on) return; this.homes || this.asked || (this.asked = loadAddresses(import.meta.env.BASE_URL, this.w).then((b) => { this.homes = [...b.streets.values()].flatMap((s) => (s.at ? [] : s.list.map((a) => ({ x: a.x, z: a.z, name: b.label(a), street: s.name })))); }).catch((e) => { console.warn('addresses', e); this.asked = null; })); if (this.c.run) this.lead();
  }
  // ---------------------------------------------------------- E
  /** The job to offer at a place: the best one that is open, or else the first with a reason why not. */
  jobAt(p) { const open = p.jobs.filter((j) => !closed(this.c, j, this.cars)); return open.sort((a, b) => b.pay - a.pay)[0] || p.jobs.find((j) => !better(j)) || p.jobs[0]; }
  prompt() {
    const t = this.target, c = this.c; if (!t || !c || this.shift || !this.player.walking) return null; if (t === 'drop') return { key: 'E', text: `Hand over the ${jobOf(c.run.job).item}`, sub: c.run.stops[c.run.done].name };
    if (t.kind === 'lot') return { key: 'E', text: 'Look at the used cars', sub: `You have ${dollars(c.cash)}` }; if (t.kind === 'home') return c.home ? { key: 'E', text: 'Go home and rest', sub: 'Every place has hours again' } : { key: 'E', text: `Rent an apartment, ${dollars(HOME.movein)}`, sub: c.cash < HOME.movein ? `You have ${dollars(c.cash)}` : `Then ${dollars(HOME.rent)} rent after every ${HOME.every} jobs` };
    const j = this.jobAt(t), why = closed(c, j, this.cars); return { key: 'E', text: j.kind === 'shift' ? `Work a shift: ${j.role}` : j.role, sub: why || (j.kind === 'shift' ? `${t.name}, about ${dollars(shiftPay(j, 0.7))}` : `${t.name}, from ${dollars(j.pay)}`) };
  }
  /** Returns true when the key was used here. */
  down() {
    const t = this.target, c = this.c; if (!c) return false; if (this.shift) { this.key('E'); return true; } if (!t || !this.player.walking) return false; if (t === 'drop') { this.handOver(); return true; } if (t.kind === 'lot') { this.openLot(); return true; } if (t.kind === 'home') { this.homeKey(); return true; }
    const j = this.jobAt(t), why = closed(c, j, this.cars); if (why) this.toast(why); else if (j.kind === 'shift') this.begin(j); else this.load(j, t); return true;
  }
  key(k) { this.shift?.press(k); } release(k) { this.shift?.release(k); }
  homeKey() {
    const c = this.c; if (!c.home) { if (!rent(c)) return this.toast(`You need ${dollars(HOME.movein)} to move in`); this.chime(true); this.toast('Welcome home. Better jobs are open to you now'); this.save.write(); return; }
    const l = ['day', 'golden', 'night'], i = l.indexOf(this.game.settings.time); rest(c); this.setTime(l[(i + 1) % 3]); const v = $('#fade'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 700); this.toast(['Rested. It is late afternoon', 'Rested. It is night', 'A new day'][(i + 3) % 3]); this.save.write();
  }

  // ---------------------------------------------------------- shifts
  begin(j) { this.shift = new Shift(j, { simple: this.game.pad.used }); this.target = null; if (!this.c.jobs[j.id]) this.toast(`${j.place} takes you on as ${j.role.toLowerCase()}`); $('#shift').hidden = false; $('#shift-title').textContent = `${j.role}, ${j.place}`; $('#shift-dots').replaceChildren(...j.tasks.map(() => document.createElement('i'))); this.shown = -1; }
  quit() { if (!this.shift) return; this.leave(); this.toast('You left early, so there is no pay'); }
  drawShift() {
    const s = this.shift, k = s.task, bar = $('#shift-bar'), dots = [...$('#shift-dots').children]; dots.forEach((d, i) => { const m = s.marks[i]; d.className = m === undefined ? (i === s.n ? 'now' : '') : m >= 0.7 ? 'good' : m > 0 ? 'fair' : 'bad'; }); bar.className = k.type; const pad = this.game.pad.used;
    $('#shift-task').textContent = s.pause > 0 ? praise(s.marks.at(-1)) : k.text; $('#shift-task').classList.toggle('done', s.pause > 0); if (k.type === 'keys') { const l = $('#shift-keys'); if (l._k !== s.keys) { l._k = s.keys; l.replaceChildren(...s.keys.map((q) => { const b = document.createElement('kbd'); b.textContent = q; return b; })); } [...l.children].forEach((b, i) => { b.className = i < s.i ? 'ok' : i === s.i ? 'now' : ''; }); }
    else { const g = $('#shift-gap'); g.style.left = `${s.gap[0] * 100}%`; g.style.width = `${(s.gap[1] - s.gap[0]) * 100}%`; if (k.type === 'fill') $('#shift-level').style.width = `${s.at * 100}%`; else $('#shift-mark').style.left = `${s.at * 100}%`; }
    $('#shift-help').textContent = k.type === 'stop' ? `Press ${pad ? 'X' : 'E'} when the marker is inside the yellow` : k.type === 'fill' ? `Hold ${pad ? 'X' : 'E'}, and let go inside the yellow` : 'Press the letters in order'; $('#shift-leave').textContent = pad ? 'B' : 'F';
  }
  paid(j, amount, line) { const r = finish(this.c, j, amount); this.chime(amount > 80); let t = `${line} ${dollars(amount)}`; if (r.rent) t += r.short ? `. Rent was due and you are ${dollars(r.short)} short` : `. ${dollars(r.rent)} rent paid`; else if (r.back) t += `, ${dollars(r.back)} of it for rent you owed`; this.toast(t); this.save.write(); this.flash(amount); this.events.emit('paid', { job: j.id, amount }); }
  flash(n) { const e = $('#c-gain'); e.textContent = `+${dollars(n)}`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  chime(big) { const c = this.sound.ctx; if (!c) return; [659, 880, ...(big ? [1319] : [])].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); o.connect(g).connect(this.sound.comp); o.start(t); o.stop(t + 0.42); }); }

  // ---------------------------------------------------------- deliveries
  /** Real addresses at a sensible distance, each where a person can stand, the last leg starting where the one before ended. */
  pick(j, from) { const list = this.homes || [], stops = []; let at = from, total = 0; for (let n = 0; n < (j.stops || 1); n++) { let got = null; const near = list.filter((q) => { const d = Math.hypot(q.x - at.x, q.z - at.z); return d >= j.reach[0] / 1.35 && d <= j.reach[1] / 1.2; }); for (let t = 0; t < 60 && near.length && !got; t++) { const q = near[Math.floor(Math.random() * near.length)], d = Math.hypot(q.x - at.x, q.z - at.z), p = arriveOnFoot(this.w, this.ground, this.roads, q.x, q.z, q.street); if (p.d > 30 || stops.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 80)) continue; const r = this.roads.route(at, p), len = r ? r.len : 0; if (!r || len > j.reach[1] * 1.7 || len < j.reach[0] * 0.6) continue; got = { x: p.x, z: p.z, name: q.name }; total += Math.max(len, d); } if (!got) return null; stops.push(got); at = got; } return { stops, metres: total }; }
  load(j, place) {
    if (!this.homes) return this.toast('Still looking up addresses. Try again in a moment'); const p = this.pick(j, place); if (!p) return this.toast('Nothing to deliver right now. Try again'); const spec = this.game.lastCar()?.spec || null, o = offer(j, p.metres, spec); this.c.run = { job: j.id, stops: p.stops, done: 0, pay: o.pay, par: o.par, t: 0, bumps: 0 }; this.lead(); this.toast(`${dollars(o.pay)} plus tip: ${p.stops.length > 1 ? `${p.stops.length} stops, ${miles(p.metres)}` : `${p.stops[0].name}, ${miles(p.metres)}`}${o.truck ? '. Your truck earns 30% more' : ''}`); this.save.write();
  }
  lead() { const r = this.c?.run; if (!r) return; const s = r.stops[r.done]; this.setRoute({ x: s.x, z: s.z, name: s.name }); }
  handOver() { const r = this.c.run, j = jobOf(r.job); if (++r.done < r.stops.length) { this.chime(false); this.toast(`${r.stops.length - r.done} to go. Next: ${r.stops[r.done].name}`); this.lead(); this.save.write(); return; } const extra = tip(r); this.c.run = null; this.game.route = null; this.target = null; this.paid(j, r.pay + extra, extra > r.pay * 0.3 ? 'Right on time.' : extra ? 'Delivered.' : 'Delivered late, no tip.'); }
  giveUp() { const r = this.c?.run; if (!r) return; this.c.run = null; this.game.route = null; this.toast('Delivery handed back, no pay'); this.save.write(); }

  // ---------------------------------------------------------- the lot: the garage screen asks these
  priceOf(spec) { return price(spec); }
  get atLot() { const p = this.places.find((q) => q.id === 'lot'), b = this.player.body; return Math.hypot(p.x - b.x, p.z - b.z) < 40; }
  buy(spec) { const first = !this.cars; if (!buy(this.c, this.save.slot, spec)) return false; this.chime(true); this.save.write(); this.toast(first ? `Your first car: ${title(spec)}` : `${title(spec)} is yours`); return true; }

  // ---------------------------------------------------------- job board
  board() {
    const c = this.c, b = this.player.body, rows = []; for (const p of this.places) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (p.kind === 'lot' || p.kind === 'home') { rows.push({ p, d, title: p.kind === 'lot' ? 'Used car lot' : c.home ? 'Your apartment' : 'Apartment to rent', sub: p.kind === 'lot' ? `Cars from ${dollars(price(specOf('versa12')))}` : c.home ? `Rent in ${c.rentIn} ${c.rentIn === 1 ? 'job' : 'jobs'}` : `${dollars(HOME.movein)} to move in`, why: '', kind: p.kind }); continue; } for (const j of p.jobs) rows.push({ p, d, title: j.role, sub: `${p.name}, ${j.kind === 'shift' ? `about ${dollars(shiftPay(j, 0.7))}` : `from ${dollars(j.pay)}${j.need?.car ? ', needs a car' : ''}`}`, why: closed(c, j, this.cars), kind: j.kind }); }
    rows.sort((a, q) => !!a.why - !!q.why || a.d - q.d); const run = c.run && jobOf(c.run.job); $('#jobs-sum').textContent = `${dollars(c.cash)} in hand. ${worked(c)} ${worked(c) === 1 ? 'job' : 'jobs'} done, ${dollars(c.earned)} earned.${c.owed ? ` You owe ${dollars(c.owed)} in rent.` : ''}`; $('#jobs-run').hidden = !run; if (run) { $('#jobs-run span').textContent = `${run.role}: ${c.run.stops[c.run.done].name}`; $('#jobs-drop').onclick = () => { this.giveUp(); this.board(); }; }
    $('#jobs-list').replaceChildren(...rows.map((r) => { const e = document.createElement('button'), n = document.createElement('b'), i = document.createElement('i'), s = document.createElement('small'), k = document.createElement('u'); e.type = 'button'; k.className = r.kind; n.textContent = r.title; i.textContent = miles(r.d); s.textContent = r.why ? `${r.p.name}. ${r.why}` : r.sub; if (r.why) e.classList.add('shut'); e.append(k, n, i, s); e.onclick = () => { this.setRoute({ x: r.p.x, z: r.p.z, name: r.p.name }); this.closeBoard(); }; return e; }));
  }
  closeBoard() { this.boardClosed?.(); }

  // ---------------------------------------------------------- every frame
  /** What maps draw: [x, z, kind]. Places with nothing to offer yet are left out. */
  pins() { const c = this.c; if (!c) return []; const l = c.run ? [] : this.places.filter((p) => p.kind === 'lot' || p.kind === 'home' || p.jobs.some((j) => !closed(c, j, this.cars))).map((p) => [p.x, p.z, p.kind]); if (c.run) { const s = c.run.stops[c.run.done]; l.push([s.x, s.z, 'drop']); } return l; }
  mapAll(g, at) { for (const [x, z, k] of this.pins()) { const [px, py] = at(x, z); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.badges[k].c, px - 20, py - 20, 40, 40); } }
  map(g, at, far = 195, cx = 220, cy = 220) { const b = this.player.body; for (const [x, z, k] of this.pins()) { let [px, py] = at(x, z); const dx = px - cx, dy = py - cy, m = Math.max(Math.abs(dx), Math.abs(dy)), edge = m > far; if (edge && k !== 'drop' && Math.hypot(x - b.x, z - b.z) > 700) continue; if (edge) { px = cx + (dx * far) / m; py = cy + (dy * far) / m; } const q = edge ? 24 : 32; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.badges[k].c, px - q / 2, py - q / 2, q, q); } }
  update(dt, live) {
    const c = this.c; this.group.visible = !!c; if ($('#career').hidden === !!c) $('#career').hidden = !c; if (!c) { if (this.bag.visible) this.bag.visible = false; return; } const P = this.player, b = P.body; this.bag.visible = !!c.run && P.walking; if (!live) return;
    if (c.run) c.run.t += dt; if (this.shift) { this.shift.update(dt); if (this.shift.over) { const { job, score } = this.shift; this.c.best[job.id] = Math.max(this.c.best[job.id] || 0.01, score); this.leave(); this.paid(job, shiftPay(job, score), score > 0.9 ? 'Great shift.' : score > 0.6 ? 'Good shift.' : 'Shift done.'); } else this.drawShift(); }
    const T = (this.clock = (this.clock || 0) + dt), s = c.run?.stops[c.run.done]; this.drop.visible = !!s; if (s) { this.drop.position.set(s.x, terrain(this.w, s.x, s.z), s.z); this.drop.userData.s.position.y = 2.7 + Math.sin(T * 2) * 0.12; } this.target = null; let bd = REACH; if (P.walking && !P.walker.air && !this.shift) { if (s) { if (Math.hypot(s.x - b.x, s.z - b.z) < REACH + 0.6) this.target = 'drop'; } else for (const p of this.places) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; this.target = p; } } }
    if ((this.t -= dt) > 0) return; this.t = 0.2; for (const p of this.places) { const d = Math.hypot(p.x - b.x, p.z - b.z), open = p.kind === 'lot' || p.kind === 'home' || p.jobs.some((j) => !closed(c, j, this.cars)); p.mark.visible = d < 420 && !c.run && open; p.mark.userData.s.position.y = 2.7; p.mark.userData.s.scale.setScalar(Math.min(4.5, Math.max(0.7, d * 0.035))); p.mark.userData.s.visible = d > 5; } if (s) { const d = Math.hypot(s.x - b.x, s.z - b.z), q = this.drop.userData.s; q.scale.setScalar(Math.min(7, Math.max(0.7, d * 0.035))); q.visible = d > 5; } this.show(c, b, s);
  }
  show(c, b, s) {
    const set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; }, o = objective(c, this.save.slot); set('#c-cash', dollars(c.cash)); if (c.run) { const r = c.run, left = r.par - r.t; set('#c-goal', r.stops.length > 1 ? `Stop ${r.done + 1} of ${r.stops.length}: ${s.name}` : `Deliver to ${s.name}`); set('#c-note', left > 0 ? `${clock(left)} left for the full tip, ${miles(Math.hypot(s.x - b.x, s.z - b.z))} away` : `The tip is shrinking, ${miles(Math.hypot(s.x - b.x, s.z - b.z))} away`); this.part(Math.max(0, left / r.par), left < 0); return; }
    const p = o.at && this.places.find((q) => q.id === o.at || q.jobs.some((j) => j.id === o.at)); set('#c-goal', o.text); set('#c-note', p ? `${o.note}, ${miles(Math.hypot(p.x - b.x, p.z - b.z))}` : o.note); this.part(o.part, false);
    if (this.goal !== o.id) { const old = this.goal; this.goal = o.id; const e = $('#career'); e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); if (p && (!old || !this.game.route)) this.setRoute({ x: p.x, z: p.z, name: p.name }); if (o.id === 'free' && old) this.toast('That was the introduction. Bothell is yours now'); }
  }
  part(v, late) { const e = $('#c-bar'); e.hidden = v === null || v === undefined; if (!e.hidden) { e.firstChild.style.transform = `scaleX(${Math.min(1, v).toFixed(3)})`; e.classList.toggle('late', late); } }
}
