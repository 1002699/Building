import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  uniform vec3 uSunDir;
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform float uSolarGain;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmCirrus(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * valueNoise(p);
      p = rot * p * 2.08 + vec2(3.1, 1.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    float y = dir.y;

    // Rayleigh atmospheric vertical gradient from horizon to zenith
    float zenithFade = pow(clamp(1.0 - max(y, 0.0), 0.0, 1.0), 2.15);
    vec3 sky = mix(uTopColor, uHorizonColor, zenithFade);

    // Subtle golden-hour anti-solar horizon warmth & stratospheric depth
    float sunCos = max(dot(dir, sunDir), 0.0);
    float horizonBand = exp(-abs(y) * 7.5);
    sky += uSunColor * horizonBand * (0.14 + 0.34 * pow(sunCos, 3.0));

    // High-altitude wispy cirrus clouds catching directional sunlight
    if (y > 0.03) {
      vec2 cloudUv = dir.xz / (y + 0.16) * 0.52;
      float n = fbmCirrus(cloudUv * vec2(1.6, 0.72) + vec2(1.2, -0.8));
      float cirrus = smoothstep(0.56, 0.86, n) * smoothstep(0.03, 0.24, y) * (1.0 - smoothstep(0.62, 0.96, y));
      vec3 cloudColor = mix(uHorizonColor * 1.15, uSunColor * 1.65, pow(sunCos, 2.2));
      sky = mix(sky, cloudColor, cirrus * 0.36);
    }

    // Below horizon ground bounce fade
    if (y < 0.0) {
      sky = mix(uHorizonColor * 0.92, uGroundColor, clamp(-y * 4.2, 0.0, 1.0));
    }

    // Mie forward scattering aureole & physical solar disc
    float mieGlow = pow(sunCos, 8.0) * 0.36 + pow(sunCos, 64.0) * 0.75 + pow(sunCos, 380.0) * 1.4;
    float sunDisc = smoothstep(0.99935, 0.99985, sunCos) * (3.2 * uSolarGain);

    vec3 finalColor = sky + uSunColor * (mieGlow * uSolarGain + sunDisc);
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export function createPhysicalSkyDome(): PhysicalSkyHandle {
  const geometry = new THREE.SphereGeometry(2800, 64, 40);

  const uniforms = {
    uSunDir: { value: new THREE.Vector3(-0.6, 0.4, 0.6).normalize() },
    uTopColor: { value: new THREE.Color('#1b3d73') },
    uHorizonColor: { value: new THREE.Color('#e8ad76') },
    uGroundColor: { value: new THREE.Color('#2d2724') },
    uSunColor: { value: new THREE.Color('#ffcf96') },
    uSolarGain: { value: 1.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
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

/**
 * Bakes a physically synchronized HDR PMREM reflection environment combining the live
 * Rayleigh/Mie physical sky dome with crisp studio bounce cards so brushed champagne
 * titanium, anodized aluminum, and refractive glazing reflect accurate golden-hour lighting.
 */
export function bakePhysicalSkyEnvironment(
  pmremGenerator: THREE.PMREMGenerator,
  sunDir: THREE.Vector3,
  topColor: THREE.Color,
  horizonColor: THREE.Color,
  sunColor: THREE.Color
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  // Physical sky sphere inside the PMREM capture scene
  const skyGeo = new THREE.SphereGeometry(40, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uTopColor: { value: topColor.clone().multiplyScalar(1.35) },
      uHorizonColor: { value: horizonColor.clone().multiplyScalar(1.3) },
      uGroundColor: { value: new THREE.Color('#3b3430') },
      uSunColor: { value: sunColor.clone() },
      uSolarGain: { value: 2.8 },
    },
    side: THREE.BackSide,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyMesh);

  // Add subtle architectural light-card strips inspired by RoomEnvironment for crisp metallic bevel reads
  const roomEnv = new RoomEnvironment();
  roomEnv.scale.setScalar(0.8);
  const stripGeo = new THREE.PlaneGeometry(10, 4);
  const keyCardMat = new THREE.MeshBasicMaterial({
    color: sunColor.clone().multiplyScalar(3.4),
    side: THREE.DoubleSide,
  });
  const coolCardMat = new THREE.MeshBasicMaterial({
    color: topColor.clone().lerp(new THREE.Color('#7dd3fc'), 0.45).multiplyScalar(2.0),
    side: THREE.DoubleSide,
  });

  const keyCard = new THREE.Mesh(stripGeo, keyCardMat);
  keyCard.position.copy(sunDir).normalize().multiplyScalar(18);
  keyCard.lookAt(0, 0, 0);

  const coolCard = new THREE.Mesh(stripGeo, coolCardMat);
  coolCard.position.set(-sunDir.x, Math.max(0.35, sunDir.y + 0.35), -sunDir.z).normalize().multiplyScalar(18);
  coolCard.lookAt(0, 0, 0);

  envScene.add(keyCard, coolCard);

  const target = pmremGenerator.fromScene(envScene, 0.035);

  skyGeo.dispose();
  skyMat.dispose();
  stripGeo.dispose();
  keyCardMat.dispose();
  coolCardMat.dispose();
  roomEnv.dispose();

  return target;
}
