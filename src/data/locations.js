/**
 * Registry of supported hometown locations for NAMMA DRIVE 3D.
 *
 * Add any new Indian town or village by running:
 *   node scripts/fetch-osm.mjs --id=my-town --name="My Town" --lat=... --lon=... --radius=380 --out=public/maps/my-town.geojson
 * and registering an entry here (or import any local GeoJSON file directly in the UI!).
 */

export const LOCATIONS = [
  {
    id: 'kundapura',
    name: 'Kundapura',
    subtitle: 'Coastal Karnataka Town Centre',
    region: 'Udupi District, Karnataka',
    center: { lat: 13.6272, lon: 74.6912 },
    radiusMeters: 360,
    mapUrl: './maps/kundapura.geojson',
    fallbackUrl: './maps/demo-coastal-town.geojson',
    status: 'osm',
    description: 'Bustling coastal market town junction with Shastri Circle roads, shops, houses, and palms.',
  },
  {
    id: 'byndoor',
    name: 'Byndoor',
    subtitle: 'NH-66 Coastal Highway Town',
    region: 'Udupi District, Karnataka',
    center: { lat: 13.8698, lon: 74.6305 },
    radiusMeters: 380,
    mapUrl: './maps/byndoor.geojson',
    fallbackUrl: './maps/demo-coastal-town.geojson',
    status: 'osm',
    description: 'Scenic coastal town linking highway junctions, residential lanes, and coconut groves.',
  },
  {
    id: 'nalthur',
    name: 'Nalthur',
    subtitle: 'Village Road & Fields',
    region: 'Kundapura Taluk, Karnataka',
    center: { lat: 13.642, lon: 74.745 },
    radiusMeters: 420,
    mapUrl: './maps/nalthur.geojson',
    fallbackUrl: './maps/demo-coastal-town.geojson',
    status: 'template',
    description: 'Village preset ready for custom or Overpass-extracted OSM GeoJSON data.',
  },
  {
    id: 'demo-coastal',
    name: 'Karavali Peté (Demo)',
    subtitle: 'Fictional Coastal Karnataka Town',
    region: 'Fictional Demonstration Layout',
    center: { lat: 13.6272, lon: 74.6912 },
    radiusMeters: 340,
    mapUrl: './maps/demo-coastal-town.geojson',
    fallbackUrl: null,
    status: 'fictional',
    description: 'Clearly labeled fictional demonstration map showcasing curved roads, junctions, fields, and coastal Karnataka architecture.',
  },
];

export const DEFAULT_LOCATION_ID = 'kundapura';
