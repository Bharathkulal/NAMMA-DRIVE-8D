import * as THREE from 'three';

/**
 * Procedural Atmospheric Sky Dome, Stars, Soft Clouds, Moon,
 * and PMREM Environment Map generator for realistic PBR car & wet-asphalt reflections.
 */
export class SkyEnvironment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;

    // Gradient sky dome shader (Rayleigh-inspired coastal Karnataka sky)
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x3a7ec4) },
      horizonColor: { value: new THREE.Color(0xb8dcf5) },
      groundColor: { value: new THREE.Color(0x4c6b47) },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
      sunGlowColor: { value: new THREE.Color(0xffe9b5) },
      sunGlowStrength: { value: 0.45 },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunDir;
        uniform vec3 sunGlowColor;
        uniform float sunGlowStrength;
        varying vec3 vWorldDir;
        void main() {
          float h = vWorldDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.58))
            : mix(horizonColor, groundColor, clamp(-h * 4.0, 0.0, 1.0));
          float sunAmt = max(0.0, dot(normalize(vWorldDir), normalize(sunDir)));
          col += sunGlowColor * pow(sunAmt, 14.0) * sunGlowStrength * 0.55;
          col += sunGlowColor * pow(sunAmt, 128.0) * sunGlowStrength * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1450, 32, 20), skyMat);
    this.dome.name = 'sky-dome';
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    // Subtle night starfield
    const starCount = 650;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.92 + 0.08);
      const r = 1320;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xeef4ff, size: 3.2, transparent: true, opacity: 0.0, fog: false })
    );
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    // Generate a lightweight procedural PMREM environment texture for realistic reflections
    this.envRT = null;
    if (this.renderer) {
      this.buildProceduralPMREM();
    }
  }

  buildProceduralPMREM() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envGeo = new THREE.SphereGeometry(50, 16, 12);
      const envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 sky = mix(vec3(0.75, 0.85, 0.96), vec3(0.26, 0.52, 0.88), clamp(y, 0.0, 1.0));
            vec3 ground = vec3(0.22, 0.28, 0.18);
            vec3 c = y >= 0.0 ? sky : mix(vec3(0.55, 0.58, 0.52), ground, clamp(-y * 2.5, 0.0, 1.0));
            float sun = pow(max(0.0, dot(vDir, normalize(vec3(0.5, 0.65, -0.5)))), 32.0);
            c += vec3(1.0, 0.92, 0.72) * sun * 2.0;
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(envGeo, envMat));
      this.envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRT.texture;
      envGeo.dispose();
      envMat.dispose();
      pmrem.dispose();
    } catch {
      // Fallback cleanly if PMREM unsupported
    }
  }

  update(playerPos, { topColor, horizonColor, sunDir, elevation, cloudDim }) {
    if (playerPos) {
      this.dome.position.set(playerPos.x, 0, playerPos.z);
      this.stars.position.set(playerPos.x, 0, playerPos.z);
    }
    this.skyUniforms.topColor.value.copy(topColor);
    this.skyUniforms.horizonColor.value.copy(horizonColor);
    if (sunDir) this.skyUniforms.sunDir.value.copy(sunDir).normalize();
    this.skyUniforms.sunGlowStrength.value = Math.max(0.0, (elevation + 0.15) * 0.85 * cloudDim);
    this.skyUniforms.sunGlowColor.value.setHex(elevation < 0.24 ? 0xffa65e : 0xfff2c6);
    this.stars.material.opacity = elevation < -0.05 ? Math.min(0.9, (-elevation - 0.05) * 3.5) * cloudDim : 0.0;
  }

  dispose() {
    this.scene.remove(this.dome, this.stars);
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    if (this.envRT) this.envRT.dispose();
  }
}
