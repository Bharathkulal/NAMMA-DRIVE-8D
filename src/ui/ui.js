import { LOCATIONS } from '../data/locations.js';
import { MinimapRenderer } from './minimap.js';

export class UIManager {
  constructor() {
    this.el = {
      menuScreen: document.getElementById('menu-screen'),
      hudScreen: document.getElementById('hud-screen'),
      loadingOverlay: document.getElementById('loading-overlay'),
      loadingText: document.getElementById('loading-text'),
      webglError: document.getElementById('webgl-error'),
      toast: document.getElementById('toast'),

      locationList: document.getElementById('location-list'),
      btnStartDrive: document.getElementById('btn-start-drive'),
      btnImportFile: document.getElementById('btn-import-file'),
      inputGeoJSON: document.getElementById('geojson-file-input'),

      hudTownName: document.getElementById('hud-town-name'),
      hudSourceBadge: document.getElementById('hud-source-badge'),
      hudAttribution: document.getElementById('hud-attribution'),
      hudSpeed: document.getElementById('hud-speed'),
      hudSurface: document.getElementById('hud-surface'),
      hudOdo: document.getElementById('hud-odo'),
      hudCoords: document.getElementById('hud-coords'),
      hudPoiCount: document.getElementById('hud-poi-count'),
      nearbyCard: document.getElementById('nearby-poi-card'),
      nearbyName: document.getElementById('nearby-poi-name'),
      nearbyKn: document.getElementById('nearby-poi-kn'),
      nearbyCat: document.getElementById('nearby-poi-cat'),

      btnMenu: document.getElementById('btn-open-menu'),
      btnReset: document.getElementById('btn-reset-car'),
      btnCamera: document.getElementById('btn-camera'),
      btnMood: document.getElementById('btn-mood'),
      btnHorn: document.getElementById('btn-horn'),
      btnSound: document.getElementById('btn-sound'),
      iconSoundOn: document.getElementById('icon-sound-on'),
      iconSoundOff: document.getElementById('icon-sound-off'),

      touchLeft: document.getElementById('touch-left'),
      touchRight: document.getElementById('touch-right'),
      touchGas: document.getElementById('touch-gas'),
      touchBrake: document.getElementById('touch-brake'),
      touchHandbrake: document.getElementById('touch-handbrake'),
    };

    this.minimap = new MinimapRenderer(document.getElementById('minimap-canvas'));
    this.toastTimer = null;
    this.selectedLocationId = LOCATIONS[0].id;
    this.renderLocationCards();
  }

  renderLocationCards() {
    if (!this.el.locationList) return;
    this.el.locationList.innerHTML = '';
    for (const loc of LOCATIONS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `loc-card ${loc.id === this.selectedLocationId ? 'is-selected' : ''}`;
      card.dataset.locId = loc.id;
      const badge =
        loc.status === 'fictional'
          ? '<span class="loc-badge badge-demo">Fictional Demo</span>'
          : loc.status === 'template'
            ? '<span class="loc-badge badge-template">Preset</span>'
            : '<span class="loc-badge badge-osm">OpenStreetMap</span>';
      card.innerHTML = `
        <div class="loc-top">
          <strong>${loc.name}</strong>
          ${badge}
        </div>
        <span class="loc-sub">${loc.subtitle}</span>
      `;
      this.el.locationList.appendChild(card);
    }
  }

  bindEngine(engine) {
    // Location selector clicks
    this.el.locationList.addEventListener('click', (e) => {
      const card = e.target.closest('.loc-card');
      if (!card) return;
      const id = card.dataset.locId;
      this.selectedLocationId = id;
      for (const c of this.el.locationList.querySelectorAll('.loc-card')) {
        c.classList.toggle('is-selected', c.dataset.locId === id);
      }
      engine.loadPresetLocation(id);
    });

    this.el.btnStartDrive.addEventListener('click', () => engine.startDriving());
    this.el.btnMenu.addEventListener('click', () => engine.openMenu());
    this.el.btnReset.addEventListener('click', () => engine.resetCarToSpawn());
    this.el.btnCamera.addEventListener('click', () => engine.cycleCamera());
    this.el.btnMood.addEventListener('click', () => engine.cycleMood());
    this.el.btnHorn.addEventListener('click', () => engine.honk());
    this.el.btnSound.addEventListener('click', () => engine.toggleSound());

    // Local GeoJSON import
    this.el.btnImportFile.addEventListener('click', () => this.el.inputGeoJSON.click());
    this.el.inputGeoJSON.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) engine.importGeoJSONFile(file);
      e.target.value = '';
    });

    // Desktop keyboard controls
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          engine.input.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          engine.input.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          engine.input.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.input.right = true;
          break;
        case 'Space':
          engine.input.handbrake = true;
          break;
        case 'KeyC':
          engine.cycleCamera();
          break;
        case 'KeyH':
          engine.honk();
          break;
        case 'KeyR':
          engine.resetCarToSpawn();
          break;
        case 'KeyL':
          engine.cycleMood();
          break;
        case 'Escape':
          if (engine.mode === 'playing') engine.openMenu();
          break;
        default:
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          engine.input.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          engine.input.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          engine.input.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.input.right = false;
          break;
        case 'Space':
          engine.input.handbrake = false;
          break;
        default:
          break;
      }
    });

    // Mobile touch hold controls
    const bindHold = (btn, key) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('is-pressed');
        engine.input[key] = true;
      });
      const up = () => {
        btn.classList.remove('is-pressed');
        engine.input[key] = false;
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    };

    bindHold(this.el.touchLeft, 'left');
    bindHold(this.el.touchRight, 'right');
    bindHold(this.el.touchGas, 'forward');
    bindHold(this.el.touchBrake, 'backward');
    bindHold(this.el.touchHandbrake, 'handbrake');
  }

  onMapLoaded(mapData, discoveredIds) {
    this.el.hudTownName.textContent = mapData.meta.name;
    this.el.hudSourceBadge.textContent = mapData.meta.isFictional ? 'FICTIONAL DEMO' : mapData.meta.source;
    this.el.hudSourceBadge.classList.toggle('badge-demo', mapData.meta.isFictional);
    this.el.hudSourceBadge.classList.toggle('badge-osm', !mapData.meta.isFictional);
    this.el.hudAttribution.textContent = mapData.meta.attribution;
    this.minimap.setMap(mapData, discoveredIds);
  }

  showScreen(mode) {
    this.el.menuScreen.classList.toggle('hidden', mode !== 'menu');
    this.el.hudScreen.classList.toggle('hidden', mode !== 'playing');
  }

  setLoading(active, text = 'Loading map...') {
    this.el.loadingText.textContent = text;
    this.el.loadingOverlay.classList.toggle('hidden', !active);
  }

  setSoundIcon(enabled) {
    this.el.iconSoundOn.classList.toggle('hidden', !enabled);
    this.el.iconSoundOff.classList.toggle('hidden', enabled);
  }

  setMoodLabel(mood) {
    const labels = { day: 'DAY', sunset: 'SUNSET', evening: 'DUSK' };
    this.el.btnMood.textContent = labels[mood] || 'DAY';
  }

  setCameraLabel(mode) {
    const labels = { chase: 'CHASE', high: 'HIGH', hood: 'HOOD' };
    this.el.btnCamera.textContent = labels[mode] || 'CAM';
  }

  setNearbyPOI(poi) {
    if (!poi) {
      this.el.nearbyCard.classList.add('hidden');
      return;
    }
    this.el.nearbyCard.classList.remove('hidden');
    this.el.nearbyName.textContent = poi.name;
    this.el.nearbyKn.textContent = poi.nameKn || '';
    this.el.nearbyCat.textContent = `${poi.category.replace(/_/g, ' ').toUpperCase()}${poi.isFictional ? ' · DEMO' : ''}`;
  }

  updateHUD({ speedKmh, onRoad, distanceM, discoveredCount, totalPOIs, lat, lon, playerX, playerZ, heading }) {
    this.el.hudSpeed.textContent = String(speedKmh);
    this.el.hudSurface.textContent = onRoad ? 'TAR ROAD' : 'OFF-ROAD';
    this.el.hudSurface.classList.toggle('is-offroad', !onRoad);
    this.el.hudOdo.textContent = distanceM >= 1000 ? `${(distanceM / 1000).toFixed(2)} km` : `${Math.floor(distanceM)} m`;
    this.el.hudCoords.textContent = `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E`;
    this.el.hudPoiCount.textContent = `${discoveredCount} / ${totalPOIs}`;
    this.minimap.render(playerX, playerZ, heading);
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('is-visible'), 2400);
  }

  showWebGLError(msg) {
    this.el.webglError.classList.remove('hidden');
    const p = this.el.webglError.querySelector('p');
    if (p && msg) p.textContent = msg;
  }
}
