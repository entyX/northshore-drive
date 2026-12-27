import '@fontsource/overpass/latin-500.css'; import '@fontsource/overpass/latin-600.css'; import '@fontsource/overpass/latin-700.css'; import '@fontsource/overpass/latin-800.css'; import '@fontsource/overpass-mono/latin-600.css'; import '@fontsource/overpass-mono/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { loadWorld, terrain } from './data.js';
import { U, TIMES, makeSky } from './materials.js';
import { World } from './world.js';
import { Ground, CarSim } from './physics.js';
import { Roads, Traffic } from './traffic.js';
import { MapDraw, BigMap } from './maps.js';
import { Sound } from './audio.js';
import { project } from './geo.js';
import { Events } from './events.js';
import { Save, snapshot } from './save.js';
import { S, keep, QUALITY, LOOKS, STARTS, driving as aids } from './settings.js';
import * as pads from './pad.js';
import { Fleet, makeBays, specOf, isFree, title } from './cars.js';
import { bayMarkers } from './bays.js';
import { Player } from './player.js';
import { Interact } from './interact.js';
import { Cameras } from './camera.js';
import { Cockpit } from './cockpit.js';
import { Hud, toast, quiet } from './hud.js';
import { Menu } from './menu.js';
import { Garage } from './garage.js';
import { Bench } from './work/bench.js';
import { GoTo } from './goto.js';
import { Friends } from './friends.js';
import { arriveOnFoot, arriveByCar, onPath, resume, within } from './arrive.js';
import { refusal } from './travel.js';
import { Chase } from './chase.js';
import { Drift } from './drift.js';
import { Marks } from './marks.js';
import { Damage } from './damage.js';
import { People, CROWD } from './people.js';
import { Crowd as Walkers } from './walkers.js';
import { Guides } from './guides.js';
import { WalkSignals } from './walk-signals.js';
import { Cycles } from './cycles.js';
import { BikeShop, addShop, stock, crew, within as inShop } from './bikeshop.js';
import { Props, Crows, loadLife, addSolids } from './life.js';
import { Site, addSite } from './site.js';
import { furnish } from './parks.js';
import { Scatter } from './scatter.js';
import { Winter } from './winter.js';
import { Campaign } from './campaign.js';
import { TownMap } from './townmap.js';
import { Together } from './together.js';
import { SharedRoad } from './shared-road.js';
import { SharedLife } from './shared-life.js';
import { Cloud } from './cloud.js';
import { Sheet } from './sheet.js';
import { Inside } from './inside/inside.js';
import { skyAt } from './life-sim/sky.js';
import { Impact } from './impact.js';
import { loadJolt } from './rigid.js';
import { Punch, MOVES } from './punch.js';

/*
 * Events for rules and modes, via game.events.on(name, fn):
 *   state     { from, to, car }            walking, entering, driving, exiting
 *   enterCar  { car }      exitCar { car }
 *   theft     { car, tier, x, z, mode }    a parked car was opened
 *   alarm     { car, tier, x, z, mode }    an attempt failed
 *   keepCar   { car, bay }                 a taken car reached a garage bay
 *   collision { speed, car }               the player's car hit something, m/s
 *   teleport  { x, z, name, driving }      sent for addresses, map pins, friends and joining a game
 *   mode { mode }      start { mode }
 *   punch     { hit, move, x, z, mode }    hit: person, car, wall or the kind of street furniture; move: haymaker, kick and so on
 *   struck    { speed, x, z, mode }        the player's car knocked someone down
 *   paid      { job, amount }              a campaign job was finished
 *   step      { dt, player }               every simulated frame
 * game.getPlayer() describes the player. Push a function into game.guards.teleport that
 * returns a reason string to refuse a teleport.
 */
const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cockpit = new Cockpit(), save = new Save(), events = new Events(), sound = new Sound(), keys = new Set(), input = { throttle: 0, brake: 0, steer: 0, hand: false }, stride = { mx: 0, mz: 0, run: false, jump: false }, pad = new pads.Pad();
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 16000), sky = makeSky(), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); scene.add(sky, sun, sun.target, hemi); scene.fog = new THREE.Fog('#c3d9e6', 100, 3000); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
const beam = new THREE.SpotLight('#fff0d0', 0, 110, 0.6, 0.7, 1.15); scene.add(beam, beam.target); const pmrem = new THREE.PMREMGenerator(renderer), rain = makeRain(); scene.add(rain);

let together, cloud, w, world, ground, roads, traffic, big, player, fleet, act, cams, hud, menu, garage, goto_, friends, chase, marks, people, walkers, props, cycles, bikeshop, crows, guides, walks, site, winter, career, town, sheet, inside, bench, punch, impact, idle, env, state = 'load', dyn = 1, wet = false, lightsOn = false, night = 0, last = 0, fps = 60, saveT = 0;
const game = {
  /** Changing clothes at home: the menu's page for the person, with a button back. */
  closet() { setState('menu'); menu.page('you'); menu.label('Wear this'); },
  events, input, pad, settings: S, route: null, started: false, guards: { teleport: [] }, bays: [], cam,
  get you() { return player.body; }, get player() { return player; }, get mode() { return save.mode; }, get friends() { return friends?.poses() || []; }, getPlayer: () => player.info(), lastCar: () => fleet.list.find((v) => v.keepsake && v !== (player.driving ? player.car : null)),
  streetAt(x, z, y) { const n = roads.nearest(x, z, 7, 0, y); if (!n || n.d > 26) return ''; const i = w.edges[n.e][3]; return i >= 0 ? w.names[i] : ''; }, toggleMap, setRoute, jump,
};

// ------------------------------------------------------------ look and quality
const dry = { value: 0 }; // no rain falls this close to the camera: the inside of the car
function makeRain() { const n = 1800, p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 44, y = Math.random() * 20, z = (Math.random() - 0.5) * 44; p.set([x, y, z, x, y + 0.55, z], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineBasicMaterial({ color: '#cfdbe2', transparent: true, opacity: 0.32, fog: false }); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uDry = dry; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uDry;').replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.y=mod(position.y-uTime*17.,20.)-6.+step(length(position.xz),uDry)*1e4;'); }; const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.visible = false; return l; }
/** The light now: chosen in the menu, or set by the clock in the campaign. */
const light = () => (career?.life ? skyAt(career.life.minute, S.time === 'rain') : TIMES[S.time]), hour = () => (career?.life ? now.key : S.time);
let now = null, inked = -1, inkT = 0, inkM = -1;
/** The campaign's sky moves with the clock. Reflections follow in larger steps, because they cost more. Falling snow shortens the fog, so its full reach is put back before winter reads it again. */
function moveSky(dt) {
  if (!career?.life || career.hold > 0 || (inkT -= dt) > 0) return; inkT = 0.1; const m = career.life.minute; if (m === inkM) return; inkM = m; if (Math.abs(m - inked) > 60) { applyTime(); return; }
  paint(); fogReach(); winter?.settle({ sky, fog: scene.fog, sun, hemi }); if (Math.abs(m - inked) > 14) reflect();
}
function applyTime() { paint(true); reflect(); fogReach(); winter?.settle({ sky, fog: scene.fog, sun, hemi }); applyQuality(); }
function paint(fresh) {
  const t = (now = light()), was = night; night = t.night; wet = t.wet > 0.5; if (fresh || was > 0.15 !== night > 0.15) lightsOn = t.night > 0.15; U.uNight.value = t.night; U.uWet.value = t.wet; U.uSun.value.set(...t.dir).normalize(); const u = sky.material.uniforms; u.top.value.set(t.top); u.hor.value.set(t.hor); u.sunC.value.set(t.sun).multiplyScalar(t.wet ? 0.15 : 1); u.cloud.value = t.cloud; U.uSky.value.set(t.top).lerp(new THREE.Color(t.hor), 0.6);
  sun.color.set(t.sun); sun.intensity = t.si; hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2]; renderer.toneMappingExposure = t.exp; rain.visible = wet && S.look === 'natural'; U.uLook.value = Object.keys(LOOKS).indexOf(S.look); scene.fog.color.set(S.look === 'blueprint' ? '#03101f' : S.look === 'model' ? '#d3d2cd' : t.hor); if (fresh || was > 0.5 !== night > 0.5 || was > 0.15 !== night > 0.15) world?.setNight(t.night); if (people) people.time = hour();
  if (S.look === 'model') { sun.intensity = 2.6; sun.color.set('#fff6e8'); hemi.intensity = 1.5; hemi.color.set('#e8eef4'); hemi.groundColor.set('#b8b4aa'); renderer.toneMappingExposure = 0.85; }
}
function reflect() {
  const t = now; inked = career?.life?.minute ?? -1; const s2 = new THREE.Scene(), k = sky.clone(); s2.add(k); const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.night > 0.9 ? '#0a0c10' : '#4a4c48' })); fl.position.y = -4; s2.add(fl); env?.dispose(); env = pmrem.fromScene(s2, 0.02, 0.1, 100); fleet?.setEnv(env.texture); cycles?.setEnv(env.texture); friends?.setEnv(env.texture); if (!inside?.on) player?.figure.setEnv(env.texture);
}
function fogReach() { const q = game.q, fog = now.fog; if (!q) return; scene.fog.near = q.view * 0.35 * fog; scene.fog.far = Math.max(q.view * 1.9, 1600) * fog; }
function applyQuality() {
  const q = { ...QUALITY[S.quality] }, fog = (now || light()).fog; q.view *= S.view; q.trees = S.trees ? q.trees * S.view : 0; if (!S.trees) q.density = 0; q.view *= fog < 0.6 ? 0.75 : 1; game.q = q; fogReach(); const sh = S.shadows && q.shadow && S.look !== 'blueprint';
  if (renderer.shadowMap.enabled !== !!sh) { renderer.shadowMap.enabled = !!sh; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); } sun.castShadow = !!sh; if (sh && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(q.shadow, q.shadow); }
  shadowReach(); winter?.reach(scene.fog); if (world) world.bulbs.visible = S.lights; U.uDetail.value = S.detail && S.quality !== 'low' ? 1 : 0; dyn = 1; capped = false; tried = 0; world?.setQuality(q); if (traffic) traffic.max = Math.round(q.traffic * S.traffic); if (people) { people.max = Math.round(CROWD[S.quality] * Math.min(1, S.people)); people.scale = S.people; } resize();
}
/** Tight shadows on foot, where they are seen up close; wide ones at speed. */
function shadowReach() { const q = game.q, foot = player && !player.driving, close = foot && state === 'menu', r = close ? 16 : foot ? (q.shadow >= 2048 ? 60 : 45) : q.shadow >= 4096 ? 170 : q.shadow >= 2048 ? 120 : 80; if (r === game.sr) return; game.sr = r; sun.shadow.normalBias = close ? 0.02 : foot ? 0.06 : 0.35; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 700 }); sun.shadow.camera.updateProjectionMatrix(); }
function resize() { const q = game.q || QUALITY.high; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr) * S.scale * dyn); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
const cycle = (k, all, apply, say) => { const l = Object.keys(all); S[k] = l[(l.indexOf(S[k]) + 1) % l.length]; apply(); menu.sync(); keep(); toast(say(all[S[k]])); };

// ------------------------------------------------------------ placing the player
const newCar = (id, color, at, o) => fleet.add(specOf(id), color || save.slot.paint[id], at.x, at.z, at.h, { y: at.y, ...o });
/** Move a car somewhere, clearing traffic that would be in the way. */
function putCar(v, at) { impact?.drop(v.sim); fleet.unpark(v); v.sim.place(at.x, at.z, at.h, at.y); fleet.clear(v); v.settled = false; if (v !== player.car || !player.driving) player.sit(v); traffic.list = traffic.list.filter((c) => Math.hypot(c.x - at.x, c.z - at.z) > 25); cams.reset(v.sim, true); }
function placeOnRoad(x, z, max = 5) { const v = ensureCar(), n = roads.nearest(x, z, max, 3) || roads.nearest(x, z, 7, 9); if (!n) return; const e = w.edges[n.e], off = e[5] ? 0 : Math.min(e[6] / 20, 2.4); putCar(v, { x: n.x - Math.cos(n.h) * off, z: n.z + Math.sin(n.h) * off, h: n.h, y: e[10] ? e[10][n.k / 2 - 1] / 100 : terrain(w, n.x, n.z) }); }
/** The car friends should see: the one in use, else the one this player would get. */
function carNow() { const v = player.driving ? player.car : game.lastCar(); if (v) return { id: v.spec.id, color: v.color }; const c = specOf(save.slot.car), id = isFree(c) || save.slot.owned.includes(c.id) ? c.id : 'wren'; return { id, color: save.slot.paint[id] || specOf(id).color }; }
function ensureCar(id = save.slot.car) { if (player.driving) return player.car; const c = specOf(id), v = game.lastCar() || newCar(isFree(c) || save.slot.owned.includes(c.id) ? c.id : 'wren', null, player.walker); player.sit(v); return v; }
function placeWalker(x, z, name) { inside?.close(); const p = arriveOnFoot(w, ground, roads, x, z, name); player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); }
/** Every way of moving across the map asks here first, and the player is told when the answer is no. */
function mayTravel(p, driving) { const why = refusal(player, game.guards.teleport, { x: p.x, z: p.z, name: p.name || p.label, driving }); if (why) toast(why); return !why; }
function jump(p, walk = !player.driving) {
  if (!mayTravel(p, !walk)) return false;
  if (walk) placeWalker(p.x, p.z, p.street); else { const at = arriveByCar(w, ground, roads, p.x, p.z, p.street); if (!at) { toast('There is no street on this map to drive to'); return false; } const own = player.driving ? player.car : game.lastCar(); putCar(own && !own.stolen ? own : newCar(save.slot.car, null, at), at); }
  game.route = null; toast(p.name || p.label || 'Moved'); events.emit('teleport', { x: player.body.x, z: player.body.z, name: p.name || p.label, driving: player.driving }); return true;
}
/** Begin at a menu choice: a place on foot, the freeway in a car, or where this slot left off. */
function begin(which) {
  fleet.bare = save.mode === 'campaign'; put(which); career.resume(); applyTime();
}
/** Every world has its own parked cars: a campaign file always the same ones, the other modes new ones on each visit, and a shared game those of its host. */
const visit = Math.random().toString(36).slice(2, 10) || 'visit', worldSeed = () => friends?.seed || (save.mode === 'campaign' ? save.file.code || (save.file.made ? String(save.file.made) : 'town') : visit);
function put(which) {
  inside?.close(); impact?.clear(); player.fallen = null; player.ride = null; player.set('walking'); player.car = null; cycles.reset(); fleet.reset(save.slot.taken, worldSeed()); act.cancel(); ground.furniture?.reset(); game.route = null; const l = save.slot.last, camp = save.mode === 'campaign', usable = (c) => camp ? c.stolen || save.slot.owned.includes(c.id) : c.stolen || isFree(specOf(c.id)) || save.slot.owned.includes(c.id);
  if (which === 'last' && l) { let v = null; if (l.car && usable(l.car)) { if (l.car.stall) fleet.hide(l.car.stall); const at = within(w, l.car.x, l.car.z, 25) ? l.car : arriveByCar(w, ground, roads, l.car.x, l.car.z, ''); v = newCar(l.car.id, l.car.color, at, { stolen: l.car.stolen, stall: l.car.stall }); v.keepsake = true; } if (l.driving && v) player.sit(v); else { const p = resume(w, ground, roads, l); player.walk(p.x, p.z, p.h, p.y); } cams.reset(player.body, player.driving); return; }
  if (camp) { const p = onPath(w, ground, roads, -12, -45); player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); return; }
  const s = STARTS[which] || STARTS[0], [x, z] = project(w.origin, ...s.at); if (!s.freeway) { const p = onPath(w, ground, roads, x, z); player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); return; }
  let best = null, bd = 1e9; w.edges.forEach((e, i) => { const p = e[9]; if (e[2] !== 0 || roads.len[i] < 60 || p[p.length - 1] - p[1] > -300) return; const d = Math.hypot(p[0] / 10 - x, p[1] / 10 - z); if (d < bd) { bd = d; best = p; } }); placeOnRoad((best[0] + best[2]) / 20, (best[1] + best[3]) / 20, 0);
}
function remember() { const v = player.driving ? player.car : game.lastCar(); save.slot.last = snapshot(player, v); save.write(); }
function setRoute(p) { const r = roads.route(player.body, p); if (!r) { toast('No drivable route to that spot'); game.route = null; return; } game.route = { ...r, name: p.name, to: p, i: 0 }; }

// ------------------------------------------------------------ screens
const playing = () => state === 'play';
function setState(s) {
  if (s === 'drive') { ensureCar(); s = 'play'; } const was = state; state = s; keys.clear(); $('#menu').hidden = s !== 'menu' && s !== 'garage'; $('#menu').classList.toggle('in-garage', s === 'garage'); $('#garage').hidden = s !== 'garage'; $('#hud').hidden = s === 'menu' || s === 'garage' || s === 'work'; $('#map').hidden = s !== 'map' && s !== 'jobs'; $('#jobs').hidden = s !== 'jobs'; $('#order').hidden = s !== 'order'; $('#work').hidden = s !== 'work'; $('#result').hidden = s !== 'result'; $('#sheet').hidden = s !== 'sheet'; if (s !== 'work') bench?.close(); else { hud.hideLabels(); friends.hideTags(); } if (s === 'garage') garage.from = was; if (s === 'jobs') big.open(player.body.x, player.body.z, town); if (s === 'order') career.order(); if (s !== 'play') { act?.cancel(); document.exitPointerLock?.(); hud?.prompt(null); }
  if (s === 'garage') { garage.open(env.texture); hud.hideLabels(); friends.hideTags(); } else garage?.close(); if (s === 'menu') { menuView(false); menu.label(game.started ? 'Keep going' : 'Start'); if (was === 'play') { remember(); menu.start = 'last'; menu.build(); } hud.hideLabels(); } if (s === 'play') { shadowReach(); sound.volume = S.sound; sound.start(); document.activeElement?.blur(); if (!game.started) { game.started = true; events.emit('start', { mode: save.mode }); friends?.world(save.mode === 'campaign' ? save.file : null); } grab(); }
}
/** Menu picture: the player, or their car, from an open side. Choosing clothes always shows the person. */
let shown = null;
function menuView(person) { if (inside?.on) { shown = null; cams.frame(inside.W, 2.7); return; } const car = player.driving && !person; shown = { person: person && player.driving, r: car ? 6.5 + player.car.spec.L * 1.25 : 4.4 }; if (shown.person) { const v = player.car, s = v.sim, side = [1, -1].find((q) => { const [x, z] = player.door(v, q, 1.1); return !ground.hit(x, z, 0.4, s.y); }) || 1, [x, z] = player.door(v, side, 1.1); shown.at = { x, z, y: ground.height(x, z, s.y), h: s.h + (side * Math.PI) / 2 }; } cams.frame(shown.at || player.body, shown.r); shadowReach(); }
/** Slide the picture into the part of the screen the menu leaves free. */
function besideMenu(on) { const r = on && $('#home').getBoundingClientRect(), free = on ? innerWidth - r.right : 0; if (free > 220) cam.setViewOffset(innerWidth, innerHeight, -Math.round((r.right + innerWidth) / 2 - innerWidth / 2), 0, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset(); }
function toggleMap(on) { if (!playing() && state !== 'map' && state !== 'jobs') return; if (on && career.on) setState('jobs'); else if (on) { setState('map'); big.open(player.body.x, player.body.z); } else setState('play'); }
function openAddress() { const from = state; if (!['menu', 'play', 'map'].includes(from)) return; quiet(); setState('goto'); if (from === 'menu') $('#menu').hidden = false; goto_.from = from; goto_.open(); }
/** Look around with the mouse on foot. Browsers may refuse; dragging always works. */
function grab() { if (!playing() || player.driving || document.pointerLockElement) return; try { $('#view').requestPointerLock()?.catch?.(() => {}); } catch { /* not available */ } }

// ------------------------------------------------------------ input
const VIEW = { Tab: () => hud.keyList(), KeyG: () => cycle('quality', QUALITY, applyQuality, (q) => `Graphics: ${q.label}`), KeyV: () => cycle('look', LOOKS, applyTime, (l) => `Style: ${l}`), KeyT: () => (career.on ? toast('The clock sets the light in the campaign') : cycle('time', TIMES, applyTime, (t) => t.label)), KeyC: () => toast(cams.next(player.driving)), KeyM: () => toggleMap(true), KeyN: () => (career.on ? toast('No shortcuts in the campaign. Walk there, or drive') : openAddress()), KeyJ: () => { if (career.on) setState('jobs'); }, Escape: () => setState('menu') };
const leaveGarage = () => setState(garage.from === 'play' ? 'play' : 'menu'), jab = (kind) => { if (!inside?.on && !act.busy && !career.carrying) punch.start(kind); }, stopWork = () => { career.quit(); setState('play'); };
const back = () => { const b = player.body; if (player.driving) placeOnRoad(b.x, b.z, 7); else placeWalker(b.x, b.z); }, gear = (d) => { if (S.manual) player.car.sim.shift(d); }, leave = () => { if (player.riding) { const why = player.dismount(); if (why) toast(why); return; } const v = player.car?.sim; if (v?.speed > 4 && impact && player.bail((c) => impact.abandon(c))) { grab(); return; } const why = player.exit(); if (why) toast(why); else grab(); };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || state === 'load') return; const k = e.code; pad.used = false; if (state === 'goto') { if (k === 'Escape') goto_.close(); return; } if (state === 'menu') { if (k === 'Escape' && game.started) setState('play'); return; } if (state === 'garage') { if (k === 'Escape') leaveGarage(); return; } if (state === 'jobs') { if (['Escape', 'KeyJ', 'KeyM'].includes(k)) setState('play'); return; } if (state === 'work') { if (k === 'KeyF' || k === 'Escape') stopWork(); else { if (/^(Arrow|Space)/.test(k)) e.preventDefault(); if (!e.repeat) bench.key(k, true); } return; } if (state === 'result') { if (['Escape', 'KeyF', 'KeyE'].includes(k)) setState('play'); return; } if (state === 'sheet') { if (sheet.key(k)) e.preventDefault(); return; } if (state === 'order') { if (career.orderKey(k)) e.preventDefault(); else if (k === 'Escape' || k === 'KeyF') setState('play'); return; } if (state === 'map') { if (k === 'KeyM' || k === 'Escape') toggleMap(false); else if (k === 'KeyN') { e.preventDefault(); openAddress(); } return; }
  if (/Arrow|Space|Tab/.test(k)) e.preventDefault(); if (e.repeat) return; keys.add(k); if (act.busy) { if (k === 'KeyE' || k === 'Space') act.down(); else if (k === 'KeyF' || k === 'Escape') act.cancel(); return; }
  if (VIEW[k]) { e.preventDefault(); VIEW[k](); } else if (inside.on) { if (k === 'KeyE') inside.use(); else if (k === 'KeyF') inside.up(); } else if (k === 'KeyR') back(); else if (player.riding) { if (k === 'KeyF' || k === 'KeyE') leave(); else if (k === 'KeyH') sound.bell?.(); } else if (player.driving) { if (k === 'KeyE') { if (!career.down()) gear(1); } else if (k === 'KeyQ') gear(-1); else if (k === 'KeyF') leave(); else if (k === 'KeyL') lightsOn = !lightsOn; else if (k === 'KeyH') sound.horn(true); } else if (k === 'KeyE') { if (!career.down()) act.down(); } else if (k === 'KeyP') jab('fist'); else if (k === 'KeyK') jab('foot');
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyH') sound.horn(false); if (e.code === 'KeyE') act?.up(); bench?.key(e.code, false); }); addEventListener('blur', () => { keys.clear(); act?.up(); sound.horn(false); }); document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) setState('menu'); }); addEventListener('pagehide', () => { if (game.started) remember(); });
let drag = null; $('#view').onpointerdown = (e) => { drag = [e.clientX, e.clientY]; grab(); }; addEventListener('pointerup', () => { drag = null; });
$('#menu').onpointerdown = (e) => { if (e.target === e.currentTarget) drag = [e.clientX, e.clientY]; };
addEventListener('pointermove', (e) => { if (state === 'menu' && drag) { cams.menu -= (e.clientX - drag[0]) * 0.008; drag = [e.clientX, e.clientY]; return; } const locked = !!document.pointerLockElement; if (state === 'garage' && drag) garage.drag(e.clientX - drag[0]); else if (playing() && (locked || drag)) cams.turn((locked ? e.movementX : e.clientX - drag[0]) * S.mouse, (locked ? e.movementY : e.clientY - drag[1]) * S.mouse, player.driving); if (drag) drag = [e.clientX, e.clientY]; });
// Esc releases the mouse before the page hears the key, so losing the lock is what opens the menu.
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing() && !player.driving && player.state !== 'entering') { if (act.busy) act.cancel(); else setState('menu'); } });
/** Buttons on the menu, map, garage and address screens. */
function padScreens() {
  const hit = (...a) => a.some((i) => pad.hit(i)), { A, B, BACK, START } = pads; let used = true;
  if (state === 'menu') { if (hit(A) || (game.started && hit(B, START))) setState('play'); else used = false; } else if (state === 'map' && hit(B, BACK, START)) toggleMap(false); else if (state === 'garage' && hit(B, START)) leaveGarage(); else if (state === 'jobs') { if (hit(B, BACK, START, pads.LB)) setState('play'); else if (hit(A)) document.activeElement?.click(); else if (hit(12, 13)) { const l = [...document.querySelectorAll('#jobs button:not([hidden]):not(:disabled)')], i = l.indexOf(document.activeElement); l[(Math.max(0, i) + (pad.hit(12) ? -1 : 1) + l.length) % l.length]?.focus(); } else used = false; } else if (state === 'work' && (hit(START) || (!bench.asks && hit(B)))) stopWork(); else if (state === 'result' && hit(A, B, START)) setState('play'); else if (state === 'sheet') { if (hit(B, START)) sheet.quit(); else if (hit(A)) document.activeElement?.click(); else if (hit(12, 13)) sheet.move(pad.hit(12) ? -1 : 1); else used = false; } else if (state === 'order') { if (hit(B, START)) setState('play'); else if (hit(A)) document.activeElement?.click(); else if (hit(pads.X)) career.eatNow(); else if (hit(12, 13)) career.orderMove(pad.hit(12) ? -1 : 1); else used = false; } else if (state === 'goto' && hit(B, START)) goto_.close(); else used = false; if (used) pad.eat();
}
function readInput(dt) {
  const d = (...a) => a.some((k) => keys.has(k)), up = d('KeyW', 'ArrowUp') ? 1 : 0, down = d('KeyS', 'ArrowDown') ? 1 : 0, left = d('KeyA', 'ArrowLeft') ? 1 : 0, right = d('KeyD', 'ArrowRight') ? 1 : 0, driving = player.driving, wheels = driving || player.riding; input.throttle = wheels ? up : 0; input.brake = wheels ? down : 0; input.steer = wheels ? left - right : 0; input.hand = driving && d('Space'); let f = up - down, s = left - right, run = d('ShiftLeft', 'ShiftRight'), busy = act.busy, hop = !busy && d('Space'); input.sprint = run; input.hop = hop;
  input.analog = pad.used || undefined;
  if (pad.on) {
    const { A, B, X, Y, LB, RB, LT, RT, BACK, START, STICK } = pads, [x, y, rx, ry] = pad.axes, dead = (v) => (Math.abs(v) > 0.12 ? v : 0); if (dead(rx) || dead(ry)) cams.turn(dead(rx) * dt * 900, dead(ry) * dt * 700, driving);
    if (driving) { if (Math.abs(x) > 0.1) input.steer = -Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.5; input.throttle = Math.max(input.throttle, pad.value(RT)); input.brake = Math.max(input.brake, pad.value(LT)); input.hand ||= pad.down(A); if (pad.hit(LB)) gear(-1); if (pad.hit(RB)) gear(1); if (pad.hit(X)) leave(); if (pad.hit(B)) back(); }
    else if (wheels) { if (Math.abs(x) > 0.1) input.steer = -Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.3; input.throttle = Math.max(input.throttle, pad.value(RT)); input.brake = Math.max(input.brake, pad.value(LT)); input.sprint ||= pad.down(B); input.hop ||= pad.down(A); if (pad.hit(X)) leave(); }
    else if (act.busy) { if (pad.hit(X) || pad.hit(A)) act.down(); else if (pad.hit(B)) { act.cancel(); pad.eat(); } }
    else { f -= dead(y); s -= dead(x); run ||= pad.down(B) || pad.down(STICK); hop ||= pad.down(A); if (pad.hit(X)) { if (inside.on) inside.use(); else if (!career.down()) act.down(); } else if (pad.up(X)) act.up(); if (pad.hit(RT)) jab('fist'); if (pad.hit(RB)) jab('foot'); if (pad.hit(LB)) VIEW.KeyJ(); }
    if (pad.hit(Y)) VIEW.KeyC(); if (pad.hit(BACK)) toggleMap(true); if (pad.hit(START)) setState('menu');
  }
  const sy = Math.sin(cams.view), cy = Math.cos(cams.view), go = busy ? 0 : 1; stride.mx = (sy * f + cy * s) * go; stride.mz = (cy * f - sy * s) * go; stride.run = run && !career.weak; stride.jump = hop; stride.reach = busy || act.hold > 0 || career.carrying ? 1 : 0; stride.act = punch.pose;
}

// ------------------------------------------------------------ loop
// Lower the resolution only while it actually buys frame rate; a capped display never gets blurry.
let slow = 0, quick = 0, tried = 0, capped = false;
const follow = {}; let stopped = 0; // a blow that lands holds the picture for a moment
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (!player || state === 'load') return; pad.poll(); if (pad.on) padScreens(); const dt = clamp(raw, 0.001, 0.05); fps += (1 / Math.max(raw, 0.001) - fps) * 0.05; together?.tick(dt); if (game.started) cloud?.tick(dt); if (state === 'garage') { act.update(dt, false); garage.render(renderer, dt); backstage(dt); return; } if (state === 'work') { bench.render(renderer, dt); backstage(dt); return; } if (inside?.on && (state === 'play' || state === 'menu')) indoors(dt); else tick(stopped > 0 && state === 'play' ? dt * 0.12 : dt); stopped -= dt; if (!S.auto || capped || !playing() || document.hidden) return;
  slow = fps < 48 ? slow + raw : 0; quick = fps > 57.5 ? quick + raw : 0; if (slow > 2.5) { slow = 0; if (!tried) tried = fps; else if (dyn <= 0.85 && fps < tried * 1.08) { capped = true; dyn = 1; resize(); return; } if (dyn > 0.55) { dyn -= 0.1; resize(); } } else if (quick > 8 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); quick = 0; tried = 0; resize(); }
}
const drift = new Drift(events), view0 = cam;
/** One frame on a bike. Whatever ends the ride throws the rider the way they were going. */
function rideStep(dt, s) {
  if (!s.crash) s.step(dt, input, wet); save.slot.ridden = (save.slot.ridden || 0) + s.speed * dt; if (s.edge) s.edge = 0; if (s.impact > 1.2) { sound.thud(Math.min(5, s.impact)); cams.shake(Math.min(0.06, s.impact * 0.01)); } s.impact = 0; if (s.land > 2.4) sound.thud(Math.min(4, s.land * 0.5)); s.land = 0; const c = s.crash; if (!c) { s.sub = s.kind === 3 ? (s.sub || 0) + dt : 0; if (s.sub > 2) player.unride(), back(), toast('That was the water'); return; }
  const f = Math.sin(s.h), g = Math.cos(s.h), v = s.vf, side = Math.sign(s.lean) || 1; sound.crash(Math.min(11, 2 + c.v), 0); cams.shake(Math.min(0.2, 0.03 + c.v * 0.012));
  if (c.low) player.thrown([g * side * 0.6, 0.3, -f * side * 0.6], { hits: [[0, g * side * 14, 0, -f * side * 14]], wait: 0.2, bike: [f * v * 0.9, 0.2, g * v * 0.9] }); else player.thrown([-f * v * 0.35, 1.3 + Math.min(1.8, c.v * 0.2), -g * v * 0.35], { hits: [[1, f * v * 2, 0, g * v * 2]], wait: 0.4, bike: [c.nx * c.v * 0.5, 1 + c.v * 0.12, c.nz * c.v * 0.5] }); events.emit('spilled', { speed: v, x: s.x, z: s.z, kind: player.ride?.kind });
}
function driveStep(dt, sim) {
  sim.ice = S.look === 'natural' && !wet ? 1 : 0; sim.step(dt, input, wet); friends.collide(sim); if (!sim.body) (player.car.damage ||= new Damage()).update(player.car.vis, sim); if (save.mode === 'freeplay') { drift.best = save.slot.drift; hud.drift(drift.update(dt, sim, sim.impact) && drift.points > 30 ? drift : null); } save.slot.driven += sim.speed * dt; if (sim.impact > 1.5) { if (!sim.body) sound.thud(sim.impact); events.emit('collision', { speed: sim.impact, own: sim.blow || 0, car: player.car }); if (sim.impact > 9) toast('Hard hit. Press R to get back on the road'); } sim.impact = sim.blow = 0; sim.sub = sim.kind === 3 ? sim.sub + dt : 0; if (sim.sub > 2.5) { back(); toast('Pulled out of the water'); } const over = sim.loose && Math.abs(sim.roll) > 1; sim.flat = over && sim.speed < 1 ? (sim.flat || 0) + dt : 0; if (sim.flat > 1.4) { sim.flat = -20; toast('Press R to put the car back on its wheels'); } if (sim.edge) { sim.edge = 0; toast('Edge of the map'); }
}
function footfall() { const f = player.figure, k = Math.floor(f.phase * 2), W = player.walker; if (k !== footfall.k && W.speed > 0.8 && !W.air && sound.ctx) { const c = sound.ctx, s = c.createBufferSource(), q = c.createBiquadFilter(), v = c.createGain(), hard = ground.kind(W.x, W.z, W.y) !== 0; s.buffer = sound.noise; q.type = 'bandpass'; q.frequency.value = (hard ? 900 : 380) + Math.random() * 160; q.Q.value = 0.9; v.gain.setValueAtTime(0.05 + W.speed * 0.012, c.currentTime); v.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (hard ? 0.06 : 0.11)); s.connect(q).connect(v).connect(sound.comp); s.start(0, Math.random()); s.stop(c.currentTime + 0.13); } footfall.k = k; }
function carLights(v, driving) { const m = v.vis.mats; m.tail.emissiveIntensity = driving && v.sim.braking ? 3 : driving && lightsOn ? 0.9 : 0.1; m.head.emissiveIntensity = driving && lightsOn ? 3 : 0.15; }
/** The city around the player must never stop the game: a part that fails is reported once and skipped for that frame. */
const failed = new Set(); function safely(name, run) { try { run(); } catch (e) { if (!failed.has(name)) { failed.add(name); console.error(`${name} failed:`, e); } } }
/** People on foot and on bikes: what they can see of cars and of the player. */
function crowd(dt, live, car, cam = view0) {
  const e = cam.matrixWorld.elements, W = player.walking ? player.walker : null, cars = traffic.list.filter((c) => !c.police).map((c) => ({ sim: c, spec: traffic.kinds[c.kind]?.spec || c.spec })); for (const v of fleet.list) cars.push({ sim: v.sim, spec: v.spec, own: live && player.driving && v === car }); if (player.riding) cars.push({ sim: player.ride.sim, spec: player.ride.sim.spec, own: true }); for (const u of chase?.police.units || []) cars.push({ sim: u.sim, spec: u.sim.spec, own: true }); for (const c of traffic.ghosts) cars.push({ sim: c, spec: c.spec, mate: c.police ? c : null }); for (const o of traffic.mates) if (!o.walk) cars.push({ sim: o, spec: o.spec, mate: o });
  people.update(dt, { eye: { x: cam.position.x, z: cam.position.z, h: Math.atan2(-e[8], -e[10]) }, foot: W && { x: W.x, z: W.z, y: W.y, speed: W.speed, h: W.h }, cars, t: traffic.t }); traffic.walkers = people.walkers;
}
/** In a shared game nothing waits for a menu, a map or a counter: friends are in the same street. Only the hands are off the controls. */
const shared = () => !!friends?.room.active && friends.room.players.size > 0, running = () => playing() || game.started && shared();
/** Feet stand still, and a car is braked gently and held. */
function letGo() { const s = player.driving ? player.car.sim : null, roll = !!s && s.vf > 2; Object.assign(input, { throttle: 0, brake: roll ? 0.4 : 0, steer: 0, hand: !!s && !roll, sprint: false, hop: false }); Object.assign(stride, { mx: 0, mz: 0, run: false, jump: false, reach: 0, act: punch.pose }); }
/** The player, for one frame: driving, riding or on foot, with the police and everybody else who follows them. */
function advance(dt, live) {
  if (live) readInput(dt); else letGo(); if (player.driving) driveStep(dt, player.car.sim); else if (player.riding) rideStep(dt, player.ride.sim); player.update(dt, stride); if (player.walking) { save.slot.walked += player.walker.speed * dt; footfall(); } punch.update(dt); act.update(dt, live); events.emit('step', { dt, player: player.info() }); if ((saveT += dt) > 5) { saveT = 0; remember(); }
}
/** The same behind a screen that hides the street. */
function backstage(dt, clock = state !== 'work') {
  if (!shared() || !game.started) return; friends.draw(); friends.hideTags(); if (!inside?.on) advance(dt, false); if (clock) career.update(dt, false, true); const b = player.body, out = !inside?.on; traffic.t = friends.time(); traffic.obstacles = fleet.list.filter((v) => v !== player.car || !player.driving).map((v) => v.sim); safely('traffic', () => traffic.update(dt, out ? b : null, b)); safely('people', () => crowd(dt, out, player.car)); if (impact) { impact.idle = !out; safely('physics', () => impact.update(dt)); }
}
const inside_ = { steps: 0, idle: 0 };
/** One frame in a room. The city stands still, except for what can be seen through the window. */
function indoors(dt) {
  const live = playing(); if (live) { readInput(dt); if ((saveT += dt) > 5) { saveT = 0; remember(); } } career.update(dt, live, running()); if (!inside.on) return; moveSky(dt); besideMenu(!live); friends?.mapTick(dt, null); chase?.quiet(dt); sound.update(idle, input, wet, false); sound.ride?.(null); inside.frame(dt, live, stride, !!document.pointerLockElement); if (traffic.steps !== inside_.steps) inside_.idle = 0; else if ((inside_.idle += dt) > 0.4) backstage(dt, false); inside_.steps = traffic.steps; if (!live || !inside.on) return; const ask = inside.prompt(); if (ask && pad.used) ask.key = 'X'; hud.prompt(ask); hud.hints(S.hints ? `inside${pad.used ? 'pad' : ''}` : ''); if (S.meter) { const i = renderer.info.render; $('#perf').textContent = `${Math.round(fps)} fps\n${(i.triangles / 1e6).toFixed(2)}M tris  ${i.calls} draws`; }
}
/** The street as seen from a window: traffic and people go on, drawn into a picture. */
function street(dt, target, eye) {
  U.uTime.value += dt; traffic.obstacles = fleet.list.map((v) => v.sim); safely('traffic', () => traffic.update(dt, null, player.body)); safely('people', () => crowd(dt, false, null, eye)); traffic.draw(eye.position, night); cycles.begin(); safely('drawing people', () => walkers.draw(people, eye, { rain: wet, cold: true })); safely('bikes', () => cycles.draw(eye.position)); rain.position.copy(eye.position); career.group.visible = false; const e = renderer.toneMappingExposure; renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(null); renderer.toneMappingExposure = e;
}
function tick(dt) {
  friends?.draw(); if (state === 'map' || state === 'goto' || state === 'jobs' || state === 'order' || state === 'sheet') { friends?.mapTick(dt, state === 'map' || state === 'jobs' ? big : null); chase?.quiet(dt); backstage(dt); sound.update(player.driving ? player.car.sim : idle, input, wet, false); sound.ride?.(null); return; } U.uTime.value += dt; const live = playing(), going = running(); if (going) advance(dt, live); else { player.update(dt, { mx: 0, mz: 0 }); act.update(dt, false); }
  career.update(dt, live, going); moveSky(dt); const driving = player.driving, b = player.body, car = player.car, sim = driving ? car.sim : null; traffic.obstacles = fleet.list.filter((v) => v !== car).map((v) => v.sim); safely('traffic', () => traffic.update(dt, going ? b : null, b)); fleet.update(dt, b.x, b.z, car, act.car); safely('people', () => crowd(dt, going, car)); if (impact && going) { impact.idle = false; safely('physics', () => impact.update(dt)); } if (car) { if (driving) fleet.pose(car, sim.steer); carLights(car, driving); } shadowReach();
  besideMenu(!live); if (!live) { const at = shown?.at || b; if (shown?.at) { const F = player.figure; F.root.visible = true; F.root.position.set(at.x, at.y - player.sink(at.x, at.z, at.y), at.z); F.root.rotation.y = at.h; F.pose(dt, { speed: 0, air: false }); } cams.orbitMenu(dt, at, shown?.r || 4.4); } else if (driving) cams.drive(dt, sim, !!drag, car.vis); else if (player.riding) { const s = player.ride.sim; follow.x = s.x; follow.y = s.y; follow.z = s.z; follow.h = s.h; follow.speed = s.speed; follow.wade = 0; cams.walk(dt, follow, s.speed > 0.8, false, s); } else cams.walk(dt, player.walker, player.walker.speed > 0.5, !!document.pointerLockElement);
  cams.tremble(dt); if (car) car.vis.root.visible = !(live && driving && cams.car === 1); const seated = !!(live && driving && cams.car === 4 && car.vis.cabin && car.vis.helm); safely('dash', () => { cockpit.fit(seated ? car.vis : null); cockpit.update(dt, sim, $('#mini canvas'), night, !input.throttle); }); sound.inside = seated; const indoors = inShop(cam.position.x, cam.position.z); dry.value = seated ? 2.6 : indoors ? 8 : 0; cycles.update(dt, b); bikeshop.update(cam.position); if (live && (player.walking || player.riding) && (cams.foot === 1 || cams.dist < 0.75)) player.figure.root.visible = false; world.update(cam.position); traffic.draw(cam.position, night); chase?.draw(dt, live); fleet.draw(cam, night); cycles.begin(); safely('drawing people', () => walkers.draw(people, cam, { rain: wet, cold: true })); safely('bikes', () => cycles.draw(cam.position)); props.update(cam.position); safely('winter', () => winter.update(dt, cam, { S, wet, night, dry: dry.value, sound, live })); safely('campus', () => site.update(cam.position, U.uTime.value, S.quality)); safely('guide signs', () => guides.update(cam.position, dt, S.view)); safely('walk signals', () => walks.update(cam.position, dt, traffic.t)); safely('crows', () => crows?.update(cam.position, hour(), S.quality)); if (going) marks?.update(dt, [...(sim ? [sim] : []), ...(chase?.police.units.map((u) => u.sim) || [])], { wet, light: 1 - night * 0.8 });
  const fx = Math.sin(b.h), fz = Math.cos(b.h), o = driving ? car.spec.L / 2 : 0; beam.intensity = driving && lightsOn ? (night > 0.9 ? 420 : 60) : 0; if (driving) { beam.position.set(b.x + fx * o, b.y + 0.85, b.z + fz * o); beam.target.position.set(b.x + fx * (o + 16), b.y + 0.1 + Math.sin(b.pitch) * 16, b.z + fz * (o + 16)); }
  const ahead = driving ? 30 : 0, st = ((game.sr * 2) / (game.q.shadow || 1024)) * 8, ax = Math.round((b.x + (cam.position.x - b.x) * 0.2 + fx * ahead) / st) * st, az = Math.round((b.z + fz * ahead) / st) * st; sun.target.position.set(ax, b.y, az); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 320); rain.position.copy(cam.position); sound.update(sim || idle, input, wet, live && driving); sound.ride(live && player.riding ? player.ride.sim : null); { const door = inShop(b.x, b.z); if (door !== game.inShop) { if (game.inShop !== undefined && live && !driving) sound.bell(0.6); game.inShop = door; } } safely('traffic sound', () => sound.passing(traffic, cam, dt, live, driving));
  let fresh = false; if (live) { const ask = career.prompt() || act.prompt(); if (ask && pad.used) ask.key = 'X'; hud.prompt(ask); act.lock.keys(pad.used ? 'X' : 'E', pad.used ? 'B' : 'F'); fresh = hud.update(dt); } renderer.render(scene, cam); if (live) hud.moveLabels(); friends?.moveTags(); if (!S.meter) $('#perf').textContent = ''; else if (fresh) { const i = renderer.info.render; $('#perf').textContent = `${Math.round(fps)} fps\n${(i.triangles / 1e6).toFixed(2)}M tris  ${i.calls} draws`; }
}

(async () => {
  try {
    const extra = loadLife(import.meta.env.BASE_URL).catch((e) => { console.warn(e.message); return { benches: [], tables: [], racks: [], roost: [] }; }); w = await loadWorld(import.meta.env.BASE_URL, (p) => { $('#go').textContent = `Loading map ${Math.round(p * 100)}%`; }); const life = await extra; await Promise.all([500, 600, 700, 800].map((k) => document.fonts.load(`${k} 20px Overpass`)));
    furnish(life, w); ground = new Ground(w); addSolids(ground, life); const way = addSite(ground, w.sites || []); addShop(ground); bikeshop = new BikeShop(scene, w); roads = new Roads(w); world = new World(w, scene, renderer); traffic = new Traffic(w, roads, ground, scene); people = new People({ w, ground, roads, life }); walkers = new Walkers(scene); props = new Props(w, scene, life); cycles = new Cycles({ w, ground, scene, life, extra: stock() }); walkers.cycles = cycles; people.posts = crew(); site = new Site(w, scene, ground, way, world); winter = new Winter({ w, scene, ground, way, world, renderer, furniture: ground.furniture }); winter.roads = roads; guides = new Guides(w, scene, renderer); walks = new WalkSignals(w, scene, roads, life, ground.furniture); ground.furniture?.on((o) => o.kind === 'guide' && guides.fell(o)); crows = life.roost.length ? new Crows(scene, w, life) : null; idle = new CarSim(ground); idle.spec = specOf('wren'); cams = new Cameras(cam, ground); applyTime();
    fleet = new Fleet({ w, ground, world, scene, env: () => env.texture }); game.bays = makeBays(w, ground, STARTS.filter((s) => s.bay).map((s) => [s.name, ...project(w.origin, ...s.at)])); fleet.setOptions(aids()); fleet.setBays(game.bays); fleet.others = () => friends?.cars() || []; scene.add(bayMarkers(w, game.bays)); player = new Player({ w, ground, fleet, scene, events, look: save.slot.look }); player.figure.setEnv(env.texture); player.cycles = cycles; cycles.setEnv(env.texture);
    Object.assign(game, { w, world, ground, roads, traffic, cams, map: new MapDraw(w) }); big = new BigMap(game.map, game); hud = new Hud(game); act = new Interact({ player, fleet, events, sound, save, toast, el: $('#lock') }); events.on('enterCar', ({ car }) => { cams.a = cams.p = 0; cams.pos.copy(cam.position); document.exitPointerLock?.(); if (car.stolen) toast('Drive it to a garage bay marked G to keep it'); }); events.on('state', ({ to }) => { if (to === 'exiting') { input.throttle = input.brake = 0; cams.reset(player.walker, false); } });
    career = game.campaign = new Campaign({ game, save, w, ground, roads, scene, player, cams, fleet, sound, toast, events, setRoute, pad, openLot: () => setState('garage'), openOrder: () => setState('order'), openResult: () => setState('result'), openWork: (station, title) => { setState('work'); bench.open(station, title, env.texture); }, putAt: (p) => { inside.close(); player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); } }); career.sheet = sheet = new Sheet({ show: () => setState('sheet'), done: () => setState('play') }); inside = career.inside = new Inside({ renderer, player, cams, cam, camp: career, sound, toast, save, S, ground, city0: scene, now: () => now || light(), city: street, order: (name, done) => career.menu(name, done), relight: () => applyTime(), moved: () => { $('#hud').classList.toggle('indoors', inside.on); hud.hideLabels(); friends?.hideTags(); hud.prompt(null); } }); events.on('teleport', () => inside.close()); career.carNear = () => act.prompt(); act.wanted = () => career.wanted; career.boardClosed = career.orderDone = () => setState('play'); bench = new Bench({ canvas: $('#view'), sound, pad, look: () => save.slot.look, leave: stopWork, done: (s) => { setState('play'); career.worked(s); } }); game.guards.teleport.push((trip) => career.refuse(trip));
    town = career.town = new TownMap(career, big);
    const struck = (hit, move, hold = 0.03, cop = false) => { const m = MOVES[move]; sound.smack(m.thud, hit === 'person'); cams.shake(m.thud * 0.006); stopped = hold; events.emit('punch', { hit, move, cop, x: player.body.x, z: player.body.z, mode: save.mode }); };
    punch = new Punch({ player, people, fleet, ground, friends: () => friends?.targets() || [], on: { friend: (p, b, m) => { friends.room.blow(p.id, { ...b, down: Math.random() < b.down }); struck('person', m, 0.06); }, swing: (m) => sound.swish(m), person: (p, m, down) => struck('person', m, down ? 0.075 : 0.05, !!p.cop), thing: (o, m) => struck(o.kind, m), wall: (m) => struck('wall', m), car: (v, m) => { struck('car', m); if (v.locked && !(v.alarm > 0)) { act.alarms.ring(v); events.emit('alarm', { car: v, tier: v.tier, x: v.sim.x, z: v.sim.z, mode: save.mode }); } } } });
    people.on = { hitPlayer: (p, dx, dz, c) => { if (!player.walking || !running()) return; sound.smack(4, true); cams.shake(0.05); const again = player.sore > 0 && c.name === 'haymaker'; player.sore = 6; if (!again || !player.fall({ v: [dx * 2.2, 1, dz * 2.2], hits: [[2, dx * 18, 4, dz * 18]] })) player.flinch(c.side, dx * 2.4, dz * 2.4); }, spill: (p, v) => { const q = cycles.make(p.ride, p.paint || '#23272b', p); q.sim.roll = p.tip || 0; cycles.spill(q, v); }, runDown: (p, a) => { if (player.riding && a.sim === player.ride.sim) { const s = player.ride.sim; if (s.vf > 4.6) s.crash = { nx: -Math.sin(s.h), nz: -Math.cos(s.h), v: s.vf * 0.7 }; else s.vf *= 0.4; cams.shake(0.05); events.emit('struck', { cop: !!p.cop, speed: a.v, x: p.x, z: p.z, mode: save.mode }); } sound.smack(Math.min(9, 2 + a.v * 0.5), true); if (player.driving && a.sim === player.car.sim) { cams.shake(Math.min(0.12, a.v * 0.006)); events.emit('struck', { cop: !!p.cop, speed: a.v, x: p.x, z: p.z, mode: save.mode }); } } };
    loadJolt().then((J) => { const far = (e) => Math.hypot(e.x - cam.position.x, e.z - cam.position.z); impact = new Impact({ J, scene, ground, world, player, people, fleet, traffic, police: chase.police, marks, on: {
      crash: (e) => { if (impact.t < (impact.quiet || 0) && e.power < impact.loud) return; impact.quiet = impact.t + 0.09; impact.loud = e.power * 1.3; sound.crash(e.power, e.mine ? 0 : far(e)); if (e.mine) { cams.shake(Math.min(0.3, e.power * 0.011)); if (e.power > 9) stopped = 0.05; } }, glass: (x, z, n) => sound.glass(n, far({ x, z })), alarm: (v) => act.alarms.ring(v), hurt: (v) => { sound.smack(Math.min(9, 3 + v * 0.4), true); cams.shake(0.12); } } }); cycles.impact = impact; new Scatter({ w, breakables: ground.breakables, site, props, impact }); if (window.__game) window.__game.impact = impact; }).catch((e) => console.warn('The physics could not be loaded, so nobody falls over:', e));
    marks = new Marks(scene, ground); events.on('teleport', () => marks.clear()); events.on('drift', ({ score, best }) => { if (best) save.slot.drift = score; toast(best ? `Best drift yet: ${score.toLocaleString('en-US')}` : `Drift: ${score.toLocaleString('en-US')}`); }); events.on('driftLost', () => toast('Drift lost')); events.on('exitCar', () => { drift.reset(); hud.drift(null); });
    chase = game.chase = new Chase({ people, tackle: (o, dx, dz) => { if (player.riding) { sound.smack(5, true); return player.thrown([dx * 3.2, 0.9, dz * 3.2], { hits: [[1, dx * 26, 0, dz * 26]], wait: 1.1 }); } if (!player.walking) return false; sound.smack(5, true); cams.shake(0.06); return player.fall({ v: [dx * 3.2, 0.9, dz * 3.2], hits: [[1, dx * 26, 0, dz * 26]], wait: 1.1 }); }, game, w, ground, roads, traffic, scene, sound, events, toast, night: () => night, wet: () => wet, view: () => (player.driving ? player.body.h : cams.view), wanted: () => career.c?.wanted || 0, fine: (n) => career.fined(n), jailed: (stolen) => career.jailed(stolen), release: () => { const b = player.body; placeWalker(b.x, b.z); game.route = null; const hot = fleet.list.filter((v) => v.stolen); for (const v of hot) { v.keepsake = false; fleet.remove(v); } return hot.length > 0; } }); chase.police.ease = (s) => people.limit(s);
    const restart = () => { player.figure.dress(save.slot.look); game.started = false; menu.label('Start'); };
    cloud = new Cloud(save, () => menu?.online()); menu = new Menu(save, { cloud, start: (v) => { game.started = false; menu.label('Start'); begin(v); menuView(false); }, mode: (m) => { restart(); begin(save.slot.last ? 'last' : S.start); menuView(false); hud.drift(null); drift.reset(); events.emit('mode', { mode: m }); }, file: () => { events.emit('mode', { mode: save.mode }); restart(); begin(save.slot.last ? 'last' : 'college'); menuView(menu.at === 'you'); }, page: (n) => { if (player) menuView(n === 'you'); }, loaded: () => { restart(); begin(save.slot.last ? 'last' : S.start); menuView(false); }, dress: (l) => { player.figure.dress(l); if (!shown?.person && player.driving) menuView(true); }, closeup: (on) => { cams.face = on; }, time: applyTime, quality: applyQuality, volume: () => { sound.volume = S.sound; }, aids: () => fleet.setOptions(aids()), say: toast, go: () => setState('play'), garage: () => setState('garage'), address: openAddress });
    garage = new Garage({ ground, save, back: () => leaveGarage(), shop: () => ({ atLot: career.atLot, cash: career.c.cash, buy: (c) => career.buy(c) }), take: (c, color) => { if (!mayTravel({ ...player.body, name: title(c) }, true)) return; save.slot.car = c.id; save.slot.paint[c.id] = color; const at = arriveByCar(w, ground, roads, player.body.x, player.body.z, '', c.W, player.body.y); if (!at) return toast('There is no street on this map to drive on'); if (player.driving) player.walk(at.x, at.z, at.h, at.y); const old = fleet.list.find((v) => v.spec.id === c.id && v.keepsake && !v.stolen); if (old) fleet.remove(old); putCar(newCar(c.id, color, at), at); setState('play'); toast(title(c)); } });
    goto_ = new GoTo({ w, near: () => player.body, go: (r, drive) => { const ok = jump({ ...r, name: r.label }, !drive); setState(ok ? 'play' : goto_.from); }, closed: (quiet) => { if (!quiet) setState(goto_.from === 'map' ? 'play' : goto_.from); } });
    try { begin(menu.start); } catch (e) { console.warn('saved game', e); save.problem = 'unusable'; save.abandon(); menu.start = undefined; menu.build(); restart(); begin(menu.start); } setState('menu');
    friends = new Friends({ bikes: () => cycles.mat, act: () => punch.pose, impact: () => impact, falls: () => impact?.falls, struck: (b) => { sound.smack(b.down ? 6 : 4, true); cams.shake(0.06); }, ran: (p, v) => { sound.smack(Math.min(9, 2 + v * 0.5), true); cams.shake(0.05); events.emit('struck', { cop: false, speed: v, x: player.body.x, z: player.body.z, mode: save.mode }); }, plant: (seed) => fleet.replant(seed, player.car, player.body.x, player.body.z), S, keep, save, player, fleet, traffic, scene, cam, toast, input, w, ground, roads, env: () => env.texture, view: () => game.q.view, playing: running, lights: () => lightsOn, setTime: (t) => { S.time = t; applyTime(); menu.sync(); }, carNow, mayTravel, moved: (at, name) => { game.route = null; if (player.driving) putCar(player.car, at); else { player.walk(at.x, at.z, at.h, at.y); cams.reset(player.walker, false); } events.emit('teleport', { x: at.x, z: at.z, name, driving: player.driving }); }, play: () => setState('play'), indoors: (id) => together?.in.has(id) }); addEventListener('pagehide', () => cloud.push(false, true)); cloud.look(); const road = new SharedRoad({ room: () => friends.room, traffic, police: () => chase?.police, clock: { get: () => friends.time(), set: (t) => friends.setClock(t) }, poses: () => friends.poses(), spec: (id) => friends.room.players.get(id)?.spec, indoors: (id) => together.in.has(id) }); chase.handOver = () => road.share(); const life2 = new SharedLife({ room: () => friends.room, road, people, fleet, furniture: ground.furniture, cycles, player, impact: () => impact, seen: friends.seen, blow: (id, b) => friends.room.blow(id, b) }); together = new Together({ road, life: life2, cloud, friends, camp: career, inside, bench, save, toast, env: () => env.texture, state: () => state, open: (s, title) => { setState('work'); bench.open(s, title, env.texture); } }); if (save.problem) toast('The saved game could not be read, so a new one was started');
    if (import.meta.env.DEV) window.__game = { together, cloud, inside, chase, cycles, punch, S, save, world, traffic, roads, ground, game, w, cam, cams, renderer, scene, input, keys, tick, setState, applyTime, applyQuality, placeOnRoad, placeWalker, player, walkers, people, guides, walks, fleet, act, garage, bench, begin, site, winter, career, punch, U, friends, room: friends.room, get sim() { return ensureCar().sim; }, setCar: (id) => { if (player.driving) player.walk(player.car.sim.x, player.car.sim.z, 0); fleet.list.forEach((v) => { v.keepsake = false; }); save.slot.car = id || save.slot.car; ensureCar(); }, setCam: (m) => { cams.car = m; }, fps: () => fps, state: () => state };
  } catch (e) { console.error(e); $('#go').textContent = 'Could not load the map'; toast(e.message); }
})(); requestAnimationFrame(frame);
