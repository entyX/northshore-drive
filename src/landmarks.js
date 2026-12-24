// What particular buildings really look like. Shapes and heights come from the map and the laser scans; this adds materials,
// storeys and window rhythm. Facts come from published descriptions and from openly licensed photos on Wikimedia Commons
// (looked at, not copied): Cascadia Building 2 and the West Garage by Joe Mabel, campus views from Group 20.
// Downtown: City Hall in 2020 and 2022, the Anderson School, and the police station by SounderBruce.
//   wall, frame, band   colours of the wall, window frames and thin stripes
//   win                 [window width, gap, panes, height] in metres
//   floors              storeys above the main ground level
//   struts, over        steel struts under a sloping roof, and how far that roof sticks out
//   siding              metal cladding under the high edge of a sloping roof
//   as                  draw it with another building type's rules
//   curtain             glass wall on long upper walls, in this colour between the panes
//   plinth, base        height and colour of a raised base with small windows
//   cornice             colour of the band along the top; stripe is how tall the thin stripes are
//   arch                the top storey has round-headed windows
//   roof, hips          roof colour, and hipped roofs on top: [east, south, half width, half depth, height, turn] from the middle
const BROWN = 0x745a4b, TAN = 0xb79d80, SILVER = 0xb4b8b6;
const FIRST = { wall: BROWN, band: TAN, frame: SILVER, win: [2.1, 1.35, 2, 2.35], struts: true, over: 1.9, siding: 0x7f898d }; // the 2000 campus
export const LANDMARKS = [
  [/\((UW1|UW2)\)$|^CC[12]$|^Library [12]$|^Library Annex$/, FIRST],
  [/^(CC3|Discovery Hall)/, { wall: BROWN, band: TAN, frame: SILVER, win: [2.6, 1.1, 3, 2.4] }],
  [/^Innovation Hall/, { wall: 0x84614f, floors: 4, fins: true, frame: 0x54585a }],
  [/^(North|South) Parking Garage$/, { mesh: true }],
  [/^Bothell City Hall$/, { as: 2, wall: 0xa86c56, frame: 0xd3dbd8, win: [4.2, 1.5, 3, 2.2], curtain: 0x9fc6ba, cornice: 0xa8a49a }],
  [/^McMenamins Anderson School$/, { wall: 0x875346, frame: 0xf0ede4, win: [3.5, 0.55, 3, 2.5], floors: 2, plinth: 1.5, base: 0xddd6c6, cornice: 0xece7da }],
  [/^Bothell Police Department$/, { as: 2, wall: 0x9f7665, frame: 0x3a4a52, win: [1.2, 1.25, 1, 2.1], floors: 3, band: 0xd8ccb6, stripe: 0.32, arch: true, cornice: 0xc3c8c5, roof: 0x64897a, hips: [[1, -6, 10.5, 14.5, 3.4, 0.05], [-5.5, 14.5, 5.5, 5.5, 3.8, 0.05]] }],
];
