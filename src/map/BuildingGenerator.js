import * as THREE from 'three';
import { buildBuildingMaterials, disposeBuildingMaterials } from '../buildings/BuildingMaterials.js';

function pick(arr, seed) {
  return arr[Math.abs(Math.floor(seed)) % arr.length];
}

function createLabelSprite(text, bg = '#1e293b', fg = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 90);
  ctx.fillStyle = fg;
  ctx.font = 'bold 30px "Segoe UI", "Noto Sans Kannada", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 30), 256, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(6.4, Math.max(3.2, text.length * 0.28)), 0.85, 0.14),
    new THREE.MeshBasicMaterial({ map: tex })
  );
}

/**
 * Generates:
 * 1) Real mapped OpenStreetMap building footprints with architectural styling:
 *    - Textured plastered facades + glowing night windows (apartments, hotels, schools, commercial)
 *    - Kundapur Lighthouse (31.5m real OSM height) with rotating lantern beam
 *    - Steel lattice radar/telecom tower
 *    - Coastal Karnataka Hindu temples with plinth, tiled mandapa & golden shikhara spire
 *    - Public transport shelters, train station canopy, post office
 *    - Accurate polygon footprints preserved for collision checks!
 * 2) Clearly flagged procedural village houses (Mangalore-tiled, concrete, compound walls)
 *    beside roads around every mapped village hub so rural corridors feel alive.
 */
export class BuildingGenerator {
  constructor(buildings, roadGraph, scene, places = [], landmarks = []) {
    this.scene = scene;
    this.places = places;
    this.landmarks = landmarks;
    this.group = new THREE.Group();
    this.group.name = 'buildings-group';
    this.scene.add(this.group);
    this.colliders = [];
    this.mappedCount = 0;
    this.proceduralCount = 0;
    this.lighthouseBeacons = [];
    this.chunkItems = []; // For ChunkManager visibility/LOD tracking

    const { materials, textures } = buildBuildingMaterials();
    this.mats = materials;
    this.textures = textures;

    this.buildMappedFootprints(buildings || []);
    this.buildManualLandmarks(landmarks || []);
    this.buildProceduralVillageHouses(roadGraph, buildings || []);
  }

  buildMappedFootprints(buildings) {
    buildings.forEach((b, i) => {
      if (!b.points || b.points.length < 3) return;
      const itemGroup = new THREE.Group();
      itemGroup.userData = {
        isMapped: true,
        id: b.id,
        category: b.category,
        heightSource: b.heightSource,
        name: b.name || null,
      };

      const shape = new THREE.Shape();
      shape.moveTo(b.points[0].x, -b.points[0].z);
      for (let k = 1; k < b.points.length; k++) {
        shape.lineTo(b.points[k].x, -b.points[k].z);
      }
      shape.closePath();

      if (b.category === 'lighthouse') {
        const lhH = b.height || 31.5;
        const rBot = Math.max(2.6, Math.min(b.width, b.depth) * 0.42);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.62, rBot, lhH * 0.85, 16), this.mats.lighthouse);
        tower.position.set(b.center.x, lhH * 0.425, b.center.z);
        tower.castShadow = true;
        itemGroup.add(tower);

        const deck = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.82, rBot * 0.72, 1.0, 16), this.mats.flatRoof);
        deck.position.set(b.center.x, lhH * 0.86, b.center.z);
        itemGroup.add(deck);

        const lanternMat = new THREE.MeshStandardMaterial({
          color: 0xfff8dc,
          emissive: 0xffe082,
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.9,
        });
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.45, rBot * 0.45, 2.8, 12), lanternMat);
        lantern.position.set(b.center.x, lhH * 0.92, b.center.z);
        itemGroup.add(lantern);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(rBot * 0.52, 2.2, 12), this.mats.templeRed);
        cap.position.set(b.center.x, lhH * 0.99, b.center.z);
        itemGroup.add(cap);

        const beamPivot = new THREE.Group();
        beamPivot.position.set(b.center.x, lhH * 0.92, b.center.z);
        const spot = new THREE.SpotLight(0xfff1a8, 0, 140, Math.PI / 9, 0.5, 1.0);
        spot.target.position.set(60, -10, 0);
        beamPivot.add(spot, spot.target);
        itemGroup.add(beamPivot);
        this.lighthouseBeacons.push({ pivot: beamPivot, light: spot, lanternMat });
      } else if (b.category === 'tower') {
        const th = b.height || 24;
        const lattice = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.2, th, 4, 6, true), this.mats.steelLattice);
        lattice.position.set(b.center.x, th * 0.5, b.center.z);
        itemGroup.add(lattice);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(b.center.x, th + 0.4, b.center.z);
        itemGroup.add(beacon);
      } else if (b.category === 'shelter') {
        const sw = Math.max(2.6, Math.min(8, b.width));
        const sd = Math.max(2.2, Math.min(6, b.depth));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.16, sd), this.mats.metalRoof);
        roof.position.set(b.center.x, 2.75, b.center.z);
        roof.castShadow = true;
        itemGroup.add(roof);
        for (const [px, pz] of [[-sw * 0.42, -sd * 0.4], [sw * 0.42, -sd * 0.4], [-sw * 0.42, sd * 0.4], [sw * 0.42, sd * 0.4]]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6), this.mats.metalRoof);
          post.position.set(b.center.x + px, 1.35, b.center.z + pz);
          itemGroup.add(post);
        }
      } else if (b.category === 'temple') {
        const plinth = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false });
        plinth.rotateX(-Math.PI / 2);
        const pMesh = new THREE.Mesh(plinth, this.mats.templeRed);
        pMesh.receiveShadow = true;
        itemGroup.add(pMesh);

        const walls = new THREE.ExtrudeGeometry(shape, { depth: b.height * 0.72, bevelEnabled: false });
        walls.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(walls, this.mats.templeStone);
        wMesh.position.y = 0.7;
        wMesh.castShadow = true;
        wMesh.receiveShadow = true;
        itemGroup.add(wMesh);

        // Terraced roof + golden Kalasha shikhara spire
        const roofGeo = new THREE.ShapeGeometry(shape);
        roofGeo.rotateX(-Math.PI / 2);
        const roof = new THREE.Mesh(roofGeo, this.mats.tileRoof);
        roof.position.y = b.height * 0.72 + 0.75;
        itemGroup.add(roof);

        const shikharaH = Math.max(4.5, Math.min(10, b.radius * 0.35));
        const shikhara = new THREE.Mesh(new THREE.ConeGeometry(Math.min(5.5, b.radius * 0.25), shikharaH, 4), this.mats.templeGold);
        shikhara.position.set(b.center.x, b.height * 0.72 + 0.75 + shikharaH * 0.5, b.center.z);
        shikhara.rotation.y = Math.PI * 0.25;
        shikhara.castShadow = true;
        itemGroup.add(shikhara);

        if (b.name) {
          const sign = createLabelSprite(b.name, '#7c2d12', '#fef08a');
          sign.position.set(b.center.x, b.height + 2.0, b.center.z + Math.min(10, b.depth * 0.45));
          itemGroup.add(sign);
        }
      } else {
        // Textured mapped polygon extrusion (windows + night glow on multi-storey/commercial/school!)
        const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
        extrudeGeo.rotateX(-Math.PI / 2);

        // Scale UV sensibly (~1 repeat per 9 metres) for realistic facade texture proportions
        const uvAttr = extrudeGeo.attributes.uv;
        if (uvAttr) {
          for (let k = 0; k < uvAttr.count; k++) {
            uvAttr.setXY(k, uvAttr.getX(k) * 0.11, uvAttr.getY(k) * 0.11);
          }
          uvAttr.needsUpdate = true;
        }

        const wallMat =
          b.category === 'apartments' || b.category === 'hotel'
            ? this.mats.facadeApt
            : b.category === 'school' || b.category === 'post_office'
              ? this.mats.facadeSchool
              : b.category === 'commercial' || b.category === 'commercial_large' || b.category === 'convention_hall' || b.category === 'train_station'
                ? this.mats.facadeComm
                : pick(this.mats.walls, i);

        const mesh = new THREE.Mesh(extrudeGeo, wallMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        itemGroup.add(mesh);

        const isFlat =
          b.category === 'apartments' ||
          b.category === 'hotel' ||
          b.category === 'commercial' ||
          b.category === 'commercial_large' ||
          b.category === 'convention_hall' ||
          b.levels >= 2;
        const roofGeo = new THREE.ShapeGeometry(shape);
        roofGeo.rotateX(-Math.PI / 2);
        const roofUv = roofGeo.attributes.uv;
        if (roofUv) {
          for (let k = 0; k < roofUv.count; k++) {
            roofUv.setXY(k, roofUv.getX(k) * 0.08, roofUv.getY(k) * 0.08);
          }
        }
        const roof = new THREE.Mesh(roofGeo, isFlat ? this.mats.flatRoof : this.mats.tileRoof);
        roof.position.y = b.height + 0.06;
        itemGroup.add(roof);

        // Add subtle rooftop water tank on multi-storey buildings (authentic Indian skyline!)
        if (isFlat && b.radius > 4.5) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 10), this.mats.metalRoof);
          tank.position.set(b.center.x, b.height + 0.72, b.center.z);
          itemGroup.add(tank);
        }

        // Preserve real mapped building names on a subtle rooftop fascia board
        if (b.name) {
          const label = createLabelSprite(b.name, '#0f2744', '#f8fafc');
          label.position.set(b.center.x, b.height + 1.35, b.center.z);
          itemGroup.add(label);
        }
      }

      this.group.add(itemGroup);
      this.chunkItems.push({ x: b.center.x, z: b.center.z, obj: itemGroup });

      // Store accurate polygon footprint for OBB/polygon collision (plus fast bounding radius)
      if (b.category !== 'shelter') {
        this.colliders.push({
          x: b.center.x,
          z: b.center.z,
          radius: b.radius,
          points: b.points,
        });
      }
      this.mappedCount++;
    });
  }

  buildManualLandmarks(landmarks) {
    for (const lm of landmarks) {
      if (!lm.modelPath) {
        // Lightweight discreet ground plaque only when authored explicitly without GLB
        const marker = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 6), this.mats.metalRoof);
        post.position.y = 1.1;
        marker.add(post);
        const sign = createLabelSprite(lm.name, '#14532d', '#fef08a');
        sign.scale.set(0.75, 0.75, 0.75);
        sign.position.y = 2.4;
        marker.add(sign);
        marker.position.set(lm.x, lm.heightOffset, lm.z);
        marker.rotation.y = lm.rotation;
        this.group.add(marker);
      }
    }
  }

  createVillageHouse(seed) {
    const g = new THREE.Group();
    const isConcrete = seed % 5 === 0;
    const w = 6.8 + (seed % 3) * 1.1;
    const d = 5.6 + (seed % 2) * 1.2;
    const h = isConcrete ? 5.6 : 3.2;

    // Warm cream lime-plaster wall
    const wallMat = isConcrete ? this.mats.facadeApt : this.mats.walls[seed % 2 === 0 ? 0 : 3];
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.y = h * 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    // Iconic coastal Karnataka red-oxide terracotta lower dado band (exact match to Image 2!)
    const dado = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.82, d + 0.08), this.mats.templeRed);
    dado.position.y = 0.41;
    dado.receiveShadow = true;
    g.add(dado);

    if (isConcrete) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.25, d + 0.5), this.mats.flatRoof);
      slab.position.y = h + 0.1;
      g.add(slab);
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.72, 0.2), this.mats.compound);
      parapet.position.set(0, h + 0.54, d * 0.5 + 0.1);
      g.add(parapet);
    } else {
      // Aged weathered dark Mangalore clay-tile GABLED roof (no giant floating pyramid!)
      const roofShape = new THREE.Shape();
      const halfSpan = d * 0.5 + 0.85;
      const peakH = 2.05;
      roofShape.moveTo(-halfSpan, -0.35);
      roofShape.lineTo(0, peakH);
      roofShape.lineTo(halfSpan, -0.35);
      roofShape.lineTo(halfSpan - 0.25, -0.5);
      roofShape.lineTo(0, peakH - 0.25);
      roofShape.lineTo(-halfSpan + 0.25, -0.5);
      roofShape.closePath();

      const gableGeo = new THREE.ExtrudeGeometry(roofShape, { depth: w + 1.1, bevelEnabled: false });
      gableGeo.rotateY(Math.PI * 0.5);
      gableGeo.translate(-(w + 1.1) * 0.5, h, 0);
      const roof = new THREE.Mesh(gableGeo, this.mats.tileRoof);
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);

      // Triangular plastered gable end walls filling under the pitched roof!
      const gWallShape = new THREE.Shape();
      gWallShape.moveTo(-d * 0.5, 0);
      gWallShape.lineTo(0, peakH - 0.15);
      gWallShape.lineTo(d * 0.5, 0);
      gWallShape.closePath();
      const gWallGeo = new THREE.ExtrudeGeometry(gWallShape, { depth: w - 0.04, bevelEnabled: false });
      gWallGeo.rotateY(Math.PI * 0.5);
      gWallGeo.translate(-(w - 0.04) * 0.5, h, 0);
      const gWall = new THREE.Mesh(gWallGeo, wallMat);
      gWall.castShadow = true;
      g.add(gWall);

      // Dark wooden ridge beam
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.25, 0.16, 0.22), this.mats.darkTimber);
      ridge.position.set(0, h + peakH + 0.02, 0);
      g.add(ridge);

      // Small ventilation diamond opening on gable ends (classic coastal Karnataka house!)
      const vent = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.42, 0.42), this.mats.darkTimber);
      vent.position.set(0, h + 0.78, 0);
      vent.rotation.x = Math.PI * 0.25;
      g.add(vent);
    }

    // Wooden door & recessed windows with dark timber frames
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.12), this.mats.darkTimber);
    door.position.set(0, 1.05, d * 0.5 + 0.04);
    g.add(door);

    for (const wx of [-w * 0.28, w * 0.28]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.0, 0.1), this.mats.darkTimber);
      frame.position.set(wx, 1.68, d * 0.5 + 0.02);
      g.add(frame);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.8, 0.12), this.mats.nightGlass);
      win.position.set(wx, 1.68, d * 0.5 + 0.04);
      g.add(win);
    }

    // Authentic rustic bamboo / wooden stake fence framing the yard (matching Image 2!)
    const fw = w + 3.4;
    const fd = d + 3.2;
    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.55, 5);
    for (let px = -fw * 0.48; px <= fw * 0.48; px += 0.9) {
      if (Math.abs(px) < 1.35) continue; // Open entrance gate
      const post = new THREE.Mesh(postGeo, this.mats.bambooWood);
      post.position.set(px, 0.76, fd * 0.5);
      post.rotation.z = ((Math.sin(px * 3.7) * 0.06));
      post.castShadow = true;
      g.add(post);
    }
    for (const railY of [0.55, 1.12]) {
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.34, 0.07, 0.07), this.mats.bambooWood);
        rail.position.set(side * (fw * 0.32), railY, fd * 0.5);
        g.add(rail);
      }
    }

    g.userData = { isMapped: false, isProcedural: true, source: 'procedural_coastal_karnataka_house' };
    return { group: g, radius: Math.max(fw, fd) * 0.46 };
  }

  buildProceduralVillageHouses(roadGraph, mappedBuildings) {
    const hubs = [{ name: 'Origin', x: 0, z: 0 }, ...this.places];
    const perHubLimit = 14;
    const hubCounts = new Map();

    for (let i = 0; i < roadGraph.segments.length; i += 3) {
      const s = roadGraph.segments[i];
      if (s.tier < 1 || s.isBridge) continue;
      const mx = (s.ax + s.bx) * 0.5;
      const mz = (s.az + s.bz) * 0.5;

      let hub = null;
      let bestD = 750;
      for (const h of hubs) {
        const d = Math.hypot(mx - h.x, mz - h.z);
        if (d < bestD) {
          bestD = d;
          hub = h;
        }
      }
      if (!hub) continue;
      const count = hubCounts.get(hub.name) || 0;
      if (count >= perHubLimit) continue;

      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      if (len < 7) continue;
      const nx = -(s.bz - s.az) / len;
      const nz = (s.bx - s.ax) / len;
      const side = i % 2 === 0 ? 1 : -1;
      const dist = s.halfWidth + 11.2 + (i % 3) * 2.0;
      const hx = mx + nx * side * dist;
      const hz = mz + nz * side * dist;

      if (roadGraph.isNearRoad(hx, hz, 6.0)) continue;

      let overlaps = false;
      for (const b of mappedBuildings) {
        if (Math.hypot(hx - b.center.x, hz - b.center.z) < b.radius + 10) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      for (const c of this.colliders) {
        if (Math.hypot(hx - c.x, hz - c.z) < c.radius + 11.5) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const { group: h, radius } = this.createVillageHouse(i + this.proceduralCount);
      h.position.set(hx, 0, hz);
      h.rotation.y = side === 1 ? s.heading - Math.PI * 0.5 : s.heading + Math.PI * 0.5;
      this.group.add(h);
      this.chunkItems.push({ x: hx, z: hz, obj: h });
      this.colliders.push({ x: hx, z: hz, radius: radius * 0.85 });
      hubCounts.set(hub.name, count + 1);
      this.proceduralCount++;
    }
  }

  /**
   * Updates emissive building windows & lighthouse rotating beacon at dusk/night.
   */
  updateLighting(dt, lightsNeeded = 0) {
    const glow = Math.max(0, Math.min(1, lightsNeeded));
    this.mats.nightGlass.emissiveIntensity = glow * 1.9;
    this.mats.facadeApt.emissiveIntensity = glow * 0.95;
    this.mats.facadeComm.emissiveIntensity = glow * 1.1;
    this.mats.facadeSchool.emissiveIntensity = glow * 0.65;

    for (const lh of this.lighthouseBeacons) {
      lh.pivot.rotation.y += dt * 0.95;
      lh.light.intensity = glow * 16.0;
      lh.lanternMat.emissiveIntensity = 0.8 + glow * 3.8;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    disposeBuildingMaterials(this.mats, this.textures);
  }
}
