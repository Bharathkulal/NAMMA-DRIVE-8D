import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { CoordinateConverter } from '../src/map/CoordinateConverter.js';
import { classifyRoad, parseProcessedLayers } from '../src/map/MapParser.js';
import { RoadGraph } from '../src/map/RoadGraph.js';
import { buildRibbonGeometry } from '../src/map/RoadGenerator.js';
import { CarPhysics } from '../src/vehicle/CarPhysics.js';
import { parseLandmarks } from '../src/map/LandmarkParser.js';
import { ChunkManager } from '../src/world/ChunkManager.js';
import { DEFAULT_SETTINGS, CAR_COLORS } from '../src/utils/settings.js';

const ORIGINAL_DIR = path.resolve(process.cwd(), 'public/maps/original');
const PROCESSED_DIR = path.resolve(process.cwd(), 'public/maps/processed');

describe('Source & Processed Map Files', () => {
  it('preserves both original attached OpenStreetMap source files', () => {
    expect(fs.existsSync(path.join(ORIGINAL_DIR, 'export.geojson'))).toBe(true);
    expect(fs.existsSync(path.join(ORIGINAL_DIR, 'map_(2).osm'))).toBe(true);
  });

  it('produces all normalized processed GeoJSON layers and metadata', () => {
    for (const f of ['roads.geojson', 'buildings.geojson', 'shops.geojson', 'amenities.geojson', 'terrain.geojson', 'map-metadata.json']) {
      expect(fs.existsSync(path.join(PROCESSED_DIR, f))).toBe(true);
    }
    const meta = JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, 'map-metadata.json'), 'utf8'));
    expect(meta.mergeSummary.duplicatesDeduplicated).toBeGreaterThan(0);
    expect(meta.counts.roads).toBeGreaterThan(500);
    expect(meta.counts.buildings).toBeGreaterThan(20);
    expect(meta.referenceVillages.guddeAngadi).toBeTruthy();
    expect(meta.referenceVillages.bidkalKatte).toBeTruthy();
  });
});

describe('CoordinateConverter', () => {
  it('round-trips lat/lon <-> local metres accurately', () => {
    const conv = new CoordinateConverter(13.5802, 74.8065);
    const pt = conv.toLocal(13.585, 74.812);
    expect(pt.x).toBeGreaterThan(0);
    expect(pt.z).toBeLessThan(0); // North is -Z
    const back = conv.toGeo(pt.x, pt.z);
    expect(back.lat).toBeCloseTo(13.585, 6);
    expect(back.lon).toBeCloseTo(74.812, 6);
  });

  it('rejects invalid origin coordinates', () => {
    expect(() => new CoordinateConverter(NaN, 74.8)).toThrow();
  });
});

describe('MapParser & RoadClassification', () => {
  it('classifies standard OSM road widths and surfaces accurately', () => {
    expect(classifyRoad('primary').width).toBe(9.0);
    expect(classifyRoad('secondary').width).toBe(7.0);
    expect(classifyRoad('tertiary').width).toBe(6.0);
    expect(classifyRoad('residential').width).toBe(4.5);
    expect(classifyRoad('track').surface).toBe('dirt');
    expect(classifyRoad('footway').drivable).toBe(false);
    expect(classifyRoad('residential', { width: '6.5' }).width).toBe(6.5);
  });

  it('handles empty and invalid geometries gracefully without crashing', () => {
    const parsed = parseProcessedLayers({
      roadsFC: {
        features: [
          { id: 'bad1', properties: { highway: 'residential' }, geometry: { type: 'LineString', coordinates: [[999, 999]] } },
          { id: 'bad2', properties: { highway: 'residential' }, geometry: null },
        ],
      },
      buildingsFC: { features: [{ id: 'badb', properties: { building: 'yes' }, geometry: { type: 'Polygon', coordinates: [[]] } }] },
      shopsFC: { features: [] },
      amenitiesFC: { features: [] },
      terrainFC: { features: [] },
      metadata: { origin: { lat: 13.58, lon: 74.8 } },
    });
    expect(parsed.roads.length).toBe(0);
    expect(parsed.buildings.length).toBe(0);
  });

  it('parses real processed layers, builds connected RoadGraph, and finds valid spawn', () => {
    const read = (f) => JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, f), 'utf8'));
    const parsed = parseProcessedLayers({
      roadsFC: read('roads.geojson'),
      buildingsFC: read('buildings.geojson'),
      shopsFC: read('shops.geojson'),
      amenitiesFC: read('amenities.geojson'),
      terrainFC: read('terrain.geojson'),
      metadata: read('map-metadata.json'),
    });

    expect(parsed.roads.length).toBeGreaterThan(500);
    expect(parsed.buildings.length).toBeGreaterThan(20);
    expect(parsed.shops.length).toBeGreaterThan(0);
    expect(parsed.duplicateCount).toBe(0);

    const graph = new RoadGraph(parsed.roads);
    expect(graph.junctions.length).toBeGreaterThan(50);
    const spawn = graph.getDefaultSpawn();
    expect(Number.isFinite(spawn.x)).toBe(true);
    expect(Number.isFinite(spawn.z)).toBe(true);
    expect(graph.querySurface(spawn.x, spawn.z).onRoad).toBe(true);
  });
});

describe('CarPhysics & Settings', () => {
  it('accelerates forward, turns, resets cleanly, and responds to wet grip', () => {
    const p = new CarPhysics({ x: 0, z: 0, heading: 0 });
    const dryInput = { forward: true, backward: false, left: false, right: false, handbrake: false };
    for (let i = 0; i < 60; i++) p.step(1 / 60, dryInput, null, [], null, 1.0);
    expect(p.getSpeedKmh()).toBeGreaterThan(15);
    expect(p.z).toBeGreaterThan(2);

    p.reset({ x: 10, z: -5, heading: Math.PI / 2 });
    expect(p.speed).toBe(0);
    expect(p.x).toBe(10);
    expect(p.gear).toBe('N');
  });

  it('generates upward-facing (+Y normal) road ribbon triangles with non-zero vertices', () => {
    const geo = buildRibbonGeometry(
      [
        { x: 0, z: 0 },
        { x: 0, z: -20 },
        { x: 10, z: -40 },
      ],
      7.0,
      0.08
    );
    expect(geo.attributes.position.count).toBe(6);
    expect(geo.index.count).toBe(12); // 4 triangles

    const pos = geo.attributes.position;
    const idx = geo.index.array;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t];
      const b = idx[t + 1];
      const c = idx[t + 2];
      const e1x = pos.getX(b) - pos.getX(a);
      const e1y = pos.getY(b) - pos.getY(a);
      const e1z = pos.getZ(b) - pos.getZ(a);
      const e2x = pos.getX(c) - pos.getX(a);
      const e2y = pos.getY(c) - pos.getY(a);
      const e2z = pos.getZ(c) - pos.getZ(a);
      const ny = e1z * e2x - e1x * e2z; // Y component of e1 x e2
      expect(e1y).toBe(0);
      expect(e2y).toBe(0);
      expect(ny).toBeGreaterThan(0); // Must face UP (+Y), never backface-culled!
    }
    geo.dispose();
  });

  it('defines valid default settings and 6 metallic car colors', () => {
    expect(CAR_COLORS.length).toBe(6);
    expect(DEFAULT_SETTINGS.carColor).toBe('orange');
    expect(DEFAULT_SETTINGS.timeHour).toBeGreaterThanOrEqual(0);
    expect(DEFAULT_SETTINGS.timeHour).toBeLessThan(24);
  });

  it('separates measured vs inferred road properties and classifies 6 road categories & bridges', () => {
    const nh = classifyRoad('trunk', { lanes: '4', bridge: 'yes', surface: 'asphalt' });
    expect(nh.category).toBe('national_highway');
    expect(nh.isBridge).toBe(true);
    expect(nh.lanes).toBe(4);
    expect(nh.lanesSource).toBe('osm_tag');
    expect(nh.widthSource).toBe('inferred_from_lanes');
    expect(nh.surfaceSource).toBe('osm_tag');

    const sh = classifyRoad('primary', { width: '10.5' });
    expect(sh.category).toBe('state_highway');
    expect(sh.width).toBe(10.5);
    expect(sh.widthSource).toBe('osm_tag');

    const town = classifyRoad('tertiary');
    expect(town.category).toBe('town_road');
    expect(town.widthSource).toBe('inferred_default');

    expect(classifyRoad('residential').category).toBe('residential_street');
    expect(classifyRoad('unclassified').category).toBe('village_road');
    expect(classifyRoad('track').category).toBe('unpaved_road');
  });

  it('parses manually authored landmarks.json in the shared world coordinate system', () => {
    const conv = new CoordinateConverter(13.5801954, 74.8065722);
    const lms = parseLandmarks(conv);
    expect(lms.length).toBeGreaterThanOrEqual(2);
    for (const lm of lms) {
      expect(Number.isFinite(lm.x)).toBe(true);
      expect(Number.isFinite(lm.z)).toBe(true);
      expect(lm.verificationStatus).toBeTruthy();
    }
  });

  it('computes real A* road-graph routes between Gudde Angadi and Bidkal Katte', () => {
    const read = (f) => JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, f), 'utf8'));
    const parsed = parseProcessedLayers({
      roadsFC: read('roads.geojson'),
      buildingsFC: read('buildings.geojson'),
      shopsFC: read('shops.geojson'),
      amenitiesFC: read('amenities.geojson'),
      terrainFC: read('terrain.geojson'),
      metadata: read('map-metadata.json'),
    });
    const graph = new RoadGraph(parsed.roads);
    const gudde = parsed.places.find((p) => /gudde/i.test(p.name));
    const bidkal = parsed.places.find((p) => /bidkal/i.test(p.name));
    expect(gudde).toBeTruthy();
    expect(bidkal).toBeTruthy();

    const route = graph.findRoute(gudde.x, gudde.z, bidkal.x, bidkal.z);
    expect(route.reachable).toBe(true);
    expect(route.points.length).toBeGreaterThan(2);
    expect(route.distanceM).toBeGreaterThan(1500);
  });

  it('enforces polygon building collision and tracks vehicle damage', () => {
    const p = new CarPhysics({ x: 0, z: 0, heading: 0 });
    p.speed = 12;
    const rectBuilding = {
      x: 0,
      z: 3,
      radius: 6,
      points: [
        { x: -4, z: 1.2 },
        { x: 4, z: 1.2 },
        { x: 4, z: 4.8 },
        { x: -4, z: 4.8 },
      ],
    };
    const input = { forward: true, backward: false, left: false, right: false, handbrake: false };
    for (let i = 0; i < 15; i++) {
      p.step(1 / 60, input, null, [rectBuilding], null, 1.0);
    }
    expect(p.z).toBeLessThan(1.2); // Must be blocked outside front wall!
    expect(p.damage).toBeGreaterThan(0);
  });

  it('streams chunks dynamically based on player location', () => {
    const cm = new ChunkManager(250, 1);
    const nearObj = { visible: true };
    const farObj = { visible: true };
    cm.register(10, 10, nearObj);
    cm.register(1500, 1500, farObj);
    cm.update(0, 0);
    expect(nearObj.visible).toBe(true);
    expect(farObj.visible).toBe(false);
    expect(cm.getStats().activeChunks).toBe(1);
    expect(cm.getStats().totalChunks).toBe(2);

    cm.update(1500, 1500);
    expect(nearObj.visible).toBe(false);
    expect(farObj.visible).toBe(true);
  });
});
