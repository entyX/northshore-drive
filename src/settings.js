import { TIMES } from './materials.js';
import { SNOWFALL } from './weather.js';
/** Display and comfort settings, shared by both game modes. Progress lives in save.js. */
export const QUALITY = {
  low: { label: 'Low', dpr: 0.8, view: 900, near: 240, build: 60, leaf: 90, trees: 520, density: 0.4, tex: 512, shadow: 0, traffic: 12 },
  medium: { label: 'Medium', dpr: 1, view: 1600, near: 320, build: 80, leaf: 110, trees: 900, density: 0.65, tex: 1024, shadow: 1024, traffic: 22 },
  high: { label: 'High', dpr: 1.5, view: 2500, near: 420, leaf: 230, trees: 1500, density: 0.9, tex: 1024, shadow: 2048, traffic: 34 },
  ultra: { label: 'Ultra', dpr: 2, view: 3800, near: 580, leaf: 330, trees: 2400, density: 1, tex: 2048, shadow: 4096, traffic: 50 },
};
export const LOOKS = { natural: 'Natural', model: 'Model', blueprint: 'Blueprint' };
export const STARTS = [
  { name: 'Campus, UW Bothell / Cascadia', note: 'Between the college and the library', at: [47.7598, -122.1909] },
  { name: 'Main Street, Bothell', note: 'Downtown', at: [47.7606, -122.2065] },
  { name: 'Bothell High School', note: 'NE 180th St', at: [47.7603, -122.2205], bay: true },
  { name: 'Inglemoor High School', note: 'Simonds Rd NE', at: [47.7415, -122.2219], bay: true },
  { name: 'Woodinville High School', note: '136th Ave NE', at: [47.7707, -122.1613], bay: true },
  { name: 'North Creek High School', note: '35th Ave SE', at: [47.8249, -122.1812], bay: true },
  { name: 'Innovation Lab High School', note: 'Canyon Park', at: [47.7942, -122.2031], bay: true },
  { name: 'I-405 northbound', note: 'In a car, full speed ahead', at: [47.7702, -122.1857], freeway: true },
  { name: 'Bicycle Centers of Bothell', note: 'On the front steps', key: true },
  { name: 'Kenmore Shores', note: 'Boats, jet skis and yachts', key: true },
];
/** Where the map can take you at once, by name; `keyPlaces` knows the spot. */
export const placed = STARTS.filter((s) => !s.key);
STARTS[0].bay = true;
export const HELPS = { off: 'Off', light: 'Light', full: 'Full' };
const FIRST = { local: false, name: '', start: 0, time: 'day', snow: 'auto', lights: true, quality: 'high', look: 'natural', shadows: true, trees: true, traffic: 1, people: 1, view: 1, scale: 1, auto: true, labels: true, hints: true, meter: false, sound: 0.6, mouse: 1, detail: true, help: 'light', abs: true, tc: true, esc: true, manual: false, smooth: true };
const CHOICE = { time: TIMES, snow: SNOWFALL, quality: QUALITY, look: LOOKS, help: HELPS }, RANGE = { traffic: [0, 2], people: [0, 1.5], view: [0.4, 1.6], scale: [0.5, 1.5], sound: [0, 1], mouse: [0.3, 2.5] };
/** Stored settings, with anything unusable replaced by the default. The v1.0 car choice stays, because save.js upgrades it. */
export function cleanSettings(v) {
  const o = { ...FIRST }; if (!v || typeof v !== 'object') return o; for (const k of ['car', 'paint']) if (typeof v[k] === 'string') o[k] = v[k];
  for (const k of Object.keys(FIRST)) { const q = v[k]; if (typeof q !== typeof FIRST[k]) continue; if (CHOICE[k] ? !Object.hasOwn(CHOICE[k], q) : k === 'start' ? !Object.hasOwn(STARTS, q) : RANGE[k] && !(q >= RANGE[k][0] && q <= RANGE[k][1])) continue; o[k] = k === 'name' ? q.slice(0, 16) : q; } return o;
}
let saved = {}; try { saved = JSON.parse(localStorage.getItem('northshore') || '{}'); } catch { /* first run */ }
export const S = cleanSettings(saved);
/** The driver aids in the form CarSim.setOptions takes. */
export const driving = () => ({ help: S.help, abs: S.abs, tc: S.tc, esc: S.esc, manual: S.manual, smooth: S.smooth });
export const keep = () => { try { localStorage.setItem('northshore', JSON.stringify(S)); } catch { /* private mode */ } };
