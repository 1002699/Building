import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  ProjectionMode,
  SceneConfig,
} from '../types/scene';
import { buildUrbanContext, ContextAssembly } from './contextBuilder';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import { createProceduralTextures, ProceduralTexturePack } from './proceduralTextures';
import { createPhysicalSkyDome, PhysicalSkyHandle } from './skybox';
import { buildSkyscraper, SkyscraperAssembly } from './skyscraperBuilder';

// Pre-allocated scratch math helpers (Zero GC in tick/render)
const _sunDir = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _skyTop = new THREE.Color();
const _skyHorizon = new THREE.Color();
const _sunColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _eyeRight = new THREE.Vector3();
const _camForward = new THREE.Vector3();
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
  private envRenderTarget: THREE.WebGLRenderTarget;

  private textures: ProceduralTexturePack;
  private materials: MaterialLibrary;
  private skyDome: PhysicalSkyHandle;
  private skyscraper: SkyscraperAssembly;
  private context: ContextAssembly;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private lobbyLights: THREE.PointLight[] = [];

  private config: SceneConfig;
  private currentExploded = 0;
  private transitionActive = false;
  private targetFov = 53.1;
  private targetOrthoHalfH = 290;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private lastTime = performance.now();

  private onContextLostCb?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    initialConfig: SceneConfig,
    onContextLost?: (lost: boolean) => void
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onContextLostCb = onContextLost;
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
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
    this.scene.fog = new THREE.FogExp2(0xc9a98b, 0.00055);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envPanelGeo = new THREE.PlaneGeometry(14, 7);
    const envZenithGeo = new THREE.PlaneGeometry(18, 18);
    const envZenithMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.85, 1.25, 1.95),
      side: THREE.DoubleSide,
    });
    const envSunMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.4, 2.4, 1.45),
      side: THREE.DoubleSide,
    });
    const envRimMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.75, 1.55, 2.45),
      side: THREE.DoubleSide,
    });
    const envHorizonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 1.2, 1.0),
      side: THREE.DoubleSide,
    });

    const zenithPanel = new THREE.Mesh(envZenithGeo, envZenithMat);
    zenithPanel.position.set(0, 9.2, 0);
    zenithPanel.rotation.x = Math.PI / 2;

    const sunCard = new THREE.Mesh(envPanelGeo, envSunMat);
    sunCard.position.set(-7.5, 6.2, 4.5);
    sunCard.lookAt(0, 2, 0);

    const rimCard = new THREE.Mesh(envPanelGeo, envRimMat);
    rimCard.position.set(7.5, 5.2, -5.0);
    rimCard.lookAt(0, 2, 0);

    const horizonCard = new THREE.Mesh(envPanelGeo, envHorizonMat);
    horizonCard.position.set(0, 2.2, -8.8);
    horizonCard.lookAt(0, 2, 0);

    roomEnv.add(zenithPanel, sunCard, rimCard, horizonCard);
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = this.isSoftwareGl ? 0.95 : 1.15;

    envPanelGeo.dispose();
    envZenithGeo.dispose();
    envZenithMat.dispose();
    envSunMat.dispose();
    envRimMat.dispose();
    envHorizonMat.dispose();
    roomEnv.dispose();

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
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl);

    this.skyDome = createPhysicalSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.hemiLight = new THREE.HemisphereLight(0x7ca7d9, 0x5c4d42, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd6aa, 3.1);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 2200;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    for (const lx of [-36, 0, 36]) {
      const pLight = new THREE.PointLight(0xffb45c, 2200, 120, 1.8);
      pLight.position.set(lx, 22, 24);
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
      this.config.blueprintMode
    );

    if (!this.isSoftwareGl) {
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
      // Exact Isometric Projection: 45° azimuth, arcsin(1/sqrt(3)) ≈ 35.264° elevation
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
      // 30° / 60° Axonometric architectural projection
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
      // Top-down Orthographic Site Lot & Precinct Plan
      outPos.set(0, isTall ? 1400 : 1000, 0.01);
      outTarget.set(0, 0, 12);
      this.targetOrthoHalfH = 240;
      return;
    }

    if (projMode === 'orthographicElevation') {
      // Pure South Orthographic Facade Elevation
      outPos.set(0, h * 0.48, 900);
      outTarget.set(0, h * 0.48, 0);
      this.targetOrthoHalfH = isTall ? 460 : 270;
      return;
    }

    switch (presetId) {
      case 'lowAngle24mm':
        outPos.set(210, 5.5, 299.81);
        outTarget.set(8, h * (isTall ? 0.46 : 0.5), 0);
        break;
      case 'aerialCrown':
        outPos.set(260, h * 1.15, 280);
        outTarget.set(0, h * 0.8, 0);
        break;
      case 'lobbyPlaza':
        outPos.set(82, 14.0, 158);
        outTarget.set(0, 20, 24);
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
    }

    if (prev.blueprintMode !== next.blueprintMode) {
      this.skyscraper.setBlueprintVisible(next.blueprintMode);
      this.applyLighting(
        next.lightingPreset,
        next.sunAzimuth,
        next.sunAltitude,
        next.blueprintMode
      );
    } else if (
      prev.lightingPreset !== next.lightingPreset ||
      prev.sunAzimuth !== next.sunAzimuth ||
      prev.sunAltitude !== next.sunAltitude
    ) {
      this.applyLighting(
        next.lightingPreset,
        next.sunAzimuth,
        next.sunAltitude,
        next.blueprintMode
      );
    }

    if (prev.autoRotate !== next.autoRotate) {
      this.controls.autoRotate = !this.isSoftwareGl && next.autoRotate;
    }

    this.requestRender();
  }

  private applyLighting(
    presetId: LightingPresetId,
    azimuthDeg: number,
    altitudeDeg: number,
    blueprintMode: boolean
  ) {
    const spec = LIGHTING_PRESETS[presetId];

    const azRad = THREE.MathUtils.degToRad(azimuthDeg);
    const altRad = THREE.MathUtils.degToRad(Math.max(altitudeDeg, 2));
    const dist = 1000;
    const horiz = dist * Math.cos(altRad);

    const sx = horiz * Math.sin(azRad);
    const sz = -horiz * Math.cos(azRad);
    const sy = dist * Math.sin(altRad);

    this.sunLight.position.set(sx, sy, sz);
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

    this.renderer.toneMappingExposure = blueprintMode ? 0.92 : spec.exposure;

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
  }

  private applyExplodedOffsets(factor: number) {
    const gap = this.config.useExactFloorHeight ? 48 : 30;
    for (const tier of this.skyscraper.tiers) {
      tier.group.position.y = tier.baseY + tier.explodeIndex * gap * factor;
    }
  }

  private renderFrame() {
    if (this.config.stereoscopyMode && this.activeCamera instanceof THREE.PerspectiveCamera) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const eyeSep = 3.2;

      _stereoCam.copy(this.activeCamera);
      _stereoCam.getWorldDirection(_camForward);
      _eyeRight.crossVectors(_camForward, this.activeCamera.up).normalize();

      // Left Eye (Red channel)
      _stereoCam.position.copy(this.activeCamera.position).addScaledVector(_eyeRight, -eyeSep * 0.5);
      _stereoCam.lookAt(this.controls.target);
      _stereoCam.updateMatrixWorld();

      this.renderer.autoClear = true;
      gl.colorMask(true, false, false, true);
      this.renderer.render(this.scene, _stereoCam);

      // Right Eye (Cyan channels)
      _stereoCam.position.copy(this.activeCamera.position).addScaledVector(_eyeRight, eyeSep * 0.5);
      _stereoCam.lookAt(this.controls.target);
      _stereoCam.updateMatrixWorld();

      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      gl.colorMask(false, true, true, true);
      this.renderer.render(this.scene, _stereoCam);

      gl.colorMask(true, true, true, true);
      this.renderer.autoClear = true;
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }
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
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;

    this.frameId = requestAnimationFrame((now) => {
      if (this.disposed) return;
      this.renderDirty = false;
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;

      let needsNextFrame = false;

      const explodeDiff = Math.abs(this.currentExploded - this.config.explodedFactor);
      if (explodeDiff > 0.0008) {
        this.currentExploded = this.isSoftwareGl
          ? this.config.explodedFactor
          : THREE.MathUtils.damp(this.currentExploded, this.config.explodedFactor, 7.5, dt);
        this.applyExplodedOffsets(this.currentExploded);
        needsNextFrame = true;
      } else if (this.currentExploded !== this.config.explodedFactor) {
        this.currentExploded = this.config.explodedFactor;
        this.applyExplodedOffsets(this.currentExploded);
      }

      if (this.transitionActive) {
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
      }

      this.renderFrame();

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
    this.renderFrame();
    return this.renderer.domElement.toDataURL('image/png');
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
    this.skyscraper.dispose();
    this.context.dispose();
    this.skyDome.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
