import { CAR_COLORS } from '../utils/settings.js';
import { Minimap } from './Minimap.js';

export class UIController {
  constructor() {
    this.el = {
      loadingScreen: document.getElementById('loading-screen'),
      loadingMsg: document.getElementById('loading-msg'),
      loadingBar: document.getElementById('loading-bar'),
      loadingError: document.getElementById('loading-error'),
      btnRetry: document.getElementById('btn-retry'),

      mainMenu: document.getElementById('main-menu'),
      hud: document.getElementById('hud'),
      garagePanel: document.getElementById('garage-panel'),
      envPanel: document.getElementById('env-panel'),
      settingsPanel: document.getElementById('settings-panel'),
      mapPanel: document.getElementById('map-panel'),
      pausePanel: document.getElementById('pause-panel'),

      hudSpeed: document.getElementById('hud-speed'),
      hudGear: document.getElementById('hud-gear'),
      hudTime: document.getElementById('hud-time'),
      hudPeriod: document.getElementById('hud-period'),
      hudWeather: document.getElementById('hud-weather'),
      hudSurface: document.getElementById('hud-surface'),
      hudCam: document.getElementById('hud-cam'),
      hudFps: document.getElementById('hud-fps'),
      hudCoords: document.getElementById('hud-coords'),
      minimapBox: document.getElementById('minimap-box'),

      colorSwatches: document.getElementById('color-swatches'),
      villageChips: document.getElementById('village-chips'),

      timeSlider: document.getElementById('time-slider'),
      timeSpeedSlider: document.getElementById('time-speed-slider'),
      timePaused: document.getElementById('time-paused'),
      weatherSelect: document.getElementById('weather-select'),
      weatherIntensity: document.getElementById('weather-intensity'),
      autoWeather: document.getElementById('auto-weather'),

      graphicsQuality: document.getElementById('graphics-quality'),
      soundVolume: document.getElementById('sound-volume'),
      soundMuted: document.getElementById('sound-muted'),
      mouseSens: document.getElementById('mouse-sens'),
      trafficDensity: document.getElementById('traffic-density'),
      showMinimap: document.getElementById('show-minimap'),
      perfMode: document.getElementById('perf-mode'),
    };

    this.minimap = new Minimap(
      document.getElementById('minimap-canvas'),
      document.getElementById('full-map-canvas')
    );
    this.renderSwatches();
  }

  renderSwatches() {
    if (!this.el.colorSwatches) return;
    this.el.colorSwatches.innerHTML = '';
    for (const c of CAR_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.dataset.colorId = c.id;
      btn.title = c.name;
      btn.innerHTML = `<span class="swatch-dot" style="background:${c.hex}"></span><span>${c.name.split(' ')[1] || c.name}</span>`;
      this.el.colorSwatches.appendChild(btn);
    }
  }

  showLoading(show) {
    this.el.loadingScreen.classList.toggle('hidden', !show);
  }

  setLoadingProgress(pct, msg) {
    this.el.loadingBar.style.width = `${Math.round(pct * 100)}%`;
    this.el.loadingMsg.textContent = msg;
    this.el.loadingError.classList.add('hidden');
  }

  showLoadingError(msg) {
    this.el.loadingError.textContent = msg;
    this.el.loadingError.classList.remove('hidden');
    this.el.btnRetry.classList.remove('hidden');
  }

  setAppState(state) {
    this.el.mainMenu.classList.toggle('hidden', state !== 'menu');
    this.el.hud.classList.toggle('hidden', state !== 'playing');
    this.el.garagePanel.classList.toggle('hidden', state !== 'garage');
    this.el.envPanel.classList.toggle('hidden', state !== 'env');
    this.el.settingsPanel.classList.toggle('hidden', state !== 'settings');
    this.el.mapPanel.classList.toggle('hidden', state !== 'map');
    this.el.pausePanel.classList.toggle('hidden', state !== 'paused');
  }

  setMinimapVisible(vis) {
    this.minimap.visible = vis;
    this.el.minimapBox.classList.toggle('hidden', !vis);
  }

  syncSettingsControls(s) {
    this.el.timeSlider.value = String(s.timeHour);
    this.el.timeSpeedSlider.value = String(s.timeSpeed);
    this.el.timePaused.checked = Boolean(s.timePaused);
    this.el.weatherSelect.value = s.weather;
    this.el.weatherIntensity.value = String(s.weatherIntensity);
    this.el.autoWeather.checked = Boolean(s.autoWeather);
    this.el.graphicsQuality.value = s.graphicsQuality;
    this.el.soundVolume.value = String(s.soundVolume);
    this.el.soundMuted.checked = Boolean(s.muted);
    this.el.mouseSens.value = String(s.mouseSensitivity);
    this.el.trafficDensity.value = s.trafficDensity;
    this.el.showMinimap.checked = Boolean(s.showMinimap);
    this.el.perfMode.checked = Boolean(s.performanceMode);
    this.setMinimapVisible(s.showMinimap);
    for (const btn of this.el.colorSwatches.querySelectorAll('.swatch')) {
      btn.classList.toggle('is-active', btn.dataset.colorId === s.carColor);
    }
  }

  onMapReady(mapData, settings) {
    this.minimap.setMap(mapData);
    this.syncSettingsControls(settings);

    // Populate village fast-travel chips from real OSM place features!
    this.el.villageChips.innerHTML = '';
    const refPlaces = mapData.places || [];
    for (const pl of refPlaces) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `village-chip ${/gudde|bidkal|molahalli/i.test(pl.name) ? 'is-ref' : ''}`;
      btn.textContent = pl.nameKn ? `${pl.name} · ${pl.nameKn}` : pl.name;
      btn.addEventListener('click', () => {
        if (this._onFastTravel) this._onFastTravel(pl);
      });
      this.el.villageChips.appendChild(btn);
    }
  }

  bindGame(game) {
    this._onFastTravel = (pl) => game.fastTravelToPlace(pl);
    this.el.btnRetry.addEventListener('click', () => location.reload());

    // Main menu navigation
    document.getElementById('btn-start').addEventListener('click', () => game.setState('playing'));
    document.getElementById('btn-explore-map').addEventListener('click', () => game.setState('map'));
    document.getElementById('btn-garage').addEventListener('click', () => game.setState('garage'));
    document.getElementById('btn-env').addEventListener('click', () => game.setState('env'));
    document.getElementById('btn-settings').addEventListener('click', () => game.setState('settings'));

    // Back / resume buttons
    document.querySelectorAll('[data-close-panel]').forEach((b) =>
      b.addEventListener('click', () => game.setState(b.dataset.closePanel))
    );

    // HUD buttons
    document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => game.setState('playing'));
    document.getElementById('btn-pause-menu').addEventListener('click', () => game.setState('menu'));
    document.getElementById('btn-reset').addEventListener('click', () => game.resetCar());
    document.getElementById('btn-cam').addEventListener('click', () => game.cycleCamera());
    document.getElementById('btn-lights').addEventListener('click', () => game.toggleHeadlights());
    document.getElementById('btn-horn').addEventListener('click', () => game.audio.playHorn());
    document.getElementById('btn-hud-env').addEventListener('click', () => game.setState('env'));
    document.getElementById('btn-hud-map').addEventListener('click', () => game.setState('map'));
    document.getElementById('btn-zoom-in').addEventListener('click', () => this.minimap.zoomIn());
    document.getElementById('btn-zoom-out').addEventListener('click', () => this.minimap.zoomOut());
    document.getElementById('btn-north-toggle').addEventListener('click', (e) => {
      const n = this.minimap.toggleOrientation();
      e.target.textContent = n ? 'N' : 'H';
    });

    // Garage colors
    this.el.colorSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('.swatch');
      if (!btn) return;
      const id = btn.dataset.colorId;
      game.updateSetting('carColor', id);
      for (const b of this.el.colorSwatches.querySelectorAll('.swatch')) {
        b.classList.toggle('is-active', b.dataset.colorId === id);
      }
    });

    // Environment presets
    document.querySelectorAll('[data-time-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        const hr = Number(b.dataset.timePreset);
        this.el.timeSlider.value = String(hr);
        game.updateSetting('timeHour', hr);
      })
    );
    this.el.timeSlider.addEventListener('input', (e) => game.updateSetting('timeHour', Number(e.target.value)));
    this.el.timeSpeedSlider.addEventListener('input', (e) => game.updateSetting('timeSpeed', Number(e.target.value)));
    this.el.timePaused.addEventListener('change', (e) => game.updateSetting('timePaused', e.target.checked));
    this.el.weatherSelect.addEventListener('change', (e) => game.updateSetting('weather', e.target.value));
    this.el.weatherIntensity.addEventListener('input', (e) =>
      game.updateSetting('weatherIntensity', Number(e.target.value))
    );
    this.el.autoWeather.addEventListener('change', (e) => game.updateSetting('autoWeather', e.target.checked));

    // Settings controls
    this.el.graphicsQuality.addEventListener('change', (e) => game.updateSetting('graphicsQuality', e.target.value));
    this.el.soundVolume.addEventListener('input', (e) => game.updateSetting('soundVolume', Number(e.target.value)));
    this.el.soundMuted.addEventListener('change', (e) => game.updateSetting('muted', e.target.checked));
    this.el.mouseSens.addEventListener('input', (e) => game.updateSetting('mouseSensitivity', Number(e.target.value)));
    this.el.trafficDensity.addEventListener('change', (e) => game.updateSetting('trafficDensity', e.target.value));
    this.el.showMinimap.addEventListener('change', (e) => game.updateSetting('showMinimap', e.target.checked));
    this.el.perfMode.addEventListener('change', (e) => game.updateSetting('performanceMode', e.target.checked));
    document.getElementById('btn-reset-settings').addEventListener('click', () => game.resetAllSettings());

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          game.input.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          game.input.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          game.input.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          game.input.right = true;
          break;
        case 'Space':
          game.input.handbrake = true;
          break;
        case 'KeyC':
          game.cycleCamera();
          break;
        case 'KeyR':
          game.resetCar();
          break;
        case 'KeyH':
          game.toggleHeadlights();
          break;
        case 'KeyM':
          game.setState(game.appState === 'map' ? 'playing' : 'map');
          break;
        case 'KeyE':
          game.setState(game.appState === 'env' ? 'playing' : 'env');
          break;
        case 'F3':
          e.preventDefault();
          game.toggleDebugOverlay();
          break;
        case 'KeyV':
          game.toggleTopDownCamera();
          break;
        case 'KeyP':
        case 'Escape':
          if (game.appState === 'playing' || game.appState === 'paused') game.togglePause();
          else if (['garage', 'env', 'settings', 'map'].includes(game.appState)) game.setState('playing');
          break;
        default:
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          game.input.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          game.input.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          game.input.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          game.input.right = false;
          break;
        case 'Space':
          game.input.handbrake = false;
          break;
        default:
          break;
      }
    });

    // Multi-touch mobile buttons
    const hold = (id, key) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('is-pressed');
        game.input[key] = true;
      });
      const rel = () => {
        btn.classList.remove('is-pressed');
        game.input[key] = false;
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointerleave', rel);
      btn.addEventListener('pointercancel', rel);
    };
    hold('m-left', 'left');
    hold('m-right', 'right');
    hold('m-gas', 'forward');
    hold('m-brake', 'backward');
    hold('m-hb', 'handbrake');
  }

  updateHUD({ speedKmh, gear, surface, timeStr, period, weather, camLabel, fps, lat, lon, playerX, playerZ, heading, fullMapOpen }) {
    this.el.hudSpeed.textContent = String(speedKmh);
    this.el.hudGear.textContent = gear;
    this.el.hudTime.textContent = timeStr;
    this.el.hudPeriod.textContent = period;
    this.el.hudWeather.textContent = weather.toUpperCase();
    this.el.hudSurface.textContent = surface.toUpperCase();
    this.el.hudCam.textContent = camLabel;
    this.el.hudFps.textContent = `${fps} FPS`;
    this.el.hudCoords.textContent = `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E`;
    this.minimap.render(playerX, playerZ, heading, fullMapOpen);
  }
}
