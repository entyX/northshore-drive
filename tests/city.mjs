// The compiled city and stand-ins for the browser, shared by the Node tests.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Ground } from '../src/physics.js';
import { Roads } from '../src/traffic.js';
import { AddressBook } from '../src/address.js';
import { Fleet } from '../src/cars.js';
import { Player } from '../src/player.js';
import { Events } from '../src/events.js';
import { Save } from '../src/save.js';
const rd = (n) => gunzipSync(readFileSync(new URL(`../public/data/${n}.gz`, import.meta.url))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
export const w = Object.assign(JSON.parse(rd('world.json')), { buildings: JSON.parse(rd('buildings.json')), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) });
JSON.parse(rd('measured.json')).forEach((m, i) => { if (m && m[1]) w.buildings[i][1] = m[1]; }); // as loadWorld does
export const roads = new Roads(w), book = new AddressBook(JSON.parse(rd('addresses.json'))), all = [...book.streets.values()].flatMap((s) => s.list);
export const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = String(v); } });
export const inside = (p, m = 5) => { const b = w.bounds; return p.x >= b[0] + m && p.x <= b[2] - m && p.z >= b[1] + m && p.z <= b[3] - m; };
export const random = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
/** The least a DOM element has to do for the lock panel. */
export const element = () => { const q = new Map(); return { hidden: true, style: {}, children: [], textContent: '', classList: { toggle() {} }, replaceChildren(...c) { this.children = c; }, querySelector(s) { return q.get(s) || q.set(s, element()).get(s); } }; };
/** A real fleet and player in the real city, without a screen. */
export function game() {
  globalThis.document ??= { createElement: element }; const ground = new Ground(w), scene = { add() {}, remove() {} }, events = new Events(), save = new Save(store()), fleet = new Fleet({ w, ground, world: { tiles: new Map(), far: { car: {} }, C: w.chunk }, scene, env: () => null }); fleet.reset([]);
  return { w, ground, scene, events, save, fleet, player: new Player({ w, ground, fleet, scene, events, look: save.slot.look }) };
}
