/**
 * Reusable OpenStreetMap -> Game-Ready GeoJSON extraction script.
 *
 * Uses the public Overpass API (development-time only) to download roads,
 * building footprints, shops, landuse, and POIs for a ~600m–1km town center
 * and converts them into a clean GeoJSON FeatureCollection with ODbL metadata.
 *
 * Usage:
 *   node scripts/fetch-osm.mjs kundapura
 *   node scripts/fetch-osm.mjs byndoor
 *   node scripts/fetch-osm.mjs nalthur
 *   node scripts/fetch-osm.mjs --name=MyTown --lat=13.6270 --lon=74.6915 --radius=380 --out=public/maps/mytown.geojson
 *
 * Data License: © OpenStreetMap contributors (ODbL 1.0)
 * https://www.openstreetmap.org/copyright
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const PRESETS = {
  kundapura: {
    id: 'kundapura',
    name: 'Kundapura Town Centre',
    lat: 13.6272,
    lon: 74.6912,
    radius: 360,
    out: 'public/maps/kundapura.geojson',
  },
  byndoor: {
    id: 'byndoor',
    name: 'Byndoor Junction',
    lat: 13.8698,
    lon: 74.6305,
    radius: 380,
    out: 'public/maps/byndoor.geojson',
  },
  nalthur: {
    id: 'nalthur',
    name: 'Nalthur Village',
    lat: 13.642,
    lon: 74.745,
    radius: 420,
    out: 'public/maps/nalthur.geojson',
  },
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

function parseArgs(argv) {
  const args = argv.slice(2);
  if (args.length === 0) return PRESETS.kundapura;

  if (!args[0].startsWith('--') && PRESETS[args[0].toLowerCase()]) {
    return PRESETS[args[0].toLowerCase()];
  }

  const cfg = { ...PRESETS.kundapura };
  for (const arg of args) {
    const [k, v] = arg.replace(/^--/, '').split('=');
    if (k === 'lat') cfg.lat = Number(v);
    else if (k === 'lon') cfg.lon = Number(v);
    else if (k === 'radius') cfg.radius = Number(v);
    else if (k === 'name') cfg.name = v;
    else if (k === 'id') cfg.id = v;
    else if (k === 'out') cfg.out = v;
  }
  return cfg;
}

function buildOverpassQuery({ lat, lon, radius }) {
  return `
[out:json][timeout:25];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street|trunk_link|primary_link|secondary_link)$"](around:${radius},${lat},${lon});
  way["building"](around:${radius},${lat},${lon});
  way["landuse"~"^(farmland|meadow|grass|orchard|forest|residential|commercial|retail)$"](around:${radius},${lat},${lon});
  way["natural"~"^(water|wood|scrub|grassland)$"](around:${radius},${lat},${lon});
  node["amenity"](around:${radius},${lat},${lon});
  node["shop"](around:${radius},${lat},${lon});
  node["highway"~"^(bus_stop|traffic_calming|crossing)$"](around:${radius},${lat},${lon});
  node["traffic_calming"](around:${radius},${lat},${lon});
  node["place"](around:${radius},${lat},${lon});
);
out body;
>;
out skel qt;
`.trim();
}

function osmToGeoJSON(osmData, meta) {
  const nodes = new Map();
  for (const el of osmData.elements || []) {
    if (el.type === 'node') {
      nodes.set(el.id, el);
    }
  }

  const features = [];

  for (const el of osmData.elements || []) {
    if (el.type === 'way' && el.tags && Array.isArray(el.nodes) && el.nodes.length >= 2) {
      const coords = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (n) coords.push([n.lon, n.lat]);
      }
      if (coords.length < 2) continue;

      const isClosed =
        coords.length >= 4 &&
        el.nodes[0] === el.nodes[el.nodes.length - 1];

      const isArea =
        isClosed &&
        (el.tags.building || el.tags.landuse || el.tags.natural === 'water' || el.tags.natural === 'wood' || el.tags.natural === 'scrub' || el.tags.natural === 'grassland');

      const feature = {
        type: 'Feature',
        id: `way/${el.id}`,
        properties: {
          osmId: el.id,
          osmType: 'way',
          nodeIds: el.tags.highway ? el.nodes : undefined,
          ...el.tags,
        },
        geometry: isArea
          ? { type: 'Polygon', coordinates: [coords] }
          : { type: 'LineString', coordinates: coords },
      };

      features.push(feature);
    } else if (el.type === 'node' && el.tags) {
      const hasInterestingTag =
        el.tags.amenity ||
        el.tags.shop ||
        el.tags.highway === 'bus_stop' ||
        el.tags.highway === 'crossing' ||
        el.tags.traffic_calming ||
        el.tags.place;
      if (!hasInterestingTag) continue;

      features.push({
        type: 'Feature',
        id: `node/${el.id}`,
        properties: {
          osmId: el.id,
          osmType: 'node',
          ...el.tags,
        },
        geometry: {
          type: 'Point',
          coordinates: [el.lon, el.lat],
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    metadata: {
      id: meta.id,
      name: meta.name,
      center: { lat: meta.lat, lon: meta.lon },
      radiusMeters: meta.radius,
      source: 'OpenStreetMap',
      isFictional: false,
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      licenseUrl: 'https://www.openstreetmap.org/copyright',
      fetchedAt: new Date().toISOString(),
    },
    features,
  };
}

async function fetchFromOverpass(query) {
  let lastError;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`Querying ${endpoint} ...`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 28000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'NammaDrive3D-MapExtractor/1.0 (OpenStreetMap ODbL educational project)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      console.warn(`  Failed on ${endpoint}: ${err.message}`);
    }
  }
  throw lastError || new Error('All Overpass endpoints failed.');
}

async function main() {
  const cfg = parseArgs(process.argv);
  const query = buildOverpassQuery(cfg);

  console.log(`Fetching OpenStreetMap data for "${cfg.name}" (${cfg.lat}, ${cfg.lon}, r=${cfg.radius}m)...`);
  const osmData = await fetchFromOverpass(query);
  const geojson = osmToGeoJSON(osmData, cfg);

  const outPath = path.resolve(process.cwd(), cfg.out);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(geojson, null, 2), 'utf8');

  const roads = geojson.features.filter((f) => f.properties.highway && f.geometry.type === 'LineString').length;
  const buildings = geojson.features.filter((f) => f.properties.building).length;
  const pois = geojson.features.filter((f) => f.geometry.type === 'Point').length;

  console.log(`Saved ${geojson.features.length} features to ${cfg.out}`);
  console.log(`  Roads: ${roads} | Buildings: ${buildings} | POIs: ${pois}`);
  console.log('  Attribution: © OpenStreetMap contributors (ODbL 1.0)');
}

main().catch((err) => {
  console.error('Map extraction failed:', err.message);
  process.exit(1);
});
