import { CoordinateConverter } from './CoordinateConverter.js';
import { parseLandmarks } from './LandmarkParser.js';

/**
 * Default road widths (metres) per spec table.
 */
export const ROAD_WIDTH_TABLE = {
  motorway: 12.0,
  motorway_link: 7.5,
  trunk: 10.5,
  trunk_link: 6.5,
  primary: 9.0,
  primary_link: 6.0,
  secondary: 7.0,
  secondary_link: 5.5,
  tertiary: 6.0,
  tertiary_link: 5.0,
  residential: 4.5,
  living_street: 4.2,
  unclassified: 5.0,
  service: 3.5,
  track: 3.0,
  footway: 1.8,
  path: 1.5,
};

export const ROAD_TIER = {
  motorway: 5,
  trunk: 5,
  motorway_link: 4,
  trunk_link: 4,
  primary: 4,
  primary_link: 3,
  secondary: 3,
  secondary_link: 2,
  tertiary: 2,
  tertiary_link: 2,
  unclassified: 1,
  residential: 1,
  living_street: 1,
  service: 0,
  track: 0,
  footway: -1,
  path: -1,
};

export const ROAD_CATEGORIES = {
  national_highway: { label: 'National Highway', shoulderType: 'concrete', hasCurb: false, hasDrain: false },
  state_highway: { label: 'State Highway', shoulderType: 'concrete', hasCurb: false, hasDrain: true },
  town_road: { label: 'Town Road', shoulderType: 'concrete', hasCurb: true, hasDrain: true },
  residential_street: { label: 'Residential Street', shoulderType: 'paved_edge', hasCurb: false, hasDrain: true },
  village_road: { label: 'Village Road', shoulderType: 'mud', hasCurb: false, hasDrain: false },
  unpaved_road: { label: 'Unpaved Road', shoulderType: 'mud', hasCurb: false, hasDrain: false },
};

export function classifyRoad(highwayType, props = {}) {
  const type = String(highwayType || 'residential').toLowerCase();
  const mappedWidth = Number.parseFloat(props.width);
  const hasMeasuredWidth = Number.isFinite(mappedWidth) && mappedWidth >= 2 && mappedWidth <= 30;
  const parsedLanes = Number.parseInt(props.lanes, 10);
  const hasMeasuredLanes = Number.isFinite(parsedLanes) && parsedLanes >= 1 && parsedLanes <= 8;

  const isUnpaved =
    type === 'track' ||
    type === 'path' ||
    /unpaved|dirt|gravel|ground|sand|mud|earth/.test(String(props.surface || ''));
  const hasMeasuredSurface = Boolean(props.surface);
  const isFootway = type === 'footway' || type === 'path';
  const isBridge = props.bridge === 'yes' || props.bridge === 'viaduct' || props.bridge === 'suspension';

  let width = hasMeasuredWidth ? mappedWidth : ROAD_WIDTH_TABLE[type] || 4.5;
  if (!hasMeasuredWidth && hasMeasuredLanes) {
    // Infer sensible carriageway width from measured lane count
    width = Math.max(width, parsedLanes * 3.5);
  }
  const tier = ROAD_TIER[type] ?? 1;

  let category = 'village_road';
  if (isUnpaved) category = 'unpaved_road';
  else if (type === 'motorway' || type === 'trunk' || type === 'motorway_link' || type === 'trunk_link') {
    category = 'national_highway';
  } else if (type === 'primary' || type === 'primary_link' || type === 'secondary' || type === 'secondary_link') {
    category = 'state_highway';
  } else if (type === 'tertiary' || type === 'tertiary_link') {
    category = 'town_road';
  } else if (type === 'residential' || type === 'living_street') {
    category = 'residential_street';
  }

  const catMeta = ROAD_CATEGORIES[category];
  const lanes = hasMeasuredLanes
    ? parsedLanes
    : category === 'national_highway'
      ? 4
      : category === 'state_highway'
        ? 2
        : category === 'town_road'
          ? 2
          : 1;

  return {
    type,
    category,
    categoryLabel: catMeta.label,
    shoulderType: catMeta.shoulderType,
    hasCurb: catMeta.hasCurb && !isBridge,
    hasDrain: catMeta.hasDrain && !isBridge,
    width,
    widthSource: hasMeasuredWidth ? 'osm_tag' : hasMeasuredLanes ? 'inferred_from_lanes' : 'inferred_default',
    lanes,
    lanesSource: hasMeasuredLanes ? 'osm_tag' : 'inferred_default',
    tier,
    shoulder: isFootway ? 0.25 : tier >= 4 ? 1.6 : tier >= 3 ? 1.25 : tier >= 1 ? 0.75 : 0.45,
    centerMark: !isUnpaved && !isFootway && tier >= 2,
    doubleLine: !isUnpaved && (tier >= 4 || lanes >= 4),
    surface: isUnpaved ? 'dirt' : isFootway ? 'path' : 'asphalt',
    surfaceSource: hasMeasuredSurface ? 'osm_tag' : 'inferred_default',
    drivable: !isFootway,
    isBridge,
    maxspeed: Number.parseInt(props.maxspeed, 10) || null,
    layer: Number.parseInt(props.layer, 10) || (isBridge ? 1 : 0),
  };
}

function isValidCoordPair(c) {
  return (
    Array.isArray(c) &&
    c.length >= 2 &&
    Number.isFinite(c[0]) &&
    Number.isFinite(c[1]) &&
    Math.abs(c[0]) <= 180 &&
    Math.abs(c[1]) <= 90
  );
}

function projectLineCoords(coords, converter, dedupDist = 0.35) {
  const pts = [];
  for (const c of coords) {
    if (!isValidCoordPair(c)) continue;
    const p = converter.toLocal(c[1], c[0]);
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      if (Math.hypot(p.x - prev.x, p.z - prev.z) < dedupDist) continue;
    }
    pts.push(p);
  }
  return pts;
}

function projectRing(ring, converter) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  const pts = [];
  const lastIdx =
    ring.length > 3 &&
    isValidCoordPair(ring[0]) &&
    isValidCoordPair(ring[ring.length - 1]) &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.length - 1
      : ring.length;

  for (let i = 0; i < lastIdx; i++) {
    const c = ring[i];
    if (!isValidCoordPair(c)) continue;
    pts.push(converter.toLocal(c[1], c[0]));
  }
  return pts.length >= 3 ? pts : null;
}

function computePolygonMetrics(pts) {
  let cx = 0;
  let cz = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  cx /= pts.length;
  cz /= pts.length;
  return {
    center: { x: cx, z: cz },
    width: maxX - minX,
    depth: maxZ - minZ,
    radius: Math.hypot(maxX - minX, maxZ - minZ) * 0.5,
  };
}

/**
 * Parses normalized GeoJSON layers into local metric Three.js map structures.
 * Supports LineString, MultiLineString, Polygon, MultiPolygon, and Point safely.
 */
export function parseProcessedLayers({
  roadsFC,
  buildingsFC,
  shopsFC,
  amenitiesFC,
  terrainFC,
  metadata,
}) {
  const origin =
    metadata?.origin ||
    roadsFC?.metadata?.origin || { lat: 13.5801954, lon: 74.8065722 };

  const converter = new CoordinateConverter(origin.lat, origin.lon);
  const roads = [];
  const buildings = [];
  const shops = [];
  const amenities = [];
  const terrain = [];
  const places = [];
  const seenIds = new Set();
  let duplicateCount = 0;

  // Clip extreme outer outliers far beyond declared area (> 14km) so Three.js precision stays crisp
  const maxRadius = 14000;
  const inRange = (p) => Math.abs(p.x) <= maxRadius && Math.abs(p.z) <= maxRadius;

  const trackUnique = (id) => {
    if (!id) return true;
    const key = String(id);
    if (seenIds.has(key)) {
      duplicateCount++;
      return false;
    }
    seenIds.add(key);
    return true;
  };

  // 1) ROADS
  for (const f of roadsFC?.features || []) {
    if (!f || !f.geometry || !f.properties?.highway) continue;
    if (!trackUnique(f.id || f.properties._id)) continue;

    const style = classifyRoad(f.properties.highway, f.properties);
    const lines =
      f.geometry.type === 'LineString'
        ? [f.geometry.coordinates]
        : f.geometry.type === 'MultiLineString'
          ? f.geometry.coordinates
          : [];

    for (const rawLine of lines) {
      const pts = projectLineCoords(rawLine, converter);
      if (pts.length < 2) continue;
      if (!inRange(pts[0]) && !inRange(pts[pts.length - 1])) continue;

      let length = 0;
      for (let i = 1; i < pts.length; i++) {
        length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }

      const rawNodeIds = Array.isArray(f.properties._nodeIds) ? f.properties._nodeIds : null;
      const nodeIds = rawNodeIds && rawNodeIds.length === rawLine.length ? rawNodeIds : null;

      roads.push({
        id: f.id || `road_${roads.length}`,
        name: f.properties.name || null,
        nameKn: f.properties['name:kn'] || null,
        oneway: f.properties.oneway === 'yes',
        style,
        points: pts,
        nodeIds,
        length,
      });
    }
  }

  // 2) BUILDINGS
  for (const f of buildingsFC?.features || []) {
    if (!f || !f.geometry) continue;
    if (!trackUnique(f.id || f.properties?._id)) continue;

    const polys =
      f.geometry.type === 'Polygon'
        ? [f.geometry.coordinates[0]]
        : f.geometry.type === 'MultiPolygon'
          ? f.geometry.coordinates.map((mp) => mp[0])
          : [];

    for (const ring of polys) {
      const pts = projectRing(ring, converter);
      if (!pts) continue;
      const metrics = computePolygonMetrics(pts);
      if (!inRange(metrics.center)) continue;

      const props = f.properties || {};
      const parsedHeight = Number.parseFloat(props.height);
      const parsedLevels = Number.parseFloat(props['building:levels']);
      const hasMeasuredHeight = Number.isFinite(parsedHeight) && parsedHeight >= 2 && parsedHeight <= 80;
      const hasMeasuredLevels = Number.isFinite(parsedLevels) && parsedLevels >= 1;

      const isTemple = props.amenity === 'place_of_worship';
      const isSchool = props.amenity === 'school' || props.amenity === 'college';
      const isHotel = props.tourism === 'hotel';
      const isConvention = props.amenity === 'marriage_hall';
      const isPostOffice = props.amenity === 'post_office';
      const isStation = props.building === 'train_station';
      const isShelter = props.amenity === 'shelter' || props.building === 'roof';
      const isLighthouse = props.man_made === 'lighthouse';
      const isTower = props.man_made === 'tower';

      const levels = hasMeasuredLevels
        ? Math.min(12, Math.round(parsedLevels))
        : props.building === 'apartments'
          ? 3
          : isHotel
            ? 3
            : isSchool || isConvention || props.building === 'commercial' || isStation
              ? 2
              : 1;

      const height = hasMeasuredHeight
        ? parsedHeight
        : isShelter
          ? 3.2
          : isTower
            ? 24.0
            : isTemple
              ? 7.5
              : isLighthouse
                ? 31.5
                : levels * 3.4 + 0.6;

      let category = 'residential';
      if (isLighthouse) category = 'lighthouse';
      else if (isTower) category = 'tower';
      else if (isTemple) category = 'temple';
      else if (isShelter) category = 'shelter';
      else if (isStation) category = 'train_station';
      else if (isPostOffice) category = 'post_office';
      else if (isSchool) category = 'school';
      else if (isConvention) category = 'convention_hall';
      else if (isHotel) category = 'hotel';
      else if (props.building === 'apartments') category = 'apartments';
      else if (props.building === 'commercial' || props.shop) category = 'commercial';
      else if (metrics.width > 18 || metrics.depth > 18) category = 'commercial_large';

      buildings.push({
        id: f.id || `bldg_${buildings.length}`,
        name: props.name || null,
        nameKn: props['name:kn'] || null,
        type: props.building || 'yes',
        category,
        shop: props.shop || null,
        amenity: props.amenity || null,
        manMade: props.man_made || null,
        religion: props.religion || null,
        tourism: props.tourism || null,
        roofShape: props['roof:shape'] || null,
        roofMaterial: props['roof:material'] || null,
        buildingMaterial: props['building:material'] || null,
        levels,
        height,
        heightSource: hasMeasuredHeight ? 'osm_tag' : hasMeasuredLevels ? 'osm_levels' : 'inferred_default',
        isMapped: true,
        points: pts,
        ...metrics,
      });
    }
  }

  // Helper to get centroid of any Point / Polygon / LineString feature
  const getPoint = (f) => {
    const g = f.geometry;
    if (g.type === 'Point' && isValidCoordPair(g.coordinates)) {
      return converter.toLocal(g.coordinates[1], g.coordinates[0]);
    }
    if (g.type === 'Polygon' && g.coordinates?.[0]) {
      const pts = projectRing(g.coordinates[0], converter);
      return pts ? computePolygonMetrics(pts).center : null;
    }
    if (g.type === 'LineString' && g.coordinates?.length) {
      const pts = projectLineCoords(g.coordinates, converter);
      return pts.length ? pts[Math.floor(pts.length / 2)] : null;
    }
    return null;
  };

  // 3) SHOPS (real mapped shops keep real names!)
  for (const f of shopsFC?.features || []) {
    if (!f || !f.geometry) continue;
    if (!trackUnique(`shop:${f.id || f.properties?._id}`)) continue;
    const pos = getPoint(f);
    if (!pos || !inRange(pos)) continue;
    const p = f.properties || {};
    shops.push({
      id: f.id || `shop_${shops.length}`,
      name: p.name || null,
      nameKn: p['name:kn'] || null,
      category: p.shop || 'general',
      isGeneratedName: !p.name,
      x: pos.x,
      z: pos.z,
    });
  }

  // 4) AMENITIES (schools, temples, bus stops, hospitals, fuel, restaurants, banks...)
  for (const f of amenitiesFC?.features || []) {
    if (!f || !f.geometry) continue;
    if (!trackUnique(`amen:${f.id || f.properties?._id}`)) continue;
    const pos = getPoint(f);
    if (!pos || !inRange(pos)) continue;
    const p = f.properties || {};
    const category =
      p.highway === 'bus_stop'
        ? 'bus_stop'
        : p.traffic_calming
          ? 'speed_breaker'
          : p.amenity || p.highway || 'amenity';
    amenities.push({
      id: f.id || `amen_${amenities.length}`,
      name: p.name || null,
      nameKn: p['name:kn'] || null,
      category,
      x: pos.x,
      z: pos.z,
    });
  }

  // 5) TERRAIN (rivers, streams, wetlands, water, forest, recreation_ground, industrial)
  for (const f of terrainFC?.features || []) {
    if (!f || !f.geometry) continue;
    const p = f.properties || {};
    const kind = p.waterway || p.natural || p.landuse || 'other';
    if (f.geometry.type === 'Polygon') {
      const pts = projectRing(f.geometry.coordinates[0], converter);
      if (pts) {
        terrain.push({ id: f.id, kind, geomType: 'Polygon', name: p.name || null, points: pts });
      }
    } else if (f.geometry.type === 'LineString') {
      const pts = projectLineCoords(f.geometry.coordinates, converter, 1.5);
      if (pts.length >= 2) {
        terrain.push({ id: f.id, kind, geomType: 'LineString', name: p.name || null, points: pts });
      }
    }
  }

  // 6) PLACES (villages & towns for minimap labels & fast travel!)
  for (const pl of metadata?.places || []) {
    const pos = converter.toLocal(pl.lat, pl.lon);
    if (!inRange(pos)) continue;
    places.push({ ...pl, x: pos.x, z: pos.z });
  }

  // 7) OPTIONAL MANUALLY AUTHORED LANDMARKS (landmarks.json)
  const landmarks = parseLandmarks(converter).filter((lm) => inRange(lm));

  // Bounds from drivable roads around the active core
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const r of roads) {
    for (const p of r.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
  }
  if (!Number.isFinite(minX)) {
    minX = -500;
    maxX = 500;
    minZ = -500;
    maxZ = 500;
  }

  const dataQuality = {
    roadsMeasuredWidth: roads.filter((r) => r.style.widthSource === 'osm_tag').length,
    roadsMeasuredLanes: roads.filter((r) => r.style.lanesSource === 'osm_tag').length,
    roadsMeasuredSurface: roads.filter((r) => r.style.surfaceSource === 'osm_tag').length,
    roadsWithNames: roads.filter((r) => Boolean(r.name)).length,
    bridgesCount: roads.filter((r) => r.style.isBridge).length,
    buildingsMeasuredHeight: buildings.filter((b) => b.heightSource === 'osm_tag').length,
    buildingsWithNames: buildings.filter((b) => Boolean(b.name)).length,
    mappedShops: shops.length,
    manualLandmarks: landmarks.length,
    hasElevationDEM: false,
  };

  return {
    metadata: metadata || {},
    converter,
    roads,
    buildings,
    shops,
    amenities,
    terrain,
    places,
    landmarks,
    dataQuality,
    duplicateCount,
    bounds: {
      minX,
      maxX,
      minZ,
      maxZ,
      width: maxX - minX,
      depth: maxZ - minZ,
    },
  };
}
