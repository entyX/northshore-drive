/**
 * Careers in the campaign: Bothell Police, from officer to chief, and Secret Service assignments once you carry a badge.
 * Each shift or assignment is a short job with a place to be, shown by the gold marker, and it pays by rank. The police
 * exam and the procedures are simplified for the game and are not legal advice.
 */
import * as THREE from 'three';
import { onPath } from '../arrive.js';
import { terrain } from '../data.js';
import { anyLook } from '../looks.js';
import { FLEET } from '../police.js';
import { convictions } from '../crime/court.js';
import { COP_RANKS, SS_RANKS, rankFor, EXAM, PASS } from './rules.js';

const hyp = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const STATION = [-1033, -132], UNIFORM = { top: 6, legs: 3, shoes: 3, hat: 1, bag: 0, glasses: 0, suit: { topColour: '#1d2b45', legsColour: '#1d2b45', shoesColour: '#111214' } };
const HOSTILE = { top: 5, legs: 1, shoes: 2, hat: 0, bag: 0, glasses: 3, suit: { topColour: '#2a2a2a', legsColour: '#1c1c1c' } };

export class Careers {
  constructor(L) { this.L = L; this.job = null; this.npcs = []; this.shift = null; }
  get C() { return this.L.C; }
  get on() { return this.C.save.mode === 'campaign'; }
  get cop() { return this.L.data.cop; }
  get ss() { return this.L.data.ss; }
  /** The recruiter at the station and Agent Reyes at the wall, once the map is there. */
  place() {
    if (this.placed || !this.L.wall) return; this.placed = true; const { w, ground: g, roads } = this.C, p = onPath(w, g, roads, STATION[0], STATION[1]), x = p.x + Math.cos(p.h) * 2.5, z = p.z - Math.sin(p.h) * 2.5;
    this.sgt = this.L.npc({ ...anyLook(31), ...UNIFORM }, x, g.height(x, z, terrain(w, x, z) + 2), z, Math.atan2(p.x - x, p.z - z), 'Sgt. Okafor', '#8fb4ff'); this.sgt.hidden = true;
    const W = this.L.wall, rx = W.x + Math.cos(W.h) * 2.2, rz = W.z - Math.sin(W.h) * 2.2; this.reyes = this.L.npc({ ...anyLook(5), top: 7, legs: 3, shoes: 3, glasses: 3, hat: 0, bag: 0, suit: { topColour: '#101216', legsColour: '#101216' } }, rx, g.height(rx, rz, terrain(w, rx, rz) + 2), rz, W.h, 'Agent Reyes'); this.reyes.hidden = true;
  }
  near(o, r) { return this.L.near(o, r); }
  body() { return this.C.player.body; }
  /** A point on a path about d metres from (x, z) in a random direction, inside the map. */
  spot(x, z, d) { const { w, ground: g, roads } = this.C, b = w.bounds; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, tx = clamp(x + Math.sin(a) * d, b[0] + 200, b[2] - 200), tz = clamp(z + Math.cos(a) * d, b[1] + 200, b[3] - 200), p = onPath(w, g, roads, tx, tz); if (p && hyp(p.x - x, p.z - z) > d * 0.5) return { x: p.x, z: p.z, h: p.h, y: g.height(p.x, p.z, terrain(w, p.x, p.z) + 2) }; } return null; }
  person(look, at, name, tint) { const n = this.L.npc(look, at.x, at.y, at.z, at.h || 0, name, tint); n.speed = 0; this.npcs.push(n); return n; }
  forget(n) { if (!n) return; this.npcs = this.npcs.filter((q) => q !== n); this.L.drop(n); }

  prompt() {
    if (!this.on) return null;
    if (this.sgt && this.near(this.sgt, 3)) { if (this.cop.rank < 0) return { key: 'E', text: 'Apply to Bothell Police', sub: 'Pass the academy exam to join' }; if (this.shift) return { key: 'E', text: 'End your shift', sub: `${this.shift.done} calls answered` }; return { key: 'E', text: 'Start a patrol shift', sub: `${COP_RANKS[this.cop.rank].name} · ${this.cop.xp} points` }; }
    if (this.reyes && this.L.data.agent >= 2 && this.near(this.reyes, 3)) return this.job?.ss ? { key: 'E', text: 'Give up the assignment', sub: this.job.title } : { key: 'E', text: 'Take an assignment', sub: `${SS_RANKS[this.ss.rank].name} · ${this.ss.xp} points` };
    const j = this.job; if (j?.kind === 'suspect' && j.n && !j.caught && this.near(j.n, 1.9)) return { key: 'E', text: 'Arrest', sub: 'Cuff the suspect' };
    if (j?.kind === 'guard') { const h = j.foes.find((q) => !q.down && this.near(q, 1.9)); if (h) return { key: 'E', text: 'Take them down', sub: 'Before they reach the VIP' }; }
    return null;
  }
  down() {
    if (!this.on) return false;
    if (this.sgt && this.near(this.sgt, 3)) { if (this.cop.rank < 0) this.apply(); else if (this.shift) this.endShift(); else this.startShift(); return true; }
    if (this.reyes && this.L.data.agent >= 2 && this.near(this.reyes, 3)) { if (this.job?.ss) { this.fail('You gave the assignment back'); } else this.assign(); return true; }
    const j = this.job; if (j?.kind === 'suspect' && j.n && !j.caught && this.near(j.n, 1.9)) { j.caught = true; j.n.speed = 0; j.n.act = { name: 'cower', t: 0 }; this.C.sound.bell?.(0.3); this.L.line('<b>Suspect in cuffs.</b> Good arrest.', 3); setTimeout(() => this.success(), 1500); return true; }
    if (j?.kind === 'guard') { const h = j.foes.find((q) => !q.down && this.near(q, 1.9)); if (h) { this.takeDown(h); return true; } }
    return false;
  }

  // ---------------------------------------------------------------- Bothell Police
  apply() {
    const c = this.C.save.slot.career; if (convictions(c.record || []).length) { this.L.lines([['Sgt. Okafor', 'With convictions on your record we cannot take you. Get them cleared at the court first.']]); return; }
    if (this.C.chase?.law.stars) { this.L.lines([['Sgt. Okafor', 'Come back when every officer in town is not looking for you.']]); return; }
    const qs = EXAM.slice().sort(() => Math.random() - 0.5).slice(0, 6); let i = 0, right = 0;
    const ask = () => { const q = qs[i]; this.L.open(`<h2>Academy exam: ${i + 1} of ${qs.length}</h2><p>${q.q}</p>${q.a.map((t, k) => `<p><button data-k="${k}">${t}</button></p>`).join('')}<p><small>Simplified for the game. Not legal advice.</small></p>`, (p) => { p.onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; if (+b.dataset.k === q.right) right++; i++; if (i < qs.length) ask(); else done(); }; }); };
    const done = () => { const pass = right >= PASS; this.L.open(`<h2>${pass ? 'You passed' : 'Not this time'}</h2><p>${right} of ${qs.length} right. ${pass ? 'Welcome to Bothell Police, Officer. Talk to Sgt. Okafor to start a shift.' : `You need ${PASS}. You can sit it again whenever you like.`}</p><p><button data-x>OK</button></p>`, (p) => { p.onclick = (e) => { if (e.target.closest('button[data-x]')) this.L.shut(); }; }); if (pass) { this.cop.rank = 0; this.cop.xp = 0; this.L.keep(); this.C.toast('Hired: Officer, Bothell Police'); } };
    ask();
  }
  startShift() {
    const P = this.C.player; if (this.job) { this.C.toast('Finish what you are doing first'); return; } this.shift = { done: 0, calls: 3 }; this.uniform(true);
    const at = this.spot(this.sgt.x, this.sgt.z, 18) || { x: this.sgt.x + 6, z: this.sgt.z, h: 0, y: P.body.y }, spec = FLEET[0], v = this.C.addCar({ ...spec, siren: spec.siren || 'police' }, spec.coat || '#16181b', at); v.keepsake = true; v.duty = true; this.car = v;
    this.L.lines([['Sgt. Okafor', `${COP_RANKS[this.cop.rank].name}, your car is outside. Three calls tonight. U is the siren.`]], 5); setTimeout(() => this.nextCall(), 2500);
  }
  endShift(early) {
    const s = this.shift; if (!s) return; this.shift = null; this.clearJob(); this.uniform(false); const bonus = early ? 0 : COP_RANKS[this.cop.rank].pay; if (bonus) { this.L.pay(bonus); this.C.toast(`Shift over: $${bonus} for the shift`); } else this.C.toast('Shift over'); this.L.keep();
  }
  nextCall() {
    if (!this.shift || this.job) return; const s = this.shift; if (s.done >= s.calls) { this.L.line('<b>That is the shift.</b> Back to the station and see Sgt. Okafor.', 6); this.job = { kind: 'back', title: 'Back to the station', at: () => [this.sgt.x, this.sgt.y + 1, this.sgt.z] }; return; }
    const b = this.body(), kinds = ['respond', 'suspect', 'stop'], kind = kinds[(s.done + Math.floor(Math.random() * 3)) % 3];
    if (kind === 'stop') { const list = (this.C.traffic?.list || []).filter((c) => hyp(c.x - b.x, c.z - b.z) < 500 && hyp(c.x - b.x, c.z - b.z) > 60); const car = list[Math.floor(Math.random() * list.length)]; if (car) { this.job = { kind, title: 'Traffic stop', car, hold: 0, t: 0 }; this.radio('Speeding vehicle, marked on your screen. Get behind it and stay with it.'); return; } }
    if (kind === 'suspect') { const at = this.spot(b.x, b.z, 260); if (at) { const n = this.person({ ...anyLook(70 + s.done), hat: 0, bag: 1 }, at, 'Suspect', '#ff7a6a'); this.job = { kind, title: 'Robbery suspect', n, t: 0, run: false }; this.radio('Robbery just now. The suspect is on foot. Catch them and press E to arrest.'); return; } }
    const at = this.spot(b.x, b.z, 420) || this.spot(b.x, b.z, 200); if (!at) { this.success(); return; } const d = hyp(at.x - b.x, at.z - b.z); this.job = { kind: 'respond', title: 'Emergency call', to: at, t: Math.round(d / 11 + 25) }; this.radio(`Officer needs help. Get there in ${this.job.t} seconds.`);
  }
  radio(t) { this.C.chase?.sign?.(t, 'Bothell Police dispatch', 6); this.L.line(`<b>Dispatch:</b> ${t}`, 6); this.C.sound.bell?.(0.2); }
  uniform(on) { const F = this.C.player.figure; if (this.L.mighty) return; F.dress(on ? { ...(this.C.save.slot.look || {}), ...UNIFORM } : this.C.save.slot.look); }
  rankUp(track, ranks, who) { const r = rankFor(ranks, track.xp); if (r > track.rank) { track.rank = r; this.C.toast(`Promoted: ${ranks[r].name}`); this.L.lines([[who, `Congratulations. From today you are ${ranks[r].name}. ${ranks[r].note}`]], 6); this.C.sound.bell?.(1); } }
  success() {
    const j = this.job; if (!j) return; this.clearJob();
    if (j.ss) { const R = SS_RANKS[this.ss.rank], pay = Math.round(R.pay * (j.mult || 1)); this.ss.xp += j.xp; this.L.pay(pay); this.C.toast(`Assignment done: $${pay.toLocaleString('en-US')}`); this.rankUp(this.ss, SS_RANKS, 'Agent Reyes'); this.L.keep(); return; }
    if (this.shift) { const R = COP_RANKS[this.cop.rank]; this.shift.done++; this.cop.xp += j.xp || 60; this.L.pay(Math.round(R.pay * 0.4)); this.C.toast(`Call cleared: $${Math.round(R.pay * 0.4)}`); this.rankUp(this.cop, COP_RANKS, 'Sgt. Okafor'); this.L.keep(); setTimeout(() => this.nextCall(), 3000); }
  }
  fail(why) { const j = this.job; if (!j) return; this.clearJob(); this.C.toast(why); this.L.line(`<b>${why}</b>`, 4); if (this.shift && !j.ss) { this.shift.done++; setTimeout(() => this.nextCall(), 3500); } }
  clearJob() { const j = this.job; this.job = null; if (!j) return; for (const n of [j.n, j.vip, ...(j.foes || []), j.mark]) if (n?.F) this.forget(n); if (j.case) j.case.removeFromParent(); }

  // ---------------------------------------------------------------- the Secret Service
  assign() {
    if (this.job) { this.C.toast('Finish what you are doing first'); return; } const b = this.body(), kinds = ['guard', 'drop', 'tail'], kind = kinds[Math.floor(Math.random() * 3)];
    if (kind === 'guard') { const at = this.spot(b.x, b.z, 300); if (at) { const vip = this.person({ ...anyLook(90), top: 7, legs: 3, shoes: 3, hat: 0, bag: 0, glasses: 0 }, at, 'VIP', '#9fe0ff'); this.job = { ss: true, kind, title: 'Protect the VIP', xp: 140, vip, at: at, foes: [], t: 75, spawn: 6, hurt: 0, started: false }; this.L.lines([['Agent Reyes', 'A VIP is giving a speech across town. We have word of an attack. Get there and keep them alive for a minute.']], 6); return; } }
    if (kind === 'drop') { const a = this.spot(b.x, b.z, 280), c = a && this.spot(a.x, a.z, 450); if (a && c) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: '#2a2016', roughness: 0.6, emissive: '#3a2a00' })); m.position.set(a.x, a.y + 0.2, a.z); this.C.scene.add(m); this.job = { ss: true, kind, title: 'Dead drop', xp: 110, from: a, to: c, case: m, got: false, t: 0 }; this.L.lines([['Agent Reyes', 'Somebody left a case for us. Pick it up and bring it to the handover point before they notice it is gone.']], 6); return; } }
    const at = this.spot(b.x, b.z, 220); if (!at) { this.C.toast('No assignment right now'); return; } const n = this.person({ ...anyLook(120), hat: 1, bag: 1, glasses: 3 }, at, 'Target', '#ffb86a'); this.job = { ss: true, kind: 'tail', title: 'Surveillance', xp: 160, n, watch: 0, need: 45, blown: 0, go: null };
    this.L.lines([['Agent Reyes', 'Follow the target and see where they go. Stay within 40 metres for 45 seconds, but never let them see you up close.']], 6);
  }
  takeDown(h) { h.down = true; h.speed = 0; h.act = { name: 'flinch', t: 0 }; this.C.sound.smack?.(7, true); this.C.effects.flash(h.x, h.y + 1, h.z, 0.25); h.dt = 0; }
  /** For the hammer and guns: hostiles can be hit like anything else. */
  *targets() { const j = this.job; if (j?.kind !== 'guard') return; for (const h of j.foes) if (!h.down) yield { kind: 'hostile', ref: h, x: h.x, y: h.y + 1, z: h.z, r: 0.55 }; }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this.on) { if (this.shift) this.endShift(true); if (this.job) this.clearJob(); return; } this.place(); const law = this.C.chase?.law;
    if (this.sgt) this.sgt.hidden = false; if (this.reyes) this.reyes.hidden = this.L.data.agent < 2;
    if (this.shift && law?.stars) this.C.chase.forgive(); // on duty you are the police
    const j = this.job; if (!j) return; const b = this.body(), P = this.C.player, d2 = (o) => hyp(o.x - b.x, o.z - b.z);
    if (j.kind === 'back') { if (d2(this.sgt) < 6) { this.job = null; this.L.line('See Sgt. Okafor to end the shift', 3); } return; }
    if (j.kind === 'respond') { j.t -= dt; if (d2(j.to) < (P.driving ? 10 : 5)) { j.xp = 70; this.L.line('<b>On scene.</b> Situation under control.', 3); this.success(); } else if (j.t <= 0) this.fail('Too late: another unit got there first'); return; }
    if (j.kind === 'stop') { const c = j.car; if (!this.C.traffic.list.includes(c)) { this.fail('The car got away'); return; } const d = hyp(c.x - b.x, c.z - b.z); j.hold = d < 14 ? j.hold + dt : Math.max(0, j.hold - dt * 0.5); if (j.hold > 0.1) this.L.line(`Stay with it <b>${'■'.repeat(Math.round(clamp(j.hold / 3, 0, 1) * 8))}${'□'.repeat(8 - Math.round(clamp(j.hold / 3, 0, 1) * 8))}</b>`, 0.4); if (j.hold >= 3) { j.xp = 60; this.L.line('<b>Pulled over.</b> Ticket written.', 3); this.success(); } return; }
    if (j.kind === 'suspect') { const n = j.n; if (j.caught) return; const d = d2(n); if (d < 30) j.run = true; if (j.run) { const a = Math.atan2(n.x - b.x, n.z - b.z), sp = d < 2.5 ? 2.5 : 5.6; this.walk(n, a + Math.sin(this.L.t * 0.7) * 0.6, sp, dt); } if (d > 450) this.fail('The suspect got away'); j.xp = 90; return; }
    if (j.kind === 'drop') { j.t += dt; if (!j.got && d2(j.from) < (P.driving ? 6 : 2.5)) { j.got = true; j.case.visible = false; j.t = 0; j.limit = Math.round(hyp(j.to.x - j.from.x, j.to.z - j.from.z) / 10 + 30); this.L.line(`<b>Got it.</b> Handover point: ${j.limit} seconds.`, 4); } if (j.got) { if (d2(j.to) < (P.driving ? 8 : 3)) this.success(); else if (j.t > j.limit) this.fail('Too slow: the handover was called off'); } else j.case.rotation.y += dt * 2; return; }
    if (j.kind === 'tail') { const n = j.n; if (!j.go || hyp(j.go.x - n.x, j.go.z - n.z) < 3 || (j.stuck || 0) > 2) { j.go = this.spot(n.x, n.z, 90); j.stuck = 0; } if (j.go) { const before = [n.x, n.z]; this.walk(n, Math.atan2(j.go.x - n.x, j.go.z - n.z), 1.5, dt); if (hyp(n.x - before[0], n.z - before[1]) < 0.2 * dt) j.stuck += dt; }
      const d = d2(n), seen = d < 9 && Math.abs(wrap(Math.atan2(b.x - n.x, b.z - n.z) - n.h)) < 1.2; if (seen) j.blown += dt; else j.blown = Math.max(0, j.blown - dt * 0.4); if (d < 40) j.watch += dt; if (j.blown > 1.4) { this.fail('The target spotted you'); return; } if (d > 140) { this.fail('You lost the target'); return; }
      this.L.line(`Watched <b>${Math.floor(j.watch)}</b> of ${j.need} s${j.blown > 0.2 ? ' · <b>they are looking</b>' : d > 40 ? ' · too far' : ''}`, 0.4); if (j.watch >= j.need) this.success(); return; }
    if (j.kind === 'guard') { const v = j.vip; if (!j.started) { if (d2(v) < 35) { j.started = true; this.L.line('<b>Here they come.</b> Stop anyone who runs at the VIP.', 4); } else return; } j.t -= dt; if ((j.spawn -= dt) <= 0 && j.t > 8) { j.spawn = 6 + Math.random() * 4; const a = Math.random() * 6.283, x = v.x + Math.sin(a) * 45, z = v.z + Math.cos(a) * 45, y = this.C.ground.height(x, z, v.y + 20); j.foes.push(this.person({ ...anyLook(200 + j.foes.length), ...HOSTILE }, { x, y, z, h: a + Math.PI }, 'Hostile', '#ff5a5a')); }
      for (const h of j.foes) { if (h.down) { h.dt += dt; if (h.dt > 4 && h.F.root.visible) h.F.root.visible = h.tag.visible = false; continue; } this.walk(h, Math.atan2(v.x - h.x, v.z - h.z), 3.4, dt); if (hyp(h.x - v.x, h.z - v.z) < 1.6) { j.hurt++; this.takeDown(h); this.C.sound.smack?.(6, true); this.L.line(j.hurt >= 2 ? '' : '<b>The VIP was hit!</b> One more and it is over.', 3); if (j.hurt >= 2) { this.fail('The VIP was hurt. Assignment failed'); return; } } }
      this.L.line(`Keep the VIP safe: <b>${Math.max(0, Math.ceil(j.t))} s</b>`, 0.4); if (j.t <= 0) { j.mult = j.hurt ? 0.6 : 1; this.success(); } }
  }
  /** Walks n towards heading a at sp m/s, sliding along anything solid. */
  walk(n, a, sp, dt) { const g = this.C.ground; for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const h = a + o, x = n.x + Math.sin(h) * sp * dt, z = n.z + Math.cos(h) * sp * dt; if (!g.hit(x, z, 0.35, n.y)) { n.x = x; n.z = z; n.y = g.height(x, z, n.y + 1); n.h = h; n.speed = sp; return; } } n.speed = 0; }
  draw(dt) {
    for (const n of [this.sgt, this.reyes, ...this.npcs]) { if (!n) continue; const show = !n.hidden; n.F.root.visible = n.F.root.visible && show || (show && !n.down); n.tag.visible = show && !n.down; if (!show) continue; if (n.act) { n.act.t += dt; if (n.act.t > 1) n.act = n.down ? { name: 'cower', t: 0.5 } : null; } n.F.pose(dt, { speed: n.speed || 0, air: false, act: n.act }); n.F.root.position.set(n.x, n.y - 0.07, n.z); n.F.root.rotation.y = n.h; n.tag.position.set(n.x, n.y + 2.25, n.z); }
  }
  /** The goal and marker for the objective line. */
  goal() {
    const j = this.job; if (!j) return this.shift ? { text: 'On patrol', sub: 'Waiting for the next call', at: null } : null; const at = (o, k = 1) => [o.x, (o.y ?? this.C.ground.height(o.x, o.z, 1e4)) + k, o.z];
    if (j.kind === 'back') return { text: 'Back to the station', sub: 'Sgt. Okafor ends the shift', at: at(this.sgt, 2), tag: 'STATION' };
    if (j.kind === 'respond') return { text: 'Emergency call', sub: `${Math.max(0, Math.ceil(j.t))} s left`, at: at(j.to, 1), tag: 'CALL' };
    if (j.kind === 'stop') return { text: 'Traffic stop', sub: 'Stay close behind the marked car', at: at(j.car, 2), tag: 'STOP THIS CAR' };
    if (j.kind === 'suspect') return { text: 'Catch the suspect', sub: 'Get close and press E', at: at(j.n, 2.4), tag: 'SUSPECT' };
    if (j.kind === 'drop') return j.got ? { text: 'Bring the case to the handover', sub: `${Math.max(0, Math.ceil(j.limit - j.t))} s left`, at: at(j.to, 1), tag: 'HANDOVER' } : { text: 'Pick up the case', sub: 'Walk or drive up to it', at: at(j.from, 0.6), tag: 'CASE' };
    if (j.kind === 'tail') return { text: 'Follow the target', sub: 'Within 40 m, never close in front of them', at: at(j.n, 2.4), tag: 'TARGET' };
    if (j.kind === 'guard') return { text: j.started ? 'Protect the VIP' : 'Get to the VIP', sub: j.started ? 'Stop the hostiles: E up close, or any weapon' : 'Across town', at: at(j.vip, 2.4), tag: 'VIP' };
    return null;
  }
}
