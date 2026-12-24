import '@fontsource/overpass/latin-500.css'; import '@fontsource/overpass/latin-600.css'; import '@fontsource/overpass/latin-700.css'; import '@fontsource/overpass/latin-800.css'; import '@fontsource/overpass-mono/latin-600.css'; import '@fontsource/overpass-mono/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { loadWorld, terrain } from './data.js';
import { U, TIMES, makeSky } from './materials.js';
import { World } from './world.js';
import { Ground, CarSim } from './physics.js';
import { Roads, Traffic } from './traffic.js';
import { CARS, PAINTS, buildCar } from './vehicles.js';
import { MapDraw, BigMap, arrow, friendArrow } from './maps.js';
import { Sound } from './audio.js';
import { project } from './geo.js';
import { Room, readCode, shove, BRAKE, LIGHTS } from './net.js';

const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const QUALITY = {
  low: { label: 'Low', dpr: 0.8, view: 900, near: 240, build: 228, leaf: 150, trees: 520, density: 0.4, tex: 512, shadow: 0, traffic: 12 },
  medium: { label: 'Medium', dpr: 1, view: 1600, near: 320, build: 228, leaf: 150, trees: 900, density: 0.65, tex: 1024, shadow: 1024, traffic: 22 },
  high: { label: 'High', dpr: 1.5, view: 2500, near: 420, trees: 1500, density: 0.9, tex: 1024, shadow: 2048, traffic: 34 },
  ultra: { label: 'Ultra', dpr: 2, view: 3800, near: 580, trees: 2400, density: 1, tex: 2048, shadow: 4096, traffic: 50 },
};
const LOOKS = { natural: 'Natural', model: 'Model', blueprint: 'Blueprint' };
const STARTS = [['Campus Way, UW Bothell / Cascadia', 'Between the college and the library', 47.7598, -122.1909], ['Main Street, Bothell', 'Downtown', 47.7606, -122.2065], ['Bothell High School', 'NE 180th St', 47.7603, -122.2205], ['Inglemoor High School', 'Simonds Rd NE', 47.7415, -122.2219], ['Woodinville High School', '136th Ave NE', 47.7707, -122.1613], ['North Creek High School', '35th Ave SE', 47.8249, -122.1812], ['Innovation Lab High School', 'Canyon Park', 47.7942, -122.2031], ['I-405 northbound', 'Full speed, straight away', 47.7702, -122.1857]];
let saved = {}; try { saved = JSON.parse(localStorage.getItem('northshore') || '{}'); } catch { /* first run */ }
const S = { car: 'wren', paint: null, start: 0, time: 'day', quality: 'high', look: 'natural', shadows: true, trees: true, traffic: 1, view: 1, scale: 1, auto: true, labels: true, fps: true, sound: 0.6, detail: true, ...saved }; const keep = () => { try { localStorage.setItem('northshore', JSON.stringify(S)); } catch { /* private mode */ } };

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 16000), sky = makeSky(), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); scene.add(sky, sun, sun.target, hemi); scene.fog = new THREE.Fog('#c3d9e6', 100, 3000); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
const beam = new THREE.SpotLight('#fff0d0', 0, 110, 0.6, 0.7, 1.15); scene.add(beam, beam.target); const pmrem = new THREE.PMREMGenerator(renderer);
const rain = (() => { const n = 1800, p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 44, y = Math.random() * 20, z = (Math.random() - 0.5) * 44; p.set([x, y, z, x, y + 0.55, z], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineBasicMaterial({ color: '#cfdbe2', transparent: true, opacity: 0.32, fog: false }); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.y=mod(position.y-uTime*17.,20.)-6.;'); }; const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.visible = false; scene.add(l); return l; })();

let w, world, ground, roads, traffic, map, big, sim, vis, env, state = 'load', camMode = 0, orbit = { a: 0, p: 0, t: 0 }, camPos = new THREE.Vector3(), dyn = 1, wet = false, lightsOn = false, night = 0, last = 0, fps = 60, hudT = 0, menuA = 0.6; const sound = new Sound(), keys = new Set(), input = { throttle: 0, brake: 0, steer: 0, hand: false };
const friendCars = new Map(); const game = { route: null, get friends() { return [...room.players.values()].filter((p) => p.pose).map((p) => ({ ...p.pose, name: p.name })); }, get car() { return sim; }, streetAt(x, z, y) { const n = roads.nearest(x, z, 7, 0, y); if (!n || n.d > 26) return ''; const i = w.edges[n.e][3]; return i >= 0 ? w.names[i] : ''; }, toggleMap, setRoute, jump };

const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); };
function applyTime() {
  const t = TIMES[S.time]; night = t.night; wet = !!t.wet; U.uNight.value = t.night; U.uWet.value = t.wet; U.uSun.value.set(...t.dir).normalize(); const u = sky.material.uniforms; u.top.value.set(t.top); u.hor.value.set(t.hor); u.sunC.value.set(t.sun).multiplyScalar(t.wet ? 0.15 : 1); u.cloud.value = t.cloud; U.uSky.value.set(t.top).lerp(new THREE.Color(t.hor), 0.6); sun.color.set(t.sun); sun.intensity = t.si; hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2]; renderer.toneMappingExposure = t.exp; rain.visible = wet && S.look === 'natural'; lightsOn = t.night > 0.15;
  U.uLook.value = Object.keys(LOOKS).indexOf(S.look); scene.fog.color.set(S.look === 'blueprint' ? '#03101f' : S.look === 'model' ? '#d3d2cd' : t.hor); world?.setNight(t.night); if (S.look === 'model') { sun.intensity = 2.6; sun.color.set('#fff6e8'); hemi.intensity = 1.5; hemi.color.set('#e8eef4'); hemi.groundColor.set('#b8b4aa'); renderer.toneMappingExposure = 0.85; }
  const s2 = new THREE.Scene(), k = sky.clone(); s2.add(k); const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.night > 0.9 ? '#0a0c10' : '#4a4c48' })); fl.position.y = -4; s2.add(fl); env?.dispose(); env = pmrem.fromScene(s2, 0.02, 0.1, 100); for (const v of [vis, ...[...friendCars.values()].map((f) => f.vis)]) if (v) for (const m of Object.values(v.mats)) { m.envMap = env.texture; m.needsUpdate = true; } applyQuality();
}
function applyQuality() {
  const q = { ...QUALITY[S.quality] }; q.view *= S.view; q.trees = S.trees ? q.trees * S.view : 0; if (!S.trees) q.density = 0; game.q = q; const fog = TIMES[S.time].fog; q.view *= fog < 0.6 ? 0.75 : 1; scene.fog.near = q.view * 0.35 * fog; scene.fog.far = Math.max(q.view * 1.9, 1600) * fog; const sh = S.shadows && q.shadow && S.look !== 'blueprint';
  if (renderer.shadowMap.enabled !== !!sh) { renderer.shadowMap.enabled = !!sh; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); } sun.castShadow = !!sh; if (sh && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(q.shadow, q.shadow); } const r = q.shadow >= 4096 ? 170 : q.shadow >= 2048 ? 120 : 80; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 700 }); sun.shadow.camera.updateProjectionMatrix(); game.sr = r; U.uDetail.value = S.detail && S.quality !== 'low' ? 1 : 0; dyn = 1; capped = false; tried = 0; world?.setQuality(q); if (traffic) traffic.max = Math.round(q.traffic * S.traffic); resize();
}
function resize() { const q = game.q || QUALITY.high; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr) * S.scale * dyn); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
function setCar() { const c = CARS.find((q) => q.id === S.car) || CARS[0]; if (vis) { scene.remove(vis.root); vis.dispose(); } vis = buildCar({ ...c, color: S.paint || c.color }, env.texture); scene.add(vis.root); sim.spec = c; }
/** Put the car in its lane, facing along the road. */
function placeOnRoad(x, z, max = 5) { const n = roads.nearest(x, z, max, 3) || roads.nearest(x, z, 7, 9); if (!n) return; const e = w.edges[n.e], off = e[5] ? 0 : Math.min(e[6] / 20, 2.4), h = n.h; const y = e[10] ? e[10][n.k / 2 - 1] / 100 : undefined; sim.place(n.x - Math.cos(h) * off, n.z + Math.sin(h) * off, h, y ?? terrain(w, n.x, n.z)); camPos.set(sim.x - Math.sin(h) * 8, sim.y + 4, sim.z - Math.cos(h) * 8); traffic.list = traffic.list.filter((c) => Math.hypot(c.x - sim.x, c.z - sim.z) > 25); }
function jump(p) { placeOnRoad(p.x, p.z, 6); toast(p.name || 'Moved'); }
function setRoute(p) { const r = roads.route(sim, p); if (!r) { toast('No drivable route to that spot'); game.route = null; return; } game.route = { ...r, name: p.name, to: p, i: 0 }; }
function toggleMap(on) { if (state !== 'drive' && state !== 'map') return; if (on) { state = 'map'; keys.clear(); big.open(sim.x, sim.z); } else { state = 'drive'; $('#map').hidden = true; document.activeElement?.blur(); } }
function setState(s) { state = s; $('#menu').hidden = s !== 'menu'; $('#hud').hidden = s === 'menu'; keys.clear(); if (s === 'menu') { $('#go').textContent = game.started ? 'Keep driving' : 'Drive'; $('#go').disabled = false; } }

// ------------------------------------------------------------ menu
function radios(id, items, get, set) { const el = $(id); el.replaceChildren(...items.map(([v, html, style]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.innerHTML = html; if (style) { b.style.background = style; b.setAttribute('aria-label', `Paint ${style}`); } b.onclick = () => { set(v); keep(); sync(); }; b._v = v; return b; })); const sync = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b._v === get())); }; sync(); return sync; }
let syncs = []; const resync = () => syncs.forEach((f) => f());
function buildMenu() {
  syncs = [radios('#cars', CARS.map((c) => [c.id, `<b>${c.name}</b><small>${c.kind}. ${c.note}</small>`]), () => S.car, (v) => { S.car = v; S.paint = null; setCar(); setTimeout(resync); }), radios('#paints', PAINTS.map((p) => [p, '', p]), () => S.paint || CARS.find((c) => c.id === S.car).color, (v) => { S.paint = v; vis.mats.paint.color.set(v); }), radios('#starts', STARTS.map((s, i) => [i, `<b>${s[0]}</b><small>${s[1]}</small>`]), () => S.start, (v) => { S.start = v; toStart(); }), radios('#time', Object.entries(TIMES).map(([k, t]) => [k, t.label]), () => S.time, (v) => { S.time = v; applyTime(); }), radios('#quality', Object.entries(QUALITY).map(([k, t]) => [k, t.label]), () => S.quality, (v) => { S.quality = v; applyQuality(); }), radios('#look', Object.entries(LOOKS), () => S.look, (v) => { S.look = v; applyTime(); })];
  const T = [['shadows', 'Shadows'], ['trees', 'Trees'], ['detail', 'Surface detail'], ['view', 'View distance', 0.4, 1.6], ['scale', 'Resolution', 0.5, 1.5], ['auto', 'Hold 50+ fps'], ['traffic', 'Traffic', 0, 2], ['labels', 'Place names'], ['fps', 'Show fps'], ['sound', 'Sound', 0, 1]];
  $('#tune').replaceChildren(...T.map(([k, t, a, b]) => { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); l.append(t, i, o); if (a === undefined) { i.type = 'checkbox'; i.checked = S[k]; } else Object.assign(i, { type: 'range', min: a, max: b, step: 0.05, value: S[k] }); const show = () => { o.textContent = a === undefined ? '' : `${Math.round(S[k] * 100)}%`; }; show(); i.oninput = () => { S[k] = a === undefined ? i.checked : +i.value; show(); keep(); if (k === 'sound') sound.volume = S.sound; else applyQuality(); }; return l; }));
  $('#go').onclick = () => { sound.volume = S.sound; sound.start(); game.started = true; setState('drive'); };
}
function toStart() { const s = STARTS[S.start] || STARTS[0], [x, z] = project(w.origin, s[2], s[3]); if (S.start === 7) { let best = null, bd = 1e9; w.edges.forEach((e, i) => { if (e[2] !== 0 || roads.len[i] < 60) return; const p = e[9]; if (p[p.length - 1] - p[1] > -300) return; const d = Math.hypot(p[0] / 10 - x, p[1] / 10 - z); if (d < bd) { bd = d; best = p; } }); placeOnRoad((best[0] + best[2]) / 20, (best[1] + best[3]) / 20, 0); } else placeOnRoad(x, z); game.route = null; }

// ------------------------------------------------------------ friends
let homeTime = null, clock = 0;
const room = new Room({
  me: () => ({ name: S.name, car: S.car, paint: S.paint || sim.spec.color }),
  state: () => [performance.now(), sim.x, sim.y, sim.z, sim.h, sim.pitch, sim.roll, ...(state === 'drive' ? [sim.vf, sim.vl] : [0, 0]), sim.steer, (state === 'drive' && input.brake && !sim.rev ? BRAKE : 0) | (lightsOn ? LIGHTS : 0)].map((v) => Math.round(v * 1e4) / 1e4),
  world: () => ({ time: S.time, t: traffic.t }),
  setWorld(m) { homeTime ??= S.time; if (Object.hasOwn(TIMES, m?.time) && m.time !== S.time) { S.time = m.time; applyTime(); resync(); } if (Number.isFinite(m?.t)) clock = m.t - performance.now() / 1000; },
  joined(host) { game.route = null; if (host) placeNear(host); toast(host ? `Joined ${host.name}'s game` : 'Joined'); },
  message(t) { toast(t); $('#f-msg').textContent = t; },
  hit(dx, dz, arm) { if (state === 'drive') shove(sim, dx, dz, arm); },
  change: showRoom,
});
/** Put the car on a free bit of road close to another player. */
function placeNear(p) { const at = p.sample(performance.now()); if (!at) return; const all = [...room.players.values()].map((q) => q.sample(performance.now())).filter(Boolean); for (const d of [10, -10, 20, -20, 30, -30, 40, -40]) { const n = roads.nearest(at.x - Math.sin(at.h) * d, at.z - Math.cos(at.h) * d, 7, 3); if (!n) continue; placeOnRoad(n.x, n.z, 7); if (all.every((q) => Math.hypot(q.x - sim.x, q.z - sim.z) > 7)) return; } }
function showRoom() {
  const on = room.active, wait = room.status === 'wait'; if (!traffic) return; if (on && traffic.on) clock = traffic.t - performance.now() / 1000; traffic.on = !on; // each browser has its own AI cars, so they would not match between players
  if (room.status === 'off' && homeTime) { const t = homeTime; homeTime = null; if (t !== S.time) { S.time = t; applyTime(); resync(); } }
  $('#f-off').hidden = on; $('#f-on').hidden = !on; for (const e of document.querySelectorAll('#f-off button')) e.disabled = wait; if (wait) $('#f-msg').textContent = room.isHost ? 'Opening your game' : 'Joining'; if (!on) return;
  $('#f-show').textContent = room.code; $('#f-msg').textContent = room.players.size ? 'AI traffic is off while you play together.' : 'Send the link to your friends and keep this page open. The game ends when you leave.';
  const row = (name, paint, p) => { const li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = paint; li.append(dot, name); if (p) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go to'; b.setAttribute('aria-label', `Go to ${name}`); b.onclick = () => { placeNear(p); $('#go').click(); }; li.append(b); } return li; };
  $('#f-list').replaceChildren(row(`${S.name || 'Driver'} (you)`, S.paint || sim.spec.color), ...[...room.players.values()].map((p) => row(p.name, p.paint, p)));
}
function join(text) { const c = readCode(text); if (!c) { room.api.message('That code does not look right. It has 6 letters and numbers'); return; } room.start(c); }
function buildFriends() {
  $('#friends').hidden = false; $('#f-name').value = S.name || ''; $('#f-name').oninput = (e) => { S.name = e.target.value.trim(); keep(); }; $('#f-host').onclick = () => room.start(); $('#f-join').onsubmit = (e) => { e.preventDefault(); join($('#f-code').value); };
  $('#f-leave').onclick = () => { room.leave(); $('#f-msg').textContent = ''; history.replaceState(null, '', location.pathname + location.search); }; $('#f-copy').onclick = async () => { const link = `${location.origin}${location.pathname}#join=${room.code}`; try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Copy this link', link); } };
  const fromLink = () => { if (location.hash.startsWith('#join=')) join(location.hash); }; addEventListener('hashchange', fromLink); addEventListener('pagehide', () => room.leave()); showRoom(); fromLink();
}
/** Move the other players' cars and name tags. */
function drawFriends() {
  for (const [id, f] of friendCars) { const p = room.players.get(id); if (!p || p.car !== f.car) { scene.remove(f.vis.root); f.vis.dispose(); f.tag.remove(); friendCars.delete(id); } }
  if (!room.active) return; const now = performance.now(); traffic.t = clock + now / 1000;
  for (const p of room.players.values()) {
    const q = p.sample(now); if (!q) continue; let f = friendCars.get(p.id); if (!f) { f = { car: p.car, spin: 0, now, vis: buildCar({ ...p.spec, color: p.paint }, env.texture), tag: document.createElement('div') }; f.tag.className = 'player'; $('#labels').append(f.tag); scene.add(f.vis.root); friendCars.set(p.id, f); }
    f.spin += q.vf / p.spec.r * (now - f.now) / 1000; f.now = now; f.vis.mats.paint.color.set(p.paint); if (f.tag.textContent !== p.name) f.tag.textContent = p.name; const r = f.vis.root; r.position.set(q.x, q.y, q.z); r.rotation.order = 'YXZ'; r.rotation.set(-q.pitch, q.h, -q.roll); for (const k of f.vis.wheels) { k.steer.rotation.y = k.front ? q.steer : 0; k.spin.rotation.x = f.spin; }
    f.vis.mats.tail.emissiveIntensity = q.flags & BRAKE ? 3 : q.flags & LIGHTS ? 0.9 : 0.1; f.vis.mats.head.emissiveIntensity = q.flags & LIGHTS ? 3 : 0.15; r.visible = Math.hypot(q.x - cam.position.x, q.z - cam.position.z) < game.q.view;
  }
}
function tagFriends() { for (const [id, f] of friendCars) { const p = room.players.get(id), q = p?.pose; if (!q) continue; v3.set(q.x, q.y + p.spec.roof + 0.7, q.z); const ahead = v3.clone().sub(cam.position).dot(cam.getWorldDirection(look)) > 1, d = v3.distanceTo(cam.position); f.tag.hidden = !ahead || d > 900; if (f.tag.hidden) continue; v3.project(cam); f.tag.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px) translate(-50%,-100%)`; } }

// ------------------------------------------------------------ input
addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || state === 'load') return; const k = e.code; if (state === 'menu') { if (k === 'Escape' && game.started) setState('drive'); return; } if (k === 'KeyM') return toggleMap(state !== 'map'); if (state === 'map') { if (k === 'Escape') toggleMap(false); return; } if (/Arrow|Space/.test(k)) e.preventDefault(); if (e.repeat) return; keys.add(k);
  if (k === 'Escape' || k === 'KeyP') setState('menu'); else if (k === 'KeyC') { camMode = (camMode + 1) % 4; toast(['Chase camera', 'Bumper camera', 'High camera', 'Overhead camera'][camMode]); } else if (k === 'KeyL') lightsOn = !lightsOn; else if (k === 'KeyR') placeOnRoad(sim.x, sim.z, 7); else if (k === 'KeyH') sound.horn(true); else if (k === 'KeyG') { const q = Object.keys(QUALITY); S.quality = q[(q.indexOf(S.quality) + 1) % 4]; applyQuality(); resync(); keep(); toast(`Graphics: ${QUALITY[S.quality].label}`); } else if (k === 'KeyV') { const l = Object.keys(LOOKS); S.look = l[(l.indexOf(S.look) + 1) % 3]; applyTime(); resync(); keep(); toast(`Style: ${LOOKS[S.look]}`); } else if (k === 'KeyT') { const l = Object.keys(TIMES); S.time = l[(l.indexOf(S.time) + 1) % 4]; applyTime(); resync(); keep(); toast(TIMES[S.time].label); } });
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyH') sound.horn(false); }); addEventListener('blur', () => { keys.clear(); sound.horn(false); }); document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'drive') setState('menu'); });
let drag = null; $('#view').onpointerdown = (e) => { drag = [e.clientX, e.clientY]; }; addEventListener('pointerup', () => { drag = null; }); addEventListener('pointermove', (e) => { if (!drag || state !== 'drive') return; orbit.a -= (e.clientX - drag[0]) * 0.006; orbit.p = clamp(orbit.p + (e.clientY - drag[1]) * 0.004, -0.25, 1); orbit.t = 1.6; drag = [e.clientX, e.clientY]; });
let padPrev = []; function readInput() {
  const d = (...a) => a.some((k) => keys.has(k)); input.throttle = d('KeyW', 'ArrowUp') ? 1 : 0; input.brake = d('KeyS', 'ArrowDown') ? 1 : 0; input.steer = (d('KeyA', 'ArrowLeft') ? 1 : 0) - (d('KeyD', 'ArrowRight') ? 1 : 0); input.hand = d('Space'); const p = [...(navigator.getGamepads?.() || [])].find((q) => q?.connected && q.mapping === 'standard');
  if (p) { const x = p.axes[0], b = p.buttons, hit = (i) => b[i]?.pressed && !padPrev[i]; if (Math.abs(x) > 0.1) input.steer = -Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.5; input.throttle = Math.max(input.throttle, b[7].value); input.brake = Math.max(input.brake, b[6].value); input.hand ||= b[0].pressed; if (hit(3)) camMode = (camMode + 1) % 4; if (hit(1)) placeOnRoad(sim.x, sim.z, 7); if (hit(8)) toggleMap(state !== 'map'); if (hit(9)) setState('menu'); padPrev = b.map((q) => q.pressed); }
}

// ------------------------------------------------------------ camera and HUD
const v3 = new THREE.Vector3(), look = new THREE.Vector3();
function camera(dt) {
  const c = sim.spec, h = sim.h, fx = Math.sin(h), fz = Math.cos(h), big = c.L / 4.4; if (state === 'menu' || state === 'load') { menuA += dt * 0.05; const r = 11 * big + 5, x = sim.x + Math.sin(menuA) * r, z = sim.z + Math.cos(menuA) * r; cam.position.set(x, Math.max(sim.y + 3.6 * big, ground.height(x, z, 1e4) + 1.5), z); cam.lookAt(sim.x, sim.y + 0.9, sim.z); camPos.copy(cam.position); cam.fov = 48; cam.updateProjectionMatrix(); return; }
  if ((orbit.t -= dt) < 0 && !drag) { orbit.a += wrap(-orbit.a) * Math.min(1, dt * 4); orbit.p += -orbit.p * Math.min(1, dt * 4); } const sp = Math.min(1, sim.speed / 45); let fov = 62 + sp * 13;
  if (camMode === 1) { const y = sim.y + c.belt + (c.bus ? 0.9 : 0.18), o = c.bus ? c.L / 2 + 0.1 : c.g[3] + 0.45; cam.position.set(sim.x + fx * o, y + Math.sin(sim.pitch) * o, sim.z + fz * o); const a = h + orbit.a; cam.lookAt(cam.position.x + Math.sin(a) * 10, cam.position.y + Math.sin(sim.pitch) * 9 - orbit.p * 6, cam.position.z + Math.cos(a) * 10); cam.rotateZ(sim.roll * 0.7); fov += 6; }
  else if (camMode === 3) { cam.position.set(sim.x, sim.y + 95 + sp * 60, sim.z + 0.1); cam.up.set(0, 0, -1); cam.lookAt(sim.x + fx * 12, sim.y, sim.z + fz * 12); cam.up.set(0, 1, 0); fov = 50; }
  else { const hi = camMode === 2, dist = (hi ? 14 : 6.1) * Math.max(0.95, big) + sp * 1.8, H = (hi ? 7 : 2.3) * (c.bus ? 1.75 : Math.max(1, c.roof / 1.45)), vd = Math.atan2(fx * sim.vf + fz * sim.vl, fz * sim.vf - fx * sim.vl), blend = sim.vf > 6 ? wrap(vd - h) * 0.45 : 0, a = h + blend + orbit.a; v3.set(sim.x - Math.sin(a) * dist, sim.y + H + orbit.p * dist * 0.8 - Math.sin(sim.pitch) * dist * 0.7, sim.z - Math.cos(a) * dist); const k = 1 - Math.exp(-dt * (6 + sim.speed * 0.9)); camPos.x += (v3.x - camPos.x) * k; camPos.z += (v3.z - camPos.z) * k; camPos.y += (v3.y - camPos.y) * (1 - Math.exp(-dt * 7)); const g = ground.height(camPos.x, camPos.z, sim.y + 1); if (camPos.y < g + 0.7) camPos.y = g + 0.7; cam.position.copy(camPos); look.set(sim.x + fx * 2.2, sim.y + c.roof * 0.72 + 0.25, sim.z + fz * 2.2); cam.lookAt(look); }
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
}
const mini = $('#mini canvas'), mg = mini.getContext('2d'); let labelEls = [];
function hud(dt) {
  $('#mph').textContent = Math.round(sim.speed * 2.237); $('#gear').textContent = sim.rev || sim.vf < -0.5 ? 'R' : sim.speed < 0.3 && !input.throttle ? 'N' : sim.gear; $('#rev i').style.transform = `scaleX(${sim.rpm.toFixed(3)})`; if ((hudT -= dt) > 0) return; hudT = 0.05;
  const n = roads.nearest(sim.x, sim.z, 7, 0, sim.y), e = n && n.d < 24 ? w.edges[n.e] : null, nm = e && e[3] >= 0 ? w.names[e[3]] : ''; if (nm) game.street = nm; else if (!e) game.street = 'Off road'; else if (e[2] >= 6) game.street = w.stalls && e[8] & 2 ? 'Parking lot' : 'Private road'; $('#street span').textContent = game.street || ''; if (e) { $('#limit b').textContent = e[7]; $('#limit').classList.toggle('over', sim.speed * 2.237 > e[7] + 5); }
  const s = clamp(1.5 - sim.speed * 0.017, 0.75, 1.5), rot = sim.h - Math.PI; map.draw(mg, 440, 440, sim.x, sim.z, s, rot, { route: game.route?.pts, cy: 0.62 }); mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#3e4a46'; const cs = Math.cos(rot), sn = Math.sin(rot); for (const c of traffic.list) { const x = (c.x - sim.x) * s, z = (c.z - sim.z) * s; mg.fillRect(220 + x * cs - z * sn - 4, 273 + x * sn + z * cs - 4, 8, 8); } for (const f of game.friends) { const x = (f.x - sim.x) * s, z = (f.z - sim.z) * s, px = x * cs - z * sn, py = x * sn + z * cs, k = Math.min(1, 200 / (Math.abs(px) || 1), (py < 0 ? 253 : 147) / (Math.abs(py) || 1)); friendArrow(mg, 220 + px * k, 273 + py * k, rot + Math.PI - f.h, 1); } arrow(mg, 220, 273, 0, 1.25); const a = rot - Math.PI / 2, q = 94 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); $('#north').style.transform = `translate(${106 + Math.cos(a) * q}px,${106 + Math.sin(a) * q}px)`; guide(); labels();
}
function guide() {
  const r = game.route; $('#guide').hidden = !r; if (!r) return; const p = r.pts; let bi = 0, bd = 1e9, bt = 0; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = dx * dx + dz * dz, t = l ? clamp(((sim.x - p[i]) * dx + (sim.z - p[i + 1]) * dz) / l, 0, 1) : 0, d = Math.hypot(sim.x - p[i] - dx * t, sim.z - p[i + 1] - dz * t); if (d < bd - 0.01) { bd = d; bi = i; bt = t; } } let left = 0; for (let i = bi; i + 3 < p.length; i += 2) left += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) * (i === bi ? 1 - bt : 1);
  if (left < 28 || Math.hypot(sim.x - r.to.x, sim.z - r.to.z) < 30) { toast(`Arrived: ${r.name}`); game.route = null; return; } if (bd > 55 && (r.again = (r.again || 0) + 1) > 30) { setRoute(r.to); return; } if (bd <= 55) r.again = 0;
  let run = -Math.hypot(sim.x - p[bi], sim.z - p[bi + 1]), turn = 0, at = left; const H = (i) => Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]); for (let i = bi; i + 5 < p.length && run < 1500; i += 2) { run += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (Math.hypot(p[i + 4] - p[i + 2], p[i + 5] - p[i + 3]) < 0.5) continue; let j = i + 2, q = 0; while (j + 5 < p.length && q < 14) { q += Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]); j += 2; } const d = wrap(H(Math.min(j, p.length - 4)) - H(i)); if (Math.abs(d) > 0.75) { turn = d; at = Math.max(0, run); break; } }
  $('#g-arrow').textContent = !turn ? '↑' : turn > 2.4 || turn < -2.4 ? '↶' : turn > 0 ? '←' : '→'; $('#g-name').textContent = r.name; const f = (m) => m < 300 ? `${Math.max(50, Math.round((m * 3.28) / 50) * 50)} ft` : `${(m / 1609.3).toFixed(1)} mi`; $('#g-dist').textContent = turn ? `${turn > 0 ? 'Left' : 'Right'} in ${f(at)}, ${f(left)} to go` : `${f(left)} to go`;
}
function labels() {
  const near = []; if (S.labels && camMode !== 3) for (const p of w.pois) { const d = Math.hypot(p[2] - cam.position.x, p[3] - cam.position.z), R = p[1] === 'campus' || p[1] === 'school' ? 320 : p[1] === 'building' ? 130 : 150; if (d < R && d > 9) near.push([d * (R > 200 ? 0.6 : 1), p]); } near.sort((a, b) => a[0] - b[0]); const used = []; let i = 0;
  for (const [, p] of near.slice(0, 30)) { if (i >= 12) break; p.y ??= terrain(w, p[2], p[3]); v3.set(p[2], p.y + p[4] + 3, p[3]).project(cam); if (v3.z > 1 || v3.z < 0 || Math.abs(v3.x) > 0.96 || Math.abs(v3.y) > 0.8) continue; const x = ((v3.x + 1) / 2) * innerWidth, y = ((1 - v3.y) / 2) * innerHeight; if (used.some((u) => Math.abs(u[0] - x) < 130 && Math.abs(u[1] - y) < 26)) continue; used.push([x, y]); let el = labelEls[i]; if (!el) { el = labelEls[i] = document.createElement('div'); $('#labels').append(el); } el.hidden = false; el.className = p[1]; if (el.textContent !== p[0]) el.textContent = p[0]; el._p = p; i++; } for (; i < labelEls.length; i++) labelEls[i].hidden = true;
}
function moveLabels() { for (const el of labelEls) if (!el.hidden) { const p = el._p; v3.set(p[2], p.y + p[4] + 3, p[3]).project(cam); el.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px) translate(-50%,-100%)`; } }

// ------------------------------------------------------------ loop
// Lower the resolution only while it actually buys frame rate; a capped display never gets blurry.
let slow = 0, quick = 0, tried = 0, capped = false;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (!sim) return; const dt = clamp(raw, 0.001, 0.05); fps += (1 / Math.max(raw, 0.001) - fps) * 0.05; tick(dt);
  if (S.auto && !capped && state === 'drive' && !document.hidden) {
    slow = fps < 48 ? slow + raw : 0; quick = fps > 57.5 ? quick + raw : 0;
    if (slow > 2.5) { slow = 0; if (!tried) tried = fps; else if (dyn <= 0.85 && fps < tried * 1.08) { capped = true; dyn = 1; resize(); return; } if (dyn > 0.55) { dyn -= 0.1; resize(); } }
    else if (quick > 8 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); quick = 0; tried = 0; resize(); }
  }
}
function tick(dt) {
  drawFriends(); if (state === 'map') { if (room.active && (hudT -= dt) < 0) { hudT = 0.2; big.dirty(); } return; } U.uTime.value += dt; const drive = state === 'drive'; if (drive) { readInput(); sim.step(dt, input, wet); if (room.active) room.collide(sim); traffic.update(dt, sim, sim); if (sim.impact > 1.5) { sound.thud(sim.impact); if (sim.impact > 9) toast('Hard hit. Press R to get back on the road'); } sim.impact = 0; sim.sub = sim.kind === 3 ? sim.sub + dt : 0; if (sim.sub > 2.5) { placeOnRoad(sim.x, sim.z, 7); toast('Pulled out of the water'); } if (sim.edge) { sim.edge = 0; toast('Edge of the map'); } } else traffic.update(dt, null, sim);
  const r = vis.root; r.position.set(sim.x, sim.y, sim.z); r.rotation.order = 'YXZ'; r.rotation.set(-sim.pitch, sim.h, -sim.roll); vis.body.rotation.set(-sim.sq, 0, sim.lean * 1); for (const q of vis.wheels) { q.steer.rotation.y = q.front ? sim.steer : 0; q.spin.rotation.x = sim.spin; } vis.mats.tail.emissiveIntensity = input.brake && drive && !sim.rev ? 3 : lightsOn ? 0.9 : 0.1; vis.mats.head.emissiveIntensity = lightsOn ? 3 : 0.15;
  camera(dt); r.visible = !(camMode === 1 && drive); world.update(cam.position); traffic.draw(cam.position, night); beam.intensity = lightsOn ? (night > 0.9 ? 420 : 60) : 0; const fx = Math.sin(sim.h), fz = Math.cos(sim.h), o = sim.spec.L / 2; beam.position.set(sim.x + fx * o, sim.y + 0.85, sim.z + fz * o); beam.target.position.set(sim.x + fx * (o + 16), sim.y + 0.1 + Math.sin(sim.pitch) * 16, sim.z + fz * (o + 16));
  const st = (game.sr * 2) / (game.q.shadow || 1024) * 8, ax = Math.round((sim.x + (cam.position.x - sim.x) * 0.2 + fx * 30) / st) * st, az = Math.round((sim.z + fz * 30) / st) * st; sun.target.position.set(ax, sim.y, az); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 320); rain.position.set(cam.position.x, cam.position.y, cam.position.z); sound.update(sim, input, wet, drive); if (drive) hud(dt); renderer.render(scene, cam); moveLabels(); tagFriends(); if (S.fps && drive && hudT === 0.05) { const i = renderer.info.render; $('#perf').textContent = `${Math.round(fps)} fps\n${(i.triangles / 1e6).toFixed(2)}M tris  ${i.calls} draws`; } else if (!S.fps) $('#perf').textContent = '';
}

(async () => {
  try {
    w = await loadWorld(import.meta.env.BASE_URL, (p) => { $('#go').textContent = `Loading map ${Math.round(p * 100)}%`; }); await Promise.all([500, 600, 700, 800].map((k) => document.fonts.load(`${k} 20px Overpass`))); ground = new Ground(w); roads = new Roads(w); sim = new CarSim(ground); sim.spec = CARS.find((c) => c.id === S.car) || CARS[0]; world = new World(w, scene, renderer); traffic = new Traffic(w, roads, ground, scene); map = new MapDraw(w); big = new BigMap(map, game); toStart(); applyTime(); setCar(); buildMenu(); setState('menu'); buildFriends();
    if (import.meta.env.DEV) window.__game = { S, get sim() { return sim; }, world, traffic, roads, ground, game, w, cam, renderer, scene, input, keys, tick, setState, applyTime, applyQuality, placeOnRoad, setCar, setCam: (m) => { camMode = m; }, fps: () => fps, state: () => state, room };
  } catch (e) { console.error(e); $('#go').textContent = 'Could not load the map'; toast(e.message); }
})(); requestAnimationFrame(frame);
