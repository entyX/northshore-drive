// What particular buildings really look like. Shapes and heights come from the map and the laser scans; this adds materials,
// storeys and window rhythm. Facts come from published descriptions and from openly licensed photos on Wikimedia Commons
// (looked at, not copied): Cascadia Building 2 and the West Garage by Joe Mabel, campus views from Group 20.
//   wall, frame, band   colours of the wall, window frames and thin stripes
//   win                 [window width, gap, panes, height] in metres
//   floors              storeys above the main ground level
//   struts, over        steel struts under a sloping roof, and how far that roof sticks out
//   siding              metal cladding under the high edge of a sloping roof
const BROWN = 0x745a4b, TAN = 0xb79d80, SILVER = 0xb4b8b6;
const FIRST = { wall: BROWN, band: TAN, frame: SILVER, win: [2.1, 1.35, 2, 2.35], struts: true, over: 1.9, siding: 0x7f898d }; // the 2000 campus
export const LANDMARKS = [
  [/\((UW1|UW2)\)$|^CC[12]$|^Library [12]$|^Library Annex$/, FIRST],
  [/^(CC3|Discovery Hall)/, { wall: BROWN, band: TAN, frame: SILVER, win: [2.6, 1.1, 3, 2.4] }],
  [/^Innovation Hall/, { wall: 0x84614f, floors: 4, fins: true, frame: 0x54585a }],
  [/^(North|South) Parking Garage$/, { mesh: true }],
];
