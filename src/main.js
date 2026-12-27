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
import { Props, Crows, loadLife, addSolids } from './life.js';
import { Site, addSite } from './site.js';
import { Winter } from './winter.js';
import { Campaign } from './campaign.js';
import { skyAt } from './life-sim/sky.js';
import { Punch } from './punch.js';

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
 *   punch     { hit, x, z, mode }          hit: person, car, wall or the kind of street furniture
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

let w, world, ground, roads, traffic, big, player, fleet, act, cams, hud, menu, garage, goto_, friends, chase, marks, people, walkers, props, crows, guides, walks, site, winter, career, bench, punch, idle, env, state = 'load', dyn = 1, wet = false, lightsOn = false, night = 0, last = 0, fps = 60, saveT = 0;
const game = {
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
  const t = now; inked = career?.life?.minute ?? -1; const s2 = new THREE.Scene(), k = sky.clone(); s2.add(k); const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.night > 0.9 ? '#0a0c10' : '#4a4c48' })); fl.position.y = -4; s2.add(fl); env?.dispose(); env = pmrem.fromScene(s2, 0.02, 0.1, 100); fleet?.setEnv(env.texture); friends?.setEnv(env.texture); player?.figure.setEnv(env.texture);
}
function fogReach() { const q = game.q, fog = now.fog; if (!q) return; scene.fog.near = q.view * 0.35 * fog; scene.fog.far = Math.max(q.view * 1.9, 1600) * fog; }
function applyQuality() {
  const q = { ...QUALITY[S.quality] }, fog = (now || light()).fog; q.view *= S.view; q.trees = S.trees ? q.trees * S.view : 0; if (!S.trees) q.density = 0; q.view *= fog < 0.6 ? 0.75 : 1; game.q = q; fogReach(); const sh = S.shadows && q.shadow && S.look !== 'blueprint';
  if (renderer.shadowMap.enabled !== !!sh) { renderer.shadowMap.enabled = !!sh; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); } sun.castShadow = !!sh; if (sh && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(q.shadow, q.shadow); }
  shadowReach(); winter?.reach(scene.fog); if (world) world.bulbs.visible = S.lights; U.uDetail.value = S.detail && S.quality !== 'low' ? 1 : 0; dyn = 1; capped = false; tried = 0; world?.setQuality(q); if (traffic) traffic.max = Math.round(q.traffic * S.traffic); if (people) { people.max = Math.round(CROWD[S.quality] * Math.min(1, S.people)); people.scale = S.people; } resize();
}
/** Tight shadows on foot, where they are seen up close; wide ones at speed. */
function shadowReach() { const q = game.q, foot = player && !player.driving, r = foot ? (q.shadow >= 2048 ? 60 : 45) : q.shadow >= 4096 ? 170 : q.shadow >= 2048 ? 120 : 80; if (r === game.sr) return; game.sr = r; sun.shadow.normalBias = foot ? 0.08 : 0.35; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 700 }); sun.shadow.camera.updateProjectionMatrix(); }
function resize() { const q = game.q || QUALITY.high; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr) * S.scale * dyn); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
const cycle = (k, all, apply, say) => { const l = Object.keys(all); S[k] = l[(l.indexOf(S[k]) + 1) % l.length]; apply(); menu.sync(); keep(); toast(say(all[S[k]])); };

// ------------------------------------------------------------ placing the player
const newCar = (id, color, at, o) => fleet.add(specOf(id), color || save.slot.paint[id], at.x, at.z, at.h, { y: at.y, ...o });
/** Move a car somewhere, clearing traffic that would be in the way. */
function putCar(v, at) { fleet.unpark(v); v.sim.place(at.x, at.z, at.h, at.y); fleet.clear(v); v.settled = false; if (v !== player.car || !player.driving) player.sit(v); traffic.list = traffic.list.filter((c) => Math.hypot(c.x - at.x, c.z - at.z) > 25); cams.reset(v.sim, true); }
function placeOnRoad(x, z, max = 5) { const v = ensureCar(), n = roads.nearest(x, z, max, 3) || roads.nearest(x, z, 7, 9); if (!n) return; const e = w.edges[n.e], off = e[5] ? 0 : Math.min(e[6] / 20, 2.4); putCar(v, { x: n.x - Math.cos(n.h) * off, z: n.z + Math.sin(n.h) * off, h: n.h, y: e[10] ? e[10][n.k / 2 - 1] / 100 : terrain(w, n.x, n.z) }); }
/** The car friends should see: the one in use, else the one this player would get. */
function carNow() { const v = player.driving ? player.car : game.lastCar(); if (v) return { id: v.spec.id, color: v.color }; const c = specOf(save.slot.car), id = isFree(c) || save.slot.owned.includes(c.id) ? c.id : 'wren'; return { id, color: save.slot.paint[id] || specOf(id).color }; }
function ensureCar(id = save.slot.car) { if (player.driving) return player.car; const c = specOf(id), v = game.lastCar() || newCar(isFree(c) || save.slot.owned.includes(c.id) ? c.id : 'wren', null, player.walker); player.sit(v); return v; }
function placeWalker(x, z, name) { const p = arriveOnFoot(w, ground, roads, x, z, name); player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); }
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
function put(which) {
  player.set('walking'); player.car = null; fleet.reset(save.slot.taken); act.cancel(); ground.furniture?.reset(); game.route = null; const l = save.slot.last, camp = save.mode === 'campaign', usable = (c) => camp ? save.slot.owned.includes(c.id) : c.stolen || isFree(specOf(c.id)) || save.slot.owned.includes(c.id);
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
  if (s === 'drive') { ensureCar(); s = 'play'; } const was = state; state = s; keys.clear(); $('#menu').hidden = s !== 'menu' && s !== 'garage'; $('#menu').classList.toggle('in-garage', s === 'garage'); $('#garage').hidden = s !== 'garage'; $('#hud').hidden = s === 'menu' || s === 'garage' || s === 'work'; $('#map').hidden = s !== 'map'; $('#jobs').hidden = s !== 'jobs'; $('#order').hidden = s !== 'order'; $('#work').hidden = s !== 'work'; $('#result').hidden = s !== 'result'; if (s !== 'work') bench?.close(); else { hud.hideLabels(); friends.hideTags(); } if (s === 'garage') garage.from = was; if (s === 'jobs') career.board(); if (s === 'order') career.order(); if (s !== 'play') { act?.cancel(); document.exitPointerLock?.(); hud?.prompt(null); }
  if (s === 'garage') { garage.open(env.texture); hud.hideLabels(); friends.hideTags(); } else garage?.close(); if (s === 'menu') { menuView(false); menu.label(game.started ? 'Keep going' : 'Start'); if (was === 'play') { remember(); menu.start = 'last'; menu.build(); } hud.hideLabels(); } if (s === 'play') { sound.volume = S.sound; sound.start(); document.activeElement?.blur(); if (!game.started) { game.started = true; events.emit('start', { mode: save.mode }); } grab(); }
}
/** Menu picture: the player, or their car, from an open side. Choosing clothes always shows the person. */
let shown = null;
function menuView(person) { const car = player.driving && !person; shown = { person: person && player.driving, r: car ? 6.5 + player.car.spec.L * 1.25 : 4.4 }; if (shown.person) { const v = player.car, s = v.sim, side = [1, -1].find((q) => { const [x, z] = player.door(v, q, 1.1); return !ground.hit(x, z, 0.4, s.y); }) || 1, [x, z] = player.door(v, side, 1.1); shown.at = { x, z, y: ground.height(x, z, s.y), h: s.h + (side * Math.PI) / 2 }; } cams.frame(shown.at || player.body, shown.r); }
/** Slide the picture into the part of the screen the menu leaves free. */
function besideMenu(on) { const r = on && $('#home').getBoundingClientRect(), free = on ? innerWidth - r.right : 0; if (free > 220) cam.setViewOffset(innerWidth, innerHeight, -Math.round((r.right + innerWidth) / 2 - innerWidth / 2), 0, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset(); }
function toggleMap(on) { if (!playing() && state !== 'map') return; if (on) { setState('map'); big.open(player.body.x, player.body.z); } else setState('play'); }
function openAddress() { const from = state; if (!['menu', 'play', 'map'].includes(from)) return; quiet(); setState('goto'); if (from === 'menu') $('#menu').hidden = false; goto_.from = from; goto_.open(); }
/** Look around with the mouse on foot. Browsers may refuse; dragging always works. */
function grab() { if (!playing() || player.driving || document.pointerLockElement) return; try { $('#view').requestPointerLock()?.catch?.(() => {}); } catch { /* not available */ } }

// ------------------------------------------------------------ input
const VIEW = { KeyG: () => cycle('quality', QUALITY, applyQuality, (q) => `Graphics: ${q.label}`), KeyV: () => cycle('look', LOOKS, applyTime, (l) => `Style: ${l}`), KeyT: () => (career.on ? toast('The clock sets the light in the campaign') : cycle('time', TIMES, applyTime, (t) => t.label)), KeyC: () => toast(cams.next(player.driving)), KeyM: () => toggleMap(true), KeyN: () => (career.on ? toast('No shortcuts in the campaign. Walk there, or drive') : openAddress()), KeyJ: () => { if (career.on) setState('jobs'); }, Escape: () => setState('menu') };
const leaveGarage = () => setState(garage.from === 'play' ? 'play' : 'menu'), jab = () => { if (!act.busy && !career.carrying) punch.start(); }, stopWork = () => { career.quit(); setState('play'); };
const back = () => { const b = player.body; if (player.driving) placeOnRoad(b.x, b.z, 7); else placeWalker(b.x, b.z); }, gear = (d) => { if (S.manual) player.car.sim.shift(d); }, leave = () => { const why = player.exit(); if (why) toast(why); else grab(); };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || state === 'load') return; const k = e.code; pad.used = false; if (state === 'goto') { if (k === 'Escape') goto_.close(); return; } if (state === 'menu') { if (k === 'Escape' && game.started) setState('play'); return; } if (state === 'garage') { if (k === 'Escape') leaveGarage(); return; } if (state === 'jobs') { if (k === 'Escape' || k === 'KeyJ') setState('play'); return; } if (state === 'work') { if (k === 'KeyF' || k === 'Escape') stopWork(); else { if (/^(Arrow|Space)/.test(k)) e.preventDefault(); if (!e.repeat) bench.key(k, true); } return; } if (state === 'result') { if (['Escape', 'KeyF', 'KeyE'].includes(k)) setState('play'); return; } if (state === 'order') { if (career.orderKey(k)) e.preventDefault(); else if (k === 'Escape' || k === 'KeyF') setState('play'); return; } if (state === 'map') { if (k === 'KeyM' || k === 'Escape') toggleMap(false); else if (k === 'KeyN') { e.preventDefault(); openAddress(); } return; }
  if (/Arrow|Space|Tab/.test(k)) e.preventDefault(); if (e.repeat) return; keys.add(k); if (act.busy) { if (k === 'KeyE' || k === 'Space') act.down(); else if (k === 'KeyF' || k === 'Escape') act.cancel(); return; }
  if (VIEW[k]) { e.preventDefault(); VIEW[k](); } else if (k === 'KeyR') back(); else if (player.driving) { if (k === 'KeyE') { if (!career.down()) gear(1); } else if (k === 'KeyQ') gear(-1); else if (k === 'KeyF') leave(); else if (k === 'KeyL') lightsOn = !lightsOn; else if (k === 'KeyH') sound.horn(true); } else if (k === 'KeyE') { if (!career.down()) act.down(); } else if (k === 'KeyP') jab();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyH') sound.horn(false); if (e.code === 'KeyE') act?.up(); bench?.key(e.code, false); }); addEventListener('blur', () => { keys.clear(); act?.up(); sound.horn(false); }); document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) setState('menu'); }); addEventListener('pagehide', () => { if (game.started) remember(); });
let drag = null; $('#view').onpointerdown = (e) => { drag = [e.clientX, e.clientY]; grab(); }; addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => { const locked = !!document.pointerLockElement; if (state === 'garage' && drag) garage.drag(e.clientX - drag[0]); else if (playing() && (locked || drag)) cams.turn((locked ? e.movementX : e.clientX - drag[0]) * S.mouse, (locked ? e.movementY : e.clientY - drag[1]) * S.mouse, player.driving); if (drag) drag = [e.clientX, e.clientY]; });
// Esc releases the mouse before the page hears the key, so losing the lock is what opens the menu.
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing() && !player.driving && player.state !== 'entering') { if (act.busy) act.cancel(); else setState('menu'); } });
/** Buttons on the menu, map, garage and address screens. */
function padScreens() {
  const hit = (...a) => a.some((i) => pad.hit(i)), { A, B, BACK, START } = pads; let used = true;
  if (state === 'menu') { if (hit(A) || (game.started && hit(B, START))) setState('play'); else used = false; } else if (state === 'map' && hit(B, BACK, START)) toggleMap(false); else if (state === 'garage' && hit(B, START)) leaveGarage(); else if (state === 'jobs' && hit(B, START, pads.LB)) setState('play'); else if (state === 'work' && (hit(START) || (!bench.asks && hit(B)))) stopWork(); else if (state === 'result' && hit(A, B, START)) setState('play'); else if (state === 'order') { if (hit(B, START)) setState('play'); else if (hit(A)) document.activeElement?.click(); else if (hit(pads.X)) career.eatNow(); else if (hit(12, 13)) career.orderMove(pad.hit(12) ? -1 : 1); else used = false; } else if (state === 'goto' && hit(B, START)) goto_.close(); else used = false; if (used) pad.eat();
}
function readInput(dt) {
  const d = (...a) => a.some((k) => keys.has(k)), up = d('KeyW', 'ArrowUp') ? 1 : 0, down = d('KeyS', 'ArrowDown') ? 1 : 0, left = d('KeyA', 'ArrowLeft') ? 1 : 0, right = d('KeyD', 'ArrowRight') ? 1 : 0, driving = player.driving; input.throttle = driving ? up : 0; input.brake = driving ? down : 0; input.steer = driving ? left - right : 0; input.hand = driving && d('Space'); let f = up - down, s = left - right, run = d('ShiftLeft', 'ShiftRight'), busy = act.busy, hop = !busy && d('Space');
  input.analog = pad.used || undefined;
  if (pad.on) {
    const { A, B, X, Y, LB, RB, LT, RT, BACK, START, STICK } = pads, [x, y, rx, ry] = pad.axes, dead = (v) => (Math.abs(v) > 0.12 ? v : 0); if (dead(rx) || dead(ry)) cams.turn(dead(rx) * dt * 900, dead(ry) * dt * 700, driving);
    if (driving) { if (Math.abs(x) > 0.1) input.steer = -Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.5; input.throttle = Math.max(input.throttle, pad.value(RT)); input.brake = Math.max(input.brake, pad.value(LT)); input.hand ||= pad.down(A); if (pad.hit(LB)) gear(-1); if (pad.hit(RB)) gear(1); if (pad.hit(X)) leave(); if (pad.hit(B)) back(); }
    else if (act.busy) { if (pad.hit(X) || pad.hit(A)) act.down(); else if (pad.hit(B)) { act.cancel(); pad.eat(); } }
    else { f -= dead(y); s -= dead(x); run ||= pad.down(B) || pad.down(STICK); hop ||= pad.down(A); if (pad.hit(X)) { if (!career.down()) act.down(); } else if (pad.up(X)) act.up(); if (pad.hit(RT)) jab(); if (pad.hit(LB)) VIEW.KeyJ(); }
    if (pad.hit(Y)) VIEW.KeyC(); if (pad.hit(BACK)) toggleMap(true); if (pad.hit(START)) setState('menu');
  }
  const sy = Math.sin(cams.view), cy = Math.cos(cams.view), go = busy ? 0 : 1; stride.mx = (sy * f + cy * s) * go; stride.mz = (cy * f - sy * s) * go; stride.run = run && !career.weak; stride.jump = hop; stride.reach = busy || act.hold > 0 || career.carrying ? 1 : 0; stride.punch = punch.pose;
}

// ------------------------------------------------------------ loop
// Lower the resolution only while it actually buys frame rate; a capped display never gets blurry.
let slow = 0, quick = 0, tried = 0, capped = false;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (!player || state === 'load') return; pad.poll(); if (pad.on) padScreens(); const dt = clamp(raw, 0.001, 0.05); fps += (1 / Math.max(raw, 0.001) - fps) * 0.05; if (state === 'garage') { act.update(dt, false); garage.render(renderer, dt); return; } if (state === 'work') { bench.render(renderer, dt); return; } tick(dt); if (!S.auto || capped || !playing() || document.hidden) return;
  slow = fps < 48 ? slow + raw : 0; quick = fps > 57.5 ? quick + raw : 0; if (slow > 2.5) { slow = 0; if (!tried) tried = fps; else if (dyn <= 0.85 && fps < tried * 1.08) { capped = true; dyn = 1; resize(); return; } if (dyn > 0.55) { dyn -= 0.1; resize(); } } else if (quick > 8 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); quick = 0; tried = 0; resize(); }
}
const drift = new Drift(events);
function driveStep(dt, sim) {
  sim.step(dt, input, wet); friends.collide(sim); (player.car.damage ||= new Damage()).update(player.car.vis, sim); if (save.mode === 'freeplay') { drift.best = save.slot.drift; hud.drift(drift.update(dt, sim, sim.impact) && drift.points > 30 ? drift : null); } save.slot.driven += sim.speed * dt; if (sim.impact > 1.5) { sound.thud(sim.impact); events.emit('collision', { speed: sim.impact, own: sim.blow || 0, car: player.car }); if (sim.impact > 9) toast('Hard hit. Press R to get back on the road'); } sim.impact = sim.blow = 0; sim.sub = sim.kind === 3 ? sim.sub + dt : 0; if (sim.sub > 2.5) { back(); toast('Pulled out of the water'); } if (sim.edge) { sim.edge = 0; toast('Edge of the map'); }
}
function footfall() { const f = player.figure, k = Math.floor(f.phase * 2), W = player.walker; if (k !== footfall.k && W.speed > 0.8 && !W.air && sound.ctx) { const c = sound.ctx, s = c.createBufferSource(), q = c.createBiquadFilter(), v = c.createGain(), hard = ground.kind(W.x, W.z, W.y) !== 0; s.buffer = sound.noise; q.type = 'bandpass'; q.frequency.value = (hard ? 900 : 380) + Math.random() * 160; q.Q.value = 0.9; v.gain.setValueAtTime(0.05 + W.speed * 0.012, c.currentTime); v.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (hard ? 0.06 : 0.11)); s.connect(q).connect(v).connect(sound.comp); s.start(0, Math.random()); s.stop(c.currentTime + 0.13); } footfall.k = k; }
function carLights(v, driving) { const m = v.vis.mats; m.tail.emissiveIntensity = driving && v.sim.braking ? 3 : driving && lightsOn ? 0.9 : 0.1; m.head.emissiveIntensity = driving && lightsOn ? 3 : 0.15; }
/** The city around the player must never stop the game: a part that fails is reported once and skipped for that frame. */
const failed = new Set(); function safely(name, run) { try { run(); } catch (e) { if (!failed.has(name)) { failed.add(name); console.error(`${name} failed:`, e); } } }
/** People on foot and on bikes: what they can see of cars and of the player. */
function crowd(dt, live, car) {
  const e = cam.matrixWorld.elements, W = player.walking ? player.walker : null, cars = traffic.list.filter((c) => !c.police).map((c) => ({ sim: c, spec: traffic.kinds[c.kind]?.spec || c.spec })); for (const v of fleet.list) cars.push({ sim: v.sim, spec: v.spec, own: live && player.driving && v === car }); for (const u of chase?.police.units || []) cars.push({ sim: u.sim, spec: u.sim.spec, own: true });
  people.update(dt, { eye: { x: cam.position.x, z: cam.position.z, h: Math.atan2(-e[8], -e[10]) }, foot: W && { x: W.x, z: W.z, speed: W.speed, h: W.h }, cars, t: traffic.t }); traffic.walkers = people.walkers;
}
function tick(dt) {
  friends?.draw(); if (state === 'map' || state === 'goto' || state === 'jobs' || state === 'order') { friends?.mapTick(dt, state === 'map' ? big : null); chase?.quiet(dt); sound.update(player.driving ? player.car.sim : idle, input, wet, false); return; } U.uTime.value += dt; const live = playing(); if (live) { readInput(dt); if (player.driving) driveStep(dt, player.car.sim); player.update(dt, stride); if (player.walking) { save.slot.walked += player.walker.speed * dt; footfall(); } punch.update(dt); act.update(dt, true); events.emit('step', { dt, player: player.info() }); if ((saveT += dt) > 5) { saveT = 0; remember(); } } else { player.update(dt, { mx: 0, mz: 0 }); act.update(dt, false); }
  career.update(dt, live); moveSky(dt); const driving = player.driving, b = player.body, car = player.car, sim = driving ? car.sim : null; traffic.obstacles = fleet.list.filter((v) => v !== car).map((v) => v.sim); safely('traffic', () => traffic.update(dt, live ? b : null, b)); fleet.update(dt, b.x, b.z, car, act.car); safely('people', () => crowd(dt, live, car)); if (car) { if (driving) fleet.pose(car, sim.steer); carLights(car, driving); } shadowReach();
  besideMenu(!live); if (!live) { const at = shown?.at || b; if (shown?.at) { const F = player.figure; F.root.visible = true; F.root.position.set(at.x, at.y - player.sink(at.x, at.z, at.y), at.z); F.root.rotation.y = at.h; F.pose(dt, { speed: 0, air: false }); } cams.orbitMenu(dt, at, shown?.r || 4.4); } else if (driving) cams.drive(dt, sim, !!drag, car.vis); else cams.walk(dt, player.walker, player.walker.speed > 0.5, !!document.pointerLockElement);
  if (car) car.vis.root.visible = !(live && driving && cams.car === 1); const seated = !!(live && driving && cams.car === 4 && car.vis.cabin && car.vis.helm); safely('dash', () => { cockpit.fit(seated ? car.vis : null); cockpit.update(dt, sim, $('#mini canvas'), night, !input.throttle); }); sound.inside = seated; dry.value = seated ? 2.6 : 0; if (live && player.walking && (cams.foot === 1 || cams.dist < 0.75)) player.figure.root.visible = false; world.update(cam.position); traffic.draw(cam.position, night); chase?.draw(dt, live); fleet.draw(cam, night); safely('drawing people', () => walkers.draw(people, cam, { rain: wet, cold: true })); props.update(cam.position); safely('winter', () => winter.update(dt, cam, { S, wet, night, dry: dry.value, sound, live })); safely('campus', () => site.update(cam.position, U.uTime.value, S.quality)); safely('guide signs', () => guides.update(cam.position, dt, S.view)); safely('walk signals', () => walks.update(cam.position, dt, traffic.t)); safely('crows', () => crows?.update(cam.position, hour(), S.quality)); if (live) marks?.update(dt, [...(sim ? [sim] : []), ...(chase?.police.units.map((u) => u.sim) || [])], { wet, light: 1 - night * 0.8 });
  const fx = Math.sin(b.h), fz = Math.cos(b.h), o = driving ? car.spec.L / 2 : 0; beam.intensity = driving && lightsOn ? (night > 0.9 ? 420 : 60) : 0; if (driving) { beam.position.set(b.x + fx * o, b.y + 0.85, b.z + fz * o); beam.target.position.set(b.x + fx * (o + 16), b.y + 0.1 + Math.sin(b.pitch) * 16, b.z + fz * (o + 16)); }
  const ahead = driving ? 30 : 0, st = ((game.sr * 2) / (game.q.shadow || 1024)) * 8, ax = Math.round((b.x + (cam.position.x - b.x) * 0.2 + fx * ahead) / st) * st, az = Math.round((b.z + fz * ahead) / st) * st; sun.target.position.set(ax, b.y, az); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 320); rain.position.copy(cam.position); sound.update(sim || idle, input, wet, live && driving); safely('traffic sound', () => sound.passing(traffic, cam, dt, live, driving));
  let fresh = false; if (live) { const ask = career.prompt() || act.prompt(); if (ask && pad.used) ask.key = 'X'; hud.prompt(ask); act.lock.keys(pad.used ? 'X' : 'E', pad.used ? 'B' : 'F'); fresh = hud.update(dt); } renderer.render(scene, cam); if (live) hud.moveLabels(); friends?.moveTags(); if (!S.fps) $('#perf').textContent = ''; else if (fresh) { const i = renderer.info.render; $('#perf').textContent = `${Math.round(fps)} fps\n${(i.triangles / 1e6).toFixed(2)}M tris  ${i.calls} draws`; }
}

(async () => {
  try {
    const extra = loadLife(import.meta.env.BASE_URL).catch((e) => { console.warn(e.message); return { benches: [], tables: [], racks: [], roost: [] }; }); w = await loadWorld(import.meta.env.BASE_URL, (p) => { $('#go').textContent = `Loading map ${Math.round(p * 100)}%`; }); const life = await extra; await Promise.all([500, 600, 700, 800].map((k) => document.fonts.load(`${k} 20px Overpass`)));
    ground = new Ground(w); addSolids(ground, life); const way = addSite(ground, w.sites || []); roads = new Roads(w); world = new World(w, scene, renderer); traffic = new Traffic(w, roads, ground, scene); people = new People({ w, ground, roads, life }); walkers = new Walkers(scene); props = new Props(w, scene, life); site = new Site(w, scene, ground, way, world); winter = new Winter({ w, scene, ground, way, world, renderer, furniture: ground.furniture }); winter.roads = roads; guides = new Guides(w, scene, renderer); walks = new WalkSignals(w, scene, roads, life, ground.furniture); ground.furniture?.on((o) => o.kind === 'guide' && guides.fell(o)); crows = life.roost.length ? new Crows(scene, w, life) : null; idle = new CarSim(ground); idle.spec = specOf('wren'); cams = new Cameras(cam, ground); applyTime();
    fleet = new Fleet({ w, ground, world, scene, env: () => env.texture }); game.bays = makeBays(w, ground, STARTS.filter((s) => s.bay).map((s) => [s.name, ...project(w.origin, ...s.at)])); fleet.setOptions(aids()); fleet.setBays(game.bays); fleet.others = () => friends?.cars() || []; scene.add(bayMarkers(w, game.bays)); player = new Player({ w, ground, fleet, scene, events, look: save.slot.look }); player.figure.setEnv(env.texture);
    Object.assign(game, { w, world, ground, roads, traffic, cams, map: new MapDraw(w) }); big = new BigMap(game.map, game); hud = new Hud(game); act = new Interact({ player, fleet, events, sound, save, toast, el: $('#lock') }); events.on('enterCar', ({ car }) => { cams.a = cams.p = 0; cams.pos.copy(cam.position); document.exitPointerLock?.(); if (car.stolen) toast('Drive it to a garage bay marked G to keep it'); }); events.on('state', ({ to }) => { if (to === 'exiting') { input.throttle = input.brake = 0; cams.reset(player.walker, false); } });
    career = game.campaign = new Campaign({ game, save, w, ground, roads, scene, player, cams, fleet, sound, toast, events, setRoute, pad, openLot: () => setState('garage'), openOrder: () => setState('order'), openResult: () => setState('result'), openWork: (station, title) => { setState('work'); bench.open(station, title, env.texture); }, putAt: (p) => { player.walk(p.x, p.z, p.h); cams.reset(player.walker, false); } }); career.boardClosed = career.orderDone = () => setState('play'); bench = new Bench({ canvas: $('#view'), sound, pad, look: () => save.slot.look, leave: stopWork, done: (s) => { setState('play'); career.worked(s); } }); game.guards.teleport.push((trip) => career.refuse(trip));
    const struck = (hit, power) => { sound.thud(power); events.emit('punch', { hit, x: player.body.x, z: player.body.z, mode: save.mode }); };
    punch = new Punch({ player, people, fleet, ground, on: { swing: () => sound.swish?.(), person: () => struck('person', 1.6), thing: (o) => struck(o.kind, 2), wall: () => struck('wall', 1.2), car: (v) => { struck('car', 3); if (v.locked && !(v.alarm > 0)) { act.alarms.ring(v); events.emit('alarm', { car: v, tier: v.tier, x: v.sim.x, z: v.sim.z, mode: save.mode }); } } } });
    marks = new Marks(scene, ground); events.on('teleport', () => marks.clear()); events.on('drift', ({ score, best }) => { if (best) save.slot.drift = score; toast(best ? `Best drift yet: ${score.toLocaleString('en-US')}` : `Drift: ${score.toLocaleString('en-US')}`); }); events.on('driftLost', () => toast('Drift lost')); events.on('exitCar', () => { drift.reset(); hud.drift(null); });
    chase = game.chase = new Chase({ game, w, ground, roads, traffic, scene, sound, events, toast, night: () => night, wet: () => wet, view: () => (player.driving ? player.body.h : cams.view), release: () => { const b = player.body; placeWalker(b.x, b.z); game.route = null; const hot = fleet.list.filter((v) => v.stolen); for (const v of hot) { v.keepsake = false; fleet.remove(v); } return hot.length > 0; } }); chase.police.ease = (s) => people.limit(s);
    const restart = () => { player.figure.dress(save.slot.look); game.started = false; menu.label('Start'); };
    menu = new Menu(save, { start: (v) => { game.started = false; menu.label('Start'); begin(v); menuView(false); }, mode: (m) => { restart(); begin(save.slot.last ? 'last' : S.start); menuView(false); hud.drift(null); drift.reset(); events.emit('mode', { mode: m }); }, again: () => { const look = save.slot.look; save.reset(); Object.assign(save.slot.look, look); save.write(); restart(); begin('college'); menuView(false); }, loaded: () => { restart(); begin(save.slot.last ? 'last' : S.start); menuView(false); }, dress: (l) => { player.figure.dress(l); menuView(true); }, time: applyTime, quality: applyQuality, volume: () => { sound.volume = S.sound; }, aids: () => fleet.setOptions(aids()), say: toast, go: () => setState('play'), garage: () => setState('garage'), address: openAddress });
    garage = new Garage({ ground, save, back: () => leaveGarage(), shop: () => ({ atLot: career.atLot, cash: career.c.cash, buy: (c) => career.buy(c) }), take: (c, color) => { if (!mayTravel({ ...player.body, name: title(c) }, true)) return; save.slot.car = c.id; save.slot.paint[c.id] = color; const at = arriveByCar(w, ground, roads, player.body.x, player.body.z, '', c.W, player.body.y); if (!at) return toast('There is no street on this map to drive on'); if (player.driving) player.walk(at.x, at.z, at.h, at.y); const old = fleet.list.find((v) => v.spec.id === c.id && v.keepsake && !v.stolen); if (old) fleet.remove(old); putCar(newCar(c.id, color, at), at); setState('play'); toast(title(c)); } });
    goto_ = new GoTo({ w, near: () => player.body, go: (r, drive) => { const ok = jump({ ...r, name: r.label }, !drive); setState(ok ? 'play' : goto_.from); }, closed: (quiet) => { if (!quiet) setState(goto_.from === 'map' ? 'play' : goto_.from); } });
    try { begin(menu.start); } catch (e) { console.warn('saved game', e); save.problem = 'unusable'; save.abandon(); menu.start = undefined; menu.build(); restart(); begin(menu.start); } setState('menu');
    friends = new Friends({ S, keep, save, player, fleet, traffic, scene, cam, toast, input, w, ground, roads, env: () => env.texture, view: () => game.q.view, playing, lights: () => lightsOn, setTime: (t) => { S.time = t; applyTime(); menu.sync(); }, carNow, mayTravel, moved: (at, name) => { game.route = null; if (player.driving) putCar(player.car, at); else { player.walk(at.x, at.z, at.h, at.y); cams.reset(player.walker, false); } events.emit('teleport', { x: at.x, z: at.z, name, driving: player.driving }); }, play: () => setState('play') }); if (save.problem) toast('The saved game could not be read, so a new one was started');
    if (import.meta.env.DEV) window.__game = { S, save, world, traffic, roads, ground, game, w, cam, cams, renderer, scene, input, keys, tick, setState, applyTime, applyQuality, placeOnRoad, placeWalker, player, walkers, people, guides, walks, fleet, act, garage, bench, begin, site, winter, career, punch, U, friends, room: friends.room, get sim() { return ensureCar().sim; }, setCar: (id) => { if (player.driving) player.walk(player.car.sim.x, player.car.sim.z, 0); fleet.list.forEach((v) => { v.keepsake = false; }); save.slot.car = id || save.slot.car; ensureCar(); }, setCam: (m) => { cams.car = m; }, fps: () => fps, state: () => state };
  } catch (e) { console.error(e); $('#go').textContent = 'Could not load the map'; toast(e.message); }
})(); requestAnimationFrame(frame);
