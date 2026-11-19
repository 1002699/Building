import * as THREE from 'three';

export interface ProceduralTexturePack {
  glassRoughnessMap: THREE.CanvasTexture;
  glassNormalTintMap: THREE.CanvasTexture;
  concreteAlbedoMap: THREE.CanvasTexture;
  concreteRoughnessMap: THREE.CanvasTexture;
  asphaltAlbedoMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  plazaPaverMap: THREE.CanvasTexture;
  contextFacadeAlbedoMap: THREE.CanvasTexture;
  contextFacadeRoughnessMap: THREE.CanvasTexture;
  helipadDeckMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  coquinaAlbedoMap: THREE.CanvasTexture;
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

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const rand = seededRandom(2026);
  const allTextures: THREE.Texture[] = [];

  // 1. Curtain-Wall Glass 2% Reflectivity / Roughness Variation Grid
  const glassRoughCanvas = document.createElement('canvas');
  glassRoughCanvas.width = 512;
  glassRoughCanvas.height = 512;
  const gCtx = glassRoughCanvas.getContext('2d')!;
  const cols = 16;
  const rows = 16;
  const cw = glassRoughCanvas.width / cols;
  const ch = glassRoughCanvas.height / rows;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Subtle 2% reflectivity/roughness variation between unitized glazing panels
      const v = Math.floor(14 + rand() * 14);
      gCtx.fillStyle = `rgb(${v},${v},${v})`;
      gCtx.fillRect(x * cw, y * ch, cw, ch);
      // Slight edge gasket line
      gCtx.strokeStyle = 'rgb(65,65,65)';
      gCtx.lineWidth = 1;
      gCtx.strokeRect(x * cw + 0.5, y * ch + 0.5, cw - 1, ch - 1);
    }
  }
  const glassRoughnessMap = configureTexture(
    new THREE.CanvasTexture(glassRoughCanvas),
    false,
    maxAnisotropy,
    4,
    12
  );
  allTextures.push(glassRoughnessMap);

  // Subtle blue-green architectural glass albedo variation
  const glassTintCanvas = document.createElement('canvas');
  glassTintCanvas.width = 512;
  glassTintCanvas.height = 512;
  const gtCtx = glassTintCanvas.getContext('2d')!;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const shift = Math.floor((rand() - 0.5) * 10);
      const r = 16 + shift;
      const g = 52 + shift;
      const b = 58 + shift;
      gtCtx.fillStyle = `rgb(${r},${g},${b})`;
      gtCtx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  const glassNormalTintMap = configureTexture(
    new THREE.CanvasTexture(glassTintCanvas),
    true,
    maxAnisotropy,
    4,
    12
  );
  allTextures.push(glassNormalTintMap);

  // 2. Podium Architectural Concrete (Noise + Formwork seams)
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
  // Architectural precast reveal lines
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
  crCtx.fillStyle = 'rgb(178,178,178)'; // ~0.70 roughness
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

  // 3. Ground Asphalt Albedo & Roughness Map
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

  // 4. Granite Plaza Pavers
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

  // 5. Context Mid-Rise Architectural Facade (Windows + Spandrels)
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
  cfrCtx.fillStyle = 'rgb(190,190,190)'; // matte concrete spandrels
  cfrCtx.fillRect(0, 0, 512, 512);
  cfrCtx.fillStyle = 'rgb(42,42,42)'; // glossy glass panes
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

  // 6. Helipad Deck Texture ("H" + Safety Circle + Markings)
  const heliCanvas = document.createElement('canvas');
  heliCanvas.width = 1024;
  heliCanvas.height = 1024;
  const hCtx = heliCanvas.getContext('2d')!;
  hCtx.fillStyle = '#36393e';
  hCtx.fillRect(0, 0, 1024, 1024);

  // Subtle surface grit
  for (let i = 0; i < 8000; i++) {
    const lum = Math.floor(46 + rand() * 22);
    hCtx.fillStyle = `rgb(${lum},${lum + 1},${lum + 3})`;
    hCtx.fillRect(rand() * 1024, rand() * 1024, 3, 3);
  }

  // Outer perimeter yellow caution ring
  hCtx.strokeStyle = '#eab308';
  hCtx.lineWidth = 22;
  hCtx.beginPath();
  hCtx.arc(512, 512, 430, 0, Math.PI * 2);
  hCtx.stroke();

  // Inner white touchdown circle
  hCtx.strokeStyle = '#e2e8f0';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.arc(512, 512, 275, 0, Math.PI * 2);
  hCtx.stroke();

  // Bold white "H" in center
  hCtx.fillStyle = '#f8fafc';
  hCtx.fillRect(390, 340, 48, 344);
  hCtx.fillRect(586, 340, 48, 344);
  hCtx.fillRect(390, 488, 244, 48);

  const helipadDeckMap = configureTexture(
    new THREE.CanvasTexture(heliCanvas),
    true,
    maxAnisotropy,
    1,
    1
  );
  helipadDeckMap.wrapS = THREE.ClampToEdgeWrapping;
  helipadDeckMap.wrapT = THREE.ClampToEdgeWrapping;
  allTextures.push(helipadDeckMap);

  // 7. Soft Radial Contact Shadow Texture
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

  // 8. Coquina Shell-Limestone Texture (mastaba plinth & amphitheater stone)
  const coqCanvas = document.createElement('canvas');
  coqCanvas.width = 512;
  coqCanvas.height = 512;
  const qCtx = coqCanvas.getContext('2d')!;
  qCtx.fillStyle = '#d4c6af';
  qCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const rx = 1.5 + rand() * 4.5;
    const ry = 0.8 + rand() * 2.2;
    const lum = Math.floor(175 + rand() * 55);
    qCtx.fillStyle = `rgba(${lum},${lum - 14},${lum - 34},0.48)`;
    qCtx.beginPath();
    qCtx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    qCtx.fill();
  }
  const coquinaAlbedoMap = configureTexture(
    new THREE.CanvasTexture(coqCanvas),
    true,
    maxAnisotropy,
    6,
    2
  );
  allTextures.push(coquinaAlbedoMap);

  // 9. Zaha Hadid Suprematist / Parametric Architectural Lobby Mural Painting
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

  // Sweeping parametric painted arcs & golden ochre shards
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
    concreteAlbedoMap,
    concreteRoughnessMap,
    asphaltAlbedoMap,
    asphaltRoughnessMap,
    plazaPaverMap,
    contextFacadeAlbedoMap,
    contextFacadeRoughnessMap,
    helipadDeckMap,
    contactShadowMap,
    coquinaAlbedoMap,
    muralPaintingMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
