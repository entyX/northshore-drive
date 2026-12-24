// Freeway guide signs: what stands on each panel and how big it is. Shared by the map compiler and the game. No DOM, no three.js.
import { bladeText } from './signs.js';

/** Kinds in world.json `guides`: over the road on an arm, beside the road on two legs, a route shield on one post, the small EXIT sign where a ramp splits off. */
export const GUIDE = { OVERHEAD: 0, SIDE: 1, ROUTE: 2, GORE: 3 };
/** Record: [x dm, z dm, heading x 100, kind, arm dm (post to the middle of the panels, over the road), road height cm, panels].
 *  Panel: [exit number or '', routes [[system, number, direction]], destinations, note, arrow (-1 left, 0 none, 1 right)]. */
const FIX = { Woodinwille: 'Woodinville', 'Cascadia Community College': 'Cascadia College', 'University of Washington': 'UW Bothell', 'University Of Washington': 'UW Bothell', 'Vancouver British Columbia': 'Vancouver BC' };
export const placeText = (s) => FIX[s] || bladeText(s);

export const ROW = 0.62, SHIELD = 0.95, PAD = 0.24, TAB = 0.56;
const wide = (s, size = 1) => s.length * 0.285 * size;
/** Width and height in metres at full freeway size, and the height of the exit number tab. */
export function panelSize([exit, routes, places, note, arrow], kind) {
  if (kind === GUIDE.ROUTE) return { w: 0.76, h: 0.72 + (routes[0][2] ? 0.36 : 0), tab: 0 };
  if (kind === GUIDE.GORE) return { w: Math.max(1.35, 0.6 + 0.34 * exit.length), h: 1.45, tab: 0 };
  const shields = routes.reduce((s, r) => s + SHIELD * (r[1].length > 2 ? 1.18 : 1) + 0.18 + (r[2] ? wide(r[2], 0.95) + 0.2 : 0), 0), side = arrow ? 0.95 : 0;
  const w = Math.max(2.2, shields, ...places.map((p) => wide(p)), note ? wide(note, 0.92) : 0) + 2 * PAD + side, h = 2 * PAD + (routes.length ? SHIELD + 0.12 : 0) + places.length * ROW + (note ? ROW : 0);
  const k = kind === GUIDE.SIDE ? 0.7 : 1.2; return { w: w * k, h: Math.max(h, 1.5) * k, tab: exit ? TAB * k : 0, k };
}
/** Free height below a panel over the road, and beside it. */
export const CLEAR = { over: 5.6, side: 2.1 };
