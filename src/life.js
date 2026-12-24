/** Benches, picnic tables, bike racks with bikes in them, and the crows that fly in to the North Creek wetland at dusk. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { U } from './materials.js';
import { bikeShape, propLike, BIKE_PAINT } from './walkers.js';
import { merge, tint } from './shapes.js';
const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return tint(g, c); }, hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const WOOD = '#8a6746', IRON = '#2c3133', STEEL = '#9aa1a3';

export function loadLife(base) {
  return (async () => { const r = await fetch(`${base}data/life.json.gz`); if (!r.ok) throw new Error('Benches and crows missing. Run "npm run life:build".'); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return JSON.parse(new TextDecoder().decode(b)); })();
}
/** Things to bump into: circles for the shared collision grid in physics.js. */
export function addSolids(ground, life) {
  const S = ground.solid, add = (x, z, r, h) => { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`; (S.get(k) || S.set(k, []).get(k)).push([x, z, r, h]); }, row = (list, l, r, h, across) => { for (const [x, z, a] of list) { const q = a / 100 + (across ? Math.PI / 2 : 0); for (const s of [-l, 0, l]) add(x / 10 + Math.sin(q) * s, z / 10 + Math.cos(q) * s, r, h); } };
  row(life.benches, 0.6, 0.22, 0.5, true); row(life.tables, 0.65, 0.5, 0.8, false); for (const [x, z, a, n] of life.racks) for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * 0.9; add(x / 10 + Math.sin(a / 100) * s, z / 10 + Math.cos(a / 100) * s, 0.16, 0.85); }
}
const legs = (z) => [-0.68, 0.68].map((x) => box(0.05, 0.44, 0.36, x, 0.22, z, IRON)), slats = [-0.15, 0, 0.15].map((z) => box(1.62, 0.04, 0.125, 0, 0.455, z, WOOD));
const benchShape = (back) => { const l = [...legs(0), ...slats]; if (back) for (const [y, z] of [[0.62, -0.225], [0.78, -0.26]]) l.push(box(1.62, 0.11, 0.035, 0, y, z, WOOD)); if (back) for (const x of [-0.68, 0.68]) { const g = new THREE.BoxGeometry(0.05, 0.46, 0.04); g.rotateX(-0.2); g.translate(x, 0.63, -0.25); l.push(tint(g, IRON)); } return merge(l); };
const tableShape = () => merge([box(0.76, 0.05, 1.8, 0, 0.75, 0, WOOD), ...[-0.62, 0.62].map((x) => box(0.27, 0.045, 1.8, x, 0.44, 0, WOOD)), ...[-0.6, 0.6].flatMap((z) => [box(1.4, 0.07, 0.07, 0, 0.4, z, '#6e5238'), ...[-1, 1].map((s) => { const g = new THREE.BoxGeometry(0.08, 0.86, 0.07); g.rotateZ(s * 0.42); g.translate(s * 0.34, 0.37, z); return tint(g, '#6e5238'); })])]);
const hoopShape = () => { const c = new THREE.CurvePath(); const pts = [[0, 0, -0.36], [0, 0.62, -0.36], [0, 0.78, -0.3], [0, 0.85, -0.18], [0, 0.85, 0.18], [0, 0.78, 0.3], [0, 0.62, 0.36], [0, 0, 0.36]].map((p) => new THREE.Vector3(...p)); for (let i = 1; i < pts.length; i++) c.add(new THREE.LineCurve3(pts[i - 1], pts[i])); return tint(new THREE.TubeGeometry(c, 16, 0.026, 5), STEEL); };

/** Fixed street furniture near the viewer. Lists are refilled only after moving 25 m. */
export class Props {
  constructor(w, scene, life) {
    this.at = null; this.o = new THREE.Object3D(); const M = propLike('lifeprop'), many = (g, n, mat = M) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; scene.add(m); return m; }, y = (x, z) => terrain(w, x, z) + 0.05;
    this.sets = [[many(benchShape(true), 40), life.benches.filter((b) => b[3]).map(([x, z, h]) => [x / 10, z / 10, h / 100])], [many(benchShape(false), 24), life.benches.filter((b) => !b[3]).map(([x, z, h]) => [x / 10, z / 10, h / 100])], [many(tableShape(), 40), life.tables.map(([x, z, h]) => [x / 10, z / 10, h / 100])]];
    const hoops = [], bikes = []; for (const [x, z, a, n] of life.racks) for (let i = 0; i < n; i++) { const h = a / 100, s = (i - (n - 1) / 2) * 0.9, px = x / 10 + Math.sin(h) * s, pz = z / 10 + Math.cos(h) * s; hoops.push([px, pz, h + Math.PI / 2]); const k = hash(px, pz); if (k < 0.55) bikes.push([px + Math.sin(h) * 0.17, pz + Math.cos(h) * 0.17, h + Math.PI / 2 + (k < 0.28 ? Math.PI : 0) + (k - 0.3) * 0.2, Math.floor(k * 97)]); }
    const bg = bikeShape(); this.sets.push([many(hoopShape(), 90), hoops], [many(bg, 60), bikes]); this.y = y; this.sets[4][0].setColorAt(0, new THREE.Color('#fff')); this.col = new THREE.Color();
  }
  update(cam) {
    if (this.at && Math.hypot(cam.x - this.at[0], cam.z - this.at[1]) < 25) return; this.at = [cam.x, cam.z]; const { o } = this;
    for (const [m, list] of this.sets) { const l = []; for (const p of list) { const d = Math.hypot(p[0] - cam.x, p[1] - cam.z); if (d < 170) l.push([d, p]); } l.sort((a, b) => a[0] - b[0]); m.count = Math.min(l.length, m.instanceMatrix.count); m.visible = m.count > 0; for (let i = 0; i < m.count; i++) { const p = l[i][1]; o.position.set(p[0], this.y(p[0], p[1]), p[1]); o.rotation.y = p[2]; o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.length > 3) m.setColorAt(i, this.col.set(BIKE_PAINT[p[3] % BIKE_PAINT.length])); } m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

// ------------------------------------------------------------ crows
export const CROWS = { low: 300, medium: 900, high: 1800, ultra: 3000 };
function crowShape() { // body, tail and two-part wings, about 0.9 m across; aF: 0 body, 1 inner wing, 2 outer wing, sign by side
  const pos = [], tag = [], tri = (a, b, c, t) => { pos.push(...a, ...b, ...c); tag.push(...t); }, n = [0, 0.02, 0.24], t = [0, 0, -0.18], ring = [[0.05, 0, 0.03], [0, 0.05, 0.03], [-0.05, 0, 0.03], [0, -0.055, 0.03]]; for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[(i + 1) % 4]; tri(a, n, b, [0, 0, 0]); tri(b, t, a, [0, 0, 0]); } tri([0, 0, -0.12], [0.06, 0, -0.31], [-0.06, 0, -0.31], [0, 0, 0]);
  for (const s of [1, -1]) { const a = [s * 0.03, 0.02, 0.1], b = [s * 0.03, 0.02, -0.08], c = [s * 0.22, 0.02, 0.13], d = [s * 0.22, 0.02, -0.09], e = [s * 0.46, 0.02, 0.0], f = [s * 0.42, 0.02, -0.11]; tri(a, c, b, [0, s, 0]); tri(b, c, d, [0, s, s]); tri(c, e, d, [s, 2 * s, s]); tri(d, e, f, [s, 2 * s, 2 * s]); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(tag, 1)); return g;
}
const FLIGHT = /* glsl */`
attribute float aF; attribute vec4 iR; attribute vec3 iT; uniform float uTime; varying float vD;
vec3 way_(float t){ // 0 far out, 1 on the branch: a loose stream in, a few turns over the wetland, then down
  float a=iR.y,w=iR.z*6.2831853; vec3 far_=iT+vec3(sin(a)*950.,85.+45.*iR.w,cos(a)*950.); vec3 over=vec3(170.+60.*sin(w),iT.y+22.+26.*iR.w,-20.+110.*cos(w));
  float in_=smoothstep(0.,1.,clamp(t/.62,0.,1.)); vec3 p=mix(far_,over,clamp(t/.62,0.,1.)); p+=vec3(sin(t*19.+w),.45*sin(t*31.+w*2.),cos(t*17.+w))*(6.+26.*iR.w)*sin(3.1416*in_);
  float c=clamp((t-.62)/.38,0.,1.),g=c*(7.+4.*iR.w)+w,r=(46.+34.*iR.w)*sin(3.1416*min(1.,c*1.02)); vec3 q=mix(over,iT,smoothstep(.1,1.,c))+vec3(sin(g)*r,8.*sin(g*1.7)*(1.-c),cos(g)*r); return t<.62?p:q;}
`;
export class Crows {
  constructor(scene, w, life) {
    const n = CROWS.ultra, r = life.roost, A = new Float32Array(n * 4), T = new Float32Array(n * 3); let s = 11; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; let sx = 0, sz = 0;
    for (let i = 0; i < n; i++) { const t = r[Math.floor(rnd() ** 1.4 * r.length)], x = t[0] / 10, z = t[1] / 10, a = rnd() * 6.283, h = t[2] / 10, down = rnd() ** 2; T.set([x + Math.sin(a) * (0.3 + down * h * 0.16), terrain(w, x, z) + h * (0.97 - down * 0.3), z + Math.cos(a) * (0.3 + down * h * 0.16)], i * 3); const stream = [-2.2, 1.9, 3.5, 0.4][Math.floor(rnd() ** 1.5 * 4)]; A.set([rnd(), stream + (rnd() - 0.5) * 0.35, rnd(), rnd()], i * 4); sx += x / n; sz += z / n; }
    this.x = sx; this.z = sz; const g = crowShape(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iT', new THREE.InstancedBufferAttribute(T, 3)); g.instanceCount = CROWS.high;
    const m = new THREE.MeshBasicMaterial({ color: '#0b0c11', side: THREE.DoubleSide }); m.onBeforeCompile = (q) => { q.uniforms.uTime = U.uTime; q.uniforms.uLook = U.uLook; q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\n${FLIGHT}`).replace('#include <begin_vertex>', `
      float P_=150.+40.*iR.w,k_=fract(uTime/P_+iR.x),fly=.62,t_=clamp(k_/fly,0.,1.); vec3 c_=way_(t_),d_=normalize(way_(min(1.,t_+.004))-way_(max(0.,t_-.004))+vec3(1e-4,0.,0.)); bool sit_=t_>=.999; if(sit_)d_=normalize(vec3(sin(iR.z*6.28),0.,cos(iR.z*6.28)));
      vec3 r_=normalize(cross(vec3(0.,1.,0.),d_)),u_=cross(d_,r_); float beat=uTime*(17.+5.*iR.w)+iR.z*40.,glide=smoothstep(.55,.95,sin(uTime*.7+iR.z*30.)),f_=sit_?-1.45:mix(sin(beat)*.75,.12,glide),s_=sign(aF),w_=abs(aF); vec3 v_=position*1.12;
      if(w_>.5){float x1=min(abs(v_.x),.246)-.034,x2=max(0.,abs(v_.x)-.246),a2=f_*1.25-.25; v_.x=s_*(.034+x1*cos(f_)+x2*cos(a2)); v_.y+=x1*sin(f_)+x2*sin(a2);} if(sit_)v_.yz=vec2(v_.y*.8+v_.z*.6,v_.z*.8-v_.y*.6);
      vec3 transformed=c_+r_*v_.x+u_*v_.y+d_*v_.z;`); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLook;').replace('#include <color_fragment>', 'if(uLook>1.5)diffuseColor.rgb=vec3(.1,.45,.6);'); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** Shown at golden hour within sight of the wetland. */
  update(cam, time, quality) { this.mesh.geometry.instanceCount = CROWS[quality] ?? CROWS.high; this.mesh.visible = time === 'golden' && Math.hypot(cam.x - this.x, cam.z - this.z) < 1500; }
}
