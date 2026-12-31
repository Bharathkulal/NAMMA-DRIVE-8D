import * as THREE from 'three';

export const WEATHER_PRESETS = ['clear', 'cloudy', 'rain', 'fog', 'wind'];

/**
 * 4th Dimension — Dynamic Weather System (Clear, Cloudy, Rain, Fog, Wind).
 * Controls GPU-friendly rain particle streaks, fog visibility, road wetness, grip factor, and wind sway.
 */
export class WeatherSystem {
  constructor(scene) {
    this.scene = scene;
    this.preset = 'clear';
    this.intensity = 0.65;
    this.autoMode = false;
    this.autoTimer = 55;
    this.thunderTimer = 9;
    this.lightningFlash = 0;

    this.scene.fog = new THREE.FogExp2(0x9bcff0, 0.0009);

    // Pooled rain streaks (Lines)
    this.rainCount = 900;
    this.rainGeo = new THREE.BufferGeometry();
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.randomizeDrop(i, 0, 0);
    }
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcfe8ff,
      transparent: true,
      opacity: 0.0,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  randomizeDrop(i, cx, cz) {
    const x = cx + (Math.random() - 0.5) * 90;
    const y = Math.random() * 42;
    const z = cz + (Math.random() - 0.5) * 90;
    const b = i * 6;
    this.rainPositions[b] = x;
    this.rainPositions[b + 1] = y;
    this.rainPositions[b + 2] = z;
    this.rainPositions[b + 3] = x;
    this.rainPositions[b + 4] = y - 1.5;
    this.rainPositions[b + 5] = z;
  }

  setWeather(preset, intensity = this.intensity) {
    if (WEATHER_PRESETS.includes(preset)) this.preset = preset;
    this.intensity = Math.max(0.1, Math.min(1, intensity));
  }

  update(dt, playerPos, skyColor) {
    if (this.autoMode) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.autoTimer = 45 + Math.random() * 35;
        this.preset = WEATHER_PRESETS[Math.floor(Math.random() * WEATHER_PRESETS.length)];
      }
    }

    const p = this.preset;
    const k = this.intensity;

    const rainAmount = p === 'rain' ? k : 0;
    const windStrength = p === 'wind' ? k : p === 'rain' ? k * 0.65 : 0.14;
    const wetness = p === 'rain' ? k : p === 'cloudy' ? 0.15 : 0;
    const cloudDim = p === 'rain' ? 1 - 0.48 * k : p === 'cloudy' ? 1 - 0.34 * k : p === 'fog' ? 1 - 0.25 * k : 1.0;
    const wetGripFactor = p === 'rain' ? 1 - 0.34 * k : 1.0;

    // Soft warm coastal atmospheric haze (matches sunlit background fade of Image 2!)
    let targetFog = 0.00175;
    if (p === 'fog') targetFog = 0.0045 + k * 0.009;
    else if (p === 'rain') targetFog = 0.0022 + k * 0.0032;
    else if (p === 'cloudy') targetFog = 0.002 + k * 0.001;

    this.scene.fog.density += (targetFog - this.scene.fog.density) * Math.min(1, dt * 2.5);
    if (skyColor) this.scene.fog.color.copy(skyColor);

    // Rain particle update
    this.rainMat.opacity = rainAmount * 0.62;
    if (rainAmount > 0.02 && playerPos) {
      this.rainLines.visible = true;
      const windX = windStrength * 6.5 * dt;
      const dropSpeed = (34 + k * 14) * dt;
      for (let i = 0; i < this.rainCount; i++) {
        const b = i * 6;
        this.rainPositions[b] += windX;
        this.rainPositions[b + 1] -= dropSpeed;
        this.rainPositions[b + 3] = this.rainPositions[b] - windStrength * 0.3;
        this.rainPositions[b + 4] = this.rainPositions[b + 1] - 1.5;
        this.rainPositions[b + 5] = this.rainPositions[b + 2];

        if (this.rainPositions[b + 1] < 0) {
          this.randomizeDrop(i, playerPos.x, playerPos.z);
          this.rainPositions[b + 1] = 36 + Math.random() * 10;
          this.rainPositions[b + 4] = this.rainPositions[b + 1] - 1.5;
        }
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    let thunderTriggered = false;
    if (p === 'rain' && k >= 0.6) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 8 + Math.random() * 14;
        this.lightningFlash = 1.0;
        thunderTriggered = true;
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);

    return {
      preset: p,
      rainAmount,
      windStrength,
      wetness,
      cloudDim,
      wetGripFactor,
      lightningFlash: this.lightningFlash,
      thunderTriggered,
    };
  }

  dispose() {
    this.scene.remove(this.rainLines);
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
