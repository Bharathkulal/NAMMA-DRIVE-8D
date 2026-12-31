/**
 * Inspects both original attached OpenStreetMap source files in public/maps/original/
 * without modifying them. Prints formats, sizes, geographic bounds, feature counts,
 * overlap analysis, and sample names/tags.
 */

import fs from 'node:fs';
import path from 'node:path';

const ORIGINAL_DIR = path.resolve(process.cwd(), 'public/maps/original');

function parseOsmAttrs(attrText) {
  const attrs = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(attrText)) !== null) {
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

function inspectGeoJSON(filePath) {
  const stat = fs.statSync(filePath);
  const raw = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(raw);

  const bounds = { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity };
  const visit = (c) => {
    if (!Array.isArray(c) || c.length < 2) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') {
      if (c[0] < bounds.minLon) bounds.minLon = c[0];
      if (c[0] > bounds.maxLon) bounds.maxLon = c[0];
      if (c[1] < bounds.minLat) bounds.minLat = c[1];
      if (c[1] > bounds.maxLat) bounds.maxLat = c[1];
    } else {
      for (const ch of c) visit(ch);
    }
  };

  const geomTypes = {};
  const highways = {};
  const buildings = {};
  const shops = {};
  const amenities = {};
  const terrain = {};
  const ids = new Set();
  const names = new Set();

  for (const f of data.features || []) {
    if (f.id) ids.add(String(f.id));
    else if (f.properties?.['@id']) ids.add(String(f.properties['@id']));
    const gt = f.geometry?.type || 'unknown';
    geomTypes[gt] = (geomTypes[gt] || 0) + 1;
    if (f.geometry?.coordinates) visit(f.geometry.coordinates);

    const p = f.properties || {};
    if (p.highway) highways[p.highway] = (highways[p.highway] || 0) + 1;
    if (p.building) buildings[p.building] = (buildings[p.building] || 0) + 1;
    if (p.shop) shops[p.shop] = (shops[p.shop] || 0) + 1;
    if (p.amenity) amenities[p.amenity] = (amenities[p.amenity] || 0) + 1;
    if (p.landuse) terrain[`landuse:${p.landuse}`] = (terrain[`landuse:${p.landuse}`] || 0) + 1;
    if (p.natural) terrain[`natural:${p.natural}`] = (terrain[`natural:${p.natural}`] || 0) + 1;
    if (p.waterway) terrain[`waterway:${p.waterway}`] = (terrain[`waterway:${p.waterway}`] || 0) + 1;
    if (p.name) names.add(p.name);
  }

  return {
    file: path.basename(filePath),
    sizeBytes: stat.size,
    format: data.type === 'FeatureCollection' ? 'GeoJSON FeatureCollection' : 'JSON',
    generator: data.generator || null,
    copyright: data.copyright || null,
    featureCount: (data.features || []).length,
    bounds,
    geomTypes,
    highways,
    buildings,
    shops,
    amenities,
    terrain,
    sampleNames: [...names].slice(0, 30),
    ids,
  };
}

function inspectOsmXml(filePath) {
  const stat = fs.statSync(filePath);
  const raw = fs.readFileSync(filePath, 'utf8');

  const boundsMatch = raw.match(/<bounds\s+([^>]+)\/>/);
  const declaredBounds = boundsMatch ? parseOsmAttrs(boundsMatch[1]) : null;

  const actualBounds = { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity };
  const highways = {};
  const buildings = {};
  const shops = {};
  const amenities = {};
  const terrain = {};
  const ids = new Set();
  const names = new Set();

  let nodeCount = 0;
  let wayCount = 0;
  let relationCount = 0;

  // Match nodes (self-closing or with tags)
  const nodeRe = /<node\s+([^>]*?)(\/>|>([\s\S]*?)<\/node>)/g;
  let m;
  while ((m = nodeRe.exec(raw)) !== null) {
    nodeCount++;
    const attrs = parseOsmAttrs(m[1]);
    const lat = Number(attrs.lat);
    const lon = Number(attrs.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      if (lat < actualBounds.minLat) actualBounds.minLat = lat;
      if (lat > actualBounds.maxLat) actualBounds.maxLat = lat;
      if (lon < actualBounds.minLon) actualBounds.minLon = lon;
      if (lon > actualBounds.maxLon) actualBounds.maxLon = lon;
    }
    if (m[3]) {
      ids.add(`node/${attrs.id}`);
      const tags = {};
      const tagRe = /<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g;
      let tm;
      while ((tm = tagRe.exec(m[3])) !== null) {
        tags[unescapeXml(tm[1])] = unescapeXml(tm[2]);
      }
      if (tags.highway) highways[`node:${tags.highway}`] = (highways[`node:${tags.highway}`] || 0) + 1;
      if (tags.shop) shops[tags.shop] = (shops[tags.shop] || 0) + 1;
      if (tags.amenity) amenities[tags.amenity] = (amenities[tags.amenity] || 0) + 1;
      if (tags.name) names.add(tags.name);
      if (tags.place) names.add(`${tags.name || '(place)'} [${tags.place}]`);
    }
  }

  // Match ways
  const wayRe = /<way\s+([^>]*?)>([\s\S]*?)<\/way>/g;
  while ((m = wayRe.exec(raw)) !== null) {
    wayCount++;
    const attrs = parseOsmAttrs(m[1]);
    const tags = {};
    const tagRe = /<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g;
    let tm;
    while ((tm = tagRe.exec(m[2])) !== null) {
      tags[unescapeXml(tm[1])] = unescapeXml(tm[2]);
    }
    if (Object.keys(tags).length > 0) ids.add(`way/${attrs.id}`);
    if (tags.highway) highways[tags.highway] = (highways[tags.highway] || 0) + 1;
    if (tags.building) buildings[tags.building] = (buildings[tags.building] || 0) + 1;
    if (tags.shop) shops[tags.shop] = (shops[tags.shop] || 0) + 1;
    if (tags.amenity) amenities[tags.amenity] = (amenities[tags.amenity] || 0) + 1;
    if (tags.landuse) terrain[`landuse:${tags.landuse}`] = (terrain[`landuse:${tags.landuse}`] || 0) + 1;
    if (tags.natural) terrain[`natural:${tags.natural}`] = (terrain[`natural:${tags.natural}`] || 0) + 1;
    if (tags.waterway) terrain[`waterway:${tags.waterway}`] = (terrain[`waterway:${tags.waterway}`] || 0) + 1;
    if (tags.name) names.add(tags.name);
  }

  const relRe = /<relation\s+([^>]*?)>/g;
  while ((m = relRe.exec(raw)) !== null) {
    relationCount++;
  }

  return {
    file: path.basename(filePath),
    sizeBytes: stat.size,
    format: 'OSM XML (.osm)',
    declaredBounds,
    bounds: actualBounds,
    nodeCount,
    wayCount,
    relationCount,
    highways,
    buildings,
    shops,
    amenities,
    terrain,
    sampleNames: [...names].slice(0, 40),
    ids,
  };
}

function summarize(obj) {
  return Object.values(obj).reduce((a, b) => a + b, 0);
}

function main() {
  const files = fs.readdirSync(ORIGINAL_DIR);
  const reports = [];

  for (const file of files) {
    const fp = path.join(ORIGINAL_DIR, file);
    if (file.endsWith('.geojson') || file.endsWith('.json')) {
      reports.push(inspectGeoJSON(fp));
    } else if (file.endsWith('.osm') || file.endsWith('.xml')) {
      reports.push(inspectOsmXml(fp));
    }
  }

  for (const r of reports) {
    console.log('\n========================================');
    console.log(`FILE: ${r.file} (${(r.sizeBytes / 1024).toFixed(1)} KB)`);
    console.log(`FORMAT: ${r.format}`);
    if (r.declaredBounds) console.log('DECLARED BOUNDS:', r.declaredBounds);
    console.log('BOUNDS:', r.bounds);
    const widthM = ((r.bounds.maxLon - r.bounds.minLon) * 111320 * Math.cos(((r.bounds.minLat + r.bounds.maxLat) / 2) * Math.PI / 180)).toFixed(0);
    const heightM = ((r.bounds.maxLat - r.bounds.minLat) * 110574).toFixed(0);
    console.log(`APPROX SIZE: ${widthM} m (E-W) x ${heightM} m (N-S)`);
    if (r.featureCount !== undefined) console.log(`FEATURES: ${r.featureCount}`, r.geomTypes);
    if (r.nodeCount !== undefined) console.log(`ELEMENTS: ${r.nodeCount} nodes, ${r.wayCount} ways, ${r.relationCount} relations`);
    console.log(`HIGHWAYS (${summarize(r.highways)}):`, r.highways);
    console.log(`BUILDINGS (${summarize(r.buildings)}):`, r.buildings);
    console.log(`SHOPS (${summarize(r.shops)}):`, r.shops);
    console.log(`AMENITIES (${summarize(r.amenities)}):`, r.amenities);
    console.log(`TERRAIN (${summarize(r.terrain)}):`, r.terrain);
    console.log(`SAMPLE NAMES (${r.sampleNames.length}):`, r.sampleNames.slice(0, 25));
  }

  if (reports.length >= 2) {
    const a = reports[0].ids;
    const b = reports[1].ids;
    let overlap = 0;
    for (const id of a) {
      if (b.has(id)) overlap++;
    }
    console.log('\n========================================');
    console.log(`OVERLAP ANALYSIS:`);
    console.log(`  ${reports[0].file} tagged IDs: ${a.size}`);
    console.log(`  ${reports[1].file} tagged IDs: ${b.size}`);
    console.log(`  Shared IDs (exact duplicates): ${overlap}`);
    console.log(`  Unique to ${reports[0].file}: ${a.size - overlap}`);
    console.log(`  Unique to ${reports[1].file}: ${b.size - overlap}`);
  }
}

main();
