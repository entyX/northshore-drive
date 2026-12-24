# Northshore Drive

A driving game set in the real Bothell, Washington: the shared UW Bothell / Cascadia College campus, the whole city, and Bothell, Inglemoor, Innovation Lab, North Creek and Woodinville high schools.

## Play

**In your browser:** https://entyx.github.io/northshore-drive/ (a computer with a keyboard or gamepad)

**On your own machine:**

```
npm install     # first time only
npm start
```

It opens in your browser. Once installed it works offline.

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| W A S D / arrows | Drive | M | Map, search, routes |
| Space | Handbrake | R | Back to the road |
| C | Camera | L / H | Lights / horn |
| G | Graphics quality | V | Visual style |
| T | Time and weather | Esc | Menu |

Drag the mouse to look around. Standard gamepads work too.

## Play with friends

In the menu, choose **Host a game** and send the invite link or the 6-character code. Friends open the link, or type the code and choose **Join**. Up to 8 players.

- There is no game server. Browsers connect directly to the host's browser, so the game ends when the host leaves. Players' browsers can see each other's IP address, as with any direct connection.
- The free PeerJS service introduces the players, and may relay the connection if a network blocks direct ones. It is only contacted when you host or join.
- AI traffic is off during shared games. The host sets the time and weather.

## What is real and what is estimated

- Real, from OpenStreetMap: building footprints, roads, lanes, speed limits, signals, paths, parking, water, parks and place names.
- Real, from public elevation data: the hills.
- Real, measured from public laser scans and aerial photos south of about NE 205th St: building heights, roof shapes, tree positions and heights. Roof and ground colours come from the photos everywhere.
- Estimated: heights of buildings that have no height in OpenStreetMap (most of them, including the campus storeys), facades, colours, yard trees, some street lamps, and bridge heights.

## Updating the map

```
npm run map:fetch   # download fresh source data
npm run map:build   # rebuild public/data (a few seconds)
npm run photo:fetch # download aerial photos (21 MB) and laser scans (2 GB, reduced as they arrive)
npm run measure     # building heights, roofs, trees and ground colour; run after every map:build
npm test            # map and driving checks
```

To cover a different area, change `BBOX` in `scripts/area.mjs`.

## Layout

- `scripts/` map download and compiler
- `src/chunk-worker.js` builds terrain, roads and buildings off the main thread
- `src/world.js` streams map tiles; `src/materials.js` shaders, sky and visual styles
- `src/physics.js`, `src/vehicles.js`, `src/traffic.js` driving, cars, traffic, signals, routing
- `src/net.js` playing with friends
- `src/maps.js`, `src/main.js` maps, HUD, menu and game loop

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Keep that credit visible if you share the game. Elevation: AWS Terrain Tiles (USGS 3DEP and others). Laser scans: USGS 3D Elevation Program. Aerial photos: USDA, USGS The National Map: Orthoimagery. Typeface: Overpass (OFL). Multiplayer connections: PeerJS (MIT). Vehicles are fictional. This project is not affiliated with UW Bothell, Cascadia College or any school shown.
- Campus building materials: descriptions in [UW Magazine](https://magazine.washington.edu/feature/uw-bothell-has-a-place-to-call-home) (brown brick, sloping roofs on struts, wire mesh on the garages) and by [Mithun](https://mithun.com/2025/06/24/converging-pathways/) (Innovation Hall). Shapes and heights are measured from lidar, not copied from drawings.
