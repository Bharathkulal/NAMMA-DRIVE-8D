import * as THREE from 'three';

function hash2d(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates weathered warm-toned coastal Karnataka asphalt PBR maps
 * (matching Image 2: sun-bleached warm grey-brown asphalt with sandy dusty edges,
 * NOT stark dark blue-black highway plastic!).
 */
function createHeightBackedAsphaltMaps({ baseHex, aggregateContrast, tireWear, dustyEdges = true, size = 512 }) {
  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const normC = document.createElement('canvas');
  albedoC.width = roughC.width = normC.width = size;
  albedoC.height = roughC.height = normC.height = size;

  const aCtx = albedoC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const nCtx = normC.getContext('2d');

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);

  if (tireWear) {
    for (const cx of [size * 0.3, size * 0.7]) {
      const grad = aCtx.createLinearGradient(cx - size * 0.13, 0, cx + size * 0.13, 0);
      grad.addColorStop(0, 'rgba(34,29,24,0)');
      grad.addColorStop(0.5, 'rgba(34,29,24,0.28)');
      grad.addColorStop(1, 'rgba(34,29,24,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx - size * 0.13, 0, size * 0.26, size);
    }
  }

  // Warm coastal sand dusting creeping naturally over both road edges!
  if (dustyEdges) {
    for (const [x0, x1] of [[0, size * 0.16], [size, size * 0.84]]) {
      const g = aCtx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(176,142,102,0.82)');
      g.addColorStop(0.42, 'rgba(156,124,88,0.42)');
      g.addColorStop(1, 'rgba(156,124,88,0)');
      aCtx.fillStyle = g;
      aCtx.fillRect(Math.min(x0, x1), 0, size * 0.16, size);
    }
  }

  // Subtle worn aggregate roughness
  rCtx.fillStyle = 'rgb(224,224,224)';
  rCtx.fillRect(0, 0, size, size);

  const hGridSize = 128;
  const heights = new Float32Array(hGridSize * hGridSize);
  for (let y = 0; y < hGridSize; y++) {
    for (let x = 0; x < hGridSize; x++) {
      heights[y * hGridSize + x] = hash2d(x, y);
    }
  }

  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.44;
    const r = bright ? 92 + Math.floor(Math.random() * aggregateContrast) : 44 + Math.floor(Math.random() * 24);
    const g = r - 4;
    const b = r - 10; // warm dusty undertone
    aCtx.fillStyle = `rgba(${r},${g},${b},0.32)`;
    const s = Math.random() > 0.82 ? 3 : 1.8;
    aCtx.fillRect(x, y, s, s);

    const rv = bright ? 242 : 185;
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.26)`;
    rCtx.fillRect(x, y, s, s);
  }

  const nImg = nCtx.createImageData(size, size);
  const strength = 1.6;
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
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const setup = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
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

function createSandyShoulderMaps(size = 512) {
  const albedoC = document.createElement('canvas');
  const normC = document.createElement('canvas');
  albedoC.width = normC.width = size;
  albedoC.height = normC.height = size;
  const aCtx = albedoC.getContext('2d');
  const nCtx = normC.getContext('2d');

  // Warm sun-baked sandy coastal shoulder blending directly into ground!
  aCtx.fillStyle = '#b49266';
  aCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const roll = Math.random();
    aCtx.fillStyle =
      roll < 0.45
        ? 'rgba(138,100,62,0.38)'
        : roll < 0.85
          ? 'rgba(208,176,130,0.36)'
          : 'rgba(116,96,52,0.32)';
    const s = 2 + Math.random() * 4;
    aCtx.fillRect(x, y, s, s);
  }

  // Dry palm leaf fragments along the sandy shoulder
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 7 + Math.random() * 18;
    const ang = Math.random() * Math.PI * 2;
    aCtx.strokeStyle = 'rgba(128,90,48,0.5)';
    aCtx.lineWidth = 1.4;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    aCtx.stroke();
  }

  const nImg = nCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (hash2d(x + 1, y) - hash2d(x - 1, y)) * 1.4;
      const dy = (hash2d(x, y + 1) - hash2d(x, y - 1)) * 1.4;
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

export function buildRoadMaterials() {
  const highwayMaps = createHeightBackedAsphaltMaps({ baseHex: '#524c46', aggregateContrast: 36, tireWear: true, dustyEdges: true });
  const townMaps = createHeightBackedAsphaltMaps({ baseHex: '#5b534b', aggregateContrast: 42, tireWear: true, dustyEdges: true });
  const dirtMaps = createSandyShoulderMaps();

  const materials = {
    asphalt: new THREE.MeshStandardMaterial({
      map: highwayMaps.map,
      normalMap: highwayMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: highwayMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    townAsphalt: new THREE.MeshStandardMaterial({
      map: townMaps.map,
      normalMap: townMaps.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: townMaps.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    dirt: new THREE.MeshStandardMaterial({
      map: dirtMaps.map,
      normalMap: dirtMaps.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    shoulder: new THREE.MeshStandardMaterial({
      map: dirtMaps.map,
      color: 0xd0b084,
      roughness: 0.98,
      side: THREE.DoubleSide,
    }),
    concreteShoulder: new THREE.MeshStandardMaterial({
      map: dirtMaps.map,
      color: 0xc8aa80, // Blend seamlessly into warm coastal sandy dirt instead of harsh grey slabs!
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    curb: new THREE.MeshStandardMaterial({
      color: 0xb9aa96,
      roughness: 0.92,
      metalness: 0.0,
    }),
    drain: new THREE.MeshStandardMaterial({
      color: 0x8d7254, // Subtle earthy roadside ditch instead of harsh black bars
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    bridgeConcrete: new THREE.MeshStandardMaterial({
      color: 0xc5bfb6,
      roughness: 0.88,
      metalness: 0.05,
    }),
    edgeWhite: new THREE.MeshBasicMaterial({
      color: 0xd6cfc2, // Soft sun-weathered dusty off-white road edge line (like Image 2!)
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    centerYellow: new THREE.MeshBasicMaterial({
      color: 0xdba948,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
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
  ];

  return { materials, textures };
}

export function disposeRoadMaterials(materials, textures) {
  textures.forEach((t) => t.dispose());
  Object.values(materials).forEach((m) => m.dispose());
}
