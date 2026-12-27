/**
 * Draws everyone in people.js. All people share one mesh per level of detail and move their limbs in the vertex shader,
 * so a full campus costs a handful of draw calls. Same proportions and gait as the player's figure (rig.js, body.js); all shapes are original.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U } from './materials.js';
import { SKINS } from './looks.js';
import { BIKES, paintOf } from './bikeshapes.js';
const THIGH = 0.43, SHIN = 0.41, HIP = 0.915, NEAR = 24, MID = 60, FAR = 210;
// colour slots, and optional parts switched on by a bit in each person's flags
const SKIN = 0, HAIRC = 1, TOP = 2, LEGS = 3, SHOES = 4, TRIM = 5, CALF = 6, SLEEVE = 7, WHITE = 8, DARK = 9, GOLD = 10, PATCH = 11, STEEL = 12;
const P = { all: 0, hood: 1, pack: 2, short: 3, long: 4, tail: 5, cap: 6, beanie: 7, coat: 8, brolly: 9, bag: 10, helmet: 11, phone: 12, badge: 15, belt: 16, vest: 17, tac: 18, rifle: 19, pistol: 20, label: 21, patch: 22 }, bit = (k) => 2 ** P[k];
const B = { hips: 0, chest: 1, head: 2, up: 3, low: 4, thigh: 5, shin: 6, foot: 7, free: 8 };

/** Closed tube through oval rings [y, half width, half depth, x, z, slot]. */
function tube(bone, part, rings, seg, k = 0, capped = true) {
  const pos = [], tag = [], idx = [], tip = (r) => [r[0], 0.001, 0.001, ...r.slice(3)], all = capped ? [tip(rings[0]), ...rings, tip(rings.at(-1))] : [...rings]; if (!capped && bone !== B.up && bone !== B.low && bone !== B.thigh && bone !== B.shin) all.push(tip(rings.at(-1))); // open ends of limbs are hidden inside the next part
  for (const [y, a, b, x = 0, z = 0, s = 0] of all) for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2, u = Math.sin(t), v = Math.cos(t); pos.push(x + Math.sign(u) * Math.abs(u) ** 0.86 * a, y, z + Math.sign(v) * Math.abs(v) ** 0.86 * b); tag.push(bone, s, P[part], k); }
  const up = rings.at(-1)[0] > rings[0][0]; for (let r = 0; r + 1 < all.length; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + ((i + 1) % seg), d = a + seg, e = b + seg; up ? idx.push(a, b, e, a, e, d) : idx.push(a, e, b, a, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(tag, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A whole person with every optional part: level 0 for close up, 1 for across the street, 2 for far away. */
export function personShape(level, brolly = true) {
  const fine = level === 0, far = level === 2, KEEP = new Set(['all', 'coat', 'brolly', 'short', 'long', 'pack', 'vest', 'tac', 'rifle']);
  const n = (a, b) => (fine ? a : far ? 3 : Math.max(4, b - 1)), pick = (r) => (fine ? r : r.filter((_, i) => i === 0 || i === r.length - 1 || (far ? r.length > 4 && i === r.length >> 1 : i % 2 === 0))), o = [], add = (bone, part, rings, seg, k) => { if (!far || KEEP.has(part)) o.push(tube(bone, part, pick(rings), seg, k, fine)); };
  add(B.hips, 'all', [[-0.1, 0.125, 0.1, 0, 0, LEGS], [-0.03, 0.166, 0.118, 0, -0.008, LEGS], [0.06, 0.155, 0.108, 0, 0, LEGS], [0.1, 0.148, 0.102, 0, 0, LEGS]], n(12, 6));
  add(B.chest, 'all', [[-0.03, 0.166, 0.122, 0, 0, TOP], [0.12, 0.15, 0.108, 0, 0.002, TOP], [0.2, 0.16, 0.114, 0, 0.004, TOP], [0.29, 0.17, 0.118, 0, 0.004, TOP], [0.335, 0.172, 0.112, 0, -0.003, TOP], [0.372, 0.158, 0.1, 0, -0.008, TOP], [0.402, 0.124, 0.086, 0, -0.012, TOP], [0.45, 0.066, 0.064, 0, -0.012, TOP]], n(14, 7));
  add(B.hips, 'coat', [[-0.36, 0.2, 0.165, 0, 0, TOP], [-0.16, 0.19, 0.15, 0, 0, TOP], [0.03, 0.172, 0.127, 0, 0, TOP], [0.1, 0.166, 0.122, 0, 0, TOP]], n(12, 6));
  add(B.chest, 'hood', [[0.37, 0.07, 0.035, 0, -0.09, TOP], [0.43, 0.12, 0.062, 0, -0.07, TOP], [0.475, 0.1, 0.055, 0, -0.058, TOP], [0.5, 0.06, 0.03, 0, -0.05, TOP]], n(10, 5));
  add(B.chest, 'pack', [[0.1, 0.115, 0.06, 0, -0.19, TRIM], [0.15, 0.14, 0.085, 0, -0.19, TRIM], [0.34, 0.135, 0.08, 0, -0.184, TRIM], [0.42, 0.09, 0.05, 0, -0.17, TRIM]], n(10, 5)); if (fine) for (const k of [1, -1]) add(B.chest, 'pack', [[0.1, 0.016, 0.012, k * 0.1, 0.12, TRIM], [0.3, 0.018, 0.012, k * 0.105, 0.128, TRIM], [0.41, 0.018, 0.02, k * 0.1, 0.08, TRIM], [0.44, 0.018, 0.05, k * 0.09, -0.02, TRIM]], 5);
  add(B.hips, 'bag', [[-0.17, 0.05, 0.13, 0.225, -0.02, TRIM], [-0.02, 0.055, 0.14, 0.225, -0.02, TRIM], [0.06, 0.045, 0.12, 0.215, -0.02, TRIM]], n(8, 5)); if (fine) add(B.chest, 'bag', [[-0.02, 0.012, 0.03, 0.17, 0.02, TRIM], [0.2, 0.05, 0.128, 0.09, 0.004, TRIM], [0.4, 0.05, 0.11, -0.05, -0.008, TRIM], [0.46, 0.03, 0.08, -0.09, -0.012, TRIM]], 6);
  // head
  if (fine) add(B.head, 'all', [[-0.03, 0.052, 0.054, 0, 0, SKIN], [0.05, 0.048, 0.052, 0, 0.008, SKIN]], 8); add(B.head, 'all', [[fine ? 0.035 : -0.02, 0.034, 0.038, 0, fine ? 0.05 : 0.01, SKIN], [0.055, 0.05, 0.062, 0, 0.032, SKIN], [0.09, 0.064, 0.082, 0, 0.018, SKIN], [0.14, 0.073, 0.092, 0, 0.012, SKIN], [0.19, 0.074, 0.094, 0, 0.006, SKIN], [0.235, 0.062, 0.08, 0, 0, SKIN], [0.262, 0.035, 0.046, 0, -0.002, SKIN]], n(12, 6));
  if (fine) { o.push(tube(B.head, 'all', [[0.105, 0.012, 0.012, 0, 0.106, SKIN], [0.155, 0.007, 0.008, 0, 0.1, SKIN]], 5), tube(B.head, 'all', [[0.082, 0.02, 0.005, 0, 0.093, SKIN], [0.089, 0.022, 0.005, 0, 0.095, SKIN]], 5)); for (const k of [1, -1]) o.push(tube(B.head, 'all', [[0.11, 0.008, 0.014, k * 0.074, 0.002, SKIN], [0.15, 0.01, 0.02, k * 0.076, -0.002, SKIN]], 5), tube(B.head, 'all', [[0.149, 0.012, 0.004, k * 0.03, 0.098, WHITE], [0.163, 0.012, 0.004, k * 0.03, 0.098, WHITE]], 6), tube(B.head, 'all', [[0.15, 0.0062, 0.004, k * 0.03, 0.1015, DARK], [0.162, 0.0062, 0.004, k * 0.03, 0.1015, DARK]], 5), tube(B.head, 'all', [[0.174, 0.017, 0.005, k * 0.031, 0.096, HAIRC], [0.18, 0.015, 0.005, k * 0.031, 0.095, HAIRC]], 5)); }
  add(B.head, 'short', [[0.09, 0.066, 0.06, 0, -0.035, HAIRC], [0.15, 0.08, 0.076, 0, -0.026, HAIRC], [0.2, 0.082, 0.092, 0, -0.01, HAIRC], [0.25, 0.07, 0.084, 0, 0, HAIRC], [0.282, 0.038, 0.05, 0, -0.004, HAIRC]], n(12, 6));
  add(B.head, 'long', [[-0.1, 0.075, 0.035, 0, -0.075, HAIRC], [0, 0.09, 0.05, 0, -0.06, HAIRC], [0.1, 0.088, 0.07, 0, -0.035, HAIRC], [0.18, 0.086, 0.09, 0, -0.012, HAIRC], [0.25, 0.072, 0.086, 0, 0, HAIRC], [0.288, 0.038, 0.05, 0, -0.004, HAIRC]], n(12, 6)); add(B.head, 'tail', [[-0.02, 0.018, 0.016, 0, -0.13, HAIRC], [0.09, 0.032, 0.03, 0, -0.125, HAIRC], [0.17, 0.03, 0.03, 0, -0.108, HAIRC], [0.2, 0.014, 0.016, 0, -0.09, HAIRC]], n(8, 4));
  add(B.head, 'cap', [[0.19, 0.083, 0.096, 0, 0.002, TRIM], [0.24, 0.075, 0.088, 0, 0, TRIM], [0.285, 0.04, 0.052, 0, -0.004, TRIM]], n(12, 6)); add(B.head, 'cap', [[0.197, 0.06, 0.055, 0, 0.115, TRIM], [0.207, 0.06, 0.055, 0, 0.11, TRIM]], n(10, 5)); add(B.head, 'beanie', [[0.175, 0.084, 0.098, 0, 0, TRIM], [0.215, 0.085, 0.098, 0, 0, TRIM], [0.26, 0.07, 0.08, 0, -0.004, TRIM], [0.3, 0.03, 0.036, 0, -0.008, TRIM]], n(12, 6)); add(B.head, 'helmet', [[0.18, 0.092, 0.12, 0, 0, TRIM], [0.23, 0.094, 0.126, 0, -0.004, TRIM], [0.28, 0.072, 0.1, 0, -0.01, TRIM], [0.31, 0.03, 0.05, 0, -0.014, TRIM]], n(12, 6));
  // police and soldiers: badge, name plate, microphone and cap badge; duty belt; body armour; helmet and goggles; weapons
  if (!far) {
    const chip = (bone, part, x, y, z, w, h, d, slot, k = 0) => o.push(tube(bone, part, [[y, w, d, x, z, slot], [y + h, w, d, x, z, slot]], 4, k, fine));
    if (fine) { o.push(tube(B.chest, 'badge', [[0.3, 0.006, 0.006, 0.082, 0.121, GOLD], [0.316, 0.021, 0.008, 0.082, 0.12, GOLD], [0.338, 0.023, 0.008, 0.082, 0.117, GOLD], [0.352, 0.01, 0.007, 0.082, 0.114, GOLD]], 8)); chip(B.chest, 'badge', -0.08, 0.322, 0.118, 0.032, 0.011, 0.007, GOLD); chip(B.chest, 'badge', -0.082, 0.24, 0.118, 0.038, 0.004, 0.006, DARK); chip(B.chest, 'badge', 0.082, 0.24, 0.118, 0.038, 0.004, 0.006, DARK); chip(B.chest, 'badge', 0, 0.02, 0.121, 0.004, 0.4, 0.005, DARK); chip(B.chest, 'badge', -0.125, 0.385, 0.085, 0.02, 0.045, 0.016, DARK); for (const k of [1, -1]) chip(B.chest, 'badge', k * 0.04, 0.452, 0.056, 0.011, 0.007, 0.008, GOLD); chip(B.head, 'badge', 0, 0.226, 0.09, 0.014, 0.03, 0.006, GOLD); }
    add(B.hips, 'belt', [[0.05, 0.17, 0.124, 0, 0, DARK], [0.095, 0.168, 0.122, 0, 0, DARK]], n(12, 6)); chip(B.hips, 'belt', -0.19, -0.13, 0.01, 0.024, 0.19, 0.045, DARK); chip(B.hips, 'belt', -0.198, 0.05, -0.012, 0.016, 0.075, 0.024, STEEL); if (fine) { chip(B.hips, 'belt', 0, 0.052, 0.122, 0.022, 0.04, 0.008, GOLD); chip(B.hips, 'belt', 0.184, 0.0, -0.03, 0.02, 0.13, 0.032, DARK); chip(B.hips, 'belt', 0.19, 0.13, -0.045, 0.005, 0.1, 0.005, DARK); chip(B.hips, 'belt', 0.1, 0.02, 0.118, 0.028, 0.065, 0.018, DARK); chip(B.hips, 'belt', -0.1, 0.02, 0.118, 0.024, 0.065, 0.016, DARK); chip(B.hips, 'belt', 0.07, 0.01, -0.128, 0.034, 0.07, 0.016, DARK); }
    if (fine) for (const k of [1, -1]) { o.push(tube(B.up, 'patch', [[-0.095, 0.006, 0.014, k * 0.048, 0, PATCH], [-0.08, 0.009, 0.026, k * 0.05, 0, PATCH], [-0.045, 0.009, 0.029, k * 0.053, 0, PATCH], [-0.035, 0.008, 0.029, k * 0.053, 0, GOLD]], 8, k)); }
  }
  add(B.chest, 'vest', [[0.02, 0.176, 0.138, 0, 0.002, TRIM], [0.14, 0.17, 0.142, 0, 0.004, TRIM], [0.3, 0.18, 0.148, 0, 0.002, TRIM], [0.385, 0.15, 0.13, 0, -0.004, TRIM], [0.44, 0.125, 0.09, 0, -0.01, TRIM]], n(12, 6)); if (fine) for (const x of [-0.092, 0, 0.092]) o.push(tube(B.chest, 'vest', [[0.055, 0.037, 0.026, x, 0.15, TRIM], [0.19, 0.037, 0.024, x, 0.152, TRIM]], 4), tube(B.chest, 'vest', [[0.186, 0.038, 0.028, x, 0.15, DARK], [0.196, 0.038, 0.028, x, 0.15, DARK]], 4));
  if (!far) for (const s of [1, -1]) { if (!fine) o.push(tube(B.chest, 'label', [[0.262, 0.08, 0.006, 0, s * 0.148, WHITE], [0.298, 0.08, 0.006, 0, s * 0.147, WHITE]], 4, 0, false)); else [[1, 1, 0], [1, 1, 1], [1, 0, 0], [0, 1, 0], [1, 0, 1], [1, 1, 1]].forEach(([up, mid, low], i) => { const x = -s * (0.078 - i * 0.031), z = s * 0.149, bar = (dx, y, w, h) => o.push(tube(B.chest, 'label', [[y, w, 0.005, x + s * dx, z, WHITE], [y + h, w, 0.005, x + s * dx, z, WHITE]], 4, 0, false)); bar(i === 3 ? 0 : -0.008, 0.258, 0.0032, 0.046); if (up) bar(0.002, 0.297, 0.009, 0.007); if (mid) bar(0.002, 0.278, 0.008, 0.006); if (low || i === 2) bar(0.002, 0.258, 0.009, 0.007); if (i < 2) bar(0.01, i ? 0.258 : 0.28, 0.0032, i ? 0.046 : 0.024); }); } // six strokes that read as POLICE
  add(B.head, 'tac', [[0.1, 0.082, 0.06, 0, -0.045, TRIM], [0.16, 0.096, 0.104, 0, -0.018, TRIM], [0.205, 0.101, 0.122, 0, 0, TRIM], [0.25, 0.094, 0.115, 0, -0.002, TRIM], [0.292, 0.066, 0.082, 0, -0.006, TRIM], [0.312, 0.028, 0.036, 0, -0.008, TRIM]], n(12, 6)); if (fine) o.push(tube(B.head, 'tac', [[0.212, 0.07, 0.024, 0, 0.112, DARK], [0.25, 0.066, 0.022, 0, 0.108, DARK]], 8), tube(B.head, 'tac', [[0.03, 0.054, 0.01, 0, 0.078, DARK], [0.045, 0.058, 0.012, 0, 0.072, DARK]], 6));
  // weapons: held across the chest, so they follow the shoulders
  const gun = (part, parts) => { for (const [x, y, z, w, h, d, slot] of parts) o.push(tube(B.chest, part, [[y, w, d, x, z, slot], [y + h, w, d, x, z, slot]], 4, 0, fine)); };
  gun('rifle', [[-0.05, 0.325, 0.42, 0.02, 0.055, 0.2, DARK], [-0.05, 0.342, 0.72, 0.009, 0.02, 0.15, DARK], ...(far ? [] : [[-0.05, 0.29, 0.16, 0.016, 0.08, 0.09, DARK], [-0.05, 0.2, 0.44, 0.014, 0.14, 0.032, STEEL], [-0.05, 0.235, 0.32, 0.014, 0.1, 0.02, DARK], [-0.05, 0.385, 0.4, 0.014, 0.03, 0.06, STEEL]])]); if (!far) gun('pistol', [[0, 0.385, 0.66, 0.013, 0.032, 0.09, DARK], [0, 0.31, 0.6, 0.013, 0.09, 0.022, DARK]]);
  for (const k of [1, -1]) { // limbs
    add(B.up, 'all', [[0.042, 0.03, 0.032, -k * 0.05, 0, TOP], [0.02, 0.046, 0.05, -k * 0.02, 0, TOP], [-0.03, 0.053, 0.058, 0, 0, TOP], [-0.1, 0.049, 0.053, 0, 0, TOP], [-0.15, 0.046, 0.049, 0, 0, TOP], [-0.152, 0.041, 0.044, 0, 0, SLEEVE], [-0.3, 0.036, 0.038, 0, 0, SLEEVE]], n(10, 5), k); add(B.low, 'all', [[0.02, 0.036, 0.038, 0, 0, SLEEVE], [-0.05, 0.04, 0.042, 0, 0, SLEEVE], [-0.225, 0.031, 0.034, 0, 0, SLEEVE]], n(9, 4), k); add(B.low, 'all', [[-0.22, 0.024, 0.028, 0, 0, SKIN], [-0.32, 0.021, 0.042, 0, 0.006, SKIN], [-0.4, 0.011, 0.02, -k * 0.012, 0.014, SKIN]], n(8, 4), k);
    add(B.thigh, 'all', [[0.05, 0.07, 0.085, 0, 0, LEGS], [-0.04, 0.086, 0.096, 0, 0, LEGS], [-0.2, 0.074, 0.083, 0, 0, LEGS], [-0.27, 0.07, 0.078, 0, 0, LEGS], [-0.272, 0.062, 0.068, 0, 0, CALF], [-0.45, 0.053, 0.058, 0, 0, CALF]], n(10, 5), k); add(B.shin, 'all', [[0.03, 0.052, 0.057, 0, 0, CALF], [-0.12, 0.053, 0.061, 0, -0.012, CALF], [-0.33, 0.043, 0.048, 0, -0.004, CALF], [-0.39, 0.045, 0.051, 0, 0, CALF]], n(10, 5), k);
    add(B.foot, 'all', [[-0.075, 0.045, 0.132, 0, 0.055, DARK], [-0.052, 0.046, 0.132, 0, 0.055, SHOES], [-0.02, 0.042, 0.1, 0, 0.028, SHOES], [0.03, 0.037, 0.052, 0, -0.005, SHOES]], n(10, 5), k);
  }
  if (fine) o.push(tube(B.low, 'phone', [[-0.42, 0.036, 0.005, 0, 0.05, DARK], [-0.29, 0.036, 0.005, 0, 0.05, DARK]], 6, 1)); // held in the left hand
  if (brolly) o.push(tube(B.free, 'brolly', [[1.12, 0.008, 0.008, -0.2, 0.26, DARK], [2.02, 0.008, 0.008, -0.2, 0.26, DARK]], 5), tube(B.free, 'brolly', [[1.76, 0.56, 0.56, -0.16, 0.16, TRIM], [1.9, 0.44, 0.44, -0.16, 0.16, TRIM], [1.99, 0.24, 0.24, -0.16, 0.16, TRIM], [2.03, 0.03, 0.03, -0.16, 0.16, TRIM]], n(10, 7)));
  const g = mergeGeometries(o); g.computeBoundingSphere(); return g;
}

const HEAD = /* glsl */`
attribute vec4 aP; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; uniform float uTime; varying vec3 vK;
void rx_(inout vec3 p,inout vec3 n,float a){float c=cos(a),s=sin(a);p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);}
void ry_(inout vec3 p,inout vec3 n,float a){float c=cos(a),s=sin(a);p.xz=vec2(c*p.x+s*p.z,c*p.z-s*p.x);n.xz=vec2(c*n.x+s*n.z,c*n.z-s*n.x);}
void rz_(inout vec3 p,inout vec3 n,float a){float c=cos(a),s=sin(a);p.xy=vec2(c*p.x-s*p.y,s*p.x+c*p.y);n.xy=vec2(c*n.x-s*n.y,s*n.x+c*n.y);}
vec3 un_(float v){vec3 c=vec3(floor(v/65536.),mod(floor(v/256.),256.),mod(v,256.))/255.;return c*c*(.72+.28*c);}
bool has_(float k){return mod(floor(iD.z/exp2(k)+.001),2.)>.5;}
vec2 plant_(float g,float a){float s=sin(a),c=cos(a),h=a<0.?.05:-.13;return vec2((a<0.?g-.18:g)+h*c+.075*s,.075*c-h*s);}
vec3 step_(float u,float R){ // footAt() of rig.js: ahead of the hip, above the ground, toes down
  float D=mix(.62,.3,R),S=mix(1.3,2.75,R),f=mix(.45,.32,R),a=mix(.3,.05,R),b=mix(.85,1.,R);
  if(u<D){float s=u/D,T=b*smoothstep(.5,1.,s)-a*(1.-smoothstep(0.,.16,s));return vec3(plant_(f-S*u,T),T);}
  float w=(u-D)/(1.-D),w2=w*w,w3=w2*w;vec2 q=mix(plant_(f-S*D,b),plant_(f,-a),3.*w2-2.*w3);q+=vec2((2.*w3-3.*w2+w)*-.4*S*(1.-D),mix(.035,.3,R)*sin(3.14159265*pow(w,.8)));return vec3(q,b*(1.-smoothstep(0.,mix(.55,.9,R),w))-a*smoothstep(.5,1.,w));}
float roll_(){return -cos(iA.x*6.2831853)*mix(.045,.03,iA.z)*iA.y;}
float hips_(){float p=iA.x*12.5663706;return mix(.911,mix(.888+.017*cos(p-.75),.835+.035*cos(p-1.76),iA.z),iA.y);}
vec3 leg_(float k){ // hip, knee, foot angles: gait() of rig.js
  float M=iA.y,R=iA.z,S=iA.w,A=iB.x,W=iB.y>1.5?0.:iB.y,sw=sin(iA.x*6.2831853+(k>0.?0.:3.14159265)); vec3 f=step_(fract(iA.x-(k>0.?.25:.75)),R);
  float z=f.x*M+k*.015*(1.-M),y=mix(.075,f.y,M)-hips_()-k*.088*roll_(),d=clamp(length(vec2(z,y)),.3,.8385),knee=3.14159265-acos(clamp((.353-d*d)/.3526,-1.,1.)),hip=atan(z,-y)+acos(clamp((.0168+d*d)/(.86*d),-1.,1.)),ft=clamp(f.z*M+hip-knee,-.65,.75);
  hip=mix(hip,k>0.?.75:.1,A);knee=mix(knee,k>0.?1.15:.6,A);hip=mix(hip,1.45,S);knee=mix(knee,1.35,S);ft=mix(ft,.35,A)*(1.-S);float q=iA.x*6.2831853+(k>0.?0.:3.14159265);
  hip=mix(hip,.86+.36*sw,W);knee=mix(knee,1.02+.42*sin(q-.45),W);ft=mix(ft,(hip-knee)*.9,W);if(iB.y>1.5){hip=k>0.?.26:-.1;knee=k>0.?.2:.18;ft=hip-knee;}return vec3(hip,knee,ft);}
void pose_(inout vec3 p,inout vec3 n){
  float b=aP.x,k=aP.w,M=iA.y,R=iA.z,S=iA.w,A=iB.x,W=iB.y>1.5?0.:iB.y,g=iB.z; if(aP.z>.5&&!has_(aP.z)){p=vec3(0.);return;}
  float ph=iA.x*6.2831853,T=uTime+iD.w*37.,br=sin(T*1.7),ro=roll_(),y=mix(mix(mix(hips_(),.915,A),.55,S),1.02,W),turn=sin(ph)*mix(-.1,-.13,R)*M,twist=sin(ph)*mix(.2,.32,R)*M;
  if(b>7.5){p.y+=y-.915;return;}
  float lean=mix(mix(.03,.2,R)*M+A*.1-S*.06,.62,W);
  if(b>4.5){vec3 l=leg_(k); if(b>6.5){rx_(p,n,l.z);p.y-=.41;} if(b>5.5){rx_(p,n,l.y);p.y-=.43;} rz_(p,n,k*mix(mix(.012,-.035,M),.04,max(A,S))-ro);rx_(p,n,-l.x);p.x+=k*.088;}
  else{
    if(b>2.5){float ph2=k>0.?step(.5,g)*step(g,1.5):0.,br2=k<0.?step(1.5,g):0.,s=sin(ph+(k>0.?3.14159265:0.)),la=sin(ph-.55+(k>0.?3.14159265:0.)),sh=mix(s*.4-.05,s*.66-.12,R)*M+.03*(1.-M),el=mix(.2,mix(.3+max(0.,la)*.34,1.5+la*.22,R),M),ou=mix(.06,mix(.075,.13,R),M),tw=mix(-.3,mix(-.22,-.5,R),M)*(1.-max(max(A,W),max(ph2,br2)));
      sh=mix(sh,.35,A);ou=mix(ou,.5,A);el=mix(el,.6,A);sh=mix(sh,.55,S);el=mix(el,.95,S);sh=mix(sh,1.02,W);el=mix(el,.3,W);ou=mix(ou,.12,W);sh=mix(sh,.62,ph2);el=mix(el,1.62,ph2);sh=mix(sh,.42,br2);el=mix(el,1.75,br2);
      if(iB.y>1.5){sh=.86;el=.42;ou=.13;tw=0.;} if(g>3.5){if(g<4.5){sh=k>0.?.95:.2;el=k>0.?.82:1.72;ou=k>0.?-.42:-.16;}else{sh=1.38;el=.18;ou=-.3;}} float gs=step(2.5,g)*step(g,3.5)*(.5+.5*sin(T*1.3))*max(0.,sin(T*2.1+k)); sh+=gs*.5; el+=gs*.9;
      if(b>3.5){rz_(p,n,-k*.05);rx_(p,n,-el);p.y-=.275;} rz_(p,n,k*ou);ry_(p,n,k*tw);rx_(p,n,-sh);p+=vec3(k*.154,.372,-.008);}
    else if(b>1.5){ry_(p,n,iB.w-(twist+turn)*.85+sin(T*.37)*.14*(1.-M));rx_(p,n,-lean*.8+(g>.5&&g<1.5?.42:0.)+S*.05);p+=vec3(0.,.452,-.006);}
    if(b>.5){p.xz*=vec2(1.,1.+br*.012*(1.-M));rz_(p,n,-ro*.85);ry_(p,n,twist);rx_(p,n,lean+br*.008);p.y+=.07;}
  }
  rz_(p,n,ro);ry_(p,n,turn);p.x-=cos(ph)*.016*M*(1.-R);p.y+=y;p.z-=.2*W;
}
vec3 tone_(){float s=aP.y;float fl=iD.z;bool shorts=mod(floor(fl/8192.+.001),2.)>.5,tee=mod(floor(fl/16384.+.001),2.)>.5;
  return s<.5?un_(iC.w):s<1.5?un_(floor(iD.y)):s<2.5?un_(iC.x):s<3.5?un_(iC.y):s<4.5?un_(iC.z):s<5.5?un_(iD.x):s<6.5?(shorts?un_(iC.w):un_(iC.y)):s<7.5?(tee?un_(iC.w):un_(iC.x)*.94):s<8.5?vec3(.9):s<9.5?vec3(.018):s<10.5?vec3(.72,.47,.1):s<11.5?vec3(.03,.1,.32):vec3(.07,.075,.08);}`;
const LOOKS = /* glsl */`uniform float uLook; vec3 look_(vec3 c,vec3 clay,vec3 ink){return uLook<.5?c:uLook<1.5?mix(clay,c,.2):ink;}`;
/** People whose joints are worked out in JavaScript: falling, being hit, swinging. One row of the texture per person, three texels per joint. */
const BONED = /* glsl */`uniform highp sampler2D uBones;
void bone_(inout vec3 p,inout vec3 n){float b=aP.x,k=aP.w; if(aP.z>.5&&!has_(aP.z)){p=vec3(0.);return;}
  int i=b<2.5?int(b+.5):b<3.5?(k>0.?3:5):b<4.5?(k>0.?4:6):b<5.5?(k>0.?7:10):b<6.5?(k>0.?8:11):(k>0.?9:12);p*=iA.xyz;
  vec4 a=texelFetch(uBones,ivec2(i*3,gl_InstanceID),0),c=texelFetch(uBones,ivec2(i*3+1,gl_InstanceID),0),d=texelFetch(uBones,ivec2(i*3+2,gl_InstanceID),0);
  p=vec3(dot(a.xyz,p)+a.w,dot(c.xyz,p)+c.w,dot(d.xyz,p)+d.w);n=vec3(dot(a.xyz,n),dot(c.xyz,n),dot(d.xyz,n));}`;
export function skin(m, colour, bones = null) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uLook = U.uLook; s.uniforms.uFlood = U.uFlood; if (bones) s.uniforms.uBones = { value: bones }; let v = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uFlood; varying float vFl;\n${HEAD}${bones ? BONED : ''}`).replace('void main() {', `void main() {\nvec3 pP_=position,pN_=normal;${bones ? 'bone_' : 'pose_'}(pP_,pN_);vK=tone_();`); if (!/attribute vec3 normal/.test(v) && !colour) v = v.replace('normal;pose_', 'normal;pose_');
    s.vertexShader = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=pN_;').replace('#include <begin_vertex>', 'vec3 transformed=pP_; vFl=uFlood*smoothstep(92.,60.,distance((instanceMatrix*vec4(transformed,1.)).xz,vec2(-1476.5,-318.3)));');
    if (colour) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vK; varying float vFl;${LOOKS}`).replace('#include <color_fragment>', 'diffuseColor.rgb=look_(vK,vec3(.75,.74,.71),vec3(.02,.1,.17));').replace('#include <emissivemap_fragment>', 'if(uLook>1.5)totalEmissiveRadiance+=vec3(.015,.075,.12);else totalEmissiveRadiance+=diffuseColor.rgb*vFl*.6;');
  }; m.customProgramCacheKey = () => (colour ? 'person' : 'personShadow') + (bones ? 'Boned' : ''); return m;
}
/** Vertex-coloured props: benches, tables, racks. */
export function propLike(key, body = '') { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = (s) => { s.uniforms.uLook = U.uLook; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${body ? 'attribute vec3 aW; attribute float iW;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LOOKS}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=look_(diffuseColor.rgb,vec3(.75,.74,.71),vec3(.02,.1,.17));').replace('#include <emissivemap_fragment>', 'if(uLook>1.5)totalEmissiveRadiance+=vec3(.01,.05,.08);'); }; m.customProgramCacheKey = () => key; return m; }

// ------------------------------------------------------------ what people wear
const rnd = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, of = (r, l) => l[Math.floor(r() * l.length)], pack = (c) => parseInt(c.slice(1), 16);
const TOPS = ['#3f6b5a', '#2f4858', '#6d2f4a', '#4b2e83', '#7a7f82', '#23272b', '#c9c2b2', '#a4512f', '#2f6d9a', '#8a3230', '#e0d9c6', '#4a5a3a', '#b98a3a', '#56627a', '#93a5a0', '#d3a6a0'], BOTTOMS = ['#2f3f57', '#1f2428', '#3b3f42', '#6b5a41', '#4a5a70', '#25303d', '#7d7362', '#8d8f8c'], FEET = ['#e8e6df', '#2b2624', '#4a3a2c', '#8c8f90', '#b3452c', '#d9d5c7'], EXTRAS = ['#2f4858', '#8a3230', '#23272b', '#c98a2b', '#3f6b5a', '#5a4a78', '#a8a296', '#4a5560'], HAIRS = ['#17130f', '#2a1d15', '#4a2f1c', '#6e4a2a', '#9c7442', '#8b8a88', '#1a1716'];
/** Clothes and build from a number, so a person never changes on the way. */
export function wardrobe(tag, { bike, jog, rain, cold, seated, stand }) {
  const r = rnd(tag * 7919 + 13), female = r() < 0.5, tone = Math.floor(r() ** 0.8 * SKINS.length), hair = of(r, tone > 3 ? HAIRS.slice(0, 2) : HAIRS), sport = bike || jog; let flags = 1; const on = (k) => { flags += bit(k); }; const top = of(r, TOPS), shorts = sport ? r() < 0.6 && !cold : r() < 0.18 && !cold && !rain, tee = !cold && !rain && r() < (sport ? 0.65 : 0.34), hat = r();
  if (bike) { on('helmet'); on(female ? 'long' : 'short'); } else { if (female && r() < 0.8) { on('long'); if (r() < 0.35 || jog) { flags -= bit('long'); on('short'); on('tail'); } } else on('short'); if (hat < 0.1) { on('cap'); } else if (hat < (cold || rain ? 0.32 : 0.14)) on('beanie'); }
  if (!tee && r() < 0.5) on('hood'); if (!sport && !tee && r() < (rain || cold ? 0.42 : 0.15)) on('coat'); const load = r(); if (!jog && !seated) { if (load < (bike ? 0.5 : 0.42)) on('pack'); else if (!bike && load < 0.56) on('bag'); } const brolly = rain && !sport && !seated && r() < 0.4; if (brolly) on('brolly'); const phone = !brolly && !sport && r() < (stand || seated ? 0.4 : 0.12); if (phone) on('phone'); if (shorts) flags += 8192; if (tee) flags += 16384;
  return { c: [pack(top), pack(of(r, BOTTOMS)), pack(of(r, FEET)), pack(SKINS[tone])], d: [pack(of(r, EXTRAS)), pack(hair), flags, r()], tall: (female ? 0.94 : 1.005) + (r() - 0.5) * 0.11, wide: (female ? 0.95 : 1.02) + (r() - 0.35) * 0.16, gesture: brolly ? 2 : phone ? 1 : 0 };
}

/** Draws the people that need their own joints, in the same clothes as the crowd. */
export class Puppets {
  constructor(scene, max = 64) {
    this.data = new Float32Array(39 * 4 * max); const t = (this.tex = new THREE.DataTexture(this.data, 39, max, THREE.RGBAFormat, THREE.FloatType)), g = personShape(0, false), m = (this.mesh = new THREE.InstancedMesh(g, skin(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), true, t), max)); m.customDepthMaterial = skin(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false, t); m.castShadow = true; m.frustumCulled = false; m.count = 0; this.max = max; m.a = ['iA', 'iB', 'iC', 'iD'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); scene.add(m); this.n = 0; this.M = new THREE.Matrix4();
  }
  /** world: joints from rig.js; W: clothes from wardrobe(). */
  add(world, W) {
    if (this.n >= this.max) return false; const n = this.n++, { p, q } = world, D = this.data, [A, , C, E] = this.mesh.a, w = W.wide * W.tall; this.mesh.setMatrixAt(n, this.M.makeTranslation(p[0], p[1], p[2])); A.array.set([w, W.tall, w, 0], n * 4); C.array.set(W.c, n * 4); E.array.set(W.d, n * 4);
    for (let i = 0; i < 13; i++) { const x = q[i * 4], y = q[i * 4 + 1], z = q[i * 4 + 2], r = q[i * 4 + 3], o = (n * 39 + i * 3) * 4; D[o] = 1 - 2 * (y * y + z * z); D[o + 1] = 2 * (x * y - z * r); D[o + 2] = 2 * (x * z + y * r); D[o + 3] = p[i * 3] - p[0]; D[o + 4] = 2 * (x * y + z * r); D[o + 5] = 1 - 2 * (x * x + z * z); D[o + 6] = 2 * (y * z - x * r); D[o + 7] = p[i * 3 + 1] - p[1]; D[o + 8] = 2 * (x * z - y * r); D[o + 9] = 2 * (y * z + x * r); D[o + 10] = 1 - 2 * (x * x + y * y); D[o + 11] = p[i * 3 + 2] - p[2]; } return true;
  }
  flush() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (this.n) { this.tex.needsUpdate = true; m.instanceMatrix.needsUpdate = true; for (const a of m.a) a.needsUpdate = true; } this.n = 0; }
}

export class Crowd {
  constructor(scene, max = 170) {
    const mat = skin(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), true), dark = skin(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false); this.kinds = [0, 1, 2].map((level) => { const g = personShape(level), m = new THREE.InstancedMesh(g, mat, level ? max : 48); m.customDepthMaterial = dark; m.castShadow = level < 2; m.frustumCulled = false; m.count = 0; m.a = ['iA', 'iB', 'iC', 'iD'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); scene.add(m); return m; });
    this.col = new THREE.Color(); this.cycles = null; this.puppets = new Puppets(scene);
  }
  /** `cam` is the camera, `sky` { rain, cold }. */
  draw(people, cam, sky) {
    const c = cam.position, e = cam.matrixWorld.elements, vx = -e[8], vz = -e[10], n = [0, 0, 0]; const near = people.list.length > 40 ? NEAR : NEAR * 1.4;
    for (const p of people.list) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (p.own || d > FAR || d > 14 && (dx * vx + dz * vz) / d < 0.1) continue; const W = (p.wear ||= wardrobe(p.tag, { ...sky, ...p.as })); if (p.fall || p.clip || p.boned && d < 140) { const J = p.fall ? p.fall.joints() : people.joints(p); if (this.puppets.add(J, W)) { if (p.gear) this.onGear?.(p, J, W); continue; } } const k = d < near && n[0] < 48 ? 0 : d < MID ? 1 : 2, m = this.kinds[k], i = n[k]; if (i >= m.instanceMatrix.count) continue; n[k]++;
      const s = Math.sin(p.h), q = Math.cos(p.h), t = W.tall, w = W.wide * t, y = p.y - 0.05 + p.hop + (p.ride === 'scooter' && p.kind === 'bike' ? 0.13 : 0), M = m.instanceMatrix.array, o = i * 16, bike = p.kind === 'bike', tip = p.tip || 0, st = Math.sin(tip), ct = Math.cos(tip); M[o] = q * w * ct; M[o + 1] = -w * st; M[o + 2] = -s * w * ct; M[o + 3] = 0; M[o + 4] = q * t * st; M[o + 5] = t * ct; M[o + 6] = -s * t * st; M[o + 7] = 0; M[o + 8] = s * w; M[o + 9] = 0; M[o + 10] = q * w; M[o + 11] = 0; M[o + 12] = p.x; M[o + 13] = y; M[o + 14] = p.z; M[o + 15] = 1;
      const [A, B, C, D] = m.a, j = i * 4; A.array[j] = p.phase; A.array[j + 1] = bike ? 0 : p.move; A.array[j + 2] = p.run; A.array[j + 3] = p.kind === 'sit' ? 1 : 0; B.array[j] = Math.min(1, p.hop * 8); B.array[j + 1] = bike ? (p.ride === 'scooter' ? 2 : 1) : 0; B.array[j + 2] = p.aim ? p.aim : p.talk ? 3 : p.flee > 0 || p.watch > 0 ? 0 : W.gesture; B.array[j + 3] = p.look; C.array.set(W.c, j); D.array.set(W.d, j);
      if (bike && this.cycles) { const S = BIKES[p.ride]; p.turned = ((p.turned || 0) + (p.v * people.dt) / S.r) % 6.2832; this.cycles.rider(p.ride, (p.paint ||= paintOf(p.ride, p.tag)), p.x, p.y - 0.03, p.z, p.h, 0, p.tip || 0, p.turned, p.phase * 6.2832, d); }
    }
    this.puppets.flush(); this.kinds.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if (!n[k]) return; for (const a of [m.instanceMatrix, ...m.a]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * a.itemSize); a.needsUpdate = true; } });
  }
}
