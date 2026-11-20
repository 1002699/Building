import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  ProjectionMode,
  RenderStatus,
  SceneConfig,
} from '../types/scene';
import { buildUrbanContext, ContextAssembly } from './contextBuilder';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import { createProceduralTextures, ProceduralTexturePack } from './proceduralTextures';
import { DofParams, halton, ProductionRenderPipeline } from './renderPipeline';
import {
  bakePhysicalSkyEnvironment,
  createPhysicalSkyDome,
  PhysicalSkyHandle,
} from './skybox';
import { buildSkyscraper, SkyscraperAssembly } from './skyscraperBuilder';

// Pre-allocated scratch math helpers (Zero GC in tick/render)
const _sunDir = new THREE.Vector3();
const _baseSunPos = new THREE.Vector3();
const _sunTangent = new THREE.Vector3();
const _sunBitangent = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _skyTop = new THREE.Color();
const _skyHorizon = new THREE.Color();
const _sunColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _eyeRight = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _dofToTarget = new THREE.Vector3();
const _stereoCam = new THREE.PerspectiveCamera();

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class SkyscraperSceneController {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private pipeline: ProductionRenderPipeline | null = null;

  private textures: ProceduralTexturePack;
  private materials: MaterialLibrary;
  private skyDome: PhysicalSkyHandle;
  private skyscraper: SkyscraperAssembly;
  private context: ContextAssembly;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private lobbyLights: THREE.PointLight[] = [];
  private lobbyAreaLights: THREE.RectAreaLight[] = [];

  private config: SceneConfig;
  private currentExploded = 0;
  private currentExposure = 1.06;
  private transitionActive = false;
  private userDragging = false;
  private isExporting4K = false;
  private targetFov = 53.1;
  private targetOrthoHalfH = 290;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private lastTime = performance.now();
  private lastStatusEmit = 0;

  private onContextLostCb?: (lost: boolean) => void;
  private onRenderStatusCb?: (status: RenderStatus) => void;

  private excludeFromDepth: THREE.Object3D[] = [];
  private dofState: DofParams = {
    enabled: false,
    aperture: 0.55,
    focusDistance: 320,
    focusRange: 120,
    focusPoint: new THREE.Vector3(),
    cameraPos: new THREE.Vector3(),
    horizForward: new THREE.Vector3(0, 0, -1),
    scheimpflugBlend: 0.9,
    maxBlurPx: 14,
    taps: 32,
  };

  constructor(
    container: HTMLElement,
    initialConfig: SceneConfig,
    onContextLost?: (lost: boolean) => void,
    onRenderStatus?: (status: RenderStatus) => void
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onContextLostCb = onContextLost;
    this.onRenderStatusCb = onRenderStatus;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xcf9f7c, 0.00046);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);

    // Dual Cameras: Perspective + True Orthographic (Isometric / Axonometric / Plan / Elev)
    const presetSpec = CAMERA_PRESETS[this.config.cameraPreset];
    this.perspCamera = new THREE.PerspectiveCamera(
      presetSpec.fovDeg,
      aspect,
      1.0,
      5000
    );
    this.targetFov = presetSpec.fovDeg;

    const halfH = this.targetOrthoHalfH;
    this.orthoCamera = new THREE.OrthographicCamera(
      -halfH * aspect,
      halfH * aspect,
      halfH,
      -halfH,
      -2500,
      5000
    );

    this.activeCamera =
      this.config.projectionMode === 'perspective'
        ? this.perspCamera
        : this.orthoCamera;

    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.496;
    this.controls.minDistance = 45;
    this.controls.maxDistance = 1600;
    this.controls.autoRotate = !this.isSoftwareGl && this.config.autoRotate;
    this.controls.autoRotateSpeed = 0.65;

    this.controls.addEventListener('start', () => {
      this.transitionActive = false;
      this.userDragging = true;
      this.pipeline?.resetAccumulation();
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
      this.requestRender();
    });
    this.controls.addEventListener('change', () => {
      this.pipeline?.resetAccumulation();
      this.requestRender();
    });

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl);

    this.skyDome = createPhysicalSkyDome();
    this.scene.add(this.skyDome.mesh);
    this.excludeFromDepth = [this.skyDome.mesh];

    this.hemiLight = new THREE.HemisphereLight(0x7ba6dc, 0x665041, 0.78);
    this.scene.add(this.hemiLight);

    // Golden-Hour Directional Sun with high-resolution PCFSoft shadow map
    this.sunLight = new THREE.DirectionalLight(0xffcf96, 3.6);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 1024 : 2048, this.isSoftwareGl ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 2200;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Warm 3000K Interior Lobby Area & Coffer Lights
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      for (const lx of [-34, 0, 34]) {
        const areaLight = new THREE.RectAreaLight(0xffb86b, 16.0, 24, 18);
        areaLight.position.set(lx, 26.2, 22);
        areaLight.lookAt(lx, 0, 22);
        this.scene.add(areaLight);
        this.lobbyAreaLights.push(areaLight);
      }
    }

    for (const lx of [-34, 0, 34]) {
      const pLight = new THREE.PointLight(0xffb45c, 2600, 140, 1.75);
      pLight.position.set(lx, 21.5, 24);
      this.scene.add(pLight);
      this.lobbyLights.push(pLight);
    }

    this.skyscraper = this.createLoftedSkyscraperGeometry(
      this.config.useExactFloorHeight
    );
    this.scene.add(this.skyscraper.root);
    this.skyscraper.setBlueprintVisible(this.config.blueprintMode);

    this.context = buildUrbanContext(this.materials);
    this.scene.add(this.context.root);
    this.syncShadowFrustum(this.config.useExactFloorHeight);

    this.computeCameraTargets(
      this.config.projectionMode,
      this.config.cameraPreset,
      _targetCamPos,
      _targetLookAt
    );
    this.activeCamera.position.copy(_targetCamPos);
    this.controls.target.copy(_targetLookAt);
    this.controls.update();

    this.applyLighting(
      this.config.lightingPreset,
      this.config.sunAzimuth,
      this.config.sunAltitude,
      this.config.blueprintMode,
      true
    );

    if (!this.isSoftwareGl) {
      this.pipeline = new ProductionRenderPipeline(
        this.renderer,
        Math.floor(width * dpr),
        Math.floor(height * dpr)
      );
      this.renderer.compile(this.scene, this.activeCamera);
    }

    window.addEventListener('resize', this.handleResize);
    this.requestRender();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.onContextLostCb?.(true);
  };

  private handleContextRestored = () => {
    this.onContextLostCb?.(false);
    this.pipeline?.resetAccumulation();
    this.requestRender();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / height;

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const halfH = this.targetOrthoHalfH;
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    const dpr = this.renderer.getPixelRatio();
    this.pipeline?.setSize(Math.floor(width * dpr), Math.floor(height * dpr));
    this.requestRender();
  };

  private computeCameraTargets(
    projMode: ProjectionMode,
    presetId: CameraPresetId,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ) {
    const h = this.skyscraper.metrics.helipadTopZ;
    const isTall = this.config.useExactFloorHeight;

    if (projMode === 'isometric') {
      const dist = isTall ? 950 : 650;
      const elev = Math.asin(1 / Math.sqrt(3));
      const horiz = dist * Math.cos(elev);
      outPos.set(
        horiz * Math.cos(Math.PI / 4),
        h * 0.45 + dist * Math.sin(elev),
        horiz * Math.sin(Math.PI / 4)
      );
      outTarget.set(0, h * 0.45, 0);
      this.targetOrthoHalfH = isTall ? 490 : 300;
      return;
    }

    if (projMode === 'axonometric') {
      const dist = isTall ? 950 : 650;
      const elev = THREE.MathUtils.degToRad(45);
      const az = THREE.MathUtils.degToRad(30);
      const horiz = dist * Math.cos(elev);
      outPos.set(
        horiz * Math.sin(az),
        h * 0.44 + dist * Math.sin(elev),
        horiz * Math.cos(az)
      );
      outTarget.set(0, h * 0.44, 0);
      this.targetOrthoHalfH = isTall ? 510 : 310;
      return;
    }

    if (projMode === 'orthographicPlan') {
      outPos.set(0, isTall ? 1400 : 1000, 0.01);
      outTarget.set(0, 0, 12);
      this.targetOrthoHalfH = 240;
      return;
    }

    if (projMode === 'orthographicElevation') {
      outPos.set(0, h * 0.48, 900);
      outTarget.set(0, h * 0.48, 0);
      this.targetOrthoHalfH = isTall ? 460 : 270;
      return;
    }

    switch (presetId) {
      case 'lowAngle24mm':
        // 24mm Low-Angle Dramatic Upward Composition along Sweeping Twist & Exoskeleton Ribs
        outPos.set(186, 8.5, 256);
        outTarget.set(2, h * (isTall ? 0.45 : 0.48), 0);
        break;
      case 'aerialCrown':
        outPos.set(225, h * 1.12, 235);
        outTarget.set(0, h * 0.84, 0);
        break;
      case 'lobbyPlaza':
        outPos.set(74, 12.5, 138);
        outTarget.set(0, 18, 28);
        break;
      case 'urbanContext':
        outPos.set(-420, isTall ? 380 : 240, 480);
        outTarget.set(0, h * 0.42, 0);
        break;
    }
  }

  private createLoftedSkyscraperGeometry(
    useExactFloorHeight: boolean
  ): SkyscraperAssembly {
    return buildSkyscraper(useExactFloorHeight, this.materials);
  }

  private syncShadowFrustum(useExactFloorHeight: boolean) {
    const d = useExactFloorHeight ? 420 : 320;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d * (useExactFloorHeight ? 2.1 : 1.8);
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  private switchActiveProjection(mode: ProjectionMode) {
    const isOrtho = mode !== 'perspective';
    const nextCam = isOrtho ? this.orthoCamera : this.perspCamera;

    if (nextCam !== this.activeCamera) {
      nextCam.position.copy(this.activeCamera.position);
      this.activeCamera = nextCam;
      this.controls.object = nextCam;
    }

    this.controls.maxPolarAngle =
      mode === 'orthographicPlan' ? Math.PI : Math.PI * 0.496;
  }

  public updateConfig(next: SceneConfig) {
    const prev = this.config;
    this.config = { ...next };

    let shouldResetAccum = false;

    if (prev.useExactFloorHeight !== next.useExactFloorHeight) {
      this.scene.remove(this.skyscraper.root);
      this.skyscraper.dispose();
      this.skyscraper = this.createLoftedSkyscraperGeometry(
        next.useExactFloorHeight
      );
      this.scene.add(this.skyscraper.root);
      this.skyscraper.setBlueprintVisible(next.blueprintMode);
      this.syncShadowFrustum(next.useExactFloorHeight);
      this.applyExplodedOffsets(this.currentExploded);

      this.computeCameraTargets(
        next.projectionMode,
        next.cameraPreset,
        _targetCamPos,
        _targetLookAt
      );
      this.targetFov = CAMERA_PRESETS[next.cameraPreset].fovDeg;
      this.transitionActive = true;
      shouldResetAccum = true;
    }

    if (
      prev.projectionMode !== next.projectionMode ||
      prev.cameraPreset !== next.cameraPreset
    ) {
      this.switchActiveProjection(next.projectionMode);
      this.computeCameraTargets(
        next.projectionMode,
        next.cameraPreset,
        _targetCamPos,
        _targetLookAt
      );
      this.targetFov = CAMERA_PRESETS[next.cameraPreset].fovDeg;
      this.orthoCamera.zoom = 1;
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      const aspect = width / height;
      this.orthoCamera.left = -this.targetOrthoHalfH * aspect;
      this.orthoCamera.right = this.targetOrthoHalfH * aspect;
      this.orthoCamera.top = this.targetOrthoHalfH;
      this.orthoCamera.bottom = -this.targetOrthoHalfH;
      this.orthoCamera.updateProjectionMatrix();
      this.transitionActive = true;
      shouldResetAccum = true;
    }

    if (prev.blueprintMode !== next.blueprintMode) {
      this.skyscraper.setBlueprintVisible(next.blueprintMode);
      this.applyLighting(
        next.lightingPreset,
        next.sunAzimuth,
        next.sunAltitude,
        next.blueprintMode,
        true
      );
      shouldResetAccum = true;
    } else if (
      prev.lightingPreset !== next.lightingPreset ||
      prev.sunAzimuth !== next.sunAzimuth ||
      prev.sunAltitude !== next.sunAltitude
    ) {
      const rebakeEnv = prev.lightingPreset !== next.lightingPreset;
      this.applyLighting(
        next.lightingPreset,
        next.sunAzimuth,
        next.sunAltitude,
        next.blueprintMode,
        rebakeEnv
      );
      shouldResetAccum = true;
    }

    if (prev.autoRotate !== next.autoRotate) {
      this.controls.autoRotate = !this.isSoftwareGl && next.autoRotate;
      shouldResetAccum = true;
    }

    if (
      prev.explodedFactor !== next.explodedFactor ||
      prev.stereoscopyMode !== next.stereoscopyMode ||
      prev.pathTraceAccumulation !== next.pathTraceAccumulation ||
      prev.aiDenoiser !== next.aiDenoiser ||
      prev.targetSamples !== next.targetSamples ||
      prev.dofEnabled !== next.dofEnabled ||
      prev.dofAperture !== next.dofAperture ||
      prev.dofFocusOffset !== next.dofFocusOffset
    ) {
      shouldResetAccum = true;
    }

    if (shouldResetAccum) {
      this.pipeline?.resetAccumulation();
    }

    this.requestRender();
  }

  private applyLighting(
    presetId: LightingPresetId,
    azimuthDeg: number,
    altitudeDeg: number,
    blueprintMode: boolean,
    rebakeEnvironment: boolean
  ) {
    const spec = LIGHTING_PRESETS[presetId];

    const azRad = THREE.MathUtils.degToRad(azimuthDeg);
    const altRad = THREE.MathUtils.degToRad(Math.max(altitudeDeg, 2));
    const dist = 1000;
    const horiz = dist * Math.cos(altRad);

    const sx = horiz * Math.sin(azRad);
    const sz = -horiz * Math.cos(azRad);
    const sy = dist * Math.sin(altRad);

    _baseSunPos.set(sx, sy, sz);
    this.sunLight.position.copy(_baseSunPos);
    this.sunLight.target.position.set(0, 80, 0);
    this.sunLight.color.set(blueprintMode ? '#d8ecff' : spec.sunColor);
    this.sunLight.intensity = blueprintMode ? 2.2 : spec.sunIntensity;

    this.hemiLight.color.set(blueprintMode ? '#38bdf8' : spec.hemiSkyColor);
    this.hemiLight.groundColor.set(blueprintMode ? '#0b2242' : spec.hemiGroundColor);
    this.hemiLight.intensity = blueprintMode ? 0.95 : spec.hemiIntensity;

    this.materials.lobbyGlow.emissiveIntensity = spec.lobbyGlowIntensity;
    this.lobbyLights.forEach((l) => {
      l.intensity = spec.lobbyGlowIntensity * 950;
    });
    this.lobbyAreaLights.forEach((al) => {
      al.intensity = spec.lobbyGlowIntensity * 6.2;
    });

    this.currentExposure = blueprintMode ? 0.92 : spec.exposure;
    this.renderer.toneMappingExposure = this.currentExposure;

    if (this.scene.fog instanceof THREE.FogExp2) {
      _fogColor.set(blueprintMode ? '#092447' : spec.fogColor);
      this.scene.fog.color.copy(_fogColor);
      this.scene.fog.density = blueprintMode ? 0.00045 : spec.fogDensity;
    }

    _sunDir.set(sx, sy, sz).normalize();
    _skyTop.set(blueprintMode ? '#071b36' : spec.skyTopColor);
    _skyHorizon.set(blueprintMode ? '#0f3868' : spec.skyHorizonColor);
    _sunColor.set(blueprintMode ? '#38bdf8' : spec.sunColor);
    this.skyDome.update(_sunDir, _skyTop, _skyHorizon, _sunColor);

    if (rebakeEnvironment) {
      const nextEnv = bakePhysicalSkyEnvironment(
        this.pmremGenerator,
        _sunDir,
        _skyTop,
        _skyHorizon,
        _sunColor
      );
      if (this.envRenderTarget) {
        this.envRenderTarget.dispose();
      }
      this.envRenderTarget = nextEnv;
      this.scene.environment = nextEnv.texture;
      this.scene.environmentIntensity = this.isSoftwareGl ? 0.95 : 1.18;
    }
  }

  /**
   * Perturbs the directional sun slightly within the physical solar disc (~0.65° cone)
   * across accumulated samples to create natural soft golden-hour penumbras.
   */
  private applyStochasticSunSample(sampleIndex: number) {
    if (sampleIndex <= 1) {
      this.sunLight.position.copy(_baseSunPos);
      return;
    }
    _sunDir.copy(_baseSunPos).normalize();
    _sunTangent.crossVectors(_sunDir, _worldUp).normalize();
    if (_sunTangent.lengthSq() < 0.01) _sunTangent.set(1, 0, 0);
    _sunBitangent.crossVectors(_sunDir, _sunTangent).normalize();

    const r1 = halton(sampleIndex, 5);
    const r2 = halton(sampleIndex, 7);
    const discRadius = Math.sqrt(r1) * 14.5; // ~0.8° solar penumbra cone at dist=1000
    const theta = r2 * Math.PI * 2;

    this.sunLight.position
      .copy(_baseSunPos)
      .addScaledVector(_sunTangent, Math.cos(theta) * discRadius)
      .addScaledVector(_sunBitangent, Math.sin(theta) * discRadius);
  }

  private restoreSunPosition() {
    this.sunLight.position.copy(_baseSunPos);
  }

  private applyExplodedOffsets(factor: number) {
    const gap = this.config.useExactFloorHeight ? 48 : 30;
    for (const tier of this.skyscraper.tiers) {
      tier.group.position.y = tier.baseY + tier.explodeIndex * gap * factor;
    }
  }

  private emitStatus(status: RenderStatus, force = false) {
    if (!this.onRenderStatusCb) return;
    const now = performance.now();
    if (force || now - this.lastStatusEmit > 90) {
      this.lastStatusEmit = now;
      this.onRenderStatusCb(status);
    }
  }

  /**
   * Computes camera-coupled architectural Depth of Field parameters (Scheimpflug vertical
   * focal plane for upward/level hero views blended smoothly into axial focus for aerial views).
   */
  private computeDofParams(isInteractive: boolean): DofParams {
    const enabled =
      this.config.dofEnabled &&
      this.activeCamera instanceof THREE.PerspectiveCamera &&
      !this.config.blueprintMode &&
      !this.config.stereoscopyMode &&
      this.config.dofAperture > 0.01;

    this.dofState.enabled = enabled;
    if (!enabled) return this.dofState;

    const camPos = this.activeCamera.position;
    const target = this.controls.target;
    _dofToTarget.subVectors(target, camPos);
    const rawDist = Math.max(_dofToTarget.length(), 1.0);
    const sinPitch = _dofToTarget.y / rawDist;

    this.dofState.cameraPos.copy(camPos);
    this.dofState.focusPoint.copy(target);

    const horizLen = Math.hypot(_dofToTarget.x, _dofToTarget.z);
    if (horizLen > 1.0) {
      this.dofState.horizForward.set(_dofToTarget.x / horizLen, 0, _dofToTarget.z / horizLen);
    } else {
      this.activeCamera.getWorldDirection(_camForward);
      const fhLen = Math.hypot(_camForward.x, _camForward.z);
      if (fhLen > 0.01) {
        this.dofState.horizForward.set(_camForward.x / fhLen, 0, _camForward.z / fhLen);
      } else {
        this.dofState.horizForward.set(0, 0, -1);
      }
    }

    // Scheimpflug vertical focal-plane blend:
    // Upward / level views (24mm hero, lobby plaza) align focal plane vertically with One Meridian
    // so the entire 100-story facade & crown stay sharp while distant urban context blurs smoothly.
    // Downward aerial views blend toward standard axial view-space focus.
    const pitchT = THREE.MathUtils.smoothstep(sinPitch, -0.58, -0.06);
    const scheimpflugBlend = 0.15 + pitchT * 0.77;
    const baseFocusDist = THREE.MathUtils.lerp(rawDist, Math.max(horizLen, 40), scheimpflugBlend);

    const aperture = THREE.MathUtils.clamp(this.config.dofAperture, 0, 1);
    const focusRange =
      THREE.MathUtils.clamp(baseFocusDist * 0.36, 74, 168) *
      THREE.MathUtils.lerp(1.25, 0.78, aperture);

    this.dofState.aperture = aperture;
    this.dofState.scheimpflugBlend = scheimpflugBlend;
    this.dofState.focusDistance = Math.max(30, baseFocusDist + this.config.dofFocusOffset);
    this.dofState.focusRange = focusRange;
    this.dofState.maxBlurPx = THREE.MathUtils.lerp(4.0, 22.0, aperture);
    this.dofState.taps = isInteractive ? 16 : 32;

    return this.dofState;
  }

  private renderFrame(isMoving: boolean): boolean {
    if (
      this.config.stereoscopyMode &&
      this.activeCamera instanceof THREE.PerspectiveCamera
    ) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const eyeSep = 3.2;

      _stereoCam.copy(this.activeCamera);
      _stereoCam.getWorldDirection(_camForward);
      _eyeRight.crossVectors(_camForward, this.activeCamera.up).normalize();

      _stereoCam.position.copy(this.activeCamera.position).addScaledVector(_eyeRight, -eyeSep * 0.5);
      _stereoCam.lookAt(this.controls.target);
      _stereoCam.updateMatrixWorld();

      this.renderer.autoClear = true;
      gl.colorMask(true, false, false, true);
      this.renderer.render(this.scene, _stereoCam);

      _stereoCam.position.copy(this.activeCamera.position).addScaledVector(_eyeRight, eyeSep * 0.5);
      _stereoCam.lookAt(this.controls.target);
      _stereoCam.updateMatrixWorld();

      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      gl.colorMask(false, true, true, true);
      this.renderer.render(this.scene, _stereoCam);

      gl.colorMask(true, true, true, true);
      this.renderer.autoClear = true;
      return false;
    }

    // Production Path-Trace Accumulation + AI Denoiser + Linear-HDR Depth of Field + ACEScg Pipeline on GPU
    const usePipeline =
      this.pipeline &&
      !this.isSoftwareGl &&
      (this.config.pathTraceAccumulation || this.config.dofEnabled);

    if (usePipeline && this.pipeline) {
      const dofParams = this.computeDofParams(isMoving || this.userDragging);

      if (!this.config.pathTraceAccumulation || isMoving || this.userDragging) {
        this.pipeline.resetAccumulation();
        this.restoreSunPosition();
        this.pipeline.renderAccumulatedSample({
          scene: this.scene,
          camera: this.activeCamera,
          aiDenoiser: false,
          exposure: this.currentExposure,
          enableJitter: false,
          dof: dofParams,
          excludeFromDepth: this.excludeFromDepth,
        });
        this.emitStatus({
          mode: 'interactive',
          currentSample: 1,
          targetSamples: this.config.pathTraceAccumulation ? this.config.targetSamples : 1,
          resolution: `${this.renderer.domElement.width}×${this.renderer.domElement.height}`,
        });
        return false;
      }

      const nextSample = this.pipeline.getSampleCount() + 1;
      if (nextSample <= this.config.targetSamples) {
        this.applyStochasticSunSample(nextSample);
        this.pipeline.renderAccumulatedSample({
          scene: this.scene,
          camera: this.activeCamera,
          aiDenoiser: this.config.aiDenoiser,
          exposure: this.currentExposure,
          enableJitter: true,
          dof: dofParams,
          excludeFromDepth: this.excludeFromDepth,
        });
        this.restoreSunPosition();

        const converged = nextSample >= this.config.targetSamples;
        this.emitStatus(
          {
            mode: converged ? 'converged' : 'accumulating',
            currentSample: nextSample,
            targetSamples: this.config.targetSamples,
            resolution: `${this.renderer.domElement.width}×${this.renderer.domElement.height}`,
          },
          converged
        );
        return !converged;
      }
      return false;
    }

    // Standard single-pass render (Software WebGL or when both accumulation and DoF are off)
    this.restoreSunPosition();
    this.renderer.render(this.scene, this.activeCamera);
    this.emitStatus(
      {
        mode: 'interactive',
        currentSample: 1,
        targetSamples: 1,
        resolution: `${this.renderer.domElement.width}×${this.renderer.domElement.height}`,
      },
      true
    );
    return false;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  public requestRender = () => {
    if (this.disposed || this.isExporting4K) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;

    this.frameId = requestAnimationFrame((now) => {
      if (this.disposed || this.isExporting4K) {
        this.renderBusy = false;
        return;
      }
      this.renderDirty = false;
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;

      let needsNextFrame = false;
      let sceneMoved = false;

      const explodeDiff = Math.abs(this.currentExploded - this.config.explodedFactor);
      if (explodeDiff > 0.0008) {
        this.currentExploded = this.isSoftwareGl
          ? this.config.explodedFactor
          : THREE.MathUtils.damp(this.currentExploded, this.config.explodedFactor, 7.5, dt);
        this.applyExplodedOffsets(this.currentExploded);
        needsNextFrame = true;
        sceneMoved = true;
      } else if (this.currentExploded !== this.config.explodedFactor) {
        this.currentExploded = this.config.explodedFactor;
        this.applyExplodedOffsets(this.currentExploded);
        sceneMoved = true;
      }

      if (this.transitionActive) {
        sceneMoved = true;
        if (this.isSoftwareGl) {
          this.activeCamera.position.copy(_targetCamPos);
          this.controls.target.copy(_targetLookAt);
          if (this.activeCamera instanceof THREE.PerspectiveCamera) {
            this.activeCamera.fov = this.targetFov;
            this.activeCamera.updateProjectionMatrix();
          }
          this.transitionActive = false;
        } else {
          const alpha = 1 - Math.exp(-6.5 * dt);
          this.activeCamera.position.lerp(_targetCamPos, alpha);
          this.controls.target.lerp(_targetLookAt, alpha);

          let fovSettled = true;
          if (this.activeCamera instanceof THREE.PerspectiveCamera) {
            this.activeCamera.fov = THREE.MathUtils.lerp(
              this.activeCamera.fov,
              this.targetFov,
              alpha
            );
            this.activeCamera.updateProjectionMatrix();
            fovSettled = Math.abs(this.activeCamera.fov - this.targetFov) < 0.05;
          }

          const posDist = this.activeCamera.position.distanceToSquared(_targetCamPos);
          const tgtDist = this.controls.target.distanceToSquared(_targetLookAt);
          if (posDist < 0.08 && tgtDist < 0.08 && fovSettled) {
            this.activeCamera.position.copy(_targetCamPos);
            this.controls.target.copy(_targetLookAt);
            if (this.activeCamera instanceof THREE.PerspectiveCamera) {
              this.activeCamera.fov = this.targetFov;
              this.activeCamera.updateProjectionMatrix();
            }
            this.transitionActive = false;
          } else {
            needsNextFrame = true;
          }
        }
      }

      const controlsMoved = this.controls.update();
      if (controlsMoved || this.controls.autoRotate) {
        needsNextFrame = true;
        sceneMoved = true;
      }

      const needsMoreSamples = this.renderFrame(sceneMoved);
      if (needsMoreSamples) {
        needsNextFrame = true;
      }

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || needsNextFrame) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  };

  public captureSnapshot(): string {
    this.renderFrame(true);
    return this.renderer.domElement.toDataURL('image/png');
  }

  /**
   * Renders a production 3840x2160 (4K UHD) ACEScg accumulated & AI-denoised architectural plate.
   */
  public async renderProduction4K(): Promise<string> {
    if (this.isExporting4K) return '';
    this.isExporting4K = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.renderBusy = false;

    const exportSamples = this.isSoftwareGl ? 4 : Math.max(16, Math.min(this.config.targetSamples, 64));

    try {
      this.emitStatus(
        {
          mode: 'rendering4k',
          currentSample: 0,
          targetSamples: exportSamples,
          resolution: '3840×2160',
        },
        true
      );

      let tempPipeline = this.pipeline;
      let createdTemp = false;
      if (!tempPipeline) {
        tempPipeline = new ProductionRenderPipeline(this.renderer, 64, 64);
        createdTemp = true;
      }

      const dofParams = this.computeDofParams(false);
      const dataUrl = await tempPipeline.renderProduction4K(this.scene, this.activeCamera, {
        width: 3840,
        height: 2160,
        samples: exportSamples,
        aiDenoiser: this.config.aiDenoiser,
        exposure: this.currentExposure,
        dof: dofParams,
        excludeFromDepth: this.excludeFromDepth,
        onProgress: (sample, total, phase) => {
          this.emitStatus(
            {
              mode: phase,
              currentSample: sample,
              targetSamples: total,
              resolution: '3840×2160',
            },
            true
          );
        },
        applySamplePerturbation: (sampleIdx) => {
          this.applyStochasticSunSample(sampleIdx);
        },
        restorePerturbation: () => {
          this.restoreSunPosition();
        },
      });

      if (createdTemp) {
        tempPipeline.dispose();
      }

      return dataUrl;
    } finally {
      this.isExporting4K = false;
      this.pipeline?.resetAccumulation();
      this.requestRender();
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.controls.dispose();
    this.pipeline?.dispose();
    this.skyscraper.dispose();
    this.context.dispose();
    this.skyDome.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envRenderTarget?.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
