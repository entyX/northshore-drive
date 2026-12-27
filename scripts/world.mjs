// The built world as the game sees it, for scripts that add things to it.
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Ground } from '../src/physics.js';
import { Roads } from '../src/traffic.js';
import { addSite } from '../src/site.js';
import { levelStalls } from '../src/data.js';
import { addParks, furnish } from '../src/parks.js';
import { addStreets } from '../src/streets.js';
import { addShop } from '../src/bikeshop.js';
import { addAdventure, addFloors, addScooters } from '../src/adventure.js';
import { clearStadium, addStadium } from '../src/stadium-plan.js';
const PUB = new URL('../public/data/', import.meta.url), rd = (n) => gunzipSync(readFileSync(new URL(`${n}.gz`, PUB))), copy = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
export const has = (n) => existsSync(new URL(`${n}.gz`, PUB)), read = (n) => JSON.parse(rd(n));
/** { w, g, roads, life, solids: [x, z, radius] of the seats, tables, racks and walk signals beside paths }. */
export function load(parks = has('parks.json'), streets = parks && has('streets.json'), adventure = streets && has('adventure.json')) {
  const w = Object.assign(read('world.json'), { buildings: read('buildings.json'), H: new Uint16Array(copy(rd('height.bin'))), S: new Uint8Array(copy(rd('surface.bin'))), treeBytes: new Uint8Array(copy(rd('trees.bin'))) }), measured = read('measured.json'), life = read('life.json'), solids = []; measured.forEach((m, i) => { if (m && m[1] && w.buildings[i]) w.buildings[i][1] = m[1]; }); w.sites = [...read('site.json').sites, { name: 'Bothell', box: [0, 0, 0, 0], areas: [], things: read('city.json') }]; levelStalls(clearStadium(w)); if (parks) addParks(w, read('parks.json')); if (streets) addStreets(w, read('streets.json')); if (adventure) addAdventure(w, read('adventure.json')); if (parks) furnish(life, w); if (adventure) addScooters(life, w); const g = new Ground(w); addSite(g, w.sites); addShop(g); addStadium(g); if (adventure) addFloors(g);
  for (const [x, z] of life.benches) solids.push([x / 10, z / 10, 0.9]); for (const [x, z] of life.tables) solids.push([x / 10, z / 10, 1.1]); for (const [x, z, , n] of life.racks) solids.push([x / 10, z / 10, n * 0.45 + 0.3]); for (const [x, z] of life.walks) solids.push([x / 10, z / 10, 0.2]);
  return { w, g, roads: new Roads(w), life, solids };
}
