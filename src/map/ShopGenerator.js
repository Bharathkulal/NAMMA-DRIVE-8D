import * as THREE from 'three';

const FICTIONAL_KANNADA_SHOPS = [
  { name: 'ನಮ್ಮ ಅಂಗಡಿ', sub: 'GENERAL STORE (APPROX)', bg: '#1e3a5f', accent: '#f59e0b' },
  { name: 'ಶ್ರೀ ಗಣೇಶ್ ಸ್ಟೋರ್ಸ್', sub: 'PROVISIONS (APPROX)', bg: '#14532d', accent: '#fbbf24' },
  { name: 'ಹಳ್ಳಿ ಟೀ ಸ್ಟಾಲ್', sub: 'TEA & SNACKS (APPROX)', bg: '#7c2d12', accent: '#f97316' },
  { name: 'ಕರ್ನಾಟಕ ಬೇಕರಿ', sub: 'BAKERY (APPROX)', bg: '#581c87', accent: '#facc15' },
  { name: 'ಮೆಡಿಕಲ್ ಸ್ಟೋರ್', sub: 'PHARMACY (APPROX)', bg: '#0c4a6e', accent: '#38bdf8' },
];

function createSignboardTexture(title, subtitle = '', bg = '#1f2937', accent = '#f59e0b') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 148, 512, 12);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px "Segoe UI", "Noto Sans Kannada", sans-serif';
  ctx.fillText(String(title || '').slice(0, 26), 256, subtitle ? 66 : 82);
  if (subtitle) {
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(subtitle).slice(0, 34), 256, 114);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates:
 *  - Mapped OpenStreetMap shops (preserving real names)
 *  - Mapped amenities (bus stops, temples, schools, hospitals, fuel, restaurants...)
 *  - Clearly labeled fictional Kannada roadside stalls near EVERY mapped village hub
 */
export class ShopGenerator {
  constructor(shops, amenities, roadGraph, scene, places = []) {
    this.scene = scene;
    this.places = places;
    this.group = new THREE.Group();
    this.group.name = 'shops-group';
    this.scene.add(this.group);
    this.poiList = [];
    this.colliders = [];
    this.mappedShopCount = 0;
    this.demoShopCount = 0;
    this.chunkItems = [];

    this.shutterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72 });
    this.woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
    this.concreteMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 });
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.5 });

    this.buildMappedShops(shops || [], roadGraph);
    this.buildMappedAmenities(amenities || [], roadGraph);
    this.buildDecorativeVillageStalls(roadGraph);
  }

  buildFuelStation(title, brandHint = '') {
    const g = new THREE.Group();
    const isIO = /indian/i.test(title + brandHint);
    const isBP = /bharat/i.test(title + brandHint);
    const canopyColor = isIO ? 0xf97316 : isBP ? 0x2563eb : 0x16a34a;
    const stripeColor = isIO ? 0x1d4ed8 : isBP ? 0xfacc15 : 0xfacc15;

    const pad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.16, 8.0), this.concreteMat);
    pad.position.y = 0.08;
    pad.receiveShadow = true;
    g.add(pad);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 0.7, 6.8),
      new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.42, metalness: 0.3 })
    );
    canopy.position.y = 4.55;
    canopy.castShadow = true;
    g.add(canopy);

    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(10.9, 0.25, 6.9),
      new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.35 })
    );
    fascia.position.y = 4.18;
    g.add(fascia);

    for (const [px, pz] of [[-4.0, -2.0], [4.0, -2.0], [-4.0, 2.0], [4.0, 2.0]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
      col.position.set(px, 2.2, pz);
      g.add(col);
    }
    for (const px of [-2.0, 2.0]) {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.55), new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.4 }));
      pump.position.set(px, 0.85, 0);
      g.add(pump);
    }

    const tex = createSignboardTexture(title, 'FUEL STATION', '#0f172a', '#facc15');
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.0, 0.16), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.set(0, 5.45, 3.35);
    g.add(sign);
    return g;
  }

  buildParkedBike(colorHex = 0x1e293b) {
    const g = new THREE.Group();
    const wGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.1, 10).rotateZ(Math.PI / 2);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 });
    const fw = new THREE.Mesh(wGeo, wMat);
    fw.position.set(0, 0.27, 0.65);
    const rw = fw.clone();
    rw.position.z = -0.65;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 1.25), new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.5 }));
    body.position.set(0, 0.62, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.08), this.poleMat);
    handle.position.set(0, 0.92, 0.48);
    g.add(fw, rw, body, handle);
    return g;
  }

  buildShopMesh(title, subtitle, bg, accent, wallHex = 0xf2eadc) {
    const g = new THREE.Group();
    const w = 5.6;
    const h = 3.4;
    const d = 4.2;

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.86 })
    );
    wall.position.y = h * 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    // Concrete entrance step & tiled plinth band
    const step = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.24, 1.1), this.concreteMat);
    step.position.set(0, 0.12, d * 0.5 + 0.45);
    g.add(step);

    // Parapet trim above signboard
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.24, d + 0.25), this.concreteMat);
    parapet.position.y = h + 0.12;
    g.add(parapet);

    const shutter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 2.15, 0.14), this.shutterMat);
    shutter.position.set(0, 1.25, d * 0.5 + 0.04);
    g.add(shutter);

    // Parked scooter/bike outside some shops for authentic Indian roadside street life
    if (Math.random() > 0.35) {
      const bike = this.buildParkedBike(Math.random() > 0.5 ? 0x1e3a5f : 0x7f1d1d);
      bike.position.set(w * 0.34, 0, d * 0.5 + 1.45);
      bike.rotation.y = Math.PI * 0.35;
      g.add(bike);
    }

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.4, 0.1, 1.55),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55 })
    );
    awning.position.set(0, 2.65, d * 0.5 + 0.68);
    awning.rotation.x = 0.28;
    g.add(awning);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 0.55), this.woodMat);
    bench.position.set(-1.1, 0.28, d * 0.5 + 0.72);
    g.add(bench);

    const tex = createSignboardTexture(title, subtitle, bg, accent);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, 1.0, 0.14),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(0, h + 0.35, d * 0.5 + 0.08);
    g.add(board);

    return g;
  }

  buildBusStop(title) {
    const g = new THREE.Group();
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 2.4, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.55 })
    );
    back.position.set(0, 1.2, -1.0);
    g.add(back);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.2, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
    );
    roof.position.set(0, 2.65, 0);
    g.add(roof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.6), this.woodMat);
    bench.position.set(0, 0.55, -0.5);
    g.add(bench);
    const tex = createSignboardTexture(title, 'BUS STOP', '#0f3d5e', '#facc15');
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.12), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.set(0, 3.1, 1.15);
    g.add(sign);
    return g;
  }

  buildMarkerSign(title, badge, bg, accent) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.0, 6), this.poleMat);
    pole.position.y = 2.0;
    g.add(pole);
    const tex = createSignboardTexture(title, badge, bg, accent);
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 0.14), new THREE.MeshBasicMaterial({ map: tex }));
    board.position.y = 4.0;
    g.add(board);
    return g;
  }

  buildMappedShops(shops, roadGraph) {
    shops.forEach((s, idx) => {
      const road = roadGraph.findNearestValidRoad(s.x, s.z);
      const demo = FICTIONAL_KANNADA_SHOPS[idx % FICTIONAL_KANNADA_SHOPS.length];
      const title = s.name || demo.name;
      const sub = s.name ? s.category.replace(/_/g, ' ').toUpperCase() : demo.sub;

      let px = s.x;
      let pz = s.z;
      const q = roadGraph.querySurface(px, pz);
      if (q.seg && q.dist < q.seg.halfWidth + 3.2) {
        const dx = px - q.cx;
        const dz = pz - q.cz;
        const dl = Math.hypot(dx, dz) || 1;
        px = q.cx + (dx / dl) * (q.seg.halfWidth + 5.2);
        pz = q.cz + (dz / dl) * (q.seg.halfWidth + 5.2);
      }

      const shopMesh = this.buildShopMesh(title, sub, demo.bg, demo.accent);
      shopMesh.position.set(px, 0, pz);
      shopMesh.rotation.y = road.heading + Math.PI * 0.5;
      shopMesh.userData = { isMapped: true, verificationStatus: s.name ? 'mapped_osm' : 'mapped_unnamed' };
      this.group.add(shopMesh);
      this.chunkItems.push({ x: px, z: pz, obj: shopMesh });
      this.colliders.push({ x: px, z: pz, radius: 3.1 });
      this.poiList.push({ id: s.id, name: title, category: s.category, x: px, z: pz, isGenerated: s.isGeneratedName });
      this.mappedShopCount++;
    });
  }

  buildMappedAmenities(amenities, roadGraph) {
    for (const a of amenities) {
      if (a.category === 'speed_breaker' || a.category === 'bench') continue;
      const title = a.name || a.category.replace(/_/g, ' ').toUpperCase();
      let obj = null;

      if (a.category === 'bus_stop' || a.category === 'bus_station') {
        obj = this.buildBusStop(title);
      } else if (a.category === 'fuel') {
        obj = this.buildFuelStation(title, a.name || '');
      } else if (a.category === 'restaurant' || a.category === 'fast_food') {
        obj = this.buildShopMesh(title, 'HOTEL / FOOD', '#9a3412', '#f97316', 0xffedd5);
      } else if (a.category === 'hospital' || a.category === 'clinic' || a.category === 'doctors') {
        obj = this.buildMarkerSign(title, 'HEALTHCARE', '#991b1b', '#f8fafc');
      } else if (a.category === 'school' || a.category === 'college') {
        obj = this.buildMarkerSign(title, a.category.toUpperCase(), '#1e40af', '#facc15');
      } else if (a.category === 'place_of_worship') {
        obj = this.buildMarkerSign(title, 'TEMPLE / WORSHIP', '#7c2d12', '#fbbf24');
      } else {
        obj = this.buildMarkerSign(title, a.category.replace(/_/g, ' ').toUpperCase(), '#0f3d5e', '#38bdf8');
      }

      const q = roadGraph.querySurface(a.x, a.z);
      let px = a.x;
      let pz = a.z;
      const clearance = a.category === 'fuel' ? 8.5 : 4.4;
      if (q.seg && q.dist < q.seg.halfWidth + (a.category === 'fuel' ? 5.5 : 2.8)) {
        const dx = px - q.cx;
        const dz = pz - q.cz;
        const dl = Math.hypot(dx, dz) || 1;
        px = q.cx + (dx / dl) * (q.seg.halfWidth + clearance);
        pz = q.cz + (dz / dl) * (q.seg.halfWidth + clearance);
      }
      obj.position.set(px, 0, pz);
      if (q.seg) obj.rotation.y = q.seg.heading + Math.PI * 0.5;
      this.group.add(obj);
      this.chunkItems.push({ x: px, z: pz, obj });
      this.poiList.push({ id: a.id, name: title, category: a.category, x: px, z: pz, isGenerated: !a.name });
    }
  }

  /**
   * Places clearly marked DEMO Kannada roadside stalls near EVERY village hub
   * (Origin/Gudde Angadi, Bidkal Katte, Basruru, Kundapura, Koteshwara, etc.).
   */
  buildDecorativeVillageStalls(roadGraph) {
    const hubs = [{ name: 'Origin', x: 0, z: 0 }, ...this.places];
    const usedPerHub = new Map();

    for (let i = 0; i < roadGraph.segments.length; i += 7) {
      const s = roadGraph.segments[i];
      if (s.tier < 1) continue;
      const mx = (s.ax + s.bx) * 0.5;
      const mz = (s.az + s.bz) * 0.5;

      let hub = null;
      let bestD = 380;
      for (const h of hubs) {
        const d = Math.hypot(mx - h.x, mz - h.z);
        if (d < bestD) {
          bestD = d;
          hub = h;
        }
      }
      if (!hub) continue;
      const count = usedPerHub.get(hub.name) || 0;
      if (count >= 2) continue;

      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      if (len < 6) continue;
      const nx = -(s.bz - s.az) / len;
      const nz = (s.bx - s.ax) / len;
      const px = mx + nx * (s.halfWidth + 6.4);
      const pz = mz + nz * (s.halfWidth + 6.4);
      if (roadGraph.isNearRoad(px, pz, 3.8)) continue;

      const d = FICTIONAL_KANNADA_SHOPS[(this.demoShopCount) % FICTIONAL_KANNADA_SHOPS.length];
      const shop = this.buildShopMesh(d.name, d.sub, d.bg, d.accent);
      shop.position.set(px, 0, pz);
      shop.rotation.y = s.heading - Math.PI * 0.5;
      shop.userData = { isMapped: false, isProcedural: true, verificationStatus: 'procedural_approximation' };
      this.group.add(shop);
      this.chunkItems.push({ x: px, z: pz, obj: shop });
      this.colliders.push({ x: px, z: pz, radius: 3.1 });
      usedPerHub.set(hub.name, count + 1);
      this.demoShopCount++;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.shutterMat.dispose();
    this.woodMat.dispose();
    this.concreteMat.dispose();
    this.poleMat.dispose();
  }
}
