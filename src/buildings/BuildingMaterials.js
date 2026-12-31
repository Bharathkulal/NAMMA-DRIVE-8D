import * as THREE from 'three';

function createPlasterWallTexture(baseHex, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle tropical damp/weathering near ground line
  const damp = ctx.createLinearGradient(0, size * 0.72, 0, size);
  damp.addColorStop(0, 'rgba(72,62,48,0)');
  damp.addColorStop(1, 'rgba(72,62,48,0.28)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, size * 0.72, size, size * 0.28);

  // Plaster grain
  for (let i = 0; i < 3600; i++) {
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,50,40,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFacadeWindowMaps(baseHex, rows = 3, cols = 4, size = 512) {
  const albedoC = document.createElement('canvas');
  const emissiveC = document.createElement('canvas');
  albedoC.width = emissiveC.width = size;
  albedoC.height = emissiveC.height = size;
  const aCtx = albedoC.getContext('2d');
  const eCtx = emissiveC.getContext('2d');

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle stucco grain & horizontal floor slab ledges
  for (let i = 0; i < 5000; i++) {
    aCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,35,30,0.07)';
    aCtx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }

  const cellW = size / cols;
  const cellH = size / rows;
  for (let r = 0; r < rows; r++) {
    // Concrete floor band
    aCtx.fillStyle = 'rgba(0,0,0,0.12)';
    aCtx.fillRect(0, r * cellH, size, 8);
    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + cellW * 0.22;
      const wy = r * cellH + cellH * 0.24;
      const ww = cellW * 0.56;
      const wh = cellH * 0.52;

      // Window sunshade (chajja) typical of Karnataka concrete buildings
      aCtx.fillStyle = 'rgba(90,85,78,0.55)';
      aCtx.fillRect(wx - 6, wy - 8, ww + 12, 8);

      // Frame
      aCtx.fillStyle = '#334155';
      aCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Glass
      const lit = Math.random() > 0.38;
      aCtx.fillStyle = '#1e3a52';
      aCtx.fillRect(wx, wy, ww, wh);
      // Sky reflection diagonal
      aCtx.fillStyle = 'rgba(186,230,253,0.18)';
      aCtx.beginPath();
      aCtx.moveTo(wx, wy);
      aCtx.lineTo(wx + ww * 0.55, wy);
      aCtx.lineTo(wx, wy + wh * 0.7);
      aCtx.closePath();
      aCtx.fill();

      // Mullion bars
      aCtx.fillStyle = '#1f2937';
      aCtx.fillRect(wx + ww * 0.48, wy, 3, wh);
      aCtx.fillRect(wx, wy + wh * 0.48, ww, 3);

      // Night window illumination
      if (lit) {
        eCtx.fillStyle = Math.random() > 0.35 ? '#ffd480' : '#ffebb3';
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emissiveC);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createMangaloreTileTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  // Aged weathered coastal Karnataka dark terracotta clay tiles (matches Image 2!)
  ctx.fillStyle = '#5a3122';
  ctx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const mottle = Math.random();
      const baseR = mottle < 0.22 ? 68 : 98 + Math.floor(Math.random() * 34);
      const baseG = mottle < 0.22 ? 48 : 48 + Math.floor(Math.random() * 18);
      const baseB = mottle < 0.22 ? 36 : 30 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fillRect(col * cw + 1, r * rh + 1, cw - 2, rh - 2);
      ctx.fillStyle = 'rgba(24,10,6,0.48)';
      ctx.fillRect(col * cw, (r + 1) * rh - 4, cw, 4);
      ctx.fillStyle = 'rgba(182,126,88,0.14)';
      ctx.fillRect(col * cw + 2, r * rh + 2, cw * 0.35, rh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRollingShutterTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 12) {
    ctx.fillStyle = 'rgba(226,232,240,0.22)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(15,23,42,0.42)';
    ctx.fillRect(0, y + 6, size, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLighthouseStripeTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const stripes = 6;
  const h = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#b91c1c' : '#f1f5f9';
    ctx.fillRect(0, i * h, size, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBuildingMaterials() {
  const wallPalette = ['#ece2ce', '#e6d3bd', '#d8e0d0', '#f1ede4', '#dbe3ec', '#e5c8a8'];
  const plasterTex = wallPalette.map((hex) => createPlasterWallTexture(hex));
  const facadeApt = createFacadeWindowMaps('#e8dfd0', 3, 4);
  const facadeComm = createFacadeWindowMaps('#dde5ec', 2, 5);
  const facadeSchool = createFacadeWindowMaps('#f0dcc2', 2, 5);
  const tileTex = createMangaloreTileTexture();
  const shutterTex = createRollingShutterTexture();
  const lhTex = createLighthouseStripeTexture();

  const materials = {
    tileRoof: new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.84, side: THREE.DoubleSide }),
    flatRoof: new THREE.MeshStandardMaterial({ color: 0x6f757d, roughness: 0.92, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1e354d, roughness: 0.14, metalness: 0.72 }),
    nightGlass: new THREE.MeshStandardMaterial({
      color: 0x26415c,
      emissive: 0xffcf70,
      emissiveIntensity: 0.0,
      roughness: 0.16,
      metalness: 0.55,
    }),
    door: new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.8 }),
    shutter: new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.52, metalness: 0.62 }),
    compound: new THREE.MeshStandardMaterial({ map: plasterTex[0], color: 0xe3d7c2, roughness: 0.94 }),
    coping: new THREE.MeshStandardMaterial({ color: 0x8f4d3a, roughness: 0.9 }),
    templeStone: new THREE.MeshStandardMaterial({ color: 0xead7b5, roughness: 0.86 }),
    templeGold: new THREE.MeshStandardMaterial({ color: 0xd9a129, roughness: 0.3, metalness: 0.82 }),
    templeRed: new THREE.MeshStandardMaterial({ color: 0x7c251d, roughness: 0.88 }),
    bambooWood: new THREE.MeshStandardMaterial({ color: 0x7b5c3e, roughness: 0.94 }),
    darkTimber: new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.92 }),
    lighthouse: new THREE.MeshStandardMaterial({ map: lhTex, roughness: 0.78 }),
    steelLattice: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.72, wireframe: true }),
    metalRoof: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65, side: THREE.DoubleSide }),
    walls: plasterTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.88 })),
    facadeApt: new THREE.MeshStandardMaterial({
      map: facadeApt.map,
      emissive: 0xffffff,
      emissiveMap: facadeApt.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.82,
    }),
    facadeComm: new THREE.MeshStandardMaterial({
      map: facadeComm.map,
      emissive: 0xffffff,
      emissiveMap: facadeComm.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.78,
    }),
    facadeSchool: new THREE.MeshStandardMaterial({
      map: facadeSchool.map,
      emissive: 0xffffff,
      emissiveMap: facadeSchool.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.85,
    }),
  };

  const textures = [
    ...plasterTex,
    facadeApt.map,
    facadeApt.emissiveMap,
    facadeComm.map,
    facadeComm.emissiveMap,
    facadeSchool.map,
    facadeSchool.emissiveMap,
    tileTex,
    shutterTex,
    lhTex,
  ];

  return { materials, textures };
}

export function disposeBuildingMaterials(materials, textures) {
  textures.forEach((t) => t.dispose());
  Object.values(materials).forEach((m) => {
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m.dispose();
  });
}
