import * as THREE from 'three';

function seededRand(seedObj) {
  seedObj.s = (seedObj.s * 1664525 + 1013904223) >>> 0;
  return seedObj.s / 4294967296;
}

/**
 * High-performance coastal Karnataka vegetation powered by THREE.InstancedMesh:
 * - Coconut palms (6–12 m tall)
 * - Slender areca nut palms (8–15 m tall)
 * - Banana / tropical roadside bushes (0.4–1.5 m)
 *
 * Distributes evenly around ALL mapped villages (Origin, Gudde Angadi, Bidkal Katte,
 * Basruru, Kundapura, Koteshwara, etc.) — NOT just around (0, 0)!
 */
export class VegetationSystem {
  constructor(roadGraph, buildingColliders, scene, countMultiplier = 1.0, places = []) {
    this.scene = scene;
    this.places = places;
    this.group = new THREE.Group();
    this.group.name = 'vegetation-group';
    this.scene.add(this.group);
    this.swayTime = 0;
    this.windStrength = 0.25;
    this.palmCrowns = null;
    this.crownBaseMatrices = [];
    this.colliders = [];

    this.build(roadGraph, buildingColliders || [], countMultiplier);
  }

  build(roadGraph, buildingColliders, mult) {
    const hubs = [{ x: 0, z: 0 }, ...this.places];
    const perHub = Math.max(18, Math.floor(42 * mult));
    const rng = { s: 42071337 };
    const placements = [];

    // Sample segments near each village hub so EVERY village is lush & green
    for (const hub of hubs) {
      const segs = roadGraph.segments.filter(
        (s) => Math.hypot(s.ax - hub.x, s.az - hub.z) < 750
      );
      if (segs.length === 0) continue;

      let placed = 0;
      let attempts = 0;
      while (placed < perHub && attempts < perHub * 5) {
        attempts++;
        const s = segs[Math.floor(seededRand(rng) * segs.length)];
        const t = seededRand(rng);
        const bx = s.ax + (s.bx - s.ax) * t;
        const bz = s.az + (s.bz - s.az) * t;
        const side = seededRand(rng) > 0.5 ? 1 : -1;
        const dist = s.halfWidth + 4.8 + seededRand(rng) * 48;
        const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
        const nx = -(s.bz - s.az) / len;
        const nz = (s.bx - s.ax) / len;
        const x = bx + nx * side * dist;
        const z = bz + nz * side * dist;

        if (roadGraph.isNearRoad(x, z, 2.5)) continue;

        let hits = false;
        for (const b of buildingColliders) {
          if (Math.hypot(x - b.x, z - b.z) < b.radius + 2.8) {
            hits = true;
            break;
          }
        }
        if (hits) continue;

        const r = seededRand(rng);
        const kind = r < 0.5 ? 'coconut' : r < 0.78 ? 'areca' : 'banana';
        const scale = 0.8 + seededRand(rng) * 0.45;
        placements.push({ x, z, kind, scale, rot: seededRand(rng) * Math.PI * 2 });
        if (kind !== 'banana') this.colliders.push({ x, z, radius: 0.45 });
        placed++;
      }
    }

    const coconuts = placements.filter((p) => p.kind === 'coconut');
    const arecas = placements.filter((p) => p.kind === 'areca');
    const bananas = placements.filter((p) => p.kind === 'banana');
    const dummy = new THREE.Object3D();

    if (coconuts.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 9.8, 6);
      trunkGeo.translate(0, 4.9, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x765840, roughness: 0.94 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, coconuts.length);
      trunks.castShadow = true;

      const crownGeo = new THREE.DodecahedronGeometry(2.5, 0);
      crownGeo.scale(1.4, 0.45, 1.4);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e7d3a, roughness: 0.82, flatShading: true });
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, coconuts.length);

      coconuts.forEach((p, i) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rot, 0.08);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x + Math.sin(0.08) * 9.5 * p.scale, 9.5 * p.scale, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
        this.crownBaseMatrices.push({
          x: dummy.position.x,
          y: dummy.position.y,
          z: dummy.position.z,
          rot: p.rot,
          scale: p.scale,
          phase: i * 0.7,
        });
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      this.group.add(trunks, crowns);
      this.palmCrowns = crowns;
    }

    if (arecas.length > 0) {
      const aTrunkGeo = new THREE.CylinderGeometry(0.1, 0.16, 12.2, 5);
      aTrunkGeo.translate(0, 6.1, 0);
      const aTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6f745c, roughness: 0.92 });
      const aTrunks = new THREE.InstancedMesh(aTrunkGeo, aTrunkMat, arecas.length);

      const aCrownGeo = new THREE.ConeGeometry(1.45, 2.2, 5);
      const aCrownMat = new THREE.MeshStandardMaterial({ color: 0x3a8f45, roughness: 0.8, flatShading: true });
      const aCrowns = new THREE.InstancedMesh(aCrownGeo, aCrownMat, arecas.length);

      arecas.forEach((p, i) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        aTrunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 12.4 * p.scale, p.z);
        dummy.rotation.set(Math.PI, p.rot, 0);
        dummy.updateMatrix();
        aCrowns.setMatrixAt(i, dummy.matrix);
      });
      aTrunks.instanceMatrix.needsUpdate = true;
      aCrowns.instanceMatrix.needsUpdate = true;
      this.group.add(aTrunks, aCrowns);
    }

    if (bananas.length > 0) {
      const bushGeo = new THREE.DodecahedronGeometry(1.25, 0);
      bushGeo.scale(1.2, 0.72, 1.2);
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x3d8a38, roughness: 0.88, flatShading: true });
      const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bananas.length);
      bananas.forEach((p, i) => {
        dummy.position.set(p.x, 0.72 * p.scale, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
      });
      bushes.instanceMatrix.needsUpdate = true;
      this.group.add(bushes);
    }
  }

  setWindStrength(strength) {
    this.windStrength = strength;
  }

  update(dt) {
    if (!this.palmCrowns || this.windStrength <= 0.05) return;
    this.swayTime += dt * (1.2 + this.windStrength * 2.2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < this.crownBaseMatrices.length; i++) {
      const b = this.crownBaseMatrices[i];
      const sway = Math.sin(this.swayTime + b.phase) * 0.07 * this.windStrength;
      dummy.position.set(b.x + sway * 1.4, b.y, b.z);
      dummy.rotation.set(sway * 0.5, b.rot, sway);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      this.palmCrowns.setMatrixAt(i, dummy.matrix);
    }
    this.palmCrowns.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
