/**
 * The realistic car bodies of the High graphics level. Files come from scripts/build-cars.mjs and are fetched when a car needs
 * them: <id>.car for the one being looked at closely, <id>.near for those around it, far.car for everything further away.
 * Motorcycles and work vehicles (`only`) have no other body, so they wear theirs at every level; work.car is their far.car.
 * Models by Mint (mint.gg), CC0 1.0. Until a file is here, or when it cannot be had, the drawn shapes of bodies.js are used.
 */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { restyle } from './restyle.js';
const BASE = `${import.meta.env?.BASE_URL || '/'}cars/`, MOST = { car: 3, near: 20 }; // how many are kept in memory
/** on: High is chosen. far: the shapes for a distance, by body. */
export const scans = { on: false, far: null, stamp: 0 };
const files = { car: new Map(), near: new Map() }, waiting = new Map(); let env = null;

function geometry(q, blob, coloured) {
  const b = new Uint8Array(q.n * 16), x = new Uint8Array(q.t * 4); MeshoptDecoder.decodeVertexBuffer(b, q.n, 16, blob(q.v)); MeshoptDecoder.decodeIndexBuffer(x, q.t, 4, blob(q.i)); const s = new Int16Array(b.buffer), n8 = new Int8Array(b.buffer), u = new Uint16Array(b.buffer), P = new Float32Array(q.n * 3), N = new Float32Array(q.n * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < q.n; i++) for (let a = 0; a < 3; a++) { P[i * 3 + a] = (s[i * 8 + a] / 32767) * 8; N[i * 3 + a] = n8[i * 16 + 8 + a] / 127; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (coloured) { const C = new Float32Array(q.n * 3), M = new Float32Array(q.n); for (let i = 0; i < q.n; i++) { for (let a = 0; a < 3; a++) C[i * 3 + a] = b[i * 16 + 12 + a] / 255; M[i] = b[i * 16 + 15] / 255; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('paint', new THREE.BufferAttribute(M, 1)); }
  else { const U = new Uint16Array(q.n * 2); for (let i = 0; i < q.n; i++) { U[i * 2] = u[i * 8 + 6]; U[i * 2 + 1] = u[i * 8 + 7]; } g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); } g.setIndex(new THREE.BufferAttribute(q.n < 65536 ? Uint16Array.from(new Uint32Array(x.buffer)) : new Uint32Array(x.buffer), 1)); return g;
}
async function read(name) { const [r] = await Promise.all([fetch(BASE + name), MeshoptDecoder.ready]); if (!r.ok) throw new Error(`${name}: ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); return { head, blob: ([o, l]) => new Uint8Array(b, 4 + n + o, l) }; }
async function picture(blob, colour) { const t = new THREE.Texture(await createImageBitmap(new Blob([blob], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); t.flipY = false; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = colour ? 8 : 2; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }

/** Paint in two layers: colour with fine metal flakes, and a clear coat over it that mirrors the sky. Lamps glow by `lamps`. */
function patch(m, { flat = false } = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uPaint = m.userData.paint; s.uniforms.uLamps = m.userData.lamps; const inst = flat;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;${inst ? 'attribute float lit;varying float vLit;varying vec3 vPaint;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvAt=position;${inst ? 'vLit=lit;\n#ifdef USE_INSTANCING_COLOR\nvPaint=instanceColor.rgb;\n#else\nvPaint=vec3(1.);\n#endif' : ''}`).replace('#include <color_vertex>', `#include <color_vertex>${inst ? '\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb=vec3(1.);\n#endif' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;uniform vec3 uPaint;uniform vec2 uLamps;${inst ? 'varying float vLit;varying vec3 vPaint;\n#define PAINT vPaint' : '\n#define PAINT uPaint'}\nfloat coat_=0.,lamp_=0.;`)
      .replace('#include <color_fragment>', 'vec4 data_=texture2D(roughnessMap,vRoughnessMapUv);coat_=data_.r;vec3 p_=PAINT;diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb*p_*2.,vec3(1.)),coat_);\n#include <color_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(max(.06,data_.g),.36,coat_);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(data_.b,uMetal,coat_);')
      .replace('#include <normal_fragment_maps>', `vec3 bump_=texture2D(normalMap,vNormalMapUv).xyz;lamp_=bump_.z;vec2 q_=(bump_.xy*2.-1.)*mix(1.,.35,coat_);vec3 mapN=vec3(q_,sqrt(max(0.,1.-dot(q_,q_))));${inst ? '' : 'float far_=length(fwidth(vAt));vec3 g_=fract(sin(floor(vAt*900.)*vec3(12.9,78.2,37.7)+dot(floor(vAt*900.),vec3(39.3,11.1,83.1)))*43758.5)-.5;mapN.xy+=g_.xy*.09*coat_*uFlake*clamp(1.-far_*380.,0.,1.);'}normal=normalize(tbn*mapN);`)
      .replace('#include <emissivemap_fragment>', `vec3 glow_=vAt.z>0.?vec3(2.6,2.35,1.9)*${inst ? 'vLit' : 'uLamps.x'}:vec3(1.1,.05,.03)*${inst ? 'vLit' : 'uLamps.y'};totalEmissiveRadiance+=lamp_*glow_;`)
      .replace('#include <clearcoat_normal_fragment_maps>', '').replace('void main() {', 'uniform float uMetal,uFlake;\nvoid main() {');
    if (m.isMeshPhysicalMaterial) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=coat_;\n#endif');
    s.uniforms.uMetal = m.userData.metal; s.uniforms.uFlake = m.userData.flake;
  };
  m.customProgramCacheKey = () => `scan${flat ? 'near' : 'car'}`; return m;
}
const FLAKE = { solid: [0, 0], metallic: [0.55, 1], pearl: [0.3, 0.7], matte: [0.1, 0] };

/** Asks for a file. Returns what is there now, or null while it is on its way. */
function get(kind, id) {
  const M = files[kind], f = M.get(id); if (f) { M.delete(id); M.set(id, f); return f.ready ? f : null; } const e = { ready: false, users: 0 }; M.set(id, e);
  read(`${id}.${kind}`).then(async ({ head, blob }) => {
    const [base, data, bump] = await Promise.all([picture(blob(head.base), true), picture(blob(head.data)), picture(blob(head.bump))]); Object.assign(e, { ref: head.ref, maps: { base, data, bump } }); if (kind === 'car') { e.body = geometry(head.body, blob); e.wheels = head.wheels.map((w) => geometry(w, blob)); if (head.tool) e.tool = geometry(head.tool, blob); } else { e.all = geometry(head.all, blob); e.material = patch(new THREE.MeshStandardMaterial({ map: base, roughnessMap: data, metalnessMap: data, normalMap: bump, envMap: env, envMapIntensity: 0.9 }), { flat: true }); e.material.userData = { paint: { value: new THREE.Color(1, 1, 1) }, lamps: { value: new THREE.Vector2() }, metal: { value: 0.45 }, flake: { value: 0 } }; }
    e.ready = true; const k = `${kind}/${id}`; for (const fn of waiting.get(k) || []) fn(e); waiting.delete(k); tidy(kind);
  }).catch((err) => { console.warn('car body', err.message); e.failed = true; waiting.delete(`${kind}/${id}`); }); return null;
}
function drop(e) { for (const t of Object.values(e.maps)) { t.dispose(); t.image?.close?.(); } e.body?.dispose(); e.tool?.dispose(); e.all?.dispose(); e.material?.dispose(); for (const w of e.wheels || []) w.dispose(); e.gone?.(); }
/** Forgets the ones that were not used for longest. */
function tidy(kind) { const M = files[kind]; if (M.size <= MOST[kind]) return; for (const [id, e] of M) { if (M.size <= MOST[kind]) break; if (e.ready && !e.users) { M.delete(id); drop(e); } } }
const when = (kind, id, fn) => { const e = get(kind, id); if (e) return fn(e); const k = `${kind}/${id}`; if (!files[kind].get(id)?.failed) (waiting.get(k) || waiting.set(k, new Set()).get(k)).add(fn); };

const asked = new Set();
/** The shapes for a distance: far.car or work.car. */
function distant(name) { if (asked.has(name)) return; asked.add(name); read(name).then(({ head, blob }) => { const far = { ...scans.far }; for (const id in head) far[id] = { ref: head[id].ref, mid: geometry(head[id].mid, blob, true), tiny: geometry(head[id].tiny, blob, true) }; scans.far = far; scans.stamp++; }).catch((e) => { asked.delete(name); console.warn('car bodies', e.message); }); }
export function setScans(on) { distant('work.car'); if (scans.on === on) return; scans.on = on; scans.stamp++; if (on) distant('far.car'); }
export function setScanEnv(tex) { env = tex; for (const e of files.near.values()) if (e.material) { e.material.envMap = tex; e.material.needsUpdate = true; } }
/** The body for cars around the player: { all, material, ref }, or null while it loads. */
export const nearBody = (id) => get('near', id);
/** Starts loading what buildCar will want. True when it is there. */
export const scanReady = (c, close = true) => !(scans.on || c.only) || !c.scan || typeof document === 'undefined' || !!get(close ? 'car' : 'near', c.scan) || !!files[close ? 'car' : 'near'].get(c.scan)?.failed;

/** How much a body is stretched to the size of car c. */
export const fit = (c, ref) => (c.only ? [c.L / ref.L, c.roof / ref.H, c.L / ref.L] : [c.W / ref.W, c.roof / ref.H, c.L / ref.L]);

/** Dresses a car made by buildCar in its realistic body once that is here. vis.seat(true) shows the drawn cabin again, for the driver's eyes. */
export function dress(vis, c) {
  if (!c.scan || !(scans.on || c.only) || typeof document === 'undefined') return; let dead = false, used = null; const old = vis.dispose; vis.dispose = () => { dead = true; if (used) { used.users--; for (const o of own) o.dispose(); } old(); }; const own = [], wells = [];
  when('car', c.scan, (e) => {
    if (dead || !(scans.on || c.only)) return; used = e; e.users++; const [sx, sy, sz] = fit(c, e.ref), g = e.body.clone(), P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i += 3) { P[i] *= sx; P[i + 1] *= sy; P[i + 2] *= sz; const a = N[i] / sx, b = N[i + 1] / sy, d = N[i + 2] / sz, l = Math.hypot(a, b, d) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = d / l; }
    const paint = vis.mats.paint, m = patch(new THREE.MeshPhysicalMaterial({ map: e.maps.base, roughnessMap: e.maps.data, metalnessMap: e.maps.data, normalMap: e.maps.bump, envMap: paint.envMap || env, envMapIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.03 })), k = FLAKE[c.finish] || FLAKE.metallic; m.userData = { paint: { value: paint.color }, lamps: { value: new THREE.Vector2() }, metal: { value: k[0] }, flake: { value: k[1] } }; if (c.finish === 'matte') m.clearcoat = 0;
    const skin = new THREE.Mesh(g, m); skin.name = 'paint'; skin.castShadow = skin.receiveShadow = true; skin.onBeforeRender = () => { m.userData.lamps.value.set(Math.max(0, vis.mats.head.emissiveIntensity - 0.15), Math.max(0, vis.mats.tail.emissiveIntensity - 0.1)); }; const drawn = vis.body.children.filter((o) => o.isMesh); own.push(g, m); vis.mats.skin = m; vis.body.add(skin);
    if (e.tool) { const [how, y, z] = e.ref.tool, a = e.tool.clone().translate(0, -y, -z).scale(sx, sy, sz), t = new THREE.Mesh(a, m); own.push(a); t.castShadow = t.receiveShadow = true; t.position.set(0, y * sy, z * sz); t.rotation.order = 'YXZ'; skin.add(t); const y0 = y * sy; vis.tool = (v) => { if (how === 'lift') t.position.y = y0 + v; else if (how === 'tip') t.rotation.x = -v; else t.rotation.y = v; }; vis.tool(vis.arm || 0); }
    const well = new THREE.Mesh(WELL, DARK); well.scale.set(c.W * 0.8, 1, 1); const most = Math.max(...e.ref.wheels.map((q) => q[3])); vis.wheels.forEach((w, i) => { const q = e.ref.wheels[i], ry = c.r / (c.only ? most : q[3]), h = e.wheels[i].clone().scale(sx, ry, ry); own.push(h); w.spin.geometry = h; w.spin.material = m; w.steer.position.set(q[0] * sx, q[3] * ry, q[2] * sz); for (const o of w.steer.children) if (o !== w.spin) o.visible = false; if (!(i % 2) && vis.wheels.length > 2 && !c.rider && !c.open && !c.bare) { const t = well.clone(); t.scale.set(c.W * 0.78, c.r * 0.96, c.r * 0.96); t.position.set(0, c.r, q[2] * sz); vis.root.add(t); wells.push(t); } });
    vis.seat = (on) => { vis.sat = on; for (const o of drawn) o.visible = on; skin.visible = !on; for (const o of wells) o.visible = !on; }; vis.seat(false); restyle(vis.root); vis.scan = e;
  });
}
/** Darkness behind the wheels, where the models have a hole. */
const WELL = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2), DARK = new THREE.MeshBasicMaterial({ color: '#050606' });
