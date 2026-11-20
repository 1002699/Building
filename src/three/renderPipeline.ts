import * as THREE from 'three';

/**
 * Low-discrepancy Halton quasi-Monte Carlo sequence generator for sub-pixel anti-aliasing
 * and stochastic solar-disc soft shadow accumulation.
 */
export function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const ACCUMULATE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tCurrent;
  uniform sampler2D tHistory;
  uniform float uWeight;

  void main() {
    vec4 curr = texture2D(tCurrent, vUv);
    vec4 hist = texture2D(tHistory, vUv);
    gl_FragColor = mix(hist, curr, uWeight);
  }
`;

// Multi-scale À-Trous edge-preserving bilateral denoiser in linear HDR space
const ATROUS_DENOISE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  uniform float uStepSize;
  uniform float uColorSigma;

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec3 center = texture2D(tInput, vUv).rgb;
    float centerL = luma(center);
    // Adaptive variance tolerance so crisp architectural mullions & bevels stay razor sharp
    float sigma = max(0.025, uColorSigma * (0.35 + centerL * 0.65));
    float invTwoSigma2 = 1.0 / (2.0 * sigma * sigma);

    // 3x3 B3-spline à-trous kernel
    float kw[3];
    kw[0] = 0.25;
    kw[1] = 0.5;
    kw[2] = 0.25;

    vec3 sum = vec3(0.0);
    float wSum = 0.0;

    for (int dy = -1; dy <= 1; dy++) {
      for (int dx = -1; dx <= 1; dx++) {
        vec2 offset = vec2(float(dx), float(dy)) * uTexelSize * uStepSize;
        vec3 s = texture2D(tInput, vUv + offset).rgb;
        vec3 diff = s - center;
        float dist2 = dot(diff, diff);
        float wColor = exp(-dist2 * invTwoSigma2);
        float wSpatial = kw[dx + 1] * kw[dy + 1];
        float w = wColor * wSpatial;
        sum += s * w;
        wSum += w;
      }
    }

    gl_FragColor = vec4(sum / max(wSum, 1e-5), 1.0);
  }
`;

// ACEScg AP1 Color Space Transform + RRT/ODT Filmic Tone Mapping + Subtle Architectural Bloom
const ACESCG_OUTPUT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  uniform float uExposure;
  uniform float uBloomStrength;

  // Linear sRGB (Rec.709) -> ACEScg (AP1) primaries
  const mat3 SRGB_TO_ACESCG = mat3(
    0.613097, 0.070194, 0.020616,
    0.339523, 0.916354, 0.109570,
    0.047379, 0.013452, 0.869815
  );

  // ACEScg (AP1) -> Linear sRGB (Rec.709) primaries
  const mat3 ACESCG_TO_SRGB = mat3(
     1.705051, -0.130256, -0.024003,
    -0.621792,  1.140805, -0.128969,
    -0.083259, -0.010548,  1.152972
  );

  vec3 rrtAndOdtFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 hdr = texture2D(tInput, vUv).rgb;

    // Subtle 8-tap soft highlight bloom on 3000K lobby coffers, solar metal glints & crown beacons
    if (uBloomStrength > 0.001) {
      vec3 bloom = vec3(0.0);
      float r1 = 2.5;
      float r2 = 5.5;
      vec2 dirs[8];
      dirs[0] = vec2( 1.0,  0.0);
      dirs[1] = vec2(-1.0,  0.0);
      dirs[2] = vec2( 0.0,  1.0);
      dirs[3] = vec2( 0.0, -1.0);
      dirs[4] = vec2( 0.707,  0.707);
      dirs[5] = vec2(-0.707,  0.707);
      dirs[6] = vec2( 0.707, -0.707);
      dirs[7] = vec2(-0.707, -0.707);
      for (int i = 0; i < 8; i++) {
        vec3 s1 = texture2D(tInput, vUv + dirs[i] * uTexelSize * r1).rgb;
        vec3 s2 = texture2D(tInput, vUv + dirs[i] * uTexelSize * r2).rgb;
        bloom += max(s1 - vec3(1.15), vec3(0.0)) * 0.65;
        bloom += max(s2 - vec3(1.35), vec3(0.0)) * 0.35;
      }
      hdr += (bloom / 8.0) * uBloomStrength;
    }

    // Exposure & ACEScg working space Filmic RRT+ODT tone mapping
    vec3 acescg = SRGB_TO_ACESCG * (hdr * uExposure);
    vec3 mappedAces = rrtAndOdtFit(max(acescg, vec3(0.0)));
    vec3 linearSrgb = clamp(ACESCG_TO_SRGB * mappedAces, 0.0, 1.0);
    vec3 displayColor = linearToSrgb(linearSrgb);

    gl_FragColor = vec4(displayColor, 1.0);
  }
`;

// Physically weighted Architectural Depth of Field (Linear HDR Bokeh + Scheimpflug Tilt-Shift Plane)
// Runs after accumulation/denoising and BEFORE ACEScg tone mapping so distant speculars form true optical bokeh
const DOF_BOKEH_FRAG = /* glsl */ `
  precision highp float;
  #include <packing>

  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexelSize;
  uniform mat4 uInvProjection;
  uniform mat4 uCameraWorld;
  uniform vec3 uCameraPos;
  uniform vec3 uFocusPoint;
  uniform vec3 uHorizForward;
  uniform float uFocusDistance;
  uniform float uFocusRange;
  uniform float uAperture;
  uniform float uMaxBlurPx;
  uniform float uScheimpflugBlend;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform int uTapCount;

  const float GOLDEN_ANGLE = 2.39996323;

  float getLinearDepth(vec2 uv, out float rawDepth, out float focalMetric) {
    rawDepth = unpackRGBAToDepth(texture2D(tDepth, uv));
    if (rawDepth >= 0.9992) {
      focalMetric = uCameraFar;
      return uCameraFar;
    }
    float viewZ = -perspectiveDepthToViewZ(rawDepth, uCameraNear, uCameraFar);

    // Reconstruct world position to support Scheimpflug vertical focal plane
    // (keeps the entire 100-story vertical shaft sharp while blurring distant urban context)
    vec4 ndc = vec4(uv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
    vec4 viewPos = uInvProjection * ndc;
    float invW = 1.0 / (abs(viewPos.w) < 1e-5 ? 1e-5 : viewPos.w);
    vec3 worldPos = (uCameraWorld * vec4(viewPos.xyz * invW, 1.0)).xyz;

    float horizPlaneDist = dot(worldPos - uCameraPos, uHorizForward);
    focalMetric = mix(viewZ, horizPlaneDist, uScheimpflugBlend);
    return viewZ;
  }

  // Signed Circle of Confusion: negative = near foreground, positive = far background
  float computeSignedCoC(float rawDepth, float focalMetric) {
    if (rawDepth >= 0.9992) {
      return clamp(uAperture * 0.95, 0.0, 1.0);
    }

    float halfRange = uFocusRange * 0.5;
    float delta = focalMetric - uFocusDistance;

    // Sharp architectural dead-zone enclosing One Meridian's facade & exoskeleton
    if (abs(delta) <= halfRange) {
      return 0.0;
    }

    if (delta > 0.0) {
      // Far background (distant urban context & outer skyline)
      float farExcess = delta - halfRange;
      float normFar = farExcess / max(focalMetric * 0.72, 1.0);
      return clamp(pow(normFar, 0.85) * uAperture * 2.55, 0.0, 1.0);
    } else {
      // Extreme foreground (close street elements near lens)
      float nearExcess = (-delta) - halfRange * 1.15;
      if (nearExcess <= 0.0) return 0.0;
      float normNear = nearExcess / max(uFocusDistance * 0.85, 1.0);
      return -clamp(normNear * uAperture * 1.45, 0.0, 0.7);
    }
  }

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec3 centerColor = texture2D(tColor, vUv).rgb;
    if (uAperture <= 0.001 || uMaxBlurPx <= 0.25) {
      gl_FragColor = vec4(centerColor, 1.0);
      return;
    }

    float centerRawDepth;
    float centerMetric;
    float centerViewZ = getLinearDepth(vUv, centerRawDepth, centerMetric);
    float centerSignedCoC = computeSignedCoC(centerRawDepth, centerMetric);
    float centerCoC = abs(centerSignedCoC);

    // Compute gather radius: allow out-of-focus foreground to scatter slightly over sharp edges
    float gatherRadius = max(centerCoC, 0.14) * uMaxBlurPx;
    if (centerCoC < 0.012 && centerRawDepth < 0.9992) {
      // Quick check if any immediate neighbor is strongly blurred foreground; otherwise fast path
      gatherRadius = uMaxBlurPx * 0.18;
    }

    vec3 accum = centerColor;
    float wSum = 1.0;

    float invTaps = 1.0 / float(uTapCount);

    for (int i = 0; i < 32; i++) {
      if (i >= uTapCount) break;

      float fi = float(i) + 0.5;
      float r = sqrt(fi * invTaps);
      float theta = fi * GOLDEN_ANGLE;
      vec2 offset = vec2(cos(theta), sin(theta)) * (r * gatherRadius) * uTexelSize;
      vec2 sampleUv = clamp(vUv + offset, uTexelSize * 0.5, 1.0 - uTexelSize * 0.5);

      float sRawDepth;
      float sMetric;
      float sViewZ = getLinearDepth(sampleUv, sRawDepth, sMetric);
      float sSignedCoC = computeSignedCoC(sRawDepth, sMetric);
      float sCoC = abs(sSignedCoC);

      // Depth-aware bilateral leak prevention:
      // 1) If center is sharp (skyscraper edge), reject blurred background taps behind it
      // 2) If center is blurred background (distant context), reject sharp foreground taps in front
      float w = 0.0;
      bool sampleInFront = sViewZ < centerViewZ - 14.0;
      bool sampleBehind = sViewZ > centerViewZ + 14.0;

      if (centerCoC < 0.05) {
        // Sharp subject pixel: only allow genuine out-of-focus foreground bleed
        if (sampleInFront && sSignedCoC < -0.14) {
          float reach = sCoC * uMaxBlurPx;
          float tapDist = r * gatherRadius;
          w = smoothstep(reach + 1.5, max(0.0, reach - 2.0), tapDist) * sCoC;
        }
      } else {
        // Out-of-focus pixel (background urban context or near foreground)
        float tapDist = r * gatherRadius;
        float effCoC = sampleInFront ? max(centerCoC, sCoC) : min(centerCoC, sCoC);
        if (sampleInFront && sCoC < centerCoC * 0.45) {
          // Sharp tower silhouette occluding distant blurred context — reject to prevent dark/bright halo
          w = 0.0;
        } else if (sampleBehind && centerSignedCoC < 0.0) {
          w = 0.35 * smoothstep(centerCoC * uMaxBlurPx + 1.5, 0.0, tapDist);
        } else {
          float discRadius = max(effCoC * uMaxBlurPx, 0.5);
          w = smoothstep(discRadius + 1.5, max(0.0, discRadius - 1.5), tapDist);
          // Smoothly attenuate by sample CoC so crisp foreground silhouettes stay clean
          w *= smoothstep(0.0, 0.16, effCoC);
        }
      }

      if (w > 0.001) {
        vec3 sColor = texture2D(tColor, sampleUv).rgb;
        // Optical HDR bokeh highlight boost (sun glints & warm window highlights form crisp discs)
        float highlightBoost = 1.0 + clamp(luma(sColor) - 0.95, 0.0, 3.0) * 0.42;
        float finalW = w * highlightBoost;
        accum += sColor * finalW;
        wSum += finalW;
      }
    }

    gl_FragColor = vec4(accum / max(wSum, 1e-5), 1.0);
  }
`;

export interface DofParams {
  enabled: boolean;
  aperture: number;
  focusDistance: number;
  focusRange: number;
  focusPoint: THREE.Vector3;
  cameraPos: THREE.Vector3;
  horizForward: THREE.Vector3;
  scheimpflugBlend: number;
  maxBlurPx: number;
  taps: number;
}

export interface Render4KOptions {
  width: number;
  height: number;
  samples: number;
  aiDenoiser: boolean;
  exposure: number;
  dof?: DofParams;
  excludeFromDepth?: THREE.Object3D[];
  onProgress?: (sample: number, total: number, phase: 'rendering4k' | 'denoising') => void;
  applySamplePerturbation: (sampleIdx: number, totalSamples: number) => void;
  restorePerturbation: () => void;
}

export class ProductionRenderPipeline {
  private renderer: THREE.WebGLRenderer;
  private width: number;
  private height: number;
  private useMsaa: boolean;

  private sampleTarget: THREE.WebGLRenderTarget;
  private accumTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private denoiseTarget: THREE.WebGLRenderTarget;
  private depthTarget: THREE.WebGLRenderTarget;
  private dofTarget: THREE.WebGLRenderTarget;
  private readIdx = 0;
  private sampleCount = 0;
  private depthDirty = true;

  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private quadGeo: THREE.PlaneGeometry;
  private quadMesh: THREE.Mesh;

  private depthOverrideMat: THREE.MeshDepthMaterial;
  private accumMat: THREE.ShaderMaterial;
  private denoiseMat: THREE.ShaderMaterial;
  private dofMat: THREE.ShaderMaterial;
  private outputMat: THREE.ShaderMaterial;
  private prevClearColor = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.useMsaa = renderer.capabilities.isWebGL2;

    this.sampleTarget = this.createHdrTarget(this.width, this.height, this.useMsaa ? 4 : 0);
    this.accumTargets = [
      this.createHdrTarget(this.width, this.height, 0),
      this.createHdrTarget(this.width, this.height, 0),
    ];
    this.denoiseTarget = this.createHdrTarget(this.width, this.height, 0);
    this.depthTarget = this.createDepthTarget(this.width, this.height);
    this.dofTarget = this.createHdrTarget(this.width, this.height, 0);

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.depthOverrideMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide,
      blending: THREE.NoBlending,
    });

    this.accumMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ACCUMULATE_FRAG,
      uniforms: {
        tCurrent: { value: null },
        tHistory: { value: null },
        uWeight: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.denoiseMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ATROUS_DENOISE_FRAG,
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uStepSize: { value: 1.0 },
        uColorSigma: { value: 0.14 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.dofMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: DOF_BOKEH_FRAG,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uInvProjection: { value: new THREE.Matrix4() },
        uCameraWorld: { value: new THREE.Matrix4() },
        uCameraPos: { value: new THREE.Vector3() },
        uFocusPoint: { value: new THREE.Vector3() },
        uHorizForward: { value: new THREE.Vector3(0, 0, -1) },
        uFocusDistance: { value: 320.0 },
        uFocusRange: { value: 135.0 },
        uAperture: { value: 0.55 },
        uMaxBlurPx: { value: 14.0 },
        uScheimpflugBlend: { value: 0.9 },
        uCameraNear: { value: 1.0 },
        uCameraFar: { value: 5000.0 },
        uTapCount: { value: 32 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.outputMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ACESCG_OUTPUT_FRAG,
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uExposure: { value: 1.06 },
        uBloomStrength: { value: 0.22 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.outputMat);
    this.quadScene.add(this.quadMesh);
  }

  private createHdrTarget(w: number, h: number, samples: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: samples > 0,
      stencilBuffer: false,
      samples,
    });
  }

  private createDepthTarget(w: number, h: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(w, h, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });
  }

  private renderSceneDepth(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    target: THREE.WebGLRenderTarget,
    excludeFromDepth?: THREE.Object3D[]
  ) {
    const prevOverride = scene.overrideMaterial;
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this.prevClearColor);

    const hiddenStates: boolean[] = [];
    if (excludeFromDepth) {
      for (let i = 0; i < excludeFromDepth.length; i++) {
        hiddenStates.push(excludeFromDepth[i].visible);
        excludeFromDepth[i].visible = false;
      }
    }

    scene.overrideMaterial = this.depthOverrideMat;
    scene.background = null;
    scene.fog = null;

    this.renderer.setClearColor(0xffffff, 1.0);
    this.renderer.setRenderTarget(target);
    this.renderer.clear(true, true, false);
    this.renderer.render(scene, camera);

    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
    scene.fog = prevFog;
    this.renderer.setClearColor(this.prevClearColor, prevAlpha);

    if (excludeFromDepth) {
      for (let i = 0; i < excludeFromDepth.length; i++) {
        excludeFromDepth[i].visible = hiddenStates[i];
      }
    }
  }

  private applyDofPass(
    colorTex: THREE.Texture,
    depthTex: THREE.Texture,
    camera: THREE.PerspectiveCamera,
    dof: DofParams,
    outTarget: THREE.WebGLRenderTarget,
    w: number,
    h: number
  ) {
    const u = this.dofMat.uniforms;
    u.tColor.value = colorTex;
    u.tDepth.value = depthTex;
    u.uTexelSize.value.set(1 / w, 1 / h);
    u.uInvProjection.value.copy(camera.projectionMatrixInverse);
    u.uCameraWorld.value.copy(camera.matrixWorld);
    u.uCameraPos.value.copy(dof.cameraPos);
    u.uFocusPoint.value.copy(dof.focusPoint);
    u.uHorizForward.value.copy(dof.horizForward);
    u.uFocusDistance.value = dof.focusDistance;
    u.uFocusRange.value = dof.focusRange;
    u.uAperture.value = dof.aperture;
    // Normalize pixel blur radius to vertical resolution so 4K & viewport match identically
    u.uMaxBlurPx.value = dof.maxBlurPx * (h / 1080);
    u.uScheimpflugBlend.value = dof.scheimpflugBlend;
    u.uCameraNear.value = camera.near;
    u.uCameraFar.value = camera.far;
    u.uTapCount.value = dof.taps;

    this.quadMesh.material = this.dofMat;
    this.renderer.setRenderTarget(outTarget);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  public getSampleCount(): number {
    return this.sampleCount;
  }

  public resetAccumulation() {
    this.sampleCount = 0;
    this.depthDirty = true;
  }

  public setSize(width: number, height: number) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.sampleTarget.setSize(w, h);
    this.accumTargets[0].setSize(w, h);
    this.accumTargets[1].setSize(w, h);
    this.denoiseTarget.setSize(w, h);
    this.depthTarget.setSize(w, h);
    this.dofTarget.setSize(w, h);
    this.denoiseMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.dofMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.outputMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.resetAccumulation();
  }

  /**
   * Renders one stochastic jittered HDR sample into the ping-pong accumulation buffer,
   * optionally runs the edge-preserving À-Trous bilateral denoiser + linear-HDR Depth of Field,
   * and presents via ACEScg ODT.
   */
  public renderAccumulatedSample(params: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    aiDenoiser: boolean;
    exposure: number;
    enableJitter: boolean;
    dof?: DofParams;
    excludeFromDepth?: THREE.Object3D[];
  }) {
    const { scene, camera, aiDenoiser, exposure, enableJitter, dof, excludeFromDepth } = params;
    const prevToneMapping = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;

    const nextSample = this.sampleCount + 1;
    const useDof = Boolean(dof?.enabled && camera instanceof THREE.PerspectiveCamera);

    // 0. Render linear depth buffer once per static camera pose (reused across samples 2..N)
    if (useDof && (this.depthDirty || nextSample === 1) && camera instanceof THREE.PerspectiveCamera) {
      camera.updateMatrixWorld();
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      this.renderSceneDepth(scene, camera, this.depthTarget, excludeFromDepth);
      this.depthDirty = false;
    }

    // Apply Halton (2, 3) sub-pixel projection jitter for multi-sample anti-aliasing
    const origM8 = camera.projectionMatrix.elements[8];
    const origM9 = camera.projectionMatrix.elements[9];
    if (enableJitter && nextSample > 1) {
      const jx = (halton(nextSample, 2) - 0.5) * (2.0 / this.width);
      const jy = (halton(nextSample, 3) - 0.5) * (2.0 / this.height);
      camera.projectionMatrix.elements[8] = origM8 + jx;
      camera.projectionMatrix.elements[9] = origM9 + jy;
    }

    // 1. Render linear HDR scene into MSAA sample target
    this.renderer.setRenderTarget(this.sampleTarget);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    // Restore unjittered projection matrix immediately
    camera.projectionMatrix.elements[8] = origM8;
    camera.projectionMatrix.elements[9] = origM9;

    // 2. Accumulate into ping-pong HDR history buffer
    const writeIdx = 1 - this.readIdx;
    const readTarget = this.accumTargets[this.readIdx];
    const writeTarget = this.accumTargets[writeIdx];

    this.accumMat.uniforms.tCurrent.value = this.sampleTarget.texture;
    this.accumMat.uniforms.tHistory.value = readTarget.texture;
    this.accumMat.uniforms.uWeight.value = 1.0 / nextSample;

    this.quadMesh.material = this.accumMat;
    this.renderer.setRenderTarget(writeTarget);
    this.renderer.render(this.quadScene, this.quadCamera);

    this.readIdx = writeIdx;
    this.sampleCount = nextSample;

    // 3. Optional Edge-Preserving À-Trous Bilateral Denoiser Pass
    let displayTexture = writeTarget.texture;
    if (aiDenoiser && nextSample >= 2) {
      const sigma = THREE.MathUtils.lerp(0.18, 0.065, Math.min(1, nextSample / 48));
      this.denoiseMat.uniforms.tInput.value = writeTarget.texture;
      this.denoiseMat.uniforms.uTexelSize.value.set(1 / this.width, 1 / this.height);
      this.denoiseMat.uniforms.uStepSize.value = 1.0;
      this.denoiseMat.uniforms.uColorSigma.value = sigma;
      this.quadMesh.material = this.denoiseMat;
      this.renderer.setRenderTarget(this.denoiseTarget);
      this.renderer.render(this.quadScene, this.quadCamera);
      displayTexture = this.denoiseTarget.texture;
    }

    // 4. Optional Linear-HDR Architectural Depth of Field Pass (before ACEScg tone mapping)
    if (useDof && dof && camera instanceof THREE.PerspectiveCamera) {
      this.applyDofPass(
        displayTexture,
        this.depthTarget.texture,
        camera,
        dof,
        this.dofTarget,
        this.width,
        this.height
      );
      displayTexture = this.dofTarget.texture;
    }

    // 5. ACEScg Filmic Tone Mapping + Optical Bloom to Screen
    this.outputMat.uniforms.tInput.value = displayTexture;
    this.outputMat.uniforms.uTexelSize.value.set(1 / this.width, 1 / this.height);
    this.outputMat.uniforms.uExposure.value = exposure;
    this.outputMat.uniforms.uBloomStrength.value = 0.22;
    this.quadMesh.material = this.outputMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);

    this.renderer.toneMapping = prevToneMapping;
  }

  /**
   * Renders a full off-screen 3840x2160 (4K UHD) ACEScg accumulated & AI-denoised image
   * in non-blocking animation-frame slices so the UI stays responsive.
   */
  public async renderProduction4K(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
    opts: Render4KOptions
  ): Promise<string> {
    const gl = this.renderer.getContext();
    const maxRb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    const maxDim = Math.min(maxRb, maxTex);
    const scaleDown = opts.width > maxDim ? maxDim / opts.width : 1;
    const outW = Math.floor(opts.width * scaleDown);
    const outH = Math.floor(opts.height * scaleDown);

    // Temporarily match camera aspect to 16:9 (3840x2160)
    const prevPerspAspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1;
    const prevOrtho =
      camera instanceof THREE.OrthographicCamera
        ? { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom }
        : null;

    const targetAspect = outW / outH;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = targetAspect;
      camera.updateProjectionMatrix();
    } else if (camera instanceof THREE.OrthographicCamera) {
      const halfH = (camera.top - camera.bottom) * 0.5;
      camera.left = -halfH * targetAspect;
      camera.right = halfH * targetAspect;
      camera.updateProjectionMatrix();
    }

    const prevToneMapping = this.renderer.toneMapping;
    const useDof = Boolean(opts.dof?.enabled && camera instanceof THREE.PerspectiveCamera);
    const sampleTgt = this.createHdrTarget(outW, outH, this.useMsaa ? 4 : 0);
    const accumA = this.createHdrTarget(outW, outH, 0);
    const accumB = this.createHdrTarget(outW, outH, 0);
    const denoiseTgt = this.createHdrTarget(outW, outH, 0);
    const depthTgt = useDof ? this.createDepthTarget(outW, outH) : null;
    const dofTgt = useDof ? this.createHdrTarget(outW, outH, 0) : null;
    const finalLdrTgt = new THREE.WebGLRenderTarget(outW, outH, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    const accumPair: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] = [accumA, accumB];
    let rIdx = 0;

    try {
      this.renderer.toneMapping = THREE.NoToneMapping;

      // Capture 4K depth pass once before jittered accumulation
      if (useDof && depthTgt && camera instanceof THREE.PerspectiveCamera) {
        camera.updateMatrixWorld();
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        this.renderSceneDepth(scene, camera, depthTgt, opts.excludeFromDepth);
      }

      const origM8 = camera.projectionMatrix.elements[8];
      const origM9 = camera.projectionMatrix.elements[9];

      const batchSize = 2;
      for (let s = 1; s <= opts.samples; s++) {
        opts.applySamplePerturbation(s, opts.samples);

        const jx = s > 1 ? (halton(s, 2) - 0.5) * (2.0 / outW) : 0;
        const jy = s > 1 ? (halton(s, 3) - 0.5) * (2.0 / outH) : 0;
        camera.projectionMatrix.elements[8] = origM8 + jx;
        camera.projectionMatrix.elements[9] = origM9 + jy;

        this.renderer.setRenderTarget(sampleTgt);
        this.renderer.clear();
        this.renderer.render(scene, camera);

        camera.projectionMatrix.elements[8] = origM8;
        camera.projectionMatrix.elements[9] = origM9;

        const wIdx = 1 - rIdx;
        this.accumMat.uniforms.tCurrent.value = sampleTgt.texture;
        this.accumMat.uniforms.tHistory.value = accumPair[rIdx].texture;
        this.accumMat.uniforms.uWeight.value = 1.0 / s;

        this.quadMesh.material = this.accumMat;
        this.renderer.setRenderTarget(accumPair[wIdx]);
        this.renderer.render(this.quadScene, this.quadCamera);
        rIdx = wIdx;

        if (s % batchSize === 0 || s === opts.samples) {
          opts.onProgress?.(s, opts.samples, 'rendering4k');
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
      }

      opts.restorePerturbation();

      // Two-pass À-Trous Edge-Preserving AI Denoiser (step 1 + step 2)
      let sourceTex = accumPair[rIdx].texture;
      if (opts.aiDenoiser) {
        opts.onProgress?.(opts.samples, opts.samples, 'denoising');
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        this.denoiseMat.uniforms.uTexelSize.value.set(1 / outW, 1 / outH);
        this.denoiseMat.uniforms.tInput.value = sourceTex;
        this.denoiseMat.uniforms.uStepSize.value = 1.0;
        this.denoiseMat.uniforms.uColorSigma.value = 0.08;
        this.quadMesh.material = this.denoiseMat;
        this.renderer.setRenderTarget(denoiseTgt);
        this.renderer.render(this.quadScene, this.quadCamera);

        const nextTarget = accumPair[1 - rIdx];
        this.denoiseMat.uniforms.tInput.value = denoiseTgt.texture;
        this.denoiseMat.uniforms.uStepSize.value = 2.0;
        this.denoiseMat.uniforms.uColorSigma.value = 0.055;
        this.renderer.setRenderTarget(nextTarget);
        this.renderer.render(this.quadScene, this.quadCamera);
        sourceTex = nextTarget.texture;
      }

      // 4K Architectural Linear-HDR Depth of Field Pass
      if (useDof && depthTgt && dofTgt && opts.dof && camera instanceof THREE.PerspectiveCamera) {
        this.applyDofPass(
          sourceTex,
          depthTgt.texture,
          camera,
          { ...opts.dof, taps: 32 },
          dofTgt,
          outW,
          outH
        );
        sourceTex = dofTgt.texture;
      }

      // Final ACEScg Filmic Output + Optical Bloom into 4K LDR target
      this.outputMat.uniforms.tInput.value = sourceTex;
      this.outputMat.uniforms.uTexelSize.value.set(1 / outW, 1 / outH);
      this.outputMat.uniforms.uExposure.value = opts.exposure;
      this.outputMat.uniforms.uBloomStrength.value = 0.24;
      this.quadMesh.material = this.outputMat;
      this.renderer.setRenderTarget(finalLdrTgt);
      this.renderer.render(this.quadScene, this.quadCamera);

      // Readback pixels and flip Y into 4K export canvas
      const pixels = new Uint8Array(outW * outH * 4);
      this.renderer.readRenderTargetPixels(finalLdrTgt, 0, 0, outW, outH, pixels);

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = outW;
      exportCanvas.height = outH;
      const ctx = exportCanvas.getContext('2d')!;
      const imgData = ctx.createImageData(outW, outH);
      const rowBytes = outW * 4;
      for (let y = 0; y < outH; y++) {
        const srcRow = (outH - 1 - y) * rowBytes;
        const dstRow = y * rowBytes;
        imgData.data.set(pixels.subarray(srcRow, srcRow + rowBytes), dstRow);
      }
      ctx.putImageData(imgData, 0, 0);

      return exportCanvas.toDataURL('image/png');
    } finally {
      opts.restorePerturbation();
      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = prevToneMapping;

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.aspect = prevPerspAspect;
        camera.updateProjectionMatrix();
      } else if (camera instanceof THREE.OrthographicCamera && prevOrtho) {
        camera.left = prevOrtho.left;
        camera.right = prevOrtho.right;
        camera.top = prevOrtho.top;
        camera.bottom = prevOrtho.bottom;
        camera.updateProjectionMatrix();
      }

      sampleTgt.dispose();
      accumA.dispose();
      accumB.dispose();
      denoiseTgt.dispose();
      depthTgt?.dispose();
      dofTgt?.dispose();
      finalLdrTgt.dispose();
    }
  }

  public dispose() {
    this.sampleTarget.dispose();
    this.accumTargets[0].dispose();
    this.accumTargets[1].dispose();
    this.denoiseTarget.dispose();
    this.depthTarget.dispose();
    this.dofTarget.dispose();
    this.quadGeo.dispose();
    this.depthOverrideMat.dispose();
    this.accumMat.dispose();
    this.denoiseMat.dispose();
    this.dofMat.dispose();
    this.outputMat.dispose();
  }
}
