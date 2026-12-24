/** Body damage for cars made by buildCar: dents that move the panels, scratches in the paint, and a full repair. */
const MAX = 0.26, PRIMER = [0.16, 0.16, 0.17];
const noise = (x, y, z) => { const s = Math.sin(Math.round(x * 90) * 12.9898 + Math.round(y * 90) * 78.233 + Math.round(z * 90) * 37.719) * 43758.5453; return s - Math.floor(s); };

/** Smooth folds a hand wide. Parts stacked on one spot get the same value, so lamps and plates move with the panel behind. */
const folds = (x, y, z) => 0.5 + 0.25 * Math.sin(x * 17 + y * 9 + z * 5) + 0.25 * Math.sin(y * 21 - x * 7 + z * 13);

/** Gives this car its own copy of a shared shape, so other cars of the kind stay straight. */
function own(mesh) { if (mesh.userData.own) return; mesh.userData.stock = mesh.geometry; mesh.geometry = mesh.geometry.clone(); mesh.userData.own = true; }

/**
 * Pushes in the panels near a point. Point and direction are in car space (+x left, +y up, +z forward), direction points into
 * the car, amount runs from 0 to 1. Returns how many vertices moved. Repeated hits add up but never past MAX metres.
 */
export function dent(vis, point, dir, amount) {
  const k = Math.min(1, Math.max(0, amount)), l = Math.hypot(...dir); if (!(k > 0.02) || !(l > 0) || !point.every(Number.isFinite)) return 0;
  const [dx, dy, dz] = dir.map((v) => v / l), R = 0.4 + 0.5 * k, deep = 0.05 + 0.2 * k, R2 = R * R; let moved = 0;
  for (const mesh of vis.body.children) {
    const g0 = mesh.geometry; if (!g0?.attributes.position || !mesh.material || !(mesh.name in vis.mats)) continue; g0.boundingSphere || g0.computeBoundingSphere();
    const P0 = g0.attributes.position.array, near = []; for (let i = 0; i < P0.length; i += 3) { const x = P0[i] - point[0], y = P0[i + 1] - point[1], z = P0[i + 2] - point[2]; if (x * x + y * y + z * z < R2) near.push(i); } if (!near.length) continue;
    own(mesh); const g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, S = mesh.userData.stock.attributes.position.array, C = mesh.name === 'paint' ? g.attributes.color.array : null;
    for (const i of near) {
      const x = P[i] - point[0], y = P[i + 1] - point[1], z = P[i + 2] - point[2], q = (x * x + y * y + z * z) / R2, f = (1 - q) ** 2, w = 0.8 + 0.4 * folds(S[i], S[i + 1], S[i + 2]); let d = deep * f * w * (mesh.name === 'paint' ? 1 : 0.95);
      const ox = P[i] - S[i], oy = P[i + 1] - S[i + 1], oz = P[i + 2] - S[i + 2], far = Math.hypot(ox + dx * d, oy + dy * d, oz + dz * d); if (far > MAX) d *= Math.max(0, (MAX - Math.hypot(ox, oy, oz)) / (far - Math.hypot(ox, oy, oz) || 1));
      P[i] += dx * d; P[i + 1] += dy * d; P[i + 2] += dz * d; moved++;
      // Normals turn by the slope of the push: n + (n.d) grad f, over the change in depth.
      const s = (-4 * (1 - q) * deep) / R2, gx = s * x, gy = s * y, gz = s * z, nd = N[i] * dx + N[i + 1] * dy + N[i + 2] * dz, den = Math.max(0.35, 1 + gx * dx + gy * dy + gz * dz); let a = N[i] - (nd * gx) / den, b = N[i + 1] - (nd * gy) / den, c = N[i + 2] - (nd * gz) / den; const m = Math.hypot(a, b, c) || 1; N[i] = a / m; N[i + 1] = b / m; N[i + 2] = c / m;
      if (C && f > 0.25) { const wear = Math.min(1, (f - 0.25) * 1.3 * (0.35 + k)) * (noise(S[i] * 2.3, S[i + 1] * 7.1, S[i + 2] * 1.3) > 0.42 ? 1 : 0.25); for (let j = 0; j < 3; j++) C[i + j] += (PRIMER[j] - C[i + j]) * wear; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; if (C) g.attributes.color.needsUpdate = true;
  }
  return moved;
}
/** Back to factory shape and paint. */
export function repair(vis) { for (const m of vis.body.children) if (m.userData.own) { m.geometry.dispose(); m.geometry = m.userData.stock; m.userData.own = false; m.userData.stock = null; } }

/**
 * Watches a CarSim and dents its car after a hit. The simulation only says how hard a hit was, so the side comes from how the
 * velocity changed, and the place along the car from how the spin changed. Call update once after each sim.step.
 */
export class Damage {
  constructor() { this.level = 0; this.last = null; }
  /** Returns the strength of a new dent from 0 to 1, or 0. */
  update(vis, sim) {
    const s = Math.sin(sim.h), c = Math.cos(sim.h), now = { x: s * sim.vf + c * sim.vl, z: c * sim.vf - s * sim.vl, r: sim.r, sim }, was = this.last; this.last = now; if (!was || was.sim !== sim || !(sim.impact > 2.5)) return 0;
    const ax = now.x - was.x, az = now.z - was.z, dv = Math.hypot(ax, az); if (dv < 1.5) return 0; const lx = (ax * c - az * s) / dv, lz = (ax * s + az * c) / dv, C = sim.spec, W = C.W / 2, H = C.L / 2;
    const k = Math.min(W / Math.max(1e-3, Math.abs(lx)), H / Math.max(1e-3, Math.abs(lz))); let x = -lx * k, z = -lz * k; if (Math.abs(lx) > 0.6) z = Math.max(-H, Math.min(H, ((now.r - was.r) * C.wb * 5) / (sim.impact * lx)));
    const amount = Math.min(1, (sim.impact - 2) / 16); dent(vis, [x, C.sill + 0.34, z], [lx, 0, lz], amount); this.level = Math.min(1, this.level + amount * 0.4); return amount;
  }
  reset(vis) { repair(vis); this.level = 0; this.last = null; }
}
