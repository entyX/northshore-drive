// What particular buildings really look like. Shapes and heights come from the map and the laser scans; this adds materials,
// storeys and window rhythm. Facts come from published descriptions and from openly licensed photos on Wikimedia Commons
// (looked at, not copied): Cascadia Building 2 and the West Garage by Joe Mabel, campus views from Group 20.
// Downtown: City Hall in 2020 and 2022, the Anderson School, and the police station by SounderBruce.
// Schools: Bothell High School, North Creek High School in 2017 and Inglemoor's performing arts centre.
// Woodinville High School's entrance and Bothell Library, one photo each: the sides not in the photos are guesses in the same materials.
//   wall, frame, band   colours of the wall, window frames and thin stripes
//   win                 [window width, gap, panes, height] in metres
//   floors              storeys above the main ground level
//   struts, over        steel struts under a sloping roof, and how far that roof sticks out
//   siding              metal cladding under the high edge of a sloping roof
//   as                  draw it with another building type's rules
//   curtain             glass wall on long upper walls, in this colour between the panes
//   plinth, base        height and colour of a raised base with small windows
//   cornice             colour of the band along the top; stripe is how tall the thin stripes are
//   skin, low           wall surface (brick, stone, siding, panel, metal), and [colour, surface, height] of a different lower wall
//   accent              colour of some short wall sections, floor to roof
//   lobby               width of a tall glass front at the main door
//   gate                a glass entrance on one line: [from x, z, to x, z, height, colour of the panel beside it], in metres from the map's origin
//   arch                the top storey has round-headed windows
//   roof, hips          roof colour, and hipped roofs on top: [east, south, half width, half depth, height, turn] from the middle
const BROWN = 0x745a4b, TAN = 0xb79d80, SILVER = 0xb4b8b6;
const FIRST = { wall: BROWN, band: TAN, frame: SILVER, win: [2.1, 1.35, 2, 2.35], struts: true, over: 1.9, siding: 0x7f898d }; // the 2000 campus
// The high schools' buildings mostly have no name on the map, so these are found by their middle, in metres from the map's origin.
const BOTHELL_HS = { wall: 0x93a1ad, skin: 'siding', low: [0x8f897e, 'stone', 4.1], frame: 0x4d6a86, win: [2.7, 1.3, 3, 1.9], cornice: 0xd5d9da, lobby: 10 };
const NORTH_CREEK = { wall: 0xc9c9c3, skin: 'panel', low: [0x4a4644, 'brick', 4.2], accent: 0x45413f, frame: 0x2f3336, win: [1.5, 1.7, 1, 2.6], cornice: 0x3a3a3a, lobby: 12 };
const WOODINVILLE = { wall: 0x64807d, skin: 'metal', low: [0x7a6455, 'brick', 3.6], accent: 0xb9ad9c, frame: 0xcfd4d2, win: [2.6, 1.5, 3, 1.6], cornice: 0xdadcd8, lobby: 11 };
export const LANDMARKS = [
  [/\((UW1|UW2)\)$|^CC[12]$|^Library [12]$|^Library Annex$/, FIRST],
  [/^(CC3|Discovery Hall)/, { wall: BROWN, band: TAN, frame: SILVER, win: [2.6, 1.1, 3, 2.4] }],
  [/^Innovation Hall/, { wall: 0x84614f, floors: 4, fins: true, frame: 0x54585a }],
  [/^(North|South) Parking Garage$/, { mesh: true }],
  [/^Bothell City Hall$/, { as: 2, wall: 0xa86c56, frame: 0xd3dbd8, win: [4.2, 1.5, 3, 2.2], curtain: 0x9fc6ba, cornice: 0xa8a49a }],
  [/^McMenamins Anderson School$/, { wall: 0x875346, frame: 0xf0ede4, win: [3.5, 0.55, 3, 2.5], floors: 2, plinth: 1.5, base: 0xddd6c6, cornice: 0xece7da }],
  [/^Bothell Police Department$/, { as: 2, wall: 0x9f7665, frame: 0x3a4a52, win: [1.2, 1.25, 1, 2.1], floors: 3, band: 0xd8ccb6, stripe: 0.32, arch: true, cornice: 0xc3c8c5, roof: 0x64897a, hips: [[1, -6, 10.5, 14.5, 3.4, 0.05], [-5.5, 14.5, 5.5, 5.5, 3.8, 0.05]] }],
  [[[-2070, -70], [-2047, 42], [-2114, 147], [-2150, 94]], BOTHELL_HS],
  [[[745, -7249], [642, -7124], [637, -7176]], NORTH_CREEK],
  [[[2278, -1260]], { ...WOODINVILLE, gate: [2217.7, -1220.3, 2225, -1217.1, 8, 0x7c3238] }],
  [[[2173, -1148]], WOODINVILLE],
  [[[2297, -1282]], { ...WOODINVILLE, wall: 0xb9ad9c, skin: 'siding', accent: 0x64807d }],
  [/^Bothell Library$/, { wall: 0x8d6459, skin: 'brick', frame: 0xaab2af, win: [1.1, 2.3, 1, 1.1], cornice: 0xc9a897, lobby: 13 }],
  [/^Northshore Concert Hall$/, { wall: 0x565b5f, skin: 'metal', frame: 0x33373a, win: [1, 4.6, 1, 2.6], cornice: 0xb98a5c, lobby: 15 }],
];
