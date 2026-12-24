// South, west, north, east. All of Bothell plus five nearby high schools.
export const BBOX = [47.728, -122.262, 47.832, -122.148];
// World origin: the middle of the UW Bothell / Cascadia College campus.
export const ORIGIN = [47.7603, -122.1915];
export const DEM_Z = 14;

const R = 6378137, D = Math.PI / 180;
const kx = R * D * Math.cos(ORIGIN[0] * D), kz = 111190;
/** lat/lon to metres. x is east, z is south. */
export const project = (lat, lon) => [(lon - ORIGIN[1]) * kx, -(lat - ORIGIN[0]) * kz];
export const unproject = (x, z) => [ORIGIN[0] - z / kz, ORIGIN[1] + x / kx];

export const tileXY = (lat, lon) => {
  const n = 2 ** DEM_Z;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2) * n];
};
export function demTiles() {
  const [x0, y1] = tileXY(BBOX[0] - 0.002, BBOX[1] - 0.003).map(Math.floor);
  const [x1, y0] = tileXY(BBOX[2] + 0.002, BBOX[3] + 0.003).map(Math.floor);
  const out = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ x, y });
  return out;
}
