/**
 * Everyday cars: which ones are common around here, and drawing hundreds of them cheaply. Parked cars, traffic and patrol cars
 * share one set of instanced meshes per shape at three levels of detail, stretched to each model's size, so two thousand models
 * cost no more to draw than the few dozen shapes behind them.
 */
import * as THREE from 'three';
import { CARS, ready, take } from './vehicles.js';
import { MORE_CARS } from './fleet.js';
import { EXTRA } from './rare-cars.js';
import { CATALOG, MOTOS, TRUCKS, shareOf } from './catalog.js';
import { fit, nearBody, scans, setScanEnv } from './scans.js';
import { U, propMaterial } from './materials.js';

const CAR = new Map([...CARS, ...MORE_CARS, ...EXTRA].map((c) => [c.id, c]));
/** Rough shares for a Seattle suburb, our own estimate: many small all-wheel-drive cars, hybrids left out, few sports cars. */
const SHARE = { crv17: 13, outback18: 12, civic16: 10, corolla14: 9, model3: 9, modely: 8, alder: 9, hauler: 8, impreza12: 6, cascade: 6, wren: 5, versa12: 4, ranger10: 3 };
/** On the road only. The better ones are never common in a parking lot, because finding one there is part of the game. */
const ROAD = { ...SHARE, rx350: 5, wrx18: 2, m3: 1.5, heron: 1.5, models: 1, modelx: 0.8, cybertruck: 0.6, camaro16: 0.7, transit15: 4, npr: 1, shuttle: 2, schoolbus: 0.5 }, BUSES = ['shuttle', 'schoolbus'];
const LOT = { ...SHARE, transit15: 2 };
/** Work vehicles come in one colour. */
const LIVERY = { transit15: '#f1f1ee', npr: '#f1f1ee', schoolbus: '#f2a900', shuttle: '#2f5d62' };

/** Lists to choose from: a quick search in running totals, for a number from 0 to 1. */
const pickFrom = (list, share) => { const sums = []; let n = 0; for (const c of list) sums.push((n += share(c))); return (t) => { const k = t * n; let a = 0, b = sums.length - 1; while (a < b) { const m = (a + b) >> 1; if (k < sums[m]) b = m; else a = m + 1; } return a; }; };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), MIX = 0.3; // how much of all this is the hand-made cars
const seedOf = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x5bd1e995) ^ (h >>> 13); return (h >>> 0) / 4294967296; };
/** Those of the catalogue seen in traffic, the same ones for everybody: common ones mostly, with a few to turn your head. */
const odd = (c) => (c.badge ? 0 : c.rank > 11 ? 0.05 : c.rank > 8 ? 0.5 : 1); // dear ones are seldom left standing about
const PASSING = CATALOG.filter((c) => shareOf(c) > 0 && c.L < 5.4 && c.W < 2.01).map((c) => [seedOf(c.id) ** (1 / shareOf(c)), c]).sort((a, b) => b[0] - a[0]).slice(0, 130).map((q) => q[1]).concat(CATALOG.filter((c) => c.rank >= 12 && c.rank < 16).sort((a, b) => seedOf(a.id) - seedOf(b.id)).slice(0, 14));
const mixed = (own, c) => (own[c.id] !== undefined ? (own[c.id] / sum(own)) * MIX : ((c.rank >= 12 ? 0.15 : shareOf(c)) / PASSING.reduce((n, q) => n + (q.rank >= 12 ? 0.15 : shareOf(q)), 0)) * (1 - MIX));
/** Work vehicles on the road, out of all traffic: [type, how many of a thousand]. The big ones keep to the bigger streets, like buses; traffic.js puts the semis on the freeway. */
const AT_WORK = [['hivan', 9], ['ladderpickup', 8], ['taxi', 5], ['evvan', 4], ['stepvan', 3], ['mail', 3], ['utility', 3], ['boxtruck', 4], ['garbageside', 1.5], ['flatbed', 2], ['coach', 1], ['dump', 2], ['mixerb', 1.5], ['rig', 0], ['rigbox', 0], ['rigtank', 0], ['riglog', 0]], atWork = new Map(AT_WORK.flatMap(([type, n]) => { const l = TRUCKS.filter((c) => c.type === type && !c.badge).slice(0, 2); return l.map((c) => [c, n / l.length / 1000]); })), LONG = 7, busy = [...atWork.values()].reduce((a, b) => a + b, 0);
/** Vehicles seen in traffic. Long ones are last. */
export const TRAFFIC = [...Object.keys(ROAD).filter((id) => !BUSES.includes(id)).map((id) => CAR.get(id)), ...PASSING, ...[...atWork.keys()].filter((c) => c.L < LONG), ...[...atWork.keys()].filter((c) => c.L >= LONG), ...BUSES.map((id) => CAR.get(id))];
const share = (c) => atWork.get(c) ?? mixed(ROAD, c) * (1 - busy), long = BUSES.length + [...atWork.keys()].filter((c) => c.L >= LONG).length, road = pickFrom(TRAFFIC, share), street = pickFrom(TRAFFIC.slice(0, -long), share);
/** Two in a hundred parked vehicles are motorcycles and two are work vehicles that fit a stall. */
const PARKED = [[MOTOS.filter((c) => c.rank < 12), 0.02], [TRUCKS.filter((c) => c.rank < 12 && c.L < 6.5 && c.W < 2.25), 0.02]].map(([l, n]) => { const k = l.reduce((a, c) => a + c.common * odd(c), 0); return l.filter((c) => c.common && !c.badge).map((c) => [c, (c.common * odd(c) * n) / k]); }).flat(), parkedShare = new Map(PARKED);
const lots = [...parkedShare.keys(), ...Object.keys(LOT).map((id) => CAR.get(id)), ...CATALOG.filter((c) => shareOf(c) > 0)], whole = CATALOG.reduce((n, c) => n + shareOf(c), 0), lot = pickFrom(lots, (c) => parkedShare.get(c) ?? 0.96 * (LOT[c.id] ? (LOT[c.id] / sum(LOT)) * MIX : (shareOf(c) / whole) * (1 - MIX)));
/** Index into TRAFFIC for a number from 0 to 1. */
export const pickTraffic = (t, noBus) => (noBus ? street(t) : road(t));
/** North Creek and Canyon Park, with their offices and new houses, are full of Teslas: [x, z, how far]. */
const VOLTS = [[1102, -293, 1500], [-84, -3406, 1300], [771, -7183, 1500], [300, -1700, 1100]], TESLA = { model3: 5, modely: 7, models: 2, modelx: 2, cybertruck: 1.6 }, volts = Object.keys(TESLA).map((id) => CAR.get(id)), volt = pickFrom(volts, (c) => TESLA[c.id]);
export const isVolts = (x, z) => VOLTS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
/** A Tesla for this place, or null. t: a number from 0 to 1; most: how many out of all cars. */
export const pickVolt = (t, x, z, most = 0.36) => (t < most && isVolts(x, z) ? volts[volt(t / most)] : null);
/** The everyday car for a number from 0 to 1, for a parking stall. */
export const pickParked = (t) => lots[lot(t)];
export const liveryOf = (c) => LIVERY[c.id];

// ---- drawing
const NEAR = 24, MID = 128, TINY = 256, FAR = 130; // most instances per model, and where the coarsest shape takes over
const LOOKS = 'vec4[7](vec4(.3,.35,0.,0.),vec4(.04,0.,0.,0.),vec4(.5,.25,0.,0.),vec4(.2,0.,1.,0.),vec4(.12,0.,0.,1.),vec4(.25,0.,0.,0.),vec4(.48,.35,0.,0.))'; // roughness, metalness, headlamp, tail lamp
function closeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float part,lit;varying vec2 vKind;varying vec3 vLamp;`).replace('#include <color_vertex>', `#include <color_vertex>\nvec4 k_=${LOOKS}[int(part+.5)];vKind=k_.xy;vLamp=lit*(k_.z*vec3(2.6,2.3,1.8)+k_.w*vec3(.75,.05,.03));if(part>.5)vColor.rgb=color.rgb;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vKind;varying vec3 vLamp;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vKind.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vKind.y;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vLamp;');
  };
  m.customProgramCacheKey = () => 'closecar'; return m;
}

/** Looks like an InstancedMesh to whoever fills it, but only keeps the numbers. Crowd.draw puts them on screen. */
class Ledger extends THREE.Object3D {
  constructor(spec, max, crowd) { super(); this.spec = spec; this.count = 0; this.lit = true; this.crowd = crowd; const paint = LIVERY[spec.id]; this.fixed = paint && new THREE.Color(paint); this.instanceMatrix = { array: new Float32Array(max * 16), needsUpdate: false }; this.instanceColor = { array: new Float32Array(max * 3).fill(1), needsUpdate: false }; }
  setMatrixAt(i, m) { m.toArray(this.instanceMatrix.array, i * 16); }
  setColorAt(i, c) { (this.fixed || c).toArray(this.instanceColor.array, i * 3); }
  getMatrixAt(i, m) { m.fromArray(this.instanceMatrix.array, i * 16); }
}

/** One shape at three levels. `scan` is the id of a realistic body; without it the drawn shape of `spec` is used. */
class Pool {
  constructor(spec, crowd, scan = null) { this.spec = spec; this.crowd = crowd; this.scan = scan; this.n = [0, 0, 0]; this.mesh = [null, null, null]; }
  /** The mesh for a level, or null while its shape is still being made. */
  at(l) {
    let m = this.mesh[l]; if (m) { if (!l && this.scan) nearBody(this.scan); return m; } const name = ['near', 'mid', 'tiny'][l], C = this.crowd, max = [NEAR, MID, TINY][l]; let g, mat = l ? C.plain : C.close, body = null;
    if (this.scan) { if (l) g = scans.far[this.scan][name].clone(); else { body = nearBody(this.scan); if (!body) return null; g = body.all.clone(); mat = body.material; } } else { if (!ready(this.spec, name)) return null; g = take(this.spec, name); }
    m = this.mesh[l] = new THREE.InstancedMesh(g, mat, max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = l < 2; m.receiveShadow = !l; m.name = `${this.scan || this.spec.id} ${name}`; for (const a of [m.instanceMatrix, m.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
    if (!l) { g.setAttribute('lit', new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage)); if (body) body.gone = () => this.lose(0); else { m.onBeforeShadow = () => g.setDrawRange(0, g.userData.solid); m.onAfterShadow = () => g.setDrawRange(0, Infinity); } } C.scene.add(m); return m;
  }
  lose(l) { const m = this.mesh[l]; if (!m) return; this.mesh[l] = null; this.crowd.scene.remove(m); m.geometry.dispose(); m.dispose(); }
  put(l, src, i, col, k, lit, z) {
    let m = null; while (l < 3 && (!(m = this.at(l)) || this.n[l] >= m.instanceMatrix.count)) l++; if (l > 2) { if (!(m = this.at((l = 1))) || this.n[1] >= MID) return 3; } const n = this.n[l]++, A = m.instanceMatrix.array, B = m.instanceColor.array; for (let j = 0; j < 16; j++) A[n * 16 + j] = src[i + j]; if (z) for (let a = 0; a < 3; a++) for (let j = 0; j < 3; j++) A[n * 16 + a * 4 + j] *= z[a]; for (let j = 0; j < 3; j++) B[n * 3 + j] = col[k + j]; if (!l) m.geometry.attributes.lit.array[n] = lit; return l;
  }
  flush() { for (let l = 0; l < 3; l++) { const m = this.mesh[l], n = this.n[l]; this.n[l] = 0; if (!m) continue; m.visible = n > 0; m.count = n; if (!n) continue; for (const a of [m.instanceMatrix, m.instanceColor, ...(l ? [] : [m.geometry.attributes.lit])]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } }
}

const NOWHERE = { pool: null, z: null }; // its body is still on the way

export class Crowd {
  constructor(scene) { this.scene = scene; this.ledgers = []; this.pools = new Map(); this.kinds = new Map(); this.stamp = 0; this.plain = propMaterial({ key: 'car' }); this.close = closeMaterial(); this.reach = 40; this.seen = [0, 0, 0]; }
  /** A list to fill each frame: setMatrixAt, setColorAt and count, as for an InstancedMesh. */
  ledger(spec, max = 80) { const l = new Ledger(spec, max, this); this.ledgers.push(l); return l; }
  /** Where a kind of car is drawn, and how much its shape is stretched: { pool, z }. */
  pool(spec) {
    let k = this.kinds.get(spec.id); if (k) return k; const scan = (scans.on || spec.only) && scans.far?.[spec.scan] ? spec.scan : null; if (spec.only && !scan) return NOWHERE; const base = spec.like ? CAR.get(spec.like) || spec : spec, key = scan ? `scan/${scan}` : base.id; let p = this.pools.get(key); if (!p) this.pools.set(key, (p = new Pool(base, this, scan)));
    k = { pool: p, z: scan ? fit(spec, scans.far[scan].ref) : base !== spec ? [spec.W / base.W, spec.roof / base.roof, spec.L / base.L] : null }; this.kinds.set(spec.id, k); return k;
  }
  /** Another graphics level: every shape is chosen again. */
  refresh() { this.stamp = scans.stamp; for (const p of this.pools.values()) for (let l = 0; l < 3; l++) p.lose(l); this.pools.clear(); this.kinds.clear(); }
  setEnv(tex) { this.close.envMap = tex; this.close.needsUpdate = true; setScanEnv(tex); }
  /**
   * Draws everything in the ledgers plus `parked`, a list of { spec, m, c }. `most` is how many cars may have the close-up
   * shape; the distance for it shrinks and grows to match. Cars out of view are skipped unless their shadow could be seen.
   */
  draw(cam, parked, { most = 12, night = 0, shade = 60 } = {}) {
    if (this.stamp !== scans.stamp) this.refresh(); cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14], all = !!cam.view?.enabled, ty = Math.tan((cam.fov * Math.PI) / 360) * 1.05, tx = ty * cam.aspect, sx = Math.hypot(1, tx) * 7, sy = Math.hypot(1, ty) * 7, R = U.uLook.value === 0 && most ? this.reach : 0, seen = [0, 0, 0, 0], lamps = night > 0.2 ? Math.max(0.5, night) : 0;
    const level = (x, y, z) => { const dx = x - ex, dy = y - ey, dz = z - ez, d = Math.hypot(dx, dy, dz); if (d > shade && !all) { const f = -(dx * e[8] + dy * e[9] + dz * e[10]); if (f < -7 || Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) > f * tx + sx || Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) > f * ty + sy) return -1; } return d < R && seen[0] < most ? 0 : d < FAR ? 1 : 2; };
    for (const o of this.ledgers) { o.onBeforeRender(null, this.scene, cam); const A = o.instanceMatrix.array, P = o.count && this.pool(o.spec); for (let i = 0; i < o.count; i++) { const l = level(A[i * 16 + 12], A[i * 16 + 13], A[i * 16 + 14]); if (l >= 0 && P.pool) seen[P.pool.put(l, A, i * 16, o.instanceColor.array, i * 3, o.lit ? lamps : 0, P.z)]++; } }
    for (const q of parked) { const m = q.m, l = level(m[12], m[13], m[14]); if (l >= 0) { const P = this.pool(q.spec); if (P.pool) seen[P.pool.put(l, m, 0, q.c, 0, 0, P.z)]++; } }
    for (const p of this.pools.values()) p.flush(); if (seen[0] >= most) this.reach = Math.max(8, this.reach * 0.96); else if (seen[0] < most - 1) this.reach = Math.min(55, this.reach * 1.02); this.seen = seen;
  }
}
const crowds = new WeakMap();
/** The one crowd of a scene. */
export const crowdOf = (scene) => crowds.get(scene) || crowds.set(scene, new Crowd(scene)).get(scene);
