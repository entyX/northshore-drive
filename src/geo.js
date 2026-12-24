const kx = (o) => 6378137 * (Math.PI / 180) * Math.cos((o[0] * Math.PI) / 180), kz = 111190;
export const project = (o, lat, lon) => [(lon - o[1]) * kx(o), -(lat - o[0]) * kz];
export const unproject = (o, x, z) => [o[0] - z / kz, o[1] + x / kx(o)];
