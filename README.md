# NAMMA DRIVE 4D — Drive Through Your Own Village

A browser-based open-world 4D Indian village car driving simulator built with **Three.js**, **Vite**, **Vanilla JavaScript**, and real **OpenStreetMap** data for the **Gudde Angadi · Molahalli · Bidkal Katte · Kundapura** corridor.

> **OpenStreetMap Attribution**: © OpenStreetMap contributors, licensed under **ODbL 1.0** (`https://www.openstreetmap.org/copyright`). Original attached source files are preserved untouched under `public/maps/original/`. No Google Maps imagery is scraped or used.

## 4D Concept

1. **Spatial 3D World**: Real merged OpenStreetMap road network (777 roads), 55 mapped building footprints, 5 mapped shops, 86 amenities, 73 rivers/streams/wetlands/forests, and procedural coastal Karnataka scenery (coconut palms, areca nut palms, Mangalore-tiled houses, compound walls, Kannada signboards).
2. **Dynamic Time**: 24-hour clock with Morning/Afternoon/Evening/Sunset/Night transitions, moving sun & moon lighting, streetlights glowing at dusk, automatic headlights, adjustable speed & pause controls.
3. **Dynamic Weather**: Clear, Cloudy, Rain (animated raindrops, wet reflective asphalt, puddles, reduced tyre grip), Fog, and Wind (swaying palm crowns), plus intensity slider & auto weather mode.
4. **Interactive Simulation**: Fixed-timestep physics (`1/60s`), speed-sensitive steering, handbrake drift, solid building/tree/traffic collisions, 4 camera modes (Third Person, Bonnet, Driver interior view, Cinematic), AI road-graph traffic (cars, auto-rickshaws, bikes, buses, goods vehicles), procedural Web Audio soundscape, real-time minimap, and full-screen village map with fast travel.

## Map Source & Preprocessing Report

Both original attached files are preserved under `public/maps/original/`:
- **`export.geojson`** (810.3 KB, GeoJSON FeatureCollection — 738 features)
- **`map_(2).osm`** (4,381.0 KB, OSM XML — 17,733 nodes, 988 ways, 53 relations; declared bounds `13.55389..13.63156, 74.67802..74.83037`)

Running `npm run map:preprocess` merges complementary data and deduplicates **675 overlapping OSM IDs** into `public/maps/processed/`:
- `roads.geojson`: **777** roads
- `buildings.geojson`: **55** building footprints
- `shops.geojson`: **5** mapped shops
- `amenities.geojson`: **86** mapped amenities (including 4 bus stops)
- `terrain.geojson`: **73** rivers, streams, wetlands, forests, water bodies
- `map-metadata.json`: origin, bounds, merge stats, and **20 mapped places** (including **Gudde Angadi** `ಗುಡ್ಡೆಅಂಗಡಿ` and **Bidkal Katte** `ಬಿದ್ಕಲ್ ಕಟ್ಟೆ`)

*Note*: No elevation/DEM dataset was present in the source files, so terrain uses a flat metric plane (`1 unit ≈ 1 metre`). A few roadside village houses & Kannada shop stalls (`ನಮ್ಮ ಅಂಗಡಿ`, `ಶ್ರೀ ಗಣೇಶ್ ಸ್ಟೋರ್ಸ್`, `ಹಳ್ಳಿ ಟೀ ಸ್ಟಾಲ್`, `ಕರ್ನಾಟಕ ಬೇಕರಿ`, `ನಮ್ಮ ಮೊಬೈಲ್ಸ್`) are clearly marked procedural/DEMO decorations and never claimed as real mapped businesses.

## Commands

```powershell
# Install dependencies
npm install

# Inspect original source map files
npm run map:inspect

# Re-run preprocessing & merge pipeline
npm run map:preprocess

# Run automated Vitest tests
npm test

# Start development server (LAN accessible)
npm run dev -- --host 0.0.0.0

# Build for production
npm run build
npm run preview
```

## Controls

### Desktop
| Key | Action |
|---|---|
| `W / A / S / D` or Arrow Keys | Drive & steer |
| `Space` | Handbrake |
| `C` | Cycle camera (Third Person / Bonnet / Driver / Cinematic) |
| `H` | Toggle headlights |
| `M` | Full-screen map & village fast travel |
| `E` | 4D Environment (Time & Weather) panel |
| `R` | Reset car to nearest mapped road |
| `P / Esc` | Pause / Back |
| Mouse drag / scroll | Orbit camera & zoom |

### Mobile
Multi-touch steering (`◀` / `▶`), `GAS`, `BRK`, `HB` handbrake, camera, lights, horn, reset, map, and pause buttons.

## Known Limitations
- Because no DEM elevation data was present in the OSM files, the ground is flat.
- Real OSM coverage in rural areas contains sparse mapped shops/buildings; decorative coastal Karnataka village houses and clearly tagged DEMO stalls fill out the visual feel beside roads without altering real footprints or claiming fictional businesses are real.
- Browser automated visual verification was unavailable in this environment because Chrome remote debugging was not active.
