/**
 * 250m × 250m Spatial Chunk Streaming & LOD Visibility Manager.
 * Keeps the player's current chunk and adjacent chunks visible while hiding
 * distant buildings, shops, and props to cut draw calls and boost FPS.
 */
export class ChunkManager {
  constructor(chunkSize = 250, viewRadiusChunks = 3) {
    this.chunkSize = chunkSize;
    this.viewRadiusChunks = viewRadiusChunks;
    this.chunks = new Map(); // "cx,cz" -> Array<THREE.Object3D>
    this.activeKeys = new Set();
    this.lastCenterKey = null;
    this.totalObjects = 0;
    this.visibleObjects = 0;
  }

  getKey(x, z) {
    const cx = Math.floor(x / this.chunkSize);
    const cz = Math.floor(z / this.chunkSize);
    return `${cx},${cz}`;
  }

  register(x, z, obj) {
    if (!obj) return;
    const key = this.getKey(x, z);
    let list = this.chunks.get(key);
    if (!list) {
      list = [];
      this.chunks.set(key, list);
    }
    list.push(obj);
    obj.visible = false;
    this.totalObjects++;
  }

  registerMany(items = []) {
    for (const item of items) {
      this.register(item.x, item.z, item.obj);
    }
  }

  setViewRadius(chunks) {
    this.viewRadiusChunks = Math.max(1, Math.min(8, chunks));
    this.lastCenterKey = null; // Force refresh on next update
  }

  update(playerX, playerZ) {
    const cx = Math.floor(playerX / this.chunkSize);
    const cz = Math.floor(playerZ / this.chunkSize);
    const centerKey = `${cx},${cz}`;
    if (centerKey === this.lastCenterKey) return;
    this.lastCenterKey = centerKey;

    const r = this.viewRadiusChunks;
    const nextActive = new Set();

    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const key = `${cx + dx},${cz + dz}`;
        if (this.chunks.has(key)) nextActive.add(key);
      }
    }

    // Hide chunks that left the streaming radius
    for (const key of this.activeKeys) {
      if (!nextActive.has(key)) {
        const list = this.chunks.get(key);
        if (list) for (const obj of list) obj.visible = false;
      }
    }

    // Show chunks that entered the streaming radius
    for (const key of nextActive) {
      if (!this.activeKeys.has(key)) {
        const list = this.chunks.get(key);
        if (list) for (const obj of list) obj.visible = true;
      }
    }

    this.activeKeys = nextActive;
    let visCount = 0;
    for (const key of this.activeKeys) {
      const list = this.chunks.get(key);
      if (list) visCount += list.length;
    }
    this.visibleObjects = visCount;
  }

  getStats() {
    return {
      chunkSize: this.chunkSize,
      activeChunks: this.activeKeys.size,
      totalChunks: this.chunks.size,
      visibleObjects: this.visibleObjects,
      totalObjects: this.totalObjects,
    };
  }
}
