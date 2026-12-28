/**
 * How the one who holds Mjolnir moves: poses for hovering and for flying flat out, and the swings, throws and calls
 * that play over whatever the body is doing. Poses are rig.js's 28 numbers: hip position, turns of hips, chest and
 * head, then flex, out, twist and elbow of each arm (left, right), and flex, out, knee and foot of each leg.
 */
import { REST } from '../rig.js';
const mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HOVER = new Float32Array(28), SOAR = new Float32Array(28), OUT = new Float32Array(28);

/** k: 0 hovering upright, legs hanging, to 1 flying flat out, the hammer arm reaching ahead. look: how far to lift the head. t: seconds, for the small movements. */
export function flyPose(k, look, t, out = OUT) {
  HOVER.set(REST); SOAR.set(REST); const H = HOVER, S = SOAR, b = Math.sin(t * 2.1), c = Math.sin(t * 7);
  H[3] = 0.05; H[6] = 0.04; for (const [i, f, kn, ft] of [[20, 0.22 + b * 0.06, 0.38 + b * 0.08, 0.45], [24, 0.06 - b * 0.05, 0.16 - b * 0.05, 0.5]]) { H[i] = f; H[i + 1] = 0.07; H[i + 2] = kn; H[i + 3] = ft; }
  H.set([0.22, 0.38, 0, 0.45], 12); H.set([0.4, 0.25, 0, 0.65], 16);
  S[6] = -0.08; S[9] = -look; for (const [i, s] of [[20, 1], [24, -1]]) { S[i] = -0.04 + c * 0.025 * s; S[i + 1] = 0.025; S[i + 2] = 0.08 + c * 0.03 * s; S[i + 3] = 0.75; }
  S.set([0.28, 0.14, 0, 0.3], 12); S.set([3.05, 0.06, 0, 0.04], 16);
  for (let i = 0; i < 28; i++) out[i] = mix(H[i], S[i], k); return out;
}

// key: time, weight, then any of c (chest), h (head), hy (hips' turn), aL, aR, cr (crouch). Weight 0 is the body's own pose.
const MOVES = {
  swing0: [[0, 0], [0.07, 1, { c: [0.04, -0.8, 0.1], hy: -0.4, aR: [0.25, 1.3, 0.3, 0.55], aL: [0.6, 0.3, 0, 1.2] }], [0.13, 1, { c: [0.25, 0.6, -0.1], hy: 0.4, aR: [1.55, 0.2, 0, 0.1], aL: [0.3, 0.6, 0, 0.9] }], [0.26, 1, { c: [0.35, 1.0, -0.2], hy: 0.7, aR: [1.2, -0.8, 0, 0.4], aL: [-0.2, 0.6, 0, 0.6] }], [0.44, 0]],
  swing1: [[0, 0], [0.07, 1, { c: [0.06, 0.9, -0.1], hy: 0.5, aR: [1.3, -0.9, 0, 1.25], aL: [0.5, 0.4, 0, 1.1] }], [0.13, 1, { c: [0.12, -0.3, 0.1], hy: -0.2, aR: [1.5, 0.5, 0, 0.1], aL: [0.3, 0.5, 0, 0.8] }], [0.26, 1, { c: [0.12, -0.85, 0.15], hy: -0.5, aR: [1.15, 1.35, 0, 0.2], aL: [0.5, 0.3, 0, 1.0] }], [0.44, 0]],
  swing2: [[0, 0], [0.08, 1, { c: [-0.3, 0, 0], h: [-0.2, 0, 0], aR: [3.0, 0.2, 0, 0.6], aL: [2.6, 0.25, 0, 0.8] }], [0.13, 1, { c: [0.55, 0, 0], h: [0.1, 0, 0], aR: [1.0, 0.1, 0, 0.1], aL: [0.9, 0.2, 0, 0.4], cr: 0.3 }], [0.32, 1, { c: [0.5, 0, 0], aR: [0.95, 0.1, 0, 0.12], aL: [0.85, 0.2, 0, 0.45], cr: 0.25 }], [0.52, 0]],
  wind: [[0, 1, { c: [-0.1, -0.6, 0], h: [0, 0.45, 0], hy: -0.3, aR: [2.7, 0.5, 0.2, 1.5], aL: [1.2, 0.3, 0, 0.3] }]],
  throw: [[0, 1, { c: [-0.1, -0.6, 0], h: [0, 0.45, 0], hy: -0.3, aR: [2.7, 0.5, 0.2, 1.5], aL: [1.2, 0.3, 0, 0.3] }], [0.09, 1, { c: [0.35, 0.6, -0.1], hy: 0.4, aR: [1.4, 0, 0, 0], aL: [0.2, 0.5, 0, 0.6] }], [0.2, 1, { c: [0.3, 0.5, -0.1], hy: 0.3, aR: [1.3, -0.1, 0, 0.05], aL: [0.1, 0.5, 0, 0.6] }], [0.4, 0]],
  bolt: [[0, 0], [0.1, 1, { c: [-0.15, 0, 0], h: [-0.45, 0, 0], aR: [3.1, 0.15, 0, 0.05] }], [0.5, 1, { c: [-0.15, 0, 0], h: [-0.45, 0, 0], aR: [3.1, 0.15, 0, 0.05] }], [0.72, 0]],
  storm: [[0, 0], [0.14, 1, { c: [-0.25, 0, 0], h: [-0.55, 0, 0], aR: [3.12, 0.1, 0, 0.02], aL: [2.2, 0.6, 0, 0.3] }], [1.4, 1, { c: [-0.25, 0, 0], h: [-0.55, 0, 0], aR: [3.12, 0.1, 0, 0.02], aL: [2.2, 0.6, 0, 0.3] }], [1.7, 0]],
  clap: [[0, 0], [0.14, 1, { c: [-0.3, 0, 0], h: [-0.2, 0, 0], aR: [3.0, 0.2, 0, 0.5], aL: [3.0, 0.2, 0, 0.5] }], [0.22, 1, { c: [0.65, 0, 0], aR: [0.85, 0.1, 0, 0.1], aL: [0.85, 0.1, 0, 0.1], cr: 0.45 }], [0.5, 1, { c: [0.55, 0, 0], aR: [0.8, 0.1, 0, 0.1], aL: [0.8, 0.1, 0, 0.1], cr: 0.4 }], [0.78, 0]],
  grab: [[0, 0], [0.35, 1, { c: [0.75, 0.1, 0], h: [0.35, 0, 0], aR: [0.95, 0.15, 0, 0.1], aL: [0.4, 0.4, 0, 0.6], cr: 0.75 }], [0.6, 1, { c: [0.7, 0.1, 0], h: [0.3, 0, 0], aR: [0.9, 0.15, 0, 0.15], aL: [0.4, 0.4, 0, 0.6], cr: 0.7 }]],
  raise: [[0, 1, { c: [0.7, 0.1, 0], h: [0.3, 0, 0], aR: [0.9, 0.15, 0, 0.15], aL: [0.4, 0.4, 0, 0.6], cr: 0.7 }], [0.45, 1, { c: [-0.22, 0, 0], h: [-0.5, 0, 0], aR: [3.12, 0.1, 0, 0.03], aL: [0.5, 0.9, 0, 0.3] }], [2.3, 1, { c: [-0.22, 0, 0], h: [-0.5, 0, 0], aR: [3.12, 0.1, 0, 0.03], aL: [0.5, 0.9, 0, 0.3] }], [2.5, 1, { c: [0.4, 0, 0], h: [0.1, 0, 0], aR: [1.0, 0.1, 0, 0.1], aL: [0.6, 0.6, 0, 0.4], cr: 0.5 }], [2.9, 0]],
  reach: [[0, 0], [0.1, 1, { aR: [1.7, 0.2, 0, 0.08], c: [0.05, 0.2, 0] }], [0.5, 1, { aR: [1.7, 0.2, 0, 0.08], c: [0.05, 0.2, 0] }], [0.7, 0]],
  catch: [[0, 1, { aR: [1.7, 0.2, 0, 0.08] }], [0.08, 1, { aR: [1.2, 0.3, 0, 0.7], c: [-0.1, 0.25, 0] }], [0.3, 0]],
};
export const LEN = Object.fromEntries(Object.entries(MOVES).map(([k, v]) => [k, v[v.length - 1][0]]));
const SLOT = { c: 6, h: 9, aL: 12, aR: 16 }, G = new Float32Array(28), A = new Float32Array(28), B = new Float32Array(28);
function fill(D, base, k) { D.set(base); if (!k) return D; for (const [n, i] of Object.entries(SLOT)) if (k[n]) D.set(k[n], i); if (k.hy !== undefined) D[4] = k.hy; D.cr = k.cr || 0; return D; }

/** Lays move `name` at time t over the pose P in place. ground: it may bend the knees. weight scales it all (for a held wind-up). */
export function overlay(P, name, t, ground, weight = 1) {
  const K = MOVES[name]; if (!K) return P; let i = 0; while (i < K.length - 1 && t > K[i + 1][0]) i++; const a = K[i], b = K[Math.min(K.length - 1, i + 1)], u = b === a ? 0 : ease(clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1));
  fill(A, P, a[2] || b[2]); A.cr ||= 0; const ca = a[2] ? A.cr : 0; fill(B, P, b[2] || a[2]); const cb = b[2] ? B.cr || 0 : 0, w = mix(a[1], b[1], u) * weight;
  for (let j = 3; j < 20; j++) G[j] = mix(A[j], B[j], u); const cr = mix(ca, cb, u) * w;
  for (let j = 3; j < 20; j++) P[j] = mix(P[j], G[j], w);
  if (ground && cr > 0) { P[1] -= cr * 0.32; for (const j of [20, 24]) { P[j] += cr * 0.9; P[j + 2] += cr * 1.6; P[j + 3] -= cr * 0.6; } P[3] += cr * 0.25; } return P;
}
