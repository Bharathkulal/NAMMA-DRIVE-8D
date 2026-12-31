import * as THREE from 'three';
import { createAutoRickshaw } from './buildings.js';

const LOCAL_CAR_COLORS = [0xf8fafc, 0x3b82f6, 0x94a3b8, 0xdc2626, 0x10b981];

function createMiniCar() {
  const g = new THREE.Group();
  const color = LOCAL_CAR_COLORS[Math.floor(Math.random() * LOCAL_CAR_COLORS.length)];
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 0.62, 3.6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.45 })
  );
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.52, 1.85),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.18, metalness: 0.7 })
  );
  cab.position.set(0, 1.15, -0.15);
  g.add(cab);

  const wGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8).rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  for (const [wx, wz] of [[-0.86, 1.05], [0.86, 1.05], [-0.86, -1.05], [0.86, -1.05]]) {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.3, wz);
    g.add(w);
  }
  return g;
}

/**
 * Ambient local town traffic (auto-rickshaws & cars) gently cruising on the real road network.
 */
export class AmbientTraffic {
  constructor(roadNetwork, scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.vehicles = [];
    this.colliders = [];

    const candidateRoads = roadNetwork.sampledRoads.filter((r) => r.road.length > 42 && r.pts.length >= 4);
    const count = Math.min(8, Math.max(2, candidateRoads.length));

    for (let i = 0; i < count; i++) {
      const picked = candidateRoads[i % candidateRoads.length];
      const isAuto = i % 2 === 0;
      const mesh = isAuto ? createAutoRickshaw() : createMiniCar();
      this.group.add(mesh);

      const dir = i % 3 === 0 ? -1 : 1;
      const v = {
        mesh,
        pts: picked.pts,
        idx: Math.floor((picked.pts.length - 1) * (0.2 + Math.random() * 0.6)),
        t: Math.random(),
        dir,
        speed: isAuto ? 6.5 + Math.random() * 2.5 : 9.0 + Math.random() * 3.0,
        laneOffset: 1.55,
      };
      this.vehicles.push(v);
      this.colliders.push({ x: 0, z: 0, radius: isAuto ? 1.1 : 1.5 });
    }
  }

  update(dt) {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const pts = v.pts;
      if (pts.length < 2) continue;

      const a = pts[v.idx];
      const nextIdx = v.idx + v.dir;
      const b = pts[Math.max(0, Math.min(pts.length - 1, nextIdx))];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;

      v.t += (v.speed * dt) / segLen;
      if (v.t >= 1) {
        v.t = 0;
        v.idx = nextIdx;
        if (v.idx <= 0) {
          v.idx = 0;
          v.dir = 1;
        } else if (v.idx >= pts.length - 1) {
          v.idx = pts.length - 1;
          v.dir = -1;
        }
      }

      const ca = pts[v.idx];
      const cb = pts[Math.max(0, Math.min(pts.length - 1, v.idx + v.dir))];
      const dx = cb.x - ca.x;
      const dz = cb.z - ca.z;
      const len = Math.hypot(dx, dz) || 1;

      // Left-hand Indian traffic convention!
      const leftX = dz / len;
      const leftZ = -dx / len;

      const px = ca.x + dx * v.t + leftX * v.laneOffset;
      const pz = ca.z + dz * v.t + leftZ * v.laneOffset;

      v.mesh.position.set(px, 0.05, pz);
      v.mesh.rotation.y = Math.atan2(dx, dz);

      this.colliders[i].x = px;
      this.colliders[i].z = pz;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
