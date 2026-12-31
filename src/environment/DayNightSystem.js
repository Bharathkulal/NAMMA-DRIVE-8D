import * as THREE from 'three';

function lerpColor(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
}

/**
 * 4th Dimension — Dynamic 24-hour Time & Sun/Moon Lighting System.
 * Default speed: 1 real minute = 30 in-game minutes (0.5 in-game hours / min).
 */
export class DayNightSystem {
  constructor(scene, initialHour = 9.5) {
    this.scene = scene;
    this.hour = initialHour;
    this.speedHoursPerMin = 0.5;
    this.paused = false;

    this.ambient = new THREE.AmbientLight(0xd9efff, 0.5);
    this.hemi = new THREE.HemisphereLight(0x88ccff, 0x3b6e3c, 0.65);
    this.sun = new THREE.DirectionalLight(0xfff4d6, 1.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const d = 110;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 360;
    this.sun.shadow.bias = -0.0005;

    this.scene.add(this.ambient, this.hemi, this.sun);

    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff5c0, fog: false })
    );
    this.scene.add(this.sunMesh);
    this.scene.background = new THREE.Color(0x8fc5eb);
  }

  setHour(h) {
    this.hour = ((h % 24) + 24) % 24;
  }

  getFormattedTime() {
    const hrs = Math.floor(this.hour);
    const mins = Math.floor((this.hour - hrs) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  getPeriodName() {
    const h = this.hour;
    if (h >= 5 && h < 7) return 'Sunrise';
    if (h >= 7 && h < 12) return 'Morning';
    if (h >= 12 && h < 16.5) return 'Afternoon';
    if (h >= 16.5 && h < 18.5) return 'Evening';
    if (h >= 18.5 && h < 20) return 'Sunset';
    return 'Night';
  }

  update(dt, playerPos, cloudDim = 1.0) {
    if (!this.paused) {
      this.hour = (this.hour + (dt / 60) * this.speedHoursPerMin) % 24;
    }

    // Sun angle: 06:00 sunrise (0), 12:00 zenith (PI/2), 18:00 sunset (PI)
    const angle = ((this.hour - 6) / 12) * Math.PI;
    const elevation = Math.sin(angle); // -1..1
    const azimuth = Math.cos(angle);
    const isNight = elevation < -0.08;
    const lightsNeeded = Math.max(0, Math.min(1, (-elevation + 0.14) / 0.35));

    // Sky color interpolation across Sunrise / Day / Sunset / Blue Hour / Night
    let sky;
    let topColor;
    if (elevation > 0.25) {
      sky = lerpColor(0x9bcff0, 0xb8dcf5, Math.min(1, (elevation - 0.25) / 0.6));
      topColor = lerpColor(0x4c8dd4, 0x2c6eb8, Math.min(1, (elevation - 0.25) / 0.6));
    } else if (elevation > 0.0) {
      sky = lerpColor(0xf4a064, 0x9bcff0, elevation / 0.25);
      topColor = lerpColor(0x3a4e82, 0x4c8dd4, elevation / 0.25);
    } else if (elevation > -0.25) {
      sky = lerpColor(0x16294a, 0xf4a064, (elevation + 0.25) / 0.25);
      topColor = lerpColor(0x091326, 0x3a4e82, (elevation + 0.25) / 0.25);
    } else {
      sky = new THREE.Color(0x0b1526);
      topColor = new THREE.Color(0x040914);
    }

    // Dim sky slightly when cloudy/rainy
    if (cloudDim < 0.99) {
      sky.lerp(new THREE.Color(0x5f6e7c), (1 - cloudDim) * 0.65);
      topColor.lerp(new THREE.Color(0x3d4854), (1 - cloudDim) * 0.7);
    }

    this.scene.background.copy(sky);

    const sunIntens = Math.max(0, elevation) * 1.9 * cloudDim;
    const moonIntens = Math.max(0, -elevation) * 0.35;
    this.sun.intensity = isNight ? moonIntens : Math.max(0.2, sunIntens);
    this.sun.color.copy(
      isNight
        ? new THREE.Color(0x9bbdff)
        : elevation < 0.22
          ? new THREE.Color(0xffab66)
          : new THREE.Color(0xfff5dc)
    );

    this.ambient.intensity = 0.26 + Math.max(0, elevation) * 0.36;
    this.hemi.intensity = 0.24 + Math.max(0, elevation) * 0.52;
    this.hemi.color.copy(sky);

    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;
    const dirY = Math.max(14, (isNight ? -elevation : elevation) * 150);
    const dirX = (isNight ? -azimuth : azimuth) * 120;
    this.sun.position.set(px + dirX, dirY, pz - 70);
    this.sun.target.position.set(px, 0, pz);
    this.sun.target.updateMatrixWorld()