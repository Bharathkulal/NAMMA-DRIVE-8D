import * as THREE from 'three';

export const CAMERA_MODES = ['chase', 'bonnet', 'driver', 'cinematic', 'topdown'];
const CAMERA_LABELS = {
  chase: 'Third Person',
  bonnet: 'Bonnet',
  driver: 'Driver View',
  cinematic: 'Cinematic',
  topdown: 'Map View (Top)',
};

/**
 * 5-mode camera controller (Third Person, Bonnet, Driver, Cinematic + Top-Down validation cam)
 * with mouse drag orbit, wheel zoom, instant spawn snap, and Garage preview support.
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
    this.topHeight = 220;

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
        this.orbitPitch = Math.max(0.08, Math.min(1.15, this.orbitPitch + dy * 0.004 * this.sensitivity));
      }
    };
    this.onUp = () => {
      this.dragging = false;
    };
    this.onWheel = (e) => {
      if (this.mode === 'topdown') {
        this.topHeight = Math.max(40, Math.min(2600, this.topHeight + e.deltaY * 0.6));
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
    this.mode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.orbitYaw = 0;
    if (this.mode === 'topdown') {
      this.panX = 0;
      this.panZ = 0;
    }
    return this.mode;
  }

  toggleTopDown() {
    this.mode = this.mode === 'topdown' ? 'chase' : 'topdown';
    this.panX = 0;
    this.panZ = 0;
    this.orbitYaw = 0;
    return this.mode;
  }

  /**
   * Immediately snaps the third-person camera behind the vehicle facing straight down the road.
   */
  snapTo(physics) {
    this.orbitYaw = 0;
    const h = physics.heading;
    const backDist = 7.2 * this.zoom;
    this.camera.position.set(
      physics.x - Math.sin(h) * backDist,
      3.25,
      physics.z - Math.cos(h) * backDist
    );
    this.camera.lookAt(
      physics.x + Math.sin(h) * 14,
      1.05,
      physics.z + Math.cos(h) * 14
    );
  }

  getLabel() {
    return CAMERA_LABELS[this.mode] || this.mode;
  }

  update(dt, physics, appState = 'playing') {
    this.elapsed += dt;
    const px = physics.x;
    const pz = physics.z;
    const h = physics.heading;

    if (appState === 'menu' || appState === 'garage') {
      const dist = (appState === 'garage' ? 5.6 : 12.5) * this.zoom;
      const yaw = appState === 'garage' ? this.orbitYaw + 0.6 : h + Math.PI + Math.sin(this.elapsed * 0.22) * 0.35 + this.orbitYaw;
      const height = appState === 'garage' ? 1.8 + this.orbitPitch * 2.2 : 4.8;
      const targetPos = new THREE.Vector3(
        px + Math.sin(yaw) * dist,
        Math.max(1.1, height),
        pz + Math.cos(yaw) * dist
      );
      this.camera.position.lerp(targetPos, Math.min(1, dt * 4));
      this.camera.lookAt(px + Math.sin(h) * 5, appState === 'garage' ? 1.0 : 1.0, pz + Math.cos(h) * 5);
      return;
    }

    if (this.mode === 'topdown') {
      this.camera.position.set(px + this.panX, this.topHeight, pz + this.panZ);
      this.camera.lookAt(px + this.panX, 0, pz + this.panZ - 0.01);
      return;
    }

    if (this.mode === 'bonnet') {
      const cx = px + Math.sin(h) * 1.15;
      const cz = pz + Math.cos(h) * 1.15;
      this.camera.position.set(cx, 1.38 + physics.bounceY * 0.7, cz);
      this.camera.lookAt(px + Math.sin(h) * 30, 1.1, pz + Math.cos(h) * 30);
      return;
    }

    if (this.mode === 'driver') {
      const rightX = Math.cos(h);
      const rightZ = -Math.sin(h);
      const cx = px - rightX * 0.36 + Math.sin(h) * 0.05;
      const cz = pz - rightZ * 0.36 + Math.cos(h) * 0.05;
      this.camera.position.set(cx, 1.46 + physics.bounceY * 0.65, cz);
      this.camera.lookAt(
        px - rightX * 0.25 + Math.sin(h) * 28,
        1.25,
        pz - rightZ * 0.25 + Math.cos(h) * 28
      );
      return;
    }

    if (this.mode === 'cinematic') {
      const angle = h + Math.sin(this.elapsed * 0.35) * 0.85 + this.orbitYaw;
      const dist = 12.5 * this.zoom;
      const desired = new THREE.Vector3(
        px - Math.sin(angle) * dist,
        5.2 + Math.sin(this.elapsed * 0.4) * 1.1,
        pz - Math.cos(angle) * dist
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 3.5));
      this.camera.lookAt(px, 1.2, pz);
      return;
    }

    // Default Third-Person chase camera: 7m behind, 3.2m up, looking 13m ahead down the road
    const speedPull = Math.min(2.2, Math.abs(physics.speed) * 0.085);
    const backDist = (7.2 + speedPull) * this.zoom;
    const camYaw = h + this.orbitYaw;
    const camHeight = Math.max(2.4, 3.2 + this.orbitPitch * 2.2);
    const desiredPos = new THREE.Vector3(
      px - Math.sin(camYaw) * backDist,
      camHeight + physics.bounceY * 0.35,
      pz - Math.cos(camYaw) * backDist
    );
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 8.5));
    this.camera.lookAt(px + Math.sin(h) * 13, 1.05, pz + Math.cos(h) * 13);
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}
