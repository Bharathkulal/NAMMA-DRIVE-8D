import { CAR_COLORS } from '../utils/settings.js';
import { Minimap } from './minimap.js';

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
      hudRoad: document.getElementById('hud-road'),
      hudDamage: document.getElementById('hud-damage'),
      hudDest: document.getElementById('hud-dest'),
      hudIndLeft: document.getElementById('btn-ind-left'),
      hudIndRight: document.getElementById('btn-ind-right'),
      hudLights: document.getElementById('btn-lights'),
      rainOverlay: document.getElementById('windshield-rain'),
      lightningOverlay: document.getElementById('lightning-flash'),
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

  setRoute(route) {
    this.minimap.setRoute(route);
  }

  onMapReady(mapData, settings) {
    this.minimap.setMap(mapData);
    this.syncSettingsControls(settings);

    // Populate village fast-travel + GPS route chips from real OSM place features!
    this.el.villageChips.innerHTML = '';
    const refPlaces = mapData.places || [];
    for (const pl of refPlaces) {
      const wrap = document.createElement('div');
      wrap.className = 'village-chip-pair';

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = `village-chip ${/gudde|bidkal|molahalli|kundapura/i.test(pl.name) ? 'is-ref' : ''}`;
      goBtn.textContent = pl.nameKn ? `${pl.name} · ${pl.nameKn}` : pl.name;
      goBtn.title = `Fast travel to ${pl.name}`;
      goBtn.addEventListener('click', () => {
        if (this._onFastTravel) this._onFastTravel(pl);
      });

      const navBtn = document.createElement('button');
      navBtn.type = 'button';
      navBtn.className = 'village-chip-nav';
      navBtn.textContent = 'NAV';
      navBtn.title = `Set GPS road route to ${pl.name}`;
      navBtn.addEventListener('click', () => {
        if (this._onSetRoute) this._onSetRoute(pl);
      });

      wrap.appendChild(goBtn);
      wrap.appendChild(navBtn);
      this.el.villageChips.appendChild(wrap);
    }
  }

  bindGame(game) {
    this._onFastTravel = (pl) => game.fastTravelToPlace(pl);
    this._onSetRoute = (pl) => {
      game.setNavigationDestination(pl);
      game.setState('playing');
    };
    this.el.btnRetry.addEventListener('click', () => location.reload());

    // Main menu navigation
    document.getElementById('btn-start').addEventListener('click', () => game.setState('playing'));
    const kBtn = document.getElementById('btn-start-kundapura');
    if (kBtn) kBtn.addEventListener('click', () => game.startAtKundapuraCorridor());
    document.getElementById('btn-explore-map').addEventListener('click', () => game.setState('map'));
    document.getElementById('btn-garage').addEventListener('click', () => game.setState('garage'));
    document.getElementById('btn-env').addEventListener('click', () => game.setState('env'));
    document.getElementById('btn-settings').addEventListener('click', () => game.setState('settings'));

    const clearRouteBtn = document.getElementById('btn-clear-route');
    if (clearRouteBtn) clearRouteBtn.addEventListener('click', () => game.clearNavigation());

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
    if (this.el.hudIndLeft) this.el.hudIndLeft.addEventListener('click', () => game.toggleIndicator('left'));
    if (this.el.hudIndRight) this.el.hudIndRight.addEventListener('click', () => game.toggleIndicator('right'));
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
        case 'KeyZ':
          game.toggleIndicator('left');
          break;
        case 'KeyX':
          game.toggleIndicator('right');
          break;
        case 'KeyB':
          game.toggleIndicator('hazard');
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

  updateHUD({
    speedKmh,
    gear,
    damage = 0,
    surface,
    roadName,
    timeStr,
    period,
    weather,
    camLabel,
    fps,
    lat,
    lon,
    playerX,
    playerZ,
    heading,
    headlightsOn = false,
    indicatorState = 'off',
    destName = null,
    destDistM = null,
    windshieldRain = 0,
    lightningFlash = 0,
    fullMapOpen,
  }) {
    this.el.hudSpeed.textContent = String(speedKmh);
    this.el.hudGear.textContent = gear;
    this.el.hudTime.textContent = timeStr;
    this.el.hudPeriod.textContent = period;
    this.el.hudWeather.textContent = weather.toUpperCase();
    this.el.hudSurface.textContent = surface.toUpperCase();
    if (this.el.hudRoad) this.el.hudRoad.textContent = roadName || 'Off Road';
    if (this.el.hudDamage) {
      this.el.hudDamage.textContent = `DMG ${damage}%`;
      this.el.hudDamage.style.color = damage > 60 ? '#ef4444' : damage > 25 ? '#f59e0b' : '#22c55e';
    }
    if (this.el.hudDest) {
      if (destName && Number.isFinite(destDistM)) {
        const dStr = destDistM >= 1000 ? `${(destDistM / 1000).toFixed(2)} km` : `${Math.round(destDistM)} m`;
        this.el.hudDest.textContent = `GPS → ${destName} (${dStr})`;
        this.el.hudDest.classList.remove('hidden');
      } else {
        this.el.hudDest.classList.add('hidden');
      }
    }
    if (this.el.hudLights) this.el.hudLights.classList.toggle('is-on', headlightsOn);
    if (this.el.hudIndLeft) this.el.hudIndLeft.classList.toggle('is-on', indicatorState === 'left' || indicatorState === 'hazard');
    if (this.el.hudIndRight) this.el.hudIndRight.classList.toggle('is-on', indicatorState === 'right' || indicatorState === 'hazard');
    if (this.el.rainOverlay) {
      this.el.rainOverlay.style.opacity = windshieldRain > 0.05 ? String(Math.min(0.65, windshieldRain * 0.7)) : '0';
    }
    if (this.el.lightningOverlay) {
      this.el.lightningOverlay.style.opacity = lightningFlash > 0.05 ? String(lightningFlash * 0.32) : '0';
    }
    this.el.hudCam.textContent = camLabel;
    this.el.hudFps.textContent = `${fps} FPS`;
    this.el.hudCoords.textContent = `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E`;
    this.minimap.render(playerX, playerZ, heading, fullMapOpen);
  }
}
