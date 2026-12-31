import { parseProcessedLayers } from './MapParser.js';

const BASE_PATH = './maps/processed';

async function fetchOptionalJSON(filename) {
  try {
    const res = await fetch(`${BASE_PATH}/${filename}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Loads preprocessed real OpenStreetMap GeoJSON layers with genuine progress callbacks.
 */
export async function loadProcessedVillageMap(onProgress = () => {}) {
  onProgress(0.08, 'Reading map metadata...');
  const metadata = await fetchOptionalJSON('map-metadata.json');
  if (!metadata) {
    throw new Error('Could not load public/maps/processed/map-metadata.json. Run npm run map:preprocess.');
  }

  onProgress(0.24, 'Reading road network (roads.geojson)...');
  const roadsFC = await fetchOptionalJSON('roads.geojson');
  if (!roadsFC || !Array.isArray(roadsFC.features) || roadsFC.features.length === 0) {
    throw new Error('Processed roads.geojson is missing or empty.');
  }

  onProgress(0.45, 'Loading buildings, shops & amenities...');
  const [buildingsFC, shopsFC, amenitiesFC, terrainFC] = await Promise.all([
    fetchOptionalJSON('buildings.geojson'),
    fetchOptionalJSON('shops.geojson'),
    fetchOptionalJSON('amenities.geojson'),
    fetchOptionalJSON('terrain.geojson'),
  ]);

  onProgress(0.62, 'Projecting geographic coordinates...');
  const parsed = parseProcessedLayers({
    roadsFC,
    buildingsFC,
    shopsFC,
    amenitiesFC,
    terrainFC,
    metadata,
  });

  return parsed;
}
