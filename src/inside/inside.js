/** Being inside a building: the room, the people in it, sitting, eating, sleeping and working there, and the street seen through the windows. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Walker } from '../walker.js';
import { Puppets, wardrobe } from '../walkers.js';
import { gait, turns, spread, N, stride } from '../rig.js';
import { hourOf, timeText, HOUR } from '../life-sim/clock.js';
import { menuFor, listed } from '../life-sim/food.js';
import { Floor, planOf, busy, closesIn } from './plans.js';
import { openNow } from './visit.js';
import { build, meal, STYLE } from './props.js';
import { ORANGE } from '../crime/jail.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), PI = Math.PI, hex = (c) => parseInt(c.slice(1), 16), REACH = 1.25, GUESTS = 13;
/** Things people say, by who they are. */
const SAY = {
  till: ['Hi there. The menu is up on the wall', 'What can I get you?', 'Busy one today', 'Take your time'], make: ['Order up in a minute', 'Mind the hot plate', 'Almost done with this one'], bar: ['Pull up a stool', 'Kitchen is open if you are hungry', 'Quiet night so far'], host: ['Welcome in. Sit anywhere you like', 'Good to see you'], desk: ['Hello. Can I help you?', 'Let me know if you need anything', 'Have a look around'], run: ['Two more miles', 'Almost there'],
  guest: ['The rain finally stopped, for a day', 'Have you tried the food here?', 'Traffic on 405 was awful', 'I come here every week', 'Is this seat taken? No? Good', 'I saw a heron on the slough this morning', 'My shift starts in an hour', 'The crows are back on campus tonight'], shop: ['Do they have this in blue?', 'I only came in for one thing', 'Cheaper than online, for once', 'Excuse me'],
};
const HOLD = (P) => { P[12] = P[16] = 0.5; P[13] = P[17] = 0.02; P[15] = P[19] = 1.2; };

/** One person who lives in the room for a while. */
class Person {
  constructor(tag, x, z, h, o = {}) { Object.assign(this, { tag, x, z, h, y: 0, role: 'guest', phase: (tag % 97) / 97, move: 0, S: 0, low: 0.55, path: null, wait: 0, t: tag % 11, P: new Float32Array(N), q: new Float32Array(52) }, o); this.wear = wardrobe(tag, { seated: !!o.seat, stand: !o.seat, cold: false, rain: false }); }
  /** What staff wear: the colours of the house, or a white coat. */
  uniform(c, coat) { const f = this.wear.d[2]; this.wear = { ...this.wear, c: [hex(coat ? '#eef0ee' : c), hex('#23272b'), hex('#1f1f1f'), this.wear.c[3]], d: [this.wear.d[0], this.wear.d[1], 1 + (f & 8) + (f & 16) + (f & 32) + (coat ? 256 : 0), this.wear.d[3]] }; return this; }
  go(path, then) { this.path = path && path.slice(1); this.then = then; if (!path) then?.(); }
  update(dt, you) {
    this.t += dt; let v = 0; if (this.path?.length) { const [x, z] = this.path[0], dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), near = Math.hypot(you.x - this.x, you.z - this.z), ahead = near < 0.75 && Math.cos(Math.atan2(you.x - this.x, you.z - this.z) - a) > 0.4; this.held = ahead ? (this.held || 0) + dt : 0; if (this.held <= 0 || this.held > 1.6) { v = Math.min(this.pace || 1.15, d / dt); this.x += (dx / (d || 1)) * v * dt; this.z += (dz / (d || 1)) * v * dt; } this.h += wrap(a - this.h) * Math.min(1, dt * 8); if (d < 0.08) { this.path.shift(); if (!this.path.length) { this.path = null; const f = this.then; this.then = null; f?.(); } } }
    else if (this.face !== undefined) this.h += wrap(this.face - this.h) * Math.min(1, dt * 7); if (this.wait > 0 && (this.wait -= dt) <= 0) { const f = this.after; this.after = null; f?.(); }
    const runs = this.role === 'run'; this.move += ((runs ? 1 : clamp(v / 1.2, 0, 1)) - this.move) * Math.min(1, dt * 9); this.phase = (this.phase + ((runs ? 2.5 : v) * dt) / stride(this.move, runs ? 0.55 : 0)) % 1; this.S += ((this.seat ? 1 : 0) - this.S) * Math.min(1, dt * 7);
    const P = gait(this.P, { phase: this.phase, M: this.move, R: runs ? 0.55 : 0, S: this.S, low: this.low, br: Math.sin(this.t * 1.7), t: this.t }), t = this.t, still = 1 - this.move;
    if (this.tray) HOLD(P); else if (this.role === 'make' && still > 0.5) { P[6] += 0.16; P[9] += 0.28; P[12] = 0.62 + Math.sin(t * 2.3) * 0.12; P[15] = 0.95 + Math.sin(t * 3.1) * 0.18; P[16] = 0.68 + Math.sin(t * 2.9 + 1) * 0.16; P[19] = 0.85 + Math.sin(t * 2.1) * 0.22; } else if ((this.role === 'till' || this.types) && still > 0.5) { P[9] += 0.14; P[12] = 0.5 + Math.sin(t * 5) * 0.03 * (Math.sin(t * 0.7) > 0); P[15] = 1.02; P[16] = 0.52 + Math.sin(t * 6.1) * 0.04 * (Math.sin(t * 0.7) > 0); P[19] = 1.05; }
    else if (this.eats && this.S > 0.5) { const b = Math.max(0, Math.sin(t * 0.9 + this.tag)) ** 3; P[6] += 0.14; P[16] = 0.72 + b * 0.5; P[19] = 1.05 + b * 1.05; P[12] = 0.62; P[15] = 0.95; } else if (this.S > 0.5 && this.wear.gesture === 1) { P[12] = 0.62; P[15] = 1.55; P[9] += 0.34; } else if (this.role !== 'guest' && still > 0.5 && !this.seat) { P[12] = 0.12; P[16] = 0.12; P[15] = 0.35; P[19] = 0.35; }
    if (you.near === this) { const a = wrap(Math.atan2(you.x - this.x, you.z - this.z) - this.h); this.turn = (this.turn || 0) + (clamp(a, -1.1, 1.1) - (this.turn || 0)) * Math.min(1, dt * 6); } else this.turn = (this.turn || 0) * (1 - Math.min(1, dt * 4)); P[10] += this.turn;
  }
}

const MOVE = new THREE.Matrix4(), VIEW = new THREE.Frustum(), SIZE = new THREE.Vector2(), FACE = new THREE.Vector3();

export class Inside {
  /** tools: { renderer, player, cams, cam, camp, sound, toast, save, S, now(): the light outside, city(dt, target, camera), order(name, done), sheet, moved() } */
  constructor(tools) { Object.assign(this, tools); this.on = false; this.busy = false; this.out = {}; this.box = { p: new Float32Array(39), q: new Float32Array(52) }; this.eye = new THREE.PerspectiveCamera(62, 1, 0.25, 16000); }
  /** Only made when somebody first goes in somewhere. */
  stage() {
    if (this.scene) return; const s = (this.scene = new THREE.Scene()), pm = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment(); s.environment = pm.fromScene(room, 0.04).texture; s.environmentIntensity = 0.32; room.dispose?.(); pm.dispose(); s.background = this.dark = new THREE.Color('#0c0f10'); this.hemi = new THREE.HemisphereLight('#ffffff', '#8a8072', 1.2); this.lamp = new THREE.DirectionalLight('#fff3df', 1.5); this.lamp.castShadow = true; this.lamp.shadow.mapSize.set(2048, 2048); this.lamp.shadow.bias = -0.0005; this.lamp.shadow.normalBias = 0.03; this.lamp.shadow.radius = 5; this.day = new THREE.DirectionalLight('#dbe8f2', 0.8); s.add(this.hemi, this.lamp, this.lamp.target, this.day, this.day.target); this.puppets = new Puppets(s); this.view = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: false }); this.you = { x: 0, z: 0, near: null };
  }

  // ---------------------------------------------------------- in and out
  /** Black for a moment while the room changes. */
  cut(run) { if (this.busy) return; this.busy = true; const v = document.querySelector('#fade'); v.classList.add('on', 'quick'); setTimeout(() => { try { run(); } finally { this.busy = false; requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('on', 'quick'))); } }, 190); }
  /** v: a visit from visit.js; door: { x, y, z, h } on the pavement, facing away from the building. */
  enter(v, door) { this.cut(() => { this.door = door; this.show(v); this.sound.bell?.(0.5); }); }
  show(v, from = null) {
    this.stage(); this.clear(); const R = v.plan, s = this.scene; this.v = v; this.R = R; this.on = true; this.look(); this.room = build(R, true); s.add(this.room); const F = (this.floor = new Floor(R)); F.furniture = { hit: (x, z, r) => this.crowd(x, z, r) }; const g = this.player.figure; s.add(g.root); g.root.rotation.set(0, 0, 0); this.W ||= new Walker(F); this.W.g = F; const way = !from && F.path(R.exit.x, R.exit.z, 0, -R.D / 2), at = from || this.step(R.exit, way); this.W.place(at.x, at.z, from ? from.h : PI, 0);
    this.cams.ground = F; this.cams.reset(this.W, false); const top = this.S.quality === 'low' ? 0.6 : 1; this.lamp.position.set(R.W * 0.16, R.H + 7, -R.D * 0.38); this.lamp.target.position.set(0, 0, -R.D / 2); const c = this.lamp.shadow.camera, q = Math.max(R.W, R.D) / 2 + 1; Object.assign(c, { left: -q, right: q, top: q, bottom: -q, near: 2, far: R.H + 11 }); c.updateProjectionMatrix(); this.day.position.set(R.door * 0.5, 3.2, R.view === 'b' ? -R.D - 8 : 8); this.day.target.position.set(0, 0.6, -R.D / 2); this.lamp.castShadow = top === 1 && this.S.shadows; this.people = []; this.seats = R.seats.map((q2, i) => ({ ...q2, i, by: null })); this.signs(); this.staff(); this.guests(true); this.t = 0; this.next = 4; this.light(); this.moved?.();
  }
  /** Two steps in from the door, on the way to the middle of the room. */
  step(e, way) { const z = e.z - 1.7; return this.floor.hit(e.x, z, 0.4, 0) ? (way?.[1] ? { x: way[1][0], z: way[1][1] } : e) : { x: e.x, z }; }
  /** Small round signs over what can be done here, the same ones as on the map. */
  signs() { const v = this.v, K = { order: v.food && 'food', work: v.jobs.length && 'shift', bed: v.bed && 'bed', wash: (v.wash || v.home || v.back) && 'wash', desk: v.desk && 'desk', checkin: v.bed?.hotel && 'bed', cook: 'food', ...(v.jail ? { kitchen: 'shift', laundry: 'shift', books: 'shift', tray: 'food' } : {}) }, seen = new Set(); this.marks = []; for (const s of this.R.spots) { const k = K[s.kind]; if (!k || s.hide || s.kind !== 'bed' && seen.has(s.kind)) continue; seen.add(s.kind); const m = new THREE.Sprite(this.camp.badges[k].m), f = s.kind === 'bed' ? 0 : 0.5; m.position.set(s.x + Math.sin(s.h) * f, 2.02, s.z + Math.cos(s.h) * f); m.scale.setScalar(0.34); m.renderOrder = 5; this.room.add(m); this.marks.push(m); } }
  clear() { if (!this.on) return; for (const id of [...(this.together?.mates.keys() || [])]) this.together.drop(id); this.scene.remove(this.room); this.room.userData.dispose(); for (const p of this.people) p.meal?.userData.dispose(); for (const m of this.scene.children.filter((o) => o.userData.dishes)) this.scene.remove(m); this.drop(); this.seat = null; this.lie = null; this.order1 = null; }
  /** Out of the door and onto the pavement. */
  leave() { this.cut(() => { this.finish(true); const d = this.door; this.close(); this.player.walk(d.x, d.z, d.h, d.y); this.cams.reset(this.player.walker, false); this.moved?.(); }); }
  /** Forget the room without going anywhere, as when a game is loaded or somebody is carried off. */
  close() { this.tab = 0; if (!this.on) return; this.clear(); this.on = false; this.cams.ground = this.ground; const f = this.player.figure; f.sit = 0; f.root.rotation.set(0, 0, 0); this.city0.add(f.root); this.relight?.(); }
  get shut() { return !openNow(this.v, this.camp.life.minute); }

  // ---------------------------------------------------------- people
  add(tag, x, z, h, o) { const p = new Person(tag, x, z, h, o); this.people.push(p); if (this.v.jail) { const g = p.role === 'guard'; p.uniform(g ? '#22344d' : ORANGE); if (!g) p.wear.c[1] = hex(ORANGE); } return p; }
  staff() { if (this.shut && this.v.type !== 'hotel') return; const S = STYLE[this.R.type]; this.R.staff.forEach((q, i) => { const p = this.add(this.R.seed % 9973 + i * 131 + 7, q.x, q.z, q.h, { role: q.role, seat: q.sit ? q : null, low: q.sit ? 0.57 : 0.55, y: q.y || 0, face: q.h, home: q, S: q.sit ? 1 : 0, types: q.sit }); if (q.role !== 'run' && !this.v.jail) p.uniform(this.R.type === 'campus' || this.R.type === 'office' || this.R.type === 'school' ? ['#4b5f6d', '#6d5a4b', '#e6e2d8', '#3c4a42'][i % 4] : S.back === '#eef3f1' ? '#4d8a8a' : S.back, q.coat); }); }
  /** How many guests the hour brings. */
  get wanted() { if (this.v.jail) { const h = hourOf(this.camp.life.minute); return h < 7 || h >= 21 ? 2 : 8; } if (this.shut || ['room', 'home'].includes(this.R.type)) return 0; const cap = { low: 5, medium: 8 }[this.S.quality] || GUESTS; return Math.min(cap, Math.round((this.seats.filter((s) => s.table || s.soft).length * 0.5 + this.R.roam.length * 0.6) * busy(this.R.type, hourOf(this.camp.life.minute)))); }
  guests() { const n = this.wanted, r = this.dice(); for (let i = 0; i < n; i++) { const s = r() < 0.75 || !this.R.roam.length ? this.freeSeat(r) : null; if (s) this.sitDown(this.add(Math.floor(r() * 9000) + 100, s.x, s.z, s.h, { S: 1 }), s, r() < 0.7); else if (this.R.roam.length) { const [x, z] = this.R.roam[Math.floor(r() * this.R.roam.length)], c = this.floor.free(x + r() - 0.5, z + r() - 0.5); if (c) this.browse(this.add(Math.floor(r() * 9000) + 100, x, z, r() * 6, { shops: true })); } } }
  dice() { let s = (this.R.seed + Math.floor(this.camp.life.minute / 40) * 7919) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  freeSeat(r = Math.random) { const l = this.seats.filter((s) => !s.by && !(this.seat?.s === s) && (s.table || s.soft)), quiet = l.filter((s) => !s.set || !this.seats.some((q) => q.by && q.set === s.set)), from = quiet.length && r() < 0.65 ? quiet : l; return from[Math.floor(r() * from.length)] || null; }
  sitDown(p, s, eats) { s.by = p; p.seat = s; p.face = s.h; p.x = s.x; p.z = s.z; p.low = s.y + 0.09; p.path = null; const food = this.v.food && s.table && eats; p.eats = !!food; if (food && this.people.filter((q) => q.meal).length < 7) { const m = menuFor(this.v.name).items, a = m[(p.tag * 7) % m.length].name; p.meal = meal([a], false); p.meal.position.set(s.table.x, s.table.y, s.table.z); p.meal.rotation.y = s.h; this.scene.add(p.meal); } p.wait = 40 + (p.tag % 60); p.after = () => this.goOut(p); }
  rise(p) { const s = p.seat; if (!s) return; s.by = null; p.seat = null; p.face = undefined; p.eats = false; p.low = 0.55; if (p.meal) { this.scene.remove(p.meal); p.meal.userData.dispose(); p.meal = null; } const c = this.stand(s); p.x = c.x; p.z = c.z; }
  goOut(p) { this.rise(p); if (this.v.jail) { const s = Math.random() < 0.6 && this.freeSeat(); if (!s) return this.browse(p); s.by = p; const c = this.stand(s); return p.go(this.floor.path(p.x, p.z, c.x, c.z), () => this.sitDown(p, s, false)); } const e = this.R.exit; p.go(this.floor.path(p.x, p.z, e.x, e.z), () => { this.people = this.people.filter((q) => q !== p); }); }
  browse(p) { const l = this.R.roam, [x, z] = l[Math.floor(Math.random() * l.length)]; p.role = 'guest'; p.go(this.floor.path(p.x, p.z, x + Math.random() * 0.8 - 0.4, z + Math.random() * 0.8 - 0.4), () => { p.face = p.h + (Math.random() < 0.5 ? 1 : -1) * 1.57; p.wait = 3 + Math.random() * 7; p.after = () => { p.face = undefined; if (Math.random() < 0.2 || this.shut) this.goOut(p); else this.browse(p); }; }); }
  /** Somebody new comes in, orders, and sits down or takes it away. */
  arrive() {
    const e = this.R.exit, p = this.add(Math.floor(Math.random() * 9000) + 100, e.x, e.z, PI), o = this.R.spots.find((s) => s.kind === 'order'), k = this.R.spots.find((s) => s.kind === 'pickup'), seat = () => { const s = Math.random() < 0.75 && this.freeSeat(); if (!s) return this.goOut(p); s.by = p; const c = this.stand(s); p.go(this.floor.path(p.x, p.z, c.x, c.z), () => this.sitDown(p, s, !!o)); }; if (!o) { if (this.R.roam.length && !this.R.waiter) return this.browse(p); return seat(); }
    const wait = (spot, secs, then) => p.go(this.floor.path(p.x, p.z, spot.x, spot.z), () => { p.face = spot.h; p.wait = secs; p.after = () => { p.face = undefined; then(); }; }); if (Math.hypot(this.W.x - o.x, this.W.z - o.z) < 1.4) return seat(); const n = this.people.filter((q) => q.line).length, z = o.z + n * 0.8; if (n > 3 || this.floor.hit(o.x, z, 0.3, 0)) return seat(); p.line = true; wait({ x: o.x, z, h: o.h }, 4 + n * 3 + Math.random() * 3, () => { p.line = false; if (k) wait(k, 4, seat); else seat(); });
  }
  /** Standing people are solid, so nobody walks through the cook. */
  crowd(x, z, r) { for (const p of this.people) { if (p.path || p.seat) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < r + 0.2 && d > 1e-4) return [dx / d, dz / d, r + 0.2 - d]; } return null; }
  /** Where to stand up from a seat. */
  stand(s) { const F = this.floor; for (const r of [0.45, 0.7, 1]) for (const a of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, PI]) { const x = s.x + Math.sin(s.h + a) * r, z = s.z + Math.cos(s.h + a) * r; if (!F.hit(x, z, 0.33, 0)) return { x, z }; } const c = F.free(s.x, s.z), S = 0.25; return c ? { x: (c[0] + 0.5) * S - this.R.W / 2, z: -(c[1] + 0.5) * S } : { x: this.R.exit.x, z: this.R.exit.z }; }

  // ---------------------------------------------------------- what E does
  /** The thing in reach: { text, sub, run }. */
  offer() {
    const W = this.W, C = this.camp, c = C.c, v = this.v, R = this.R, m = this.mine; if (this.busy) return null; if (this.lie) return { text: 'Get up', run: () => this.getUp() };
    if (this.seat) { const s = this.seat.s; if (m?.stage === 'table') return m.t > 0 ? { text: 'Get up', sub: 'You can take your time', run: () => this.getUp() } : { text: 'Eat', sub: listed(m.items), run: () => { m.t = 0.001; } }; if (this.order1 && this.order1.stage === 'making' && R.waiter) return { text: 'Get up', sub: 'Your food is on its way', run: () => this.getUp() }; if (v.food && R.waiter && s.table && !this.shut) return { text: 'Look at the menu', sub: `${v.name}. Press F to get up`, run: () => this.order(v.name, (l) => this.ordered(l), (n) => { this.tab = Math.round(((this.tab || 0) + n) * 100) / 100; }) }; return { text: 'Get up', run: () => this.getUp() }; }
    const near = (x, z, r = REACH) => Math.hypot(W.x - x, W.z - z) < r, e = R.exit; if (near(e.x, e.z, 1.15)) return v.jail ? v.jail.gate() : v.back ? { text: 'Go back to the lobby', sub: v.back.name, run: () => this.lobby() } : { text: 'Go outside', sub: m ? 'You can eat on the way' : v.home ? 'Your apartment' : v.name, run: () => (this.tab ? C.crime.bill(v, this.tab) : this.leave()) };
    if (this.order1?.stage === 'ready' && near(this.order1.x, this.order1.z, 1.6)) return { text: 'Take your food', sub: listed(this.order1.items), run: () => this.take() };
    let best = null, bd = REACH; for (const s of R.spots) { const d = Math.hypot(W.x - s.x, W.z - s.z), o = d < bd && !s.hide && this.at(s, c); if (o) { bd = d; best = o; } } if (best && !(m && bd > 0.6)) return best;
    let q = null, qd = m ? 1.25 : 0.95; for (const s of this.seats) { const d = Math.hypot(W.x - s.x, W.z - s.z); if (!s.by && d < qd && (!m || s.table)) { qd = d; q = s; } } if (q) return { text: 'Sit down', sub: m ? `With your ${m.items[0].name.toLowerCase()}` : v.food && R.waiter && q.table ? 'And look at the menu' : '', run: () => this.sit(q) }; if (best) return best;
    let who = null, wd = 1.5; for (const p of this.people) { const d = Math.hypot(W.x - p.x, W.z - p.z); if (d < wd && !p.path) { wd = d; who = p; } } this.you.near = who; return who ? { text: 'Talk', quiet: true, run: () => this.talk(who) } : null;
  }
  at(s, c) {
    const C = this.camp, v = this.v, shut = this.shut, name = v.name; if (v.jail) return v.jail.at(s); switch (s.kind) {
      case 'order': return !v.food || this.mine || this.order1 ? null : shut ? { text: 'The kitchen is closed', run: () => {} } : { text: 'Order at the counter', sub: `${menuFor(name).title}. You have ${C.money(c.cash)}`, run: () => this.order(name, (l) => this.ordered(l)) };
      case 'work': { const f = this.together?.at(v); if (f && !v.back) return this.together.prompt(f); } return !v.jobs.length ? null : shut && !v.jobs.some((j) => C.expects(j)) ? { text: 'Nobody is here to ask about work', run: () => {} } : v.jobs.length > 1 ? { text: 'Ask about work', sub: v.jobs.map((j) => j.role).join(', '), run: () => C.askWork(v) } : C.jobLine(v.jobs[0], v.place);
      case 'bed': { const b = v.bed || { id: 'sofa', name, energy: 70, cost: 0 }; return { text: s.text || 'Lie down', sub: v.home ? timeText(C.life.minute) : b.energy < 100 ? 'Free, but not as good as a bed' : '', run: () => this.lieDown(s, b) }; }
      case 'wash': return v.wash || v.home || v.back ? { text: 'Take a shower', sub: v.home || v.back ? '' : 'Free for students', run: () => C.shower() } : null;
      case 'desk': return v.desk ? { text: 'Practice an interview', sub: 'Cascadia careers desk, free', run: () => C.hiring.practice() } : null; case 'vend': return this.mine ? null : { text: 'Use the vending machine', sub: 'Snacks and drinks', run: () => this.order('Vending machine', (l) => this.hand(l)) }; case 'cook': return this.mine ? null : { text: 'Cook something', sub: 'From what is in the fridge', run: () => this.order('Your kitchen', (l) => this.hand(l)) };
      case 'checkin': return v.bed?.hotel ? C.hotel(v) : null; case 'dress': return { text: 'Change clothes', run: () => C.wardrobe() }; case 'browse': { if (shut || this.mine || !['market', 'shop', 'store'].includes(v.type) || v.food && v.type !== 'market') return null; const buy = { text: 'Buy a snack', note: 'Snacks and drinks', run: () => this.order('Vending machine', (l) => this.hand(l)) }; return { text: 'Look at the shelves', sub: name, run: () => C.sheet.open({ title: name, sub: 'At the shelves', rows: [...(v.type === 'market' && !v.food ? [buy] : []), { text: 'Slip something into your jacket', note: C.wanted ? '' : 'Somebody is at the till, and there are cameras', off: C.wanted ? 'Police are looking for you' : '', run: () => C.crime.lift(v) }, C.crime.prowl.row(v)], close: 'Leave it' }) }; } default: return null; } }
  prompt() { const o = (this.now1 = this.offer()); return o ? { key: 'E', text: o.text, sub: o.sub || '' } : null; }
  use() { const o = this.offer(); o?.run(); return !!o; }
  /** F: stand up. */
  up() { if (this.seat || this.lie) this.getUp(); }
  talk(p) { if (this.v.jail) return this.v.jail.talk(p); const l = SAY[p.role === 'guest' ? (p.shops ? 'shop' : 'guest') : p.role] || SAY.desk; p.said = (p.said ?? p.tag) + 1; this.toast(this.shut ? 'We are closing up' : l[p.said % l.length]); }

  // ---------------------------------------------------------- eating
  /** Paid. At a counter it is called out; at a table somebody brings it. */
  ordered(items) { const k = this.R.spots.find((s) => s.kind === 'pickup'), s = this.seat?.s; this.order1 = { items, stage: 'making', t: 4 + items.length * 1.6, x: k?.x ?? this.W.x, z: k?.z ?? this.W.z, on: k?.on, table: this.R.waiter && s ? s : null }; this.toast(this.order1.table ? 'They will bring it to your table' : `${items.length > 1 ? 'They are' : 'It is'} being made. Wait at the counter`); }
  /** Straight into the hand, as from a machine. */
  hand(items) { this.order1 = { items, stage: 'ready' }; this.take(); }
  cooking(dt) {
    const o = this.order1; if (!o || o.stage !== 'making' || (o.t -= dt) > 0) return; if (o.table) { if (o.brought) return; o.brought = true; const [x, z] = this.R.kitchen || [this.R.exit.x, this.R.exit.z], w = this.add(this.R.seed % 7001 + 55, x, z, 0, { role: 'host' }).uniform(STYLE[this.R.type].back); w.tray = meal(o.items.map((i) => i.name)); this.scene.add(w.tray); const c = this.stand(o.table), back = () => w.go(this.floor.path(w.x, w.z, x, z), () => { this.people = this.people.filter((q) => q !== w); }); w.pace = 1.35; w.go(this.floor.path(x, z, c.x, c.z), () => { this.scene.remove(w.tray); w.tray.userData.dispose(); w.tray = null; if (this.order1 !== o) return back(); this.order1 = null; const s = this.seat?.s === o.table ? o.table : null; this.mine = { items: o.items, g: meal(o.items.map((i) => i.name)), stage: 'hand', t: 0 }; if (s) this.setDown(s); else this.carry(); this.sound.bell?.(0.25); w.face = o.table.h + PI; w.wait = 1; w.after = back; }); return; }
    o.stage = 'ready'; o.g = meal(o.items.map((i) => i.name)); const [x, z, y] = o.on || [o.x, o.z, 1.06]; o.g.position.set(x, y, z); this.scene.add(o.g); this.sound.bell?.(0.6); this.toast('Your order is ready');
  }
  take() { const o = this.order1; this.order1 = null; if (o.g) this.scene.remove(o.g); this.mine = { items: o.items, g: o.g || meal(o.items.map((i) => i.name)), stage: 'hand', t: 0 }; this.carry(); if (this.seat?.s.table) this.setDown(this.seat.s); else this.toast('Find a table, or eat on the way out'); }
  carry() { const g = this.mine.g; g.position.set(0, 1.06, 0.42); g.rotation.set(0, 0, 0); this.player.figure.root.add(g); this.mine.stage = 'hand'; }
  setDown(s) { const m = this.mine, g = m.g; g.position.set(s.table.x, s.table.y, s.table.z); g.rotation.set(0, s.h, 0); this.scene.add(g); m.stage = 'table'; }
  eating(dt) { const m = this.mine; if (m?.stage !== 'table' || !(m.t > 0)) return; m.t += dt; const D = m.g.userData.dishes, each = clamp(9 / D.length, 1.9, 3.4), k = Math.floor(m.t / each); D.forEach((d, i) => { const left = clamp(1 - (m.t - i * each) / each, 0, 1); d.scale.set(1, Math.max(0.12, left), 1).multiplyScalar(i < k ? 0.001 : 0.72 + 0.28 * left); }); if (m.t > each * D.length) this.finish(); }
  /** The food is eaten, at the table or on the way. */
  finish(walking = false) { const m = this.mine; if (!m) return; this.drop(); this.camp.ate(m.items, walking); }
  drop() { const m = this.mine; for (const g of [m?.g, this.order1?.g]) if (g) { g.removeFromParent(); g.userData.dispose(); } this.mine = null; }

  // ---------------------------------------------------------- sitting and lying
  sit(s) { this.seat = { s, k: 0, x: this.W.x, z: this.W.z, h: this.W.h }; this.W.stop(); if (this.mine && s.table) this.setDown(s); this.cams.rest = 3; }
  getUp() { if (this.lie) { const s = this.lie; this.lie = null; this.W.place(s.x, s.z, s.h + PI, 0); this.cams.reset(this.W, false); return; } const q = this.seat; if (!q) return; if (this.mine?.stage === 'table') { if (this.mine.t > 0) this.finish(); else this.carry(); } this.seat = null; const c = this.stand(q.s); this.W.place(c.x, c.z, q.s.h, 0); }
  lieDown(s, bed) { this.lie = s; this.W.place(s.x, s.z, s.h, 0); this.pose(0.02, null); this.draw(0.016); this.camp.bed(bed); }
  /** Into a room of the hotel, and back down. */
  upstairs(v) { this.cut(() => { this.lobbyOf = v; this.show({ name: v.name, type: 'room', plan: planOf(`${v.name} room`, 'room', 60, 0), hours: [0, 24], jobs: [], back: v, bed: { ...v.bed, name: `${v.name}, your room`, cost: 0, hotel: false } }); }); }
  lobby() { this.cut(() => { const v = this.v.back, s = v.plan.spots.find((q) => q.kind === 'checkin'); this.show(v, { x: s.x, z: s.z, h: 0 }); }); }

  // ---------------------------------------------------------- every frame
  /** Where the room stands in the city: its door, or its window for a room upstairs, lies on the doorstep. The way out of the wall is the way out of the glass. */
  look() { const d = this.door; if (!d) return; const b = this.R.view === 'b', up = this.v.back ? 9 : 0; (this.spot ||= new THREE.Matrix4()).makeRotationY(d.h + (b ? PI : 0)).setPosition(d.x, d.y + up, d.z).multiply(MOVE.makeTranslation(b ? 0 : -this.R.door, 0, b ? this.R.D : 0)); this.wall = b ? -this.R.D : 0; this.seen = null; }
  /**
   * The city outside, from where the player's own camera would stand in it, drawn behind the room. So it fills every window
   * at any angle and moves as it should when you walk up to the glass. Nothing on this side of the wall is drawn.
   */
  street(dt) {
    this.owed = (this.owed || 0) + dt; const c = this.cam, e = this.eye, S = this.scene, q = this.S.quality, k = { low: 0.4, medium: 0.55, high: 0.8 }[q] || 1; if (!this.door) return; c.updateMatrixWorld(); VIEW.setFromProjectionMatrix(MOVE.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth); if (!this.room.userData.street.some((b) => VIEW.intersectsBox(b))) { S.background = this.dark; return; } S.background = this.view.texture;
    const size = this.renderer.getDrawingBufferSize(SIZE), w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k)); this.view.setSize(w, h); e.fov = c.fov; e.aspect = c.aspect; e.near = c.near; e.far = c.far; e._reversedDepth = c.reversedDepth; e.matrixWorld.multiplyMatrices(this.spot, c.matrixWorld).decompose(e.position, e.quaternion, e.scale); e.updateMatrixWorld(); e.projectionMatrix.copy(c.projectionMatrix);
    // the near side of the picture is laid along the wall: the depth row of the projection becomes the distance from it
    const out = this.R.view === 'b' ? -1 : 1, away = Math.max(0.05, (this.wall - c.position.z) * out), n = FACE.set(0, 0, out).transformDirection(c.matrixWorldInverse), p = e.projectionMatrix.elements, tx = 1 / p[0], ty = 1 / p[5]; let m = 0.01; for (const a of [-1, 1]) for (const b of [-1, 1]) m = Math.max(m, n.x * (a + p[8]) * tx + n.y * (b + p[9]) * ty - n.z); const f = 1 / m; if (c.reversedDepth) { p[2] = -f * n.x; p[6] = -f * n.y; p[10] = -1 - f * n.z; p[14] = f * away; } else { p[2] = 2 * f * n.x; p[6] = 2 * f * n.y; p[10] = 1 + 2 * f * n.z; p[14] = -2 * f * away; } e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const a = this.renderer.shadowMap.autoUpdate; this.renderer.shadowMap.autoUpdate = false; this.city(Math.min(0.1, this.owed), this.view, e); this.owed = 0; this.renderer.shadowMap.autoUpdate = a;
  }
  /** Lamps at the strength of the hour: daylight fades from the windows, and a closed place is half dark. */
  light() { const n = this.now(), day = 1 - n.night, warm = STYLE[this.R.type].warm, shut = this.shut && !['room', 'home', 'hotel'].includes(this.R.type) ? 0.35 : 1, dim = this.R.type === 'bar' ? 0.72 : 1; this.hemi.color.set(warm ? '#ffe9cb' : '#f6f8fa'); this.hemi.groundColor.set(warm ? '#8a6f52' : '#8d8a83'); this.hemi.intensity = 1.35 * shut * dim; this.lamp.color.set(warm ? '#ffe0b0' : '#fff8ec'); this.lamp.intensity = 1.7 * shut * dim; this.day.intensity = 1.1 * day; this.day.color.set(n.hor); this.scene.environmentIntensity = 0.34 * shut * dim; this.scene.backgroundIntensity = clamp(n.exp * 1.15, 0.4, 1.8); }
  pose(dt, stride) {
    const F = this.player.figure, r = F.root, W = this.W, q = this.seat; r.visible = true; this.k = (this.k || 0) + dt; if (this.lie) { const [x, z, h, y] = this.lie.lie; F.pose(dt, { speed: 0, air: false, over: (P) => { P[9] = 0; P[12] = P[16] = 0.1; } }); r.rotation.set(-PI / 2, h, 0); const c = 0.86; r.position.set(x + Math.sin(h) * c, y + 0.13, z + Math.cos(h) * c); return; }
    r.rotation.x = 0; const m = this.mine; if (q) { q.k = Math.min(1, q.k + dt * 2.6); const e = q.k * q.k * (3 - 2 * q.k), s = q.s, eats = m?.stage === 'table' && m.t > 0, b = eats ? Math.max(0, Math.sin(m.t * 2.9)) ** 2 : 0, over = m?.stage === 'table' ? (P) => { P[6] += 0.16 + b * 0.05; P[9] += 0.1; P[12] = 0.62; P[15] = 0.95; P[16] = 0.7 + b * 0.55; P[19] = 1.0 + b * 1.15; P[17] = 0.02; } : null; F.pose(dt, { speed: q.k < 0.7 ? 0.6 : 0, air: false, sit: q.k > 0.35 ? 1 : 0, low: s.y + 0.09, over }); W.x = q.x + (s.x - q.x) * e; W.z = q.z + (s.z - q.z) * e; W.h = q.h + wrap(s.h - q.h) * e; r.position.set(W.x, 0, W.z); r.rotation.y = W.h; return; }
    if (stride) W.step(dt, stride); F.pose(dt, { speed: W.speed, air: W.air, landed: W.landed, over: m ? HOLD : null }); r.position.set(W.x, W.y, W.z); r.rotation.y = W.h;
  }
  /** live: the player is in control; otherwise the menu is open over the room. */
  frame(dt, live, stride, dragging) {
    const W = this.W, minute = this.camp.life.minute; this.t += dt; if (live) { if ((this.seat || this.lie) && !this.busy && Math.hypot(stride.mx, stride.mz) > 0.5 && (this.moved1 = (this.moved1 || 0) + dt) > 0.25) this.getUp(); else if (!(Math.hypot(stride.mx, stride.mz) > 0.5)) this.moved1 = 0; this.cooking(dt); this.eating(dt); if ((this.next -= dt) < 0) { this.next = 7 + Math.random() * 12; const n = this.people.filter((p) => p.role === 'guest').length; if (n < this.wanted + 1 && this.wanted) this.arrive(); this.light(); } if (this.shut !== this.wasShut) { this.wasShut = this.shut; if (this.shut) this.closing(); this.light(); } }
    this.pose(dt, live && !this.busy ? stride : null); if (this.on) for (const m of this.marks) m.visible = !this.shut || this.v.home || !!this.v.back || this.v.type === 'hotel'; this.you.x = W.x; this.you.z = W.z; if (this.on) for (const p of [...this.people]) p.update(dt, this.you); if (live) { const s = this.seat || this.lie; this.cams.walk(dt, s && this.lie ? { ...this.eyeOf() } : W, W.speed > 0.5, dragging); } else this.cams.orbitMenu(dt, W, 2.7); const close = live && !this.lie && (this.cams.foot === 1 || this.cams.dist < 0.7); this.player.figure.root.visible = !close; this.together?.draw(dt); this.street(dt); this.draw(dt); const left = closesIn(this.v.hours, minute); if (live && left < 30 && left > 0 && this.warned !== this.v.name) { this.warned = this.v.name; this.toast(`${this.v.name} closes in half an hour`); }
  }
  /** Beside the bed, looking down at the sleeper. */
  eyeOf() { const [x, z] = this.lie.lie; return { x, z, y: -0.35, h: this.lie.h, speed: 0, wade: 0 }; }
  closing() { for (const p of this.people) { if (p.role === 'guest') { if (!p.path) this.goOut(p); } } for (const p of this.people.filter((q) => q.role !== 'guest' && this.v.type !== 'hotel')) { p.wait = 6 + Math.random() * 14; p.after = () => { p.seat = null; p.face = undefined; const c = this.stand(p.home || p); p.x = c.x; p.z = c.z; p.role = 'guest'; this.goOut(p); }; } this.toast(`${this.v.name} is closing. The doors lock from the outside`); }
  draw() { const X = this.puppets, q = this.box; for (const p of this.people) { turns(p.P, p.q); X.add(spread(p.q, [p.P[0], p.P[1], p.P[2]], p, q), p.wear); if (p.tray) { p.tray.position.set(p.x + Math.sin(p.h) * 0.42, 1.06, p.z + Math.cos(p.h) * 0.42); p.tray.rotation.y = p.h; } } X.flush(); const r = this.renderer, e = r.toneMappingExposure; r.toneMappingExposure = 0.92; r.render(this.scene, this.cam); r.toneMappingExposure = e; }
}
