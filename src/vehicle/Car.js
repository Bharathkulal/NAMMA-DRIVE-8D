import * as THREE from 'three';

function createPlateTexture(text = 'KA 20 ND 4040') {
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
  ctx.fillRect(6, 6, 26, 52);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 140, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Detailed procedural modern compact SUV/hatchback (+Z forward).
 * Includes interior dashboard, steering wheel, and driver seat for Driver Camera mode.
 */
export class Car {
  constructor(initialColorHex = '#e85d1a') {
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialColorHex),
      roughness: 0.22,
      metalness: 0.68,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.72, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x112233,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.62,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.18, metalness: 0.9 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.92 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.86 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.88 });

    this.headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xfff0b3, emissiveIntensity: 0.6 });
    this.brakeMat = new THREE.MeshStandardMaterial({ color: 0xff2828, emissive: 0xff1111, emissiveIntensity: 0.6 });
    this.reverseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0 });
    this.indicatorMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.0 });

    // Lower cladding & bumpers
    const cladding = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 4.22), trimMat);
    cladding.position.y = 0.5;
    cladding.castShadow = true;
    this.bodyGroup.add(cladding);

    // Main body shell
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 4.08), this.paintMat);
    body.position.y = 0.88;
    body.castShadow = true;
    body.receiveShadow = true;
    this.bodyGroup.add(body);

    // Sloped hood (+Z front)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.22, 1.32), this.paintMat);
    hood.position.set(0, 1.13, 1.24);
    hood.rotation.x = 0.08;
    hood.castShadow = true;
    this.bodyGroup.add(hood);

    // Pillars & cabin glass (semi-transparent so interior is visible in Driver Camera)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 2.26), glassMat);
    cabin.position.set(0, 1.4, -0.22);
    this.bodyGroup.add(cabin);

    // Roof + roof rails
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 1.9), trimMat);
    roof.position.set(0, 1.72, -0.26);
    roof.castShadow = true;
    this.bodyGroup.add(roof);

    for (const sx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.56), chromeMat);
      rail.position.set(sx, 1.8, -0.26);
      this.bodyGroup.add(rail);
    }

    // Interior Dashboard, Driver Seat & Steering Wheel (right-hand drive Indian layout!)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.44), interiorMat);
    dash.position.set(0, 1.16, 0.62);
    this.bodyGroup.add(dash);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.42), interiorMat);
    seat.position.set(-0.36, 1.1, -0.18);
    this.bodyGroup.add(seat);
    const passengerSeat = seat.clone();
    passengerSeat.position.x = 0.36;
    this.bodyGroup.add(passengerSeat);

    this.steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 16), trimMat);
    this.steeringWheel.position.set(-0.36, 1.28, 0.36);
    this.steeringWheel.rotation.x = 0.35;
    this.bodyGroup.add(this.steeringWheel);

    // Grille & fictional license plates
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.26, 0.1), trimMat);
    grille.position.set(0, 0.78, 2.06);
    this.bodyGroup.add(grille);

    const plateMat = new THREE.MeshBasicMaterial({ map: createPlateTexture('KA 20 ND 4040') });
    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.04), plateMat);
    fPlate.position.set(0, 0.52, 2.13);
    const rPlate = fPlate.clone();
    rPlate.position.z = -2.13;
    rPlate.rotation.y = Math.PI;
    this.bodyGroup.add(fPlate, rPlate);

    // Side mirrors, headlights, taillights, reverse & indicator lights
    for (const sx of [-0.68, 0.68]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), this.paintMat);
      mirror.position.set(sx * 1.48, 1.24, 0.56);
      this.bodyGroup.add(mirror);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), this.headlightMat);
      hl.position.set(sx, 0.88, 2.04);
      this.bodyGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), this.brakeMat);
      tl.position.set(sx, 0.94, -2.04);
      this.bodyGroup.add(tl);

      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.08), this.reverseMat);
      rev.position.set(sx * 0.7, 0.82, -2.06);
      this.bodyGroup.add(rev);

      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.08), this.indicatorMat);
      ind.position.set(sx * 1.15, 0.88, 2.05);
      this.bodyGroup.add(ind);
    }

    // Real dynamic headlight SpotLights
    this.headlightBeams = [];
    for (const sx of [-0.6, 0.6]) {
      const spot = new THREE.SpotLight(0xfff0c8, 0, 62, Math.PI / 5.6, 0.5, 1.3);
      spot.position.set(sx, 0.9, 2.1);
      spot.target.position.set(sx * 0.6, 0.1, 24);
      this.bodyGroup.add(spot, spot.target);
      this.headlightBeams.push(spot);
    }

    // Wheels (front steering pivots + rotating rims)
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16).rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 10).rotateZ(Math.PI / 2);
    this.wheelMeshes = [];
    this.frontPivots = [];
    for (const wc of [
      { x: -0.92, z: 1.28, front: true },
      { x: 0.92, z: 1.28, front: true },
      { x: -0.92, z: -1.26, front: false },
      { x: 0.92, z: -1.26, front: false },
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, 0.36, wc.z);
      const spin = new THREE.Group();
      spin.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
      pivot.add(spin);
      this.group.add(pivot);
      this.wheelMeshes.push(spin);
      if (wc.front) this.frontPivots.push(pivot);
    }

    // Ground contact shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 4.7).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x05080d, transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadow.position.y = 0.03;
    this.group.add(shadow);
  }

  setColor(hex) {
    this.paintMat.color.set(hex);
  }

  updateVisuals({ x, y, z, heading, pitch, roll, steerAngle, wheelSpin, braking, reversing, headlightsOn, hazardBlink }) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = heading;
    this.bodyGroup.rotation.x = pitch;
    this.bodyGroup.rotation.z = roll;
    this.steeringWheel.rotation.z = steerAngle * 2.2;

    for (const w of this.wheelMeshes) w.rotation.x = wheelSpin;
    for (const p of this.frontPivots) p.rotation.y = steerAngle;

    this.headlightMat.emissiveIntensity = headlightsOn ? 3.2 : 0.4;
    for (const b of this.headlightBeams) b.intensity = headlightsOn ? 3.0 : 0;
    this.brakeMat.emissiveIntensity = braking ? 3.2 : headlightsOn ? 1.4 : 0.45;
    this.reverseMat.emissiveIntensity = reversing ? 2.5 : 0;
    this.indicatorMat.emissiveIntensity = hazardBlink ? 2.5 : 0;
  }
}
