import * as THREE from 'three';

/**
 * Sky gradient generator supporting Morning, Golden Hour, and Coastal Evening moods.
 */
function createSkyTexture(mood) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);

  if (mood === 'sunset') {
    g.addColorStop(0.0, '#1d3557');
    g.addColorStop(0.32, '#7b4a70');
    g.addColorStop(0.49, '#f08c54');
    g.addColorStop(0.56, '#ffd28a');
    g.addColorStop(0.66, '#7b9c6e');
    g.addColorStop(1.0, '#2e4a35');
  } else if (mood === 'evening') {
    g.addColorStop(0.0, '#07142b');
    g.addColorStop(0.32, '#13294d');
    g.addColorStop(0.5, '#2b4770');
    g.addColorStop(0.57, '#4c5f80');
    g.addColorStop(0.68, '#1e3226');
    g.addColorStop(1.0, '#0e1a13');
  } else {
    // Crisp Coastal Karnataka Morning / Midday
    g.addColorStop(0.0, '#1760c4');
    g.addColorStop(0.28, '#3b95eb');
    g.addColorStop(0.47, '#8ad2f9');
    g.addColorStop(0.55, '#dff3ff');
    g.addColorStop(0.65, '#bfe0c0');
    g.addColorStop(1.0, '#4f854d');
  }

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Coastal Karnataka ground canvas with lush green grass and subtle laterite patches.
 */
function createGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4e8a45';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const isLaterite = Math.random() < 0.08;
    ctx.fillStyle = isLaterite
      ? `rgba(148, 86, 56, ${0.15 + Math.random() * 0.2})`
      : `rgba(${56 + Math.floor(Math.random() * 44)}, ${115 + Math.floor(Math.random() * 45)}, ${50 + Math.floor(Math.random() * 28)}, 0.35)`;
    ctx.fillRect(x, y, 4 + Math.random() * 5, 4 + Math.random() * 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds procedural coastal Karnataka foliage & environment:
 * - Coconut palms (curved trunks + arching fronds)
 * - Areca nut trees (tall slender palms)
 * - Green paddy fields (from OSM landuse + tasteful scenic plots)
 * - Rolling Western Ghats-inspired distant hills
 * - Sky dome, sun, drifting clouds & switchable lighting moods
 */
export class CoastalEnvironment {
  constructor(mapData, roadNetwork, scene) {
    this.mapData = mapData;
    this.roadNetwork = roadNetwork;
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.treeColliders = [];
    this.clouds = [];
    this.mood = 'day';
    this.skyTex = null;

    this.initSharedAssets();
    this.initLighting();
    this.initSky();
    this.initGroundAndHills();
    this.initLanduseFields();
    this.initCoastalTrees();
    this.initClouds();
  }

  initSharedAssets() {
    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c43, roughness: 0.94 });
    this.arecaTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6f745c, roughness: 0.92 });
    this.palmFrondMat = new THREE.MeshStandardMaterial({
      color: 0x2e8540,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    this.arecaFrondMat = new THREE.MeshStandardMaterial({
      color: 0x3b9b49,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    this.coconutMat = new THREE.MeshStandardMaterial({ color: 0x6e4720, roughness: 0.85 });
    this.leafMat = new THREE.MeshStandardMaterial({ color: 0x347f3d, roughness: 0.88 });
    this.paddyMat = new THREE.MeshStandardMaterial({ color: 0x6cb843, roughness: 0.96 });
    this.orchardMat = new THREE.MeshStandardMaterial({ color: 0x3c7d3b, roughness: 0.95 });
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x2989b8, roughness: 0.16, metalness: 0.35 });
    this.hillMat = new THREE.MeshStandardMaterial({ color: 0x457d52, roughness: 0.98, flatShading: true });
    this.cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });

    this.groundTex = createGroundTexture();
    this.groundMat = new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 0.96 });
  }

  initLighting() {
    this.ambientLight = new THREE.AmbientLight(0xd9efff, 0.58);
    this.hemiLight = new THREE.HemisphereLight(0x88d4ff, 0x4b7f40, 0.72);
    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.85);
    this.sunLight.position.set(110, 140, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;

    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);
  }

  initSky() {
    this.skyTex = createSkyTexture('day');
    this.scene.background = new THREE.Color(0xd2eeff);
    this.scene.fog = new THREE.Fog(0xd2eeff, 210, 680);

    const skyGeo = new THREE.SphereGeometry(850, 22, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(36, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff8d1, fog: false, transparent: true, opacity: 0.92 })
    );
    this.sunDisc.position.set(320, 260, -480);
    this.sunDisc.lookAt(0, 0, 0);
    this.scene.add(this.sunDisc);
  }

  initGroundAndHills() {
    const groundGeo = new THREE.PlaneGeometry(1800, 1800);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Distant lush green hills framing the coastal horizon
    const { centerX, centerZ, width, depth } = this.mapData.bounds;
    const ringRadius = Math.max(width, depth, 460) * 0.85 + 160;
    const hillGeo = new THREE.ConeGeometry(1, 1, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const dist = ringRadius + (Math.random() - 0.5) * 90;
      const h = 38 + Math.random() * 52;
      const r = 70 + Math.random() * 55;
      const hill = new THREE.Mesh(hillGeo, this.hillMat);
      hill.scale.set(r, h, r * 0.85);
      hill.position.set(centerX + Math.cos(a) * dist, h * 0.35, centerZ + Math.sin(a) * dist);
      hill.rotation.y = Math.random() * Math.PI;
      this.group.add(hill);
    }
  }

  initLanduseFields() {
    for (const lu of this.mapData.landuse || []) {
      if (lu.points.length < 3) continue;
      const shape = new THREE.Shape();
      shape.moveTo(lu.points[0].x, -lu.points[0].z);
      for (let i = 1; i < lu.points.length; i++) {
        shape.lineTo(lu.points[i].x, -lu.points[i].z);
      }
      shape.closePath();

      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);

      let mat = this.paddyMat;
      let y = 0.02;
      if (lu.type === 'water') {
        mat = this.waterMat;
        y = 0.015;
      } else if (lu.type === 'orchard' || lu.type === 'forest' || lu.type === 'wood') {
        mat = this.orchardMat;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  /**
   * Procedural curving coastal Coconut Palm.
   */
  createCoconutPalm(scale = 1) {
    const g = new THREE.Group();
    const lean = (Math.random() - 0.5) * 0.24;
    const segments = 5;
    let curY = 0;
    let curX = 0;
    for (let i = 0; i < segments; i++) {
      const h = 2.0;
      const rTop = 0.22 - i * 0.02;
      const rBot = 0.28 - i * 0.02;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 6), this.trunkMat);
      seg.position.set(curX + Math.sin(lean) * 0.25, curY + h * 0.5, 0);
      seg.rotation.z = -lean * (i + 1) * 0.35;
      seg.castShadow = true;
      g.add(seg);
      curX += Math.sin(lean) * (i + 1) * 0.16;
      curY += h * 0.94;
    }

    // Small cluster of coconuts under crown
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), this.coconutMat);
      nut.position.set(curX + Math.cos(ca) * 0.28, curY - 0.15, Math.sin(ca) * 0.28);
      g.add(nut);
    }

    // 7 arching palm fronds
    const frondGeo = new THREE.PlaneGeometry(0.85, 3.9, 1, 3);
    const pos = frondGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i) + 1.95; // 0..3.9
      const droop = -Math.pow(py / 3.9, 1.8) * 1.45;
      const taper = 1 - Math.pow(py / 3.9, 1.6) * 0.8;
      pos.setY(i, py);
      pos.setZ(i, droop);
      pos.setX(i, pos.getX(i) * taper);
    }
    frondGeo.computeVertexNormals();

    for (let f = 0; f < 7; f++) {
      const frond = new THREE.Mesh(frondGeo, this.palmFrondMat);
      frond.position.set(curX, curY + 0.1, 0);
      frond.rotation.y = (f / 7) * Math.PI * 2 + Math.random() * 0.2;
      frond.rotation.x = 0.72 + (Math.random() - 0.5) * 0.2;
      g.add(frond);
    }

    g.scale.setScalar(scale);
    g.rotation.y = Math.random() * Math.PI * 2;
    return g;
  }

  /**
   * Tall slender Areca Nut Palm (iconic to Kundapura / coastal Karnataka groves).
   */
  createArecaPalm(scale = 1) {
    const g = new THREE.Group();
    const h = 11.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, h, 6), this.arecaTrunkMat);
    trunk.position.y = h * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const frondGeo = new THREE.ConeGeometry(0.55, 2.5, 4);
    frondGeo.rotateX(Math.PI * 0.48);
    frondGeo.translate(0, 0, 1.15);
    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(frondGeo, this.arecaFrondMat);
      frond.position.y = h;
      frond.rotation.y = (f / 6) * Math.PI * 2;
      frond.rotation.x = 0.25;
      g.add(frond);
    }
    g.scale.setScalar(scale);
    return g;
  }

  createBroadleafTree(scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6), this.trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), this.leafMat);
    crown.scale.set(1.25, 0.9, 1.15);
    crown.position.y = 4.2;
    crown.castShadow = true;
    g.add(crown);

    g.scale.setScalar(scale);
    return g;
  }

  initCoastalTrees() {
    const { minX, maxX, minZ, maxZ } = this.mapData.bounds;
    const pad = 65;
    const targetCount = 190;
    let attempts = 0;
    let placed = 0;

    // Seeded-ish deterministic spread for pleasant balanced groves
    while (placed < targetCount && attempts < targetCount * 6) {
      attempts++;
      const x = minX - pad + Math.random() * (maxX - minX + pad * 2);
      const z = minZ - pad + Math.random() * (maxZ - minZ + pad * 2);

      // Keep off roads & shoulders
      if (this.roadNetwork.isPointOnRoad(x, z, 3.6)) continue;

      // Keep off real OSM buildings
      let hitsBuilding = false;
      for (const b of this.mapData.buildings) {
        if (Math.hypot(x - b.center.x, z - b.center.z) < b.radius + 3.2) {
          hitsBuilding = true;
          break;
        }
      }
      if (hitsBuilding) continue;

      // Keep modest spacing between trunks
      let tooClose = false;
      for (const c of this.treeColliders) {
        if (Math.hypot(x - c.x, z - c.z) < 4.4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const r = Math.random();
      let tree;
      let colRadius = 0.48;
      if (r < 0.52) {
        tree = this.createCoconutPalm(0.85 + Math.random() * 0.42);
      } else if (r < 0.8) {
        tree = this.createArecaPalm(0.82 + Math.random() * 0.42);
        colRadius = 0.32;
      } else {
        tree = this.createBroadleafTree(0.85 + Math.random() * 0.48);
        colRadius = 0.6;
      }

      tree.position.set(x, 0, z);
      this.group.add(tree);
      this.treeColliders.push({ x, z, radius: colRadius });
      placed++;
    }
  }

  initClouds() {
    const puffGeo = new THREE.DodecahedronGeometry(1, 1);
    const { centerX, centerZ } = this.mapData.bounds;
    for (let i = 0; i < 16; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = 12 + Math.random() * 14;
        m.scale.set(s * 1.4, s * 0.55, s);
        m.position.set((p - puffs * 0.5) * 16, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 8);
        cloud.add(m);
      }
      cloud.position.set(
        centerX + (Math.random() - 0.5) * 760,
        115 + Math.random() * 55,
        centerZ + (Math.random() - 0.5) * 760
      );
      cloud.userData.speed = 3 + Math.random() * 4;
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  setMood(mood) {
    this.mood = mood;
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyTexture(mood);
    this.skyMat.map = this.skyTex;
    this.skyMat.needsUpdate = true;

    if (mood === 'sunset') {
      this.scene.background.setHex(0xf2aa74);
      this.scene.fog.color.setHex(0xf2aa74);
      this.ambientLight.color.setHex(0xffd2b3);
      this.ambientLight.intensity = 0.5;
      this.hemiLight.color.setHex(0xff9f68);
      this.hemiLight.groundColor.setHex(0x4f4432);
      this.hemiLight.intensity = 0.62;
      this.sunLight.color.setHex(0xffa95e);
      this.sunLight.intensity = 1.95;
      this.sunLight.position.set(-160, 48, -140);
      this.sunDisc.position.set(-480, 75, -340);
      this.sunDisc.material.color.setHex(0xffd088);
      this.sunDisc.visible = true;
      this.cloudMat.color.setHex(0xffd6b0);
    } else if (mood === 'evening') {
      this.scene.background.setHex(0x16294a);
      this.scene.fog.color.setHex(0x16294a);
      this.ambientLight.color.setHex(0x5276b3);
      this.ambientLight.intensity = 0.42;
      this.hemiLight.color.setHex(0x3a5a8c);
      this.hemiLight.groundColor.setHex(0x152418);
      this.hemiLight.intensity = 0.48;
      this.sunLight.color.setHex(0x9fc2ff);
      this.sunLight.intensity = 0.72;
      this.sunLight.position.set(110, 140, -100);
      this.sunDisc.visible = false;
      this.cloudMat.color.setHex(0x3d557a);
    } else {
      this.scene.background.setHex(0xd2eeff);
      this.scene.fog.color.setHex(0xd2eeff);
      this.ambientLight.color.setHex(0xd9efff);
      this.ambientLight.intensity = 0.58;
      this.hemiLight.color.setHex(0x88d4ff);
      this.hemiLight.groundColor.setHex(0x4b7f40);
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.setHex(0xfff4d6);
      this.sunLight.intensity = 1.85;
      this.sunLight.position.set(110, 140, 80);
      this.sunDisc.position.set(320, 260, -480);
      this.sunDisc.material.color.setHex(0xfff8d1);
      this.sunDisc.visible = true;
      this.cloudMat.color.setHex(0xffffff);
    }

    this.sunDisc.lookAt(0, 0, 0);
  }

  update(dt, playerPos) {
    // Keep shadow camera centered around the player car for crisp shadows everywhere
    if (playerPos) {
      const offset =
        this.mood === 'sunset'
          ? { x: -80, y: 45, z: -70 }
          : { x: 65, y: 95, z: 50 };
      this.sunLight.position.set(playerPos.x + offset.x, offset.y, playerPos.z + offset.z);
      this.sunLight.target.position.set(playerPos.x, 0, playerPos.z);
      this.sunLight.target.updateMatrixWorld();
      this.skyDome.position.set(playerPos.x, 0, playerPos.z);
    }

    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 460) c.position.x = -460;
    }
  }

  dispose() {
    this.scene.remove(this.group, this.ambientLight, this.hemiLight, this.sunLight, this.skyDome, this.sunDisc);
    for (const c of this.clouds) this.scene.remove(c);
    if (this.skyTex) this.skyTex.dispose();
    this.groundTex.dispose();
    this.groundMat.dispose();
  }
}
