import * as THREE from 'three';
import { groundMaterial, roadMaterial, leafShadow, buildingMaterial, treeMaterial, propMaterial, lampMaterial, reachOut, signMaterial, bladeMaterial } from './materials.js';
import { treeShapes, lampShape, lampBulb, lampPool, busShape, postShape, panelShape, bladeShape } from './shapes.js';
import { signAtlas, bladeAtlas, BLADES } from './sign-art.js';
import { ATLAS } from './signs.js';
import { furnitureOf } from './furniture.js';
import { CARS, simpleCar } from './vehicles.js';
import { paintFor } from './traffic.js';
import { terrain } from './data.js';
import { shopSigns } from './shop-signs.js';
import { bulbMaterial, streetLights } from './winter.js';

const geo = (g) => { const b = new THREE.BufferGeometry(); for (const k in g.attrs) b.setAttribute(k, new THREE.BufferAttribute(g.attrs[k][0], g.attrs[k][1], !!g.attrs[k][2])); b.setIndex(new THREE.BufferAttribute(g.index, 1)); b.computeBoundingSphere(); return b; };

/** Streams 320 m tiles around the camera: a light version far away, a detailed one nearby. */
const tone = new THREE.Color();
/** One instance's share of a geometry with per-instance numbers. */
function alone(g, i) { const c = new THREE.BufferGeometry(); c.index = g.index; for (const [k, a] of Object.entries(g.attributes)) c.setAttribute(k, a.isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize), a.itemSize, a.normalized) : a); return c; }
export class World {
  constructor(w, scene, renderer) {
    this.w = w; this.scene = scene; this.C = w.chunk; this.tiles = new Map(); this.jobs = new Map(); this.id = 0; this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); this.q = null; this.far = { road: roadMaterial(), build: buildingMaterial(), tree: treeMaterial(), leaf: treeMaterial(true), prop: propMaterial(), car: propMaterial({ key: 'car' }), lamp: lampMaterial(), sign: signMaterial(signAtlas(this.aniso), ATLAS.cols, ATLAS.rows) };
    const names = bladeAtlas(w, this.aniso); this.far.blade = bladeMaterial(names.map, BLADES.cols, BLADES.rows); this.nameCell = names.cell; this.furniture = furnitureOf(w); this.bulbs = bulbMaterial(); this.furniture.on((o) => this.fell(o));
    this.shapes = treeShapes(); this.leafShade = leafShadow(); this.lamp = lampShape(); this.bulb = lampBulb(); this.pool = lampPool(); this.bus = busShape(); this.post = postShape(); this.face = panelShape(); this.blade = bladeShape(); this.cars = [CARS[1], CARS[3], CARS[4]].map(simpleCar);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd9a0' }); this.bulbMat.onBeforeCompile = (s) => { s.vertexShader = reachOut(s.vertexShader); }; this.poolMat = new THREE.MeshBasicMaterial({ color: '#ffb868', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }); this.poolMat.onBeforeCompile = (s) => { s.vertexShader = reachOut(s.vertexShader).replace('#include <common>', '#include <common>\nvarying vec2 pq;').replace('#include <begin_vertex>', '#include <begin_vertex>\npq=vec2(position.x,position.z-2.6)/9.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 pq;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=pow(max(0.,1.-length(pq)),1.7);'); };
    this.workers = Array.from({ length: Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const k = new Worker(new URL('./chunk-worker.js', import.meta.url), { type: 'module' }); k.busy = 0; k.up = false; k.onmessage = ({ data }) => { if (data.ready) { k.up = true; return; } k.busy--; const f = this.jobs.get(data.id); this.jobs.delete(data.id); f?.(data); }; k.onerror = (e) => console.error('chunk worker', e.message); k.postMessage({ files: w.raw || {} }); return k; }); w.raw = null;
    this.ask({ type: 'overview', res: 1400 }, (d) => this.backdrop(d.tex));
  }
  ask(q, cb) { let k = null; for (const c of this.workers) if (!k || c.busy < k.busy) k = c; q.id = ++this.id; k.busy++; this.jobs.set(q.id, cb); k.postMessage(q); return q.id; }
  tex(b, mip = true) { const t = new THREE.CanvasTexture(b); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso; t.generateMipmaps = mip; t.flipY = false; t.onUpdate = () => { b.close?.(); t.onUpdate = null; }; return t; }
  backdrop(bmp) { // whole map at low detail, always behind the streamed tiles
    const w = this.w, st = 12, nx = Math.floor((w.gx - 1) / st), nz = Math.floor((w.gz - 1) / st), g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; p.setXYZ(k, w.x0 + i * st * 5, w.H[j * st * w.gx + i * st] / 200 + w.hMin - 1, w.z0 + j * st * 5); uv.setXY(k, (i * st * 5) / w.w, (j * st * 5) / w.h); } g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, groundMaterial(this.tex(bmp))); m.renderOrder = -10; m.frustumCulled = false; m.matrixAutoUpdate = false; m.onAfterRender = (r) => r.clearDepth(); this.scene.add(m); this.back = m;
  }
  setQuality(q) { const old = this.q; this.q = q; if (old && old.tex !== q.tex) for (const t of this.tiles.values()) this.dropNear(t); this.at = null; }
  inst(g, m, mats, shadow) { const n = mats.length / 16, o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix = new THREE.InstancedBufferAttribute(mats, 16); o.castShadow = shadow; o.computeBoundingSphere(); return o; }
  update(cam, force) {
    const q = this.q, C = this.C, cx = Math.floor(cam.x / C), cz = Math.floor(cam.z / C), R = Math.ceil(q.view / C), w = this.w, busy = this.workers.reduce((a, k) => a + k.busy, 0);
    if (busy < this.workers.length * 2) {
      const want = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const x = cx + a, z = cz + b, wx = x * C, wz = z * C; if (wx < w.x0 || wz < w.z0 || wx >= w.x0 + w.w || wz >= w.z0 + w.h) continue; const d = Math.hypot(wx + C / 2 - cam.x, wz + C / 2 - cam.z); if (d > q.view + C * 0.5) continue; const t = this.tiles.get(x * 4096 + z); if (!t) want.push([d, x, z, 0]); else if (d < q.near + C * 0.4 && !t.near && !t.nearJob && t.far) want.push([d * 0.6, x, z, 1, t]); }
      want.sort((a, b) => a[0] - b[0]); for (const [, x, z, near, t] of want.slice(0, this.workers.length * 2 - busy)) near ? this.loadNear(t) : this.loadFar(x, z);
      this.pending = want.length;
    }
    for (const [k, t] of this.tiles) { const d = Math.hypot(t.x * C + C / 2 - cam.x, t.z * C + C / 2 - cam.z); t.d = d; if (d > q.view + C * 1.4) { this.drop(t); this.tiles.delete(k); continue; } if (t.near && d > q.near + C * 1.1) this.dropNear(t); const edge = Math.hypot(Math.max(0, Math.abs(t.x * C + C / 2 - cam.x) - C / 2), Math.max(0, Math.abs(t.z * C + C / 2 - cam.z) - C / 2)); if (t.trees) this.foliage(t, cam, d, edge, q); if (t.detail) { const on = !q.build || edge < q.build; for (const m of t.detail) m.visible = on; if (t.b) t.b.visible = !on; } }
  }
  /** Leafy trees near the camera, plain ones further out. With `q.leaf` set, each tree is judged by its own distance. */
  foliage(t, cam, d, edge, q) {
    const on = d < q.trees, dens = q.density * (d > q.near * 2.2 ? 0.75 : 1), split = on && q.leaf && edge < q.leaf, nr = !q.leaf && d < q.near * 0.55 + this.C * 0.3;
    if (split) { const s = t.split; if (s && s.q === q && Math.hypot(s.x - cam.x, s.z - cam.z) < 10) return; t.split = { x: cam.x, z: cam.z, q }; } else if (t.split) { t.split = null; for (const p of t.trees) for (const o of p) { o.instanceMatrix.array.set(o.src.m); o.instanceColor.array.set(o.src.c); o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } }
    for (const [n, f] of t.trees) {
      const c = Math.ceil(n.total * dens); if (!split) { n.visible = on && nr; f.visible = on && !nr; n.count = f.count = c; continue; }
      const { m, c: col } = n.src, x = cam.x - t.x * this.C, z = cam.z - t.z * this.C, R = q.leaf * q.leaf; let a = 0, b = 0;
      for (let i = 0; i < c; i++) { const near = (m[i * 16 + 12] - x) ** 2 + (m[i * 16 + 14] - z) ** 2 < R, o = near ? n : f, k = near ? a++ : b++; for (let j = 0; j < 16; j++) o.instanceMatrix.array[k * 16 + j] = m[i * 16 + j]; for (let j = 0; j < 3; j++) o.instanceColor.array[k * 3 + j] = col[i * 3 + j]; }
      n.count = a; f.count = b; n.visible = a > 0; f.visible = b > 0; n.instanceMatrix.needsUpdate = n.instanceColor.needsUpdate = f.instanceMatrix.needsUpdate = f.instanceColor.needsUpdate = true;
    }
  }
  loadFar(x, z) {
    const t = { x, z, g: new THREE.Group(), d: 0 }; t.g.position.set(x * this.C, 0, z * this.C); this.tiles.set(x * 4096 + z, t);
    this.ask({ cx: x, cz: z, near: false }, (d) => { if (t.dead) { d.tex.close(); return; } const f = (t.far = new THREE.Mesh(geo(d.terrain), groundMaterial(this.tex(d.tex)))); f.material.map.flipY = false; this.uv(f.geometry); f.receiveShadow = true; t.g.add(f); if (d.buildings) { const b = new THREE.Mesh(geo(d.buildings), this.far.build); b.castShadow = b.receiveShadow = true; t.g.add(b); t.b = b; } if (d.decks) { const r = new THREE.Mesh(geo(d.decks), this.far.road); r.receiveShadow = true; t.g.add(r); }
      t.trees = d.trees.map((s, i) => { if (!s.m.length) return null; return [this.shapes.near[i], this.shapes.far[i]].map((g, k) => { const o = this.inst(g, k && i !== 2 ? this.far.tree : this.far.leaf, s.m.slice(), !k); o.src = s; o.instanceColor = new THREE.InstancedBufferAttribute(s.c.slice(), 3); o.total = s.m.length / 16; o.visible = false; if (!k) o.customDepthMaterial = this.leafShade; o.receiveShadow = !k; t.g.add(o); return o; }); }).filter(Boolean); this.freeze(t.g); this.scene.add(t.g); });
  }
  uv(g) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  freeze(g) { g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; }); }
  loadNear(t) {
    t.nearJob = this.ask({ cx: t.x, cz: t.z, near: true, res: this.q.tex }, (d) => { t.nearJob = 0; if (t.dead) { d.tex.close(); return; } const n = (t.near = new THREE.Group()), f = new THREE.Mesh(geo(d.terrain), groundMaterial(this.tex(d.tex))); this.uv(f.geometry); f.receiveShadow = true; n.add(f); if (d.roads) { const r = new THREE.Mesh(geo(d.roads), this.far.road); r.receiveShadow = true; n.add(r); }
      const P = d.props, sets = (n.userData.sets = []), add = (g, m, a, s, id) => { if (a.length) { const o = this.inst(g, m, a, s); n.add(o); if (id) sets.push([o, id]); return o; } }, cells = (shape, c) => { const g = shape.clone(); g.setAttribute('cell', new THREE.InstancedBufferAttribute(c, 1)); return g; };
      add(this.lamp, this.far.lamp, P.lamps.m, true, P.lamps.id); const bl = add(this.bulb, this.bulbMat, P.lamps.m.slice(), false, P.lamps.id), pl = add(this.pool, this.poolMat, P.lamps.m.slice(), false, P.lamps.id); if (pl) { pl.renderOrder = 2; pl.userData.pool = pl.userData.glow = bl.userData.glow = true; pl.visible = this.night > 0.5; }
      add(this.bus, this.far.prop, P.bus.m, true, P.bus.id); add(this.post, this.far.prop, P.posts.m, true, P.posts.id); if (P.faces.id.length) add(cells(this.face, P.faces.cell), this.far.sign, P.faces.m, false, P.faces.id).userData.own = true; if (P.blades.id.length) add(cells(this.blade, P.blades.cell.map((v) => this.nameCell.get(v) ?? 0)), this.far.blade, P.blades.m, false, P.blades.id).userData.own = true;
      P.cars.forEach((c, i) => { const o = add(this.cars[i], this.far.car, c.m, true); if (o) c.id.forEach((v, k) => o.setColorAt(k, paintFor(v))); }); t.detail = []; for (const [g, solid] of [[d.shells, true], [d.parts, false]]) if (g) { const m = new THREE.Mesh(geo(g), this.far.build); m.castShadow = solid; m.receiveShadow = true; n.add(m); t.detail.push(m); } if (d.shops.length) { t.signs = d.shops.map(([x, , z, nx, nz, , , name]) => ({ name, x: x + t.x * this.C, z: z + t.z * this.C, nx, nz })); const m = shopSigns(d.shops, this.aniso); n.add(m); t.detail.push(m); } const glow = streetLights(d.eaves, d.shops, t.x * this.C, t.z * this.C, this.bulbs); if (glow) n.add(glow); if (t.b) t.b.visible = false; t.far.visible = false; t.g.add(n); this.freeze(t.g); for (const o of this.furniture.fallen.values()) if (Math.floor(o.x / this.C) === t.x && Math.floor(o.z / this.C) === t.z) this.lay(t, o); });
  }
  /** A roadside object was knocked over, or put back up. */
  fell(o) { if (o.own || o.site || o.kind === 'guide' || o.kind === 'walk' || o.kind === 'snowman') return; const t = this.tiles.get(Math.floor(o.x / this.C) * 4096 + Math.floor(o.z / this.C)); if (!t?.near) return; if (o.broken) { if (o.taken === true) this.take(o); else if (!o.taken) this.lay(t, o); } else this.dropNear(t); }
  lay(t, o) {
    const id = ['lamp', 'stop', 'yield', 'sign', 'blade', 'bus', 'pole'].indexOf(o.kind) * 1e6 + o.id, x = o.x - t.x * this.C, z = o.z - t.z * this.C, y = terrain(this.w, o.x, o.z), m = new THREE.Matrix4(), fall = new THREE.Matrix4().makeTranslation(x, y + 0.12, z).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(o.dir), 0, -Math.sin(o.dir)), 1.52)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
    for (const [mesh, ids] of t.near.userData.sets) { let hit = false; for (let i = 0; i < ids.length; i++) if (ids[i] === id) { mesh.getMatrixAt(i, m); mesh.setMatrixAt(i, mesh.userData.glow ? m.makeScale(0, 0, 0) : m.premultiply(fall)); hit = true; } if (hit) mesh.instanceMatrix.needsUpdate = true; }
  }
  /** Lifts a lamp, sign or signal out of the batches it is drawn in, as an object of its own standing where it stood. */
  take(o) {
    const t = this.tiles.get(Math.floor(o.x / this.C) * 4096 + Math.floor(o.z / this.C)); if (!t?.near) return null; const id = ['lamp', 'stop', 'yield', 'sign', 'blade', 'bus', 'pole'].indexOf(o.kind) * 1e6 + o.id, g = new THREE.Group(), m = new THREE.Matrix4(), y = terrain(this.w, o.x, o.z), away = new THREE.Matrix4().makeTranslation(t.x * this.C - o.x, -y, t.z * this.C - o.z), none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [mesh, ids] of t.near.userData.sets) { let hit = false; for (let i = 0; i < ids.length; i++) if (ids[i] === id) { mesh.getMatrixAt(i, m); if (!mesh.userData.glow) { const q = new THREE.InstancedMesh(alone(mesh.geometry, i), mesh.material, 1); if (mesh.instanceColor) { mesh.getColorAt(i, tone); q.setColorAt(0, tone); } q.setMatrixAt(0, m.premultiply(away)); q.frustumCulled = false; q.userData.mine = true; g.add(q); } mesh.setMatrixAt(i, none); hit = true; } if (hit) mesh.instanceMatrix.needsUpdate = true; } return g.children.length ? g : null;
  }
  setNight(n) { this.night = n; this.poolMat.opacity = n > 0.5 ? 0.62 : 0; this.bulbMat.color.set(n > 0.15 ? '#ffe2b0' : '#8d9496'); for (const t of this.tiles.values()) t.near?.traverse((o) => { if (o.userData.pool) o.visible = n > 0.5; }); }
  free(o, keep) { o.traverse((m) => { if (m.isPoints) m.geometry.dispose(); if (!m.isMesh) return; if (m.isInstancedMesh) { m.dispose(); if (m.userData.own) m.geometry.dispose(); } else m.geometry.dispose(); if (m.material.map && !keep) { m.material.map.dispose(); m.material.dispose(); } }); }
  /** The shop signboards that stand around the camera, in map metres. */
  signs() { const out = []; for (const t of this.tiles.values()) if (t.signs) out.push(...t.signs); return out; }
  dropNear(t) { if (!t.near) return; t.g.remove(t.near); this.free(t.near); t.near = t.detail = t.signs = null; if (t.far) t.far.visible = true; if (t.b) t.b.visible = true; }
  drop(t) { t.dead = true; this.scene.remove(t.g); this.free(t.g); }
  /** A building stands again: the workers draw it once more. */
  unraze(i) { this.raze(i, true); }
  /** A building is gone: the workers leave it out from now on, and the tile it stands on is built again. */
  raze(i, back = false) {
    const r = this.w.buildings[i]?.[6]; if (!r) return; let x = 0, z = 0; for (let k = 0; k < r.length; k += 2) { x += r[k]; z += r[k + 1]; } x /= (r.length / 2) * 10; z /= (r.length / 2) * 10;
    for (const k of this.workers) k.postMessage(back ? { unrazed: [i] } : { razed: [i] }); const key = Math.floor(x / this.C) * 4096 + Math.floor(z / this.C), t = this.tiles.get(key); if (t) { this.drop(t); this.tiles.delete(key); }
  }
  /** True once the ground under and around the point is fully loaded. */
  settled(x, z) { const C = this.C, t = this.tiles.get(Math.floor(x / C) * 4096 + Math.floor(z / C)); return !!(t?.near && this.back); }
}
