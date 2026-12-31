/**
 * Local tangent-plane metric projection.
 * Converts WGS84 (lat, lon) into Three.js local metres (X = East, Z = South, Y = Up).
 * One world unit equals ~1 metre.
 */

const EARTH_RADIUS_M = 6378137.0;
const DEG_TO_RAD = Math.PI / 180;

export class CoordinateConverter {
  constructor(originLat, originLon) {
    if (!Number.isFinite(originLat) || !Number.isFinite(originLon)) {
      throw new Error('CoordinateConverter requires finite originLat and originLon.');
    }
    this.originLat = originLat;
    this.originLon = originLon;
    this.cosLat = Math.cos(originLat * DEG_TO_RAD);
  }

  toLocal(lat, lon) {
    const x = (lon - this.originLon) * DEG_TO_RAD * EARTH_RADIUS_M * this.cosLat;
    const z = -(lat - this.originLat) * DEG_TO_RAD * EARTH_RADIUS_M;
    return { x, z };
  }

  toGeo(x, z) {
    const lat = this.originLat + (-z / EARTH_RADIUS_M) / DEG_TO_RAD;
    const lon = this.originLon + (x / (EARTH_RADIUS_M * this.cosLat)) / DEG_TO_RAD;
    return { lat, lon };
  }

  distanceMeters(lat1, lon1, lat2, lon2) {
    const a = this.toLocal(lat1, lon1);
    const b = this.toLocal(lat2, lon2);
    return Math.hypot(b.x - a.x, b.z - a.z);
  }
}
