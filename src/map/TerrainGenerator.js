import * as THREE from 'three';

function createGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Rich natural coastal Karnataka muted grass base (not neon green)
  ctx.fillStyle = '#476d3b';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const roll = Math.random();
    if (roll < 0.1) {
      // Red laterite soil patches
      ctx.fillStyle = `rgba(142, 82, 52, ${0.14 + Math.random() * 0.2})`;
    } else if (roll < 0.22) {
      // Sun-warmed dry grass tuft
      ctx.fillStyle = `rgba(128, 134, 72, ${0.16 + Math.random() * 0.16})`;
    } else {
      ctx.fillStyle = `rgba(${52 + Math.floor(Math.random() * 38)},${96 + Math.floor(Math.random() * 42)},${44 + Math.floor(Math.random() * 24)},0.34)`;
    }
    ctx.fillRect(x, y, 3 + Math.random() * 6, 3 + Math.random() * 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(220, 220);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an UPWARD-FACING (+Y normal, CCW winding) ribbon along stream/river points.
 */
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
      // Verified CCW upward winding: (a+1 - a) x (a+2 - a) = +Y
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
 * Generates the flat metric ground plane (explicitly noting no DEM elevation data)
 * plus real OSM rivers, streams, wetlands, forests, water bodies, and landuse zones.
 */
export class TerrainGenerator {
  constructor(terrainFeatures, scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'terrain-group';
    this.scene.add(this.group);

    this.grassTex = createGrassTexture();
    this.mats = {
      grass: new THREE.MeshStandardMaterial({ map: this.grassTex, roughness: 0.96, metalness: 0.0 }),
      water: new THREE.MeshStandardMaterial({
        color: 0x1e6b8e,
        roughness: 0.1,
        metalness: 0.58,
        side: THREE.DoubleSide,
      }),
      wetland: new THREE.MeshStandardMaterial({ color: 0x4b7444, roughness: 0.92, side: THREE.DoubleSide }),
      forest: new THREE.MeshStandardMaterial({ color: 0x2b502c, roughness: 0.96, side: THREE.DoubleSide }),
      recreation: new THREE.MeshStandardMaterial({ color: 0x558a40, roughness: 0.92, side: THREE.DoubleSide }),
      industrial: new THREE.MeshStandardMaterial({ color: 0x8b7e74, roughness: 0.94, side: THREE.DoubleSide }),
      hill: new THREE.MeshStandardMaterial({ color: 0x3b5d47, roughness: 0.98 }),
    };

    this.build(terrainFeatures || []);
  }

  build(features) {
    // Terrain sits cleanly at Y = 0.00 (below roads at Y = 0.08+)
    const groundGeo = new THREE.PlaneGeometry(36000, 36000);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.mats.grass);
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

    // Smooth rolling Western Ghats coastal horizon ridge (replaces sharp low-poly cones)
    const hillGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const dist = 11200 + (i % 3) * 1900;
      const isEastGhats = Math.cos(a) > 0.0; // Eastern horizon rises into Western Ghats foothills
      const h = (isEastGhats ? 320 : 120) + (i % 5) * 95;
      const r = 1750 + (i % 4) * 520;
      const hill = new THREE.Mesh(hillGeo, this.mats.hill);
      hill.scale.set(r, h, r * 0.85);
      hill.position.set(Math.cos(a) * dist, -18, Math.sin(a) * dist);
      