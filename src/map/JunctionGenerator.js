import * as THREE from 'three';

/**
 * Generates clean intersection aprons at shared road nodes, matching the highest
 * connected road material, plus zebra crossings and warning/stop signs at major junctions.
 */
export function buildJunctionMeshes(junctions, sharedMaterials, places = []) {
  const group = new THREE.Group();
  group.name = 'junctions-group';
  const signPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.6, 6);
  const signBoardGeo = new THREE.OctahedronGeometry(0.36, 0);
  const signMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.6 });
  const zebraGeo = new THREE.PlaneGeometry(0.45, 2.4);
  zebraGeo.rotateX(-Math.PI / 2);

  let signsPlaced = 0;

  const isNearVillage = (x, z, radius = 1000) => {
    if (Math.hypot(x, z) < radius) return true;
    for (const pl of places) {
      if (Math.hypot(x - pl.x, z - pl.z) < radius * 0.75) return true;
    }
    return false;
  };

  for (const j of junctions) {
    if (j.maxTier < 0) continue;
    const r = j.maxWidth * 0.58 + 0.55;
    const discGeo = new THREE.CircleGeometry(r, 18);
    discGeo.rotateX(-Math.PI / 2);

    const mat =
      j.maxTier === 0
        ? sharedMaterials.dirt
        : j.maxTier >= 3
          ? sharedMaterials.asphalt
          : sharedMaterials.townAsphalt || sharedMaterials.asphalt;
    const disc = new THREE.Mesh(discGeo, mat);
    const yBase = 0.092 + Math.max(0, j.maxTier) * 0.012;
    disc.position.set(j.x, yBase, j.z);
    disc.receiveShadow = true;
    group.add(disc);

    // Paint subtle zebra crossing bars on major connected town/highway junctions
    if (j.edges.length >= 3 && j.maxTier >= 2 && isNearVillage(j.x, j.z, 900)) {
      const zBars = Math.min(5, Math.max(3, Math.floor(j.maxWidth / 1.4)));
      const barGroup = new THREE.Group();
      barGroup.position.set(j.x, yBase + 0.025, j.z);
      for (let k = 0; k < zBars; k++) {
        const off = (k - (zBars - 1) * 0.5) * 0.9;
        const bar = new THREE.Mesh(zebraGeo, sharedMaterials.edgeWhite);
        bar.position.set(off, 0, r + 1.0);
        barGroup.add(bar);
      }
      if (j.edges[0]) {
        const ang = Math.atan2(j.edges[0].dx || 0, j.edges[0].dz || 1);
        barGroup.rotation.y = ang;
      }
      group.add(barGroup);

      if (signsPlaced < 90) {
        const pole = new THREE.Mesh(signPostGeo, poleMat);
        pole.position.set(j.x + r + 1.35, 1.3, j.z + r + 0.8);
        group.add(pole);

        const board = new THREE.Mesh(signBoardGeo, signMat);
        board.scale.set(1.1, 1.1, 0.25);
        board.position.set(j.x + r + 1.35, 2.65, j.z + r + 0.8);
        group.add(board);
        signsPlaced++;
      }
    }
  }

  return group;
}
