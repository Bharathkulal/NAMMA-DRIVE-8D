import { GeoProjection } from './projection.js';

/**
 * Road width, marking, and shoulder defaults per OpenStreetMap highway class.
 */
export const ROAD_STYLES = {
  motorway: { width: 14.0, shoulder: 2.0, footpath: 0, centerDash: true, doubleLine: true, barrier: true, tier: 4 },
  trunk: { width: 11.4, shoulder: 1.6, footpath: 1.8, centerDash: true, doubleLine: true, barrier: true, tier: 4 },
  trunk_link: { width: 7.4, shoulder: 1.0, footpath: 0, centerDash: false, doubleLine: false, barrier: true, tier: 3 },
  primary: { width: 9.8, shoulder: 1.2, footpath: 1.8, centerDash: true, doubleLine: false, barrier: false, tier: 3 },
  primary_link: { width: 7.0, shoulder: 0.9, footpath: 1.2, centerDash: false, doubleLine: false, barrier: false, tier: 2 },
  secondary: { width: 8.6, shoulder: 1.0, footpath: 1.6, centerDash: true, doubleLine: false, barrier: false, tier: 3 },
  secondary_link: { width: 6.6, shoulder: 0.8, footpath: 1.0, centerDash: false, doubleLine: false, barrier: false, tier: 2 },
  tertiary: { width: 7.4, shoulder: 0.8, footpath: 1.4, centerDash: true, doubleLine: false, barrier: false, tier: 2 },
  unclassified: { width: 6.0, shoulder: 0.7, footpath: 0.9, centerDash: false, doubleLine: false, barrier: false, tier: 1 },
  residential: { width: 5.4, shoulder: 0.65, footpath: 0.8, centerDash: false, doubleLine: false, barrier: false, tier: 1 },
  living_street: { width: 4.8, shoulder: 0.5, footpath: 0, centerDash: false, doubleLine: false, barrier: false, tier: 1 },
  service: { width: 4.4, shoulder: 0.4, footpath: 0, centerDash: false, doubleLine: false, barrier: false, tier: 0 },
};

export function getRoadStyle(highwayType) {
  return ROAD_STYLES[highwayType] || ROAD_STYLES.residential;
}

/**
 * Computes the bounding center of a GeoJSON FeatureCollection if metadata.center is absent.
 */
function inferCenter(geojson) {
  if (geojson?.metadata?.center?.lat && geojson?.metadata?.center?.lon) {
    return geojson.metadata.center;
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  const visitCoord = (c) => {
    if (!Array.isArray(c) || c.length < 2) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') {
      if (c[0] < minLon) minLon = c[0];
      if (c[0] > maxLon) maxLon = c[0];
      if (c[1] < minLat) minLat = c[1];
      if (c[1] > maxLat) maxLat = c[1];
    } else {
      for (const child of c) visitCoord(child);
    }
  };

  for (const f of geojson.features || []) {
    if (f.geometry?.coordinates) visitCoord(f.geometry.coordinates);
  }

  if (!isFinite(minLat)) {
    return { lat: 13.6272, lon: 74.6912 };
  }
  return {
    lat: (minLat + maxLat) * 0.5,
    lon: (minLon + maxLon) * 0.5,
  };
}

/**
 * Quantizes local coordinates for reliable junction topology detection even when
 * custom GeoJSON files don't include OSM nodeIds.
 */
function coordKey(x, z) {
  return `${Math.round(x * 2)}_${Math.round(z * 2)}`;
}

/**
 * Converts a raw GeoJSON FeatureCollection into normalized local Cartesian map data:
 *  - roads[]       (projected polylines with style, length, names)
 *  - junctions[]   (detected intersections with connected road degrees & max width)
 *  - buildings[]   (projected footprints, centroid, size, category, tags)
 *  - landuse[]     (fields, orchards, water, wood)
 *  - pois[]        (real or demo POIs: bus stops, shops, schools, hospitals, auto stands, bumps)
 *  - bounds        ({ minX, maxX, minZ, maxZ, width, depth })
 *  - spawn         ({ x, z, heading }) safe starting spot on the widest central road
 */
export function parseGeoJSONMap(geojson, fallbackMeta = {}) {
  const center = inferCenter(geojson);
  const projection = new GeoProjection(center.lat, center.lon);

  const meta = {
    id: geojson.metadata?.id || fallbackMeta.id || 'custom-geojson',
    name: geojson.metadata?.name || fallbackMeta.name || 'Imported Map',
    source: geojson.metadata?.source || (fallbackMeta.isCustom ? 'Local GeoJSON Import' : 'OpenStreetMap'),
    isFictional: Boolean(geojson.metadata?.isFictional ?? fallbackMeta.isFictional ?? false),
    attribution:
      geojson.metadata?.attribution ||
      (fallbackMeta.isCustom
        ? 'Custom imported GeoJSON dataset'
        : '© OpenStreetMap contributors (ODbL 1.0)'),
    center,
  };

  const roads = [];
  const buildings = [];
  const landuse = [];
  const pois = [];
  const speedBreakers = [];
  const crossings = [];

  const nodeUseCount = new Map();
  const nodeMeta = new Map();

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const trackBound = (x, z) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  };

  for (const feature of geojson.features || []) {
    const props = feature.properties || {};
    const geom = feature.geometry;
    if (!geom || !geom.coordinates) continue;

    // ROADS (LineString)
    if (geom.type === 'LineString' && props.highway) {
      const style = getRoadStyle(props.highway);
      const pts = [];
      for (let i = 0; i < geom.coordinates.length; i++) {
        const [lon, lat] = geom.coordinates[i];
        const p = projection.toLocal(lat, lon);
        // Deduplicate near-identical consecutive points
        if (pts.length > 0) {
          const prev = pts[pts.length - 1];
          if (Math.hypot(p.x - prev.x, p.z - prev.z) < 0.4) continue;
        }
        pts.push(p);
        trackBound(p.x, p.z);

        const nid = props.nodeIds?.[i] ? `osm_${props.nodeIds[i]}` : coordKey(p.x, p.z);
        nodeUseCount.set(nid, (nodeUseCount.get(nid) || 0) + 1);
        const existing = nodeMeta.get(nid) || { x: p.x, z: p.z, maxWidth: 0, maxTier: 0, degree: 0, roads: [] };
        existing.x = p.x;
        existing.z = p.z;
        existing.maxWidth = Math.max(existing.maxWidth, style.width);
        existing.maxTier = Math.max(existing.maxTier, style.tier);
        existing.degree += 1;
        existing.roads.push(roads.length);
        nodeMeta.set(nid, existing);
      }

      if (pts.length < 2) continue;

      let length = 0;
      for (let i = 1; i < pts.length; i++) {
        length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }

      roads.push({
        id: feature.id || `road_${roads.length}`,
        name: props.name || null,
        nameKn: props['name:kn'] || null,
        type: props.highway,
        style,
        points: pts,
        length,
      });
    }

    // BUILDINGS (Polygon)
    else if (geom.type === 'Polygon' && props.building) {
      const ring = geom.coordinates[0] || [];
      if (ring.length < 4) continue;
      const pts = [];
      let cx = 0;
      let cz = 0;
      const count = ring.length - 1;
      for (let i = 0; i < count; i++) {
        const [lon, lat] = ring[i];
        const p = projection.toLocal(lat, lon);
        pts.push(p);
        cx += p.x;
        cz += p.z;
        trackBound(p.x, p.z);
      }
      cx /= count;
      cz /= count;

      // Compute oriented bounding box approx (width, depth, angle)
      let bMinX = Infinity;
      let bMaxX = -Infinity;
      let bMinZ = Infinity;
      let bMaxZ = -Infinity;
      for (const p of pts) {
        if (p.x < bMinX) bMinX = p.x;
        if (p.x > bMaxX) bMaxX = p.x;
        if (p.z < bMinZ) bMinZ = p.z;
        if (p.z > bMaxZ) bMaxZ = p.z;
      }

      buildings.push({
        id: feature.id || `bldg_${buildings.length}`,
        name: props.name || null,
        type: props.building,
        shop: props.shop || null,
        amenity: props.amenity || null,
        levels: Math.max(1, Math.min(5, Number(props['building:levels']) || (props.building === 'commercial' ? 2 : 1))),
        isFictional: Boolean(props.fictional || meta.isFictional),
        points: pts,
        center: { x: cx, z: cz },
        radius: Math.max(bMaxX - bMinX, bMaxZ - bMinZ) * 0.52,
      });
    }

    // LANDUSE / NATURAL (Polygon)
    else if (geom.type === 'Polygon' && (props.landuse || props.natural)) {
      const ring = geom.coordinates[0] || [];
      if (ring.length < 4) continue;
      const pts = ring.slice(0, ring.length - 1).map(([lon, lat]) => {
        const p = projection.toLocal(lat, lon);
        trackBound(p.x, p.z);
        return p;
      });
      landuse.push({
        type: props.landuse || props.natural,
        name: props.name || null,
        points: pts,
      });
    }

    // POIs & STREET FEATURES (Point)
    else if (geom.type === 'Point') {
      const [lon, lat] = geom.coordinates;
      const p = projection.toLocal(lat, lon);
      trackBound(p.x, p.z);

      if (props.traffic_calming) {
        speedBreakers.push({ x: p.x, z: p.z, name: props.name || 'Speed Breaker' });
        continue;
      }
      if (props.highway === 'crossing') {
        crossings.push({ x: p.x, z: p.z });
        continue;
      }

      const category =
        props.highway === 'bus_stop'
          ? 'bus_stop'
          : props.shop || props.amenity || props.place || 'poi';

      if (category === 'town' || category === 'village' || category === 'suburb') {
        continue;
      }

      pois.push({
        id: feature.id || `poi_${pois.length}`,
        name: props.name || formatCategoryLabel(category),
        nameKn: props['name:kn'] || null,
        category,
        isFictional: Boolean(props.fictional || meta.isFictional),
        x: p.x,
        z: p.z,
      });
    }
  }

  // Extract junctions (nodes shared by 2+ roads or with degree >= 3)
  const junctions = [];
  for (const [id, info] of nodeMeta.entries()) {
    if (info.degree >= 2) {
      junctions.push({ id, ...info });
    }
  }

  // Fallback bounds if map is sparse
  if (!isFinite(minX)) {
    minX = -200;
    maxX = 200;
    minZ = -200;
    maxZ = 200;
  }

  const bounds = {
    minX,
    maxX,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
  };

  // Pick a great spawn point near the map center on the widest/main road
  const spawn = chooseSpawnPoint(roads, bounds);

  return {
    meta,
    projection,
    roads,
    junctions,
    buildings,
    landuse,
    pois,
    speedBreakers,
    crossings,
    bounds,
    spawn,
  };
}

function formatCategoryLabel(cat) {
  return String(cat || 'Place')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function chooseSpawnPoint(roads, bounds) {
  if (roads.length === 0) {
    return { x: 0, z: 0, heading: 0 };
  }

  let bestScore = -Infinity;
  let best = { x: 0, z: 0, heading: 0 };

  for (const road of roads) {
    if (road.points.length < 2) continue;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 6) continue;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const distCenter = Math.hypot(mx - bounds.centerX, mz - bounds.centerZ);
      const score = road.style.tier * 60 + Math.min(segLen, 40) - distCenter * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = {
          x: mx,
          z: mz,
          heading: Math.atan2(b.x - a.x, b.z - a.z),
        };
      }
    }
  }

  return best;
}

/**
 * Fetches and parses a location map URL, gracefully falling back if missing.
 */
export async function loadLocationMap(locationConfig) {
  try {
    const res = await fetch(locationConfig.mapUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const geojson = await res.json();
    const roadCount = (geojson.features || []).filter((f) => f.properties?.highway && f.geometry?.type === 'LineString').length;
    if (roadCount < 3 && locationConfig.fallbackUrl) {
      throw new Error('Selected map extract has too few roads; loading demo fallback.');
    }
    return parseGeoJSONMap(geojson, locationConfig);
  } catch (err) {
    if (locationConfig.fallbackUrl) {
      console.warn(`Falling back to demo map for ${locationConfig.name}:`, err.message);
      const res = await fetch(locationConfig.fallbackUrl);
      const demo = await res.json();
      return parseGeoJSONMap(demo, {
        ...locationConfig,
        name: `${locationConfig.name} (Demo Fallback)`,
        isFictional: true,
        source: 'Fictional Demo Fallback',
      });
    }
    throw err;
  }
}
