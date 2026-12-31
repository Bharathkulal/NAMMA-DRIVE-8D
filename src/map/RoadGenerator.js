import * as THREE from 'three';
import { buildJunctionMeshes } from './JunctionGenerator.js';
import { buildRoadMaterials, disposeRoadMaterials } from '../roads/RoadMaterials.js';

/**
 * Builds an UPWARD-FACING (+Y normal, CCW winding) road ribbon BufferGeometry.
 * Includes miter clamping on sharp bends to avoid twisted/self-overlapping ribbons.
 * Exported so automated tests can verify triangle count & upward face normals directly!
 */
export function buildRibbonGeometry(points, width, y, offset = 0) {
  const half = width * 0.5;
  const pos = [];
  const norm = [];
  const uv = [];
  const idx = [];
  let lenAcc = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const nx = -tz;
    const nz = tx;
    if (i > 0) lenAcc += Math.hypot(p.x - prev.x, p.z - prev.z);

    // Gentle miter width compensation capped to avoid spikes at hairpin bends
    let miterScale = 1.0;
    if (i > 0 && i < points.length - 1) {
      let t1x = p.x - prev.x;
      let t1z = p.z - prev.z;
      const l1 = Math.hypot(t1x, t1z) || 1;
      t1x /= l1;
      t1z /= l1;
      const dot = Math.max(0.55, nx * -t1z + nz * t1x);
      miterScale = Math.min(1.38, 1 / dot);
    }

    const cx = p.x + nx * offset;
    const cz = p.z + nz * offset;
    pos.push(
      cx - nx * half * miterScale,
      y,
      cz - nz * half * miterScale,
      cx + nx * half * miterScale,
      y,
      cz + nz * half * miterScale
    );
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(0, lenAcc * 0.14, 1, lenAcc * 0.14);

    if (i < points.length - 1) {
      const a = i * 2;
      // VERIFIED CCW UPWARD WINDING: (a+1 - a) x (a+2 - a) = (0, +1, 0)
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Builds concrete parapet rails along real OSM bridge=yes road segments.
 */
function buildBridgeParapet(points, offset, yBase, height = 0.95, thickness = 0.34) {
  const halfT = thickness * 0.5;
  const pos = [];
  const idx = [];
  let vOff = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const ax = a.x + nx * offset;
    const az = a.z + nz * offset;
    const bx = b.x + nx * offset;
    const bz = b.z + nz * offset;

    // 8 vertices for box segment
    pos.push(
      ax - nx * halfT, yBase, az - nz * halfT,
      ax + nx * halfT, yBase, az + nz * halfT,
      bx - nx * halfT, yBase, bz - nz * halfT,
      bx + nx * halfT, yBase, bz + nz * halfT,
      ax - nx * halfT, yBase + height, az - nz * halfT,
      ax + nx * halfT, yBase + height, az + nz * halfT,
      bx - nx * halfT, yBase + height, bz - nz * halfT,
      bx + nx * halfT, yBase + height, bz + nz * halfT
    );
    const v = vOff;
    idx.push(
      v + 4, v + 5, v + 6, v + 5, v + 7, v + 6, // top
      v + 0, v + 2, v + 4, v + 2, v + 6, v + 4, // side 1
      v + 1, v + 5, v + 3, v + 3, v + 5, v + 7  // side 2
    );
    vOff += 8;
  }

  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function mergeGeometriesSimple(geos) {
  if (geos.length === 0) return null;
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const idx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  let hasUv = true;
  for (const g of geos) {
    if (!g.attributes.uv) hasUv = false;
    pos.set(g.attributes.position.array, vOff * 3);
    norm.set(g.attributes.normal.array, vOff * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vOff * 2);
    const gi = g.index.array;
    for (let k = 0; k < gi.length; k++) {
      idx[iOff + k] = gi[k] + vOff;
    }
    vOff += g.attributes.position.count;
    iOff += gi.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (hasUv) merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

/**
 * Generates PBR merged road meshes across all 6 Indian road categories,
 * concrete & mud shoulders, roadside drainage channels, 23 real OSM bridge decks
 * with railings, wet-road specular roughness updates, puddles, junctions, and streetlights.
 */
export class RoadGenerator {
  constructor(roads, roadGraph, scene, places = []) {
    this.scene = scene;
    this.roads = roads;
    this.roadGraph = roadGraph;
    this.places = places;
    this.group = new THREE.Group();
    this.group.name = 'roads-group';
    this.scene.add(this.group);
    this.renderedRoadCount = 0;
    this.bridgeCount = 0;

    const { materials, textures } = buildRoadMaterials();
    this.materials = materials;
    this.textures = textures;

    this.build();
  }

  isNearAnyVillage(x, z, r = 950) {
    if (Math.hypot(x, z) < r) return true;
    for (const pl of this.places) {
      if (Math.hypot(x - pl.x, z - pl.z) < r * 0.75) return true;
    }
    return false;
  }

  build() {
    const highwayGeos = [];
    const townAsphaltGeos = [];
    const dirtGeos = [];
    const mudShoulderGeos = [];
    const concreteShoulderGeos = [];
    const drainGeos = [];
    const bridgeRailGeos = [];
    const edgeGeos = [];
    const centerGeos = [];
    const puddleGeos = [];
    const streetlightPositions = [];
    const electricPolePositions = [];

    const sorted = [...this.roads].sort((a, b) => a.style.tier - b.style.tier);

    for (const road of sorted) {
      const s = road.style;
      const pts = road.points;
      if (pts.length < 2) continue;

      this.renderedRoadCount++;
      const baseLift = 0.08 + Math.max(0, s.tier) * 0.012;

      const renderWidth = s.category === 'state_highway' ? Math.min(s.width, 6.2) : s.width;
      const shoulderTotal = renderWidth + (s.shoulder + 1.8) * 2;
      if (s.drivable) {
        if (s.isBridge) {
          concreteShoulderGeos.push(buildRibbonGeometry(pts, renderWidth + s.shoulder * 2, baseLift - 0.036));
        } else {
          // Broad sandy coastal shoulders blending seamlessly into ground (like Image 2!)
          mudShoulderGeos.push(buildRibbonGeometry(pts, shoulderTotal, baseLift - 0.04));
        }
      }

      if (s.hasDrain && s.drivable && s.category === 'town_road') {
        const drainOff = renderWidth * 0.5 + s.shoulder + 0.45;
        drainGeos.push(buildRibbonGeometry(pts, 0.34, baseLift - 0.036, drainOff));
        drainGeos.push(buildRibbonGeometry(pts, 0.34, baseLift - 0.036, -drainOff));
      }

      if (s.surface === 'asphalt') {
        if (s.tier >= 3 || s.category === 'national_highway' || s.category === 'state_highway') {
          highwayGeos.push(buildRibbonGeometry(pts, renderWidth, baseLift));
        } else {
          townAsphaltGeos.push(buildRibbonGeometry(pts, renderWidth, baseLift));
        }
      } else {
        dirtGeos.push(buildRibbonGeometry(pts, renderWidth, baseLift));
      }

      // Bridge concrete parapets on real OSM bridge=yes segments
      if (s.isBridge) {
        this.bridgeCount++;
        const railOff = renderWidth * 0.5 + s.shoulder * 0.65;
        const leftRail = buildBridgeParapet(pts, railOff, baseLift - 0.04, 1.05, 0.36);
        const rightRail = buildBridgeParapet(pts, -railOff, baseLift - 0.04, 1.05, 0.36);
        if (leftRail) bridgeRailGeos.push(leftRail);
        if (rightRail) bridgeRailGeos.push(rightRail);
      }

      // Worn thin white edge lines (matching Image 2!)
      if (s.tier >= 2 && s.surface === 'asphalt') {
        const edgeOff = renderWidth * 0.5 - 0.32;
        edgeGeos.push(buildRibbonGeometry(pts, 0.11, baseLift + 0.025, edgeOff));
        edgeGeos.push(buildRibbonGeometry(pts, 0.11, baseLift + 0.025, -edgeOff));
      }

      // Lane dividers based on measured lane count & road category
      if (s.doubleLine) {
        centerGeos.push(buildRibbonGeometry(pts, 0.14, baseLift + 0.028, 0.16));
        centerGeos.push(buildRibbonGeometry(pts, 0.14, baseLift + 0.028, -0.16));
        if (s.lanes >= 4) {
          for (const laneOff of [s.width * 0.25, -s.width * 0.25]) {
            for (let i = 1; i < pts.length; i++) {
              const a = pts[i - 1];
              const b = pts[i];
              const len = Math.hypot(b.x - a.x, b.z - a.z);
              const steps = Math.floor(len / 9);
              for (let k = 0; k < steps; k++) {
                const t0 = (k * 9 + 1) / len;
                const t1 = Math.min(1, (k * 9 + 4.5) / len);
                if (t1 <= t0) continue;
                edgeGeos.push(
                  buildRibbonGeometry(
                    [
                      { x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0 },
                      { x: a.x + (b.x - a.x) * t1, z: a.z + (b.z - a.z) * t1 },
                    ],
                    0.12,
                    baseLift + 0.026,
                    laneOff
                  )
                );
              }
            }
          }
        }
      } else if (s.surface === 'asphalt' && s.tier >= 4) {
        // Dashed center markings reserved for wide multi-lane highways (coastal village roads stay clean like Image 2!)
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          if (len < 4) continue;
          const step = s.tier >= 2 ? 8 : 10;
          const steps = Math.floor(len / step);
          for (let k = 0; k < steps; k++) {
            const t0 = (k * step + 1) / len;
            const t1 = Math.min(1, (k * step + 4.4) / len);
            if (t1 <= t0) continue;
            edgeGeos.push(
              buildRibbonGeometry(
                [
                  { x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0 },
                  { x: a.x + (b.x - a.x) * t1, z: a.z + (b.z - a.z) * t1 },
                ],
                0.13,
                baseLift + 0.026
              )
            );
          }
        }
      }

      // Collect streetlights, electricity poles & rain puddles near EVERY village hub
      if (s.tier >= 1 && s.surface === 'asphalt') {
        let accum = 0;
        let nextLamp = 18;
        let nextPole = 30;
        let side = 1;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          if (len < 0.5) continue;
          const nx = -(b.z - a.z) / len;
          const nz = (b.x - a.x) / len;
          const ang = Math.atan2(b.x - a.x, b.z - a.z);

          if (this.isNearAnyVillage(a.x, a.z, 900)) {
            while (nextLamp < accum + len && streetlightPositions.length < 520) {
              const t = (nextLamp - accum) / len;
              streetlightPositions.push({
                x: a.x + (b.x - a.x) * t + nx * side * (s.width * 0.5 + s.shoulder + 0.55),
                z: a.z + (b.z - a.z) * t + nz * side * (s.width * 0.5 + s.shoulder + 0.55),
                angle: ang,
                side,
              });
              side *= -1;
              nextLamp += s.tier >= 3 ? 42 : 68;
            }
            while (nextPole < accum + len && electricPolePositions.length < 360) {
              const t = (nextPole - accum) / len;
              electricPolePositions.push({
                x: a.x + (b.x - a.x) * t + nx * (s.width * 0.5 + s.shoulder + 1.8),
                z: a.z + (b.z - a.z) * t + nz * (s.width * 0.5 + s.shoulder + 1.8),
                angle: ang,
              });
              nextPole += 65;
            }
          }

          if (i % 5 === 0 && this.isNearAnyVillage(a.x, a.z, 750) && puddleGeos.length < 380) {
            const pg = new THREE.CircleGeometry(1.1 + Math.random() * 1.25, 8);
            pg.rotateX(-Math.PI / 2);
            pg.translate(
              a.x + (Math.random() - 0.5) * s.width * 0.4,
              baseLift + 0.032,
              a.z + (Math.random() - 0.5) * s.width * 0.4
            );
            puddleGeos.push(pg);
          }
          accum += len;
        }
      }
    }

    const addMerged = (geos, mat, name, receiveShadow = true, castShadow = false) => {
      const m = mergeGeometriesSimple(geos);
      if (!m) return;
      const mesh = new THREE.Mesh(m, mat);
      mesh.name = name;
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow = castShadow;
      mesh.renderOrder = name === 'road-markings' || name === 'road-centerlines' ? 2 : name.includes('asphalt') ? 1 : 0;
      this.group.add(mesh);
    };

    addMerged(mudShoulderGeos, this.materials.shoulder, 'road-mud-shoulders', true);
    addMerged(concreteShoulderGeos, this.materials.concreteShoulder, 'road-concrete-shoulders', true);
    addMerged(drainGeos, this.materials.drain, 'road-drainage', true);
    addMerged(highwayGeos, this.materials.asphalt, 'road-highway-asphalt', true);
    addMerged(townAsphaltGeos, this.materials.townAsphalt, 'road-town-asphalt', true);
    addMerged(dirtGeos, this.materials.dirt, 'road-dirt', true);
    addMerged(bridgeRailGeos, this.materials.bridgeConcrete, 'road-bridge-parapets', true, true);
    addMerged(edgeGeos, this.materials.edgeWhite, 'road-markings', false);
    addMerged(centerGeos, this.materials.centerYellow, 'road-centerlines', false);
    addMerged(puddleGeos, this.materials.puddle, 'road-puddles', false);

    // Junction aprons + zebra crossings + signs
    this.group.add(buildJunctionMeshes(this.roadGraph.junctions, this.materials, this.places));

    // Instanced streetlights
    if (streetlightPositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.12, 6.2, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.6 });
      const armGeo = new THREE.BoxGeometry(0.95, 0.09, 0.09);
      const bulbGeo = new THREE.BoxGeometry(0.56, 0.14, 0.28);

      const poles = new THREE.InstancedMesh(poleGeo, poleMat, streetlightPositions.length);
      const arms = new THREE.InstancedMesh(armGeo, poleMat, streetlightPositions.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, this.materials.lampBulb, streetlightPositions.length);
      const dummy = new THREE.Object3D();

      streetlightPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, 3.1, lp.z);
        dummy.rotation.set(0, lp.angle, 0);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lp.x - Math.cos(lp.angle) * lp.side * 0.42, 6.1, lp.z + Math.sin(lp.angle) * lp.side * 0.42);
        dummy.rotation.set(0, lp.angle, 0);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lp.x - Math.cos(lp.angle) * lp.side * 0.72, 6.02, lp.z + Math.sin(lp.angle) * lp.side * 0.72);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      this.group.add(poles, arms, bulbs);
    }

    // Instanced concrete Indian roadside electricity poles with crossbars
    if (electricPolePositions.length > 0) {
      const ePoleGeo = new THREE.BoxGeometry(0.18, 7.6, 0.18);
      const eCrossGeo = new THREE.BoxGeometry(1.65, 0.1, 0.12);
      const eMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
      const ePoles = new THREE.InstancedMesh(ePoleGeo, eMat, electricPolePositions.length);
      const eCross = new THREE.InstancedMesh(eCrossGeo, eMat, electricPolePositions.length);
      const dummy = new THREE.Object3D();
      electricPolePositions.forEach((ep, i) => {
        dummy.position.set(ep.x, 3.8, ep.z);
        dummy.rotation.set(0, ep.angle, 0);
        dummy.updateMatrix();
        ePoles.setMatrixAt(i, dummy.matrix);
        dummy.position.set(ep.x, 7.1, ep.z);
        dummy.updateMatrix();
        eCross.setMatrixAt(i, dummy.matrix);
      });
      ePoles.instanceMatrix.needsUpdate = true;
      eCross.instanceMatrix.needsUpdate = true;
      this.group.add(ePoles, eCross);

      // Subtle drooping overhead electrical wires connecting adjacent electricity poles on the same corridor
      const wirePts = [];
      for (let i = 1; i < electricPolePositions.length; i++) {
        const a = electricPolePositions[i - 1];
        const b = electricPolePositions[i];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d > 85 || d < 8) continue;
        for (const off of [-0.62, 0.62]) {
          const ax = a.x + Math.cos(a.angle) * off;
          const az = a.z - Math.sin(a.angle) * off;
          const bx = b.x + Math.cos(b.angle) * off;
          const bz = b.z - Math.sin(b.angle) * off;
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          const sag = Math.min(1.2, d * 0.016);
          wirePts.push(ax, 7.12, az, mx, 7.12 - sag, mz, mx, 7.12 - sag, mz, bx, 7.12, bz);
        }
      }
      if (wirePts.length > 0) {
        const wGeo = new THREE.BufferGeometry();
        wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
        const wires = new THREE.LineSegments(
          wGeo,
          new THREE.LineBasicMaterial({ color: 0x1f242b, transparent: true, opacity: 0.72 })
        );
        this.group.add(wires);
      }
    }
  }

  setWetness(wetness = 0) {
    const w = Math.max(0, Math.min(1, wetness));
    this.materials.asphalt.roughness = 0.86 - w * 0.68;
    this.materials.asphalt.metalness = 0.08 + w * 0.34;
    this.materials.townAsphalt.roughness = 0.9 - w * 0.64;
    this.materials.townAsphalt.metalness = 0.04 + w * 0.28;
    const tint = 1 - w * 0.32;
    this.materials.asphalt.color.setRGB(tint, tint, tint * 1.05);
    this.materials.townAsphalt.color.setRGB(tint, tint, tint * 1.05);
    this.materials.puddle.opacity = w * 0.72;
  }

  setStreetlightsOn(amount = 0) {
    this.materials.lampBulb.emissiveIntensity = 0.15 + amount * 3.4;
  }

  dispose() {
    this.scene.remove(this.group);
    disposeRoadMaterials(this.materials, this.textures);
  }
}
