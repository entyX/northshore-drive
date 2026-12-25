// How the lanes of a two-way street are shared between its directions. One place for the paint, the traffic and the law.
const SHOULDER = 0.55;
/** Lanes [a to b, b to a, shared turn lane in the middle] of an edge. One-way streets have them all in the first. */
export function split(w, ei) {
  const e = w.edges[ei], n = Math.max(1, e[4]); if (e[5]) return [n, 0, 0]; if (!w.splitOf) { w.splitOf = new Map(); for (const [i, f, b, c] of w.splits || []) w.splitOf.set(i, [f, b, c]); }
  return w.splitOf.get(ei) || [Math.max(1, n >> 1), Math.max(1, n >> 1), n > 2 ? n & 1 : 0];
}
/** Lanes in one direction of travel: dir 1 runs from a to b, -1 from b to a. */
export const lanesIn = (w, ei, dir = 1) => split(w, ei)[dir > 0 || w.edges[ei][5] ? 0 : 1];
/** The yellow line, as metres to the right of the middle of the road looking from a to b: [edge of the b to a lanes, edge of the a to b lanes]. They differ by the shared turn lane. */
export function yellow(w, ei) {
  const e = w.edges[ei], hw = e[6] / 10; if (e[5] || e[2] > 4) return [0, 0]; const [f, b] = split(w, ei), in_ = hw - SHOULDER, lw = (2 * in_) / Math.max(1, e[4]); return [b * lw - in_, in_ - f * lw];
}
