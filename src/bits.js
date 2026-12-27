/**
 * Everything that comes loose: broken glass and lamps, torn plastic, splinters, bumpers and bonnets, lamp posts and signs.
 * Shards are cut by three-pinata, once per material when the game starts or, for bigger things, where and when they are hit.
 * Each one is a body in the physics world, drawn in batches, and swept up when it is old or far away.
 */
import * as THREE from 'three';
import { DestructibleMesh, FractureOptions } from '@dgreenheck/three-pinata';
import { LAYER } from './rigid.js';
const SHAPES = 9, EACH = 26, LIFE = 22;
/** Splits a geometry into pieces, each centred on its own middle: [{ geo, at, size }]. */
export function shatter(geo, count, { point, flat = false, seed = 7 } = {}) {
  const m = new THREE.MeshBasicMaterial(), D = new DestructibleMesh(geo, m, m), out = D.fracture(new FractureOptions({ fractureMethod: 'voronoi', fragmentCount: count, seed, voronoiOptions: { mode: flat ? '2.5D' : '3D', ...(point && { impactPoint: point, impactRadius: 0.35 }) } }));
  return out.map((f) => { const g = f.geometry; g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), s = g.boundingBox.getSize(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); if (!g.attributes.normal) g.computeVertexNormals(); return { geo: g, at: c.add(f.position).toArray(), size: s.toArray() }; }).filter((f) => f.geo.attributes.position.count > 5 && f.size.every(Number.isFinite));
}

/** A set of ready-made shards of one material. */
class Pile {
  constructor(scene, make, mat, o = {}) {
    this.cut = shatter(make, 14, o).sort((a, b) => b.size[0] * b.size[1] - a.size[0] * a.size[1]).slice(0, SHAPES); this.sets = this.cut.map((f) => { const m = new THREE.InstancedMesh(f.geo, mat, EACH); m.count = 0; m.frustumCulled = false; m.castShadow = !mat.transparent; m.setColorAt(0, new THREE.Color('#fff')); scene.add(m); return { m, list: [], size: f.size, at: f.at }; });
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), col = new THREE.Color();

export class Bits {
  constructor(scene, R, ground) {
    this.scene = scene; this.R = R; this.g = ground; this.big = []; this.n = 0; const pane = new THREE.BoxGeometry(1, 0.6, 0.014), chunk = new THREE.BoxGeometry(1, 0.6, 0.3), std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
    this.piles = { glass: new Pile(scene, pane, new THREE.MeshStandardMaterial({ color: '#cfe3e0', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), { flat: true }), hard: new Pile(scene, pane.clone().scale(1, 1, 2.2), std({ side: THREE.DoubleSide }), { flat: true, seed: 3 }), chunk: new Pile(scene, chunk, std({ roughness: 0.95 }), { seed: 5 }) };
    this.sparks = this.dots(160); this.spark = Array.from({ length: 160 }, () => ({ t: 0 })); this.k = 0;
  }
  dots(n) { const g = new THREE.BufferGeometry(); this.sp = new Float32Array(n * 3); this.sc = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.sc, 3).setUsage(THREE.DynamicDrawUsage)); const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.045, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); p.frustumCulled = false; p.visible = false; this.scene.add(p); return p; }
  /** Throws `n` shards from a place. size scales them; v is the speed they share; spread how far apart they start. */
  burst(kind, x, y, z, n, { size = 0.2, color = '#ffffff', v = [0, 0, 0], spread = 0.3, fling = 2.5, life = LIFE, mass = 0.15 } = {}) {
    const pile = this.piles[kind]; for (let i = 0; i < n; i++) {
      const s = pile.sets[Math.floor(Math.random() * pile.sets.length)]; if (s.list.length >= EACH) this.sweep(s, 0); const r = () => Math.random() - 0.5, k = size * (0.6 + Math.random() * 0.8) / Math.max(0.12, s.size[0], s.size[1]); V.set(r(), r(), r()).normalize(); Q.setFromAxisAngle(V, Math.random() * 6.28);
      const t = this.R.add({ shape: this.R.box((s.size[0] * k) / 2, (s.size[1] * k) / 2, Math.max(0.01, (s.size[2] * k) / 2), 0.005), x: x + r() * spread, y: y + r() * spread, z: z + r() * spread, q: Q.toArray(), mass, layer: LAYER.bits, friction: 0.7, bounce: kind === 'glass' ? 0.3 : 0.2, spin: 0.5, v: [v[0] + r() * fling, v[1] + Math.random() * fling, v[2] + r() * fling], w: [r() * 16, r() * 16, r() * 16], tag: { kind: 'bit', light: true } }); if (!t) return; s.list.push({ t, k, age: 0, life: life * (0.7 + Math.random() * 0.6), c: new THREE.Color(color).multiplyScalar(0.8 + Math.random() * 0.3) });
    }
  }
  sweep(s, i) { this.R.remove(s.list[i].t); s.list.splice(i, 1); }
  /** A bigger loose thing with its own mesh or group, origin at its middle. */
  loose(obj, thing, { life = 60, keep = null } = {}) { obj.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.scene.add(obj); const b = { obj, t: thing, age: 0, life, keep }; this.big.push(b); if (this.big.length > 48) this.toss(this.big.findIndex((q) => !q.keep)); return b; }
  toss(i) { if (i < 0) return; const b = this.big[i]; this.big.splice(i, 1); this.scene.remove(b.obj); b.obj.traverse((o) => { if (o.userData.mine) { o.geometry.dispose(); if (o.userData.mat) o.material.dispose(); } }); this.R.remove(b.t); }
  /** Cuts a mesh to pieces at the point where it was struck. geo in its own space, m its matrix. */
  smash(geo, mat, m, count, { point, v = [0, 0, 0], mass = 20, life = 40, flat = false } = {}) {
    let parts; try { parts = shatter(geo, count, { point, flat, seed: 1 + Math.floor(Math.random() * 99) }); } catch { return 0; } m.decompose(P, Q, V); for (const f of parts) { const at = new THREE.Vector3(...f.at).applyMatrix4(m), o = new THREE.Mesh(f.geo, mat); o.scale.copy(V); o.userData.mine = true; const h = f.size.map((s, i) => Math.max(0.02, (s * V.getComponent(i)) / 2)), r = () => (Math.random() - 0.5) * 2; const t = this.R.add({ shape: this.R.box(h[0] * 0.9, h[1] * 0.9, h[2] * 0.9), x: at.x, y: at.y, z: at.z, q: Q.toArray(), mass: Math.max(0.2, mass / parts.length), layer: LAYER.bits, v: [v[0] + r(), v[1] + Math.random() * 2, v[2] + r()], w: [r() * 4, r() * 4, r() * 4], tag: { kind: 'bit', light: true } }); if (t) this.loose(o, t, { life }); } return parts.length;
  }
  /** Steel on asphalt. */
  strike(x, y, z, n, v = [0, 0, 0]) { for (let i = 0; i < n; i++) { const s = this.spark[(this.k = (this.k + 1) % this.spark.length)], r = () => Math.random() - 0.5; Object.assign(s, { t: 0.25 + Math.random() * 0.45, x, y, z, vx: v[0] * 0.5 + r() * 6, vy: 1 + Math.random() * 3.5, vz: v[2] * 0.5 + r() * 6 }); } }
  update(dt, eye) {
    this.n = 0; for (const p of Object.values(this.piles)) for (const s of p.sets) {
      for (let i = s.list.length - 1; i >= 0; i--) { const b = s.list[i]; b.age += dt; if (b.age > b.life || Math.hypot(b.t.x - eye.x, b.t.z - eye.z) > 90 || b.t.y < eye.y - 60) this.sweep(s, i); } const n = s.list.length; s.m.count = n; s.m.visible = n > 0; this.n += n;
      if (n) { s.list.forEach((b, i) => { const k = b.k * Math.min(1, (b.life - b.age) / 1.5); M.compose(P.set(b.t.x, b.t.y, b.t.z), Q.fromArray(b.t.q), V.setScalar(Math.max(0.001, k))); s.m.setMatrixAt(i, M); s.m.setColorAt(i, b.c); }); s.m.instanceMatrix.needsUpdate = s.m.instanceColor.needsUpdate = true; }
    }
    for (let i = this.big.length - 1; i >= 0; i--) { const b = this.big[i]; b.age += dt; if (!b.keep && (b.age > b.life || Math.hypot(b.t.x - eye.x, b.t.z - eye.z) > 140) || b.keep?.() === false) { this.toss(i); continue; } b.obj.position.set(b.t.x, b.t.y, b.t.z); b.obj.quaternion.fromArray(b.t.q); }
    let any = false; this.spark.forEach((s, i) => { if (s.t > 0) { any = true; s.t -= dt; s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const f = this.g.height(s.x, s.z, s.y + 0.3); if (s.y < f + 0.02) { s.y = f + 0.02; s.vy *= -0.35; } this.sp.set([s.x, s.y, s.z], i * 3); const h = Math.max(0, Math.min(1, s.t * 3)); this.sc.set([h * 2, h * 1.2, h * 0.5], i * 3); } else this.sc.fill(0, i * 3, i * 3 + 3); }); this.sparks.visible = any; if (any) for (const a of ['position', 'color']) this.sparks.geometry.attributes[a].needsUpdate = true;
  }
  clear() { for (const p of Object.values(this.piles)) for (const s of p.sets) while (s.list.length) this.sweep(s, 0); while (this.big.length) this.toss(0); }
}
