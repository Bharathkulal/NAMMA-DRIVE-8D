import * as THREE from 'three';

/**
 * Creates a detailed procedural modern touring SUV/hatchback suited for exploring Indian towns.
 * Forward direction is +Z inside this group so heading = atan2(dx, dz) aligns naturally.
 */
export function createPlayerCar() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xe65125, // Warm coastal vermilion-orange
    roughness: 0.24,
    metalness: 0.62,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.72, metalness: 0.28 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.35, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x10253a, roughness: 0.12, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.86 });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfff0b3,
    emissiveIntensity: 1.1,
    roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b2b,
    emissive: 0xff1111,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Lower cladding
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 4.18), trimMat);
  lower.position.y = 0.5;
  lower.castShadow = true;
  bodyGroup.add(lower);

  // Main painted body
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.56, 4.02), paintMat);
  body.position.set(0, 0.86, 0.0);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Subtle hood slope (+Z is front)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 1.3), paintMat);
  hood.position.set(0, 1.12, 1.24);
  hood.rotation.x = 0.08;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Cabin / greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 2.25), glassMat);
  cabin.position.set(0, 1.38, -0.25);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  // Dual-tone dark roof + roof rails
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 1.88), roofMat);
  roof.position.set(0, 1.7, -0.28);
  roof.castShadow = true;
  bodyGroup.add(roof);

  for (const sx of [-0.62, 0.62]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.56), chromeMat);
    rail.position.set(sx, 1.78, -0.28);
    bodyGroup.add(rail);
  }

  // Front grille & bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.26, 0.1), trimMat);
  grille.position.set(0, 0.78, 2.04);
  bodyGroup.add(grille);

  const plateMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.06), plateMat);
  frontPlate.position.set(0, 0.52, 2.1);
  bodyGroup.add(frontPlate);
  const rearPlate = frontPlate.clone();
  rearPlate.position.z = -2.1;
  bodyGroup.add(rearPlate);

  // Headlights (+Z front) & Taillights (-Z rear)
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), headlightMat);
    hl.position.set(sx, 0.88, 2.02);
    bodyGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), brakeLightMat);
    tl.position.set(sx, 0.94, -2.02);
    bodyGroup.add(tl);

    // Side mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), paintMat);
    mirror.position.set(sx * 1.48, 1.24, 0.55);
    bodyGroup.add(mirror);
  }

  // Full rear light bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.08), brakeLightMat);
  tailBar.position.set(0, 0.94, -2.02);
  bodyGroup.add(tailBar);

  // Real evening headlight beams
  const beamL = new THREE.SpotLight(0xfff1c9, 0, 52, Math.PI / 6, 0.5, 1.4);
  beamL.position.set(-0.62, 0.88, 2.1);
  beamL.target.position.set(-0.4, 0.1, 20);
  bodyGroup.add(beamL, beamL.target);

  const beamR = new THREE.SpotLight(0xfff1c9, 0, 52, Math.PI / 6, 0.5, 1.4);
  beamR.position.set(0.62, 0.88, 2.1);
  beamR.target.position.set(0.4, 0.1, 20);
  bodyGroup.add(beamR, beamR.target);

  // Wheels (front pair has steering pivots)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 14).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 8).rotateZ(Math.PI / 2);

  const wheelMeshes = [];
  const frontPivots = [];
  const wheelCoords = [
    { x: -0.92, z: 1.26, front: true },
    { x: 0.92, z: 1.26, front: true },
    { x: -0.92, z: -1.24, front: false },
    { x: 0.92, z: -1.24, front: false },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, 0.36, wc.z);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);
    pivot.add(spinGroup);
    root.add(pivot);
    wheelMeshes.push(spinGroup);
    if (wc.front) frontPivots.push(pivot);
  }

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 4.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x050910, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  return {
    group: root,
    bodyGroup,
    wheelMeshes,
    frontPivots,
    headlightMat,
    brakeLightMat,
    headlightBeams: [beamL, beamR],
    setNightLights(isEvening) {
      this.headlightMat.emissiveIntensity = isEvening ? 3.2 : 1.0;
      const intensity = isEvening ? 2.4 : 0;
      for (const b of this.headlightBeams) b.intensity = intensity;
    },
  };
}
