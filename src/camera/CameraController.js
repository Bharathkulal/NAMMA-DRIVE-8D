import * as THREE from 'three';

export const CAMERA_MODES = ['chase', 'cockpit', 'bonnet', 'bumper', 'rear', 'free', 'cinematic', 'topdown'];
const CAMERA_LABELS = {
  chase: 'Third Person',
  cockpit: 'Cockpit',
  bonnet: 'Bonnet',
  bumper: 'Front Bumper',
  rear: 'Rear Facing',
  free: 'Free Camera',
  cinematic: 'Cinematic Orbit',
  topdown: 'Map View (Top)',
};

/**
 * 7+1 mode cinematic camera controller:
 *  1. Third-person chase (speed-based FOV & distance + ground/building collision clamp)
 *  2. Driver cockpit (aligned with right-hand drive Indian seat & steering wheel)
 *  3. Bonnet
 *  4. Front bumper
 *  5. Rear-facing
 *  6. Free camera (orbit/pan freely around the village)
 *  7. Cinematic orbit
 *  + Top-Down validation view (V key)
 */
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.mode = 'chase';
    this.orbitYaw = 0;
    this.orbitPitch = 0.22;
    this.zoom = 1.0;
    this.sensitivity = 1.0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.elapsed = 0;
    this.panX = 0;
    this.panZ = 0;
    this.freeHeight = 14;
    this.topHeight = 220;
    this.baseFov = 60;

    this.bindPointer();
  }

  bindPointer() {
    this.onDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };
    this.onMove = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.mode === 'topdown') {
        const scale = this.topHeight * 0.002;
        this.panX -= dx * scale;
        this.panZ -= dy * scale;
      } else {
        this.orbitYaw -= dx * 0.0055 * this.sensitivity;
        this.orbitPitch = Math.max(0.06, Math.min(1.25, this.orbitPitch + dy * 0.004 * this.sensitivity));
      }
    };
    this.onUp = () => {
      this.dragging = false;
    };
    this.onWheel = (e) => {
      if (this.mode === 'topdown') {
        this.topHeight = Math.max(40, Math.min(2600, this.topHeight + e.deltaY * 0.6));
      } else if (this.mode === 'free') {
        this.freeHeight = Math.max(3, Math.min(120, this.freeHeight + e.deltaY * 0.05));
      } else {
        this.zoom = Math.max(0.65, Math.min(2.1, this.zoom + e.deltaY * 0.0008));
      }
    };

    this.domElement.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  cycleMode() {
    const idx = CAMERA_MODES.indexOf(this.mode);
    // Cycle cleanly through the 7 driving modes (topdown remains accessible via V)
    let next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    if (next === 'topdown') next = CAMERA_MODES[0];
    this.mode = next;
    this.orbitYaw = 0;
    this.panX = 0;
    this.panZ = 0;
    return this.mode;
  }

  toggleTopDown() {
    this.mode = this.mode === 'topdown' ? 'chase' : 'topdown';
    this.panX = 0;
    this.panZ = 0;
    this.orbitYaw = 0;
    return this.mode;
  }

  snapTo(physics) {
    this.orbitYaw = 0;
    const h = physics.heading;
    const backDist = 6.9 * this.zoom;
    this.camera.position.set(
      physics.x - Math.sin(h) * backDist,
      2.65,
      physics.z - Math.cos(h) * backDist
    );
    this.camera.lookAt(physics.x + Math.sin(h) * 16, 1.85, physics.z + Math.cos(h) * 16);
  }

  getLabel() {
    return CAMERA_LABELS[this.mode] || this.mode;
  }

  /**
   * Prevents chase/orbit camera from clipping inside mapped buildings or below terrain.
   */
  resolveCameraCollision(desired, target, colliders = []) {
    desired.y = Math.max(0.85, desired.y);
    for (const c of colliders) {
      const dx = desired.x - c.x;
      const dz = desired.z - c.z;
      const r = Math.min(c.radius, 18) + 0.6;
      if (dx * dx + dz * dz < r * r) {
        // Pull camera slightly above/closer rather than embedding inside wall
        desired.lerp(target, 0.45);
        desired.y = Math.max(desired.y, 4.5);
      }
    }
    return desired;
  }

  update(dt, physics, appState = 'playing', colliders = []) {
    this.elapsed += dt;
    const px = physics.x;
    const pz = physics.z;
    const h = physics.heading;

    // Subtle speed-based dynamic FOV kick
    const speedRatio = Math.min(1, Math.abs(physics.speed) / 30);
    const targetFov = this.mode === 'cockpit' || this.mode === 'bumper'
      ? this.baseFov + 4 + speedRatio * 10
      : this.mode === 'topdown'
        ? 55
        : this.baseFov + speedRatio * 9;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    if (appState === 'menu' || appState === 'garage') {
      const dist = (appState === 'garage' ? 5.6 : 11.8) * this.zoom;
      const yaw = appState === 'garage' ? this.orbitYaw + 0.62 : h + Math.PI + Math.sin(this.elapsed * 0.22) * 0.35 + this.orbitYaw;
      const height = appState === 'garage' ? 1.75 + this.orbitPitch * 2.1 : 4.6;
      const targetPos = new THREE.Vector3(
        px + Math.sin(yaw) * dist,
        Math.max(1.1, height),
        pz + Math.cos(yaw) * dist
      );
      this.camera.position.lerp(targetPos, Math.min(1, dt * 4));
      this.camera.lookAt(px + Math.sin(h) * (appState === 'garage' ? 0 : 4.5), 1.05, pz + Math.cos(h) * (appState === 'garage' ? 0 : 4.5));
      return;
    }

    if (this.mode === 'topdown') {
      this.camera.position.set(px + this.panX, this.topHeight, pz + this.panZ);
      this.camera.lookAt(px + this.panX, 0, pz + this.panZ - 0.01);
      return;
    }

    if (this.mode === 'free') {
      const dist = 16 * this.zoom;
      const yaw = h + Math.PI + this.orbitYaw;
      const desired = new THREE.Vector3(
        px + Math.sin(yaw) * dist,
        this.freeHeight + this.orbitPitch * 20,
        pz + Math.cos(yaw) * dist
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 5));
      this.camera.lookAt(px, 1.5, pz);
      return;
    }

    if (this.mode === 'bonnet') {
      this.camera.position.set(px + Math.sin(h) * 1.18, 1.38 + physics.bounceY * 0.7, pz + Math.cos(h) * 1.18);
      this.camera.lookAt(px + Math.sin(h) * 32, 1.12, pz + Math.cos(h) * 32);
      return;
    }

    if (this.mode === 'bumper') {
      this.camera.position.set(px + Math.sin(h) * 2.25, 0.72 + physics.bounceY * 0.65, pz + Math.cos(h) * 2.25);
      this.camera.lookAt(px + Math.sin(h) * 36, 0.68, pz + Math.cos(h) * 36);
      return;
    }

    if (this.mode === 'rear') {
      this.camera.position.set(px - Math.sin(h) * 2.35, 1.45 + physics.bounceY * 0.4, pz - Math.cos(h) * 2.35);
      this.camera.lookAt(px - Math.sin(h) * 28, 1.05, pz - Math.cos(h) * 28);
      return;
    }

    if (this.mode === 'cockpit') {
      const rightX = Math.cos(h);
      const rightZ = -Math.sin(h);
      const cx = px - rightX * 0.36 + Math.sin(h) * 0.04;
      const cz = pz - rightZ * 0.36 + Math.cos(h) * 0.04;
      this.camera.position.set(cx, 1.44 + physics.bounceY * 0.65, cz);
      const lookYaw = h + this.orbitYaw * 0.75;
      this.camera.lookAt(px - rightX * 0.25 + Math.sin(lookYaw) * 28, 1.24, pz - rightZ * 0.25 + Math.cos(lookYaw) * 28);
      return;
    }

    if (this.mode === 'cinematic') {
      const angle = h + Math.sin(this.elapsed * 0.35) * 0.85 + this.orbitYaw;
      const dist = 12.2 * this.zoom;
      const target = new THREE.Vector3(px, 1.2, pz);
      const desired = new THREE.Vector3(
        px - Math.sin(angle) * dist,
        5.0 + Math.sin(this.elapsed * 0.4) * 1.1,
        pz - Math.cos(angle) * dist
      );
      this.resolveCameraCollision(desired, target, colliders);
      this.camera.position.lerp(desired, Math.min(1, dt * 3.5));
      this.camera.lookAt(target);
      return;
    }

    // Default Third-Person chase camera (lower road-level perspective so palm canopy frames the sky!)
    const speedPull = Math.min(2.2, Math.abs(physics.speed) * 0.085);
    const backDist = (6.9 + speedPull) * this.zoom;
    const camYaw = h + this.orbitYaw;
    const camHeight = Math.max(2.15, 2.6 + this.orbitPitch * 2.0);
    const target = new THREE.Vector3(px + Math.sin(h) * 16, 1.85, pz + Math.cos(h) * 16);
    const desiredPos = new THREE.Vector3(
      px - Math.sin(camYaw) * backDist,
      camHeight + physics.bounceY * 0.35,
      pz - Math.cos(camYaw) * backDist
    );
    this.resolveCameraCollision(desiredPos, new THREE.Vector3(px, 1.2, pz), colliders);
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 8.5));
    this.camera.lookAt(target);
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
