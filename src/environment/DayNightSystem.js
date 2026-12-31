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

    this.ambient = new THREE.AmbientLight(0xf6ecd8, 0.36);
    this.hemi = new THREE.HemisphereLight(0x9bc8eb, 0x8f6b44, 0.58);
    this.sun = new THREE.DirectionalLight(0xffebc2, 2.55);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const d = 82;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.near = 8;
    this.sun.shadow.camera.far = 290;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;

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

    // Warm sunlit coastal sky gradient (matches Image 2: soft pale-ivory horizon + gentle blue zenith!)
    let sky;
    let topColor;
    if (elevation > 0.22) {
      sky = lerpColor(0xefe2c9, 0xd8e8f2, Math.min(1, (elevation - 0.22) / 0.55));
      topColor = lerpColor(0x76a9d6, 0x4b87c6, Math.min(1, (elevation - 0.22) / 0.55));
    } else if (elevation > 0.0) {
      sky = lerpColor(0xf0b278, 0xefe2c9, elevation / 0.22);
      topColor = lerpColor(0x5272a0, 0x76a9d6, elevation / 0.22);
    } else if (elevation > -0.25) {
      sky = lerpColor(0x16294a, 0xf0b278, (elevation + 0.25) / 0.25);
      topColor = lerpColor(0x091326, 0x5272a0, (elevation + 0.25) / 0.25);
    } else {
      sky = new THREE.Color(0x0b1526);
      topColor = new THREE.Color(0x040914);
    }

    if (cloudDim < 0.99) {
      sky.lerp(new THREE.Color(0x6e7882), (1 - cloudDim) * 0.65);
      topColor.lerp(new THREE.Color(0x4a545e), (1 - cloudDim) * 0.7);
    }

    this.scene.background.copy(sky);

    // Warm golden directional sunlight with crisp trunk & frond shadow contrast!
    const sunIntens = Math.max(0, elevation) * 3.1 * cloudDim;
    const moonIntens = Math.max(0, -elevation) * 0.35;
    this.sun.intensity = isNight ? moonIntens : Math.max(0.25, sunIntens);
    this.sun.color.copy(
      isNight
        ? new THREE.Color(0x9bbdff)
        : elevation < 0.45
          ? new THREE.Color(0xffe0aa)
          : new THREE.Color(0xfff3d6)
    );

    this.ambient.intensity = 0.22 + Math.max(0, elevation) * 0.28;
    this.hemi.intensity = 0.22 + Math.max(0, elevation) * 0.46;
    this.hemi.color.copy(sky);

    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;
    // Lower sun angle across the road casts dramatic striped coconut-palm shadows right onto the asphalt!
    const dirY = Math.max(12, (isNight ? -elevation : elevation) * 115);
    const dirX = (isNight ? -azimuth : azimuth) * 135;
    this.sun.position.set(px + dirX, dirY, pz + 45);
    this.sun.target.position.set(px, 0, pz);
    this.sun.target.updateMatrixWorld();

    this.sunMesh.position.set(px + azimuth * 650, elevation * 480, pz - 450);
    this.sunMesh.visible = elevation > -0.05 && cloudDim > 0.65;

    return {
      skyColor: sky,
      topColor,
      sunDir: new THREE.Vector3(azimuth * 120, elevation * 150, -70).normalize(),
      elevation,
      isNight,
      isDay: !isNight,
      lightsNeeded,
    };
  }

  dispose() {
    this.scene.remove(this.ambient, this.hemi, this.sun, this.sunMesh);
  }
}
