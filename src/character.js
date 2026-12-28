/** The person the player sees: one skinned mesh from body.js, moved by a small procedural animator. */
import * as THREE from 'three';
import { gait, turns, overlay, spread, local, stride, BONES, STAND, N } from './rig.js';
import { shape, SIZES } from './body.js';
import { cleanLook } from './looks.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (t) => t * t * (3 - 2 * t);

/** Cloth, skin and hair in one material: every corner says what it is made of, and the weave is worked out per pixel. */
const WEAVE = /* glsl */`varying vec3 vKind;
float hash_(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float blur_(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash_(i),hash_(i+vec2(1,0)),f.x),mix(hash_(i+vec2(0,1)),hash_(i+1.),f.x),f.y);}
float is_(float k){return step(abs(vKind.x-k),.5);}
float seen_(float size){return clamp(1.6-1.6*max(fwidth(vKind.y),fwidth(vKind.z))/size,0.,1.);}`;
function cloth(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aKind; varying vec3 vKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${WEAVE}`).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 q_=vKind.yz;float soft_=blur_(q_*vec2(26.,14.));
      if(is_(2.)>.5){vec2 c_=fract(q_/.075);float a_=step(c_.x,.42),b_=step(c_.y,.42),l_=max(step(abs(c_.x-.71),.035),step(abs(c_.y-.71),.035));diffuseColor.rgb*=mix(1.12,.3,(a_+b_)*.5);diffuseColor.rgb+=l_*vec3(.32,.28,.2);}
      else if(is_(4.)>.5)diffuseColor.rgb*=.82+.3*soft_+.16*(blur_(q_*vec2(900.,300.))-.5)*seen_(.002);
      else if(is_(3.)>.5)diffuseColor.rgb*=1.-.22*smoothstep(.2,1.,abs(fract(q_.x/.0075)*2.-1.))*seen_(.006);
      else if(is_(8.)>.5)diffuseColor.rgb*=.9+.2*(blur_(q_*700.)-.5)*seen_(.002)+.08*soft_;
      else if(is_(7.)>.5)diffuseColor.rgb*=.72+.4*blur_(vec2(q_.x*330.,q_.y*13.))+.2*blur_(vec2(q_.x*90.,q_.y*6.));
      else if(is_(11.)>.5)diffuseColor.rgb*=.62+.5*blur_(q_*150.)+.25*blur_(q_*420.)*seen_(.004);
      else if(is_(1.)>.5)diffuseColor.rgb*=.95+.08*soft_;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=is_(0.)>.5?.58:is_(5.)>.5?.46:is_(6.)>.5?.4:is_(7.)>.5?.5:is_(9.)>.5?.24:is_(10.)>.5?.66:.92;')
      // soft folds in cloth, and ribs in knitwear
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {float h_=0.;if(vKind.x>.5&&vKind.x<8.5&&is_(6.)<.5&&is_(7.)<.5){vec2 f_=vec2(q_.x*17.+q_.y*9.,q_.y*21.-q_.x*6.);h_=(blur_(f_)+.45*blur_(f_*2.3+7.))*mix(.0032,.0055,is_(5.));if(is_(3.)>.5)h_+=.0007*cos(q_.x*837.76)*seen_(.006);}else if(is_(11.)>.5)h_=.006*blur_(q_*150.)*seen_(.008);else if(is_(7.)>.5)h_=.0022*blur_(vec2(q_.x*330.,q_.y*13.))*seen_(.004);
      vec3 px_=dFdx(-vViewPosition),py_=dFdy(-vViewPosition),r1_=cross(py_,normal),r2_=cross(normal,px_);float d_=dot(px_,r1_);vec3 g_=sign(d_)*(dFdx(h_)*r1_+dFdy(h_)*r2_);normal=normalize(abs(d_)*normal-g_);}`);
  }; m.customProgramCacheKey = () => 'cloth'; return m;
}
/** A click only needs to know that somebody stands there, so a box is tested and not thousands of triangles. */
const BOX = new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.25), new THREE.Vector3(0.3, 1.78, 0.25)), _ray = new THREE.Ray(), _inv = new THREE.Matrix4(), _p = new THREE.Vector3();
function touched(ray, hits) { _ray.copy(ray.ray).applyMatrix4(_inv.copy(this.matrixWorld).invert()); if (!_ray.intersectBox(BOX, _p)) return; _p.applyMatrix4(this.matrixWorld); const distance = ray.ray.origin.distanceTo(_p); if (distance >= ray.near && distance <= ray.far) hits.push({ distance, point: _p.clone(), object: this }); }

export class Character {
  constructor(look) {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.mat = cloth(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); this.phase = 0; this.t = 0; this.run = 0; this.move = 0; this.airT = 0; this.crouch = 0; this.sit = 0; this.rest = 1; this.push = 0; this.bank = 0; this.was = null; this.P = new Float32Array(N); this.q = new Float32Array(52);
    this.joints = BONES.map(() => new THREE.Bone()); BONES.forEach(([p, x, y, z], i) => { const b = this.joints[i]; b.position.set(x, p < 0 ? STAND : y, z); (p < 0 ? this.root : this.joints[p]).add(b); }); [this.hips, this.chest, this.head] = this.joints; this.root.updateMatrixWorld(true);
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.raycast = touched; this.root.add(this.mesh); this.mesh.bind(new THREE.Skeleton(this.joints)); this.dress(look);
  }
  /** Where things are held or worn: hands and shins that move with the body. k: 1 on the left, -1 on the right. */
  get arms() { return (this.arms_ ||= [[1, 3], [-1, 5]].map(([k, i]) => { const hand = new THREE.Group(); hand.position.y = -0.235; this.joints[i + 1].add(hand); return { k, up: this.joints[i], low: this.joints[i + 1], hand }; })); }
  get legs() { return (this.legs_ ||= [7, 10].map((i) => ({ up: this.joints[i], low: this.joints[i + 1], foot: this.joints[i + 2] }))); }
  /** Puts on a look from looks.js. look.suit: colours by part that are not among the choices, as for clothes from a jail. */
  dress(look) { const L = { ...cleanLook(look), suit: look?.suit }, [w, h] = SIZES[L.height]; this.mesh.geometry.dispose(); this.mesh.geometry = shape(L); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); this.tall = h; this.root.scale.set(w, h, w); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.mat.dispose(); }
  setEnv(tex) { this.mat.envMap = tex; this.mat.envMapIntensity = 0.5; this.mat.needsUpdate = true; }
  /** a: { speed, air, landed, sit 0..1, low: height of the hips when seated, reach 0..1, grade, over(P): a last change to the pose, act: { name, t, side } a clip from rig.js laid over walking } */
  pose(dt, a) {
    this.t += dt; const k = (r) => 1 - Math.exp(-dt * r), sp = a.speed / this.tall; this.move += (clamp(sp / 1.4, 0, 1) - this.move) * k(12); this.run += (clamp((sp - 1.6) / 3.4, 0, 1) - this.run) * k(8); this.airT += ((a.air ? 1 : 0) - this.airT) * k(14); this.crouch = Math.max(this.crouch - dt * 3.2, a.landed ? clamp(a.landed / 9, 0, 0.6) : 0); this.sit += ((a.sit || 0) - this.sit) * k(16);
    // leaning into a start, back from a stop, and into a turn; shifting weight every now and then when waiting
    const h = this.root.rotation.y, w = this.was || { sp, h }, on = dt > 1e-4 && dt < 0.1; this.push += ((on ? clamp((sp - w.sp) / dt, -9, 9) : 0) * 0.022 - this.push) * k(7); this.bank += ((on ? clamp(wrap(h - w.h) / dt, -4, 4) * sp : 0) * 0.012 - this.bank) * k(7); this.was = { sp, h }; const c = (this.t / 7.3) % 2, side = c < 0.12 ? smooth(c / 0.12) * 2 - 1 : c < 1 ? 1 : c < 1.12 ? 1 - smooth((c - 1) / 0.12) * 2 : -1; this.rest += (side - this.rest) * k(5);
    this.phase = (this.phase + (sp * dt) / stride(this.move, this.run)) % 1; const br = Math.sin(this.t * 1.7), P = gait(this.P, { phase: this.phase, M: this.move, R: this.run, A: this.airT, S: this.sit, crouch: this.crouch, grade: a.grade, reach: a.reach, br, t: this.t, low: a.low === undefined ? undefined : a.low / this.tall, rest: this.rest }); const up = (1 - this.airT) * (1 - this.sit); P[6] += this.push * up; P[9] -= this.push * 0.7 * up; P[8] += -this.bank * up; P[11] += this.bank * 0.6 * up; a.over?.(P);
    if (a.stance) overlay(P, a.stance.name, a.stance.t, a.stance.side || -1, this.move);
    if (a.act) overlay(P, a.act.name, a.act.t, a.act.side, this.move); this.chest.scale.set(1 + br * 0.004, 1, 1 + br * 0.012 * (1 - this.move)); this.set(turns(P, this.q), P);
  }
  /** Local turns of all joints, and where the hips are above the root. */
  set(q, hip) { this.joints.forEach((g, i) => g.quaternion.fromArray(q, i * 4)); this.hips.position.set(hip[0], hip[1], hip[2]); }
  /** Where every joint is right now, to start a fall from. */
  spread(root) { const q = new Float32Array(52); this.joints.forEach((g, i) => g.quaternion.toArray(q, i * 4)); return spread(q, this.hips.position.toArray(), root); }
  /** Joints given in the world, from a fall. */
  show(world) { this.root.position.set(world.p[0], world.p[1], world.p[2]); this.root.rotation.set(0, 0, 0); this.set(local(world.q, this.q), [0, 0, 0]); }
}
