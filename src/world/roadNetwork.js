import * as THREE from 'three';

/**
 * Procedural weathered asphalt canvas texture (zero external assets).
 */
function createAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#333842';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const c = 38 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${c}, ${c + 2}, ${c + 5}, 0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint longitudinal wear
  for (const cx of [74, 182]) {
    const g = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    g.addColorStop(0, 'rgba(20,22,26,0)');
    g.addColorStop(0.5, 'rgba(20,22,26,0.28)');
    g.addColorStop(1, 'rgba(20,22,26,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 28, 0, 56, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural red-and-cream coastal Karnataka laterite shoulder/footpath texture.
 */
function createFootpathTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle paver grid
  ctx.strokeStyle = 'rgba(70, 65, 58, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Yellow & black striped speed breaker canvas texture.
 */
function createBreakerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1e242b';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#facc15';
  for (let x = -64; x < 192; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x + 36, 0);
    ctx.lineTo(x + 20, 0);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Samples a polyline into smoothly curved points while keeping exact start/end junction nodes.
 */
function sampleSmoothPath(points, spacing = 4.2) {
  if (points.length <= 2) {
    const a = points[0];
    const b = points[points.length - 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(2, Math.ceil(len / spacing));
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    return out;
  }

  const vectors = points.map((p) => new THREE.Vector3(p.x, 0, p.z));
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.45);
  const length = curve.getLength();
  const segments = Math.max(points.length * 2, Math.ceil(length / spacing));
  const sampled = curve.getPoints(segments).map((v) => ({ x: v.x, z: v.z }));
  // Pin endpoints strictly to preserve exact junction topology
  sampled[0] = { x: points[0].x, z: points[0].z };
  sampled[sampled.length - 1] = { x: points[points.length - 1].x, z: points[points.length - 1].z };
  return sampled;
}

/**
 * Builds a ribbon BufferGeometry along a sampled 2D polyline at constant height y.
 */
function buildRibbonGeometry(points, width, y, offsetLateral = 0, uvScaleU = 1, uvScaleV = 0.14) {
  const half = width * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  let accumLen = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    // Right-hand perpendicular normal in XZ
    const nx = -tz;
    const nz = tx;

    if (i > 0) {
      accumLen += Math.hypot(p.x - prev.x, p.z - prev.z);
    }

    const cx = p.x + nx * offsetLateral;
    const cz = p.z + nz * offsetLateral;

    positions.push(cx - nx * half, y, cz - nz * half);
    positions.push(cx + nx * half, y, cz + nz * half);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, accumLen * uvScaleV);
    uvs.push(uvScaleU, accumLen * uvScaleV);

    if (i < points.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Shortest squared distance from point (px, pz) to segment (ax, az)-(bx, bz).
 */
function distSqToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return wx * wx + wz * wz;
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) {
    const dx = px - bx;
    const dz = pz - bz;
    return dx * dx + dz * dz;
  }
  const t = c1 / c2;
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

/**
 * Manages the full 3D road network geometry, queries, speed breakers, streetlights & signs.
 */
export class RoadNetwork {
  constructor(mapData, scene) {
    this.scene = scene;
    this.mapData = mapData;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.segments = []; // For spatial queries (roads, props, speed breakers)
    this.speedBreakerList = [];
    this.lampBulbs = []; // Emissive materials toggled for dusk lighting
    this.sampledRoads = [];

    this.asphaltTex = createAsphaltTexture();
    this.footpathTex = createFootpathTexture();
    this.breakerTex = createBreakerTexture();

    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x9b6446, // Coastal Karnataka reddish laterite earth shoulder
      roughness: 0.98,
    });
    this.footpathMat = new THREE.MeshStandardMaterial({
      map: this.footpathTex,
      roughness: 0.9,
    });
    this.whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    this.yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.breakerMat = new THREE.MeshStandardMaterial({ map: this.breakerTex, roughness: 0.72 });
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.7 });
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.6 });
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffd27d,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.lampBulbs.push(this.lampBulbMat);

    this.build();
  }

  build() {
    const { roads, junctions, speedBreakers, crossings } = this.mapData;

    // Sort by tier so major highways layer neatly above narrow lanes
    const sortedRoads = [...roads].sort((a, b) => a.style.tier - b.style.tier);

    for (const road of sortedRoads) {
      const style = road.style;
      const smoothPts = sampleSmoothPath(road.points, 4.0);
      this.sampledRoads.push({ road, pts: smoothPts });

      // Store simplified spatial segments for fast building/tree collision avoidance
      for (let i = 0; i < smoothPts.length - 1; i++) {
        this.segments.push({
          ax: smoothPts[i].x,
          az: smoothPts[i].z,
          bx: smoothPts[i + 1].x,
          bz: smoothPts[i + 1].z,
          halfWidth: style.width * 0.5 + style.shoulder,
          roadWidth: style.width,
          tier: style.tier,
        });
      }

      const baseLift = 0.05 + style.tier * 0.012;

      // Laterite soil road shoulder
      const shoulderGeo = buildRibbonGeometry(smoothPts, style.width + style.shoulder * 2, baseLift - 0.032, 0, 1, 0.12);
      const shoulderMesh = new THREE.Mesh(shoulderGeo, this.shoulderMat);
      shoulderMesh.receiveShadow = true;
      this.group.add(shoulderMesh);

      // Continuous asphalt surface
      const roadGeo = buildRibbonGeometry(smoothPts, style.width, baseLift, 0, 1, 0.14);
      const roadMesh = new THREE.Mesh(roadGeo, this.asphaltMat);
      roadMesh.receiveShadow = true;
      this.group.add(roadMesh);

      // Footpaths on town roads
      if (style.footpath >= 1.2) {
        const offset = style.width * 0.5 + style.footpath * 0.5;
        for (const side of [-1, 1]) {
          const fpGeo = buildRibbonGeometry(smoothPts, style.footpath, baseLift + 0.045, side * offset, 1, 0.25);
          const fpMesh = new THREE.Mesh(fpGeo, this.footpathMat);
          fpMesh.receiveShadow = true;
          this.group.add(fpMesh);
        }
      }

      // Edge lines for secondary/primary/trunk roads
      if (style.tier >= 2) {
        const edgeOffset = style.width * 0.5 - 0.34;
        for (const side of [-1, 1]) {
          const edgeGeo = buildRibbonGeometry(smoothPts, 0.14, baseLift + 0.018, side * edgeOffset, 1, 0.2);
          this.group.add(new THREE.Mesh(edgeGeo, this.whiteLineMat));
        }
      }

      // Center dashes or double yellow divider
      if (style.doubleLine) {
        for (const side of [-0.14, 0.14]) {
          const lineGeo = buildRibbonGeometry(smoothPts, 0.12, baseLift + 0.02, side, 1, 0.2);
          this.group.add(new THREE.Mesh(lineGeo, this.yellowLineMat));
        }
      } else if (style.centerDash) {
        this.addCenterDashes(smoothPts, baseLift + 0.02);
      }

      // Roadside steel barriers on trunk/motorway segments
      if (style.barrier) {
        this.addBarriers(smoothPts, style.width * 0.5 + 0.55);
      }

      // Streetlights along tier >= 1 roads
      if (style.tier >= 1 && road.length > 22) {
        this.addStreetlights(smoothPts, style.width * 0.5 + Math.max(style.footpath, style.shoulder) + 0.35, style.tier >= 2 ? 26 : 36);
      }
    }

    // Seamless circular asphalt aprons at every junction so roads never have gaps
    for (const j of junctions) {
      const r = j.maxWidth * 0.58 + 0.35;
      const apronGeo = new THREE.CircleGeometry(r, 18);
      apronGeo.rotateX(-Math.PI / 2);
      const apron = new THREE.Mesh(apronGeo, this.asphaltMat);
      apron.position.set(j.x, 0.055 + j.maxTier * 0.012, j.z);
      apron.receiveShadow = true;
      this.group.add(apron);

      // Add zebra crossings & occasional warning sign at larger intersections
      if (j.degree >= 3 && j.maxTier >= 2) {
        this.addJunctionZebra(j);
      }
    }

    // Explicit OSM crossings
    for (const c of crossings) {
      this.addZebraAtPoint(c.x, c.z);
    }

    // Explicit OSM speed breakers + tasteful automatic ones on long residential/secondary roads
    for (const sb of speedBreakers) {
      this.addSpeedBreakerNear(sb.x, sb.z);
    }
    this.addAutoSpeedBreakers();
  }

  addCenterDashes(pts, y) {
    const dashLen = 3.2;
    const gap = 3.8;
    const dashGeo = new THREE.PlaneGeometry(0.16, dashLen);
    dashGeo.rotateX(-Math.PI / 2);

    let accum = 0;
    let nextDash = 2.0;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.1) continue;
      const heading = Math.atan2(b.x - a.x, b.z - a.z);

      while (nextDash < accum + len) {
        const t = (nextDash - accum) / len;
        const m = new THREE.Mesh(dashGeo, this.whiteLineMat);
        m.position.set(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t);
        m.rotation.y = heading;
        this.group.add(m);
        nextDash += dashLen + gap;
      }
      accum += len;
    }
  }

  addBarriers(pts, offset) {
    const postGeo = new THREE.BoxGeometry(0.12, 0.72, 0.12);
    const beamGeo = new THREE.BoxGeometry(0.1, 0.24, 1);

    for (let i = 0; i < pts.length - 1; i += 2) {
      const a = pts[i];
      const b = pts[Math.min(pts.length - 1, i + 2)];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 2) continue;

      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;

      // Skip barriers right inside junctions
      if (this.isNearJunction(mx, mz, 9)) continue;

      for (const side of [-1, 1]) {
        const beam = new THREE.Mesh(beamGeo, this.railMat);
        beam.scale.set(1, 1, len * 0.92);
        beam.position.set(mx + nx * side * offset, 0.56, mz + nz * side * offset);
        beam.rotation.y = angle;
        this.group.add(beam);

        const post = new THREE.Mesh(postGeo, this.poleMat);
        post.position.set(a.x + nx * side * offset, 0.36, a.z + nz * side * offset);
        this.group.add(post);
      }
    }
  }

  addStreetlights(pts, offset, spacing = 30) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6);
    const armGeo = new THREE.BoxGeometry(1.7, 0.1, 0.1);
    const headGeo = new THREE.BoxGeometry(0.55, 0.14, 0.28);

    let accum = 0;
    let nextLamp = 14;
    let sideToggle = 1;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.2) continue;
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);

      while (nextLamp < accum + len) {
        const t = (nextLamp - accum) / len;
        const px = a.x + (b.x - a.x) * t + nx * sideToggle * offset;
        const pz = a.z + (b.z - a.z) * t + nz * sideToggle * offset;

        if (!this.isNearJunction(px, pz, 7.5)) {
          const lamp = new THREE.Group();
          const pole = new THREE.Mesh(poleGeo, this.poleMat);
          pole.position.y = 3.1;
          lamp.add(pole);

          const arm = new THREE.Mesh(armGeo, this.poleMat);
          arm.position.set(-sideToggle * 0.85, 6.1, 0);
          lamp.add(arm);

          const head = new THREE.Mesh(headGeo, this.lampBulbMat);
          head.position.set(-sideToggle * 1.55, 6.02, 0);
          lamp.add(head);

          lamp.position.set(px, 0, pz);
          lamp.rotation.y = angle + Math.PI * 0.5;
          this.group.add(lamp);
        }

        sideToggle *= -1;
        nextLamp += spacing;
      }
      accum += len;
    }
  }

  addJunctionZebra(junction) {
    // Draw zebra strips slightly away from junction center along up to 2 connected roads
    const used = new Set();
    for (const rIdx of junction.roads) {
      if (used.size >= 2 || used.has(rIdx)) continue;
      const road = this.mapData.roads[rIdx];
      if (!road || road.points.length < 2) continue;

      let bestDir = null;
      for (let i = 0; i < road.points.length; i++) {
        const p = road.points[i];
        const d = Math.hypot(p.x - junction.x, p.z - junction.z);
        if (d < 1.5) {
          const nb = road.points[i + 1] || road.points[i - 1];
          if (nb) {
            const dl = Math.hypot(nb.x - p.x, nb.z - p.z) || 1;
            bestDir = { x: (nb.x - p.x) / dl, z: (nb.z - p.z) / dl };
          }
          break;
        }
      }
      if (!bestDir) continue;
      const dist = junction.maxWidth * 0.65 + 2.2;
      const zx = junction.x + bestDir.x * dist;
      const zz = junction.z + bestDir.z * dist;
      const angle = Math.atan2(bestDir.x, bestDir.z);
      this.buildZebraStrips(zx, zz, angle, road.style.width * 0.88, 0.08 + road.style.tier * 0.012);
      used.add(rIdx);
    }
  }

  addZebraAtPoint(x, z) {
    const nearest = this.findNearestRoadSegment(x, z);
    if (!nearest || nearest.dist > 10) return;
    const angle = Math.atan2(nearest.seg.bx - nearest.seg.ax, nearest.seg.bz - nearest.seg.az);
    this.buildZebraStrips(x, z, angle, nearest.seg.roadWidth * 0.86, 0.09);
  }

  buildZebraStrips(cx, cz, angle, width, y) {
    const count = Math.max(4, Math.floor(width / 1.1));
    const stripGeo = new THREE.PlaneGeometry(0.45, 2.2);
    stripGeo.rotateX(-Math.PI / 2);

    const zebra = new THREE.Group();
    zebra.position.set(cx, y, cz);
    zebra.rotation.y = angle;
    for (let i = 0; i < count; i++) {
      const strip = new THREE.Mesh(stripGeo, this.whiteLineMat);
      const xOff = -width * 0.5 + (i + 0.5) * (width / count);
      strip.position.set(xOff, 0, 0);
      zebra.add(strip);
    }
    this.group.add(zebra);
  }

  addSpeedBreakerNear(x, z) {
    const nearest = this.findNearestRoadSegment(x, z);
    if (!nearest || nearest.dist > 12) return;
    const s = nearest.seg;
    const angle = Math.atan2(s.bx - s.ax, s.bz - s.az);
    this.placeSpeedBreaker(x, z, angle, s.roadWidth * 0.96, 0.06 + s.tier * 0.012);
  }

  addAutoSpeedBreakers() {
    // Place speed breakers on a few long town roads so driving feels authentically Indian
    let placed = 0;
    for (const { road, pts } of this.sampledRoads) {
      if (placed >= 4) break;
      if (road.length < 70 || road.style.tier >= 4 || road.style.tier === 0) continue;
      const midIdx = Math.floor(pts.length * 0.5);
      const a = pts[midIdx];
      const b = pts[Math.min(pts.length - 1, midIdx + 1)];
      if (!a || !b || this.isNearJunction(a.x, a.z, 18)) continue;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      this.placeSpeedBreaker(a.x, a.z, angle, road.style.width * 0.95, 0.06 + road.style.tier * 0.012);
      placed++;
    }
  }

  placeSpeedBreaker(x, z, angle, width, baseY) {
    const breakerGeo = new THREE.CylinderGeometry(0.45, 0.45, width, 10, 1, false, 0, Math.PI);
    breakerGeo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(breakerGeo, this.breakerMat);
    mesh.scale.set(1, 0.34, 1.3);
    mesh.position.set(x, baseY, z);
    mesh.rotation.y = angle;
    this.group.add(mesh);

    // Yellow speed-breaker warning sign on roadside
    const signGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), this.poleMat);
    pole.position.y = 1.1;
    signGroup.add(pole);

    const board = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.72, 3),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
    );
    board.position.y = 2.25;
    signGroup.add(board);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x111827 })
    );
    inner.position.set(0, 2.15, 0.05);
    signGroup.add(inner);

    const sideX = Math.cos(angle) * (width * 0.5 + 1.1);
    const sideZ = -Math.sin(angle) * (width * 0.5 + 1.1);
    signGroup.position.set(x + sideX, 0, z + sideZ);
    signGroup.rotation.y = angle + Math.PI;
    this.group.add(signGroup);

    this.speedBreakerList.push({ x, z, radius: width * 0.52 });
  }

  getSpeedBreakerBump(x, z) {
    for (const sb of this.speedBreakerList) {
      const d = Math.hypot(x - sb.x, z - sb.z);
      if (d < 1.35) {
        return Math.cos((d / 1.35) * Math.PI * 0.5) * 0.18;
      }
    }
    return 0;
  }

  isNearJunction(x, z, dist) {
    for (const j of this.mapData.junctions) {
      if (j.degree >= 2 && Math.hypot(x - j.x, z - j.z) < dist) {
        return true;
      }
    }
    return false;
  }

  findNearestRoadSegment(x, z) {
    let bestDistSq = Infinity;
    let bestSeg = null;
    for (const seg of this.segments) {
      const dSq = distSqToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = seg;
      }
    }
    if (!bestSeg) return null;
    return { dist: Math.sqrt(bestDistSq), seg: bestSeg };
  }

  /**
   * Returns true if (x, z) is within margin metres of any drivable road or shoulder.
   */
  isPointOnRoad(x, z, extraMargin = 0) {
    for (const seg of this.segments) {
      const thresh = seg.halfWidth + extraMargin;
      if (distSqToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz) < thresh * thresh) {
        return true;
      }
    }
    return false;
  }

  setNightMode(isEvening) {
    for (const mat of this.lampBulbs) {
      mat.emissiveIntensity = isEvening ? 2.8 : 0.25;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.asphaltTex.dispose();
    this.footpathTex.dispose();
    this.breakerTex.dispose();
    this.asphaltMat.dispose();
    this.shoulderMat.dispose();
    this.footpathMat.dispose();
    this.whiteLineMat.dispose();
    this.yellowLineMat.dispose();
    this.breakerMat.dispose();
    this.railMat.dispose();
    this.poleMat.dispose();
    this.lampBulbMat.dispose();
  }
}
