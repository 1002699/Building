import * as THREE from 'three';

export interface ProceduralTexturePack {
  glassRoughnessMap: THREE.CanvasTexture;
  glassNormalTintMap: THREE.CanvasTexture;
  glassNormalMap: THREE.CanvasTexture;
  brushedMetalRoughnessMap: THREE.CanvasTexture;
  brushedMetalNormalMap: THREE.CanvasTexture;
  concreteAlbedoMap: THREE.CanvasTexture;
  concreteRoughnessMap: THREE.CanvasTexture;
  asphaltAlbedoMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  plazaPaverMap: THREE.CanvasTexture;
  contextFacadeAlbedoMap: THREE.CanvasTexture;
  contextFacadeRoughnessMap: THREE.CanvasTexture;
  helipadDeckMap: THREE.CanvasTexture;
  helipadNormalMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  coquinaAlbedoMap: THREE.CanvasTexture;
  coquinaHeightMap: THREE.CanvasTexture;
  coquinaNormalMap: THREE.CanvasTexture;
  coquinaRoughnessMap: THREE.CanvasTexture;
  muralPaintingMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable tangent-space normal map from a grayscale height canvas using a Sobel filter.
 */
function createNormalCanvasFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const rand = seededRandom(2026);
  const allTextures: THREE.Texture[] = [];

  // ---------------------------------------------------------------------------
  // 1. ARCHITECTURAL UNITIZED CURTAIN-WALL GLASS (1024x1024)
  //    Subtle panel-to-panel tint, 2% reflectivity variation & thermal-bow normal map
  // ---------------------------------------------------------------------------
  const glassSize = 1024;
  const gCols = 16;
  const gRows = 16;
  const cw = glassSize / gCols;
  const ch = glassSize / gRows;

  const glassRoughCanvas = document.createElement('canvas');
  glassRoughCanvas.width = glassSize;
  glassRoughCanvas.height = glassSize;
  const gCtx = glassRoughCanvas.getContext('2d')!;

  const glassTintCanvas = document.createElement('canvas');
  glassTintCanvas.width = glassSize;
  glassTintCanvas.height = glassSize;
  const gtCtx = glassTintCanvas.getContext('2d')!;

  const glassBowCanvas = document.createElement('canvas');
  glassBowCanvas.width = glassSize;
  glassBowCanvas.height = glassSize;
  const gbCtx = glassBowCanvas.getContext('2d')!;

  for (let y = 0; y < gRows; y++) {
    for (let x = 0; x < gCols; x++) {
      // 2% reflectivity/roughness micro-variation between unitized panels
      const roughVal = Math.floor(8 + rand() * 14);
      gCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      gCtx.fillRect(x * cw, y * ch, cw, ch);
      // Structural silicone joint seam
      gCtx.strokeStyle = 'rgb(145,145,145)';
      gCtx.lineWidth = 2;
      gCtx.strokeRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);

      // High-key subtle blue-green panel-to-panel tint variation (preserves transmission clarity)
      const tintShift = (rand() - 0.5) * 14;
      const blueShift = (rand() - 0.5) * 10;
      const r = Math.min(255, Math.max(198, Math.round(218 + tintShift * 0.7)));
      const g = Math.min(255, Math.max(220, Math.round(238 + tintShift * 0.5)));
      const b = Math.min(255, Math.max(230, Math.round(248 + blueShift * 0.6)));
      gtCtx.fillStyle = `rgb(${r},${g},${b})`;
      gtCtx.fillRect(x * cw, y * ch, cw, ch);
      gtCtx.strokeStyle = 'rgb(155,168,176)';
      gtCtx.lineWidth = 1.5;
      gtCtx.strokeRect(x * cw + 0.75, y * ch + 0.75, cw - 1.5, ch - 1.5);

      // Subtle thermal-bow pillowing height per glass pane (realistic curved reflection warp)
      const cx = (x + 0.5) * cw + (rand() - 0.5) * 6;
      const cy = (y + 0.5) * ch + (rand() - 0.5) * 6;
      const convex = rand() > 0.45 ? 1 : -1;
      const peak = Math.round(128 + convex * (26 + rand() * 34));
      const edge = Math.round(128 - convex * 16);
      const bowGrad = gbCtx.createRadialGradient(cx, cy, 2, cx, cy, cw * 0.72);
      bowGrad.addColorStop(0, `rgb(${peak},${peak},${peak})`);
      bowGrad.addColorStop(1, `rgb(${edge},${edge},${edge})`);
      gbCtx.fillStyle = bowGrad;
      gbCtx.fillRect(x * cw, y * ch, cw, ch);
      gbCtx.strokeStyle = 'rgb(128,128,128)';
      gbCtx.lineWidth = 2;
      gbCtx.strokeRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
    }
  }

  const glassRoughnessMap = configureTexture(
    new THREE.CanvasTexture(glassRoughCanvas),
    false,
    maxAnisotropy,
    4,
    12
  );
  const glassNormalTintMap = configureTexture(
    new THREE.CanvasTexture(glassTintCanvas),
    true,
    maxAnisotropy,
    4,
    12
  );
  const glassNormalCanvas = createNormalCanvasFromHeight(glassBowCanvas, 1.35);
  const glassNormalMap = configureTexture(
    new THREE.CanvasTexture(glassNormalCanvas),
    false,
    maxAnisotropy,
    4,
    12
  );
  allTextures.push(glassRoughnessMap, glassNormalTintMap, glassNormalMap);

  // ---------------------------------------------------------------------------
  // 2. SATIN ANODIZED ALUMINUM & CHAMPAGNE BRONZE/TITANIUM BRUSHED MAPS (512x512)
  // ---------------------------------------------------------------------------
  const metalSize = 512;
  const metalHeightCanvas = document.createElement('canvas');
  metalHeightCanvas.width = metalSize;
  metalHeightCanvas.height = metalSize;
  const mhCtx = metalHeightCanvas.getContext('2d')!;
  mhCtx.fillStyle = 'rgb(128,128,128)';
  mhCtx.fillRect(0, 0, metalSize, metalSize);

  const metalRoughCanvas = document.createElement('canvas');
  metalRoughCanvas.width = metalSize;
  metalRoughCanvas.height = metalSize;
  const mrCtx = metalRoughCanvas.getContext('2d')!;
  mrCtx.fillStyle = 'rgb(218,218,218)';
  mrCtx.fillRect(0, 0, metalSize, metalSize);

  // Fine longitudinal brushed striations along V-axis (rib/mullion sweep axis)
  for (let i = 0; i < 1600; i++) {
    const x = rand() * metalSize;
    const w = 0.8 + rand() * 1.8;
    const hVal = Math.floor(104 + rand() * 48);
    mhCtx.fillStyle = `rgba(${hVal},${hVal},${hVal},0.35)`;
    mhCtx.fillRect(x, 0, w, metalSize);

    const rVal = Math.floor(190 + rand() * 58);
    mrCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.32)`;
    mrCtx.fillRect(x, 0, w, metalSize);
  }
  // Subtle panel fabrication seam joints across length
  for (let y = 0; y < metalSize; y += 128) {
    mhCtx.fillStyle = 'rgba(70,70,70,0.45)';
    mhCtx.fillRect(0, y, metalSize, 2);
  }

  const brushedMetalRoughnessMap = configureTexture(
    new THREE.CanvasTexture(metalRoughCanvas),
    false,
    maxAnisotropy,
    2,
    8
  );
  const brushedMetalNormalCanvas = createNormalCanvasFromHeight(metalHeightCanvas, 1.45);
  const brushedMetalNormalMap = configureTexture(
    new THREE.CanvasTexture(brushedMetalNormalCanvas),
    false,
    maxAnisotropy,
    2,
    8
  );
  allTextures.push(brushedMetalRoughnessMap, brushedMetalNormalMap);

  // ---------------------------------------------------------------------------
  // 3. POROUS COQUINA SHELL-LIMESTONE (1024x1024 Albedo + Height/Displacement + Normal + Roughness)
  // ---------------------------------------------------------------------------
  const coqSize = 1024;
  const coqAlbedoCanvas = document.createElement('canvas');
  coqAlbedoCanvas.width = coqSize;
  coqAlbedoCanvas.height = coqSize;
  const qaCtx = coqAlbedoCanvas.getContext('2d')!;

  const coqHeightCanvas = document.createElement('canvas');
  coqHeightCanvas.width = coqSize;
  coqHeightCanvas.height = coqSize;
  const qhCtx = coqHeightCanvas.getContext('2d')!;

  const coqRoughCanvas = document.createElement('canvas');
  coqRoughCanvas.width = coqSize;
  coqRoughCanvas.height = coqSize;
  const qrCtx = coqRoughCanvas.getContext('2d')!;

  qaCtx.fillStyle = '#ddd0bc';
  qaCtx.fillRect(0, 0, coqSize, coqSize);
  qhCtx.fillStyle = 'rgb(168,168,168)';
  qhCtx.fillRect(0, 0, coqSize, coqSize);
  qrCtx.fillStyle = 'rgb(208,208,208)';
  qrCtx.fillRect(0, 0, coqSize, coqSize);

  // Sedimentary horizontal mineral bedding veins
  for (let y = 0; y < coqSize; y += 3) {
    const wave = Math.sin(y * 0.032) * 8 + Math.cos(y * 0.09) * 4;
    const tone = Math.round(212 + wave + (rand() - 0.5) * 10);
    qaCtx.fillStyle = `rgba(${tone},${tone - 13},${tone - 30},0.35)`;
    qaCtx.fillRect(0, y, coqSize, 3);

    const hBand = Math.round(166 + wave * 1.4);
    qhCtx.fillStyle = `rgba(${hBand},${hBand},${hBand},0.3)`;
    qhCtx.fillRect(0, y, coqSize, 3);
  }

  // Ashlar architectural limestone course joints (subtle carved reveals)
  const courseH = 128;
  for (let row = 0; row < coqSize / courseH; row++) {
    const y = row * courseH;
    qaCtx.fillStyle = 'rgba(116, 102, 84, 0.5)';
    qaCtx.fillRect(0, y, coqSize, 3);
    qhCtx.fillStyle = 'rgb(76,76,76)';
    qhCtx.fillRect(0, y, coqSize, 4);
    qrCtx.fillStyle = 'rgb(245,245,245)';
    qrCtx.fillRect(0, y, coqSize, 4);

    const offset = (row % 2) * 128;
    for (let x = offset; x < coqSize; x += 256) {
      qaCtx.fillRect(x, y, 3, courseH);
      qhCtx.fillRect(x, y, 4, courseH);
      qrCtx.fillRect(x, y, 4, courseH);
    }
  }

  // Embedded fossilized shell fragments (raised light calcite flecks)
  for (let i = 0; i < 6500; i++) {
    const cx = rand() * coqSize;
    const cy = rand() * coqSize;
    const rx = 2.0 + rand() * 7.5;
    const ry = 1.0 + rand() * 3.0;
    const rot = (rand() - 0.5) * 0.7;
    const lum = Math.floor(205 + rand() * 42);

    qaCtx.fillStyle = `rgba(${lum},${lum - 11},${lum - 26},0.55)`;
    qaCtx.beginPath();
    qaCtx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    qaCtx.fill();

    const hVal = Math.floor(196 + rand() * 52);
    qhCtx.fillStyle = `rgba(${hVal},${hVal},${hVal},0.55)`;
    qhCtx.beginPath();
    qhCtx.ellipse(cx, cy, rx * 0.9, ry * 0.9, rot, 0, Math.PI * 2);
    qhCtx.fill();

    // Fossilized calcite rims are slightly smoother
    qrCtx.fillStyle = 'rgba(155,155,155,0.45)';
    qrCtx.beginPath();
    qrCtx.ellipse(cx, cy, rx * 0.8, ry * 0.8, rot, 0, Math.PI * 2);
    qrCtx.fill();
  }

  // Deep porous coquina cavities (dark recessed pits driving bump & vertex displacement)
  for (let i = 0; i < 4200; i++) {
    const cx = rand() * coqSize;
    const cy = rand() * coqSize;
    const rx = 1.6 + rand() * 6.8;
    const ry = 1.1 + rand() * 3.6;
    const rot = (rand() - 0.5) * 0.9;
    const depth = rand();

    // Recessed darkened cavity interior
    const dark = Math.floor(82 + depth * 56);
    qaCtx.fillStyle = `rgba(${dark},${dark - 12},${dark - 24},0.72)`;
    qaCtx.beginPath();
    qaCtx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    qaCtx.fill();

    // Deep height trough for displacement & crisp normal cavity edge
    const hPit = Math.floor(18 + depth * 64);
    const pitGrad = qhCtx.createRadialGradient(cx, cy, 0.2, cx, cy, rx);
    pitGrad.addColorStop(0, `rgba(${hPit},${hPit},${hPit},0.95)`);
    pitGrad.addColorStop(1, 'rgba(140,140,140,0.0)');
    qhCtx.fillStyle = pitGrad;
    qhCtx.beginPath();
    qhCtx.ellipse(cx, cy, rx * 1.15, ry * 1.15, rot, 0, Math.PI * 2);
    qhCtx.fill();

    // Cavities are fully rough/matte
    qrCtx.fillStyle = 'rgba(250,250,250,0.85)';
    qrCtx.beginPath();
    qrCtx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    qrCtx.fill();
  }

  const coquinaAlbedoMap = configureTexture(
    new THREE.CanvasTexture(coqAlbedoCanvas),
    true,
    maxAnisotropy,
    6,
    2
  );
  const coquinaHeightMap = configureTexture(
    new THREE.CanvasTexture(coqHeightCanvas),
    false,
    maxAnisotropy,
    6,
    2
  );
  const coquinaNormalCanvas = createNormalCanvasFromHeight(coqHeightCanvas, 3.2);
  const coquinaNormalMap = configureTexture(
    new THREE.CanvasTexture(coquinaNormalCanvas),
    false,
    maxAnisotropy,
    6,
    2
  );
  const coquinaRoughnessMap = configureTexture(
    new THREE.CanvasTexture(coqRoughCanvas),
    false,
    maxAnisotropy,
    6,
    2
  );
  allTextures.push(coquinaAlbedoMap, coquinaHeightMap, coquinaNormalMap, coquinaRoughnessMap);

  // ---------------------------------------------------------------------------
  // 4. PODIUM ARCHITECTURAL CONCRETE
  // ---------------------------------------------------------------------------
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 512;
  concCanvas.height = 512;
  const cCtx = concCanvas.getContext('2d')!;
  cCtx.fillStyle = '#8b8985';
  cCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6000; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const sz = 1 + rand() * 5;
    const lum = Math.floor(120 + rand() * 34);
    cCtx.fillStyle = `rgba(${lum},${lum - 2},${lum - 5},0.22)`;
    cCtx.fillRect(px, py, sz, sz);
  }
  cCtx.strokeStyle = 'rgba(72, 70, 67, 0.45)';
  cCtx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(512, y);
    cCtx.stroke();
  }
  const concreteAlbedoMap = configureTexture(
    new THREE.CanvasTexture(concCanvas),
    true,
    maxAnisotropy,
    2,
    4
  );
  allTextures.push(concreteAlbedoMap);

  const concRoughCanvas = document.createElement('canvas');
  concRoughCanvas.width = 512;
  concRoughCanvas.height = 512;
  const crCtx = concRoughCanvas.getContext('2d')!;
  crCtx.fillStyle = 'rgb(178,178,178)';
  crCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const lum = Math.floor(155 + rand() * 48);
    crCtx.fillStyle = `rgba(${lum},${lum},${lum},0.3)`;
    crCtx.fillRect(px, py, 3, 3);
  }
  const concreteRoughnessMap = configureTexture(
    new THREE.CanvasTexture(concRoughCanvas),
    false,
    maxAnisotropy,
    2,
    4
  );
  allTextures.push(concreteRoughnessMap);

  // ---------------------------------------------------------------------------
  // 5. GROUND ASPHALT ALBEDO & ROUGHNESS MAP
  // ---------------------------------------------------------------------------
  const aspCanvas = document.createElement('canvas');
  aspCanvas.width = 512;
  aspCanvas.height = 512;
  const aCtx = aspCanvas.getContext('2d')!;
  aCtx.fillStyle = '#26282c';
  aCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const g = Math.floor(28 + rand() * 28);
    aCtx.fillStyle = `rgb(${g},${g + 1},${g + 3})`;
    aCtx.fillRect(px, py, 2, 2);
  }
  const asphaltAlbedoMap = configureTexture(
    new THREE.CanvasTexture(aspCanvas),
    true,
    maxAnisotropy,
    28,
    28
  );
  allTextures.push(asphaltAlbedoMap);

  const aspRoughCanvas = document.createElement('canvas');
  aspRoughCanvas.width = 512;
  aspRoughCanvas.height = 512;
  const arCtx = aspRoughCanvas.getContext('2d')!;
  arCtx.fillStyle = 'rgb(195,195,195)';
  arCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const sz = 4 + rand() * 14;
    const lum = Math.floor(155 + rand() * 70);
    arCtx.fillStyle = `rgba(${lum},${lum},${lum},0.18)`;
    arCtx.fillRect(px, py, sz, sz);
  }
  const asphaltRoughnessMap = configureTexture(
    new THREE.CanvasTexture(aspRoughCanvas),
    false,
    maxAnisotropy,
    28,
    28
  );
  allTextures.push(asphaltRoughnessMap);

  // ---------------------------------------------------------------------------
  // 6. GRANITE PLAZA PAVERS
  // ---------------------------------------------------------------------------
  const paverCanvas = document.createElement('canvas');
  paverCanvas.width = 512;
  paverCanvas.height = 512;
  const pCtx = paverCanvas.getContext('2d')!;
  pCtx.fillStyle = '#62615e';
  pCtx.fillRect(0, 0, 512, 512);
  const pCols = 8;
  const pRows = 8;
  const pw = 512 / pCols;
  const ph = 512 / pRows;
  for (let y = 0; y < pRows; y++) {
    for (let x = 0; x < pCols; x++) {
      const lum = Math.floor(92 + rand() * 18);
      pCtx.fillStyle = `rgb(${lum + 2},${lum},${lum - 3})`;
      pCtx.fillRect(x * pw + 1, y * ph + 1, pw - 2, ph - 2);
    }
  }
  const plazaPaverMap = configureTexture(
    new THREE.CanvasTexture(paverCanvas),
    true,
    maxAnisotropy,
    10,
    8
  );
  allTextures.push(plazaPaverMap);

  // ---------------------------------------------------------------------------
  // 7. CONTEXT MID-RISE ARCHITECTURAL FACADE
  // ---------------------------------------------------------------------------
  const ctxCanvas = document.createElement('canvas');
  ctxCanvas.width = 512;
  ctxCanvas.height = 512;
  const cfCtx = ctxCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#5c6169';
  cfCtx.fillRect(0, 0, 512, 512);

  const fCols = 12;
  const fRows = 16;
  const fw = 512 / fCols;
  const fh = 512 / fRows;
  for (let r = 0; r < fRows; r++) {
    for (let c = 0; c < fCols; c++) {
      const lit = rand() > 0.72;
      if (lit) {
        cfCtx.fillStyle = `rgb(${115 + Math.floor(rand() * 40)}, ${105 + Math.floor(rand() * 30)}, ${82 + Math.floor(rand() * 20)})`;
      } else {
        const b = Math.floor(42 + rand() * 20);
        cfCtx.fillStyle = `rgb(${b},${b + 8},${b + 16})`;
      }
      cfCtx.fillRect(c * fw + 4, r * fh + 6, fw - 8, fh - 11);
    }
  }
  const contextFacadeAlbedoMap = configureTexture(
    new THREE.CanvasTexture(ctxCanvas),
    true,
    maxAnisotropy,
    2,
    4
  );
  allTextures.push(contextFacadeAlbedoMap);

  const ctxRoughCanvas = document.createElement('canvas');
  ctxRoughCanvas.width = 512;
  ctxRoughCanvas.height = 512;
  const cfrCtx = ctxRoughCanvas.getContext('2d')!;
  cfrCtx.fillStyle = 'rgb(190,190,190)';
  cfrCtx.fillRect(0, 0, 512, 512);
  cfrCtx.fillStyle = 'rgb(42,42,42)';
  for (let r = 0; r < fRows; r++) {
    for (let c = 0; c < fCols; c++) {
      cfrCtx.fillRect(c * fw + 4, r * fh + 6, fw - 8, fh - 11);
    }
  }
  const contextFacadeRoughnessMap = configureTexture(
    new THREE.CanvasTexture(ctxRoughCanvas),
    false,
    maxAnisotropy,
    2,
    4
  );
  allTextures.push(contextFacadeRoughnessMap);

  // ---------------------------------------------------------------------------
  // 8. HIGH-RES FAA/ICAO HELIPAD DECK MARKINGS (2048x2048) + ANTI-SKID NORMAL
  // ---------------------------------------------------------------------------
  const hSize = 2048;
  const heliCanvas = document.createElement('canvas');
  heliCanvas.width = hSize;
  heliCanvas.height = hSize;
  const hCtx = heliCanvas.getContext('2d')!;
  hCtx.fillStyle = '#2d3238';
  hCtx.fillRect(0, 0, hSize, hSize);

  const heliHeightCanvas = document.createElement('canvas');
  heliHeightCanvas.width = 512;
  heliHeightCanvas.height = 512;
  const hhCtx = heliHeightCanvas.getContext('2d')!;
  hhCtx.fillStyle = 'rgb(128,128,128)';
  hhCtx.fillRect(0, 0, 512, 512);

  // Anti-skid aluminum deck seam radial segments & aggregate grit
  for (let i = 0; i < 18000; i++) {
    const lum = Math.floor(38 + rand() * 24);
    hCtx.fillStyle = `rgb(${lum},${lum + 2},${lum + 5})`;
    hCtx.fillRect(rand() * hSize, rand() * hSize, 4, 4);
  }
  for (let i = 0; i < 12000; i++) {
    const g = Math.floor(96 + rand() * 64);
    hhCtx.fillStyle = `rgb(${g},${g},${g})`;
    hhCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  // Subtle aluminum extrusion panel lines across deck
  hCtx.strokeStyle = 'rgba(20, 23, 28, 0.45)';
  hCtx.lineWidth = 3;
  for (let y = 0; y < hSize; y += 64) {
    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(hSize, y);
    hCtx.stroke();
  }

  // Outer perimeter safety perimeter ring (aviation yellow)
  hCtx.strokeStyle = '#facc15';
  hCtx.lineWidth = 36;
  hCtx.beginPath();
  hCtx.arc(1024, 1024, 920, 0, Math.PI * 2);
  hCtx.stroke();

  // Dashed approach boundary ticks
  hCtx.save();
  hCtx.setLineDash([42, 34]);
  hCtx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.arc(1024, 1024, 790, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.restore();

  // Inner yellow TDPM (Touchdown/Positioning Marking) circle
  hCtx.strokeStyle = '#eab308';
  hCtx.lineWidth = 44;
  hCtx.beginPath();
  hCtx.arc(1024, 1024, 580, 0, Math.PI * 2);
  hCtx.stroke();

  // Bold ICAO White "H" centered inside aiming circle
  hCtx.fillStyle = '#f8fafc';
  hCtx.fillRect(790, 680, 96, 688);
  hCtx.fillRect(1162, 680, 96, 688);
  hCtx.fillRect(790, 976, 468, 96);

  // Max weight ("15t") and D-value ("13m") aviation markings
  hCtx.fillStyle = '#f1f5f9';
  hCtx.font = '700 84px "JetBrains Mono", monospace';
  hCtx.textAlign = 'center';
  hCtx.textBaseline = 'middle';
  hCtx.fillText('15t', 1024, 340);
  hCtx.fillText('13m', 1024, 1710);

  // North approach directional chevron
  hCtx.fillStyle = '#facc15';
  hCtx.beginPath();
  hCtx.moveTo(1024, 140);
  hCtx.lineTo(1078, 224);
  hCtx.lineTo(970, 224);
  hCtx.closePath();
  hCtx.fill();

  const helipadDeckMap = configureTexture(
    new THREE.CanvasTexture(heliCanvas),
    true,
    maxAnisotropy,
    1,
    1
  );
  helipadDeckMap.wrapS = THREE.ClampToEdgeWrapping;
  helipadDeckMap.wrapT = THREE.ClampToEdgeWrapping;

  const helipadNormalCanvas = createNormalCanvasFromHeight(heliHeightCanvas, 1.8);
  const helipadNormalMap = configureTexture(
    new THREE.CanvasTexture(helipadNormalCanvas),
    false,
    maxAnisotropy,
    4,
    4
  );
  allTextures.push(helipadDeckMap, helipadNormalMap);

  // ---------------------------------------------------------------------------
  // 9. SOFT RADIAL CONTACT SHADOW TEXTURE
  // ---------------------------------------------------------------------------
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;
  allTextures.push(contactShadowMap);

  // ---------------------------------------------------------------------------
  // 10. ZAHA HADID SUPREMATIST ARCHITECTURAL LOBBY MURAL PAINTING
  // ---------------------------------------------------------------------------
  const artCanvas = document.createElement('canvas');
  artCanvas.width = 512;
  artCanvas.height = 256;
  const mCtx = artCanvas.getContext('2d')!;
  const bgGrad = mCtx.createLinearGradient(0, 0, 512, 256);
  bgGrad.addColorStop(0, '#121822');
  bgGrad.addColorStop(0.55, '#1d2b3a');
  bgGrad.addColorStop(1, '#2d1f18');
  mCtx.fillStyle = bgGrad;
  mCtx.fillRect(0, 0, 512, 256);

  mCtx.strokeStyle = 'rgba(245, 224, 185, 0.85)';
  mCtx.lineWidth = 4;
  for (let k = 0; k < 6; k++) {
    mCtx.beginPath();
    mCtx.moveTo(-20, 40 + k * 34);
    mCtx.bezierCurveTo(140, 10 + k * 18, 320, 220 - k * 22, 530, 60 + k * 25);
    mCtx.stroke();
  }
  mCtx.fillStyle = 'rgba(245, 158, 11, 0.72)';
  mCtx.beginPath();
  mCtx.moveTo(110, 210);
  mCtx.lineTo(290, 58);
  mCtx.lineTo(350, 82);
  mCtx.lineTo(155, 225);
  mCtx.closePath();
  mCtx.fill();

  const muralPaintingMap = configureTexture(
    new THREE.CanvasTexture(artCanvas),
    true,
    maxAnisotropy,
    1,
    1
  );
  muralPaintingMap.wrapS = THREE.ClampToEdgeWrapping;
  muralPaintingMap.wrapT = THREE.ClampToEdgeWrapping;
  allTextures.push(muralPaintingMap);

  return {
    glassRoughnessMap,
    glassNormalTintMap,
    glassNormalMap,
    brushedMetalRoughnessMap,
    brushedMetalNormalMap,
    concreteAlbedoMap,
    concreteRoughnessMap,
    asphaltAlbedoMap,
    asphaltRoughnessMap,
    plazaPaverMap,
    contextFacadeAlbedoMap,
    contextFacadeRoughnessMap,
    helipadDeckMap,
    helipadNormalMap,
    contactShadowMap,
    coquinaAlbedoMap,
    coquinaHeightMap,
    coquinaNormalMap,
    coquinaRoughnessMap,
    muralPaintingMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
