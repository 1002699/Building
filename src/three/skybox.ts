import * as THREE from 'three';

export interface PhysicalSkyHandle {
  mesh: THREE.Mesh;
  update: (
    sunDir: THREE.Vector3,
    topColor: THREE.Color,
    horizonColor: THREE.Color,
    sunColor: THREE.Color
  ) => void;
  dispose: () => void;
}

export function createPhysicalSkyDome(): PhysicalSkyHandle {
  const geometry = new THREE.SphereGeometry(2800, 48, 32);

  const uniforms = {
    uSunDir: { value: new THREE.Vector3(-0.6, 0.7, 0.35).normalize() },
    uTopColor: { value: new THREE.Color('#254b7c') },
    uHorizonColor: { value: new THREE.Color('#e2b88c') },
    uGroundColor: { value: new THREE.Color('#2a2b30') },
    uSunColor: { value: new THREE.Color('#ffd6aa') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = dir.y;

        // Atmospheric sky gradient from horizon to zenith
        float horizonMix = pow(clamp(1.0 - max(y, 0.0), 0.0, 1.0), 2.4);
        vec3 sky = mix(uTopColor, uHorizonColor, horizonMix);

        // Below horizon subtle fade
        if (y < 0.0) {
          sky = mix(uHorizonColor, uGroundColor, clamp(-y * 4.5, 0.0, 1.0));
        }

        // Mie scattering solar glow & crisp solar disc
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float mieGlow = pow(sunCos, 10.0) * 0.42 + pow(sunCos, 96.0) * 0.65;
        float sunDisc = smoothstep(0.9993, 0.99985, sunCos) * 2.2;

        vec3 finalColor = sky + uSunColor * (mieGlow + sunDisc);
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Physical_Sky_Dome';
  mesh.frustumCulled = false;

  return {
    mesh,
    update: (sunDir, topColor, horizonColor, sunColor) => {
      uniforms.uSunDir.value.copy(sunDir).normalize();
      uniforms.uTopColor.value.copy(topColor);
      uniforms.uHorizonColor.value.copy(horizonColor);
      uniforms.uSunColor.value.copy(sunColor);
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
