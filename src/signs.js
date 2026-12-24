// Sign catalogue shared by the map compiler, the chunk workers and the renderer. No DOM and no three.js here.
// Sizes are metres and follow the public US MUTCD conventions for conventional roads.

/** Atlas cells, in drawing order. */
export const CELLS = ['stop', 'allway', 'yield', ...[15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((n) => `speed${n}`), 'onewayL', 'onewayR', 'noenter', 'wrongway', 'merge', 'signalahead', 'stopahead', 'curveL', 'curveR',
  ...[10, 15, 20, 25, 30, 35, 40, 45].map((n) => `adv${n}`), 'ped', 'arrow', 'schoolx', 'schoolspeed', 'endschool', 'hump', 'noleft', 'noright'];
export const CELL_ID = Object.fromEntries(CELLS.map((c, i) => [c, i]));
export const ATLAS = { cols: 8, rows: 6, px: 256 };

/** Sign types stored in world.json as numbers. Append only: the order is part of the file format. */
export const SIGN = { STOP: 0, YIELD: 1, SPEED: 2, ONEWAY_L: 3, ONEWAY_R: 4, NO_ENTRY: 5, WRONG_WAY: 6, MERGE: 7, SIGNAL_AHEAD: 8, STOP_AHEAD: 9, CURVE_L: 10, CURVE_R: 11, PED: 12, SCHOOL_CROSSING: 13, SCHOOL_ZONE: 14, END_SCHOOL: 15, HUMP: 16, NO_LEFT: 17, NO_RIGHT: 18 };
export const SIGN_NAMES = Object.keys(SIGN);

/** Panels of one sign: [atlas cell, width, height, height of the centre above ground]. `value` is a speed, or 1 for ALL WAY. */
export function panels(type, value) {
  switch (type) {
    case SIGN.STOP: return value ? [['stop', 0.76, 0.76, 2.5], ['allway', 0.46, 0.16, 2.02]] : [['stop', 0.76, 0.76, 2.5]];
    case SIGN.YIELD: return [['yield', 0.92, 0.8, 2.5]];
    case SIGN.SPEED: return [[`speed${value}`, 0.62, 0.78, 2.5]];
    case SIGN.ONEWAY_L: return [['onewayL', 0.92, 0.31, 2.45]];
    case SIGN.ONEWAY_R: return [['onewayR', 0.92, 0.31, 2.45]];
    case SIGN.NO_ENTRY: return [['noenter', 0.76, 0.76, 2.5]];
    case SIGN.WRONG_WAY: return [['wrongway', 0.92, 0.61, 2.4]];
    case SIGN.MERGE: return [['merge', 1.25, 1.25, 2.75]];
    case SIGN.SIGNAL_AHEAD: return [['signalahead', 1.08, 1.08, 2.65]];
    case SIGN.STOP_AHEAD: return [['stopahead', 1.08, 1.08, 2.65]];
    case SIGN.CURVE_L: case SIGN.CURVE_R: return [[type === SIGN.CURVE_L ? 'curveL' : 'curveR', 1.08, 1.08, 2.75], [`adv${value}`, 0.46, 0.46, 1.95]];
    case SIGN.PED: return [['ped', 1.08, 1.08, 2.75], ['arrow', 0.61, 0.31, 2.02]];
    case SIGN.SCHOOL_CROSSING: return [['schoolx', 0.92, 0.92, 2.65], ['arrow', 0.61, 0.31, 2]];
    case SIGN.SCHOOL_ZONE: return [['schoolspeed', 0.62, 1.24, 2.45]];
    case SIGN.END_SCHOOL: return [['endschool', 0.62, 0.78, 2.5]];
    case SIGN.HUMP: return [['hump', 0.92, 0.92, 2.6]];
    case SIGN.NO_LEFT: return [['noleft', 0.62, 0.62, 2.5]];
    case SIGN.NO_RIGHT: return [['noright', 0.62, 0.62, 2.5]];
    default: return [];
  }
}
export const signTop = (type, value) => Math.max(...panels(type, value).map((p) => p[3] + p[2] / 2)) - 0.04;

const WORDS = { Northeast: 'NE', Northwest: 'NW', Southeast: 'SE', Southwest: 'SW', North: 'N', South: 'S', East: 'E', West: 'W', Street: 'St', Avenue: 'Ave', Road: 'Rd', Drive: 'Dr', Place: 'Pl', Court: 'Ct', Lane: 'Ln', Boulevard: 'Blvd', Highway: 'Hwy', Parkway: 'Pkwy', Circle: 'Cir', Terrace: 'Ter' };
/** "Northeast 185th Street" -> "NE 185th St", as on the real blades. The last remaining word is never shortened away. */
export function bladeText(name) { const w = name.split(' '); if (w.length < 2) return name; return w.map((s, i) => (WORDS[s] && !(i === 0 && w.length === 2 && !/^(North|South|East|West)/.test(s)) ? WORDS[s] : s)).join(' '); }
/** Blade width in metres for a 23 cm tall plate. */
export const bladeWidth = (name) => Math.min(1.5, Math.max(0.55, 0.16 + 0.093 * bladeText(name).length));
export const BLADE_H = 0.23;
