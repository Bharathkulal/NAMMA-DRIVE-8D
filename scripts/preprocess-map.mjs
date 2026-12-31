/**
 * Repeatable preprocessing pipeline for NAMMA DRIVE 4D.
 *
 * Reads BOTH preserved source files from public/maps/original/:
 *   - export.geojson   (GeoJSON FeatureCollection)
 *   - map_(2).osm      (OSM XML)
 *
 * Merges complementary features, deduplicates overlapping OSM IDs (keeping the richer tag set),
 * preserves original nodeIds for exact junction topology, and writes normalized outputs under:
 *   public/maps/processed/
 *     - roads.geojson
 *     - buildings.geojson
 *     - shops.geojson
 *     - amenities.geojson
 *     - terrain.geojson
 *     - map-metadata.json
 *
 * Does NOT modify either original source file.
 * Data License: © OpenStreetMap contributors (ODbL 1.0)
 */

import fs from 'node:fs';
import path from 'node:path';

const ORIGINAL_DIR = path.resolve(process.cwd(), 'public/maps/original');
const OUT_DIR = path.resolve(process.cwd(), 'public/maps/processed');

function parseAttrs(text) {
  const attrs = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

function unescapeXml(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseTags(innerXml) {
  const tags = {};
  const tagRe = /<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g;
  let m;
  while ((m = tagRe.exec(innerXml)) !== null) {
    tags[unescapeXml(m[1])] = unescapeXml(m[2]);
  }
  return tags;
}

/**
 * Parses OSM XML (.osm) into normalized GeoJSON-like features keyed by stable OSM ID.
 */
function parseOsmXml(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const boundsMatch = raw.match(/<bounds\s+([^>]+)\/>/);
  const declaredBounds = boundsMatch
    ? {
        minLat: Number(parseAttrs(boundsMatch[1]).minlat),
        maxLat: Number(parseAttrs(boundsMatch[1]).maxlat),
        minLon: Number(parseAttrs(boundsMatch[1]).minlon),
        maxLon: Number(parseAttrs(boundsMatch[1]).maxlon),
      }
    : null;

  const nodes = new Map();
  const features = new Map();

  // 1) Parse all nodes
  const nodeRe = /<node\s+([^>]*?)(\/>|>([\s\S]*?)<\/node>)/g;
  let m;
  while ((m = nodeRe.exec(raw)) !== null) {
    const attrs = parseAttrs(m[1]);
    const id = attrs.id;
    const lat = Number(attrs.lat);
    const lon = Number(attrs.lon);
    if (!id || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    nodes.set(id, { lat, lon });

    if (m[3]) {
      const tags = parseTags(m[3]);
      if (Object.keys(tags).length > 0) {
        const fid = `node/${id}`;
        features.set(fid, {
          type: 'Feature',
          id: fid,
          properties: {
            ...tags,
            _id: fid,
            _source: path.basename(filePath),
          },
          geometry: { type: 'Point', coordinates: [lon, lat] },
        });
      }
    }
  }

  // 2) Parse all ways
  const wayRe = /<way\s+([^>]*?)>([\s\S]*?)<\/way>/g;
  while ((m = wayRe.exec(raw)) !== null) {
    const attrs = parseAttrs(m[1]);
    const id = attrs.id;
    const body = m[2];
    const tags = parseTags(body);
    if (Object.keys(tags).length === 0) continue;

    const nodeIds = [];
    const coords = [];
    const ndRe = /<nd\s+ref="([^"]+)"\s*\/>/g;
    let nm;
    while ((nm = ndRe.exec(body)) !== null) {
      const ref = nm[1];
      const n = nodes.get(ref);
      if (n) {
        nodeIds.push(ref);
        coords.push([n.lon, n.lat]);
      }
    }
    if (coords.length < 2) continue;

    const isClosed = coords.length >= 4 && nodeIds[0] === nodeIds[nodeIds.length - 1];
    const isArea =
      isClosed &&
      Boolean(
        tags.building ||
          tags.landuse ||
          (tags.natural && tags.natural !== 'coastline') ||
          tags.amenity === 'school' ||
          tags.amenity === 'college' ||
          tags.amenity === 'hospital' ||
          tags.amenity === 'place_of_worship' ||
          tags.amenity === 'parking' ||
          tags.amenity === 'bus_station'
      );

    const fid = `way/${id}`;
    features.set(fid, {
      type: 'Feature',
      id: fid,
      properties: {
        ...tags,
        _id: fid,
        _source: path.basename(filePath),
        ...(tags.highway ? { _nodeIds: nodeIds } : {}),
      },
      geometry: isArea
        ? { type: 'Polygon', coordinates: [coords] }
        : { type: 'LineString', coordinates: coords },
    });
  }

  return { features, declaredBounds };
}

/**
 * Parses a GeoJSON FeatureCollection keyed by stable ID.
 */
function parseGeoJSON(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(raw);
  const features = new Map();

  for (let i = 0; i < (data.features || []).length; i++) {
    const f = data.features[i];
    if (!f || !f.geometry || !f.geometry.coordinates) continue;
    const rawId = f.id || f.properties?.['@id'] || `geojson_idx_${i}`;
    const fid = String(rawId);
    const props = { ...(f.properties || {}) };
    delete props['@id'];
    props._id = fid;
    props._source = path.basename(filePath);
    features.set(fid, {
      type: 'Feature',
      id: fid,
      properties: props,
      geometry: f.geometry,
    });
  }

  return { features };
}

/**
 * Merges two feature maps while preserving richer tags and nodeIds from OSM XML.
 */
function mergeFeatures(primaryOsmMap, secondaryGeoMap) {
  const merged = new Map();
  let duplicateCount = 0;
  let uniqueFromOsm = 0;
  let uniqueFromGeo = 0;

  for (const [id, feat] of primaryOsmMap.entries()) {
    merged.set(id, feat);
    uniqueFromOsm++;
  }

  for (const [id, feat] of secondaryGeoMap.entries()) {
    if (merged.has(id)) {
      duplicateCount++;
      uniqueFromOsm--;
      const existing = merged.get(id);
      // Merge tags: keep existing OSM nodeIds & fill in any missing properties from GeoJSON
      const combinedProps = { ...feat.properties, ...existing.properties };
      const sources = new Set([existing.properties._source, feat.properties._source]);
      combinedProps._source = [...sources].join('+');
      // Prefer Polygon geometry if one side has a closed polygon and the other doesn't
      const geom =
        feat.geometry.type === 'Polygon' && existing.geometry.type !== 'Polygon'
          ? feat.geometry
          : existing.geometry;
      merged.set(id, { ...existing, properties: combinedProps, geometry: geom });
    } else {
      merged.set(id, feat);
      uniqueFromGeo++;
    }
  }

  return { merged, duplicateCount, uniqueFromOsm, uniqueFromGeo };
}

function getFeatureCenter(f) {
  const c = f.geometry.coordinates;
  if (f.geometry.type === 'Point') return { lon: c[0], lat: c[1] };
  let pts = [];
  if (f.geometry.type === 'LineString') pts = c;
  else if (f.geometry.type === 'Polygon') pts = c[0] || [];
  else if (f.geometry.type === 'MultiPolygon') pts = (c[0] && c[0][0]) || [];
  if (!pts.length) return null;
  let sumLat = 0;
  let sumLon = 0;
  for (const [lon, lat] of pts) {
    sumLon += lon;
    sumLat += lat;
  }
  return { lon: sumLon / pts.length, lat: sumLat / pts.length };
}

function writeGeoJSON(filename, features, metadata) {
  if (features.length === 0) return false;
  const fc = {
    type: 'FeatureCollection',
    metadata,
    features,
  };
  fs.writeFileSync(path.join(OUT_DIR, filename), JSON.stringify(fc), 'utf8');
  return true;
}

function computeBounds(features) {
  const b = { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity };
  const visit = (c) => {
    if (!Array.isArray(c) || c.length < 2) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') {
      if (c[0] < b.minLon) b.minLon = c[0];
      if (c[0] > b.maxLon) b.maxLon = c[0];
      if (c[1] < b.minLat) b.minLat = c[1];
      if (c[1] > b.maxLat) b.maxLat = c[1];
    } else {
      for (const ch of c) visit(ch);
    }
  };
  for (const f of features) visit(f.geometry.coordinates);
  return b;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const osmPath = path.join(ORIGINAL_DIR, 'map_(2).osm');
  const geoPath = path.join(ORIGINAL_DIR, 'export.geojson');

  if (!fs.existsSync(osmPath) || !fs.existsSync(geoPath)) {
    throw new Error('Both original map files must exist in public/maps/original/');
  }

  console.log('Parsing map_(2).osm ...');
  const osm = parseOsmXml(osmPath);
  console.log(`  OSM XML tagged features: ${osm.features.size}`);

  console.log('Parsing export.geojson ...');
  const geo = parseGeoJSON(geoPath);
  console.log(`  GeoJSON features: ${geo.features.size}`);

  const { merged, duplicateCount, uniqueFromOsm, uniqueFromGeo } = mergeFeatures(osm.features, geo.features);
  console.log(`Merged unique features: ${merged.size} (duplicates merged: ${duplicateCount}, OSM-only: ${uniqueFromOsm}, GeoJSON-only: ${uniqueFromGeo})`);

  const roads = [];
  const buildings = [];
  const shops = [];
  const amenities = [];
  const terrain = [];
  const places = [];
  const roadNodes = []; // bus stops, crossings, traffic calming

  const supportedHighways = new Set([
    'motorway', 'motorway_link',
    'trunk', 'trunk_link',
    'primary', 'primary_link',
    'secondary', 'secondary_link',
    'tertiary', 'tertiary_link',
    'unclassified', 'residential', 'living_street', 'service', 'track', 'footway', 'path',
  ]);

  // Focus bounds: use map_(2).osm declared bounds slightly expanded so coastal rivers/villages stay crisp
  // while keeping all unique records preserved in processed GeoJSON.
  for (const feat of merged.values()) {
    const p = feat.properties;
    const gt = feat.geometry.type;

    if ((gt === 'LineString' || gt === 'MultiLineString') && p.highway && supportedHighways.has(p.highway)) {
      roads.push(feat);
    } else if (gt === 'Point' && (p.highway === 'bus_stop' || p.highway === 'crossing' || p.traffic_calming)) {
      roadNodes.push(feat);
      amenities.push(feat);
    }

    if (p.building && (gt === 'Polygon' || gt === 'MultiPolygon')) {
      buildings.push(feat);
    }

    if (p.shop) {
      shops.push(feat);
    } else if (p.amenity) {
      amenities.push(feat);
    }

    if (
      (p.landuse || p.natural || p.waterway) &&
      p.natural !== 'coastline' &&
      (gt === 'Polygon' || gt === 'MultiPolygon' || gt === 'LineString')
    ) {
      terrain.push(feat);
    }

    if (p.place && p.name && gt === 'Point') {
      const center = getFeatureCenter(feat);
      if (center) {
        places.push({
          id: feat.id,
          name: p.name,
          nameKn: p['name:kn'] || null,
          place: p.place,
          lat: center.lat,
          lon: center.lon,
        });
      }
    }
  }

  // Locate the real reference villages inside the merged dataset (NO invented coordinates!)
  const findPlace = (re) => places.find((pl) => re.test(pl.name));
  const gudde = findPlace(/gudde\s*angadi/i);
  const molahalli = findPlace(/molahalli/i);
  const bidkal = findPlace(/bidkal\s*katte/i);

  const keyVillages = [gudde, molahalli, bidkal].filter(Boolean);
  let origin;
  if (keyVillages.length > 0) {
    origin = {
      lat: keyVillages.reduce((s, v) => s + v.lat, 0) / keyVillages.length,
      lon: keyVillages.reduce((s, v) => s + v.lon, 0) / keyVillages.length,
      description: `Centroid of ${keyVillages.map((v) => v.name).join(', ')}`,
    };
  } else {
    const b = osm.declaredBounds || computeBounds(roads);
    origin = {
      lat: (b.minLat + b.maxLat) * 0.5,
      lon: (b.minLon + b.maxLon) * 0.5,
      description: 'Center of declared map bounds',
    };
  }

  const allBounds = computeBounds([...roads, ...buildings, ...shops, ...amenities]);
  const sharedMeta = {
    attribution: '© OpenStreetMap contributors (ODbL 1.0)',
    licenseUrl: 'https://www.openstreetmap.org/copyright',
    origin,
    sources: ['export.geojson', 'map_(2).osm'],
  };

  const written = [];
  if (writeGeoJSON('roads.geojson', roads, { ...sharedMeta, layer: 'roads', count: roads.length })) written.push('roads.geojson');
  if (writeGeoJSON('buildings.geojson', buildings, { ...sharedMeta, layer: 'buildings', count: buildings.length })) written.push('buildings.geojson');
  if (writeGeoJSON('shops.geojson', shops, { ...sharedMeta, layer: 'shops', count: shops.length })) written.push('shops.geojson');
  if (writeGeoJSON('amenities.geojson', amenities, { ...sharedMeta, layer: 'amenities', count: amenities.length })) written.push('amenities.geojson');
  if (writeGeoJSON('terrain.geojson', terrain, { ...sharedMeta, layer: 'terrain', count: terrain.length })) written.push('terrain.geojson');

  // Filter notable places inside the declared area for clean fast-travel & map labels
  const focusBounds = osm.declaredBounds || allBounds;
  const focusPlaces = places.filter(
    (pl) =>
      pl.lat >= focusBounds.minLat - 0.02 &&
      pl.lat <= focusBounds.maxLat + 0.02 &&
      pl.lon >= focusBounds.minLon - 0.02 &&
      pl.lon <= focusBounds.maxLon + 0.02
  );

  // Deduplicate place names by normalized name
  const seenPlaceNames = new Set();
  const uniquePlaces = [];
  for (const pl of focusPlaces) {
    const key = pl.name.trim().toLowerCase();
    if (seenPlaceNames.has(key)) continue;
    seenPlaceNames.add(key);
    uniquePlaces.push(pl);
  }

  const metadata = {
    title: 'NAMMA DRIVE 4D — Gudde Angadi · Molahalli · Bidkal Katte',
    attribution: '© OpenStreetMap contributors (ODbL 1.0)',
    licenseUrl: 'https://www.openstreetmap.org/copyright',
    generatedAt: new Date().toISOString(),
    sourceFiles: [
      {
        name: 'export.geojson',
        format: 'GeoJSON FeatureCollection',
        sizeBytes: fs.statSync(geoPath).size,
        rawFeatureCount: geo.features.size,
      },
      {
        name: 'map_(2).osm',
        format: 'OSM XML (.osm)',
        sizeBytes: fs.statSync(osmPath).size,
        rawFeatureCount: osm.features.size,
        declaredBounds: osm.declaredBounds,
      },
    ],
    mergeSummary: {
      totalUniqueTaggedFeatures: merged.size,
      duplicatesDeduplicated: duplicateCount,
      uniqueFromExportGeoJSON: uniqueFromGeo,
      uniqueFromMapOsm: uniqueFromOsm,
    },
    origin,
    declaredBounds: osm.declaredBounds,
    fullDataBounds: allBounds,
    counts: {
      roads: roads.length,
      buildings: buildings.length,
      shops: shops.length,
      amenities: amenities.length,
      terrain: terrain.length,
      places: uniquePlaces.length,
      busStops: roadNodes.filter((f) => f.properties.highway === 'bus_stop').length,
    },
    referenceVillages: {
      guddeAngadi: gudde || null,
      molahalli: molahalli || null,
      bidkalKatte: bidkal || null,
    },
    places: uniquePlaces.sort((a, b) => a.name.localeCompare(b.name)),
    processedFiles: written,
    elevationNote: 'No DEM/elevation layer was included in the attached OSM files; terrain uses a flat metric plane.',
  };

  fs.writeFileSync(path.join(OUT_DIR, 'map-metadata.json'), JSON.stringify(metadata, null, 2), 'utf8');

  console.log('\nProcessed layers written to public/maps/processed/:');
  console.log('  Files:', written.join(', '), '+ map-metadata.json');
  console.log('  Counts:', metadata.counts);
  console.log('  Origin:', origin);
  console.log('  Reference villages found:', metadata.referenceVillages);
}

main();
