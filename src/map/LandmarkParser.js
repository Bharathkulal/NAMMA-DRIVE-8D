/**
 * Loads optional manually authored landmarks from landmarks.json.
 * Allows adding verified local landmarks and GLB paths without touching engine code.
 */
import landmarksData from '../data/landmarks.json';

export function parseLandmarks(converter, rawData = landmarksData) {
  const list = Array.isArray(rawData?.landmarks) ? rawData.landmarks : [];
  const results = [];

  for (const item of list) {
    if (!item || !Number.isFinite(item.lat) || !Number.isFinite(item.lon)) continue;
    const pos = converter.toLocal(item.lat, item.lon);
    results.push({
      id: item.id || `lm_${results.length}`,
      name: item.name || 'Unnamed Landmark',
      lat: item.lat,
      lon: item.lon,
      x: pos.x,
      z: pos.z,
      modelPath: item.modelPath || null,
      rotation: Number.isFinite(item.rotation) ? item.rotation : 0,
      scale: Number.isFinite(item.scale) ? item.scale : 1,
      heightOffset: Number.isFinite(item.heightOffset) ? item.heightOffset : 0,
      collisionEnabled: Boolean(item.collisionEnabled),
      source: item.source || 'manual',
      verificationStatus: item.verificationStatus || 'unverified_manual',
    });
  }

  return results;
}
