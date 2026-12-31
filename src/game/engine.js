import * as THREE from 'three';
import { createPlayerCar } from './car.js';
import { CarPhysics } from './physics.js';
import { DriveAudio } from './audio.js';
import { RoadNetwork } from '../world/roadNetwork.js';
import { CoastalEnvironment } from '../world/environment.js';
import { TownBuilder } from '../world/buildings.js';
import { AmbientTraffic } from '../world/traffic.js';
import { loadLocationMap, parseGeoJSONMap } from '../gis/mapLoader.js';
import { LOCATIONS, DEFAULT_LOCATION_ID } from '../data/locations.js';

const STORAGE_KEYS = {
  MOOD: 'namma_drive_mood',
  SOUND: 'namma_drive_sound',
  DISTANCE: 'namma_drive_odometer_m',
  DISCOVERED: 'namma_drive_discovered',
};

export const CAMERA_MODES = ['chase', 'high', 'hood'];
export const LIGHTING_MOODS = ['day', 'sunset', 'evening'];

export function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export class NammaDriveEngine {
  constructor(container, ui) {
    this.container = container;
    this.ui = ui;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.25,
      1100
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.audio = new DriveAudio();
    this.audio.enabled = localStorage.getItem(STORAGE_KEYS.SOUND) !== 'false';

    this.mood = localStorage.getItem(STORAGE_KEYS.MOOD) || 'day';
    this.cameraMode = 'chase';
    this.mode = 'menu'; // 'menu' | 'playing'
    this.savedOdometer = Number(localStorage.getItem(STORAGE_KEYS.DISTANCE)) || 0;
    this.discoveredPOIs = new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOVERED) || '[]'));

    this.input = { forward: false, backward: false, left: false, right: false, handbrake: false };
    this.physics = new CarPhysics();
    this.car = createPlayerCar();
    this.scene.add(this.car.group);

    this.mapData = null;
    this.roadNetwork = null;
    this.environment = null;
    this.townBuilder = null;
    this.traffic = null;
    this.currentLocationId = DEFAULT_LOCATION_ID;
    this.allColliders = [];
    this.lastToastPoiId = null;

    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 0;

    this.onResize = () => this.handleResize();
    window.addEventListener('resize', this.onResize);

    this.ui.setSoundIcon(this.audio.enabled);
    this.ui.setMoodLabel(this.mood);
    this.ui.setCameraLabel(this.cameraMode);

    this.loadPresetLocation(DEFAULT_LOCATION_ID);
    this.loop(this.lastTime);
  }

  handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  clearWorld() {
    if (this.traffic) {
      this.traffic.dispose();
      this.traffic = null;
    }
    if (this.townBuilder) {
      this.townBuilder.dispose();
      this.townBuilder = null;
    }
    if (this.environment) {
      this.environment.dispose();
      this.environment = null;
    }
    if (this.roadNetwork) {
      this.roadNetwork.dispose();
      this.roadNetwork = null;
    }
    this.allColliders = [];
  }

  applyMapData(mapData) {
    this.clearWorld();
    this.mapData = mapData;

    this.roadNetwork = new RoadNetwork(mapData, this.scene);
    this.environment = new CoastalEnvironment(mapData, this.roadNetwork, this.scene);
    this.townBuilder = new TownBuilder(mapData, this.roadNetwork, this.scene);
    this.traffic = new AmbientTraffic(this.roadNetwork, this.scene);

    this.physics.reset(mapData.spawn);
    this.syncCarTransform();

    this.setMood(this.mood, false);
    this.ui.onMapLoaded(mapData, this.discoveredPOIs);
  }

  async loadPresetLocation(locationId) {
    const cfg = LOCATIONS.find((l) => l.id === locationId) || LOCATIONS[0];
    this.currentLocationId = cfg.id;
    this.ui.setLoading(true, `Loading ${cfg.name}...`);
    try {
      const mapData = await loadLocationMap(cfg);
      this.applyMapData(mapData);
    } catch (err) {
      console.error('Failed to load map:', err);
      this.ui.showToast('Could not load map file.');
    } finally {
      this.ui.setLoading(false);
    }
  }

  async importGeoJSONFile(file) {
    this.ui.setLoading(true, `Importing ${file.name}...`);
    try {
      const text = await file.text();
      const geojson = JSON.parse(text);
      if (!geojson || geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
        throw new Error('File must be a valid GeoJSON FeatureCollection.');
      }
      const mapData = parseGeoJSONMap(geojson, {
        id: `custom_${Date.now()}`,
        name: geojson.metadata?.name || file.name.replace(/\.(geo)?json$/i, ''),
        isCustom: true,
      });
      this.applyMapData(mapData);
      this.startDriving();
      this.ui.showToast(`Loaded ${mapData.roads.length} roads from ${file.name}`);
    } catch (err) {
      this.ui.showToast(`Import failed: ${err.message}`);
    } finally {
      this.ui.setLoading(false);
    }
  }

  startDriving() {
    this.audio.unlock();
    this.mode = 'playing';
    this.ui.showScreen('playing');
  }

  openMenu() {
    this.mode = 'menu';
    this.clearInputs();
    this.ui.showScreen('menu');
  }

  resetCarToSpawn() {
    if (!this.mapData) return;
    this.physics.reset(this.mapData.spawn);
    this.syncCarTransform();
    this.ui.showToast('Car reset to town road');
  }

  clearInputs() {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.handbrake = false;
  }

  cycleCamera() {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.ui.setCameraLabel(this.cameraMode);
  }

  cycleMood() {
    const idx = LIGHTING_MOODS.indexOf(this.mood);
    this.setMood(LIGHTING_MOODS[(idx + 1) % LIGHTING_MOODS.length], true);
  }

  setMood(mood, persist = true) {
    this.mood = mood;
    if (persist) localStorage.setItem(STORAGE_KEYS.MOOD, mood);
    const isEvening = mood === 'evening';
    if (this.environment) this.environment.setMood(mood);
    if (this.roadNetwork) this.roadNetwork.setNightMode(isEvening);
    this.car.setNightLights(isEvening);
    this.ui.setMoodLabel(mood);
  }

  toggleSound() {
    this.audio.enabled = !this.audio.enabled;
    localStorage.setItem(STORAGE_KEYS.SOUND, String(this.audio.enabled));
    this.ui.setSoundIcon(this.audio.enabled);
    if (this.audio.enabled) this.audio.unlock();
  }

  honk() {
    this.audio.playHorn();
  }

  syncCarTransform() {
    this.car.group.position.set(this.physics.x, this.physics.bounceY, this.physics.z);
    this.car.group.rotation.y = this.physics.heading;
    this.car.bodyGroup.rotation.x = this.physics.pitch;
    this.car.bodyGroup.rotation.z = this.physics.roll;
    this.car.brakeLightMat.emissiveIntensity =
      this.input.backward || this.input.handbrake ? 3.2 : this.mood === 'evening' ? 1.5 : 0.7;

    for (const w of this.car.wheelMeshes) {
      w.rotation.x = this.physics.wheelSpin;
    }
    for (const pivot of this.car.frontPivots) {
      pivot.rotation.y = this.physics.steerAngle;
    }
  }

  checkNearbyPOIs() {
    if (!this.townBuilder) return;
    let nearest = null;
    let bestD = 24;
    for (const poi of this.townBuilder.poiMarkers) {
      const d = Math.hypot(this.physics.x - poi.x, this.physics.z - poi.z);
      if (d < bestD) {
        bestD = d;
        nearest = poi;
      }
    }

    if (nearest) {
      if (!this.discoveredPOIs.has(nearest.id)) {
        this.discoveredPOIs.add(nearest.id);
        localStorage.setItem(STORAGE_KEYS.DISCOVERED, JSON.stringify([...this.discoveredPOIs]));
        this.ui.showToast(`Discovered: ${nearest.name}`);
      }
      if (this.lastToastPoiId !== nearest.id) {
        this.lastToastPoiId = nearest.id;
      }
      this.ui.setNearbyPOI(nearest);
    } else {
      this.lastToastPoiId = null;
      this.ui.setNearbyPOI(null);
    }
  }

  updateCamera(dt) {
    const px = this.physics.x;
    const pz = this.physics.z;
    const h = this.physics.heading;

    if (this.mode === 'menu') {
      // Gentle sweeping aerial showcase around the loaded hometown junction
      const a = this.elapsed * 0.16;
      const desired = new THREE.Vector3(
        px + Math.sin(a) * 18,
        8.2 + Math.sin(this.elapsed * 0.35) * 1.2,
        pz + Math.cos(a) * 18
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 2.5));
      this.camera.lookAt(px, 1.4, pz);
      return;
    }

    if (this.cameraMode === 'hood') {
      const camX = px + Math.sin(h) * 0.9;
      const camZ = pz + Math.cos(h) * 0.9;
      this.camera.position.set(camX, 1.55 + this.physics.bounceY * 0.7, camZ);
      this.camera.lookAt(px + Math.sin(h) * 26, 1.35, pz + Math.cos(h) * 26);
      return;
    }

    const backDist = this.cameraMode === 'high' ? 14.5 : 8.8;
    const camHeight = this.cameraMode === 'high' ? 8.6 : 4.2;

    const desiredPos = new THREE.Vector3(
      px - Math.sin(h) * backDist,
      camHeight + this.physics.bounceY * 0.35,
      pz - Math.cos(h) * backDist
    );
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 7.5));
    const lookTarget = new THREE.Vector3(px + Math.sin(h) * 7.5, 1.5, pz + Math.cos(h) * 7.5);
    this.camera.lookAt(lookTarget);
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.traffic) this.traffic.update(dt);

    if (this.mode === 'playing' && this.mapData) {
      // Combine static + dynamic colliders without reallocating unnecessarily
      const staticCol = this.townBuilder ? this.townBuilder.colliders : [];
      const treeCol = this.environment ? this.environment.treeColliders : [];
      const trafficCol = this.traffic ? this.traffic.colliders : [];
      const merged = staticCol.concat(treeCol, trafficCol);

      this.physics.update(dt, this.input, this.roadNetwork, merged, this.mapData.bounds);
      this.syncCarTransform();

      if (this.physics.hitBreaker) this.audio.playBump(0.55);
      if (this.physics.collided) this.audio.playBump(0.95);

      this.checkNearbyPOIs();
      this.audio.updateEngine(Math.abs(this.physics.speed) / 24, true);

      const currentOdo = this.savedOdometer + this.physics.totalDistance;
      if (Math.floor(this.elapsed) % 3 === 0) {
        localStorage.setItem(STORAGE_KEYS.DISTANCE, String(Math.round(currentOdo)));
      }

      const geo = this.mapData.projection.toGeo(this.physics.x, this.physics.z);
      this.ui.updateHUD({
        speedKmh: this.physics.getSpeedKmh(),
        onRoad: this.physics.onRoad,
        distanceM: this.physics.totalDistance,
        discoveredCount: this.discoveredPOIs.size,
        totalPOIs: this.townBuilder ? this.townBuilder.poiMarkers.length : 0,
        lat: geo.lat,
        lon: geo.lon,
        playerX: this.physics.x,
        playerZ: this.physics.z,
        heading: this.physics.heading,
      });
    } else {
      this.audio.updateEngine(0, false);
    }

    if (this.environment) {
      this.environment.update(dt, this.car.group.position);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.clearWorld();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
