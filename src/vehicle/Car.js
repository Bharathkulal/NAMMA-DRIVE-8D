import * as THREE from 'three';

function createPlateTexture(text = 'KA 20 ND 8080') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(6, 6, 28, 52);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 20, 42);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 142, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 118);
  g.addColorStop(0, 'rgba(4,6,10,0.68)');
  g.addColorStop(0.55, 'rgba(4,6,10,0.34)');
  g.addColorStop(1, 'rgba(4,6,10,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(c);
}

function createDashClusterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(54, 34, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(198, 34, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f97316';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NAMMA 8D', 128, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Contoured modern compact SUV/crossover (+Z forward).
 * Features sloped windshield & hatch, wheel arches, alloy spoke rims, DRLs,
 * independent left/right/hazard indicators, right-hand drive cockpit with cluster,
 * soft contact shadow, and optional external GLB model hook.
 */
export class Car {
  constructor(initialColorHex = '#e85d1a') {
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialColorHex),
      roughness: 0.2,
      metalness: 0.62,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.72, metalness: 0.28 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d1f30,
      roughness: 0.06,
      metalness: 0.85,
      transparent: true,
      opacity: 0.56,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.16, metalness: 0.92 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.92 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.88 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.9 });

    this.headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff9e6, emissive: 0xfff0b8, emissiveIntensity: 0.6 });
    this.brakeMat = new THREE.MeshStandardMaterial({ color: 0xff2828, emissive: 0xff1111, emissiveIntensity: 0.5 });
    this.reverseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0 });
    this.leftIndMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.0 });
    this.rightIndMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.0 });

    // Lower cladding, skid plates & side skirts
    const cladding = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.3, 4.3), trimMat);
    cladding.position.y = 0.48;
    cladding.castShadow = true;
    this.bodyGroup.add(cladding);

    for (const fz of [2.14, -2.14]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.1), chromeMat);
      skid.position.set(0, 0.42, fz);
      this.bodyGroup.add(skid);
    }

    // Main sculpted lower body shell
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.54, 4.18), this.paintMat);
    body.position.y = 0.86;
    body.castShadow = true;
    body.receiveShadow = true;
    this.bodyGroup.add(body);

    // Flared wheel arches
    const archGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.24, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    for (const [ax, az] of [[-0.86, 1.3], [0.86, 1.3], [-0.86, -1.28], [0.86, -1.28]]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.rotation.x = Math.PI * 0.5;
      arch.position.set(ax, 0.42, az);
      this.bodyGroup.add(arch);
    }

    // Contoured sloping hood (+Z front)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.2, 1.38), this.paintMat);
    hood.position.set(0, 1.11, 1.3);
    hood.rotation.x = 0.095;
    hood.castShadow = true;
    this.bodyGroup.add(hood);

    // Sloped greenhouse cabin with A/C pillars
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 2.02), glassMat);
    cabin.position.set(0, 1.4, -0.22);
    this.bodyGroup.add(cabin);

    // Sloped front windshield & rear hatch
    const fWind = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 0.06), glassMat);
    fWind.position.set(0, 1.41, 0.78);
    fWind.rotation.x = -0.58;
    this.bodyGroup.add(fWind);

    const rHatch = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.54, 0.08), this.paintMat);
    rHatch.position.set(0, 1.38, -1.42);
    rHatch.rotation.x = 0.42;
    this.bodyGroup.add(rHatch);

    // Roof + subtle rear spoiler + chrome rails + shark-fin antenna
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 1.88), trimMat);
    roof.position.set(0, 1.71, -0.28);
    roof.castShadow = true;
    this.bodyGroup.add(roof);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.34), this.paintMat);
    spoiler.position.set(0, 1.73, -1.28);
    spoiler.rotation.x = -0.14;
    this.bodyGroup.add(spoiler);

    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), this.paintMat);
    fin.position.set(0, 1.82, -0.92);
    fin.rotation.x = -0.45;
    this.bodyGroup.add(fin);

    for (const sx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 1.6), chromeMat);
      rail.position.set(sx, 1.79, -0.28);
      this.bodyGroup.add(rail);
    }

    // Right-hand drive Indian cockpit interior
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.36, 0.46), interiorMat);
    dash.position.set(0, 1.15, 0.64);
    this.bodyGroup.add(dash);

    const cluster = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.13),
      new THREE.MeshBasicMaterial({ map: createDashClusterTexture() })
    );
    cluster.position.set(-0.36, 1.29, 0.4);
    cluster.rotation.y = Math.PI;
    this.bodyGroup.add(cluster);

    for (const sx of [-0.36, 0.36]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.44), interiorMat);
      seat.position.set(sx, 1.08, -0.2);
      this.bodyGroup.add(seat);
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.14), interiorMat);
      headrest.position.set(sx, 1.46, -0.32);
      this.bodyGroup.add(headrest);
    }

    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(-0.36, 1.28, 0.36);
    this.steeringWheel.rotation.x = 0.38;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 10, 20), trimMat);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12).rotateX(Math.PI / 2), chromeMat);
    const wheelSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.02), chromeMat);
    this.steeringWheel.add(wheelRim, wheelHub, wheelSpoke);
    this.bodyGroup.add(this.steeringWheel);

    // Chrome front grille with slats + registration plates
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.1), trimMat);
    grille.position.set(0, 0.78, 2.09);
    this.bodyGroup.add(grille);
    for (const gy of [0.72, 0.82]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.035, 0.12), chromeMat);
      slat.position.set(0, gy, 2.1);
      this.bodyGroup.add(slat);
    }

    const plateMat = new THREE.MeshBasicMaterial({ map: createPlateTexture('KA 20 ND 8080') });
    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.04), plateMat);
    fPlate.position.set(0, 0.54, 2.16);
    const rPlate = fPlate.clone();
    rPlate.position.z = -2.16;
    rPlate.rotation.y = Math.PI;
    this.bodyGroup.add(fPlate, rPlate);

    // Door handles & side mirrors
    for (const side of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.18), this.paintMat);
      mirror.position.set(side * 1.0, 1.24, 0.54);
      this.bodyGroup.add(mirror);
      for (const hz of [0.18, -0.78]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), chromeMat);
        handle.position.set(side * 0.96, 1.02, hz);
        this.bodyGroup.add(handle);
      }

      // LED headlights + fog lights + tail lights + independent indicators
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.1), this.headlightMat);
      hl.position.set(side * 0.68, 0.88, 2.09);
      this.bodyGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.1), this.brakeMat);
      tl.position.set(side * 0.66, 0.94, -2.09);
      this.bodyGroup.add(tl);

      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.08), this.reverseMat);
      rev.position.set(side * 0.42, 0.82, -2.1);
      this.bodyGroup.add(rev);

      const indMat = side === -1 ? this.leftIndMat : this.rightIndMat;
      const fInd = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.09), indMat);
      fInd.position.set(side * 0.86, 0.88, 2.1);
      const rInd = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.09), indMat);
      rInd.position.set(side * 0.86, 0.94, -2.1);
      this.bodyGroup.add(fInd, rInd);

      // Dual exhaust tips
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 8).rotateX(Math.PI / 2), chromeMat);
      ex.position.set(side * 0.56, 0.36, -2.16);
      this.bodyGroup.add(ex);
    }

    // Real dynamic headlight SpotLights
    this.headlightBeams = [];
    for (const sx of [-0.62, 0.62]) {
      const spot = new THREE.SpotLight(0xfff2cc, 0, 72, Math.PI / 5.4, 0.5, 1.25);
      spot.position.set(sx, 0.9, 2.15);
      spot.target.position.set(sx * 0.55, 0.1, 26);
      this.bodyGroup.add(spot, spot.target);
      this.headlightBeams.push(spot);
    }

    // Wheels (tires + metallic multi-spoke rims + front steering pivots)
    const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.27, 20).rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.285, 12).rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.3, 0.05, 0.42);
    this.wheelMeshes = [];
    this.frontPivots = [];
    for (const wc of [
      { x: -0.94, z: 1.3, front: true },
      { x: 0.94, z: 1.3, front: true },
      { x: -0.94, z: -1.28, front: false },
      { x: 0.94, z: -1.28, front: false },
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, 0.37, wc.z);
      const spin = new THREE.Group();
      const s1 = new THREE.Mesh(spokeGeo, trimMat);
      const s2 = s1.clone();
      s2.rotation.x = Math.PI * 0.5;
      spin.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), s1, s2);
      pivot.add(spin);
      this.group.add(pivot);
      this.wheelMeshes.push(spin);
      if (wc.front) this.frontPivots.push(pivot);
    }

    // Soft radial contact shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 5.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(), transparent: true, opacity: 0.9, depthWrite: false })
    );
    shadow.position.y = 0.035;
    this.group.add(shadow);
  }

  /**
   * Optional hook for loading a user-provided licensed GLB vehicle model later.
   */
  async loadCustomGLB(url) {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    this.bodyGroup.clear();
    this.bodyGroup.add(gltf.scene);
  }

  setColor(hex) {
    this.paintMat.color.set(hex);
  }

  updateVisuals({
    x,
    y,
    z,
    heading,
    pitch,
    roll,
    steerAngle,
    wheelSpin,
    braking,
    reversing,
    headlightsOn,
    leftBlink,
    rightBlink,
  }) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = heading;
    this.bodyGroup.rotation.x = pitch;
    this.bodyGroup.rotation.z = roll;
    this.steeringWheel.rotation.z = steerAngle * 2.4;

    for (const w of this.wheelMeshes) w.rotation.x = wheelSpin;
    for (const p of this.frontPivots) p.rotation.y = steerAngle;

    this.headlightMat.emissiveIntensity = headlightsOn ? 3.4 : 0.45;
    for (const b of this.headlightBeams) b.intensity = headlightsOn ? 3.6 : 0;
    this.brakeMat.emissiveIntensity = braking ? 3.4 : headlightsOn ? 1.5 : 0.45;
    this.reverseMat.emissiveIntensity = reversing ? 2.8 : 0;
    this.leftIndMat.emissiveIntensity = leftBlink ? 3.0 : 0.0;
    this.rightIndMat.emissiveIntensity = rightBlink ? 3.0 : 0.0;
  }
}
