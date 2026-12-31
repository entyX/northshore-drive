/**
 * THE JSN UPDATE, tied to the game: Mjolnir and the incursion, flying, smashing buildings, weapons you buy, BoyTiger's
 * RPG, the wall puzzle and the Secret Service, the agency car, jets and missiles, stealing police vehicles, and JSN's
 * football team at Pop Keeney.
 *
 * Keys on foot: 1 hands (or Mjolnir), 2-6 weapons, left mouse fires or throws, right mouse calls lightning, Y flies,
 * Space and Q climb and drop while flying, 0 shows a Secret Service badge. In the agency car: 1 missile, 2 mine,
 * 3 spikes, 4 smoke.
 */
import * as THREE from 'three';
import { terrain } from '../data.js';
import { onPath, arriveByCar } from '../arrive.js';
import { out as fieldOut, H as FIELD_H, F as FIELD_Y } from '../stadium-plan.js';
import { out as shopOut, within as inShop, crew } from '../bikeshop.js';
import { HEAVY } from '../police.js';
import { TEAMS } from '../arena.js';
import { Character } from '../character.js';
import { restyle } from '../restyle.js';
import { anyLook } from '../looks.js';
import { isBoyTiger, rollIncursion, WEAPONS, SLOTS, weaponFor, scramble, press, solved, cipher, answers, TRYOUT, madeTeam, slotKey, cleanLegend, freshLegend } from './rules.js';
import * as shapes from './shapes.js';
import { Debris, Bolts, Anthem } from './havoc.js';
import { Mirror, globe } from './mirror.js';
import { flyPose, overlay, LEN } from './moves.js';
import { turns } from '../rig.js';
import { Careers } from './careers.js';

const SEE_R = 5, SEE_A = 0.62, STORE = 'northshore-drive.legends', ease = (t) => t * t * (3 - 2 * t), hyp = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), DIR = new THREE.Vector3();
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const AGENCY = { ...HEAVY[0], id: 'agency-suv', name: 'Agency Suburban', maker: 'Chevrolet', model: 'Suburban, armoured', corps: undefined, seats: undefined, coat: '#0b0c0e', police: false, siren: 'police', top: 74, tq: HEAVY[0].tq.map(([r, t]) => [r, Math.round(t * 1.35)]), gadgets: true, source: 'An armoured agency SUV for the game. Every figure is made up.' };

export class Legends {
  /** C: getters for the parts of the game this needs. See main.js. */
  constructor(C) {
    this.C = C; const { scene, events } = C; this.all = this.read(); this.data = freshLegend(); this.slot = '';
    this.debris = new Debris(scene); this.bolts = new Bolts(scene); this.anthem = new Anthem(C.sound); this.planet = new Mirror(scene, C.ground, C.w); this.altRazed = new Set();
    this.hammer = shapes.hammer(); this.kit = shapes.armour(); this.cape = this.kit.cape; this.worn = null; this.guns = {}; this.hand = 'hands'; this.flying = false; this.v = new THREE.Vector3(); this.thrown = null; this.cool = { fire: 0, bolt: 0, gadget: 0, badge: 0, clap: 0, storm: 0, swing: 0 }; this.charging = null; this.anim = null; this.pitch = 0; this.combo = 0; this.since = 9; this.swings = []; this.storm = null; this.reload = 0;
    this.jets = []; this.missiles = []; this.rockets = []; this.traps = []; this.fires = []; this.razed = new Set(); this.five = 0; this.jetT = 0; this.rollT = 0; this.nameT = 0; this.t = 0; this.held = false; this.placed = false; this.assaults = []; this.rift = null; this.planting = null; this.ending = null; this.tryout = null; this.mission = null; this.say = null;
    this.forced = typeof location !== 'undefined' && /incursion/i.test(location.search + location.hash);
    this.dom(); this.wrapLaw(); this.mouse(); this.careers = new Careers(this);
    events.on('start', () => this.load()); events.on('mode', () => this.load()); events.on('step', ({ dt }) => this.update(dt));
    events.on('state', ({ to }) => { if (to !== 'walking') this.land(true); }); events.on('teleport', () => { if (!this.moving) this.land(true); });
    this.load();
  }

  // ---------------------------------------------------------------- keeping
  read() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
  keep() { this.all[this.slot] = this.data; try { localStorage.setItem(STORE, JSON.stringify(this.all)); } catch { /* storage blocked */ } }
  load() { const { save } = this.C; this.slot = slotKey(save.mode, save.file); this.data = cleanLegend(this.all[this.slot]); this.tiger = false; this.checkName(true); this.dress(); }
  get mighty() { return !!this.data.mighty; }
  /** BoyTiger, by the name in Friends, or in the campaign the name of the file. */
  checkName(quiet) {
    const { S, save } = this.C, t = isBoyTiger(S?.name, save.mode === 'campaign' ? save.file?.name : ''); if (t === this.tiger) return; this.tiger = t;
    if (t) { const fresh = !this.data.mighty; this.data.mighty = true; this.data.guns.rpg ||= { ammo: 0, mag: 1 }; this.keep(); this.dress(); if (!quiet || fresh) this.C.toast('BoyTiger: Mjolnir and the endless RPG are yours. Y flies, 6 is the RPG'); }
  }

  // ---------------------------------------------------------------- the screen
  dom() {
    const st = document.createElement('style'); st.textContent = `
#legends{position:fixed;inset:0;pointer-events:none;z-index:6;font-family:Overpass,sans-serif;color:#fff}
#legends .x{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;display:none}
#legends .x:before,#legends .x:after{content:'';position:absolute;background:#fff;box-shadow:0 0 3px #000}
#legends .x:before{left:10px;top:0;width:2px;height:22px}#legends .x:after{top:10px;left:0;height:2px;width:22px}
#legends .arms{position:absolute;right:22px;bottom:96px;font:700 15px 'Overpass Mono',monospace;text-shadow:0 1px 3px #000;text-align:right;white-space:pre}
#legends .say{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);max-width:640px;background:rgba(10,12,16,.72);padding:10px 16px;border-radius:8px;font:600 16px Overpass,sans-serif;text-align:center;display:none}
#legends .say b{color:#ffd65a}
#legends .rim{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 55%,rgba(255,40,20,.45));opacity:0;transition:opacity 1s}
#legends .clock{position:absolute;left:50%;top:18px;transform:translateX(-50%);font:800 30px 'Overpass Mono',monospace;color:#ff5a4a;text-shadow:0 0 12px rgba(255,40,20,.8),0 2px 4px #000;display:none;text-align:center}#legends .clock small{display:block;font:700 12px Overpass,sans-serif;letter-spacing:3px;color:#ffd0c8}
#legends .goal{position:absolute;left:50%;top:80px;transform:translateX(-50%);background:rgba(10,12,16,.75);border-left:4px solid #ffd65a;padding:7px 14px;border-radius:6px;font:700 15px Overpass,sans-serif;white-space:nowrap;display:none}#legends .goal small{display:block;font:600 12px Overpass,sans-serif;color:#c9cdd3}
#legends .mark{position:absolute;transform:translate(-50%,-100%);text-align:center;font:800 13px Overpass,sans-serif;color:#ffd65a;text-shadow:0 1px 3px #000;display:none;white-space:nowrap}#legends .mark:after{content:'';display:block;margin:4px auto 0;width:16px;height:16px;background:#ffd65a;transform:rotate(45deg);box-shadow:0 0 10px #ffb000,0 0 2px #000}#legends .mark.off:after{width:0;height:0;background:none;border:10px solid transparent;border-top:16px solid #ffd65a;transform:none;box-shadow:none}
#legends .flash{position:absolute;inset:0;background:#fff;opacity:0;transition:opacity .6s}
#legends .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:420px;max-width:680px;max-height:86vh;overflow:auto;background:#14171c;border:1px solid #3b414a;border-radius:12px;padding:22px 26px;pointer-events:auto;display:none;box-shadow:0 10px 40px rgba(0,0,0,.6)}
#legends .panel h2{margin:0 0 6px;font:800 22px Overpass,sans-serif;color:#ffd65a}#legends .panel p{margin:6px 0 12px;color:#c9ced6;line-height:1.4}
#legends .panel button{font:700 14px Overpass,sans-serif;background:#2b3240;color:#fff;border:1px solid #4a5468;border-radius:6px;padding:7px 12px;margin:3px;cursor:pointer}
#legends .panel button:hover{background:#3a4458}#legends .panel button:disabled{opacity:.4;cursor:default}
#legends .panel .grid{display:grid;grid-template-columns:repeat(5,58px);gap:6px;justify-content:center;margin:12px 0}
#legends .panel .grid button{width:58px;height:58px;margin:0;background:#2d2822;border-color:#4e463e}#legends .panel .grid button.on{background:#e2b54a;border-color:#ffe08a;box-shadow:0 0 12px #e2b54a}
#legends .panel table{width:100%;border-collapse:collapse}#legends .panel td{padding:5px 4px;border-bottom:1px solid #262b33}
#legends .panel input{font:700 18px 'Overpass Mono',monospace;padding:6px 10px;background:#0c0e11;color:#fff;border:1px solid #4a5468;border-radius:6px;width:220px}
#legends .panel .code{font:700 20px 'Overpass Mono',monospace;letter-spacing:2px;color:#e2b54a;background:#0c0e11;padding:10px;border-radius:6px;text-align:center}`;
    document.head.append(st); const root = (this.root = document.createElement('div')); root.id = 'legends'; root.innerHTML = '<div class="rim"></div><div class="flash"></div><div class="clock"></div><div class="goal"></div><div class="mark"></div><div class="x"></div><div class="arms"></div><div class="say"></div><div class="panel"></div>'; document.body.append(root);
    this.el = Object.fromEntries(['rim', 'flash', 'x', 'arms', 'say', 'panel', 'clock', 'goal', 'mark'].map((k) => [k, root.querySelector(`.${k}`)]));
  }
  line(text, secs = 5) { this.say = { text, t: secs }; this.el.say.innerHTML = text; this.el.say.style.display = 'block'; }
  open(html, wire) { const p = this.el.panel; p.innerHTML = html; p.style.display = 'block'; this.C.panel(true); wire?.(p); }
  shut() { if (this.el.panel.style.display === 'none') return; this.el.panel.style.display = 'none'; this.el.panel.innerHTML = ''; this.onShut?.(); this.onShut = null; this.C.panel(false); }
  /** Keys while a panel is open. */
  panelKey(e) { if (e.code === 'Escape') { e.preventDefault(); this.shut(); return; } this.panelKeys?.(e); }

  // ---------------------------------------------------------------- input
  mouse() {
    addEventListener('mousedown', (e) => { if (!this.C.playing() || !document.pointerLockElement) return; const P = this.C.player; if (!P.walking) return; if (this.ascend) return; if (e.button === 0) { if (this.mighty && this.hand === 'hands') { if (!this.thrown) this.charging = 0; return; } this.held = true; this.trigger(true); } else if (e.button === 2 && this.mighty) { if (this.thrown) this.recall(); else this.lightning(); } });
    addEventListener('mouseup', (e) => { if (e.button !== 0) return; this.held = false; if (this.charging !== null) { const c = this.charging; this.charging = null; if (c < 0.32) this.strike(); else this.throwHammer(c); } }); addEventListener('contextmenu', (e) => { if (document.pointerLockElement) e.preventDefault(); });
  }
  /** A key while playing. True when it was used here. */
  key(k) {
    const P = this.C.player, d = /^(?:Digit|Numpad)([0-9])$/.exec(k), n = d ? +d[1] : -1;
    if (P.driving && P.car?.spec.gadgets && n >= 1 && n <= 4) { this.gadget(n); return true; }
    if (!P.walking) return false;
    if (n >= 1 && n <= 6) { this.pick(SLOTS[n - 1]); return true; }
    if (n === 0) { this.badge(); return true; }
    if (this.ascend) return true;
    if (this.mighty && this.hand === 'hands' && (n === 8 || n === 9)) { if (n === 8) this.thunderClap(); else this.callStorm(); return true; }
    if (k === 'KeyY') { if (!this.mighty) { this.C.toast('Only somebody who holds Mjolnir can fly'); return true; } if (this.flying) this.dive = true; else this.takeOff(); return true; }
    return false;
  }
  pick(id) {
    if (id === 'hands') { this.hand = 'hands'; this.dress(); this.C.toast(this.mighty ? 'Mjolnir: click to swing, hold and let go to throw, right mouse for lightning. 8 thunder clap, 9 storm' : 'Hands'); return; }
    const w = weaponFor(id, this.tiger), g = this.data.guns[id]; if (!g && !(id === 'rpg' && this.tiger)) { this.C.toast(`You have no ${w.name}. Northshore Arms sells them, on campus and downtown`); return; }
    this.hand = id; this.reload = 0; this.dress(); this.C.toast(`${w.name}: left mouse fires`);
  }
  /** What is in the hands and on the back. */
  dress() {
    const F = this.C.player?.figure; if (!F) return; const [left, right] = [F.arms[0].hand, F.arms[1].hand]; for (const g of Object.values(this.guns)) g.removeFromParent();
    if (this.mighty && !this.thrown) { (this.hand === 'hands' ? right : left).add(this.hammer); this.hammer.position.set(0, 0, 0); this.hammer.rotation.set(0, 0, 0); } else if (!this.thrown) this.hammer.removeFromParent();
    if (this.hand !== 'hands') { const id = this.hand, g = (this.guns[id] ||= shapes.gun(id, WEAPONS[id].color)); right.add(g); g.position.set(0, -0.05, 0.02); g.rotation.set(-Math.PI / 2, 0, 0); }
    this.armour(F);
  }
  /** Asgardian armour on the body while Mjolnir is held: plates on the joints, dark mail and boots under them. */
  armour(F) {
    const K = this.kit, J = F.joints, on = this.mighty, put = (o, j, x = 0, y = 0, z = 0) => { if (o.parent !== j) j.add(o); o.position.set(x, y, z); o.visible = on; };
    put(K.chest, J[1]); put(K.helm, J[2], 0, 0.045, -0.012); put(K.belt, J[0]); put(K.shoulders[0], J[3], 0.01, 0.0, 0); put(K.shoulders[1], J[5], -0.01, 0.0, 0); put(K.bracers[0], J[4]); put(K.bracers[1], J[6]); put(K.greaves[0], J[8]); put(K.greaves[1], J[11]); put(this.cape, J[1], 0, 0.39, -0.115);
    // mail under the plates: dark top, dark trousers, leather boots. Kept apart from the saved look, so taking the armour off gives the clothes back.
    if (on && this.worn !== F.mesh.geometry) { const L = this.C.save.slot.look || {}; F.dress({ ...L, top: 3, legs: 1, shoes: 2, hat: 0, bag: 0, glasses: 0, suit: { topColour: '#2c3037', legsColour: '#25272c', shoesColour: '#3a2a1f' } }); this.worn = F.mesh.geometry; }
    if (!on && this.worn) { this.worn = null; F.dress(this.C.save.slot.look); }
  }


  // ---------------------------------------------------------------- aiming and hitting
  /** The point under the crosshair: ground, a building, the island, or far away. */
  aim(range = 320) {
    const { cam } = this.C; cam.getWorldDirection(DIR); const o = cam.position; let last = null;
    for (let d = 3; d < range; d += 1.5) { const x = o.x + DIR.x * d, y = o.y + DIR.y * d, z = o.z + DIR.z * d; const fl = this.floorAt(x, z, y); if (y < fl) return { p: [x, fl, z], d, ground: true }; const b = this.buildingAt(x, z, y); if (b >= 0) return { p: [x, y, z], d, building: b }; last = [x, y, z]; }
    return { p: last, d: range };
  }
  floorAt(x, z, y) { return this.C.ground.height(x, z, y + 1); }
  buildingAt(x, z, y) {
    const { ground: g, w } = this.C; for (const i of g.near(x, z)) { if (this.razed.has(i)) continue; const b = w.buildings[i]; if (y > terrain(w, x, z) + b[1] / 10 + 0.3) continue; if (g.inside(g.rings?.get(i) || b[6], x * 10, z * 10)) return i; } return -1;
  }
  /** Everything that can be hit, as { kind, ref, x, y, z, r }. */
  *targets() {
    const { people, traffic, chase, fleet, player } = this.C; const own = player.driving ? player.car : null;
    for (const p of people?.list || []) if (!p.dead && !p.gone) yield { kind: 'person', ref: p, x: p.x, y: (p.y ?? 0) + 1, z: p.z, r: 0.55 };
    for (const c of traffic?.list || []) yield { kind: 'traffic', ref: c, x: c.x, y: (c.y ?? this.C.ground.height(c.x, c.z, 1e4)) + 0.8, z: c.z, r: 2.3 };
    for (const u of chase?.police.units || []) yield { kind: 'police', ref: u, x: u.sim.x, y: u.sim.y + 0.9, z: u.sim.z, r: 2.5 };
    for (const v of fleet?.list || []) if (v !== own && v.sim) yield { kind: 'car', ref: v, x: v.sim.x, y: v.sim.y + 0.8, z: v.sim.z, r: 2.2 };
    for (const q of chase?.sky.list || []) yield { kind: 'heli', ref: q, x: q.x, y: q.y, z: q.z, r: 6 };
    for (const j of this.jets) yield { kind: 'jet', ref: j, x: j.p.x, y: j.p.y, z: j.p.z, r: 9 };
    yield* this.careers.targets();
    if (this.planet.on) { for (const q of this.planet.soldiers) if (!q.dead) { const [x, y, z] = this.planet.soldierAt(q); yield { kind: 'soldier', ref: q, x, y, z, r: 0.7 }; } for (const w of this.planet.alive()) { const [x, y, z] = this.planet.wraithAt(w); yield { kind: 'wraith', ref: w, x, y, z, r: 3.6 }; } const [x, y, z] = this.planet.coreAt; if (this.planet.core > 0) yield { kind: 'core', ref: null, x, y, z, r: 13 }; }
  }
  /** Things within r of the segment a-b, nearest to a first. */
  along(a, b, r, near = 1e9) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz || 1, out = [];
    for (const t of this.targets()) { if (hyp(t.x - a[0], t.z - a[2]) > near) continue; const k = clamp(((t.x - a[0]) * dx + (t.y - a[1]) * dy + (t.z - a[2]) * dz) / L2, 0, 1), d = hyp(a[0] + dx * k - t.x, a[1] + dy * k - t.y, a[2] + dz * k - t.z); if (d < r + t.r) out.push({ ...t, k }); }
    return out.sort((m, n) => m.k - n.k);
  }
  /** Smashes whatever the segment a-b passes, buildings included. */
  smash(a, b, r, seen = new Set(), dir = null) {
    const L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (const t of this.along(a, b, r, L + 20)) { const id = t.ref || t.kind; if (seen.has(id)) continue; seen.add(id); this.wreck(t, dir || [b[0] - a[0], b[1] - a[1], b[2] - a[2]]); }
    for (let s = 0; s <= L; s += 2) { const k = L ? s / L : 0, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k, i = this.buildingAt(x, z, y); if (i >= 0) this.raze(i); }
  }
  /** One thing destroyed outright. dir: the way the blow came. */
  wreck(t, dir = [0, 1, 0]) {
    this.ownT = 1.5;
    const { people, effects, sound, chase, traffic } = this.C, l = hyp(...dir) || 1, ux = dir[0] / l, uz = dir[2] / l, law = chase?.law;
    if (t.kind === 'person') { const p = t.ref; people.wound(p, 999, null); try { people.knock(p, [ux * 16, 7, uz * 16], [[1, ux * 30, 10, uz * 30]], null, 2); } catch { /* not standing */ } sound.smack(8, true); if (p.cop) law?.wake(4); else law?.wake(3); return; }
    if (t.kind === 'hostile') { this.careers.takeDown(t.ref); return; }
    if (t.kind === 'soldier') { this.planet.down(t.ref, dir); this.C.effects.flash(t.x, t.y, t.z, 0.4); sound.smack(8, true); return; }
    if (t.kind === 'wraith' || t.kind === 'core') { this.planet.hit(t.x, t.y, t.z, 1); effects.blast(t.x, t.y, t.z, t.kind === 'core' ? 3 : 1.6); this.debris.burst(t.x, t.y, t.z, { n: 18, colors: t.kind === 'core' ? ['#9ff8ff', '#4fe0ff'] : ['#2a0d2e', '#ff2440', '#140818'], speed: 14, size: 0.7 }); sound.blast(this.far(t)); if (t.kind === 'core') this.coreHit(); return; }
    this.boomAt(t.x, t.y, t.z, t.kind === 'heli' || t.kind === 'jet' ? 2 : 1.3, false);
    if (t.kind === 'traffic') { traffic.list = traffic.list.filter((c) => c !== t.ref); this.debris.burst(t.x, t.y, t.z, { n: 24, colors: [t.ref.color || '#888', '#222', '#555'], speed: 12, size: 0.6 }); }
    else if (t.kind === 'police') { chase.police.units = chase.police.units.filter((u) => u !== t.ref); this.debris.burst(t.x, t.y, t.z, { n: 26, colors: ['#111', '#eee', '#2f6bff', '#ff2a1a'], speed: 12, size: 0.6 }); law?.wake(4); chase.sign?.('Unit destroyed', 'Police radio', 3); }
    else if (t.kind === 'car') { try { this.C.carBlast(t.ref); } catch { /* already gone */ } this.debris.burst(t.x, t.y, t.z, { n: 16, colors: ['#222', '#555'], speed: 10, size: 0.5 }); }
    else if (t.kind === 'heli') { chase.sky.list = chase.sky.list.filter((q) => q !== t.ref); this.debris.burst(t.x, t.y, t.z, { n: 40, colors: ['#15181c', '#333', '#ff9a3c'], speed: 16, up: 4, size: 0.8 }); law?.wake(5); chase.sign?.('We lost the helicopter!', 'Police radio', 4); }
    else if (t.kind === 'jet') { this.jets = this.jets.filter((j) => j !== t.ref); t.ref.mesh.removeFromParent(); this.debris.burst(t.x, t.y, t.z, { n: 50, colors: ['#737a80', '#3c4146', '#ff9a3c'], speed: 22, up: 3, size: 1 }); chase?.sign?.('A jet is down', 'National Guard', 4); }
  }
  far(t) { const c = this.C.cam.position; return hyp(t.x - c.x, t.z - c.z); }
  /** An explosion: fire, sound, people and parked cars through the game's own blast, and the street's cars destroyed near it. */
  boomAt(x, y, z, k = 1.5, hurtMe = true, raze = false) {
    if (!hurtMe) this.ownT = 1.5;
    const { effects, sound, cams } = this.C; effects.blast(x, y, z, k); sound.blast(hyp(x - this.C.cam.position.x, z - this.C.cam.position.z)); cams?.shake?.(clamp(0.5 - hyp(x - this.C.cam.position.x, z - this.C.cam.position.z) * 0.004, 0, 0.4));
    if (this.planet.on) this.planet.scatter(x, y, z, 7 * k); try { this.C.blastAt(x, y, z, k, hurtMe && !this.mighty); } catch { /* nothing near */ } if (hurtMe && this.mighty) { const b = this.C.player.body; if (hyp(b.x - x, b.z - z) < 8 * k) this.C.vitals.harm(8, 'You were caught in an explosion'); }
    if (this.depth > 2) return; this.depth = (this.depth || 0) + 1;
    try { for (const t of [...this.targets()]) { if (t.kind === 'person' || t.kind === 'car') continue; if (hyp(t.x - x, t.y - y, t.z - z) < 4.5 * k + t.r) this.wreck(t, [t.x - x, 1, t.z - z]); } if (raze) for (const [a, b] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) { const i = this.buildingAt(x + a, z + b, y); if (i >= 0) this.raze(i); } } finally { this.depth--; }
  }
  /** A building comes down: it stops being solid, its tile is drawn again without it, and it falls as dust and rubble. */
  raze(i) {
    if (this.razed.has(i)) return; this.razed.add(i); this.ownT = 1.5; const { ground: g, w, world, effects, sound, chase } = this.C, b = w.buildings[i], r = b[6]; if (this.planet.on) this.altRazed.add([i, g.pass.has(i)]); g.pass.add(i); world.raze?.(i);
    let x = 0, z = 0, x0 = 1e9, x1 = -1e9; for (let k = 0; k < r.length; k += 2) { x += r[k]; z += r[k + 1]; x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); } x /= (r.length / 2) * 10; z /= (r.length / 2) * 10; const size = clamp((x1 - x0) / 20, 3, 40), h = b[1] / 10 || 6, y = terrain(w, x, z);
    effects.blast(x, y + h * 0.5, z, clamp(size / 4, 1.5, 5)); effects.smoke(x, y + h * 0.3, z, 26, size * 0.6, '#6b665f'); this.debris.burst(x, y, z, { n: Math.round(clamp(size * 5, 30, 120)), size: clamp(size / 8, 0.5, 2.4), speed: 8, up: 9, spread: size * 0.8, h, life: 12 }); sound.blast(this.far({ x, z }) * 0.5); sound.crash?.(14, this.far({ x, z }));
    this.fires.push({ x, y, z, r: size * 0.6, t: 0 }); chase?.law?.wake(5); this.C.cams?.shake?.(0.3);
  }

  // ---------------------------------------------------------------- weapons
  trigger(first) {
    const P = this.C.player; if (!P.walking || this.cool.fire > 0) return; if (this.hand === 'hands') { if (first && this.mighty) this.throwHammer(); return; }
    const id = this.hand, w = weaponFor(id, this.tiger), g = (this.data.guns[id] ||= { ammo: 0, mag: 0 }); if (!first && !w.auto && !w.endless) return; if (this.reload > 0) return;
    if (!w.endless && g.mag <= 0) { if (g.ammo > 0) { this.reload = w.reload; this.C.sound.burst('bandpass', 1800, 900, 3, 0.15, 0.08); } else if (first) this.C.toast(`No ammo for the ${w.name}. Buy more at Northshore Arms`); return; }
    if (!w.endless) g.mag--; this.cool.fire = w.rate; this.C.cam.getWorldDirection(DIR); P.walker.h = Math.atan2(DIR.x, DIR.z); P.figure.root.rotation.y = P.walker.h; P.figure.root.updateMatrixWorld(true); const gun = this.guns[id], muzzle = gun ? gun.localToWorld(V.copy(gun.userData.muzzle)) : V.set(P.walker.x, P.walker.y + 1.4, P.walker.z), m = [muzzle.x, muzzle.y, muzzle.z];
    P.walker.h = Math.atan2(DIR.x, DIR.z); this.C.effects.flash(m[0], m[1], m[2], w.rocket ? 0.6 : 0.3); this.C.chase?.law?.wake(2);
    if (w.rocket) { const a = this.aim(), d = new THREE.Vector3(a.p[0] - m[0], a.p[1] - m[1], a.p[2] - m[2]).normalize(); this.rockets.push({ p: new THREE.Vector3(...m), v: d.multiplyScalar(this.tiger ? 110 : 85), t: 0, mesh: this.missileMesh() }); this.C.sound.burst('lowpass', 900, 200, 0.7, 0.6, 0.5); this.C.sound.burst('bandpass', 2400, 600, 1, 0.3, 0.3); if (!w.endless && g.mag <= 0) this.reload = w.reload; this.keep(); return; }
    this.C.sound.shot(0, id === 'rifle' || id === 'shotgun'); const base = this.aim(w.range);
    for (let i = 0; i < (w.pellets || 1); i++) {
      this.C.cam.getWorldDirection(DIR); DIR.x += (Math.random() - 0.5) * w.spread * 2; DIR.y += (Math.random() - 0.5) * w.spread * 2; DIR.z += (Math.random() - 0.5) * w.spread * 2; DIR.normalize(); const o = this.C.cam.position, endD = base.d, end = [o.x + DIR.x * endD, o.y + DIR.y * endD, o.z + DIR.z * endD];
      const hit = this.along([o.x, o.y, o.z], end, 0.05, endD + 10).filter((t) => hyp(t.x - P.walker.x, t.z - P.walker.z) > 0.8)[0], at = hit ? [hit.x, hit.y, hit.z] : end;
      this.C.effects.shot(m, at, '#ffe9a8', 0.03); if (!hit) { this.C.effects.puff(at[0], at[1], at[2], { r: 0.12, grow: 0.4, life: 0.6, vy: 0.6, c: '#8d877c' }); this.C.effects.flash(at[0], at[1], at[2], 0.08); continue; }
      this.bullet(hit, w.dmg, DIR);
    }
    if (!w.endless && g.mag <= 0 && g.ammo > 0) this.reload = w.reload; this.keep();
  }
  bullet(t, dmg, dir) {
    const { people, effects } = this.C; effects.flash(t.x, t.y, t.z, 0.12);
    if (t.kind === 'person') { const p = t.ref, dead = people.wound(p, dmg, null); if (dead || Math.random() < 0.35) try { people.knock(p, [dir.x * 3, 1, dir.z * 3], [[1, dir.x * 12, 2, dir.z * 12]], null, 1.2); } catch { /* down already */ } this.C.chase?.law?.wake(p.cop ? 4 : 3); return; }
    if (t.kind === 'hostile') { this.careers.takeDown(t.ref); return; } if (t.kind === 'wraith' || t.kind === 'soldier') { t.ref.hp = (t.ref.hp ?? 100) - dmg; if (t.ref.hp <= 0) this.wreck(t, [dir.x, dir.y, dir.z]); return; } if (t.kind === 'core') { if (Math.random() < 0.08) this.wreck(t); return; }
    const hp = { traffic: 160, police: 260, car: 1e9, heli: 700, jet: 500 }[t.kind] || 1e9; t.ref.hp = (t.ref.hp ?? hp) - dmg; effects.puff(t.x, t.y, t.z, { r: 0.1, grow: 0.3, life: 0.4, c: '#ffd27a', glow: true }); if (t.ref.hp <= 0) this.wreck(t, [dir.x, dir.y, dir.z]);
  }
  missileMesh() { const m = shapes.missile(); this.C.scene.add(m); return m; }
  /** Bought at the counter. In the campaign it costs money; elsewhere, as with cars, it is free. */
  buy(id, ammo) {
    const w = WEAPONS[id], camp = this.C.save.mode === 'campaign', cost = ammo ? w.ammo : w.price; if (camp && !this.C.purse.spend(cost)) { this.C.toast(`That costs ${money(cost)}. You have ${this.C.purse.text}`); return false; }
    const g = (this.data.guns[id] ||= { ammo: 0, mag: 0 }); if (ammo) g.ammo += w.pack; else { g.mag = w.mag; g.ammo += w.pack; } this.keep(); this.C.sound.bell?.(0.4); return true;
  }
  shop() {
    const camp = this.C.save.mode === 'campaign', draw = () => {
      const rows = Object.entries(WEAPONS).map(([id, w]) => { const g = this.data.guns[id], has = !!g, tiger = id === 'rpg' && this.tiger; return `<tr><td><b>${w.name}</b><br><small>${w.auto ? 'Automatic' : w.rocket ? 'Rocket, blows up buildings' : w.pellets ? `${w.pellets} pellets` : 'Single shots'}, key ${w.slot}</small></td><td>${tiger ? 'Endless' : has ? `${g.mag} + ${g.ammo}` : ''}</td><td>${tiger ? '<em>BoyTiger\'s</em>' : has ? `<button data-a="${id}">${w.pack} more ${camp ? money(w.ammo) : 'free'}</button>` : `<button data-b="${id}">Buy ${camp ? money(w.price) : 'free'}</button>`}</td></tr>`; }).join('');
      this.open(`<h2>Northshore Arms</h2><p>${camp ? `You have ${this.C.purse.text}.` : 'Outside the campaign the counter gives them away.'} Press 1 to 6 to change what you hold, left mouse to fire. Shooting brings the police.</p><table>${rows}</table><p><button data-x>Done</button></p>`, (p) => { p.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) { this.shut(); return; } if (b.dataset.b && this.buy(b.dataset.b, false)) { this.pick(b.dataset.b); draw(); } if (b.dataset.a && this.buy(b.dataset.a, true)) draw(); }; });
    }; draw();
  }

  // ---------------------------------------------------------------- Mjolnir
  handAt() { const F = this.C.player.figure; return F.arms[1].hand.getWorldPosition(new THREE.Vector3()); }
  throwHammer(charge = 0.4) {
    if (this.thrown) return; const power = clamp(charge, 0.4, 1.6); const a = this.aim(150), from = this.handAt(), d = new THREE.Vector3(a.p[0] - from.x, a.p[1] - from.y, a.p[2] - from.z).normalize(); this.C.scene.attach(this.hammer); this.hammer.position.copy(from);
    this.play('throw'); this.thrown = { p: from, v: d.multiplyScalar(55 + power * 40), t: 0, back: false, seen: new Set(), power }; if (power > 1) this.bolts.strike([from.x, from.y + 60, from.z], [from.x, from.y, from.z]); this.C.player.walker.h = Math.atan2(d.x, d.z); this.C.sound.swish?.('kick'); this.C.sound.burst('bandpass', 300, 1400, 1.2, 0.35, 0.4);
  }
  stepHammer(dt) {
    const h = this.thrown; if (!h) return; h.t += dt; const a = [h.p.x, h.p.y, h.p.z];
    if (!h.back) { h.p.addScaledVector(h.v, dt); if (h.t > 1.5) h.back = true; if (h.p.y < this.floorAt(h.p.x, h.p.z, h.p.y)) { h.back = true; this.boomAt(h.p.x, h.p.y + 0.5, h.p.z, 0.6 + h.power * 0.5, false); if (h.power > 1) this.bolts.strike([h.p.x, h.p.y + 120, h.p.z], [h.p.x, h.p.y, h.p.z]); } }
    else { const to = this.handAt(), d = to.sub(h.p), L = d.length(); if (L < 1.8 || h.t > 6) { this.thrown = null; this.dress(); this.play('catch'); this.C.sound.thud(3); return; } h.p.addScaledVector(d.normalize(), Math.min(L, 85 * dt)); }
    this.smash(a, [h.p.x, h.p.y, h.p.z], 1 + h.power, h.seen); if (h.power > 1 && Math.random() < dt * 8) this.bolts.strike([h.p.x + (Math.random() - 0.5) * 6, h.p.y + 4, h.p.z + (Math.random() - 0.5) * 6], [h.p.x, h.p.y, h.p.z]); this.hammer.position.copy(h.p); this.hammer.rotation.x += dt * 24; if (Math.random() < dt * 30) this.C.effects.puff(h.p.x, h.p.y, h.p.z, { r: 0.15, grow: 0.5, life: 0.35, c: '#bfe3ff', glow: true });
  }
  lightning() {
    if (this.cool.bolt > 0) return; this.cool.bolt = 0.9; this.play('bolt'); const a = this.aim(400), [x, y, z] = a.p; this.bolts.strike([x + (Math.random() - 0.5) * 20, y + 160, z + (Math.random() - 0.5) * 20], [x, y, z]); this.bolts.strike([this.handAt().x, this.handAt().y + 30, this.handAt().z], [this.handAt().x, this.handAt().y, this.handAt().z]);
    this.C.sound.crack?.(1); this.boomAt(x, y, z, 1.6, false, true); if (this.planet.on) { const n = this.planet.blast(x, y, z, 10); if (n) this.wraithDown(n); const [cx, cy, cz] = this.planet.coreAt; if (hyp(cx - x, cy - y, cz - z) < 20 && this.planet.hit(cx, cy, cz, 1) === 'core') this.coreHit(); }
    this.hammer.userData.rune.opacity = 1;
  }
  wraithDown() {}
  play(name) { this.anim = { name, t: 0 }; }
  fwd() { const W = this.C.player.walker; this.C.cam.getWorldDirection(DIR); const h = Math.atan2(DIR.x, DIR.z); W.h = h; return [Math.sin(h), Math.cos(h)]; }
  /** A click: the hammer swung. Three in a row: a hook, a backhand, and an overhead that brings lightning down. */
  strike() {
    if (this.cool.swing > 0) return; const P = this.C.player, W = P.walker; this.combo = this.since < 0.9 ? (this.combo + 1) % 3 : 0; this.since = 0; this.cool.swing = 0.28; const [fx, fz] = this.fwd();
    this.play(`swing${this.combo}`); this.C.sound.swish?.('haymaker'); this.C.sound.burst('bandpass', 500, 1600, 1.4, 0.25, 0.22); this.swings.push({ t: this.combo === 2 ? 0.13 : 0.12, n: this.combo, fx, fz }); this.hammer.userData.rune.opacity = 0.6 + this.combo * 0.2;
  }
  land_(s) {
    const W = this.C.player.walker, big = s.n === 2, reach = big ? 3.6 : 2.8, cx = W.x + s.fx * reach * 0.7, cz = W.z + s.fz * reach * 0.7, cy = W.y + 1; let hit = 0;
    for (const t of [...this.targets()]) { if (hyp(t.x - cx, t.z - cz) > reach + t.r || Math.abs(t.y - cy) > 2.5 + t.r) continue; if (t.kind === 'person' && hyp(t.x - W.x, t.z - W.z) < 0.4) continue; this.wreck(t, [s.fx + (Math.random() - 0.5) * 0.4, big ? 1.4 : 0.5, s.fz]); hit++; }
    const i = this.buildingAt(cx + s.fx * 1.5, cz + s.fz * 1.5, cy); if (i >= 0 && big) this.raze(i);
    if (hit || big) { this.C.sound.smack(9, true); this.C.cams?.shake?.(big ? 0.3 : 0.12); this.C.effects.flash(cx, cy, cz, big ? 0.8 : 0.35); }
    if (big) { const gy = this.floorAt(cx, cz, cy + 2); this.bolts.strike([cx, gy + 140, cz], [cx, gy, cz]); this.boomAt(cx, gy + 0.3, cz, 1.1, false); this.C.sound.crack?.(1); this.debris.burst(cx, gy, cz, { n: 18, speed: 9, up: 6, size: 0.3, colors: ['#6b665f', '#4d4a45'] }); }
    else for (let k = 0; k < 6; k++) this.C.effects.puff(cx, cy, cz, { r: 0.15, grow: 0.6, life: 0.3, c: '#bfe3ff', glow: true });
  }
  /** Right mouse while it is in the air: it turns and comes straight back, and lightning meets it on the way. */
  recall() { const h = this.thrown; if (!h || h.back) return; h.back = true; this.play('reach'); h.power = Math.max(h.power, 1.2); this.bolts.strike([h.p.x, h.p.y + 100, h.p.z], [h.p.x, h.p.y, h.p.z]); this.boomAt(h.p.x, h.p.y, h.p.z, 1.2, false); this.C.sound.crack?.(1); }
  /** 8: Mjolnir into the ground. A ring of lightning and a shockwave that flattens everything round you. */
  thunderClap() {
    if (this.cool.clap > 0) { this.C.toast('Thunder clap: not ready yet'); return; } this.cool.clap = 4; const W = this.C.player.walker, y = this.floorAt(W.x, W.z, W.y + 1);
    this.play('clap'); this.boomAt(W.x + Math.sin(W.h) * 2, y + 0.3, W.z + Math.cos(W.h) * 2, 1.4, false); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283, x = W.x + Math.cos(a) * 12, z = W.z + Math.sin(a) * 12, gy = this.floorAt(x, z, y + 4); this.bolts.strike([x, gy + 90, z], [x, gy, z]); if (k % 2) this.C.effects.blast(x, gy, z, 0.5); }
    for (const t of [...this.targets()]) if (hyp(t.x - W.x, t.z - W.z) < 18 + t.r && hyp(t.x - W.x, t.z - W.z) > 0.5) this.wreck(t, [t.x - W.x, 1.2, t.z - W.z]);
    this.ringWave(W.x, y + 0.4, W.z, '#bfe3ff'); this.debris.burst(W.x, y, W.z, { n: 50, speed: 14, up: 8, size: 0.4, spread: 4, colors: ['#6b665f', '#4d4a45', '#8a8478'] }); this.C.cams?.shake?.(0.5); this.C.sound.crack?.(1); this.C.chase?.law?.wake(3);
  }
  ringWave(x, y, z, c) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.25, 6, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); this.C.scene.add(m); (this.waves ||= []).push({ m, t: 0 }); }
  /** 9: the sky opens. For five seconds lightning finds everything round you. */
  callStorm() { if (this.cool.storm > 0) { this.C.toast(`The storm needs ${Math.ceil(this.cool.storm)} s more`); return; } this.cool.storm = 16; this.storm = { t: 5, next: 0 }; this.play('storm'); const W = this.C.player.walker; this.bolts.strike([W.x, W.y + 200, W.z], [this.handAt().x, this.handAt().y, this.handAt().z]); this.C.sound.crack?.(1); this.line('<b>Bring the storm.</b>', 2.5); }
  stepStorm(dt) {
    const s = this.storm; if (!s) return; s.t -= dt; if (s.t <= 0) { this.storm = null; return; } if ((s.next -= dt) > 0) return; s.next = 0.18; const W = this.C.player.walker, near = [...this.targets()].filter((t) => hyp(t.x - W.x, t.z - W.z) < 70 && hyp(t.x - W.x, t.z - W.z) > 2);
    const t = near.length ? near[Math.floor(Math.random() * near.length)] : null, a = Math.random() * 6.283, r = 10 + Math.random() * 50, x = t ? t.x : W.x + Math.cos(a) * r, z = t ? t.z : W.z + Math.sin(a) * r, y = t ? t.y : this.floorAt(x, z, W.y + 20);
    this.bolts.strike([x + (Math.random() - 0.5) * 30, y + 180, z + (Math.random() - 0.5) * 30], [x, y, z]); this.boomAt(x, y, z, 1.2, false, !t && Math.random() < 0.15); if (t) this.wreck(t, [t.x - W.x, 1, t.z - W.z]); if (Math.random() < 0.4) this.C.sound.crack?.(1);
  }
  takeOff() { const W = this.C.player.walker; if (!this.C.player.walking) return; this.flying = true; this.dive = false; this.v.set(W.vx, 12, W.vz); this.C.sound.burst('lowpass', 200, 900, 0.8, 0.5, 0.6); this.bolts.strike([W.x, W.y + 80, W.z], [W.x, W.y, W.z]); this.C.toast('Flying: Space climbs, Q drops, Shift is faster, Y comes down hard'); }
  land(quiet) { this.C.player.walker.fly = false; if (!this.flying) return; this.flying = false; this.dive = false; if (!quiet) return; const P = this.C.player, F = P.figure; F.root.rotation.x = 0; }
  /** One frame of flight, in place of walking. Shift is faster than anything else in the sky. */
  fly(dt, st) {
    const P = this.C.player, W = P.walker, F = P.figure, keys = this.C.keys, fast = st.run, top = fast ? 160 : 34; if (this.C.vitals.dead) { this.land(true); P.update(dt, st); return; }
    let up = (keys.has('Space') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0); if (this.dive) up = -4; const T = V.set(st.mx * top, up * (fast ? 70 : 20), st.mz * top), k = Math.min(1, dt * (this.dive ? 4 : fast ? 1.8 : 2.6)); this.v.lerp(T, k);
    const a = [W.x, W.y + 1, W.z]; let x = W.x + this.v.x * dt, y = W.y + this.v.y * dt, z = W.z + this.v.z * dt; const b = this.C.w.bounds; x = clamp(x, b[0] + 6, b[2] - 6); z = clamp(z, b[1] + 6, b[3] - 6);
    const sp = this.v.length(); for (let s = 1; s <= 3; s++) { const q = s / 3, i = this.buildingAt(W.x + (x - W.x) * q, W.z + (z - W.z) * q, W.y + (y - W.y) * q + 1); if (i < 0) continue; if (sp > 24) this.raze(i); else { x = W.x; z = W.z; this.v.x = this.v.z = 0; } break; }
    if (sp > 16) this.smash(a, [x, y + 1, z], 1.2, this.flown ||= new Set(), [this.v.x, 0, this.v.z]); else this.flown = null;
    const fl = this.floorAt(x, z, y);
    // touching down ends the flight: hard and you hit the ground like a hammer, softly and you just stand
    if (y <= fl && up <= 0) { const hard = this.dive || this.v.y < -18 || sp > 30; if (hard) this.slam(x, fl, z, clamp(sp / 40 + (this.dive ? 0.6 : 0), 0.5, 2.4)); this.flying = this.dive = false; W.fly = false; this.v.set(0, 0, 0); W.place(x, z, W.h, fl); W.vx = W.vz = W.vy = 0; F.root.rotation.x = F.root.rotation.z = 0; this.pitch = 0; return; }
    if (y < fl) { y = fl; this.v.y = Math.max(0, this.v.y); }
    W.x = x; W.y = y; W.z = z; W.vx = this.v.x; W.vz = this.v.z; W.vy = 0; W.air = true; W.fly = true; W.landed = 0; const hs = hyp(this.v.x, this.v.z);
    if (hs > 3) W.h += wrap(Math.atan2(this.v.x, this.v.z) - W.h) * Math.min(1, dt * 6); else { this.C.cam.getWorldDirection(DIR); W.h += wrap(Math.atan2(DIR.x, DIR.z) - W.h) * Math.min(1, dt * 4); }
    // the body lies along the way it is going once it is going fast: upright when climbing, flat when level, head first in a dive
    const go = clamp((sp - 7) / 24, 0, 1), want = clamp(go * Math.atan2(hs, this.v.y), 0, 2.75) + (1 - go) * clamp(hs / 50, 0, 0.25); this.pitch += (want - this.pitch) * Math.min(1, dt * 5);
    const pose = flyPose(go, clamp(this.pitch, 0, 1.6) * 0.75, this.t); F.P.set(pose); F.set(turns(pose, F.q), pose);
    const c = 1.0, ps = Math.sin(this.pitch), pc = Math.cos(this.pitch), bob = Math.sin(this.t * 2.1) * 0.07 * (1 - go); F.root.position.set(x - Math.sin(W.h) * c * ps, y - 0.07 + c - c * pc + bob, z - Math.cos(W.h) * c * ps); F.root.rotation.set(this.pitch, W.h, 0);
    if (Math.random() < dt * (fast ? 25 : 6)) this.C.effects.puff(x, y + 1, z, { r: 0.2, grow: 0.8, life: 0.5, vy: 0, c: '#d8eeff', glow: fast });
  }
  /** Coming down hard: everything round the landing is thrown. */
  slam(x, y, z, k) { if (k < 0.4) return; this.boomAt(x, y + 0.3, z, k, false); this.bolts.strike([x, y + 120, z], [x, y, z]); this.debris.burst(x, y, z, { n: 30, speed: 10 * k, up: 6, size: 0.35, colors: ['#6b665f', '#4d4a45'] }); this.C.cams?.shake?.(0.35); }

  // ---------------------------------------------------------------- the law against somebody who cannot be held
  wrapLaw() {
    const { vitals, player } = this.C, vharm = vitals.harm.bind(vitals), vfall = player.fall.bind(player); this.ownT = 0;
    vitals.harm = (n, why, ...a) => { if (this.ownT > 0 && /explosion|exploded/.test(why || '')) return; if (this.mighty && why !== 'You were shot') n *= 0.25; return vharm(n, why, ...a); };
    player.fall = (...a) => { if (this.ownT > 0 && player.walking) return; return vfall(...a); };
    const { chase, people } = this.C, law = chase.law, caught = law.caught.bind(law); law.caught = (p) => { if (!this.mighty) return caught(p); law.boxed = 0; const b = this.C.player.body; this.boomAt(b.x, b.y + 0.5, b.z, 1.4, false); this.bolts.strike([b.x, b.y + 100, b.z], [b.x, b.y, b.z]); this.C.toast('They tried to cuff you. They could not'); };
    if (chase.officers) { const tackle = chase.officers.on.tackle; chase.officers.on.tackle = (o, dx, dz) => { if (!this.mighty) return tackle(o, dx, dz); try { people.knock(o, [-dx * 9, 4, -dz * 9], [], null, 2); } catch { /* not standing */ } this.C.sound.smack(7, true); return false; }; }
    const hit = people.on?.hitPlayer; if (hit) people.on.hitPlayer = (p, ...a) => { if (this.mighty) return undefined; if (p && !p.cop && !p.ghost) this.attacked(p); return hit(p, ...a); };
    // hitting back somebody who attacked you a moment ago is self-defence, not assault
    const harm = law.harm.bind(law); law.harm = (type, e) => { if (type === 'assault' && e && this.assaults.some((q) => this.t - q.last < 10 && hyp(q.p.x - e.x, q.p.z - e.z) < 4)) return; return harm(type, e); };
  }
  /** Somebody attacked the player. A witness calls it in, and an officer walks up and arrests them for assault. */
  attacked(p) {
    const q = this.assaults.find((o) => o.p === p); if (q) { q.last = this.t; return; } this.assaults.push({ p, t: 0, last: this.t, cop: null });
  }
  stepAssaults(dt) {
    const { people, scene, ground } = this.C; for (const q of this.assaults) {
      q.t += dt; const p = q.p; if (p.dead || !people.list.includes(p)) { q.done = true; continue; }
      if (q.t > 4 && !q.cop) { const a = Math.random() * 6.283, x = p.x + Math.sin(a) * 22, z = p.z + Math.cos(a) * 22; q.cop = this.npc({ ...anyLook(70 + (this.assaults.length % 9)), top: 6, legs: 3, shoes: 3, hat: 1, bag: 0, glasses: 0, suit: { topColour: '#1b2a4a', legsColour: '#141c2e', extraColour: '#141c2e' } }, x, ground.height(x, z, (p.y ?? 0) + 2), z, 0, 'Police', '#7fb2ff'); this.C.toast('Somebody called the police on the person who attacked you'); }
      const c = q.cop; if (!c) continue; const dx = p.x - c.x, dz = p.z - c.z, d = hyp(dx, dz);
      if (!q.cuffed) { c.h = Math.atan2(dx, dz); c.F.root.rotation.y = c.h; const sp = d > 1.3 ? Math.min(4.5, d) : 0; c.x += (dx / (d || 1)) * sp * dt; c.z += (dz / (d || 1)) * sp * dt; c.y = ground.height(c.x, c.z, c.y + 1); c.speed = sp; c.tag.position.set(c.x, c.y + 2.25, c.z); if (d < 1.4) { q.cuffed = 0; p.mad = 0; p.foe = null; p.v = 0; this.C.toast('Police arrested them for assault'); } }
      else { q.cuffed += dt; c.speed = 0; p.v = 0; p.mad = 0; if (q.cuffed > 3) { people.list.splice(people.list.indexOf(p), 1); this.drop(c); q.done = true; } }
    } this.assaults = this.assaults.filter((q) => !q.done);
  }
  /** A shot at the player. True when it was dealt with here: Mjolnir takes it and nothing knocks them over. */
  deflect(s) { if (!this.mighty || !this.C.playing()) return false; this.C.effects.shot(s.a, s.b, '#ffd98a', 0.03); this.C.sound.shot(hyp(s.a[0] - this.C.cam.position.x, s.a[2] - this.C.cam.position.z), s.heavy); if (s.hit) { this.C.effects.flash(s.b[0], s.b[1], s.b[2], 0.2); this.C.vitals.harm(s.harm * 0.12, 'You were shot'); } return true; }
  badge() {
    if (this.data.agent < 2) { this.C.toast('Only Secret Service agents carry a badge'); return; } const law = this.C.chase.law; if (!law.stars) { this.C.toast('Nobody is after you'); return; } if (law.stars > 3) { this.C.toast('Too late for a badge: four stars and up do not stop for one'); return; } if (this.cool.badge > 0) { this.C.toast(`Headquarters says wait ${Math.ceil(this.cool.badge)} s`); return; }
    this.cool.badge = 240; this.C.chase.forgive(); this.C.toast('Federal agent. The police stand down');
  }

  // ---------------------------------------------------------------- the world: counters, the wall, JSN
  place() {
    if (this.placed || !this.C.w || !this.C.roads) return; this.placed = true; const { w, ground: g, roads, scene } = this.C, at = (x, z) => { const p = onPath(w, g, roads, x, z); return { ...p, y: g.height(p.x, p.z, terrain(w, p.x, p.z)) }; };
    const keys = this.C.keyPlaces || [], town = keys.find((k) => /main street|downtown|town/i.test(k.name)) || keys.find((k) => k.kind === 'town');
    this.counters = []; for (const [x, z] of [[-34, -16], ...(town ? [[town.x + 16, town.z + 8]] : [])]) { const p = at(x, z), side = 3, cx = p.x + Math.cos(p.h) * side, cz = p.z - Math.sin(p.h) * side, m = shapes.counter('NORTHSHORE ARMS'); m.position.set(cx, g.height(cx, cz, p.y + 1), cz); m.rotation.y = Math.atan2(p.x - cx, p.z - cz); scene.add(m); this.counters.push({ x: cx + Math.sin(m.rotation.y) * 1.2, z: cz + Math.cos(m.rotation.y) * 1.2, m }); }
    { const p = at(-2, -58), side = 3.2, cx = p.x - Math.cos(p.h) * side, cz = p.z + Math.sin(p.h) * side, m = shapes.wall(); m.position.set(cx, g.height(cx, cz, p.y + 1) - 0.05, cz); m.rotation.y = Math.atan2(p.x - cx, p.z - cz); scene.add(m); this.wall = { x: cx + Math.sin(m.rotation.y) * 1.3, z: cz + Math.cos(m.rotation.y) * 1.3, m, h: m.rotation.y }; }
    { const [X, Z] = fieldOut(-31.2, -40); this.jsn = this.npc({ ...anyLook(11), build: 2, height: 1, hair: 1, beard: 1, top: 8, legs: 4, shoes: 0, hat: 0, bag: 0, glasses: 0, suit: { topColour: '#0b2a4a', legsColour: '#0b2a4a' } }, X, g.height(X, Z, FIELD_Y + 2), Z, FIELD_H, 'JSN', '#69be28'); }
  }
  npc(look, x, y, z, h, name, tint = '#ffd65a') {
    const F = new Character(look); restyle(F.root); F.root.position.set(x, y - 0.07, z); F.root.rotation.y = h; this.C.scene.add(F.root);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '800 40px Overpass, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(name, 128, 46); g.fillStyle = tint; g.fillText(name, 128, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.4, 0.35, 1); s.position.set(x, y + 2.25, z); s.renderOrder = 5; this.C.scene.add(s);
    return { F, x, y, z, h, tag: s, act: null };
  }
  near(o, r) { const W = this.C.player.walker; return !!o && this.C.player.walking && hyp(W.x - o.x, W.z - o.z) < r; }

  /** The word on the screen for E. */
  prompt() {
    const P = this.C.player; if (!P.walking) return null;
    const cp = this.careers.prompt(); if (cp) return cp;
    if (this.nearCore()) return { key: 'E', text: this.planting !== null ? 'Planting...' : 'Plant the bomb', sub: 'Then get to the portal before it goes off' };
    if (this.dropped?.down && this.near(this.dropped, 3)) return { key: 'E', text: 'Lift Mjolnir', sub: 'Whoever holds this hammer, if they be worthy...' };
    const u = this.stealable(); if (u) return { key: 'E', text: `Steal the ${u.what}`, sub: 'The police will not like it' };
    for (const c of this.counters || []) if (this.near(c, 3.2)) return { key: 'E', text: 'Buy weapons', sub: 'Northshore Arms' };
    if (this.near(this.wall, 3)) return this.data.agent ? { key: 'E', text: 'Take an agency car', sub: 'Missiles, mines, spikes and smoke' } : { key: 'E', text: 'Study the strange wall', sub: 'Somebody carved a puzzle into it' };
    if (this.jsn && this.near(this.jsn, 3)) return this.tryout ? null : this.data.team ? { key: 'E', text: "Play for JSN's team", sub: 'Game day at Pop Keeney' } : { key: 'E', text: 'Talk to JSN', sub: 'He is putting a team together' };
    const bug = this.mission?.bugs.find((q) => !q.done && this.near(q, 1.4)); if (bug && !this.mission.failed) return { key: 'E', text: 'Plant a bug', sub: 'Do not let the staff see you' };
    return null;
  }
  down() {
    const P = this.C.player; if (!P.walking) return false;
    if (this.careers.down()) return true;
    if (this.nearCore()) { if (this.planting === null) { this.planting = 0; this.C.sound.burst('bandpass', 600, 1800, 2, 0.3, 0.3); } return true; }
    if (this.dropped?.down && this.near(this.dropped, 3)) { this.lift(); return true; }
    const u = this.stealable(); if (u) { this.steal(u); return true; }
    for (const c of this.counters || []) if (this.near(c, 3.2)) { this.shop(); return true; }
    if (this.near(this.wall, 3)) { if (this.data.agent) this.agencyCar(); else this.puzzle(); return true; }
    if (this.jsn && this.near(this.jsn, 3) && !this.tryout) { if (this.data.team) this.gameDay(); else this.startTryout(); return true; }
    const bug = this.mission?.bugs.find((q) => !q.done && this.near(q, 1.4)); if (bug && !this.mission.failed) { bug.done = true; bug.m.visible = false; this.C.sound.bell?.(0.2); const left = this.mission.bugs.filter((q) => !q.done).length; if (left) this.line(`Bug planted. <b>${left}</b> to go`, 3); else this.missionDone(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- stealing police vehicles
  stealable() {
    const P = this.C.player, W = P.walker, ch = this.C.chase; if (!ch) return null;
    for (const u of ch.police.units) { const s = u.sim; if (hyp(s.x - W.x, s.z - W.z) < 3.6 && s.speed < 3) return { unit: u, what: s.spec.corps === 'swat' ? (s.spec.mass > 7000 ? 'SWAT truck' : 'SWAT SUV') : s.spec.corps === 'guard' ? 'Guard truck' : 'police car' }; }
    for (const q of ch.sky.list) if (hyp(q.x - W.x, q.z - W.z) < (q.land ? 5 : 9) && Math.abs(q.y - W.y) < (q.land ? 3 : 9)) return { heli: q, what: 'police helicopter' };
    return null;
  }
  steal(t) {
    const { chase, player, cams, ground } = this.C, law = chase.law;
    if (t.unit) { const u = t.unit, s = u.sim; chase.police.units = chase.police.units.filter((o) => o !== u); const v = this.C.addCar({ ...s.spec, siren: s.spec.siren || 'police' }, s.spec.coat || '#1b1d20', { x: s.x, z: s.z, h: s.h, y: s.y }); v.stolen = true; player.sit(v); cams.reset(v.sim, true); law.wake(Math.min(5, Math.max(4, law.stars + 1))); this.C.toast(`You took the ${t.what}. U turns on the siren`); return; }
    const q = t.heli; chase.sky.list = chase.sky.list.filter((o) => o !== q); this.land(true); const H = this.C.helis, h = { pad: null, x: q.x, y: q.y, z: q.z, h: q.h, paint: q.paint || '#15181c', state: 'ready', sim: null, pitch: 0, roll: 0, phase: 0, t: 0 }; H.list.push(h);
    if (player.mount({ heli: h, kind: 'heli', keeper: H })) { const s = h.sim; s.place(q.x, q.z, q.h, q.y); s.floor = ground.height(q.x, q.z, q.y); s.air = s.floor < q.y - 0.5; s.rev = 1; } law.wake(5); this.C.toast('You hijacked the police helicopter');
  }

  // ---------------------------------------------------------------- the incursion
  startRift() {
    const P = this.C.player, b = P.body; this.data.tried++; this.keep(); const h = this.C.cams?.view ?? 0, px = b.x + Math.sin(h) * 70, pz = b.z + Math.cos(h) * 70, py = this.C.ground.height(px, pz, 1e4) + 150;
    const m = shapes.portal(); m.position.set(px, py, pz); m.lookAt(b.x, py, b.z); m.scale.setScalar(0.01); this.C.scene.add(m); this.rift = { m, x: px, y: py, z: pz, t: 0 }; this.doomsday = 300; this.anthem.play(); this.el.rim.style.opacity = 1;
    this.C.toast('AN INCURSION IS HAPPENING'); this.line('<b>A hole has opened in the sky.</b> Another world is pressing against this one. Fly through and stop it before the clock runs out.', 8); this.C.sound.blast(200); this.C.chase?.forgive?.();
    if (!this.mighty) { const gx = b.x + Math.sin(h) * 14, gz = b.z + Math.cos(h) * 14; this.dropped = { x: gx, z: gz, y: this.C.ground.height(gx, gz, 1e4), t: 0, down: false, p: new THREE.Vector3(px, py, pz) }; this.C.scene.attach(this.hammer); this.hammer.position.copy(this.dropped.p); }
  }
  /** The two Earths drawing together: theirs, burning, in our sky beyond the portal while the rift is open, and ours in theirs. Both grow as the clock runs down. */
  skies() {
    const open = !!this.rift && !this.rift.closing, k = open ? clamp(1 - this.doomsday / 300, 0, 1) : 0; this.planet.nearness = k;
    const show = open && !this.planet.on && !this.ending; if (show && !this.theirs) { this.theirs = globe(true); this.C.scene.add(this.theirs); } if (!this.theirs) return; this.theirs.visible = show; if (!show) return;
    const c = this.C.cam.position, r = this.rift, dx = r.x - c.x, dz = r.z - c.z, l = hyp(dx, dz) || 1, far = 2800 - k * 900; this.theirs.scale.setScalar(200 + k * 480); this.theirs.position.set(c.x + (dx / l) * far, c.y + 1100 - k * 350, c.z + (dz / l) * far); this.theirs.userData.ball.rotation.y += dt_(this) * 0.02;
  }
  /** What to do now, under the clock, and a marker on the screen at the place to do it. */
  objective() {
    const P = this.planet, live = this.C.playing(); let text = '', sub = '', at = null, tag = '';
    if (this.ending || !live) text = '';
    else if (P.on && P.broken) { text = 'Their world is coming apart'; sub = 'Hold on'; }
    else if (P.on && P.bomb) { text = `Get clear of the tower: ${Math.ceil(this.bombT)} s`; sub = 'Fly away, anywhere'; }
    else if (P.on && this.planting !== null) { text = 'Planting the bomb'; sub = 'Stay at the foot of the tower'; at = P.plantAt; tag = 'PLANT'; }
    else if (P.on) { text = 'Plant the bomb at the foot of their tower'; sub = this.nearCore() ? 'Press E now' : 'Follow the gold marker, then press E'; at = P.plantAt; tag = 'PLANT THE BOMB'; }
    else if (this.rift && !this.rift.closing && this.dropped && !this.mighty && !this.ascend) { text = 'Lift Mjolnir'; sub = 'Walk to it and press E'; at = [this.dropped.x, this.dropped.y + 1, this.dropped.z]; tag = 'MJOLNIR'; }
    else if (!this.rift && !P.on && this.mission && !this.mission.failed) { const left = this.mission.bugs.filter((q) => !q.done), W = this.C.player.walker, n = left.sort((a, b) => hyp(a.x - W.x, a.z - W.z) - hyp(b.x - W.x, b.z - W.z))[0]; text = `Plant the bugs: ${left.length} left`; sub = inShop(W.x, W.z) ? 'Stay out of the red: that is where the staff are looking. Press E on a green ring' : 'Inside Bicycle Centers of Bothell'; if (n) { at = [n.x, 14.4, n.z]; tag = 'BUG'; } }
    else if (!this.rift && !P.on) { const g = this.careers.goal(); if (g) ({ text, sub, at = null, tag = '' } = g); }
    else if (this.rift && !this.rift.closing && this.mighty && !this.ascend) { text = 'Fly into the portal'; sub = 'Y to fly, Space to climb, Shift to go faster'; at = [this.rift.x, this.rift.y, this.rift.z]; tag = 'PORTAL'; }
    const g = this.el.goal; if (text !== this.goalText) { this.goalText = text; g.innerHTML = text ? `${text}<small>${sub}</small>` : ''; } else if (text) g.querySelector('small').textContent = sub; g.style.display = text ? 'block' : 'none';
    const m = this.el.mark; if (!at) { m.style.display = 'none'; return; } const c = this.C.cam, v = V2.set(at[0], at[1], at[2]).project(c), W = innerWidth, H = innerHeight, behind = v.z > 1; let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H; if (behind) { x = W - x; y = H - 30; }
    const off = behind || x < 40 || x > W - 40 || y < 175 || y > H - 40; x = clamp(x, 40, W - 40); y = clamp(y, 175, H - 40); const d = hyp(at[0] - c.position.x, at[1] - c.position.y, at[2] - c.position.z);
    m.style.display = 'block'; m.classList.toggle('off', off); m.style.left = `${x}px`; m.style.top = `${y}px`; m.textContent = `${tag} · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}`;
  }
  /** Lifting Mjolnir: you crouch and take hold, raise it, the sky answers, and the armour comes on piece by piece. */
  lift() {
    const d = this.dropped; this.dropped = null; const W = this.C.player.walker; this.ascend = { t: 0, x: W.x, y: W.y, z: W.z, h: W.h, d, shown: 0 }; this.play('grab'); W.h = Math.atan2(d.x - W.x, d.z - W.z); this.line('<b>Worthy.</b>', 3);
    this.C.sound.burst('lowpass', 120, 600, 2.2, 0.6, 1.2);
  }
  pieces() { const K = this.kit; return [K.greaves[0], K.greaves[1], K.belt, K.bracers[0], K.bracers[1], K.chest, K.shoulders[0], K.shoulders[1], this.cape, K.helm]; }
  stepAscend(dt) {
    const A = this.ascend; if (!A) return; const was = A.t; A.t += dt; const t = A.t, P = this.C.player, W = P.walker, F = P.figure, up = t < 0.6 ? 0 : t < 1.4 ? ease((t - 0.6) / 0.8) * 1.4 : t < 2.9 ? 1.4 + Math.sin(t * 3) * 0.06 : Math.max(0, 1.4 * (1 - (t - 2.9) / 0.25));
    W.x = A.x; W.z = A.z; W.h = A.h; W.vx = W.vz = W.vy = 0; W.y = A.y + up; W.air = false; F.root.position.set(A.x, A.y + up - 0.07, A.z); F.root.rotation.y = A.h;
    if (was < 0.6 && t >= 0.6) { // it comes up
      this.data.mighty = true; this.keep(); this.hand = 'hands'; this.dress(); this.armour(F); for (const o of this.pieces()) { o.userData.s0 ??= o.scale.x; o.scale.setScalar(0.001); } this.play('raise'); this.hammer.userData.rune.opacity = 1;
      const h = this.handAt(); this.bolts.strike([h.x, h.y + 160, h.z], [h.x, h.y, h.z]); this.C.sound.crack?.(1); this.C.cams?.shake?.(0.3); this.ringWave(A.x, A.y + 0.2, A.z, '#bfe3ff');
    }
    if (t > 0.6 && t < 2.9) { this.hammer.userData.rune.opacity = 1; if ((A.zap = (A.zap || 0) - dt) < 0) { A.zap = 0.13 + Math.random() * 0.1; const h = this.handAt(); this.bolts.strike([h.x + (Math.random() - 0.5) * 40, h.y + 120 + Math.random() * 60, h.z + (Math.random() - 0.5) * 40], [h.x, h.y + 0.3, h.z]); if (Math.random() < 0.4) this.C.sound.crack?.(1); } if (Math.random() < dt * 30) { const h = this.handAt(); this.C.effects.puff(h.x, h.y, h.z, { r: 0.25, grow: 1.4, life: 0.4, c: '#bfe3ff', glow: true }); } }
    // the armour: each piece grows out of the light where it is worn
    const list = this.pieces(); list.forEach((o, i) => { const at = 1.25 + i * 0.16, u = clamp((t - at) / 0.28, 0, 1); if (t < 0.6) return; const s0 = o.userData.s0 ?? 1, pop = u < 1 ? Math.sin(u * Math.PI) * 0.25 + u : 1; o.scale.setScalar(Math.max(0.001, s0 * pop)); if (was < at && t >= at) { const p = o.getWorldPosition(V2); this.C.effects.flash(p.x, p.y, p.z, 0.12); for (let k = 0; k < 5; k++) this.C.effects.puff(p.x, p.y, p.z, { r: 0.1, grow: 0.7, life: 0.35, c: '#ffe6a8', glow: true }); this.C.sound.thud(2); } });
    if (was < 2.9 && t >= 2.9) { this.boomAt(A.x, A.y + 0.3, A.z, 1.5, false); this.ringWave(A.x, A.y + 0.3, A.z, '#bfe3ff'); for (let i = 0; i < 6; i++) this.bolts.strike([A.x + (Math.random() - 0.5) * 50, A.y + 160, A.z + (Math.random() - 0.5) * 50], [A.x, A.y + 0.2, A.z]); this.C.cams?.shake?.(0.5); this.C.sound.crack?.(1); }
    if (t >= 3.2) { for (const o of list) o.scale.setScalar(o.userData.s0 ?? 1); this.ascend = null; W.place(A.x, A.z, A.h, A.y); this.C.vitals.reset?.(); this.C.toast('You are worthy. Mjolnir is yours for the rest of this run'); this.line('<b>Y</b> to fly. Fly up into the portal. <b>Click</b> swings the hammer, hold and let go to throw it, <b>right mouse</b> calls lightning. Tab shows every key.', 9); }
  }
  stepRift(dt) {
    const r = this.rift; if (!r) return; r.t += dt; const s = Math.min(1, r.t / 3); r.m.scale.setScalar(r.closing ? Math.max(0.01, 1 - (r.t - r.closing) / 3) : s); r.m.userData.disc.rotation.z += dt * 1.2; r.m.userData.ring.rotation.z -= dt * 0.4; if (Math.random() < dt * 0.8) this.bolts.strike([r.x + (Math.random() - 0.5) * 50, r.y, r.z + (Math.random() - 0.5) * 50], [r.x + (Math.random() - 0.5) * 200, this.C.ground.height(r.x, r.z, 1e4), r.z + (Math.random() - 0.5) * 200]);
    if (r.closing && r.t - r.closing > 3) { r.m.removeFromParent(); this.rift = null; this.el.rim.style.opacity = 0; return; }
    const d = this.dropped; if (d && !d.down) { d.t += dt; const k = Math.min(1, d.t / 4); d.p.set(r.x + (d.x - r.x) * k, r.y + (d.y + 0.4 - r.y) * k, r.z + (d.z - r.z) * k); this.hammer.position.copy(d.p); this.hammer.rotation.set(0, d.t * 3, 0); if (k >= 1) { d.down = true; this.hammer.position.set(d.x, d.y + 0.42, d.z); this.hammer.rotation.set(0, 0, 0); this.bolts.strike([d.x, d.y + 160, d.z], [d.x, d.y, d.z]); this.boomAt(d.x, d.y, d.z, 1.4, false); this.debris.burst(d.x, d.y, d.z, { n: 30, size: 0.3 }); this.line('Something fell out of the portal. <b>Walk to it and press E.</b>', 8); } }
    if (d?.down) this.hammer.userData.rune.opacity = 0.5 + 0.5 * Math.sin(r.t * 4);
    const W = this.C.player.walker; if (!r.closing && this.flying && !this.planet.on && hyp(W.x - r.x, W.y - r.y, W.z - r.z) < 26) this.toPlanet();
  }
  toPlanet() {
    const r = this.rift, { ground: g, w, roads, traffic, people, cams, chase, scene } = this.C; this.flashOut();
    // the other Bothell: the key place furthest from here, and an open clearing near it for their tower
    const keys = (this.C.keyPlaces || []).filter((k) => k.x > w.bounds[0] + 300 && k.x < w.bounds[2] - 300 && k.z > w.bounds[1] + 300 && k.z < w.bounds[3] - 300), cs = w.buildings.map((b) => [b[6][0] / 10, b[6][1] / 10]), busy = (k) => cs.reduce((n, c) => n + (hyp(c[0] - k.x, c[1] - k.z) < 260), 0), far = keys.find((k) => /McMenamins|Library/.test(k.name)) || keys.map((k) => [k, busy(k)]).sort((a, b) => b[1] - a[1])[0]?.[0] || { x: r.x + 900, z: r.z };
    let spot = null; for (let i = 0; i < 260 && !spot; i++) { const a = i * 2.399, d = 20 + i * 1.6, x = far.x + Math.cos(a) * d, z = far.z + Math.sin(a) * d, y = g.height(x, z, terrain(w, x, z)); let open = !g.hit(x, z, 16, y); for (let k = 0; k < 12 && open; k++) { const q = (k / 12) * 6.283; if (this.buildingAt(x + Math.cos(q) * 18, z + Math.sin(q) * 18, y + 1) >= 0) open = false; } if (open) spot = { x, z }; } spot ||= { x: far.x, z: far.z };
    const fires = []; for (const [i, b] of w.buildings.entries()) { if (fires.length > 9) break; const p = b[6]; const bx = p[0] / 10, bz = p[1] / 10, d = hyp(bx - spot.x, bz - spot.z); if (d > 60 && d < 420 && (i * 7919) % 5 === 0) fires.push({ x: bx, z: bz, y: terrain(w, bx, bz) + Math.max(3, b[1] / 10), r: 4 }); }
    const arrive = this.planet.open(spot.x, spot.z, fires), W = this.C.player.walker; this.moving = true; W.x = arrive.x; W.y = arrive.y; W.z = arrive.z; W.h = Math.atan2(spot.x - arrive.x, spot.z - arrive.z); this.v.set(0, 0, 0); cams?.reset?.(W, false); this.moving = false;
    chase?.forgive?.(); traffic.max = 0; traffic.list = []; people.max = 0; people.list = []; this.sun = scene.children.find((o) => o.isDirectionalLight); this.hemi = scene.children.find((o) => o.isHemisphereLight); this.el.rim.style.opacity = 1;
    this.planet.fate = 'destroy'; this.planting = null; this.bombT = 0;
    this.lines([['Incursion', "This is Bothell. <b>Not ours.</b> Their world is pressing into ours, and that tower holds it here."], ['Incursion', '<b>Plant the bomb at the foot of the tower.</b> Their soldiers and the Void will fight you. If the clock runs out, our world is the one that goes.']], 6);
  }
  /** Back from the other Bothell: our sky, our traffic and people, and their damage undone. */
  leaveMirror() {
    const { ground: g, world, effects } = this.C; this.planet.close(); this.C.restoreSky(); this.C.restoreQuality?.(); for (const [i, passed] of this.altRazed) { this.razed.delete(i); if (!passed) g.pass.delete(i); world.unraze?.(i); } this.altRazed.clear(); this.fires = []; effects.puffs.length = 0; this.el.rim.style.opacity = this.ending ? 1 : 0;
  }
  nearCore() { if (!this.planet.on || this.planet.bomb || this.planet.broken) return false; const [x, y, z] = this.planet.coreAt, W = this.C.player.walker; return hyp(W.x - x, W.z - z) < 24 && W.y - y < 25; }
  coreHit() { this.line(this.planet.bomb ? 'The bomb is set. <b>Get out!</b>' : 'The core shrugs it off. <b>Fly up to it and press E</b> to plant the bomb', 3); }
  outcome(fate) { this.data.planet = fate; this.keep(); const reward = 25000; this.pay(reward); this.C.toast(`The other Earth is gone, and ours is safe. ${money(reward)}`); }
  pay(n) { const s = this.C.save; if (s.mode === 'campaign') s.slot.career.cash += n; else s.slot.purse = (s.slot.purse || 0) + n; s.write(); }
  stepPlanet(dt) {
    const P = this.planet; if (!P.on) return; const W = this.C.player.walker;
    if (this.C.chase?.law.stars) this.C.chase.forgive(); P.update(dt, W, this.C.cam, { fire: (f) => { const a = Math.random() * 6.283, r = Math.random() * f.r; this.C.effects.puff(f.x + Math.cos(a) * r, f.y, f.z + Math.sin(a) * r, Math.random() < 0.45 ? { r: 1.2, grow: 2.5, life: 1.1, vy: 3, c: ['#ffb347', '#ff7a2a', '#ff5a1a'][Math.floor(Math.random() * 3)], glow: true } : { r: 2, grow: 7, life: 5, vy: 4, c: '#2e2a28' }); }, bolt: (a, b, me) => { this.C.effects.shot(a, b, '#ff2a4a', 0.07); this.C.effects.flash(b[0], b[1], b[2], 0.45); this.C.sound.shot(hyp(a[0] - W.x, a[2] - W.z), true); if (me) { this.C.vitals.harm(this.mighty ? 2 : 5, 'The other Earth fought back'); this.C.sound.smack(3); } else this.C.effects.puff(b[0], b[1], b[2], { r: 0.6, grow: 1.6, life: 0.8, c: '#ff4060', glow: true }); } });
    if (this.planting !== null && !P.bomb) { if (!this.nearCore()) { this.planting = null; this.line('Stay at the foot of the tower to plant the bomb', 2); } else { this.planting += dt; const k = Math.min(1, this.planting / 2.5); this.line(`Planting <b>${'■'.repeat(Math.round(k * 10))}${'□'.repeat(10 - Math.round(k * 10))}</b>`, 0.4); W.vx = W.vz = 0; this.v.multiplyScalar(0.8); if (k >= 1) { P.plant(); this.planting = null; this.bombT = 45; P.home.visible = true; this.C.cams?.shake?.(0.2); this.C.sound.bell?.(1); this.line('<b>Bomb planted. 45 seconds.</b> Get clear of the tower!', 6); } } }
    if (P.bomb && !P.broken && (this.bombT -= dt) <= 0) { const [cx, cy, cz] = P.coreAt; P.breakUp(); this.flashOut(); this.C.sound.blast(0); this.C.sound.blast(40); this.C.cams?.shake?.(0.7); this.boomAt(cx + 15, cy, cz, 4, false); for (let i = 0; i < 6; i++) this.bolts.strike([cx + (Math.random() - 0.5) * 80, cy + 400, cz + (Math.random() - 0.5) * 80], [cx, cy + 60, cz]); this.outcome('destroyed'); this.doom = 7; this.line('<b>The tower is coming down.</b> Their world is coming apart.', 6); }
    if (P.broken) { this.C.cams?.shake?.(0.05); if (Math.random() < dt * 5) { const a = Math.random() * 6.283, r = 40 + Math.random() * 300, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, y = this.C.ground.height(x, z, 1e4); this.C.effects.blast(x, y, z, 3); this.C.sound.blast(r * 0.6); } if ((this.doom -= dt) < 0) { this.C.toast('Their world folded up and threw you home'); this.home(); return; } }
    const h = P.homeAt; if (P.home.visible && hyp(W.x - h[0], W.y - h[1], W.z - h[2]) < 26) { if (!P.broken) { this.away = this.bombT; } this.home(); }
  }
  /** The clock ran out before the bomb went in: the other Earth comes down on this one. */
  earthEnd() {
    if (this.ending) return; this.ending = { t: 0, boom: 0 }; const b = this.C.player.body, m = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), new THREE.MeshStandardMaterial({ color: '#4b2a6b', emissive: '#2a0d3a', roughness: 0.9 })); m.position.set(b.x + 3000, b.y + 6000, b.z - 6000); this.C.scene.add(m); this.ending.m = m; this.el.rim.style.opacity = 1;
    this.C.toast('TIME IS UP'); this.line('<b>The other Earth is falling into ours.</b>', 9); if (this.planet.on) { this.leaveMirror(); const r = this.rift, W = this.C.player.walker; if (r) { W.x = r.x; W.y = r.y - 40; W.z = r.z; } }
  }
  stepEnding(dt) {
    const E = this.ending; if (!E) return; E.t += dt; const b = this.C.player.body, k = Math.min(1, E.t / 10); E.m.position.set(b.x + 3000 * (1 - k), b.y + 6000 * (1 - k) + 1200, b.z - 6000 * (1 - k)); E.m.rotation.y += dt * 0.05; this.C.cams?.shake?.(0.05 + k * 0.25);
    if ((E.boom -= dt) < 0) { E.boom = 0.5 - k * 0.4; const a = Math.random() * 6.283, r = 30 + Math.random() * 250, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, y = this.C.ground.height(x, z, 1e4); this.C.effects.blast(x, y, z, 3); this.bolts.strike([x, y + 300, z], [x, y, z]); this.C.sound.blast(r * 0.5); const i = this.buildingAt(x, z, y + 2); if (i >= 0) this.raze(i); }
    if (E.t > 10 && !E.over) { E.over = true; const f = this.el.flash; f.style.transition = 'opacity 1.5s'; f.style.opacity = 1; this.anthem.stop(1); setTimeout(() => this.open('<h2>The world is gone</h2><p>The incursion ran out of time and the other Earth destroyed this one. This run is over.</p><p><button data-r>Start again</button></p>', (p) => { p.onclick = (e) => { if (e.target.dataset.r !== undefined) this.restart(); }; }), 1600); this.panelKeys = (e) => { if (e.code === 'Enter') this.restart(); }; }
  }
  /** A new run: this mode's progress (or this campaign file's) is wiped, and the page starts over. */
  restart() { this.data = freshLegend(); this.keep(); try { this.C.save.reset(); } catch { /* nothing kept */ } location.reload(); }
  home() {
    this.flashOut(); this.leaveMirror(); const r = this.rift, W = this.C.player.walker; this.moving = true; if (r) { W.x = r.x; W.y = r.y - 40; W.z = r.z; r.closing = r.t; } this.v.set(0, 0, 0); this.C.cams?.reset?.(W, false); this.moving = false; this.anthem.stop(4); this.data.rift = true; this.keep(); this.C.toast(this.data.planet === 'saved' ? 'Home. The other Earth is safe, and so is this one' : 'Home. The incursion is over');
  }
  flashOut() { const f = this.el.flash; f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = 'opacity 1.4s'; f.style.opacity = 0; }); this.C.sound.blast(0); }
  /** The island's sky, laid over whatever the clock painted. */
  planetSky() { const s = this.C.sky?.material?.uniforms, fog = this.C.scene.fog; if (s) { s.top.value.set('#2a0906'); s.hor.value.set('#a63a18'); s.sunC.value.set('#ff8a4a'); s.cloud.value = 0.9; } if (fog) { fog.color.set('#5a2212'); fog.near = 60; fog.far = 1100; } if (this.sun) { this.sun.color.set('#ff8a4a'); this.sun.intensity = 0.6; } if (this.hemi) { this.hemi.color.set('#b0503a'); this.hemi.groundColor.set('#2a1210'); this.hemi.intensity = 0.4; } }

  // ---------------------------------------------------------------- the Secret Service
  puzzle() {
    let grid = scramble(), moves = 0; const start = grid.slice(), code = cipher(); let wrong = 0;
    const stage1 = () => { this.open(`<h2>The wall</h2><p>Every tile you press flips itself and the tiles above, below, left and right of it. Make the whole wall dark.</p><div class="grid">${grid.map((v, i) => `<button data-i="${i}" class="${v ? 'on' : ''}"></button>`).join('')}</div><p>Moves: <b>${moves}</b> <button data-r>Start again</button> <button data-x>Walk away</button></p>`, (p) => { p.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) { this.shut(); return; } if (b.dataset.r !== undefined) { grid = start.slice(); moves = 0; stage1(); return; } if (b.dataset.i !== undefined) { grid = press(grid, +b.dataset.i); moves++; this.C.sound.thud?.(1); if (solved(grid)) stage2(); else stage1(); } }; }); };
    const stage2 = () => { this.open(`<h2>The wall opens</h2><p>A plate slides back. Behind it, a line of letters, each one moved along the alphabet by the same amount:</p><div class="code">${code.text}</div><p>Type the last word as it really reads.${wrong >= 2 ? ` <br><i>Hint: the first word is ${code.plain.split(' ')[0]}.</i>` : ''}${wrong >= 4 ? ` <i>Each letter moved ${code.k} places.</i>` : ''}</p><p><input autocomplete="off" spellcheck="false"> <button data-ok>Answer</button> <button data-x>Walk away</button></p>${wrong ? `<p style="color:#ff8a7a">Not that. (${wrong})</p>` : ''}`, (p) => { const inp = p.querySelector('input'); setTimeout(() => inp.focus(), 50); const go = () => { if (answers(code, inp.value)) { this.shut(); this.recruited(); } else { wrong++; stage2(); } }; p.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) this.shut(); if (b.dataset.ok !== undefined) go(); }; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); }; }); };
    stage1();
  }
  recruited() {
    this.data.agent = 1; this.keep(); const W = this.C.player.walker, x = W.x + Math.sin(W.h + 2) * 2.2, z = W.z + Math.cos(W.h + 2) * 2.2; if (this.agent) this.drop(this.agent); this.agent = this.npc({ ...anyLook(5), top: 7, legs: 3, shoes: 3, glasses: 3, hat: 0, bag: 0, suit: { topColour: '#101216', legsColour: '#101216' } }, x, this.C.ground.height(x, z, W.y + 1), z, Math.atan2(W.x - x, W.z - z), 'Agent Reyes'); this.agent.t = 22;
    const [dx, dz] = shopOut(0, 2); this.lines([['Agent Reyes', 'Nobody has solved that wall in eleven years. The Secret Service could use somebody like you.'], ['Agent Reyes', 'First job: get inside Bicycle Centers of Bothell and plant three bugs. Do not let the staff see you.'], ['Agent Reyes', 'Do it and you get a badge, and a car with a few extras.']]);
    this.mission = { bugs: this.bugSpots().map(([x2, z2]) => { const m = shapes.ringMark(0.5, '#5bff8a'); m.position.set(x2, 13.86 + 0.12, z2); this.C.scene.add(m); return { x: x2, z: z2, m, done: false }; }), sus: 0, failed: false, out: 0, cones: this.cones() };
    this.C.setRoute?.({ x: dx, z: dz, name: 'Bicycle Centers of Bothell' });
  }
  lines(list, secs = 5) { list.forEach(([who, t], i) => setTimeout(() => this.line(`<b>${who}:</b> ${t}`, secs), i * secs * 1000)); }
  /** Where each of the staff can see: a red wedge on the shop floor, so it is clear where not to be. */
  cones() { const out = []; for (const c of crew()) { const g = new THREE.Mesh(new THREE.CircleGeometry(SEE_R, 28, c.h - Math.PI / 2 - SEE_A, SEE_A * 2), new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.32, depthWrite: false })); g.rotation.x = -Math.PI / 2; g.position.set(c.x, 13.86 + 0.04, c.z); this.C.scene.add(g); out.push(g); } return out; }
  seenBy(x, z) { let look = 0; for (const c of crew()) { const d = hyp(x - c.x, z - c.z); if (d > SEE_R) continue; const a = Math.abs(wrap(Math.atan2(x - c.x, z - c.z) - c.h)); if (a < SEE_A) look = Math.max(look, 1.2 - d / SEE_R); } return look; }
  /** Three places for the bugs that nobody is looking at, well apart, on open floor. */
  bugSpots() {
    const g = this.C.ground, ok = []; for (let a = -6.5; a <= 6.5; a += 0.7) for (let b = -10.5; b <= 4.5; b += 0.7) { const [x, z] = shopOut(a, b); if (!inShop(x, z) || g.hit(x, z, 0.35, 13.86 + 0.4)) continue; if (crew().some((c) => hyp(x - c.x, z - c.z) < 2.4)) continue; let safe = true; for (const c of crew()) { const d = hyp(x - c.x, z - c.z), q = Math.abs(wrap(Math.atan2(x - c.x, z - c.z) - c.h)); if (d < SEE_R + 1.2 && q < SEE_A + 0.35) safe = false; } if (safe) ok.push([x, z]); }
    if (ok.length < 3) return [[-5.2, -2.6], [5.6, -6.6], [0.6, -9.0]].map(([a, b]) => shopOut(a, b)); const pick = [ok[Math.floor(ok.length / 2)]]; while (pick.length < 3) { let best = null, bd = -1; for (const q of ok) { const d = Math.min(...pick.map((p) => hyp(p[0] - q[0], p[1] - q[1]))); if (d > bd) { bd = d; best = q; } } pick.push(best); } return pick;
  }
  stepMission(dt) {
    const M = this.mission; if (!M) return; const W = this.C.player.walker, inside = inShop(W.x, W.z); for (const q of M.bugs) if (!q.done) { q.m.visible = !M.failed; q.m.material.opacity = 0.5 + 0.4 * Math.sin(this.t * 5); }
    if (!inside) { if (M.failed && (M.out += dt) > 3) { M.failed = false; M.sus = 0; M.out = 0; for (const q of M.bugs) { q.done = false; } this.C.toast('Try again: the bugs have to go in without anybody seeing'); } return; }
    if (M.failed) return; const look = this.seenBy(W.x, W.z), still = hyp(W.vx || 0, W.vz || 0) < 0.4; for (const c of M.cones) c.material.opacity = look ? 0.5 : 0.32;
    M.sus = clamp(M.sus + (look ? look * dt * (still ? 0.22 : 0.45) : -dt * 0.4), 0, 1); if (look || M.sus > 0.05) this.line(`Suspicion <b>${'■'.repeat(Math.round(M.sus * 8))}${'□'.repeat(8 - Math.round(M.sus * 8))}</b>`, 0.6);
    if (M.sus >= 1) { M.failed = true; this.line('<b>Andy:</b> Hey, what are you doing back there? <br>Mission failed. Walk out and come back. Keep out of the red.', 5); }
  }
  missionDone() {
    for (const q of this.mission.bugs) q.m.removeFromParent(); for (const c of this.mission.cones || []) { c.removeFromParent(); c.geometry.dispose(); c.material.dispose(); } this.mission = null; this.data.agent = 2; this.keep(); this.pay(3000);
    this.C.toast('Mission complete: $3,000'); this.lines([['Agent Reyes', 'Clean work. Welcome to the Secret Service.'], ['Agent Reyes', 'Press 0 to show your badge when the police are after you. Agency cars wait by the wall at Cascadia.']], 6);
  }
  agencyCar() {
    const { w, ground, roads, player, cams } = this.C, W = player.walker, at = arriveByCar(w, ground, roads, W.x, W.z, ''); if (!at) { this.C.toast('No road near enough for the car'); return; }
    const v = this.C.addCar(AGENCY, '#0b0c0e', at); v.keepsake = true; player.sit(v); cams.reset(v.sim, true); this.C.toast('Agency car: 1 missile, 2 mine, 3 spikes, 4 smoke, U siren');
  }
  gadget(n) {
    if (this.cool.gadget > 0) return; const s = this.C.player.car.sim, f = Math.sin(s.h), g = Math.cos(s.h);
    if (n === 1) { this.cool.gadget = 0.7; const p = new THREE.Vector3(s.x + f * 3, s.y + 1.4, s.z + g * 3), v = new THREE.Vector3(f, 0.02, g).multiplyScalar(90 + Math.max(0, s.vf)); const prey = [...this.targets()].filter((t) => ['police', 'traffic', 'heli', 'jet'].includes(t.kind)).map((t) => ({ t, d: hyp(t.x - s.x, t.z - s.z), a: Math.abs(wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.h)) })).filter((q) => q.d < 300 && q.a < 0.6).sort((a, b) => a.d - b.d)[0]; this.missiles.push({ p, v, t: 0, life: 6, speed: 110, turn: 3, prey: prey?.t.ref || null, mine: true, mesh: this.missileMesh() }); this.C.sound.burst('lowpass', 900, 200, 0.7, 0.5, 0.5); return; }
    const back = [s.x - f * 4, s.y, s.z - g * 4]; this.cool.gadget = 1.2;
    if (n === 2) { const m = shapes.mine(); m.position.set(back[0], this.C.ground.height(back[0], back[2], s.y + 1), back[2]); this.C.scene.add(m); this.traps.push({ kind: 'mine', x: back[0], z: back[2], y: m.position.y, m, t: 0 }); this.C.toast('Mine dropped'); }
    if (n === 3) { const m = shapes.spikes(); m.position.set(back[0], this.C.ground.height(back[0], back[2], s.y + 1), back[2]); m.rotation.y = s.h + Math.PI / 2; this.C.scene.add(m); this.traps.push({ kind: 'spikes', x: back[0], z: back[2], y: m.position.y, m, t: 0 }); this.C.toast('Spikes dropped'); }
    if (n === 4) { this.cool.gadget = 6; for (let i = 0; i < 4; i++) this.C.effects.smoke(back[0] - f * i * 3, s.y + 0.5, back[2] - g * i * 3, 10, 2.4, '#d9d9d6'); const L = this.C.chase.law; if (L.stars) { L.seen = false; L.unseen = Math.max(L.unseen || 0, 4); } this.C.toast('Smoke screen'); }
  }
  stepTraps(dt) {
    for (const q of this.traps) { q.t += dt; if (q.used) continue; for (const t of [...this.targets()]) { if (t.kind !== 'police' && t.kind !== 'traffic') continue; if (hyp(t.x - q.x, t.z - q.z) > (q.kind === 'spikes' ? 2.4 : 2.2)) continue; if (q.kind === 'mine') { q.used = true; this.boomAt(q.x, q.y + 0.4, q.z, 1.6, true); break; } if (t.kind === 'police' && !t.ref.spiked) { const s = t.ref.sim; t.ref.spiked = true; s.spec = { ...s.spec, mu: s.spec.mu * 0.5, top: 11 }; s.vf *= 0.6; this.C.sound.thud(5); } } }
    for (const q of this.traps) if (q.used || q.t > 150) q.m.removeFromParent(); this.traps = this.traps.filter((q) => !q.used && q.t <= 150);
  }

  // ---------------------------------------------------------------- JSN's football team
  startTryout() {
    if (!this.near(this.jsn, 3.5)) return; this.lines([['JSN', "Yo! I'm putting a squad together at Pop Keeney. Northshore football."], ['JSN', `Catch ${TRYOUT.need} of my ${TRYOUT.throws} passes and you're in. Run under the yellow ring.`]], 4);
    this.tryout = { n: 0, caught: 0, ball: null, wait: 6, mesh: shapes.football(), ring: shapes.ringMark(1.3) }; this.C.scene.add(this.tryout.mesh, this.tryout.ring); this.tryout.mesh.visible = this.tryout.ring.visible = false;
  }
  stepTryout(dt) {
    const T = this.tryout; if (!T) return; const W = this.C.player.walker, J = this.jsn; if (hyp(W.x - J.x, W.z - J.z) > 70) { this.endTryout(); this.C.toast('You walked away from the tryout'); return; }
    if (!T.ball) { if ((T.wait -= dt) > 0) return; if (T.n >= TRYOUT.throws) { this.tryoutResult(); return; } const lx = -31.2 + (Math.random() - 0.5) * 3, lz = -40 + 12 + Math.random() * 18, [X, Z] = fieldOut(lx, lz), Y = this.C.ground.height(X, Z, FIELD_Y + 2), d = hyp(X - J.x, Z - J.z); T.ball = { a: [J.x, J.y + 1.9, J.z], b: [X, Y + 1.2, Z], t: 0, T: 0.9 + d / 17, top: 2 + d * 0.16 }; T.n++; J.act = { name: 'throw', t: 0, side: -1 }; J.F.root.rotation.y = Math.atan2(X - J.x, Z - J.z); T.ring.position.set(X, Y + 0.05, Z); T.ring.visible = T.mesh.visible = true; this.C.sound.whistle?.(0.5, 0.2); return; }
    const B = T.ball; B.t += dt; const k = Math.min(1, B.t / B.T), x = B.a[0] + (B.b[0] - B.a[0]) * k, z = B.a[2] + (B.b[2] - B.a[2]) * k, y = B.a[1] + (B.b[1] - B.a[1]) * k + 4 * B.top * k * (1 - k); T.mesh.position.set(x, y, z); T.mesh.lookAt(B.b[0], y - 0.5, B.b[2]); T.mesh.rotateZ(B.t * 12);
    if (k > 0.55 && hyp(W.x - x, W.z - z) < 1.4 && Math.abs(W.y + 1.2 - y) < 1.3) { T.caught++; T.ball = null; T.wait = 1.6; T.ring.visible = T.mesh.visible = false; this.line(`<b>JSN:</b> ${['Nice hands!', "That's what I'm talking about!", 'Money!', 'Clean catch!'][T.caught % 4]} (${T.caught} of ${T.n})`, 2); this.C.sound.thud(2); return; }
    if (k >= 1) { T.ball = null; T.wait = 1.6; T.ring.visible = T.mesh.visible = false; this.line(`<b>JSN:</b> Incomplete. (${T.caught} of ${T.n})`, 2); }
  }
  tryoutResult() { const T = this.tryout, ok = madeTeam(T.caught); this.endTryout(); if (ok) { this.data.team = true; this.keep(); this.pay(500); this.lines([['JSN', `${T.caught} catches. You're on the team! Welcome to JSN's Herons.`], ['JSN', 'Talk to me any time to suit up for game day.']], 4); this.C.toast('You made the team: $500 signing bonus'); } else this.line(`<b>JSN:</b> ${T.caught} of ${TRYOUT.throws}. Not yet. Come back and run it again.`, 5); }
  endTryout() { const T = this.tryout; if (!T) return; T.mesh.removeFromParent(); T.ring.removeFromParent(); this.tryout = null; }
  gameDay() { const A = this.C.arena; TEAMS[0].name = "JSN's Herons"; if (!A?.game) { this.C.toast('There is no game on the field right now'); return; } A.quit?.(null); A.join(0); this.line("<b>JSN:</b> Let's go! You're under centre. Find the yellow ring.", 5); }

  // ---------------------------------------------------------------- jets, missiles and helicopter rockets
  stepAir(dt) {
    const { chase, player, scene, sound } = this.C, law = chase?.law, p = player.body; if (!law) return; const stars = law.on ? law.stars : 0; this.five = stars >= 5 ? this.five + dt : 0;
    if (this.five > 25 && (this.jetT -= dt) < 0 && this.jets.length < 2 && !this.planet.on) { this.jetT = 20 + Math.random() * 10; const a = Math.random() * 6.283, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), y = Math.max(p.y, this.C.ground.height(p.x, p.z, 1e4)) + 140, m = shapes.jet(); const j = { p: new THREE.Vector3(p.x - d.x * 1800, y, p.z - d.z * 1800), v: d.multiplyScalar(130), fired: false, t: 0, mesh: m, roared: false }; scene.add(m); this.jets.push(j); chase.sign?.('Fast movers inbound. Weapons free', 'National Guard', 5); }
    for (const j of this.jets) { j.t += dt; j.p.addScaledVector(j.v, dt); j.mesh.position.copy(j.p); j.mesh.lookAt(V.copy(j.p).add(j.v)); j.mesh.userData.burn.scale.y = 0.8 + Math.random() * 0.5; const d = hyp(j.p.x - p.x, j.p.z - p.z); if (!j.roared && d < 700) { j.roared = true; sound.burst('lowpass', 520, 90, 0.5, 0.8, 4); sound.burst('bandpass', 1400, 300, 0.8, 0.35, 3); } if (!j.fired && d < 900 && stars >= 5) { j.fired = true; for (const s of [-3, 3]) { const q = new THREE.Vector3(j.v.z, 0, -j.v.x).normalize().multiplyScalar(s).add(j.p); q.y -= 1.5; this.missiles.push({ p: q, v: j.v.clone(), t: 0, life: 9, speed: 150, turn: 1.6, prey: 'me', mesh: this.missileMesh() }); } } }
    for (const j of this.jets) if (j.t > 30) j.mesh.removeFromParent(); this.jets = this.jets.filter((j) => j.t <= 30);
    if (stars >= 4 && law.seen) for (const q of chase.sky.list) { if (q.leaving || q.land) continue; q.rk = (q.rk ?? 4 + Math.random() * 4) - dt; if (q.rk < 0 && q.near < 380) { q.rk = 6 + Math.random() * 6; const from = new THREE.Vector3(q.x, q.y - 1.2, q.z), dir = new THREE.Vector3(p.x - q.x, p.y - q.y, p.z - q.z).normalize(); this.missiles.push({ p: from, v: dir.multiplyScalar(60), t: 0, life: 8, speed: 95, turn: 2.2, prey: 'me', mesh: this.missileMesh() }); sound.burst('lowpass', 800, 200, 0.7, 0.45, 0.5); chase.sign?.('Firing!', 'Air support', 2); } }
    // now and then, a helicopter sets down near somebody on foot to drop a team: and can be taken
    if (stars >= 4 && player.walking && !this.flying) for (const q of chase.sky.list) { if (q.land || q.leaving) continue; q.landT = (q.landT ?? 30 + Math.random() * 30) - dt; if (q.landT < 0) { q.landT = 60 + Math.random() * 40; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, r = 25 + Math.random() * 20, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = this.C.ground.height(x, z, p.y + 2); if (!this.C.ground.hit(x, z, 6, y) && Math.abs(y - p.y) < 4 && this.buildingAt(x, z, y + 1) < 0) { q.land = { x, z, y, t: 14 }; chase.sign?.('Setting down. Team going in', 'Air support', 4); break; } } } }
    for (const m of this.missiles) this.stepMissile(m, dt); this.missiles = this.missiles.filter((m) => !m.gone);
    for (const r of this.rockets) this.stepRocket(r, dt); this.rockets = this.rockets.filter((r) => !r.gone);
  }
  stepMissile(m, dt) {
    m.t += dt; const p = this.C.player.body, prey = m.prey === 'me' ? { x: p.x, y: p.y + 0.8, z: p.z } : m.prey ? (m.prey.sim || m.prey.p || m.prey) : null; if (prey && m.t > 0.25) { const want = V.set(prey.x - m.p.x, (prey.y ?? m.p.y) + 0.8 - m.p.y, prey.z - m.p.z).normalize().multiplyScalar(m.speed); m.v.lerp(want, Math.min(1, dt * m.turn)); } else m.v.setLength(m.speed);
    const a = [m.p.x, m.p.y, m.p.z]; m.p.addScaledVector(m.v, dt); m.mesh.position.copy(m.p); m.mesh.lookAt(V2.copy(m.p).add(m.v)); if (Math.random() < dt * 40) this.C.effects.puff(a[0], a[1], a[2], { r: 0.25, grow: 1.4, life: 1.6, vy: 0.3, c: '#cfcac2' });
    const fl = this.floorAt(m.p.x, m.p.z, m.p.y), bd = this.buildingAt(m.p.x, m.p.z, m.p.y), me = m.prey === 'me' && hyp(m.p.x - p.x, m.p.y - p.y - 0.8, m.p.z - p.z) < 4.5, hit = !me && m.mine ? this.along(a, [m.p.x, m.p.y, m.p.z], 1.2).filter((t) => t.kind !== 'person')[0] : null;
    if (m.p.y < fl + 0.3 || bd >= 0 || me || hit || m.t > m.life) { m.gone = true; m.mesh.removeFromParent(); this.boomAt(m.p.x, Math.max(fl, m.p.y), m.p.z, 1.7, !m.mine, true); if (hit) this.wreck(hit, [m.v.x, m.v.y, m.v.z]); }
  }
  stepRocket(r, dt) {
    r.t += dt; const a = [r.p.x, r.p.y, r.p.z]; r.v.y -= dt * 1.5; r.p.addScaledVector(r.v, dt); r.mesh.position.copy(r.p); r.mesh.lookAt(V2.copy(r.p).add(r.v)); if (Math.random() < dt * 50) this.C.effects.puff(a[0], a[1], a[2], { r: 0.2, grow: 1.2, life: 1.2, vy: 0.2, c: '#bdb8b0' });
    const W = this.C.player.walker, hit = this.along(a, [r.p.x, r.p.y, r.p.z], 0.6).filter((t) => hyp(t.x - W.x, t.z - W.z) > 2)[0], fl = this.floorAt(r.p.x, r.p.z, r.p.y), bd = this.buildingAt(r.p.x, r.p.z, r.p.y);
    if (hit || r.p.y < fl + 0.2 || bd >= 0 || r.t > 6) { r.gone = true; r.mesh.removeFromParent(); const at = hit ? [hit.x, hit.y, hit.z] : [r.p.x, Math.max(fl, r.p.y), r.p.z]; if (hit) this.wreck(hit, [r.v.x, r.v.y, r.v.z]); this.boomAt(at[0], at[1], at[2], 1.9, false, true); if (bd >= 0) this.raze(bd); if (this.planet.on) { const n = this.planet.blast(at[0], at[1], at[2], 8); if (n) this.wraithDown(n); const [cx, cy, cz] = this.planet.coreAt; if (hyp(cx - at[0], cy - at[1], cz - at[2]) < 16 && this.planet.hit(cx, cy, cz, 1) === 'core') this.coreHit(); } this.C.chase?.law?.wake(4); }
  }

  // ---------------------------------------------------------------- every frame
  /** Game time: called from the game's step. */
  update(dt) {
    this.t += dt; this.place(); for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - dt); this.ownT = Math.max(0, this.ownT - dt); if ((this.nameT -= dt) < 0) { this.nameT = 1; this.checkName(false); }
    if (this.reload > 0 && (this.reload -= dt) <= 0) { const id = this.hand, w = WEAPONS[id], g = this.data.guns[id]; if (w && g) { const n = Math.min(w.mag - g.mag, g.ammo); g.mag += n; g.ammo -= n; this.keep(); } }
    if (this.held && this.C.player.walking) this.trigger(false);
    this.since += dt; if (this.charging !== null) { this.charging += dt; this.hammer.userData.rune.opacity = Math.min(1, this.charging); if (this.charging > 1 && Math.random() < dt * 6) { const h = this.handAt(); this.bolts.strike([h.x + (Math.random() - 0.5) * 3, h.y + 3, h.z + (Math.random() - 0.5) * 3], [h.x, h.y, h.z]); } if (!this.mighty || this.thrown) this.charging = null; }
    safely(() => this.careers.update(dt)); this.stepAscend(dt); for (const s of this.swings) if ((s.t -= dt) <= 0) this.land_(s); this.swings = this.swings.filter((s) => s.t > 0); this.stepStorm(dt);
    for (const w of this.waves || []) { w.t += dt; w.m.scale.setScalar(1 + w.t * 60); w.m.material.opacity = Math.max(0, 1 - w.t * 1.6); if (w.t > 0.7) { w.m.removeFromParent(); w.m.geometry.dispose(); w.m.material.dispose(); } } if (this.waves) this.waves = this.waves.filter((w) => w.t <= 0.7);
    if ((!this.data.rift || this.forced) && !this.rift && !this.planet.on && !this.ending && this.C.playing()) { if ((this.rollT += dt) >= 1) { this.rollT = 0; if (rollIncursion() || (this.forced && this.t > 6)) { this.forced = false; this.startRift(); } } }
    if (this.C.vitals.dead && this.flying) this.land(true);
    if (this.rift && !this.rift.closing && !this.planet.bomb && !this.ending && (this.doomsday -= dt) <= 0) this.earthEnd(); safely(() => this.stepEnding(dt)); safely(() => this.stepHammer(dt)); safely(() => this.stepRift(dt)); safely(() => this.stepPlanet(dt)); safely(() => this.stepAir(dt)); safely(() => this.stepTraps(dt)); safely(() => this.stepTryout(dt)); safely(() => this.stepMission(dt)); safely(() => this.stepAssaults(dt));
    for (const f of this.fires) { f.t += dt; if (f.t < 40 && Math.random() < dt * 6) { const a = Math.random() * 6.283, r = Math.random() * f.r; this.C.effects.puff(f.x + Math.cos(a) * r, f.y + 0.5, f.z + Math.sin(a) * r, Math.random() < 0.4 ? { r: 0.8, grow: 2, life: 1, vy: 2.4, c: ['#ffb347', '#ff7a2a'][Math.floor(Math.random() * 2)], glow: true } : { r: 1, grow: 4, life: 4, vy: 3, c: '#3f3c39' }); } } this.fires = this.fires.filter((f) => f.t < 40);
  }
  /** Drawing: every frame, playing or not. */
  draw(dt, live) {
    this.debris.update(dt, this.C.ground); this.bolts.update(dt); const P = this.C.player, F = P.figure; this.hammer.userData.rune.opacity = Math.max(0, this.hammer.userData.rune.opacity - dt * 2);
    if (this.mighty) { if (this.worn !== F.mesh.geometry || this.cape.parent !== F.joints[1]) this.armour(F); const k = clamp((this.flying ? this.v.length() : P.walker.speed) / 22, 0.1, 1); shapes.flutter(this.cape, this.t, k); this.cape.rotation.x = (0.08 + k * k * 1.15) * (this.flying ? clamp(1 - this.pitch / 1.35, 0.08, 1) : 1); }
    for (const n of [this.jsn, this.agent, ...this.assaults.map((q) => q.cop)]) if (n) { n.F.root.visible = true; if (n.act) { n.act.t += dt; if (n.act.t > 1) n.act = null; } n.F.pose(dt, { speed: n.speed || 0, air: false, act: n.act }); n.F.root.position.set(n.x, n.y - 0.07, n.z); }
    if (this.agent && (this.agent.t -= dt) < 0) { this.drop(this.agent); this.agent = null; }
    if (this.planet.on) this.planetSky();
    safely(() => this.careers.draw(dt)); this.skies();
    if ((this.mighty || this.ascend) && (P.walking || this.flying) && !this.C.vitals.dead) { let name = null, t = 0, w = 1; if (this.anim) { this.anim.t += dt; if (this.anim.t > LEN[this.anim.name]) this.anim = null; else ({ name, t } = this.anim); } if (!name && this.charging !== null) { name = 'wind'; w = clamp(this.charging * 5, 0, 1); } if (name) { const Q = (this.QP ||= new Float32Array(28)); Q.set(F.P); overlay(Q, name, t, !this.flying, w); F.set(turns(Q, F.q), Q); } }
    const show = live && P.walking, aiming = show && (this.hand !== 'hands' || this.mighty) && !!document.pointerLockElement; this.el.x.style.display = aiming ? 'block' : 'none'; this.root.style.display = live || this.el.panel.style.display === 'block' ? 'block' : 'none';
    let arms = ''; if (show && this.hand !== 'hands') { const w = weaponFor(this.hand, this.tiger), g = this.data.guns[this.hand]; arms = `${w.name}  ${w.endless ? '∞' : `${g?.mag ?? 0} / ${g?.ammo ?? 0}`}${this.reload > 0 ? '  reloading' : ''}`; } else if (show && this.mighty) arms = `Mjolnir${this.thrown ? '  (in the air)' : ''}${this.flying ? '  flying' : ''}`; if (P.driving && P.car?.spec.gadgets) arms = '1 missile  2 mine  3 spikes  4 smoke'; this.el.arms.textContent = arms;
    this.objective();
    const ck = this.el.clock, sec = this.planet.bomb && !this.planet.broken ? this.bombT : this.rift && !this.rift.closing && !this.ending && !this.planet.broken ? this.doomsday : -1; if (sec >= 0) { const m = Math.floor(sec / 60), s2 = Math.floor(sec % 60); ck.innerHTML = `${m}:${String(s2).padStart(2, '0')}<small>${this.planet.bomb ? 'UNTIL THE BOMB GOES OFF' : 'UNTIL THE WORLD ENDS'}</small>`; ck.style.display = 'block'; } else ck.style.display = 'none';
    if (this.say && (this.say.t -= dt) < 0) { this.say = null; this.el.say.style.display = 'none'; }
  }
  drop(n) { n.F.root.removeFromParent(); n.F.dispose(); n.tag.removeFromParent(); n.tag.material.map.dispose(); }
}
function dt_(L) { const t = L.t, d = t - (L.skyT ?? t); L.skyT = t; return d; }
function safely(f) { try { f(); } catch (e) { if (!safely.told) { safely.told = true; console.error('legends', e); } } }
