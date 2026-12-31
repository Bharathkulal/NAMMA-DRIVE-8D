const STORAGE_KEY = 'namma_drive_8d_settings_v2';

export const CAR_COLORS = [
  { id: 'orange', name: 'Metallic Orange', hex: '#e85d1a' },
  { id: 'red', name: 'Crimson Red', hex: '#c82828' },
  { id: 'white', name: 'Pearl White', hex: '#e8edf2' },
  { id: 'black', name: 'Obsidian Black', hex: '#1c2026' },
  { id: 'blue', name: 'Coastal Blue', hex: '#1e63b8' },
  { id: 'silver', name: 'Titanium Silver', hex: '#a4aeb8' },
];

export const DEFAULT_SETTINGS = {
  carColor: 'orange',
  graphicsQuality: 'medium', // low | medium | high | ultra
  soundVolume: 0.7,
  muted: false,
  mouseSensitivity: 1.0,
  trafficDensity: 'low', // off | low | medium | high
  showMinimap: true,
  minimapNorthUp: true,
  performanceMode: false,
  timeHour: 16.3, // Warm golden-hour coastal afternoon sunlight casting crisp palm shadows!
  timeSpeed: 0.08, // Gentle real-time drift so golden-hour sun stays lush while driving
  timePaused: false,
  weather: 'clear', // clear | cloudy | rain | fog | wind
  weatherIntensity: 0.65,
  autoWeather: false,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSettings() {
  const fresh = { ...DEFAULT_SETTINGS };
  saveSettings(fresh);
  return fresh;
}
