/**
 * Point-in-polygon check (XZ plane) for accurate mapped building footprint collisions.
 */
function pointInPoly(px, pz, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lSq = vx * vx + vz * vz;
  if (lSq < 1e-9) return { x: ax, z: az };
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lSq));
  return { x: ax + t * vx, z: az + t * vz };
}

/**
 * Stable fixed-timestep (1/60s) driving physics tailored for open-world Indian village roads.
 * Supports:
 *  - Accurate polygon-edge pushback for mapped buildings + circle collisions for props/traffic
 *  - Vehicle damage tracking (0..100%)
 *  - Wet-road grip reduction, handbrake drift, suspension pitch/roll & surface rumble
 *  - Reset-to-nearest-valid-road
 */
export class CarPhysics {
  constructor(spawn = { x: 0, z: 0, heading: 0 }) {
    this.reset(spawn);
  }

  reset(spawn = { x: 0, z: 0, heading: 0 }) {
    this.x = spawn.x;
    this.z = spawn.z;
    this.heading = spawn.heading; // radians; 0 faces +Z
    this.speed = 0; // m/s
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bounceY = 0;
    this.surface = 'asphalt';
    this.roadName = spawn.name || null;
    this.roadCategory = spawn.categoryLabel || null;
    this.onRoad = true;
    this.totalDistance = 0;
    this.collided = false;
    this.skidding = false;
    this.damage = 0; // 0..100
    this.gear = 'N';
  }

  step(dt, input, roadGraph, colliders = [], bounds = null, wetGripFactor = 1.0) {
    this.collided = false;
    this.skidding = false;

    const surfaceInfo = roadGraph ? roadGraph.querySurface(this.x, this.z) : { onRoad: true, surface: 'asphalt' };
    this.onRoad = surfaceInfo.onRoad;
    this.surface = surfaceInfo.surface;
    this.roadName = surfaceInfo.seg?.name || null;
    this.roadCategory = surfaceInfo.seg?.categoryLabel || null;

    const maxSpeed =
      this.surface === 'asphalt' ? 32 : this.surface === 'dirt' ? 20 : this.surface === 'soil' ? 16 : 12.5;
    const maxReverse = -9.5;
    const damageFactor = Math.max(0.55, 1 - (this.damage / 100) * 0.35);
    const accelPower = 12.0 * damageFactor * (this.onRoad ? wetGripFactor * 0.14 + 0.86 : 0.72);
    const brakePower = 22.0 * (0.65 + 0.35 * wetGripFactor);
    const drag = (this.onRoad ? 3.0 : 6.2) * dt;

    if (input.forward) {
      if (this.speed < 0) this.speed += brakePower * dt;
      else this.speed += accelPower * (1 - (this.speed / maxSpeed) * 0.42) * dt;
    } else if (input.backward) {
      if (this.speed > 0.5) this.speed -= brakePower * dt;
      else this.speed -= accelPower * 0.56 * dt;
    } else {
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }

    if (input.handbrake) {
      const hb = 25 * wetGripFactor * dt;
      if (Math.abs(this.speed) <= hb) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * hb;
      if (Math.abs(this.speed) > 4.5) this.skidding = true;
    }

    this.speed = Math.max(maxReverse, Math.min(maxSpeed, this.speed));

    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = input.handbrake ? 0.56 : 0.42;
    this.steerAngle += (targetSteer * maxSteer - this.steerAngle) * Math.min(1, dt * 8.2);

    if (Math.abs(this.speed) > 0.15) {
      const lowScale = Math.min(1, Math.abs(this.speed) / 5.5);
      const highEase = 1 - Math.min(0.45, Math.abs(this.speed) / 56);
      const gripMod = input.handbrake ? 1.4 : 0.86 + 0.14 * wetGripFactor;
      const dir = this.speed >= 0 ? 1 : -1;
      this.heading += this.steerAngle * 1.92 * gripMod * lowScale * highEase * dir * dt;
      if (Math.abs(this.steerAngle) > 0.28 && Math.abs(this.speed) > 13 && wetGripFactor < 0.85) {
        this.skidding = true;
      }
    }

    const move = this.speed * dt;
    const prevX = this.x;
    const prevZ = this.z;
    this.x += Math.sin(this.heading) * move;
    this.z += Math.cos(this.heading) * move;

    if (bounds) {
      const pad = 250;
      this.x = Math.max(bounds.minX - pad, Math.min(bounds.maxX + pad, this.x));
      this.z = Math.max(bounds.minZ - pad, Math.min(bounds.maxZ + pad, this.z));
    }

    // Collisions: accurate polygon edge pushback for mapped buildings + circle pushback for props/traffic
    const carRadius = 1.42;
    const registerHit = (impactSpeed) => {
      if (impactSpeed > 2.2) {
        this.collided = true;
        this.damage = Math.min(100, this.damage + Math.min(18, (impactSpeed - 1.5) * 1.25));
      }
      this.speed *= 0.26;
    };

    for (const c of colliders) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const broadR = carRadius + c.radius;
      if (dx * dx + dz * dz > broadR * broadR) continue;

      if (c.points && c.points.length >= 3) {
        // Exact polygon collision check against mapped OSM building footprint
        const inside = pointInPoly(this.x, this.z, c.points);
        let bestDSq = Infinity;
        let bestPt = null;
        for (let i = 0; i < c.points.length; i++) {
          const a = c.points[i];
          const b = c.points[(i + 1) % c.points.length];
          const cp = closestPointOnSegment(this.x, this.z, a.x, a.z, b.x, b.z);
          const cdSq = (this.x - cp.x) ** 2 + (this.z - cp.z) ** 2;
          if (cdSq < bestDSq) {
            bestDSq = cdSq;
            bestPt = cp;
          }
        }
        if (inside || bestDSq < carRadius * carRadius) {
          const d = Math.sqrt(bestDSq) || 0.001;
          let nx = (this.x - bestPt.x) / d;
          let nz = (this.z - bestPt.z) / d;
          if (inside) {
            nx = -nx;
            nz = -nz;
          }
          this.x = bestPt.x + nx * (carRadius + 0.08);
          this.z = bestPt.z + nz * (carRadius + 0.08);
          registerHit(Math.abs(this.speed));
        }
      } else {
        const dSq = dx * dx + dz * dz;
        if (dSq < broadR * broadR && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          this.x = c.x + (dx / d) * broadR;
          this.z = c.z + (dz / d) * broadR;
          registerHit(Math.abs(this.speed));
        }
      }
    }

    this.totalDistance += Math.hypot(this.x - prevX, this.z - prevZ);

    // Suspension pitch, roll & surface vibration
    const targetPitch = input.forward && this.speed > 0 ? -0.026 : input.backward && this.speed > 0.5 ? 0.038 : 0;
    const targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 14) * 0.085;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8.5);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8.5);
    const rumble = !this.onRoad && Math.abs(this.speed) > 1.5 ? Math.sin(this.totalDistance * 3.4) * 0.048 : 0;
    this.bounceY += (rumble - this.bounceY) * Math.min(1, dt * 16);

    this.wheelSpin += move * 2.65;
    const kmh = this.getSpeedKmh();
    if (this.speed < -0.25) this.gear = 'R';
    else if (kmh < 1) this.gear = 'N';
    else if (kmh < 18) this.gear = '1';
    else if (kmh < 35) this.gear = '2';
    else if (kmh < 54) this.gear = '3';
    else if (kmh < 76) this.gear = '4';
    else this.gear = '5';
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
