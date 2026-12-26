const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Which homes put winter lights up. Neighbours copy each other, so lit houses come in runs. Used by the tile builder. */
export const lit = (id, x, z) => hash(id, 5) < (hash(Math.floor(x / 90), Math.floor(z / 90)) < 0.4 ? 0.72 : 0.16);
