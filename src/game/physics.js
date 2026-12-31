/**
 * Smooth, responsive open-world car physics controller tuned for town driving.
 * Supports:
 * - Acceleration, braking, reverse
 * - Speed-sensitive Ackermann steering
 * - Handbrake drift (Space)
 * - Off-road grass resistance
 * - Physical speed breaker bumps
 * - Smooth push-out collisions against buildings & trees
 */
export class CarPhysics {
  constructor(spawn = { x: 0, z: 0, heading: 0 }) {
    this.reset(spawn);
  }

  reset(spawn = { x: 0, z: 0, heading: 0 }) {
    this.x = spawn.x;
    this.z = spawn.z;
    this.heading = spawn.heading; // radians; 0 faces +Z
    this.speed = 0; // m/s (1 m/s = 3.6 km/h)
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bounceY = 0;
    this.onRoad = true;
    this.hitBreaker = false;
    this.totalDistance = 0;
    this.collided = false;
  }

  update(dt, input, roadNetwork, colliders = [], bounds = null) {
    this.collided = false;
    this.hitBreaker = false;

    const maxRoadSpeed = 24; // ~86 km/h brisk town driving
    const maxReverse = -7.5;
    const accelPower = 11.5;
    const brakePower = 20.0;
    const coastDrag = 3.8;

    // Surface grip check (road vs green coastal grass)
    this.onRoad = roadNetwork ? roadNetwork.isPointOnRoad(this.x, this.z, 1.4) : true;
    const surfaceMax = this.onRoad ? maxRoadSpeed : 11.5;

    // Throttle & brake
    if (input.forward) {
      if (this.speed < 0) {
        this.speed += brakePower * dt;
      } else {
        this.speed += accelPower * (1 - (this.speed / surfaceMax) * 0.45) * dt;
      }
    } else if (input.backward) {
      if (this.speed > 0.4) {
        this.speed -= brakePower * dt;
      } else {
        this.speed -= accelPower * 0.55 * dt;
      }
    } else {
      // Natural rolling resistance
      const drag = (this.onRoad ? coastDrag : coastDrag * 2.2) * dt;
      if (Math.abs(this.speed) <= drag) {
        this.speed = 0;
      } else {
        this.speed -= Math.sign(this.speed) * drag;
      }
    }

    // Handbrake slows quickly and tightens turn
    if (input.handbrake) {
      const hb = 24 * dt;
      if (Math.abs(this.speed) <= hb) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * hb;
    }

    // Clamp speeds
    this.speed = Math.max(maxReverse, Math.min(surfaceMax, this.speed));

    // Steering smoothing
    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = input.handbrake ? 0.56 : 0.44;
    this.steerAngle += (targetSteer * maxSteer - this.steerAngle) * Math.min(1, dt * 8.5);

    // Turn rate scales gracefully with speed so parking & highway bends both feel awesome
    if (Math.abs(this.speed) > 0.15) {
      const speedFactor = Math.min(1, Math.abs(this.speed) / 6.5);
      const highSpeedEase = 1 - Math.min(0.45, Math.abs(this.speed) / 48);
      const dir = this.speed >= 0 ? 1 : -1;
      const turnMult = input.handbrake ? 2.45 : 1.95;
      this.heading += this.steerAngle * turnMult * speedFactor * highSpeedEase * dir * dt;
    }

    // Advance position
    const moveDist = this.speed * dt;
    const prevX = this.x;
    const prevZ = this.z;
    this.x += Math.sin(this.heading) * moveDist;
    this.z += Math.cos(this.heading) * moveDist;

    // Gentle world boundary fence so player stays inside the town area
    if (bounds) {
      const margin = 80;
      if (this.x < bounds.minX - margin) {
        this.x = bounds.minX - margin;
        this.speed *= 0.6;
      } else if (this.x > bounds.maxX + margin) {
        this.x = bounds.maxX + margin;
        this.speed *= 0.6;
      }
      if (this.z < bounds.minZ - margin) {
        this.z = bounds.minZ - margin;
        this.speed *= 0.6;
      } else if (this.z > bounds.maxZ + margin) {
        this.z = bounds.maxZ + margin;
        this.speed *= 0.6;
      }
    }

    // Smooth circle-vs-circle collisions against buildings & trees
    const carRadius = 1.42;
    for (const c of colliders) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const minD = carRadius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        this.x = c.x + nx * minD;
        this.z = c.z + nz * minD;
        if (Math.abs(this.speed) > 2.5) {
          this.collided = true;
        }
        this.speed *= 0.25;
      }
    }

    // Accumulate odometer distance
    this.totalDistance += Math.hypot(this.x - prevX, this.z - prevZ);

    // Speed breaker bump reaction
    const bump = roadNetwork ? roadNetwork.getSpeedBreakerBump(this.x, this.z) : 0;
    if (bump > 0.05 && Math.abs(this.speed) > 4.5 && this.bounceY < 0.04) {
      this.hitBreaker = true;
    }
    this.bounceY += (bump - this.bounceY) * Math.min(1, dt * 18);

    // Wheel spin & suspension pitch/roll for juicy arcade-realistic weight
    this.wheelSpin += moveDist * 2.6;
    const targetPitch = input.forward && this.speed > 0 ? -0.025 : input.backward && this.speed > 0.5 ? 0.035 : 0;
    const targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 14) * 0.095;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8);
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
