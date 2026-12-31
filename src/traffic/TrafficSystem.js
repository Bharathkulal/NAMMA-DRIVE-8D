import * as THREE from 'three';

const TRAFFIC_COLORS = [0xf8fafc, 0x3b82f6, 0x9ca3af, 0xdc2626, 0x15803d, 0xfacc15];
const DENSITY_LIMITS = { off: 0, low: 8, medium: 16, high: 26 };

function createTrafficMesh(kind) {
  const g = new THREE.Group();
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 8).rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

  if (kind === 'auto') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.55, 2.4), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    base.position.y = 0.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.7, 1.75), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    roof.position.set(0, 1.12, -0.18);
    g.add(base, roof);
  } else if (kind === 'bus') {
    const bus = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.6, 8.2),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.5 })
    );
    bus.position.y = 1.6;
    bus.castShadow = true;
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(2.34, 0.85, 6.8),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.2 })
    );
    win.position.y = 2.0;
    g.add(bus, win);
  } else if (kind === 'goods') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.4, 1.5), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    cab.position.set(0, 1.0, 1.5);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.75, 2.6), new THREE.MeshStandardMaterial({ color: 0x0369a1 }));
    bed.position.set(0, 0.8, -0.75);
    g.add(cab, bed);
  } else if (kind === 'bike') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 1.8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    body.position.y = 0.65;
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.8, 0.45), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
    rider.position.set(0, 1.35, -0.1);
    g.add(body, rider);
  } else {
    const col = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.6, 3.8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.45 }));
    body.position.y = 0.6;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x1e3a5f }));
    cab.position.set(0, 1.12, -0.15);
    g.add(body, cab);
  }

  if (kind !== 'bike') {
    const zOff = kind === 'bus' ? 2.6 : 1.1;
    const xOff = kind === 'bus' ? 1.1 : kind === 'auto' ? 0.6 : 0.86;
    for (const [wx, wz] of [[-xOff, zOff], [xOff, zOff], [-xOff, -zOff], [xOff, -zOff]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.28, wz);
      g.add(w);
    }
  }
  return g;
}

/**
 * Real RoadGraph-following AI Traffic System.
 * Supports cars, auto-rickshaws, bikes, buses, and small goods vehicles.
 */
export class TrafficSystem {
  constructor(roadGraph, scene, density = 'low') {
    this.roadGraph = roadGraph;
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.vehicles = [];
    this.colliders = [];
    this.density = density;
    this.spawnTimer = 0.5;
  }

  setDensity(density) {
    this.density = density;
    const limit = DENSITY_LIMITS[density] ?? 0;
    while (this.vehicles.length > limit) {
      const v = this.vehicles.pop();
      this.group.remove(v.mesh);
      this.colliders.pop();
    }
  }

  spawnNear(playerPos) {
    const kinds = ['car', 'auto', 'bike', 'car', 'goods', 'bus'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];

    // Find a valid graph node within 80m..260m of player
    let picked = null;
    for (const node of this.roadGraph.nodes.values()) {
      if (node.edges.length === 0 || node.maxTier < 1) continue;
      const d = Math.hypot(node.x - playerPos.x, node.z - playerPos.z);
      if (d > 65 && d < 260 && Math.random() < 0.08) {
        picked = node;
        break;
      }
    }
    if (!picked) return;

    const edge = picked.edges[Math.floor(Math.random() * picked.edges.length)];
    const mesh = createTrafficMesh(kind);
    this.group.add(mesh);

    const speed =
      kind === 'bus' ? 8.5 : kind === 'auto' ? 7.2 : kind === 'bike' ? 10.5 : kind === 'goods' ? 7.8 : 11.2;

    this.vehicles.push({
      mesh,
      kind,
      fromId: picked.id,
      toId: edge.to,
      t: 0,
      speed,
      baseSpeed: speed,
    });
    this.colliders.push({ x: picked.x, z: picked.z, radius: kind === 'bus' ? 2.4 : kind === 'bike' ? 0.7 : 1.35 });
  }

  update(dt, playerPos) {
    const limit = DENSITY_LIMITS[this.density] ?? 0;
    if (limit === 0 || !playerPos) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.vehicles.length < limit) {
      this.spawnNear(playerPos);
      this.spawnTimer = 1.2;
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      const a = this.roadGraph.nodes.get(v.fromId);
      const b = this.roadGraph.nodes.get(v.toId);
      if (!a || !b) {
        this.group.remove(v.mesh);
        this.vehicles.splice(i, 1);
        this.colliders.splice(i, 1);
        continue;
      }

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const slowAtJunction = b.edges.length >= 3 && v.t > 0.65 ? 0.55 : 1.0;
      v.t += (v.baseSpeed * slowAtJunction * dt) / len;

      if (v.t >= 1) {
        // Pick next connected edge (avoid instant U-turn if alternatives exist)
        const nextEdges = b.edges.filter((e) => e.to !== v.fromId);
        const choices = nextEdges.length > 0 ? nextEdges : b.edges;
        if (choices.length === 0) {
          this.group.remove(v.mesh);
          this.vehicles.splice(i, 1);
          this.colliders.splice(i, 1);
          continue;
        }
        const next = choices[Math.floor(Math.random() * choices.length)];
        v.fromId = b.id;
        v.toId = next.to;
        v.t = 0;
      }

      // Left-hand Indian traffic lane offset
      const leftX = dz / len;
      const leftZ = -dx / len;
      const px = a.x + dx * v.t + leftX * 1.45;
      const pz = a.z + dz * v.t + leftZ * 1.45;

      v.mesh.position.set(px, 0.05, pz);
      v.mesh.rotation.y = Math.atan2(dx, dz);
      this.colliders[i].x = px;
      this.colliders[i].z = pz;

      // Despawn when far from player
      if (Math.hypot(px - playerPos.x, pz - playerPos.z) > 420) {
        this.group.remove(v.mesh);
        this.vehicles.splice(i, 1);
        this.colliders.splice(i, 1);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.vehicles = [];
    this.colliders = [];
  }
}
