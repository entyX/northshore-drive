/** Builds car shapes away from the page, so the game never waits for one. */
import { shapeOf, pack } from './car-shapes.js';
self.onmessage = ({ data }) => { let m = null, move = []; try { [m, move] = pack(shapeOf(data.spec, data.level)); } catch (e) { console.error('car shape', data.spec.id, e); } self.postMessage({ key: data.key, shape: m }, move); };
