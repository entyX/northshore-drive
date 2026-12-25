# Northshore Drive

A game about driving and walking in the real Bothell, Washington: the shared UW Bothell / Cascadia College campus, the whole city, and Bothell, Inglemoor, Innovation Lab, North Creek and Woodinville high schools.

## Play

**In your browser:** https://entyx.github.io/northshore-drive/ (a computer with a keyboard or gamepad)

**On your own machine:**

```
npm install     # first time only
npm start
```

It opens in your browser. Once installed it works offline.

You start on foot on campus. Walk up to a car and get in, or take one from the **Garage** in the menu.

| Key | On foot | In a car |
| --- | --- | --- |
| W A S D / arrows | Walk | Drive |
| Shift | Run | |
| Space | Jump | Handbrake |
| E | Get in, or hold to try a parked car | Gear up, with manual gears on |
| Q | | Gear down, with manual gears on |
| F | Leave a lock | Get out, once stopped |
| R | Back to a clear spot | Back to the road |
| L / H | | Lights / horn |

| Key | Anywhere |
| --- | --- |
| N | Go to an address |
| M | Map, search, routes |
| C | Camera |
| G / V / T | Graphics quality / visual style / time and weather |
| Esc | Menu |

Move the mouse to look around. Standard gamepads work too: on-screen prompts show the pad's buttons while you use one. Steering help, anti-lock brakes, traction and stability control, and manual gears are under **Driving help** in the menu.

## Cars, garage and saves

- There are 23 vehicles, from a Honda Fit to a school bus, with real names and published weight, power and size. The body shapes are our own.
- Everyday cars are free: pick one in the garage, or find one waiting at a bay marked **G** on campus and at each high school.
- Rare cars are only found among the parked ones, mostly in big, busy lots. Hold **E** and stop the marker inside the yellow gap. A miss sets off the alarm. Stop the car in a **G** bay to keep it. Until then it cannot be moved by address, map or friend.
- Garage figures are measured from the driving model. Freeplay and Driving each have their own progress, saved in your browser. **Saved game** in the menu exports it to a file and imports it again.

## Modes, laws and police

Choose the mode in the menu.

- **Freeplay:** no traffic laws. Slides earn drift points.
- **Driving:** speeding, red lights, stop signs, crashes and taking cars count when an officer sees them or someone reports them. Stars go from 0 to 5. At one star, pull over for a ticket. Lose the patrol cars and the stars fade. If you are caught, you lose any car that is not yours and start again on foot.

## Go to an address

Press **N**, type an address such as `18115 Campus Way NE`, then press Enter to walk from there or Shift+Enter to drive. Short forms, small typos and other word orders work. If a house number is not known, the game says so and uses the nearest one, or the street itself. The search runs in your browser and nothing you type is sent anywhere.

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
npm run addresses:build   # rebuild the address list; add -- --fetch to download it again
npm test            # map and driving checks
```

To cover a different area, change `BBOX` in `scripts/area.mjs`.

## Layout

- `scripts/` map download and compiler
- `src/chunk-worker.js` builds terrain, roads and buildings off the main thread
- `src/cockpit.js` the view from the driver's seat: dials, turning wheel, map on the dash
- `src/audio.js` all sound, made in code; `src/engine-sound.js` engines, one exhaust pulse per cylinder
- `src/world.js` streams map tiles; `src/materials.js` shaders, sky and visual styles; `src/ground-detail.js` grass blades, gravel and concrete grain up close; `src/foliage.js` fir branches and leaves
- `src/physics.js`, `src/vehicles.js`, `src/traffic.js` driving, cars, traffic, signals, routing
- `src/player.js`, `src/walker.js`, `src/character.js`, `src/camera.js` walking, getting in and out, the figure, cameras
- `src/people.js`, `src/walkers.js`, `src/footpaths.js`, `src/life.js` people on foot and on bikes, how they are drawn, where they walk, benches, tables and crows
- `scripts/footdecks.mjs` fits footbridges, trails and bridge pavements to the finished ground and the road beside them
- `src/shop-names.js`, `src/shop-signs.js` shop names from OpenStreetMap on the fronts they belong to, in our own lettering
- `scripts/guides.mjs`, `src/guide-signs.js`, `src/guides.js` freeway exit signs, ramp signs and route shields from mapped destinations
- `src/walk-signals.js`, `src/walk-time.js` walk signals with countdowns, and the timing people follow
- `src/bodies.js`, `src/fleet.js`, `src/damage.js`, `src/crowd.js` car shapes, the larger fleet, dents, drawing many cars at once
- `src/cars.js`, `src/garage.js`, `src/theft.js`, `src/interact.js` which cars exist, the garage, opening parked cars
- `src/address.js`, `src/arrive.js`, `src/travel.js` address search, safe places to arrive, when travel is allowed
- `src/save.js`, `src/settings.js`, `src/pad.js` progress, settings, gamepad
- `src/net.js`, `src/friends.js` playing with friends
- `src/maps.js`, `src/main.js` maps, HUD, menu and game loop

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Keep that credit visible if you share the game. Elevation: AWS Terrain Tiles (USGS 3DEP and others). Laser scans: USGS 3D Elevation Program. Aerial photos: USDA, USGS The National Map: Orthoimagery. Typeface: Overpass (OFL). Multiplayer connections: PeerJS (MIT). Car makes, models and figures are real and written as plain text; the body shapes are our own. Not affiliated with or endorsed by any vehicle maker or public agency. This project is not affiliated with UW Bothell, Cascadia College or any school shown.
- Campus building materials: descriptions in [UW Magazine](https://magazine.washington.edu/feature/uw-bothell-has-a-place-to-call-home) (brown brick, sloping roofs on struts, wire mesh on the garages) and by [Mithun](https://mithun.com/2025/06/24/converging-pathways/) (Innovation Hall). Shapes and heights are measured from lidar, not copied from drawings.
