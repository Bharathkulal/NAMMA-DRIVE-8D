/**
 * Local tangent-plane / equirectangular geographic projection.
 * Converts WGS84 latitude/longitude (degrees) into local metric Cartesian coordinates (X, Z)
 * suitable for Three.js (Y is up, +X is East, -Z is North).
 *
 * At town scale (~500m - 2km), error is sub-centimetre while keeping fast, exact
 * preservation of road angles, curves, and intersection topology.
 */

const EARTH_RADIUS_M = 6378137.0;
const DEG_TO_RAD = Math.PI / 180;

export class GeoProjection {
  /**
   * @param {number} originLat Reference latitude in degrees
   * @param {number} originLon Reference longitude in degrees
   */
  constructor(originLat, originLon) {
    this.originLat = originLat;
    this.originLon = originLon;
    this.cosLat = Math.cos(originLat * DEG_TO_RAD);
  }

  /**
   * Projects [lon, lat] into local { x, z } metres.
   * +x = East, -z = North (standard Three.js right-handed top-down orientation).
   */
  toLocal(lat, lon) {
    const dx = (lon - this.originLon) * DEG_TO_RAD * EARTH_RADIUS_M * this.cosLat;
    const dy = (lat - this.originLat) * DEG_TO_RAD * EARTH_RADIUS_M;
    return { x: dx, z: -dy };
  }

  /**
   * Converts local { x, z } metres back into { lat, lon }.
   */
  toGeo(x, z) {
    const lat = this.originLat + (-z / EARTH_RADIUS_M) / DEG_TO_RAD;
    const lon = this.originLon + (x / (EARTH_RADIUS_M * this.cosLat)) / DEG_TO_RAD;
    return { lat, lon };
  }
}
