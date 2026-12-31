/**
 * Stable fixed-timestep (1/60s) driving physics tailored for open-world Indian village roads.
 * Supports wet-road grip reduction, handbrake drift, suspension feel, gear shifts,
 * off-road surface resistance, solid collisions, and reset-to-nearest-valid-road.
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
    this.onRoad = true;
    this.totalDistance = 0;
    this.collided = false;
    this.skidding = false;
    this.gear = 'N';
  }

  step(dt, input, roadGraph, colliders = [], bounds = null, wetGripFactor = 1.0) {
    this.collided = false;
    this.skidding = false;

    const surfaceInfo = roadGraph ? roadGraph.querySurface(this.x, this.z) : { onRoad: true, surface: 'asphalt' };
    this.onRoad = surfaceInfo.onRoad;
    this.surface = surfaceInfo.surface;

    const maxSpeed =
      this.surface === 'asphalt' ? 28 : this.surface === 'dirt' ? 19 : this.surface === 'soil' ? 15 : 12;
    const maxReverse = -8.5;
    const accelPower = 11.2 * (this.onRoad ? wetGripFactor * 0.15 + 0.85 : 0.72);
    const brakePower = 20.5 * (0.65 + 0.35 * wetGripFactor);
    const drag = (this.onRoad ? 3.2 : 6.4) * dt;

    if (input.forward) {
      if (this.speed < 0) this.speed += brakePower * dt;
      else this.speed += accelPower * (1 - (this.speed / maxSpeed) * 0.45) * dt;
    } else if (input.backward) {
      if (this.speed > 0.5) this.speed -= brakePower * dt;
      else this.speed -= accelPower * 0.55 * dt;
    } else {
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }

    if (input.handbrake) {
      const hb = 24 * wetGripFactor * dt;
      if (Math.abs(this.speed) <= hb) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * hb;
      if (Math.abs(this.speed) > 4.5) this.skidding = true;
    }

    this.speed = Math.max(maxReverse, Math.min(maxSpeed, this.speed));

    // Speed-sensitive steering with slight wet-road understeer/drift feel
    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = input.handbrake ? 0.55 : 0.42;
    this.steerAngle += (targetSteer * maxSteer - this.steerAngle) * Math.min(1, dt * 8.0);

    if (Math.abs(this.speed) > 0.15) {
      const lowScale = Math.min(1, Math.abs(this.speed) / 6.0);
      const highEase = 1 - Math.min(0.45, Math.abs(this.speed) / 52);
      const gripMod = input.handbrake ? 1.38 : 0.85 + 0.15 * wetGripFactor;
      const dir = this.speed >= 0 ? 1 : -1;
      this.heading += this.steerAngle * 1.9 * gripMod * lowScale * highEase * dir * dt;
      if (Math.abs(this.steerAngle) > 0.3 && Math.abs(this.speed) > 13 && wetGripFactor < 0.85) {
        this.skidding = true;
      }
    }

    // Advance position
    const move = this.speed * dt;
    const prevX = this.x;
    const prevZ = this.z;
    this.x += Math.sin(this.heading) * move;
    this.z += Math.cos(this.heading) * move;

    // Soft world boundary safety
    if (bounds) {
      const pad = 250;
      this.x = Math.max(bounds.minX - pad, Math.min(bounds.maxX + pad, this.x));
      this.z = Math.max(bounds.minZ - pad, Math.min(bounds.maxZ + pad, this.z));
    }

    // Solid circle collisions vs buildings, shops, trees & traffic
    const carRadius = 1.45;
    for (const c of colliders) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const minD = carRadius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        this.x = c.x + (dx / d) * minD;
        this.z = c.z + (dz / d) * minD;
        if (Math.abs(this.speed) > 2.5) this.collided = true;
        this.speed *= 0.28;
      }
    }

    this.totalDistance += Math.hypot(this.x - prevX, this.z - prevZ);

    // Subtle suspension pitch, roll & dirt rumble
    const targetPitch = input.forward && this.speed > 0 ? -0.025 : input.backward && this.speed > 0.5 ? 0.036 : 0;
    const targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 14) * 0.09;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8);
    const rumble = !this.onRoad && Math.abs(this.speed) > 1.5 ? Math.sin(this.totalDistance * 3.2) * 0.045 : 0;
    this.bounceY += (rumble - this.bounceY) * Math.min(1, dt * 16);

    this.wheelSpin += move * 2.65;
    const kmh = this.getSpeedKmh();
    if (this.speed < -0.25) this.gear = 'R';
    else if (kmh < 1) this.gear = 'N';
    else if (kmh < 18) this.gear = '1';
    else if (kmh < 34) this.gear = '2';
    else if (kmh < 52) this.gear = '3';
    else if (kmh < 74) this.gear = '4';
    else this.gear = '5';
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
