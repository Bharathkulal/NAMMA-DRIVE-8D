import * as THREE from 'three';

function hash2d(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a paired procedural Albedo + Roughness + Normal CanvasTexture set
 * for physically plausible PBR asphalt, dirt, and concrete shoulders.
 */
function createHeightBackedAsphaltMaps({ baseHex, aggregateContrast, tireWear, size = 512 }) {
  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const normC = document.createElement('canvas');
  albedoC.width = roughC.width = normC.width = size;
  albedoC.height = roughC.height = normC.height = size;

  const aCtx = albedoC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const nCtx = normC.getContext('2d');

  // Base color
  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);

  // Subtle dual wheel-track wear & oil darkening center
  if (tireWear) {
    for (const cx of [size * 0.28, size * 0.72]) {
      const grad = aCtx.createLinearGradient(cx - size * 0.11, 0, cx + size * 0.11, 0);
      grad.addColorStop(0, 'rgba(14,16,20,0)');
      grad.addColorStop(0.5, 'rgba(14,16,20,0.34)');
      grad.addColorStop(1, 'rgba(14,16,20,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx - size * 0.11, 0, size * 0.22, size);
    }
    // Slight dusty edge shoulders
    for (const [x0, x1] of [[0, size * 0.09], [size, size * 0.91]]) {
      const g = aCtx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(128,88,60,0.35)');
      g.addColorStop(1, 'rgba(128,88,60,0)');
      aCtx.fillStyle = g;
      aCtx.fillRect(Math.min(x0, x1), 0, size * 0.09, size);
    }
  }

  // Roughness base (0.82 -> ~210)
  rCtx.fillStyle = 'rgb(212,212,212)';
  rCtx.fillRect(0, 0, size, size);
  if (tireWear) {
    for (const cx of [size * 0.28, size * 0.72]) {
      const grad = rCtx.createLinearGradient(cx - size * 0.1, 0, cx + size * 0.1, 0);
      grad.addColorStop(0, 'rgba(155,155,155,0)');
      grad.addColorStop(0.5, 'rgba(155,155,155,0.6)');
      grad.addColorStop(1, 'rgba(155,155,155,0)');
      rCtx.fillStyle = grad;
      rCtx.fillRect(cx - size * 0.1, 0, size * 0.2, size);
    }
  }

  // Micro-aggregate speckles & hairline patches
  const hGridSize = 128;
  const heights = new Float32Array(hGridSize * hGridSize);
  for (let y = 0; y < hGridSize; y++) {
    for (let x = 0; x < hGridSize; x++) {
      heights[y * hGridSize + x] = hash2d(x, y);
    }
  }

  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.45;
    const v = bright ? 58 + Math.floor(Math.random() * aggregateContrast) : 18 + Math.floor(Math.random() * 20);
    aCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.34)`;
    const s = Math.random() > 0.8 ? 3 : 2;
    aCtx.fillRect(x, y, s, s);

    const rv = bright ? 235 : 175;
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fillRect(x, y, s, s);
  }

  // Normal map computed from height field
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.0;
  for (let y = 0; y < size; y++) {
    const hy = Math.floor((y / size) * hGridSize);
    const hy1 = (hy + 1) % hGridSize;
    const hy0 = (hy - 1 + hGridSize) % hGridSize;
    for (let x = 0; x < size; x++) {
      const hx = Math.floor((x / size) * hGridSize);
      const hx1 = (hx + 1) % hGridSize;
      const hx0 = (hx - 1 + hGridSize) % hGridSize;
      const dx = (heights[hy * hGridSize + hx1] - heights[hy * hGridSize + hx0]) * strength;
      const dy = (heights[hy1 * hGridSize + hx] - heights[hy0 * hGridSize + hx]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const setup = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(albedoC, true),
    roughnessMap: setup(roughC, false),
    normalMap: setup(normC, false),
  };
}

function createLateriteDirtMaps(size = 512) {
  const albedoC = document.createElement('canvas');
  const normC = document.createElement('canvas');
  albedoC.width = normC.width = size;
  albedoC.height = normC.height = size;
  const aCtx = albedoC.getContext('2d');
  const nCtx = normC.getContext('2d');

  // Coastal Karnataka red laterite soil
  aCtx.fillStyle = '#9a5b3a';
  aCtx.fillRect(0, 0, size, size);

  // Subtle wheel ruts
  for (const cx of [size * 0.3, size * 0.7]) {
    const g = aCtx.createLinearGradient(cx - 40, 0, cx + 40, 0);
    g.addColorStop(0, 'rgba(92,48,26,0)');
    g.addColorStop(0.5, 'rgba(72,38,20,0.42)');
    g.addColorStop(1, 'rgba(92,48,26,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(cx - 40, 0, 80, size);
  }

  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const roll = Math.random();
    aCtx.fillStyle =
      roll < 0.45
        ? 'rgba(122,64,38,0.42)'
        : roll < 0.85
          ? 'rgba(182,126,82,0.34)'
          : 'rgba(85,78,68,0.35)'; // small gravel stones
    const s = 2 + Math.random() * 4;
    aCtx.fillRect(x, y, s, s);
  }

  const nImg = nCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (hash2d(x + 1, y) - hash2d(x - 1, y)) * 1.6;
      const dy = (hash2d(x, y + 1) - hash2d(x, y - 1)) * 1.6;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = new THREE.CanvasTexture(normC);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap };
}

function createConcreteShoulderTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9aa0a6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 132 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  // Faint expansion joints
  ctx.fillStyle = 'rgba(72,76,82,0.45)';
  ctx.fillRect(0, 127, 256, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildRoadMaterials() {
  const highwayMaps = createHeightBackedAsphaltMaps({ baseHex: '#252931', aggregateContrast: 38, tireWear: true });
  const townMaps = createHeightBackedAsphaltMaps({ baseHex: '#31363f', aggregateContrast: 48, tireWear: true });
  const dirtMaps = createLateriteDirtMaps();
  const concreteTex = createConcreteShoulderTexture();

  const materials = {
    asphalt: new THREE.MeshStandardMaterial({
      map: highwayMaps.map,
      normalMap: highwayMaps.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: highwayMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.08,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    townAsphalt: new THREE.MeshStandardMaterial({
      map: townMaps.map,
      normalMap: townMaps.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: townMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    dirt: new THREE.MeshStandardMaterial({
      map: dirtMaps.map,
      normalMap: dirtMaps.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    shoulder: new THREE.MeshStandardMaterial({
      map: dirtMaps.map,
      color: 0xb68a68,
      roughness: 0.98,
      side: THREE.DoubleSide,
    }),
    concreteShoulder: new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    curb: new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.88,
      metalness: 0.05,
    }),
    drain: new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      roughness: 0.8,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
    bridgeConcrete: new THREE.MeshStandardMaterial({
      map: concreteTex,
      color: 0xc2c6ca,
      roughness: 0.84,
      metalness: 0.08,
    }),
    edgeWhite: new THREE.MeshBasicMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
    centerYellow: new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
    puddle: new THREE.MeshStandardMaterial({
      color: 0x5c7f9e,
      roughness: 0.05,
      metalness: 0.85,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffd27d,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    }),
  };

  const textures = [
    highwayMaps.map,
    highwayMaps.normalMap,
    highwayMaps.roughnessMap,
    townMaps.map,
    townMaps.normalMap,
    townMaps.roughnessMap,
    dirtMaps.map,
    dirtMaps.normalMap,
    concreteTex,
  ];

  return { materials, textures };
}

export function disposeRoadMaterials(materials, textures) {
  textures.forEach((t) => t.dispose());
  Object.values(materials).forEach((m) => m.dispose());
}
