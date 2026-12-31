import * as THREE from 'three';

/**
 * Generates high-resolution ringed fibrous coconut palm trunk textures
 * (albedo + bump/normal map) so trunks look organic and weathered, never flat brown cylinders.
 */
function createPalmBarkTextures(size = 512) {
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  albedoC.width = bumpC.width = size;
  albedoC.height = bumpC.height = size;
  const aCtx = albedoC.getContext('2d');
  const bCtx = bumpC.getContext('2d');

  // Sun-weathered warm grey-brown coastal coconut bark
  aCtx.fillStyle = '#6f5c4a';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal leaf-scar growth rings every ~18px
  for (let y = 0; y < size; y += 18) {
    const jitter = (Math.sin(y * 0.37) * 2.5);
    const ry = y + jitter;
    // Recessed dark scar ring
    aCtx.fillStyle = 'rgba(46, 35, 25, 0.65)';
    aCtx.fillRect(0, ry, size, 5);
    bCtx.fillStyle = 'rgb(35,35,35)';
    bCtx.fillRect(0, ry, size, 5);
    // Sunlit ridge just above/below scar
    aCtx.fillStyle = 'rgba(154, 134, 112, 0.48)';
    aCtx.fillRect(0, ry + 5, size, 4);
    bCtx.fillStyle = 'rgb(215,215,215)';
    bCtx.fillRect(0, ry + 5, size, 4);
  }

  // Vertical fibrous bark streaks & lichen spots
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const roll = Math.random();
    if (roll < 0.08) {
      // Subtle coastal pale moss/lichen patch
      aCtx.fillStyle = 'rgba(130, 140, 114, 0.22)';
      aCtx.fillRect(x, y, 8 + Math.random() * 14, 4 + Math.random() * 8);
    } else if (roll < 0.52) {
      aCtx.fillStyle = 'rgba(54, 42, 30, 0.26)';
      aCtx.fillRect(x, y, 2, 10 + Math.random() * 18);
      bCtx.fillStyle = 'rgba(60,60,60,0.35)';
      bCtx.fillRect(x, y, 2, 10 + Math.random() * 16);
    } else {
      aCtx.fillStyle = 'rgba(176, 156, 130, 0.22)';
      aCtx.fillRect(x, y, 2, 8 + Math.random() * 14);
      bCtx.fillStyle = 'rgba(195,195,195,0.28)';
      bCtx.fillRect(x, y, 2, 8 + Math.random() * 14);
    }
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3.8);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 3.8);

  return { map, bumpMap };
}

/**
 * Generates crisp 512×512 alpha-cutout pinnate coconut palm frond texture
 * with individual tapered leaflets radiating cleanly from a central rachis stem.
 */
function createPalmFrondTexture(isDry = false, size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const tipY = size * 0.03;
  const baseY = size * 0.98;

  // Draw individual pinnate leaflets on left and right sides of the rachis
  const leafletPairs = 34;
  for (let i = 0; i < leafletPairs; i++) {
    const t = i / (leafletPairs - 1); // 0 = base near trunk, 1 = tip
    const y = baseY - t * (baseY - tipY);
    // Natural coconut frond envelope: narrow at stem, widest at 35%, tapering to fine tip
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const leafLen = (size * 0.44) * (0.28 + env * 0.76);
    const droop = 22 + (1 - t) * 28;
    const width = 5.5 + env * 5.2;

    for (const side of [-1, 1]) {
      const jitter = (Math.sin(i * 12.7 + side * 3.1) * 0.12);
      const ex = cx + side * leafLen * (0.94 + jitter);
      const ey = y - droop * (0.55 + t * 0.35) + jitter * 12;
      const ctrlX = cx + side * leafLen * 0.52;
      const ctrlY = y - droop * 0.15;

      // Rich natural sun-warmed tropical coconut green (or weathered golden-brown for lower dry fronds)
      let fill;
      if (isDry) {
        const g = 88 + Math.floor((t * 30) + Math.random() * 20);
        const r = 128 + Math.floor(Math.random() * 28);
        fill = `rgba(${r}, ${g}, 42, 1)`;
      } else {
        const v = Math.random();
        const r = Math.floor(42 + t * 34 + v * 18);
        const g = Math.floor(82 + t * 44 + v * 28);
        const b = Math.floor(24 + t * 14 + v * 10);
        fill = `rgba(${r}, ${g}, ${b}, 1)`;
      }

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(cx, y + width * 0.48);
      ctx.quadraticCurveTo(ctrlX, ctrlY + width * 0.65, ex, ey);
      ctx.quadraticCurveTo(ctrlX, ctrlY - width * 0.42, cx, y - width * 0.36);
      ctx.closePath();
      ctx.fill();

      // Subtle bright sunlit midrib highlight on each leaflet
      ctx.strokeStyle = isDry ? 'rgba(182,140,78,0.45)' : 'rgba(148,196,82,0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, ex, ey);
      ctx.stroke();
    }
  }

  // Central woody rachis spine (tapers cleanly toward tip)
  const rachisGrad = ctx.createLinearGradient(cx, baseY, cx, tipY);
  if (isDry) {
    rachisGrad.addColorStop(0, '#6e4e2a');
    rachisGrad.addColorStop(1, '#9e7a3e');
  } else {
    rachisGrad.addColorStop(0, '#6c7c32');
    rachisGrad.addColorStop(0.6, '#4f7a2c');
    rachisGrad.addColorStop(1, '#689336');
  }
  ctx.strokeStyle = rachisGrad;
  ctx.lineCap = 'round';
  for (let s = 0; s < 16; s++) {
    const y0 = baseY - (s / 16) * (baseY - tipY);
    const y1 = baseY - ((s + 1) / 16) * (baseY - tipY);
    ctx.lineWidth = Math.max(1.5, 9 * (1 - s / 16));
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(cx, y1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a single naturally arched, V-folded 3D coconut palm frond BufferGeometry.
 * Origin sits at the crown base (0, 0, 0), curving outward along +Z and drooping gracefully in -Y.
 */
function buildArchedFrondGeometry(length = 4.2, width = 1.55, archHeight = 0.95, droop = 1.85, segs = 8) {
  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = trunk attachment, 1 = frond tip
    const z = t * length;
    // Graceful parabolic coconut frond arc (rises near stem, droops sharply near outer half)
    const yCenter = Math.sin(t * Math.PI * 0.72) * archHeight - Math.pow(t, 1.95) * droop;
    const w = width * 0.5 * (0.6 + 0.4 * Math.sin(Math.pow(t, 0.7) * Math.PI));
    const vFoldDrop = w * 0.24 * (0.35 + 0.65 * Math.sin(t * Math.PI)); // V-shaped cross section!

    // Left edge, center spine, right edge
    pos.push(
      -w, yCenter - vFoldDrop, z,
      0, yCenter, z,
      w, yCenter - vFoldDrop, z
    );
    uv.push(
      0, t,
      0.5, t,
      1, t
    );

    if (i < segs) {
      const a = i * 3;
      idx.push(
        a, a + 1, a + 3, a + 1, a + 4, a + 3,
        a + 1, a + 2, a + 4, a + 2, a + 5, a + 4
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gracefully curving, tapered coconut palm trunk geometry with flared base.
 * Returns { geo, topPos, topTangent }.
 */
export function buildCurvedPalmTrunk(height = 11.2, bendX = 1.65, bendZ = 0.45, radialSegs = 8, heightSegs = 12) {
  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const y = t * height;
    // Natural coastal palm S/C-curve leaning toward the open road/sunlight
    const cx = Math.pow(t, 1.45) * bendX;
    const cz = Math.pow(t, 1.6) * bendZ;
    // Flared fibrous root collar at base, tapering slender toward the crown
    const rootFlare = Math.exp(-t * 14) * 0.2;
    const radius = (0.28 * (1 - t * 0.56) + rootFlare);

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const vx = cx + Math.cos(theta) * radius;
      const vz = cz + Math.sin(theta) * radius;
      pos.push(vx, y, vz);
      uv.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  return {
    geo,
    topX: bendX,
    topY: height,
    topZ: bendZ,
  };
}

function mergeBufferGeometries(geos) {
  let totalV = 0;
  let totalI = 0;
  for (const g of geos) {
    totalV += g.attributes.position.count;
    totalI += g.index.count;
  }
  const pos = new Float32Array(totalV * 3);
  const norm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const idx = new Uint32Array(totalI);
  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, vOff * 3);
    norm.set(g.attributes.normal.array, vOff * 3);
    uv.set(g.attributes.uv.array, vOff * 2);
    const gi = g.index.array;
    for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
    vOff += g.attributes.position.count;
    iOff += gi.length;
    g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}

/**
 * Shared asset bundle for instancing hundreds of realistic curved 3D coconut palm trees
 * with feathery alpha-cutout pinnate fronds, dry drooping lower fronds, coconuts,
 * and alpha-cutout shadow depth materials!
 */
export function createCoconutPalmAssets() {
  const barkMaps = createPalmBarkTextures();
  const greenFrondTex = createPalmFrondTexture(false);
  const dryFrondTex = createPalmFrondTexture(true);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkMaps.map,
    bumpMap: barkMaps.bumpMap,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.0,
  });

  const greenFrondMat = new THREE.MeshStandardMaterial({
    map: greenFrondTex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.0,
  });

  const dryFrondMat = new THREE.MeshStandardMaterial({
    map: dryFrondTex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
  });

  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x5c6828,
    roughness: 0.65,
    metalness: 0.0,
  });

  // Alpha-cutout depth materials so shadows cast feathery pinnate palm leaves onto the asphalt!
  const greenDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: greenFrondTex,
    alphaTest: 0.36,
  });

  // Build 3 distinct natural curved trunk + crown variants (all merged cleanly per layer!)
  // Heights 11-18 m (realistic mature coastal Karnataka coconut palms!)
  const variantSpecs = [
    { height: 12.8, bendX: 2.25, bendZ: 0.4, fronds: 16, dry: 4 },
    { height: 10.6, bendX: 0.75, bendZ: 0.35, fronds: 15, dry: 3 },
    { height: 15.2, bendX: 2.75, bendZ: -0.5, fronds: 18, dry: 4 },
  ];

  const dummy = new THREE.Object3D();
  const variants = variantSpecs.map((spec, vIdx) => {
    const { geo: trunkGeo, topX, topY, topZ } = buildCurvedPalmTrunk(spec.height, spec.bendX, spec.bendZ);

    const greenGeos = [];
    const dryGeos = [];
    const coconutGeos = [];

    // 1) Upper crown fresh upright fronds
    const upperCount = 5;
    for (let i = 0; i < upperCount; i++) {
      const fg = buildArchedFrondGeometry(4.0, 1.55, 1.45, 0.95, 7);
      const yaw = (i / upperCount) * Math.PI * 2 + vIdx * 0.7;
      dummy.position.set(topX, topY - 0.05, topZ);
      dummy.rotation.set(-0.62, yaw, 0.05 * Math.sin(i * 2.1));
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      fg.applyMatrix4(dummy.matrix);
      greenGeos.push(fg);
    }

    // 2) Mid-canopy sweeping lush green fronds arching wide over the road!
    const midCount = spec.fronds - upperCount;
    for (let i = 0; i < midCount; i++) {
      const fg = buildArchedFrondGeometry(4.65 + (i % 2) * 0.45, 1.82, 0.85, 2.25, 8);
      const yaw = (i / midCount) * Math.PI * 2 + 0.32 + vIdx * 0.4;
      dummy.position.set(topX, topY - 0.2, topZ);
      dummy.rotation.set(-0.08 + (i % 3) * 0.08, yaw, (Math.sin(i * 1.9) * 0.08));
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      fg.applyMatrix4(dummy.matrix);
      greenGeos.push(fg);
    }

    // 3) Lower drooping weathered golden-brown dry fronds (signature look of Image 2!)
    for (let i = 0; i < spec.dry; i++) {
      const fg = buildArchedFrondGeometry(3.8, 1.5, 0.25, 3.15, 7);
      const yaw = (i / spec.dry) * Math.PI * 2 + 0.55;
      dummy.position.set(topX, topY - 0.48, topZ);
      dummy.rotation.set(0.35, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      fg.applyMatrix4(dummy.matrix);
      dryGeos.push(fg);
    }

    // 4) Cluster of 6 green-brown coconuts nested tightly beneath the fronds
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const cg = new THREE.SphereGeometry(0.18, 7, 6);
      cg.scale(0.92, 1.15, 0.92);
      cg.translate(topX + Math.cos(ang) * 0.32, topY - 0.58 - (i % 2) * 0.16, topZ + Math.sin(ang) * 0.32);
      coconutGeos.push(cg);
    }

    return {
      trunkGeo,
      greenGeo: mergeBufferGeometries(greenGeos),
      dryGeo: mergeBufferGeometries(dryGeos),
      coconutGeo: mergeBufferGeometries(coconutGeos),
      topOffset: new THREE.Vector3(topX, topY, topZ),
    };
  });

  // Also create alpha-cutout tropical roadside bush card texture + geometry!
  const bushTex = createShrubTexture();
  const bushMat = new THREE.MeshStandardMaterial({
    map: bushTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  const bushGeo = buildCrossedShrubGeometry();

  // Grass tuft crossed card texture
  const grassTex = createGrassTuftTexture();
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.92,
  });
  const grassGeo = buildGrassTuftGeometry();

  // Fallen dry coconut palm frond lying on sandy ground beneath trees
  const fallenFrondMat = new THREE.MeshStandardMaterial({
    map: dryFrondTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  const fallenFrondGeo = buildArchedFrondGeometry(2.6, 1.05, 0.08, 0.06, 4);
  fallenFrondGeo.translate(0, 0.08, -1.2);

  return {
    variants,
    barkMat,
    greenFrondMat,
    dryFrondMat,
    coconutMat,
    greenDepthMat,
    bushGeo,
    bushMat,
    grassGeo,
    grassMat,
    fallenFrondGeo,
    fallenFrondMat,
    dispose() {
      barkMaps.map.dispose();
      barkMaps.bumpMap.dispose();
      greenFrondTex.dispose();
      dryFrondTex.dispose();
      bushTex.dispose();
      grassTex.dispose();
      barkMat.dispose();
      greenFrondMat.dispose();
      dryFrondMat.dispose();
      coconutMat.dispose();
      greenDepthMat.dispose();
      bushGeo.dispose();
      bushMat.dispose();
      grassGeo.dispose();
      grassMat.dispose();
      fallenFrondGeo.dispose();
      fallenFrondMat.dispose();
      for (const v of variants) {
        v.trunkGeo.dispose();
        v.greenGeo.dispose();
        v.dryGeo.dispose();
        v.coconutGeo.dispose();
      }
    },
  };
}

function createShrubTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 165; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.pow(Math.random(), 0.72) * size * 0.42;
    const x = size * 0.5 + Math.cos(angle) * dist;
    const y = size * 0.62 + Math.sin(angle) * dist * 0.74;
    if (y > size * 0.98) continue;
    const sunMix = Math.max(0, Math.min(1, 1 - y / size));
    const r = Math.floor(44 + sunMix * 56 + Math.random() * 24);
    const g = Math.floor(76 + sunMix * 64 + Math.random() * 28);
    const b = Math.floor(24 + sunMix * 16 + Math.random() * 14);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 10 + Math.random() * 12, 5 + Math.random() * 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCrossedShrubGeometry() {
  const planes = [];
  for (let i = 0; i < 3; i++) {
    const pg = new THREE.PlaneGeometry(2.1, 1.55);
    pg.translate(0, 0.72, 0);
    pg.rotateY((i / 3) * Math.PI);
    planes.push(pg);
  }
  return mergeBufferGeometries(planes);
}

function createGrassTuftTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const bx = size * 0.18 + Math.random() * size * 0.64;
    const h = size * (0.45 + Math.random() * 0.48);
    const lean = (Math.random() - 0.5) * 42;
    const isDry = Math.random() < 0.34;
    ctx.strokeStyle = isDry
      ? `rgb(${148 + Math.floor(Math.random() * 35)}, ${122 + Math.floor(Math.random() * 24)}, ${62})`
      : `rgb(${68 + Math.floor(Math.random() * 32)}, ${108 + Math.floor(Math.random() * 36)}, ${38})`;
    ctx.lineWidth = 3.2 + Math.random() * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, size);
    ctx.quadraticCurveTo(bx + lean * 0.45, size - h * 0.55, bx + lean, size - h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGrassTuftGeometry() {
  const planes = [];
  for (let i = 0; i < 2; i++) {
    const pg = new THREE.PlaneGeometry(0.95, 0.52);
    pg.translate(0, 0.24, 0);
    pg.rotateY(i * Math.PI * 0.5 + 0.3);
    planes.push(pg);
  }
  return mergeBufferGeometries(planes);
}
