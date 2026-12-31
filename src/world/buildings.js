import * as THREE from 'three';

/**
 * Generates a crisp signboard texture with text and optional category badge.
 */
function createSignTexture(title, subtitle = '', bg = '#0f3d5e', accent = '#f59e0b') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 148, 512, 12);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cleanTitle = String(title || '').slice(0, 26);
  ctx.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(cleanTitle, 256, subtitle ? 68 : 84);

  if (subtitle) {
    ctx.fillStyle = '#ffe599';
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(subtitle).slice(0, 34), 256, 114);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const HOUSE_WALL_COLORS = [0xf7ebd2, 0xf4dfcf, 0xdbe8d8, 0xf6f2e8, 0xe8d9c4, 0xdbe7f0];
const COMMERCIAL_COLORS = [0xede7d9, 0xdbe4ee, 0xf3e0d2, 0xdfe8dc, 0xebe3cc];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Creates a procedural Indian Auto-Rickshaw (iconic black/yellow-green coastal Karnataka style).
 */
export function createAutoRickshaw() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 2.55), bodyMat);
  base.position.y = 0.55;
  base.castShadow = true;
  g.add(base);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.72, 1.85), canopyMat);
  hood.position.set(0, 1.18, 0.25);
  hood.castShadow = true;
  g.add(hood);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.52, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.15, metalness: 0.7 })
  );
  windshield.position.set(0, 1.12, -0.78);
  g.add(windshield);

  const hl = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffe599, emissiveIntensity: 0.8 })
  );
  hl.position.set(0, 0.65, -1.28);
  g.add(hl);

  const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10).rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[0, -1.0], [-0.62, 0.82], [0.62, 0.82]]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.24, wz);
    g.add(w);
  }
  return g;
}

/**
 * Builds coastal Karnataka architecture:
 * - Real OSM building footprints extruded accurately
 * - Mangalore-tiled village houses & compound walls
 * - Local shops/POIs (bus stop, auto stand, darshini, tea stall, bakery, grocery, school, hospital)
 * - Electric poles with sagging overhead cables
 * - Unlabeled filler houses along empty roadsides (NEVER fake business names on real OSM maps)
 */
export class TownBuilder {
  constructor(mapData, roadNetwork, scene) {
    this.mapData = mapData;
    this.roadNetwork = roadNetwork;
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.colliders = []; // { x, z, radius } for solid car response
    this.poiMarkers = []; // For minimap / nearby discovery UI

    this.tileRoofMat = new THREE.MeshStandardMaterial({
      color: 0xb64a2e, // Iconic Mangalore terracotta clay roof tiles
      roughness: 0.82,
    });
    this.wallTrimMat = new THREE.MeshStandardMaterial({ color: 0x9c4b35, roughness: 0.9 });
    this.compoundWallMat = new THREE.MeshStandardMaterial({ color: 0xe3d8c3, roughness: 0.92 });
    this.glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.18, metalness: 0.65 });
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
    this.wireMat = new THREE.LineBasicMaterial({ color: 0x1f2937, transparent: true, opacity: 0.65 });
    this.darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85 });

    this.buildOSMBuildings();
    this.buildPOIStructures();
    this.buildRoadsideVillageHouses();
    this.buildElectricPoles();
  }

  /**
   * Extrudes actual GeoJSON building footprints accurately onto the map.
   */
  buildOSMBuildings() {
    for (const b of this.mapData.buildings) {
      if (b.points.length < 3) continue;

      const isCommercial =
        b.type === 'commercial' ||
        b.type === 'retail' ||
        b.shop ||
        b.amenity;

      const height = isCommercial ? 3.8 * b.levels + 0.6 : 3.2 * b.levels + 0.3;
      const shape = new THREE.Shape();
      shape.moveTo(b.points[0].x, -b.points[0].z);
      for (let i = 1; i < b.points.length; i++) {
        shape.lineTo(b.points[i].x, -b.points[i].z);
      }
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      extrudeGeo.rotateX(-Math.PI / 2);

      const wallMat = new THREE.MeshStandardMaterial({
        color: isCommercial ? pick(COMMERCIAL_COLORS) : pick(HOUSE_WALL_COLORS),
        roughness: 0.86,
      });

      const mesh = new THREE.Mesh(extrudeGeo, wallMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      // Roof cap (parapet for commercial, terracotta hip roof for houses)
      const capGeo = new THREE.ShapeGeometry(shape);
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(
        capGeo,
        isCommercial
          ? new THREE.MeshStandardMaterial({ color: 0x7a808a, roughness: 0.9 })
          : this.tileRoofMat
      );
      cap.position.y = height + 0.04;
      this.group.add(cap);

      // Rooftop Sintex-style water tank on commercial buildings
      if (isCommercial) {
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.6, 1.15, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
        );
        tank.position.set(b.center.x, height + 0.6, b.center.z);
        this.group.add(tank);
      }

      this.colliders.push({ x: b.center.x, z: b.center.z, radius: Math.max(2.6, b.radius * 0.72) });
    }
  }

  /**
   * Builds stylized Indian coastal Karnataka structures at real OSM or Demo POI points.
   */
  buildPOIStructures() {
    for (const poi of this.mapData.pois) {
      const nearest = this.roadNetwork.findNearestRoadSegment(poi.x, poi.z);
      const roadAngle = nearest
        ? Math.atan2(nearest.seg.bx - nearest.seg.ax, nearest.seg.bz - nearest.seg.az)
        : 0;

      // Push structure gently off the asphalt if the OSM pin sits on the road edge
      let px = poi.x;
      let pz = poi.z;
      if (nearest && nearest.dist < nearest.seg.halfWidth + 2.0) {
        const push = nearest.seg.halfWidth + 3.2 - nearest.dist;
        const dx = px - (nearest.seg.ax + nearest.seg.bx) * 0.5;
        const dz = pz - (nearest.seg.az + nearest.seg.bz) * 0.5;
        const dl = Math.hypot(dx, dz) || 1;
        px += (dx / dl) * push;
        pz += (dz / dl) * push;
      }

      let built = null;
      const cat = poi.category;

      if (cat === 'bus_stop') {
        built = this.createBusStop(poi.name);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'taxi') {
        built = this.createAutoStand(poi.name);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'cafe' || cat === 'tea') {
        built = this.createSmallShop(poi.name, 'TEA & SNACKS', '#14532d', '#f59e0b', 0xfef3c7, true);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'bakery') {
        built = this.createSmallShop(poi.name, 'BAKERY', '#7c2d12', '#fbbf24', 0xfff1e6, false);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'supermarket' || cat === 'convenience' || cat === 'grocery') {
        built = this.createSmallShop(poi.name, 'PROVISIONS & GROCERY', '#1e3a8a', '#38bdf8', 0xe0f2fe, false);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'restaurant' || cat === 'fast_food') {
        built = this.createSmallShop(poi.name, 'RESTAURANT / DARSHINI', '#9a3412', '#f97316', 0xffedd5, false);
        built.position.set(px, 0, pz);
        built.rotation.y = roadAngle + Math.PI * 0.5;
      } else if (cat === 'hospital' || cat === 'doctors' || cat === 'blood_bank') {
        built = this.createSignBoardPole(poi.name, 'HEALTHCARE', '#991b1b', '#f8fafc');
        built.position.set(px, 0, pz);
      } else if (cat === 'school') {
        built = this.createSignBoardPole(poi.name, 'SCHOOL', '#1e40af', '#facc15');
        built.position.set(px, 0, pz);
      } else if (cat === 'bank') {
        built = this.createSignBoardPole(poi.name, 'BANK', '#065f46', '#34d399');
        built.position.set(px, 0, pz);
      } else {
        built = this.createSignBoardPole(poi.name, poi.isFictional ? 'DEMO' : 'LANDMARK', '#0f3d5e', '#00d4ff');
        built.position.set(px, 0, pz);
      }

      if (built) {
        this.group.add(built);
      }

      this.poiMarkers.push({
        id: poi.id,
        name: poi.name,
        nameKn: poi.nameKn,
        category: cat,
        isFictional: poi.isFictional,
        x: px,
        z: pz,
      });
    }
  }

  createBusStop(name) {
    const g = new THREE.Group();
    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.4 });

    const back = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 0.2), shelterMat);
    back.position.set(0, 1.25, -1.1);
    back.castShadow = true;
    g.add(back);

    for (const sx of [-2.6, 2.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), this.poleMat);
      post.position.set(sx, 1.4, 0.9);
      g.add(post);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.24, 2.8), roofMat);
    roof.position.set(0, 2.8, -0.05);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    g.add(roof);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.65), this.darkWoodMat);
    bench.position.set(0, 0.56, -0.55);
    g.add(bench);

    const signTex = createSignTexture(name || 'BUS STOP', 'BUS STOP', '#075985', '#facc15');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 0.85),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    sign.position.set(0, 3.25, 1.25);
    g.add(sign);

    return g;
  }

  createAutoStand(name) {
    const g = new THREE.Group();
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), this.poleMat);
    poleL.position.set(-3.2, 1.6, 0);
    const poleR = poleL.clone();
    poleR.position.x = 3.2;
    g.add(poleL, poleR);

    const signTex = createSignTexture(name || 'AUTO STAND', 'AUTO-RICKSHAW STAND', '#166534', '#facc15');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.95, 0.16),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    board.position.set(0, 3.1, 0);
    g.add(board);

    // Park 2 classic coastal Karnataka auto-rickshaws
    for (const ax of [-1.8, 1.2]) {
      const auto = createAutoRickshaw();
      auto.position.set(ax, 0, 1.8);
      auto.rotation.y = (Math.random() - 0.5) * 0.25;
      g.add(auto);
    }

    return g;
  }

  createSmallShop(name, badge, bgHex, accentHex, wallHex, isTeaStall = false) {
    const g = new THREE.Group();
    const w = isTeaStall ? 4.4 : 6.4;
    const h = isTeaStall ? 2.9 : 3.7;
    const d = isTeaStall ? 3.2 : 4.8;

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.85 })
    );
    wall.position.y = h * 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    // Sloped corrugated awning facing front (+Z)
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.12, 1.8),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55 })
    );
    awning.position.set(0, h - 0.9, d * 0.5 + 0.75);
    awning.rotation.x = 0.28;
    g.add(awning);

    // Storefront glass / counter
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 1.35, 0.12), this.glassMat);
    win.position.set(0, 1.5, d * 0.5 + 0.04);
    g.add(win);

    if (isTeaStall) {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.65), this.darkWoodMat);
      counter.position.set(0, 0.48, d * 0.5 + 0.45);
      g.add(counter);
    }

    // Crisp signboard above awning
    const signTex = createSignTexture(name, badge, bgHex, accentHex);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, 1.05, 0.16),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(0, h + 0.35, d * 0.5 + 0.1);
    g.add(sign);

    return g;
  }

  createSignBoardPole(name, badge, bgHex, accentHex) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 6), this.poleMat);
    pole.position.y = 2.1;
    g.add(pole);

    const signTex = createSignTexture(name, badge, bgHex, accentHex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.25, 0.14),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    board.position.set(0, 4.2, 0);
    g.add(board);
    return g;
  }

  /**
   * Mangalore-tiled coastal Karnataka village house with optional Indian compound wall.
   */
  createMangaloreHouse() {
    const g = new THREE.Group();
    const w = 6.2 + Math.random() * 2.8;
    const d = 5.4 + Math.random() * 2.4;
    const h = 3.2 + (Math.random() > 0.72 ? 2.4 : 0);

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: pick(HOUSE_WALL_COLORS), roughness: 0.88 })
    );
    walls.position.y = h * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    // Classic sloped terracotta Mangalore tile roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.25, 4),
      this.tileRoofMat
    );
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = h + 1.08;
    roof.castShadow = true;
    g.add(roof);

    // Front verandah pillared porch
    const porch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.16, 1.4), this.tileRoofMat);
    porch.position.set(0, 2.45, d * 0.5 + 0.65);
    porch.rotation.x = 0.22;
    g.add(porch);

    // Windows
    for (const wx of [-w * 0.26, w * 0.26]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.1), this.glassMat);
      win.position.set(wx, 1.65, d * 0.5 + 0.03);
      g.add(win);
    }

    // Compound wall with laterite-red coping & open front gate
    const cw = w + 3.2;
    const cd = d + 3.2;
    const wallH = 1.25;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(cw, wallH, 0.24), this.compoundWallMat);
    backWall.position.set(0, wallH * 0.5, -cd * 0.5);
    g.add(backWall);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, cd), this.compoundWallMat);
      sideWall.position.set(side * cw * 0.5, wallH * 0.5, 0);
      g.add(sideWall);

      const frontPart = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.34, wallH, 0.24), this.compoundWallMat);
      frontPart.position.set(side * (cw * 0.33), wallH * 0.5, cd * 0.5);
      g.add(frontPart);

      const gatePillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.65, 0.45), this.wallTrimMat);
      gatePillar.position.set(side * (cw * 0.16), 0.82, cd * 0.5);
      g.add(gatePillar);
    }

    return { group: g, radius: Math.max(cw, cd) * 0.48 };
  }

  /**
   * Populates empty roadside plots with generic unlabeled Mangalore-tiled houses
   * (respecting real OSM roads & buildings, and NEVER making up business names).
   */
  buildRoadsideVillageHouses() {
    let placed = 0;
    const maxHouses = this.mapData.meta.isFictional ? 18 : 28;

    for (const { pts } of this.roadNetwork.sampledRoads) {
      if (placed >= maxHouses) break;
      for (let i = 2; i < pts.length - 2; i += 6) {
        if (placed >= maxHouses) break;
        const a = pts[i];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.5) continue;

        const nx = -(b.z - a.z) / len;
        const nz = (b.x - a.x) / len;
        const angle = Math.atan2(b.x - a.x, b.z - a.z);
        const side = Math.random() > 0.5 ? 1 : -1;
        const hx = a.x + nx * side * (12.5 + Math.random() * 5);
        const hz = a.z + nz * side * (12.5 + Math.random() * 5);

        if (this.roadNetwork.isPointOnRoad(hx, hz, 7.0)) continue;

        let blocked = false;
        for (const c of this.colliders) {
          if (Math.hypot(hx - c.x, hz - c.z) < c.radius + 7.5) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        for (const p of this.poiMarkers) {
          if (Math.hypot(hx - p.x, hz - p.z) < 9.5) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const { group: house, radius } = this.createMangaloreHouse();
        house.position.set(hx, 0, hz);
        house.rotation.y = side === 1 ? angle - Math.PI * 0.5 : angle + Math.PI * 0.5;
        this.group.add(house);
        this.colliders.push({ x: hx, z: hz, radius: radius * 0.85 });
        placed++;
      }
    }
  }

  /**
   * Concrete Indian roadside electric poles with sagging overhead power lines.
   */
  buildElectricPoles() {
    const poleGeo = new THREE.BoxGeometry(0.18, 7.4, 0.18);
    const armGeo = new THREE.BoxGeometry(1.5, 0.1, 0.1);
    const polesAdded = [];

    for (const { road, pts } of this.roadNetwork.sampledRoads) {
      if (road.style.tier === 0 || road.length < 30) continue;
      let prevTop = null;

      for (let i = 1; i < pts.length; i += 7) {
        const a = pts[i - 1];
        const b = pts[i];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / len;
        const nz = (b.x - a.x) / len;
        const px = b.x + nx * (road.style.width * 0.5 + 1.8);
        const pz = b.z + nz * (road.style.width * 0.5 + 1.8);

        if (this.roadNetwork.isNearJunction(px, pz, 8.5)) {
          prevTop = null;
          continue;
        }

        const pole = new THREE.Group();
        const shaft = new THREE.Mesh(poleGeo, this.poleMat);
        shaft.position.y = 3.7;
        pole.add(shaft);

        const cross = new THREE.Mesh(armGeo, this.poleMat);
        cross.position.y = 6.95;
        pole.add(cross);

        pole.position.set(px, 0, pz);
        pole.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        this.group.add(pole);

        const top = new THREE.Vector3(px, 6.95, pz);
        if (prevTop && prevTop.distanceTo(top) < 42) {
          const mid = prevTop.clone().lerp(top, 0.5);
          mid.y -= 0.72; // Natural gravity sag
          const curve = new THREE.QuadraticBezierCurve3(prevTop, mid, top);
          const wireGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(8));
          this.group.add(new THREE.Line(wireGeo, this.wireMat));
        }
        prevTop = top;
        polesAdded.push({ x: px, z: pz });
        if (polesAdded.length > 75) break;
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.tileRoofMat.dispose();
    this.wallTrimMat.dispose();
    this.compoundWallMat.dispose();
    this.glassMat.dispose();
    this.poleMat.dispose();
    this.wireMat.dispose();
    this.darkWoodMat.dispose();
  }
}
