/**
 * Real-time dark automotive Canvas Minimap + Full-Screen Interactive Village Map.
 * Uses the exact same metric X/Z coordinate system as the 3D world.
 * Supports real A* road-graph navigation route rendering, destination pins, and distance display.
 */
export class Minimap {
  constructor(canvas, fullCanvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.fullCanvas = fullCanvas;
    this.fullCtx = fullCanvas ? fullCanvas.getContext('2d') : null;
    this.mapData = null;
    this.zoom = 0.28; // pixels per metre
    this.fullZoom = 0.08;
    this.northUp = true;
    this.visible = true;
    this.route = null; // { points: [{x,z}], destination: {name, x, z}, distanceM }
  }

  setMap(mapData) {
    this.mapData = mapData;
  }

  setRoute(route) {
    this.route = route;
  }

  clearRoute() {
    this.route = null;
  }

  zoomIn() {
    this.zoom = Math.min(1.1, this.zoom * 1.3);
  }

  zoomOut() {
    this.zoom = Math.max(0.06, this.zoom / 1.3);
  }

  toggleOrientation() {
    this.northUp = !this.northUp;
    return this.northUp;
  }

  screenToWorld(offsetX, offsetY, playerX, playerZ, w, h) {
    return {
      x: playerX + (offsetX - w * 0.5) / this.fullZoom,
      z: playerZ + (offsetY - h * 0.5) / this.fullZoom,
    };
  }

  renderTo(ctx, w, h, playerX, playerZ, heading, scale, showLabels = false) {
    if (!ctx || !this.mapData) return;
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0c1016';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    if (!this.northUp && !showLabels) {
      ctx.rotate(heading - Math.PI);
    }

    // Terrain greenery / water subtle tint
    for (const t of this.mapData.terrain || []) {
      if (t.geomType !== 'Polygon' || t.points.length < 3) continue;
      ctx.beginPath();
      t.points.forEach((p, i) => {
        const sx = (p.x - playerX) * scale;
        const sy = (p.z - playerZ) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = t.kind === 'water' ? 'rgba(56,189,248,0.28)' : 'rgba(52,130,68,0.2)';
      ctx.fill();
    }

    // Roads
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const r of this.mapData.roads || []) {
      if (r.points.length < 2) continue;
      ctx.beginPath();
      r.points.forEach((p, i) => {
        const sx = (p.x - playerX) * scale;
        const sy = (p.z - playerZ) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.lineWidth = Math.max(1.2, r.style.width * scale * 0.9);
      ctx.strokeStyle =
        r.style.tier >= 4
          ? '#f59e0b'
          : r.style.tier >= 2
            ? '#e2e8f0'
            : r.style.surface === 'dirt'
              ? 'rgba(180,110,70,0.75)'
              : 'rgba(148,163,184,0.68)';
      ctx.stroke();
    }

    // Mapped buildings subtle footprints
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    for (const b of this.mapData.buildings || []) {
      if (!b.points || b.points.length < 3) continue;
      const sx0 = (b.center.x - playerX) * scale;
      const sy0 = (b.center.z - playerZ) * scale;
      if (Math.abs(sx0) > cx + 25 || Math.abs(sy0) > cy + 25) continue;
      ctx.beginPath();
      b.points.forEach((p, i) => {
        const sx = (p.x - playerX) * scale;
        const sy = (p.z - playerZ) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Active A* Road Route Highlight (never cuts straight through buildings!)
    if (this.route && Array.isArray(this.route.points) && this.route.points.length >= 2) {
      ctx.beginPath();
      this.route.points.forEach((p, i) => {
        const sx = (p.x - playerX) * scale;
        const sy = (p.z - playerZ) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.lineWidth = Math.max(3.2, 6 * scale);
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      if (this.route.destination) {
        const dx = (this.route.destination.x - playerX) * scale;
        const dy = (this.route.destination.z - playerZ) * scale;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(dx, dy, showLabels ? 6.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Shops
    for (const s of this.mapData.shops || []) {
      const sx = (s.x - playerX) * scale;
      const sy = (s.z - playerZ) * scale;
      if (Math.abs(sx) > cx || Math.abs(sy) > cy) continue;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Place / village names on full-screen map
    if (showLabels) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const pl of this.mapData.places || []) {
        const sx = (pl.x - playerX) * scale;
        const sy = (pl.z - playerZ) * scale;
        if (Math.abs(sx) > cx + 40 || Math.abs(sy) > cy + 20) continue;
        const isRef = /gudde|bidkal|molahalli|kundapura/i.test(pl.name);
        ctx.fillStyle = isRef ? '#fb923c' : 'rgba(255,255,255,0.88)';
        ctx.fillText(pl.name, sx, sy - 5);
      }
    }

    // Player orange directional arrow
    ctx.save();
    if (this.northUp || showLabels) {
      ctx.rotate(-heading + Math.PI);
    }
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    if (!showLabels) {
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.northUp ? 'N ▲' : 'HDG', cx, 13);
    }
  }

  render(playerX, playerZ, heading, fullMapOpen = false) {
    if (this.visible && this.ctx) {
      this.renderTo(this.ctx, this.canvas.width, this.canvas.height, playerX, playerZ, heading, this.zoom, false);
    }
    if (fullMapOpen && this.fullCtx) {
      this.renderTo(
        this.fullCtx,
        this.fullCanvas.width,
        this.fullCanvas.height,
        playerX,
        playerZ,
        heading,
        this.fullZoom,
        true
      );
    }
  }
}
