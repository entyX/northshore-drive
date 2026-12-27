/** The light at any minute of the campaign's day, blended from the fixed skies in materials.js. */
import * as THREE from 'three';
import { TIMES } from '../materials.js';
import { hourOf } from './clock.js';
const RISE = 6.25, SET = 18.5, NIGHT = { ...TIMES.night, dir: [-0.4, 0.7, 0.5] }, WETNIGHT = { ...NIGHT, wet: 1, cloud: 1, fog: 0.5 };
/** [hour, sky]. Between two rows the light moves evenly from one to the other. */
const PLAN = [[0, 'night'], [5.5, 'night'], [6.75, 'golden'], [8.25, 'day'], [15.75, 'day'], [17.25, 'golden'], [18.1, 'golden'], [19.25, 'night'], [24, 'night']];
const mix = (a, b, t) => a + (b - a) * t, tint = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** Same shape as an entry of TIMES, plus `key`: the fixed time of day it is closest to, for people, crows and friends. */
export function skyAt(minute, drizzle = false) {
  const h = hourOf(minute), i = Math.max(1, PLAN.findIndex((p) => p[0] > h)), [h0, k0] = PLAN[i - 1], [h1, k1] = PLAN[i], t = (h - h0) / (h1 - h0), of = (k) => (k === 'night' ? (drizzle ? WETNIGHT : NIGHT) : drizzle ? TIMES.rain : TIMES[k]), a = of(k0), b = of(k1), o = {};
  for (const k of ['si', 'night', 'wet', 'cloud', 'fog', 'exp']) o[k] = mix(a[k], b[k], t); for (const k of ['top', 'hor', 'sun']) o[k] = tint(a[k], b[k], t); o.hemi = [tint(a.hemi[0], b.hemi[0], t), tint(a.hemi[1], b.hemi[1], t), mix(a.hemi[2], b.hemi[2], t)];
  // the sun goes from east over south to west; the moon takes its place while neither gives any light
  const up = h > RISE && h < SET, q = ((h - RISE) / (SET - RISE)) * Math.PI, dim = Math.min(1, Math.abs(h - RISE) / 0.5, Math.abs(h - SET) / 0.5); o.dir = up ? [Math.cos(q), Math.max(0.05, Math.sin(q) * 0.95), 0.2 + Math.sin(q) * 0.35] : NIGHT.dir; o.si *= dim; o.sun.multiplyScalar(0.15 + 0.85 * dim);
  o.key = o.night > 0.7 ? 'night' : drizzle ? 'rain' : o.night > 0.15 ? 'golden' : 'day'; return o;
}
