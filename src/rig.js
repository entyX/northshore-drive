/**
 * One skeleton for everybody: the joints of character.js and walkers.js, poses as plain numbers, short movement clips,
 * and the ragdoll that takes over when someone is knocked down. A pose is 28 numbers in the terms the walking animation uses,
 * so clips can be mixed with walking, mirrored for the other hand, and reached from any position a fall ends in.
 */
import * as THREE from 'three';
import { LAYER } from './rigid.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
/** [parent, x, y, z] of every joint: hips, chest, head, left upper and lower arm, right arm, left thigh, shin and foot, right leg. */
export const BONES = [[-1, 0, 0, 0], [0, 0, 0.07, 0], [1, 0, 0.452, -0.006], [1, 0.154, 0.372, -0.008], [3, 0, -0.275, 0], [1, -0.154, 0.372, -0.008], [5, 0, -0.275, 0], [0, 0.088, 0, 0], [7, 0, -0.43, 0], [8, 0, -0.41, 0], [0, -0.088, 0, 0], [10, 0, -0.43, 0], [11, 0, -0.41, 0]];
export const STAND = 0.915, N = 28;
// where each part of a pose is kept: hip position, turns of hips, chest and head, then flex, out, twist and elbow of each arm, flex, out, knee and foot of each leg
const AT = { p: 0, hips: 3, chest: 6, head: 9, aL: 12, aR: 16, lL: 20, lR: 24 }, LEN = { p: 3, hips: 3, chest: 3, head: 3, aL: 4, aR: 4, lL: 4, lR: 4 };
export const REST = Float32Array.from([0, STAND, 0, 0, 0, 0, 0.03, 0, 0, 0, 0, 0, 0, 0.075, 0, 0.16, 0, 0.075, 0, 0.16, 0.03, 0.025, 0.08, 0, 0.03, 0.025, 0.08, 0]);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

/** The 13 local turns of a pose as quaternions, four numbers each. */
export function turns(P, out = new Float32Array(52)) {
  const put = (i, x, y, z) => { _q.setFromEuler(_e.set(x, y, z)); out[i * 4] = _q.x; out[i * 4 + 1] = _q.y; out[i * 4 + 2] = _q.z; out[i * 4 + 3] = _q.w; };
  put(0, P[3], P[4], P[5]); put(1, P[6], P[7], P[8]); put(2, P[9], P[10], P[11]); for (const [k, a, b] of [[1, 12, 3], [-1, 16, 5]]) { put(b, -P[a], P[a + 2] * k, k * P[a + 1]); put(b + 1, -P[a + 3], 0, -k * 0.05); } for (const [k, a, b] of [[1, 20, 7], [-1, 24, 10]]) { put(b, -P[a], 0, k * P[a + 1]); put(b + 1, P[a + 2], 0, 0); put(b + 2, P[a + 3], 0, 0); } return out;
}
/** Metres covered in one whole cycle, two steps. Slow walking takes shorter steps, not slower ones. */
export const stride = (M, R) => mix(1.3, 2.75, R) * Math.max(0.3, M);
const THIGH = 0.43, SHIN = 0.41, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/**
 * Where one ankle is in its cycle: u 0 is the heel touching down. While the foot is on the ground it moves back exactly as fast as the body
 * moves on, rolling from heel to ball, so it never slides. Gives [ahead of the hip, above the ground, toes down].
 */
export function footAt(u, R, out = [0, 0, 0]) {
  const D = mix(0.62, 0.3, R), S = mix(1.3, 2.75, R), front = mix(0.45, 0.32, R), T0 = mix(0.3, 0.05, R), T1 = mix(0.85, 1, R); let z, y, T;
  const plant = (g, a) => { const s = Math.sin(a), c = Math.cos(a), h = a < 0 ? 0.05 : -0.13; z = (a < 0 ? g - 0.18 : g) + h * c + 0.075 * s; y = 0.075 * c - h * s; };
  if (u < D) { const s = u / D; T = T1 * smooth(0.5, 1, s) - T0 * (1 - smooth(0, 0.16, s)); plant(front - S * u, T); }
  else {
    const w = (u - D) / (1 - D), m = -0.4 * S * (1 - D), w2 = w * w, w3 = w2 * w; plant(front - S * D, T1); const z1 = z, y1 = y; plant(front, -T0); const e = 3 * w2 - 2 * w3;
    z = (1 - e) * z1 + e * z + (2 * w3 - 3 * w2 + w) * m; y = y1 + (y - y1) * e + mix(0.035, 0.3, R) * Math.sin(Math.PI * w ** 0.8); T = T1 * (1 - smooth(0, mix(0.55, 0.9, R), w)) - T0 * smooth(0.5, 1, w);
  } out[0] = z; out[1] = y; out[2] = T; return out;
}
const _foot = [0, 0, 0];
/**
 * Walking, running, jumping and sitting as a pose, the same gait for the player and, in walkers.js, for the crowd. The feet are placed first and
 * the hips and knees follow from them.
 * g: { phase, M walking 0..1, R running, A in the air, S seated, crouch, grade, reach, br breathing -1..1, t clock, low seat height, rest: weight on the left leg -1..1 }
 */
export function gait(P, g) {
  const { M = 0, R = 0, A = 0, S = 0, crouch = 0, br = 0, t = 0, rest = 0 } = g, p = g.phase * Math.PI * 2, s0 = Math.sin(p), c0 = Math.cos(p), wait = (1 - M) * (1 - A) * (1 - S) * (1 - Math.min(1, crouch * 3)) * rest; P.fill(0);
  const c = crouch * (1 - S), H = mix(0.911, mix(0.888 + 0.017 * Math.cos(2 * p - 0.75), 0.835 + 0.035 * Math.cos(2 * p - 1.76), R), M) - c * 0.36; P[5] = -c0 * mix(0.045, 0.03, R) * M + wait * 0.045;
  for (const [k, o] of [[1, AT.lL], [-1, AT.lR]]) {
    const u = (((g.phase - (k > 0 ? 0.25 : 0.75)) % 1) + 1) % 1, idle = Math.max(0, -k * wait), f = footAt(u, R, _foot), z = f[0] * M + idle * 0.07 + (k > 0 ? 0.015 : -0.015) * (1 - M) - c * 0.02, T = f[2] * M, y = mix(0.075, f[1], M) - H - k * 0.088 * P[5], d = Math.min(0.8385, Math.max(0.3, Math.hypot(z, y)));
    let knee = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1)), hip = Math.atan2(z, -y) + Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1)), foot = clamp(T + hip - knee, -0.65, 0.75);
    hip = mix(mix(hip, k > 0 ? 0.75 : 0.1, A), 1.45, S); knee = mix(mix(knee, k > 0 ? 1.15 : 0.6, A), 1.35, S); foot = mix(foot, 0.35, A) * (1 - S);
    P[o] = hip; P[o + 1] = mix(0.012, -0.035, M) * (1 - A) * (1 - S) + 0.04 * (A + S) - k * P[5]; P[o + 2] = knee; P[o + 3] = foot;
  }
  P[0] = -c0 * 0.016 * M * (1 - R) + wait * 0.03; P[1] = mix(mix(H, STAND, A), g.low ?? 0.42, S); P[4] = s0 * mix(-0.1, -0.13, R) * M;
  const lean = mix(0.03, 0.2, R) * M + c * 0.65 + A * 0.1 - S * 0.18 + clamp(g.grade || 0, -0.4, 0.4) * 0.35 * M, twist = s0 * mix(0.2, 0.32, R) * M; P[6] = lean + br * 0.008 + Math.cos(2 * p) * 0.012 * M; P[7] = twist; P[8] = -P[5] * 0.85; P[9] = -lean * 0.8 + br * 0.006 - Math.cos(2 * p) * 0.01 * M; P[10] = -(twist + P[4]) * 0.85 + Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1) * 0.3 * (1 - M); P[11] = -(P[5] + P[8]) * 0.8;
  for (const [k, o] of [[1, AT.aL], [-1, AT.aR]]) {
    const s = k > 0 ? -s0 : s0, late = k > 0 ? -Math.sin(p - 0.55) : Math.sin(p - 0.55), sway = Math.sin(t * 0.9 + k) * (1 - M); let sh = mix(s * 0.4 - 0.05, s * 0.66 - 0.12, R) * M + (0.03 + sway * 0.015) * (1 - M), el = mix(0.2 + sway * 0.025, mix(0.3 + Math.max(0, late) * 0.34, 1.5 + late * 0.22, R), M), out = mix(0.06, mix(0.075, 0.13, R), M), turn = mix(-0.3, mix(-0.22, -0.5, R), M);
    sh = mix(sh, 0.35, A); out = mix(out, 0.5, A); el = mix(el, 0.6, A); turn *= 1 - A; sh = mix(sh, 0.75, S); el = mix(el, 0.75, S); if (g.reach && k > 0) { sh = mix(sh, 0.95, g.reach); el = mix(el, 0.35, g.reach); turn *= 1 - g.reach; } P[o] = sh; P[o + 1] = out + br * 0.006; P[o + 2] = turn; P[o + 3] = el;
  } return P;
}
/** World place and turn of every joint. root: { x, y, z, h }; hip: where the hips are above it. */
export function spread(q, hip, root, out = { p: new Float32Array(39), q: new Float32Array(52) }) {
  const s = Math.sin(root.h), c = Math.cos(root.h), R = _spread; R[0].q.set(0, Math.sin(root.h / 2), 0, Math.cos(root.h / 2)); R[0].p.set(root.x + c * hip[0] + s * hip[2], root.y + hip[1], root.z - s * hip[0] + c * hip[2]);
  for (let i = 0; i < 13; i++) { const [a, x, y, z] = BONES[i], B = R[i + 1], A = R[a + 1]; if (a < 0) B.p.copy(R[0].p); else B.p.set(x, y, z).applyQuaternion(A.q).add(A.p); _q.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); B.q.copy(A.q).multiply(_q); B.p.toArray(out.p, i * 3); B.q.toArray(out.q, i * 4); } return out;
}
/** World turns back to turns relative to the joint before. */
export function local(w, out = new Float32Array(52)) { for (let i = 0; i < 13; i++) { const a = BONES[i][0]; _q.fromArray(w, i * 4); if (a >= 0) _q.premultiply(_p.fromArray(w, a * 4).invert()); _q.toArray(out, i * 4); } return out; }
const _p = new THREE.Quaternion();
const _spread = Array.from({ length: 14 }, () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));

// ------------------------------------------------------------ clips
const frame = (t, o) => [t, o];
/** A pose that is held: the same at both ends, for `stance` in people.js. */
const still = (o, legs) => ({ len: 1, legs, held: true, frames: [frame(0, o), frame(1, o)] });
/** For a right-hander. Each frame names only what differs from standing; `legs` says how much the clip owns the legs. */
export const CLIPS = {
  // a big loose swing: the whole body winds up, the hips lead, the arm is thrown and drags the shoulder after it
  haymaker: { len: 0.62, hit: 0.24, legs: 0.85, frames: [frame(0, {}), frame(0.13, { p: [-0.05, -0.09, -0.06], hips: [0.04, -0.5, 0.04], chest: [0.02, -0.72, 0.1], head: [0, 0.85, 0], aR: [-0.75, 0.95, 0.3, 1.35], aL: [0.75, 0.25, 0, 1.5], lL: [0.35, 0.06, 0.35, 0], lR: [-0.12, 0.12, 0.45, 0.1] }), frame(0.24, { p: [0.03, -0.1, 0.24], hips: [0.1, 0.5, -0.03], chest: [0.3, 0.72, -0.12], head: [-0.2, -0.75, 0], aR: [1.62, 0.12, 0, 0.08], aL: [-0.45, 0.75, 0, 0.9], lL: [0.62, 0.05, 0.7, 0], lR: [-0.5, 0.05, 0.28, 0.5] }), frame(0.36, { p: [0.06, -0.13, 0.3], hips: [0.16, 0.78, -0.08], chest: [0.42, 0.95, -0.2], head: [-0.25, -0.95, 0.1], aR: [1.25, -0.72, 0, 0.55], aL: [-0.7, 0.6, 0, 0.6], lL: [0.68, 0.05, 0.85, 0], lR: [-0.55, 0.05, 0.4, 0.6] }), frame(0.62, {})] },
  hook: { len: 0.56, hit: 0.21, legs: 0.8, frames: [frame(0, {}), frame(0.11, { p: [-0.03, -0.1, 0], hips: [0.05, -0.35, 0.08], chest: [0.14, -0.6, 0.2], head: [0, 0.6, 0], aR: [0.35, 1.15, 0.5, 1.65], aL: [0.9, 0.05, 0, 1.9], lL: [0.4, 0.08, 0.5, 0], lR: [0.05, 0.1, 0.5, 0] }), frame(0.21, { p: [0.04, -0.06, 0.18], hips: [0.06, 0.55, -0.05], chest: [0.12, 0.75, -0.1], head: [-0.1, -0.8, 0], aR: [1.45, 0.55, 0.3, 0.95], aL: [0.5, 0.2, 0, 1.7], lL: [0.45, 0.05, 0.5, 0], lR: [-0.4, 0.05, 0.3, 0.45] }), frame(0.31, { p: [0.07, -0.08, 0.2], hips: [0.08, 0.85, -0.1], chest: [0.18, 1.1, -0.22], head: [-0.1, -0.9, 0.1], aR: [1.3, -0.7, 0.2, 1.15], aL: [0.1, 0.5, 0, 1.2], lL: [0.5, 0.05, 0.6, 0], lR: [-0.45, 0.05, 0.4, 0.5] }), frame(0.56, {})] },
  uppercut: { len: 0.7, hit: 0.27, legs: 0.95, frames: [frame(0, {}), frame(0.15, { p: [-0.04, -0.27, 0.02], hips: [0.2, -0.4, 0.05], chest: [0.42, -0.5, 0.2], head: [-0.4, 0.5, 0], aR: [-0.45, 0.2, 0, 1.0], aL: [0.9, 0.1, 0, 1.9], lL: [0.85, 0.08, 1.2, -0.1], lR: [0.4, 0.1, 1.15, 0.1] }), frame(0.27, { p: [0.03, 0.03, 0.2], hips: [-0.06, 0.45, -0.05], chest: [-0.16, 0.6, -0.15], head: [-0.12, -0.6, 0], aR: [2.25, -0.1, 0, 1.0], aL: [-0.2, 0.5, 0, 1.0], lL: [0.2, 0.04, 0.15, 0], lR: [-0.35, 0.04, 0.15, 0.7] }), frame(0.4, { p: [0.05, 0.02, 0.22], hips: [-0.08, 0.65, -0.08], chest: [-0.22, 0.75, -0.2], head: [-0.15, -0.7, 0], aR: [2.75, -0.25, 0, 0.75], aL: [-0.45, 0.6, 0, 0.7], lL: [0.15, 0.04, 0.1, 0], lR: [-0.4, 0.04, 0.2, 0.75] }), frame(0.7, {})] },
  kick: { len: 0.8, hit: 0.3, legs: 1, frames: [frame(0, {}), frame(0.16, { p: [0.05, -0.06, -0.05], hips: [-0.05, -0.1, 0], chest: [0.14, 0.15, 0], head: [0, 0, 0], aR: [0.5, 0.6, 0, 1.1], aL: [0.7, 0.5, 0, 1.3], lR: [1.75, 0.08, 2.0, 0.2], lL: [0.12, 0.05, 0.3, 0] }), frame(0.3, { p: [0.05, -0.05, 0.18], hips: [-0.42, 0.25, 0], chest: [-0.12, -0.1, 0], head: [0.35, 0, 0], aR: [-0.6, 0.8, 0, 0.5], aL: [0.4, 1.0, 0, 0.8], lR: [1.45, 0.02, 0.08, -0.25], lL: [-0.3, 0.04, 0.22, 0.3] }), frame(0.42, { p: [0.05, -0.06, 0.2], hips: [-0.3, 0.25, 0], chest: [0, 0, 0], head: [0.2, 0, 0], aR: [-0.3, 0.8, 0, 0.6], aL: [0.4, 0.9, 0, 0.9], lR: [1.4, 0.04, 0.6, -0.1], lL: [-0.2, 0.05, 0.25, 0.2] }), frame(0.8, {})] },
  roundhouse: { len: 0.86, hit: 0.34, legs: 1, frames: [frame(0, {}), frame(0.17, { p: [0.05, -0.07, 0], hips: [0, -0.55, 0.05], chest: [0.1, -0.35, 0.1], head: [0, 0.6, 0], aR: [0.9, 0.4, 0, 1.4], aL: [0.7, 0.5, 0, 1.3], lR: [0.4, 0.75, 1.7, 0.4], lL: [0.12, 0.05, 0.35, 0] }), frame(0.34, { p: [0.1, -0.04, 0.12], hips: [-0.1, 0.95, 0.5], chest: [0.05, 0.1, -0.4], head: [0, -0.7, 0], aR: [-0.6, 1.0, 0, 0.4], aL: [0.9, 0.7, 0, 1.4], lR: [1.35, 0.55, 0.12, 0.5], lL: [0, 0.03, 0.2, 0] }), frame(0.5, { p: [0.1, -0.08, 0.14], hips: [0, 1.4, 0.3], chest: [0.1, 0.2, -0.2], head: [0, -0.9, 0], aR: [-0.3, 0.9, 0, 0.6], aL: [0.6, 0.7, 0, 1.2], lR: [1.1, 0.1, 0.9, 0.3], lL: [0, 0.05, 0.3, 0] }), frame(0.86, {})] },
  dropkick: { len: 0.75, hit: 0.3, legs: 1, frames: [frame(0, {}), frame(0.14, { p: [0, 0.05, 0.05], hips: [-0.35, 0, 0], chest: [0.4, 0, 0], aR: [0.8, 0.9, 0, 0.9], aL: [0.8, 0.9, 0, 0.9], lR: [1.9, 0.06, 2.0, 0.2], lL: [1.9, 0.06, 2.0, 0.2] }), frame(0.3, { p: [0, 0.12, 0.2], hips: [-1.25, 0, 0], chest: [0.15, 0, 0], head: [0.6, 0, 0], aR: [0.3, 1.4, 0, 0.3], aL: [0.3, 1.4, 0, 0.3], lR: [0.5, 0.05, 0.05, -0.3], lL: [0.55, 0.05, 0.05, -0.3] }), frame(0.75, { p: [0, -0.3, 0.1], hips: [-1.4, 0, 0], chest: [0.2, 0, 0], head: [0.5, 0, 0], aR: [-0.3, 1.2, 0, 0.4], aL: [-0.3, 1.2, 0, 0.4], lR: [0.7, 0.1, 0.5, 0], lL: [0.5, 0.1, 0.3, 0] })] },
  shove: { len: 0.5, hit: 0.18, legs: 0.5, frames: [frame(0, {}), frame(0.1, { p: [0, -0.07, -0.05], chest: [0.05, 0, 0], aR: [0.7, 0.35, 0, 2.0], aL: [0.7, 0.35, 0, 2.0] }), frame(0.18, { p: [0, -0.09, 0.2], hips: [0.15, 0, 0], chest: [0.35, 0, 0], head: [-0.3, 0, 0], aR: [1.55, 0.1, 0, 0.12], aL: [1.55, 0.1, 0, 0.12], lL: [0.6, 0.04, 0.6, 0], lR: [-0.4, 0.04, 0.2, 0.4] }), frame(0.5, {})] },
  // both arms out and the whole body behind them
  tackle: { len: 0.8, hit: 0.2, legs: 0.7, frames: [frame(0, {}), frame(0.12, { p: [0, -0.16, 0], hips: [0.35, 0, 0], chest: [0.3, 0, 0], head: [-0.4, 0, 0], aR: [0.9, 0.5, 0, 1.0], aL: [0.9, 0.5, 0, 1.0], lL: [0.7, 0.06, 0.9, 0], lR: [-0.3, 0.06, 0.6, 0.2] }), frame(0.24, { p: [0, -0.24, 0.28], hips: [0.75, 0, 0], chest: [0.45, 0, 0], head: [-0.8, 0, 0], aR: [1.6, -0.1, 0, 0.5], aL: [1.6, -0.1, 0, 0.5], lL: [0.5, 0.06, 0.3, 0], lR: [-0.6, 0.06, 0.3, 0.4] }), frame(0.5, { p: [0, -0.2, 0.1], hips: [0.4, 0, 0], chest: [0.4, 0, 0], head: [-0.4, 0, 0], aR: [1.0, 0.1, 0, 1.0], aL: [1.0, 0.1, 0, 1.0], lL: [0.7, 0.06, 0.8, 0], lR: [0.1, 0.06, 0.7, 0] }), frame(0.8, {})] },
  // struck but still standing
  flinch: { len: 0.55, legs: 0.7, frames: [frame(0, {}), frame(0.08, { p: [0.03, -0.05, -0.12], hips: [-0.12, 0.2, 0], chest: [-0.3, 0.5, 0.15], head: [-0.25, 0.65, 0.3], aR: [0.4, 0.7, 0, 0.7], aL: [0.6, 0.6, 0, 0.9], lL: [0.35, 0.08, 0.5, 0], lR: [-0.35, 0.1, 0.35, 0.2] }), frame(0.3, { p: [0, -0.08, -0.08], hips: [0.05, 0.1, 0], chest: [0.25, 0.15, 0], head: [0.15, 0.2, 0.1], aR: [0.9, 0.2, 0, 1.6], aL: [0.6, 0.3, 0, 1.1], lL: [0.3, 0.06, 0.4, 0], lR: [-0.1, 0.08, 0.35, 0] }), frame(0.55, {})] },
  // back on their feet, from lying on the back or on the front; the first frame is where a fall is taken over
  riseBack: { len: 1.75, legs: 1, frames: [frame(0, { p: [0, 0.12 - STAND, 0], hips: [-1.5, 0, 0], chest: [0, 0, 0], aR: [0.2, 0.5, 0, 0.3], aL: [0.2, 0.5, 0, 0.3], lL: [0.15, 0.12, 0.3, 0], lR: [0.1, 0.12, 0.2, 0] }), frame(0.5, { p: [0, 0.15 - STAND, 0.02], hips: [-0.75, 0.15, 0.1], chest: [0.55, 0.2, 0], head: [0.2, 0, 0], aR: [-0.75, 0.55, 0, 0.25], aL: [0.7, 0.3, 0, 0.8], lL: [0.95, 0.15, 1.55, 0], lR: [0.6, 0.15, 1.0, 0] }), frame(0.95, { p: [0.05, 0.36 - STAND, 0.22], hips: [0.25, 0.35, 0.1], chest: [0.5, 0.15, 0], head: [-0.4, -0.2, 0], aR: [-0.2, 0.45, 0, 0.35], aL: [1.1, 0.15, 0, 0.6], lL: [1.75, 0.15, 2.05, 0], lR: [0.9, 0.2, 2.2, 0.7] }), frame(1.35, { p: [0, 0.68 - STAND, 0.15], hips: [0.3, 0.15, 0], chest: [0.45, 0, 0], head: [-0.35, 0, 0], aR: [0.3, 0.2, 0, 0.5], aL: [0.7, 0.1, 0, 0.5], lL: [1.15, 0.08, 1.25, 0], lR: [0.45, 0.1, 1.05, 0.2] }), frame(1.75, {})] },
  riseFront: { len: 1.7, legs: 1, frames: [frame(0, { p: [0, 0.12 - STAND, 0], hips: [1.5, 0, 0], chest: [0, 0, 0], head: [-0.3, 0.4, 0], aR: [2.2, 0.5, 0, 0.9], aL: [2.0, 0.5, 0, 0.9], lL: [0, 0.12, 0.1, 0.7], lR: [0, 0.12, 0.2, 0.7] }), frame(0.42, { p: [0, 0.3 - STAND, -0.05], hips: [1.2, 0, 0], chest: [0.05, 0, 0], head: [-0.6, 0, 0], aR: [1.3, 0.25, 0, 0.35], aL: [1.3, 0.25, 0, 0.35], lL: [0.4, 0.08, 0.9, 0.7], lR: [0.2, 0.08, 0.5, 0.7] }), frame(0.85, { p: [0, 0.48 - STAND, -0.02], hips: [0.75, 0.1, 0], chest: [0.35, 0, 0], head: [-0.7, 0, 0], aR: [1.2, 0.15, 0, 0.2], aL: [0.9, 0.15, 0, 0.4], lL: [1.95, 0.1, 1.9, 0], lR: [0.55, 0.1, 1.95, 0.8] }), frame(1.3, { p: [0, 0.7 - STAND, 0.08], hips: [0.35, 0, 0], chest: [0.4, 0, 0], head: [-0.4, 0, 0], aR: [0.4, 0.15, 0, 0.4], aL: [0.9, 0.1, 0, 0.7], lL: [1.1, 0.06, 1.2, 0], lR: [0.4, 0.08, 0.95, 0.2] }), frame(1.7, {})] },
  cower: { len: 1.4, legs: 0.6, frames: [frame(0, {}), frame(0.18, { p: [0, -0.16, -0.06], chest: [0.5, 0.2, 0], head: [0.3, 0.2, 0], aR: [2.0, 0.1, 0, 2.1], aL: [1.9, 0.1, 0, 2.2], lL: [0.55, 0.06, 0.85, 0], lR: [0.35, 0.06, 0.85, 0] }), frame(1.1, { p: [0, -0.14, -0.05], chest: [0.45, 0.1, 0], head: [0.2, 0, 0], aR: [1.95, 0.1, 0, 2.1], aL: [1.85, 0.1, 0, 2.2], lL: [0.5, 0.06, 0.8, 0], lR: [0.3, 0.06, 0.8, 0] }), frame(1.4, {})] },
  // football: the throw, the catch, and what the hands and legs do between plays
  throw: { len: 0.75, hit: 0.3, legs: 0.7, frames: [frame(0, {}), frame(0.16, { p: [-0.02, -0.05, -0.08], hips: [0, -0.7, 0], chest: [-0.08, -0.5, 0.05], head: [0, 1.0, 0], aR: [1.55, 1.1, 0.4, 1.9], aL: [1.35, 0.3, 0, 0.5], lL: [0.35, 0.08, 0.3, 0], lR: [-0.25, 0.08, 0.4, 0.2] }), frame(0.3, { p: [0.02, -0.06, 0.14], hips: [0.08, 0.35, 0], chest: [0.2, 0.5, -0.12], head: [-0.15, -0.5, 0], aR: [2.6, 0.15, 0, 0.35], aL: [0.1, 0.45, 0, 1.5], lL: [0.5, 0.05, 0.5, 0], lR: [-0.45, 0.05, 0.3, 0.5] }), frame(0.45, { p: [0.03, -0.08, 0.18], hips: [0.12, 0.55, 0], chest: [0.4, 0.6, -0.15], head: [-0.35, -0.7, 0], aR: [0.9, -0.5, 0, 0.3], aL: [-0.3, 0.4, 0, 1.0], lL: [0.55, 0.05, 0.6, 0], lR: [-0.5, 0.05, 0.4, 0.5] }), frame(0.75, {})] },
  catch: { len: 0.75, hit: 0.3, legs: 0, frames: [frame(0, {}), frame(0.22, { chest: [-0.05, 0, 0], head: [-0.35, 0, 0], aR: [2.05, 0.05, 0.2, 0.45], aL: [2.05, 0.05, 0.2, 0.45] }), frame(0.36, { chest: [0.15, 0, 0], head: [0.1, 0, 0], aR: [1.3, -0.15, 0.3, 1.3], aL: [1.3, -0.15, 0.3, 1.3] }), frame(0.75, { chest: [0.15, 0, 0], aR: [0.35, 0.12, 0.2, 1.85] })] },
  // forearms up in front of the face
  guard: still({ p: [0, -0.1, 0], hips: [0.08, -0.25, 0], chest: [0.28, 0.1, 0], head: [0.05, 0.15, 0], aR: [1.0, 0.02, 0.62, 2.1], aL: [1.18, 0.02, 0.62, 1.95], lL: [0.45, 0.1, 0.6, 0], lR: [-0.05, 0.12, 0.5, 0.15] }, 0.8),
  tuck: still({ aR: [0.35, 0.14, 0.2, 1.85] }, 0), ready: still({ p: [0, -0.2, 0], hips: [0.25, 0, 0], chest: [0.35, 0, 0], head: [-0.5, 0, 0], aL: [0.7, 0.15, 0, 0.9], aR: [0.7, 0.15, 0, 0.9], lL: [0.85, 0.12, 1.15, 0.05], lR: [0.55, 0.12, 1.05, 0.25] }, 0.95),
  line: still({ p: [0, -0.4, 0], hips: [0.85, 0, 0], chest: [0.35, 0, 0], head: [-0.95, 0, 0], aL: [0.6, 0.1, 0, 1.3], aR: [1.3, 0.02, 0, 0.05], lL: [1.75, 0.14, 1.75, 0.02], lR: [1.2, 0.14, 1.7, 0.45] }, 0.95), hands: still({ hips: [0.3, 0, 0], chest: [0.4, 0, 0], head: [-0.3, 0, 0], p: [0, -0.08, -0.05], aL: [0.75, 0.16, 0.2, 0.3], aR: [0.75, 0.16, 0.2, 0.3], lL: [0.5, 0.1, 0.5, 0], lR: [0.5, 0.1, 0.5, 0] }, 0.95),
  up: still({ aL: [3.0, 0.1, 0, 0.06], aR: [3.0, 0.1, 0, 0.06], head: [-0.1, 0, 0] }, 0), cheer: { len: 1, legs: 0.3, frames: [frame(0, { aL: [2.7, 0.25, 0, 0.3], aR: [2.4, 0.3, 0, 0.7] }), frame(0.35, { p: [0, -0.06, 0], aL: [2.3, 0.3, 0, 0.9], aR: [2.95, 0.15, 0, 0.1] }), frame(0.65, { aL: [3.0, 0.15, 0, 0.1], aR: [2.3, 0.35, 0, 0.9] }), frame(1, { aL: [2.7, 0.25, 0, 0.3], aR: [2.4, 0.3, 0, 0.7] })] },
  // eating, and the things a salesman does with his hands
  carry: still({ aR: [0.55, 0.1, 0.25, 1.35] }, 0), eat: { len: 1.15, hit: 0.45, legs: 0, frames: [frame(0, { aR: [0.55, 0.1, 0.25, 1.35] }), frame(0.4, { head: [0.18, 0, 0], aR: [1.0, 0.05, 0.75, 2.15] }), frame(0.75, { head: [0.12, 0, 0], aR: [0.95, 0.05, 0.7, 2.1] }), frame(1.15, { aR: [0.55, 0.1, 0.25, 1.35] })] },
  loom: still({ p: [0, -0.02, 0.1], hips: [0.1, 0, 0], chest: [0.3, 0, 0], head: [-0.38, 0, 0.2], aL: [0.62, -0.1, 0.5, 1.85], aR: [0.62, -0.1, 0.5, 1.85] }, 0.4), beg: still({ p: [0, -0.43, 0], hips: [0.05, 0, 0], chest: [0.12, 0, 0], head: [-0.45, 0, 0], aL: [1.15, -0.12, 0.45, 1.25], aR: [1.15, -0.12, 0.45, 1.25], lL: [1.5, 0.05, 1.6, 0.1], lR: [-0.05, 0.08, 1.5, 0.75] }, 1), block: still({ p: [0, -0.08, 0], chest: [0.05, 0, 0], aL: [0.15, 1.5, 0, 0.08], aR: [0.15, 1.5, 0, 0.08], lL: [0.25, 0.22, 0.35, 0], lR: [0.25, 0.22, 0.35, 0] }, 1),
  point: still({ chest: [0.1, 0.25, 0], head: [0, -0.2, 0], aR: [1.5, 0.03, 0, 0.04], aL: [0.1, 0.4, 0, 1.6] }, 0.2), wave: { len: 0.9, legs: 0, frames: [frame(0, { aR: [2.75, 0.35, 0, 0.25] }), frame(0.3, { aR: [2.75, 0.05, 0, 0.7] }), frame(0.6, { aR: [2.75, 0.5, 0, 0.1] }), frame(0.9, { aR: [2.75, 0.35, 0, 0.25] })] },
  phone: still({ chest: [0.05, 0, 0], head: [0.1, -0.12, -0.12], aR: [0.75, 0.35, 0.7, 2.45] }, 0),
  sulk: still({ p: [0, -0.62, -0.05], hips: [0.1, 0, 0], chest: [0.45, 0, 0], head: [0.4, 0, 0], aL: [1.15, 0.05, 0.2, 0.9], aR: [1.15, 0.05, 0.2, 0.9], lL: [2.25, 0.08, 2.35, 0.1], lR: [2.25, 0.08, 2.35, 0.1] }, 1),
};
for (const c of Object.values(CLIPS)) c.keys = c.frames.map(([t, o]) => { const P = REST.slice(); for (const k in o) for (let i = 0; i < LEN[k]; i++) P[AT[k] + i] = (k === 'p' ? REST[i] : 0) + o[k][i]; return [t, P]; });

/** A clip at time t, from the keys on both sides with a curve through them. `side` 1 swaps left and right. */
export function clip(name, t, side = -1, out = new Float32Array(N)) {
  const K = CLIPS[name].keys; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], u = clamp((t - b[0]) / (c[0] - b[0]), 0, 1), L = c[0] - b[0];
  for (let j = 0; j < N; j++) { const m0 = c[0] - a[0] > 0 && i ? ((c[1][j] - a[1][j]) / (c[0] - a[0])) * L : 0, m1 = d !== c ? ((d[1][j] - b[1][j]) / (d[0] - b[0])) * L : 0, u2 = u * u, u3 = u2 * u; out[j] = (2 * u3 - 3 * u2 + 1) * b[1][j] + (u3 - 2 * u2 + u) * m0 * 0.7 + (3 * u2 - 2 * u3) * c[1][j] + (u3 - u2) * m1 * 0.7; }
  return side > 0 ? mirror(out) : out;
}
export function mirror(P) { P[0] = -P[0]; for (const i of [4, 5, 7, 8, 10, 11]) P[i] = -P[i]; for (let i = 0; i < 4; i++) { let t = P[12 + i]; P[12 + i] = P[16 + i]; P[16 + i] = t; t = P[20 + i]; P[20 + i] = P[24 + i]; P[24 + i] = t; } return P; }
/** Lays a clip over a walking pose. It fades in and out quickly, and leaves the legs to walking as far as they are needed for it. */
export function overlay(P, name, t, side, move = 0) {
  const c = CLIPS[name], k = clamp(Math.min(t / 0.06, (c.len - t) / 0.16), 0, 1), w = ease(k), legs = w * (c.legs >= 1 ? 1 : c.legs * (1 - move * 0.85)), Q = clip(name, t, side, _over); for (let i = 0; i < N; i++) P[i] = mix(P[i], Q[i], i < 3 ? legs : i >= 20 ? legs : w); return P;
}
const _over = new Float32Array(N);

// ------------------------------------------------------------ falling
/** The bodies of a ragdoll: joint it follows, mass, and its shape in that joint's space. Feet belong to the shins. */
const PARTS = [
  { bone: 0, kg: 11, make: (R) => [R.box(0.15, 0.1, 0.1, 0.04), 0, 0, 0] }, { bone: 1, kg: 22, make: (R) => [R.box(0.165, 0.19, 0.105, 0.05), 0, 0.22, 0] }, { bone: 2, kg: 5, make: (R) => [R.ball(0.115), 0, 0.14, 0.01] },
  ...[3, 5].flatMap((b) => [{ bone: b, kg: 2.4, make: (R) => [R.capsule(0.1, 0.05), 0, -0.13, 0] }, { bone: b + 1, kg: 1.9, make: (R) => [R.capsule(0.14, 0.042), 0, -0.18, 0] }]),
  ...[7, 10].flatMap((b) => [{ bone: b, kg: 8.5, make: (R) => [R.capsule(0.14, 0.075), 0, -0.21, 0] }, { bone: b + 1, kg: 5, make: (R) => [R.capsule(0.16, 0.055), 0, -0.2, 0], foot: true }]),
];
// how each part hangs from the one before; `mid` is the turn in the middle of its range. Neck, waist, shoulders and hips swing and twist, elbows and knees only fold
const JOINTS = [[0, 1, 'swing', { axis: [0, 1, 0], wide: 0.42, deep: 0.55, twist: 0.45, drag: 9 }], [1, 2, 'swing', { axis: [0, 1, 0], wide: 0.5, deep: 0.6, twist: 0.8, drag: 2.5 }], [1, 3, 'swing', { mid: [-0.75, 0, 0.7], limb: [0, -1, 0], wide: 1.4, deep: 1.45, twist: 0.9, drag: 1.6 }], [3, 4, 'fold', { from: -2.4, to: 0.02, drag: 0.8 }], [1, 5, 'swing', { mid: [-0.75, 0, -0.7], limb: [0, -1, 0], wide: 1.4, deep: 1.45, twist: 0.9, drag: 1.6 }], [5, 6, 'fold', { from: -2.4, to: 0.02, drag: 0.8 }], [0, 7, 'swing', { mid: [-0.55, 0, 0.12], limb: [0, -1, 0], wide: 0.5, deep: 1.05, twist: 0.4, drag: 4 }], [7, 8, 'fold', { from: -0.02, to: 2.4, drag: 2 }], [0, 10, 'swing', { mid: [-0.55, 0, -0.12], limb: [0, -1, 0], wide: 0.5, deep: 1.05, twist: 0.4, drag: 4 }], [10, 11, 'fold', { from: -0.02, to: 2.4, drag: 2 }]];
// how hard the muscles can hold each joint, in newton metres: enough to throw the arms out and tuck the head, never enough to stop a fall
const FORCE = { 1: 42, 2: 13, 3: 24, 4: 13, 5: 24, 6: 13, 7: 46, 8: 32, 10: 46, 11: 32 };
/** What people do without thinking while they fall, as poses. */
const say = (o) => { const P = REST.slice(); for (const k in o) for (let i = 0; i < LEN[k]; i++) P[AT[k] + i] = o[k][i]; return P; };
const REFLEX = {
  front: say({ chest: [-0.12, 0, 0], head: [-0.45, 0.25, 0], aL: [1.75, 0.35, 0, 0.55], aR: [1.55, 0.4, 0, 0.7], lL: [0.35, 0.12, 0.65, 0], lR: [0.1, 0.1, 0.35, 0] }), // hands out to meet the ground
  back: say({ chest: [0.4, 0, 0], head: [0.5, 0, 0], aL: [-0.65, 0.75, 0, 0.35], aR: [-0.6, 0.8, 0, 0.45], lL: [0.85, 0.12, 0.7, 0], lR: [0.6, 0.15, 0.95, 0] }), // chin in, arms behind
  roll: say({ chest: [0.45, 0, 0], head: [0.5, 0, 0], aL: [1.5, 0.2, 0, 2.1], aR: [1.6, 0.15, 0, 2.0], lL: [1.05, 0.08, 1.35, 0], lR: [0.8, 0.1, 1.1, 0] }), // tucked in, arms round the head
};
let groupId = 1;

export class Ragdoll {
  /** world: from spread(); v: the speed the body already had; owner: who it is, for whoever hears a contact; under: a car took the legs first. */
  constructor(R, world, v = [0, 0, 0], owner = null, under = false) {
    const J = R.J; this.R = R; this.parts = new Map(); this.joints = []; this.t = 0; this.quiet = 0; this.owner = owner; this.scale = owner?.tall || 1; this.motors = []; this.own = Math.random() * 6; this.P = new Float32Array(N); this.Q = new Float32Array(52);  R.apart ||= (() => { const f = new J.GroupFilterTable(PARTS.length); for (let a = 0; a < PARTS.length; a++) for (let b = a + 1; b < PARTS.length; b++) f.DisableCollision(a, b); f.AddRef(); return f; })(); const gid = groupId++;
    PARTS.forEach((d, i) => {
      const o = d.bone, [s, x, y, z] = d.make(R), shape = d.foot ? R.many([[s, x, y, z], [R.box(0.045, 0.035, 0.12, 0.02), 0, -0.45, 0.055]], 'shin') : R.moved(s, x, y, z, undefined, `part${i}`), group = new J.CollisionGroup(R.apart, gid, i), t = R.add({ shape, x: world.p[o * 3], y: world.p[o * 3 + 1], z: world.p[o * 3 + 2], q: [...world.q.subarray(o * 4, o * 4 + 4)], mass: d.kg, friction: 0.7, bounce: 0.05, drag: 0.05, spin: 0.35, sweep: true, layer: LAYER.loose, group, v, tag: { kind: 'body', who: owner, light: i !== 0, hear: true, part: o } }); J.destroy(group);
      const c = shape.GetCenterOfMass(); t.com = [c.GetX(), c.GetY(), c.GetZ()]; this.parts.set(o, t);
    });
    for (const [a, b, kind, o] of JOINTS) this.joint(a, b, kind, o);
    // nobody falls like a plank: the head goes first, the feet stay behind and one knee gives way
    if (world.p[1] - world.p[28] > 0.6) { const foot = world.p[28], top = world.p[7] - foot || 1; for (const [o, t] of this.parts) { const at = clamp((world.p[o * 3 + 1] - foot) / top, 0, 1), k = under ? 1.2 - 0.75 * at : 0.3 + 0.85 * at; R.push(t, [v[0] * k, v[1] * (under ? 1.25 - 0.4 * at : 1), v[2] * k]); } if (under) { const l = Math.hypot(v[0], v[2]) || 1, s = Math.min(16, l * 1.4) * (Math.random() < 0.5 ? 1 : -1); this.hit(1, (-v[2] / l) * s, 0, (v[0] / l) * s); return; } const knee = Math.random() < 0.5 ? 8 : 11, side = _v.set(0, 0, 1).applyQuaternion(_q.fromArray(world.q, 0)); this.hit(knee, side.x * 9, 0, side.z * 9); this.hit(knee - 1, side.x * 12, -6, side.z * 12); this.hit(1, 0, -14, 0); }
  }
  joint(a, b, kind, o) {
    const R = this.R, J = R.J, A = this.parts.get(a), B = this.parts.get(b), [, x, y, z] = BONES[b], S = kind === 'fold' ? new J.HingeConstraintSettings() : new J.SwingTwistConstraintSettings(), p1 = new J.RVec3(x - A.com[0], y - A.com[1], z - A.com[2]), p2 = new J.RVec3(-B.com[0], -B.com[1], -B.com[2]), set = (k, v) => { const n = _v.set(...v).normalize(), q = new J.Vec3(n.x, n.y, n.z); S[k] = q; J.destroy(q); }; S.mSpace = J.EConstraintSpace_LocalToBodyCOM;
    if (kind === 'fold') { S.mPoint1 = p1; S.mPoint2 = p2; for (const k of ['mHingeAxis1', 'mHingeAxis2']) set(k, [1, 0, 0]); for (const k of ['mNormalAxis1', 'mNormalAxis2']) set(k, [0, 1, 0]); S.mLimitsMin = o.from; S.mLimitsMax = o.to; }
    else { S.mPosition1 = p1; S.mPosition2 = p2; const mid = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.mid || [0, 0, 0]))), turn = (v) => new THREE.Vector3(...v).applyQuaternion(mid).toArray(); set('mTwistAxis1', turn(o.limb || o.axis)); set('mPlaneAxis1', turn([1, 0, 0])); set('mTwistAxis2', o.limb || o.axis); set('mPlaneAxis2', [1, 0, 0]); S.mNormalHalfConeAngle = o.deep; S.mPlaneHalfConeAngle = o.wide; S.mTwistMinAngle = -o.twist; S.mTwistMaxAngle = o.twist; }
    S.mMaxFrictionTorque = o.drag * 0.45; const f = FORCE[b]; for (const k of kind === 'fold' ? ['mMotorSettings'] : ['mSwingMotorSettings', 'mTwistMotorSettings']) { const m = S[k]; m.mMinTorqueLimit = -f; m.mMaxTorqueLimit = f; m.mSpringSettings.mFrequency = 3.2; m.mSpringSettings.mDamping = 0.9; } const c = S.Create(A.body, B.body); R.sys.AddConstraint(c); this.joints.push(c); this.motors.push([J.castObject(c, kind === 'fold' ? J.HingeConstraint : J.SwingTwistConstraint), kind, b]); J.destroy(p1); J.destroy(p2); J.destroy(S);
  }
  /** A blow to one part, in newton seconds. */
  hit(part, ix, iy, iz, at) { const t = this.parts.get(part) || this.parts.get(1); this.R.kick(t, ix, iy, iz, ...(at || [])); this.quiet = 0; }
  get hips() { return this.parts.get(0); }
  /** Muscles on or off. */
  brace(on) { if (this.tense === on) return; this.tense = on; const J = this.R.J, s = on ? J.EMotorState_Position : J.EMotorState_Off; for (const [c, kind] of this.motors) if (kind === 'fold') c.SetMotorState(s); else { c.SetSwingMotorState(s); c.SetTwistMotorState(s); } }
  /** Chooses what this person tries to do now and moves the wanted pose there. `v`: speed of the hips, `s`: all of their movement. */
  reflex(dt, v, s) {
    if (this.limp) { this.brace(false); return; } if (this.t > 0.35 && s < 1.8) this.spent = true; else if (s > 5) this.spent = false; if (this.t < 0.09 || this.spent || this.t > 5) { this.brace(false); return; } // once the fall is over everything goes slack, so no leg is left in the air
    this.brace(true); const t = this.parts.get(1), face = _v.set(0, 0, 1).applyQuaternion(_q.set(t.q[0], t.q[1], t.q[2], t.q[3])), on = face.x * v[0] + face.z * v[2], spin = Math.hypot(v[3], v[4], v[5]), want = spin > 5.5 ? REFLEX.roll : face.y < -0.25 || on > 0.4 && face.y < 0.5 ? REFLEX.front : REFLEX.back;
    const k = Math.min(1, dt * 9), P = this.P; if (!P[1]) P.set(want); for (let i = 0; i < N; i++) P[i] += (want[i] - P[i]) * k; const w = Math.min(1, s / 7) * 0.38, a = this.t * 10 + this.own, Q = _over; Q.set(P); Q[12] += Math.sin(a) * w; Q[16] += Math.sin(a + 2.4) * w; Q[20] += Math.sin(a * 0.7) * w * 0.7; Q[24] -= Math.sin(a * 0.7 + 0.6) * w * 0.7; turns(Q, this.Q); const J = this.R.J, q = (this.R.aimQ ||= new J.Quat(0, 0, 0, 1)), l = this.Q;
    for (const [c, kind, b] of this.motors) if (kind === 'fold') c.SetTargetAngle(b === 4 ? -Q[15] : b === 6 ? -Q[19] : b === 8 ? Q[22] : Q[26]); else { q.Set(l[b * 4], l[b * 4 + 1], l[b * 4 + 2], l[b * 4 + 3]); c.SetTargetOrientationBS(q); }
  }
  update(dt) {
    this.t += dt; const h = this.hips, v = this.R.speed(h), s = Math.hypot(v[0], v[1], v[2]) + Math.hypot(v[3], v[4], v[5]) * 0.15; this.quiet = s < 0.45 ? this.quiet + dt : 0; this.speed = s; this.reflex(dt, v, s);
    // muscles: loose at first, then stiff enough that nobody keeps rolling down a hill like a barrel
    if (this.t > 1.2 && s < 3 && !this.stiff) { this.stiff = true; for (const t of this.parts.values()) { const m = t.body.GetMotionProperties(); m.SetAngularDamping(2.5); m.SetLinearDamping(0.6); } }
  }
  /** World places and turns of all 13 joints, for drawing. */
  world(out = this.out ||= { p: new Float32Array(39), q: new Float32Array(52) }) {
    for (const [b, t] of this.parts) { out.p[b * 3] = t.x; out.p[b * 3 + 1] = t.y; out.p[b * 3 + 2] = t.z; for (let i = 0; i < 4; i++) out.q[b * 4 + i] = t.q[i]; }
    for (const f of [9, 12]) { const s = f - 1; _q.fromArray(out.q, s * 4); _v.set(0, -0.41, 0).applyQuaternion(_q); for (let i = 0; i < 3; i++) out.p[f * 3 + i] = out.p[s * 3 + i] + _v.getComponent(i); for (let i = 0; i < 4; i++) out.q[f * 4 + i] = out.q[s * 4 + i]; } return out;
  }
  remove() { if (this.dead) return; this.dead = true; for (const c of this.joints) this.R.sys.RemoveConstraint(c); for (const t of this.parts.values()) this.R.remove(t); this.joints = []; }
}

/** Takes someone from wherever a fall left them back to standing. */
export class Rise {
  constructor(world, groundAt) {
    const q = _spread.map(() => new THREE.Quaternion()), hips = new THREE.Quaternion().fromArray(world.q, 0), chest = new THREE.Quaternion().fromArray(world.q, 4), face = new THREE.Vector3(0, 0, 1).applyQuaternion(chest), up = new THREE.Vector3(0, 1, 0).applyQuaternion(chest); this.name = face.y > 0 ? 'riseBack' : 'riseFront'; const s = face.y > 0 ? -1 : 1; let hx = up.x * s, hz = up.z * s; if (Math.hypot(hx, hz) < 0.2) { hx = face.x; hz = face.z; }
    const x = world.p[0], z = world.p[2], y = groundAt(x, z, world.p[1] + 0.6); this.root = { x, y, z, h: Math.atan2(hx, hz) }; this.t = 0; this.len = CLIPS[this.name].len; const inv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.root.h);
    this.from = new Float32Array(52); this.hip = [0, world.p[1] - y, 0]; for (let i = 0; i < 13; i++) { q[i].fromArray(world.q, i * 4); const a = BONES[i][0], l = a < 0 ? inv.clone().multiply(hips) : q[a].clone().invert().multiply(q[i]); l.toArray(this.from, i * 4); } this.P = new Float32Array(N); this.q = new Float32Array(52);
  }
  get done() { return this.t >= this.len; }
  /** Moves on and returns { q, hip, root } for spread() or a figure. */
  update(dt) {
    this.t += dt; clip(this.name, Math.min(this.t, this.len), -1, this.P); turns(this.P, this.q); const k = ease(clamp(this.t / 0.5, 0, 1)), a = new THREE.Quaternion(); for (let i = 0; i < 13; i++) { a.fromArray(this.from, i * 4); _q.fromArray(this.q, i * 4); a.slerp(_q, k).toArray(this.q, i * 4); } this.at = [0, 1, 2].map((i) => mix(this.hip[i], this.P[i], k)); return { q: this.q, hip: this.at, root: this.root };
  }
}
