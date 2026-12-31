import * as THREE from 'three';
import { loadProcessedVillageMap } from '../map/MapLoader.js';
import { RoadGraph } from '../map/RoadGraph.js';
import { RoadGenerator } from '../map/RoadGenerator.js';
import { TerrainGenerator } from '../map/TerrainGenerator.js';
import { BuildingGenerator } from '../map/BuildingGenerator.js';
import { ShopGenerator } from '../map/ShopGenerator.js';
import { Car } from '../vehicle/Car.js';
import { CarPhysics } from '../vehicle/CarPhysics.js';
import { VehicleAudio } from '../vehicle/VehicleAudio.js';
import { DayNightSystem } from '../environment/DayNightSystem.js';
import { WeatherSystem } from '../environment/WeatherSystem.js';
import { VegetationSystem } from '../environment/VegetationSystem.js';
import { CameraController } from '../camera/CameraController.js';
import { TrafficSystem } from '../traffic/TrafficSystem.js';
import { DebugOverlay } from '../utils/DebugOverlay.js';
import { CAR_COLORS, loadSettings, saveSettings, resetSettings } from '../utils/settings.js';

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

const FIXED_DT = 1 / 60;

export class NammaDrive4DGame {
  constructor(container, ui) {
    this.container = container;
    this.ui = ui;
    this.settings = loadSettings();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.25,
      1800
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.container.appendChild(this.renderer.domElement);
    this.debugOverlay = new DebugOverlay(this.scene);

    this.audio = new VehicleAudio();
    this.audio.setVolume(this.settings.soundVolume, this.settings.muted);

    this.dayNight = new DayNightSystem(this.scene, this.settings.timeHour);
    this.dayNight.speedHoursPerMin = this.settings.timeSpeed;
    this.dayNight.paused = this.settings.timePaused;

    this.weather = new WeatherSystem(this.scene);
    this.weather.setWeather(this.settings.weather, this.settings.weatherIntensity);
    this.weather.autoMode = this.settings.autoWeather;

    const colorObj = CAR_COLORS.find((c) => c.id === this.settings.carColor) || CAR_COLORS[0];
    this.car = new Car(colorObj.hex);
    this.scene.add(this.car.group);

    this.physics = new CarPhysics();
    this.cameraCtrl = new CameraController(this.camera, this.renderer.domElement);
    this.cameraCtrl.sensitivity = this.settings.mouseSensitivity;

    this.input = { forward: false, backward: false, left: false, right: false, handbrake: false };
    this.manualHeadlights = null; // null = auto based on time/weather
    this.appState = 'loading'; // loading | menu | playing | paused | garage | map
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.fpsSamples = 0;
    this.fpsTimer = 0;
    this.currentFps = 60;
    this.hazardBlinkTime = 0;

    this.mapData = null;
    this.roadGraph = null;
    this.roadGen = null;
    this.terrainGen = null;
    this.buildingGen = null;
    this.shopGen = null;
    this.vegetation = null;
    this.traffic = null;

    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.onResize = () => this.handleResize();
    window.addEventListener('resize', this.onResize);
  }

  async init() {
    this.ui.showLoading(true);
    try {
      this.mapData = await loadProcessedVillageMap((p, msg) => this.ui.setLoadingProgress(p, msg));

      this.ui.setLoadingProgress(0.7, 'Building road network & junctions...');
      this.roadGraph = new RoadGraph(this.mapData.roads);
      this.terrainGen = new TerrainGenerator(this.mapData.terrain, this.scene);
      this.roadGen = new RoadGenerator(this.mapData.roads, this.roadGraph, this.scene, this.mapData.places);

      this.ui.setLoadingProgress(0.82, 'Generating buildings & village shops...');
      this.buildingGen = new BuildingGenerator(this.mapData.buildings, this.roadGraph, this.scene, this.mapData.places);
      this.shopGen = new ShopGenerator(this.mapData.shops, this.mapData.amenities, this.roadGraph, this.scene, this.mapData.places);

      this.ui.setLoadingProgress(0.9, 'Preparing vegetation & traffic...');
      const vegMult =
        this.settings.graphicsQuality === 'low'
          ? 0.4
          : this.settings.graphicsQuality === 'high'
            ? 1.35
            : this.settings.graphicsQuality === 'ultra'
              ? 1.75
              : 1.0;
      this.vegetation = new VegetationSystem(this.roadGraph, this.buildingGen.colliders, this.scene, vegMult, this.mapData.places);
      this.traffic = new TrafficSystem(this.roadGraph, this.scene, this.settings.trafficDensity);

      this.ui.setLoadingProgress(0.96, 'Preparing vehicle on mapped road...');
      const spawn = this.roadGraph.findSafeSpawnPoint(0, 0);
      this.spawnInfo = spawn;
      this.physics.reset(spawn);
      this.cameraCtrl.snapTo(this.physics);
      this.debugOverlay.build(this.mapData, this.roadGraph, spawn);
      this.ui.onMapReady(this.mapData, this.settings);

      this.ui.setLoadingProgress(1.0, 'Ready to drive.');
      this.appState = 'menu';
      this.ui.showLoading(false);
      this.ui.setAppState('menu');

      this.lastTime = performance.now();
      this.loop(this.lastTime);
    } catch (err) {
      console.error('NAMMA DRIVE 4D init failed:', err);
      this.ui.showLoadingError(err.message);
    }
  }

  applyGraphicsQuality(q) {
    this.settings.graphicsQuality = q;
    const isLow = q === 'low' || this.settings.performanceMode;
    const pr =
      isLow
        ? 1
        : q === 'medium'
          ? Math.min(1.5, window.devicePixelRatio || 1)
          : q === 'high'
            ? Math.min(2, window.devicePixelRatio || 1)
            : Math.min(2.25, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !isLow;
    if (this.dayNight) {
      this.dayNight.sun.castShadow = !isLow;
      const sz = q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024;
      this.dayNight.sun.shadow.mapSize.set(sz, sz);
    }
    saveSettings(this.settings);
  }

  updateSetting(key, value) {
    this.settings[key] = value;
    if (key === 'carColor') {
      const c = CAR_COLORS.find((x) => x.id === value);
      if (c) this.car.setColor(c.hex);
    } else if (key === 'graphicsQuality' || key === 'performanceMode') {
      this.applyGraphicsQuality(this.settings.graphicsQuality);
    } else if (key === 'soundVolume' || key === 'muted') {
      this.audio.setVolume(this.settings.soundVolume, this.settings.muted);
    } else if (key === 'mouseSensitivity') {
      this.cameraCtrl.sensitivity = value;
    } else if (key === 'trafficDensity' && this.traffic) {
      this.traffic.setDensity(value);
    } else if (key === 'timeHour') {
      this.dayNight.setHour(value);
    } else if (key === 'timeSpeed') {
      this.dayNight.speedHoursPerMin = value;
    } else if (key === 'timePaused') {
      this.dayNight.paused = value;
    } else if (key === 'weather' || key === 'weatherIntensity') {
      this.weather.setWeather(this.settings.weather, this.settings.weatherIntensity);
    } else if (key === 'autoWeather') {
      this.weather.autoMode = value;
    } else if (key === 'showMinimap') {
      this.ui.setMinimapVisible(value);
    }
    saveSettings(this.settings);
  }

  resetAllSettings() {
    this.settings = resetSettings();
    this.updateSetting('carColor', this.settings.carColor);
    this.updateSetting('graphicsQuality', this.settings.graphicsQuality);
    this.updateSetting('soundVolume', this.settings.soundVolume);
    this.updateSetting('trafficDensity', this.settings.trafficDensity);
    this.updateSetting('weather', this.settings.weather);
    this.updateSetting('timeHour', this.settings.timeHour);
    this.ui.syncSettingsControls(this.settings);
  }

  setState(next) {
    this.audio.unlock();
    this.audio.playClick();
    this.appState = next;
    if (next === 'playing') {
      this.cameraCtrl.snapTo(this.physics);
    } else {
      this.input.forward = this.input.backward = this.input.left = this.input.right = this.input.handbrake = false;
    }
    this.ui.setAppState(next);
  }

  togglePause() {
    if (this.appState === 'playing') this.setState('paused');
    else if (this.appState === 'paused') this.setState('playing');
  }

  resetCar() {
    if (!this.roadGraph) return;
    const nearest = this.roadGraph.findNearestDriveableRoad(this.physics.x, this.physics.z);
    this.physics.reset(nearest);
    this.cameraCtrl.snapTo(this.physics);
    this.audio.playClick();
  }

  fastTravelToPlace(place) {
    if (!this.roadGraph || !place) return;
    const road = this.roadGraph.findNearestDriveableRoad(place.x, place.z);
    this.physics.reset(road);
    this.cameraCtrl.snapTo(this.physics);
    this.setState('playing');
  }

  toggleDebugOverlay() {
    if (this.debugOverlay) this.debugOverlay.toggle();
  }

  toggleTopDownCamera() {
    this.cameraCtrl.toggleTopDown();
    this.audio.playClick();
  }

  toggleHeadlights() {
    this.manualHeadlights = this.manualHeadlights === null ? true : !this.manualHeadlights;
    this.audio.playClick();
  }

  cycleCamera() {
    this.cameraCtrl.cycleMode();
    this.audio.playClick();
  }

  handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.hazardBlinkTime += dt;

    // FPS measurement
    this.fpsSamples++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    // 4D Time & Weather run smoothly in real time
    const wState = this.weather.update(dt, this.car.group.position, this.scene.background);
    const tState = this.dayNight.update(dt, this.car.group.position, wState.cloudDim);
    this.scene.fog.color.copy(tState.skyColor);

    if (this.roadGen) {
      this.roadGen.setWetness(wState.wetness);
      this.roadGen.setStreetlightsOn(tState.lightsNeeded);
    }
    if (this.vegetation) {
      this.vegetation.setWindStrength(wState.windStrength);
      this.vegetation.update(dt);
    }

    // Fixed-timestep physics when driving
    if (this.appState === 'playing' && this.roadGraph) {
      if (this.traffic) this.traffic.update(dt, this.car.group.position);

      const staticCols = [
        ...(this.buildingGen ? this.buildingGen.colliders : []),
        ...(this.shopGen ? this.shopGen.colliders : []),
        ...(this.vegetation ? this.vegetation.colliders : []),
        ...(this.traffic ? this.traffic.colliders : []),
      ];

      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.physics.step(FIXED_DT, this.input, this.roadGraph, staticCols, this.mapData.bounds, wState.wetGripFactor);
        if (this.physics.collided) this.audio.playCollision();
        this.accumulator -= FIXED_DT;
      }
    }

    const headlightsOn =
      this.manualHeadlights !== null ? this.manualHeadlights : tState.lightsNeeded > 0.25 || wState.preset === 'fog' || wState.preset === 'rain';

    this.car.updateVisuals({
      x: this.physics.x,
      y: this.physics.bounceY,
      z: this.physics.z,
      heading: this.physics.heading,
      pitch: this.physics.pitch,
      roll: this.physics.roll,
      steerAngle: this.physics.steerAngle,
      wheelSpin: this.physics.wheelSpin,
      braking: this.input.backward || this.input.handbrake,
      reversing: this.physics.speed < -0.25,
      headlightsOn,
      hazardBlink: false,
    });

    this.audio.update(dt, {
      speedRatio: Math.min(1, Math.abs(this.physics.speed) / 28),
      active: this.appState === 'playing',
      skidding: this.physics.skidding,
      rainIntensity: wState.rainAmount,
      windIntensity: wState.windStrength,
      isDay: tState.isDay,
    });

    this.cameraCtrl.update(dt, this.physics, this.appState);
    this.renderer.render(this.scene, this.camera);

    const geo = this.mapData ? this.mapData.converter.toGeo(this.physics.x, this.physics.z) : { lat: 0, lon: 0 };
    if (this.debugOverlay && this.debugOverlay.enabled && this.roadGraph) {
      const q = this.roadGraph.querySurface(this.physics.x, this.physics.z);
      this.debugOverlay.update({
        lat: geo.lat,
        lon: geo.lon,
        x: this.physics.x,
        z: this.physics.z,
        heading: this.physics.heading,
        surface: q.surface,
        roadType: q.seg?.type,
        nearestDist: q.dist,
        camX: this.camera.position.x,
        camY: this.camera.position.y,
        camZ: this.camera.position.z,
        roads: this.roadGen?.renderedRoadCount || 0,
        junctions: this.roadGraph.junctions.length,
        mappedBldgs: this.buildingGen?.mappedCount || 0,
        procBldgs: this.buildingGen?.proceduralCount || 0,
        mappedShops: this.shopGen?.mappedShopCount || 0,
        demoShops: this.shopGen?.demoShopCount || 0,
      });
    }
    this.ui.updateHUD({
      speedKmh: this.physics.getSpeedKmh(),
      gear: this.physics.gear,
      surface: this.physics.surface,
      timeStr: this.dayNight.getFormattedTime(),
      period: this.dayNight.getPeriodName(),
      weather: wState.preset,
      camLabel: this.cameraCtrl.getLabel(),
      fps: this.currentFps,
      lat: geo.lat,
      lon: geo.lon,
      playerX: this.physics.x,
      playerZ: this.physics.z,
      heading: this.physics.heading,
      fullMapOpen: this.appState === 'map',
    });
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.cameraCtrl.dispose();
    this.audio.dispose();
    this.dayNight.dispose();
    this.weather.dispose();
    if (this.roadGen) this.roadGen.dispose();
    if (this.terrainGen) this.terrainGen.dispose();
    if (this.buildingGen) this.buildingGen.dispose();
    if (this.shopGen) this.shopGen.dispose();
    if (this.vegetation) this.vegetation.dispose();
    if (this.traffic) this.traffic.dispose();
    if (this.debugOverlay) this.debugOverlay.dispose();
    this.renderer.dispose();
  }
}
