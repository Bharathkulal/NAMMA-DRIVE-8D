import * as THREE from 'three';

/**
 * Toggleable Map Debug Mode (F3):
 *  - Yellow road centerlines
 *  - Orange junction markers
 *  - Blue mapped building footprints
 *  - Magenta shop dots
 *  - Bright green spawn marker
 *  - Red vehicle heading arrow
 *  - Live DOM diagnostic panel
 */
export class DebugOverlay {
  constructor(scene) {
    this.scene = scene;
    this.enabled = false;
    this.group = new THREE.Group();
    this.group.name = 'debug-overlay';
    this.group.visible = false;
    this.scene.add(this.group);

    this.headingArrow = null;
    this.panel = null;
    this.built = false;
  }

  build(mapData, roadGraph, spawn) {
    if (this.built) return;
    this.built = true;

    // Yellow road centerlines
    const linePos = [];
    for (const r of mapData.roads || []) {
      for (let i = 1; i < r.points.length; i++) {
        linePos.push(r.points[i - 1].x, 0.35, r.points[i - 1].z, r.points[i].x, 0.35, r.points[i].z);
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    this.group.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xfacc15 })));

    // Orange junction spheres (instanced)
    if (roadGraph.junctions.length > 0) {
      const jGeo = new THREE.SphereGeometry(0.9, 6, 6);
      const jMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const jMesh = new THREE.InstancedMesh(jGeo, jMat, roadGraph.junctions.length);
      const dummy = new THREE.Object3D();
      roadGraph.junctions.forEach((j, i) => {
        dummy.position.set(j.x, 0.7, j.z);
        dummy.updateMatrix();
        jMesh.setMatrixAt(i, dummy.matrix);
      });
      jMesh.instanceMatrix.needsUpdate = true;
      this.group.add(jMesh);
    }

    // Blue building footprint outlines
    const bPos = [];
    for (const b of mapData.buildings || []) {
      for (let i = 0; i < b.points.length; i++) {
        const a = b.points[i];
        const c = b.points[(i + 1) % b.points.length];
        bPos.push(a.x, b.height + 0.4, a.z, c.x, b.height + 0.4, c.z);
      }
    }
    if (bPos.length > 0) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      this.group.add(new THREE.LineSegments(bGeo, new THREE.LineBasicMaterial({ color: 0x3b82f6 })));
    }

    // Magenta shop pins
    for (const s of mapData.shops || []) {
      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(1.5, 5, 6),
        new THREE.MeshBasicMaterial({ color: 0xe879f9 })
      );
      pin.position.set(s.x, 5, s.z);
      pin.rotation.x = Math.PI;
      this.group.add(pin);
    }

    // Bright green spawn marker
    const sp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 0.4, 16),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    sp.position.set(spawn.x, 0.35, spawn.z);
    this.group.add(sp);

    // Red vehicle forward heading arrow
    this.headingArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(spawn.x, 2.2, spawn.z),
      8,
      0xff2222,
      1.8,
      1.2
    );
    this.group.add(this.headingArrow);

    // Minimal floating debug DOM panel
    const panel = document.createElement('div');
    panel.id = 'debug-hud';
    panel.style.cssText =
      'position:fixed;left:14px;top:110px;z-index:45;padding:10px 12px;border-radius:10px;background:rgba(5,8,14,0.88);border:1px solid #facc15;color:#f8fafc;font:11px/1.45 monospace;pointer-events:none;display:none;max-width:290px;';
    document.body.appendChild(panel);
    this.panel = panel;
  }

  toggle() {
    this.enabled = !this.enabled;
    this.group.visible = this.enabled;
    if (this.panel) this.panel.style.display = this.enabled ? 'block' : 'none';
    return this.enabled;
  }

  update(info) {
    if (!this.enabled || !this.panel) return;
    if (this.headingArrow) {
      this.headingArrow.position.set(info.x, 2.2, info.z);
      this.headingArrow.setDirection(new THREE.Vector3(Math.sin(info.heading), 0, Math.cos(info.heading)));
    }
    const memMB =
      performance?.memory?.usedJSHeapSize
        ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB`
        : 'n/a';
    this.panel.innerHTML = [
      `<b>NAMMA 8D DEV (F3) | Top-Down (V)</b>`,
      `FPS: ${info.fps ?? '--'} | Calls: ${info.calls ?? '--'} | Tris: ${info.tris ?? '--'}`,
      `Veg: ${info.vegInstances ?? 0} (${info.palms ?? 0} palms, ${info.bushes ?? 0} shrubs) | Q: ${info.quality || '--'}`,
      `Shadows: ${info.shadowsOn ? 'ON' : 'OFF'} | Chunks: ${info.activeChunks ?? '--'}/${info.totalChunks ?? '--'}`,
      `Mem: ${memMB} | Geos: ${info.geos ?? '--'} | Tex: ${info.tex ?? '--'}`,
      `GPS: ${info.lat.toFixed(5)}°N, ${info.lon.toFixed(5)}°E`,
      `World: x=${info.x.toFixed(1)}m, z=${info.z.toFixed(1)}m`,
      `Road: ${info.roadName || '(unnamed)'} [${info.roadType || 'none'}]`,
      `Surface: ${info.surface} | Dist: ${info.nearestDist.toFixed(2)}m`,
      `Roads: ${info.roads} (${info.bridges || 0} bridges) | Juncs: ${info.junctions}`,
      `Bldgs: ${info.mappedBldgs} mapped + ${info.procBldgs} proc`,
      `Shops: ${info.mappedShops} mapped + ${info.demoShops} approx`,
    ].join('<br/>');
  }

  dispose() {
    this.scene.remove(this.group);
    if (this.panel && this.panel.parentNode) this.panel.parentNode.removeChild(this.panel);
  }
}
