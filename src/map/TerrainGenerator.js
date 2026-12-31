import * as THREE from 'three';

/**
 * Generates crisp coastal Karnataka sandy laterite soil + dry fallen palm leaves
 * + mottled dry grass PBR textures (properly scaled ~12 m per repeat, never blurry!).
 */
function createCoastalGroundMaps(size = 1024) {
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  albedoC.width = bumpC.width = size;
  albedoC.height = bumpC.height = size;
  const aCtx = albedoC.getContext('2d');
  const bCtx = bumpC.getContext('2d');

  // Warm sun-baked coastal Karnataka sandy earth base (matches Image 2!)
  aCtx.fillStyle = '#a4835c';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft organic blotches: lighter beachy sand, deeper red-brown soil, muted olive-green weed patches
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 24 + Math.random() * 88;
    const roll = Math.random();
    const g = aCtx.createRadialGradient(x, y, 4, x, y, r);
    if (roll < 0.34) {
      // Warm sunlit dry sand
      g.addColorStop(0, 'rgba(196, 165, 122, 0.38)');
      g.addColorStop(1, 'rgba(196, 165, 122, 0)');
    } else if (roll < 0.62) {
      // Damp laterite earth
      g.addColorStop(0, 'rgba(128, 86, 52, 0.36)');
      g.addColorStop(1, 'rgba(128, 86, 52, 0)');
    } else {
      // Muted sun-warmed coastal weed/grass patch (NOT neon green!)
      g.addColorStop(0, 'rgba(92, 108, 52, 0.42)');
      g.addColorStop(1, 'rgba(92, 108, 52, 0)');
    }
    aCtx.fillStyle = g;
    aCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine sand grit & tiny pebbles
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random();
    if (v < 0.45) {
      aCtx.fillStyle = 'rgba(218, 192, 150, 0.32)';
      bCtx.fillStyle = 'rgba(190,190,190,0.35)';
    } else if (v < 0.85) {
      aCtx.fillStyle = 'rgba(96, 68, 42, 0.34)';
      bCtx.fillStyle = 'rgba(65,65,65,0.35)';
    } else {
      aCtx.fillStyle = 'rgba(72, 86, 40, 0.32)';
      bCtx.fillStyle = 'rgba(145,145,145,0.35)';
    }
    const s = 1 + Math.random() * 2.5;
    aCtx.fillRect(x, y, s, s);
    bCtx.fillRect(x, y, s, s);
  }

  // Scattered dry fallen coconut leaf shreds / twigs (signature texture of Image 2!)
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 22;
    const ang = Math.random() * Math.PI * 2;
    aCtx.strokeStyle = Math.random() > 0.4 ? 'rgba(138, 100, 56, 0.55)' : 'rgba(176, 142, 84, 0.48)';
    aCtx.lineWidth = 1.1 + Math.random() * 1.4;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    aCtx.stroke();
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  // 36,000 m / 3,000 repeats = 12 m per tile -> razor-sharp coastal sand & leaf litter!
  map.repeat.set(3000, 3000);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3000, 3000);

  return { map, bumpMap };
}

function buildStreamRibbon(pts, width, y) {
  const half = width * 0.5;
  const pos = [];
  const norm = [];
  const idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const nx = -tz;
    const nz = tx;
    pos.push(p.x - nx * half, y, p.z - nz * half, p.x + nx * half, y, p.z + nz * half);
    norm.push(0, 1, 0, 0, 1, 0);
    if (i < pts.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * Generates crisp warm coastal sandy terrain with fallen leaf litter,
 * real OSM rivers, streams, wetlands, forests, water bodies, and distant hills.
 */
export class TerrainGenerator {
  constructor(terrainFeatures, scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'terrain-group';
    this.scene.add(this.group);

    this.groundMaps = createCoastalGroundMaps();
    this.mats = {
      ground: new THREE.MeshStandardMaterial({
        map: this.groundMaps.map,
        bumpMap: this.groundMaps.bumpMap,
        bumpScale: 0.08,
        roughness: 0.96,
        metalness: 0.0,
      }),
      water: new THREE.MeshStandardMaterial({
        color: 0x1e6b8e,
        roughness: 0.1,
        metalness: 0.58,
        side: THREE.DoubleSide,
      }),
      wetland: new THREE.MeshStandardMaterial({ color: 0x566b41, roughness: 0.94, side: THREE.DoubleSide }),
      forest: new THREE.MeshStandardMaterial({ color: 0x3b4e2b, roughness: 0.96, side: THREE.DoubleSide }),
      recreation: new THREE.MeshStandardMaterial({ color: 0x627a3f, roughness: 0.92, side: THREE.DoubleSide }),
      industrial: new THREE.MeshStandardMaterial({ color: 0x9b8976, roughness: 0.94, side: THREE.DoubleSide }),
      hill: new THREE.MeshStandardMaterial({ color: 0x455a44, roughness: 0.98 }),
    };

    this.build(terrainFeatures || []);
  }

  build(features) {
    const groundGeo = new THREE.PlaneGeometry(36000, 36000);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.mats.ground);
    ground.position.y = 0.0;
    ground.receiveShadow = true;
    this.group.add(ground);

    for (const f of features) {
      if (f.geomType === 'Polygon' && f.points.length >= 3) {
        const shape = new THREE.Shape();
        shape.moveTo(f.points[0].x, -f.points[0].z);
        for (let i = 1; i < f.points.length; i++) {
          shape.lineTo(f.points[i].x, -f.points[i].z);
        }
        shape.closePath();

        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);

        let mat = this.mats.wetland;
        let y = 0.015;
        if (f.kind === 'water' || f.kind === 'beach') {
          mat = f.kind === 'beach' ? this.mats.industrial : this.mats.water;
          y = 0.018;
        } else if (f.kind === 'forest' || f.kind === 'wood') {
          mat = this.mats.forest;
        } else if (f.kind === 'recreation_ground') {
          mat = this.mats.recreation;
        } else if (f.kind === 'industrial') {
          mat = this.mats.industrial;
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = y;
        mesh.receiveShadow = true;
        this.group.add(mesh);
      } else if (f.geomType === 'LineString' && f.points.length >= 2) {
        const w = f.kind === 'river' ? 22 : f.kind === 'stream' ? 5.5 : 8;
        const geo = buildStreamRibbon(f.points, w, 0.02);
        const mesh = new THREE.Mesh(geo, this.mats.water);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }

    // Soft distant coastal haze ridge (hidden behind palm canopies along corridor)
    const hillGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const dist = 11200 + (i % 3) * 1900;
      const isEastGhats = Math.cos(a) > 0.0;
      const h = (isEastGhats ? 280 : 90) + (i % 5) * 80;
      const r = 1750 + (i % 4) * 520;
      const hill = new THREE.Mesh(hillGeo, this.mats.hill);
      hill.scale.set(r, h, r * 0.85);
      hill.position.set(Math.cos(a) * dist, -18, Math.sin(a) * dist);
      this.group.add(hill);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.groundMaps.map.dispose();
    this.groundMaps.bumpMap.dispose();
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}
