# ROOT CAUSE REPORT — NAMMA DRIVE 4D

## Summary of Inspected Evidence

Both original OpenStreetMap files in `public/maps/original/` were inspected and verified mathematically:

- `export.geojson`: **829,791 bytes** (GeoJSON FeatureCollection, 738 features)
- `map_(2).osm`: **4,486,107 bytes** (OSM XML, 17,733 nodes, 988 ways, 53 relations)
- Merged processed dataset (`public/maps/processed/`): **777 roads, 55 buildings, 5 shops, 86 amenities, 73 terrain features, 20 mapped places**
- Reference villages found: **Gudde Angadi** (`13.5819305, 74.7962327` → `(-1118.8, -193.2)`), **Bidkal Katte** (`13.5784603, 74.8169117` → `(1118.8, 193.2)`). Origin = centroid `(13.5801954, 74.8065722)`.
- Screenshot GPS coordinate `13.63098°N, 74.73737°E` corresponds to **`(-7488.2 m, -5653.3 m)`**, **77 m from Basruru** (~9.38 km NW of the origin).

---

## Verified Root Causes

### 1. CRITICAL — Inverted Triangle Winding (100% Backface-Culled Roads & Rivers)
In [RoadGenerator.js](file:///d:/carspeed/src/map/RoadGenerator.js) (`buildRibbon`) and [TerrainGenerator.js](file:///d:/carspeed/src/map/TerrainGenerator.js) (`buildStreamRibbon`):
- Triangles were indexed as `[a, a + 2, a + 1, a + 1, a + 2, a + 3]`.
- Cross-product check for a northbound road (`t = (0, 0, -1)`, right normal `n = (+1, 0, 0)`):
  - `(v(a+2) - v(a)) × (v(a+1) - v(a)) = (0, 0, -1) × (+1, 0, 0) = (0, -1, 0)` (**facing straight DOWN**).
- Because Three.js defaults to `THREE.FrontSide` culling, **all 777 road ribbons, shoulders, edge markings, center dashes, and all 19 rivers/streams were completely invisible from above**.
- Meanwhile, [Minimap.js](file:///d:/carspeed/src/ui/Minimap.js) drew Canvas 2D strokes directly (unaffected by winding), so roads appeared on the minimap while the 3D scene looked like empty green terrain.

### 2. CRITICAL — Hardcoded Origin Distance Cutoffs Left Outer Villages Completely Empty
Even though the user could jump to **Basruru** (`13.63098°N, 74.73737°E`, ~9.38 km from origin), **Kundapura**, **Koteshwara**, **Koni**, etc., every scenery generator filtered strictly by distance from `(0, 0)`:
- `BuildingGenerator.js`: procedural houses skipped beyond `2200 m` from `(0, 0)`.
- `ShopGenerator.js`: decorative Kannada shops skipped beyond `650 m` from `(0, 0)`.
- `VegetationSystem.js`: `InstancedMesh` palms skipped beyond `2200 m` from `(0, 0)`.
- `RoadGenerator.js`: streetlights stopped beyond `2600 m` and puddles beyond `1800 m` from `(0, 0)`.
- Result: jumping to Basruru (`9,383 m` from origin) produced zero houses, zero shops, zero palms, zero streetlights — and with culled roads, only an empty green plane.

### 3. MEDIUM — Road-Layer Vertical Separation, Asphalt Visibility & Camera Framing
- `buildRibbon()` vertex normals were hard-pushed `(0, 1, 0)` while triangles faced `-Y`; fixing winding to `[a, a + 1, a + 2, a + 1, a + 3, a + 2]` plus `side: THREE.DoubleSide`, `polygonOffset`, and cleaner vertical layering (`terrain = 0.00`, `shoulder = 0.04`, `road = 0.08`, `markings = 0.105`) ensures zero Z-fighting and sharp visibility.
- `RoadSpawnSystem` should also pick the nearest wide connected road (preferring `tier >= 1`) and **immediately snap** the chase camera (`5–8 m` behind, `3.2 m` up, looking `12 m` ahead down the road) instead of slowly lerping from `(0, 0, 0)`.
- `TerrainGenerator` flat polygons should also use `side: THREE.DoubleSide` so clockwise OSM rings never cull.

### 4. DIAGNOSTIC NOTE — `Molahalli` Coverage
- `map_(2).osm` and `export.geojson` contain **`Gudde Angadi`** (`place=village`), **`Bidkal Katte`** (`place=village`), and **`Molahalli Block`** (label inside `export.geojson`), plus 18 nearby mapped towns/villages. All real coordinates are preserved with zero invented coordinates.
