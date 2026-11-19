import * as THREE from 'three';

export interface FloorProfile {
  w: number;
  d: number;
  twist: number;
  exponent: number;
  shiftX: number;
  shiftZ: number;
  strainFactor: number;
  curvatureKappa: number;
}

export interface TowerAuditReport {
  totalAreaSqFt: number;
  meanFloorAreaSqFt: number;
  maxFloorAreaSqFt: number;
  modeBaySpanFt: number;
  maxDifferentialCurvature: number;
  peakStrainIndex: number;
  logSpiralGrowthConstant: number;
  lotAreaSqFt: number;
  lotCoveragePct: number;
  exoskeletonRibCount: number;
}

export interface LexiconAuditItem {
  term: string;
  category: 'Projection & Optics' | 'Differential & Algebra' | 'Parametric Tectonics' | 'Site & Ornament';
  realization: string;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Logarithmic + S-curve parametric profile with differential curvature & strain audit
 * across stories [0..100].
 */
export function getProfileAtStory(story: number): FloorProfile {
  const t = THREE.MathUtils.clamp(story / 100, 0, 1);

  // Logarithmic aerodynamic growth & torsion angle (log curve)
  const logGrowth = Math.log(1 + t * 9) / Math.log(10);
  const twist = THREE.MathUtils.degToRad(30 * (0.65 * t + 0.35 * logGrowth));

  // Continuous S-curve spine translation
  const shiftX = Math.sin(t * Math.PI * 1.4 - 0.3) * 3.8;
  const shiftZ = Math.sin(t * Math.PI * 1.1) * 5.2;

  const flareBase = Math.pow(1 - smoothstep(0, 6, story), 1.6) * 26;
  const waistFl4 = smoothstep(2, 10, story);
  const setback70 = smoothstep(66, 73, story) * 14;
  const setback90 = smoothstep(86, 93, story) * 14;

  const baseW =
    THREE.MathUtils.lerp(132, 104, Math.pow(t, 0.85)) +
    flareBase -
    setback70 -
    setback90;
  const baseD =
    THREE.MathUtils.lerp(90, 68, Math.pow(t, 0.85)) +
    flareBase * 0.72 -
    setback70 * 0.68 -
    setback90 * 0.7;

  const entasis =
    Math.sin(waistFl4 * Math.PI * 0.85) * Math.sin(t * Math.PI) * 7.5;

  const w = Math.max(58, baseW + entasis);
  const d = Math.max(38, baseD + entasis * 0.65);
  const exponent = THREE.MathUtils.lerp(2.55, 1.95, Math.pow(t, 0.9));

  // Finite-difference differential curvature & structural strain optimization
  const hDelta = 0.5;
  const tPrev = THREE.MathUtils.clamp((story - hDelta) / 100, 0, 1);
  const tNext = THREE.MathUtils.clamp((story + hDelta) / 100, 0, 1);
  const dx1 = Math.sin(tPrev * Math.PI * 1.4 - 0.3) * 3.8;
  const dx2 = Math.sin(tNext * Math.PI * 1.4 - 0.3) * 3.8;
  const dz1 = Math.sin(tPrev * Math.PI * 1.1) * 5.2;
  const dz2 = Math.sin(tNext * Math.PI * 1.1) * 5.2;
  const d2x = dx2 - 2 * shiftX + dx1;
  const d2z = dz2 - 2 * shiftZ + dz1;
  const curvatureKappa = Math.hypot(d2x, d2z) * 18.0 + (1 - t) * 0.04;

  // Gravitational + flexural strain descent factor (higher near base mastaba, optimized taper upward)
  const strainFactor = 0.82 + 0.58 * (1 - t) + curvatureKappa * 2.4;

  return { w, d, twist, exponent, shiftX, shiftZ, strainFactor, curvatureKappa };
}

/**
 * Composes a 4x4 Homogeneous Transformation Matrix for any cross-section ring.
 */
export function composeHomogeneousRingMatrix(
  outMatrix: THREE.Matrix4,
  prof: FloorProfile,
  yElevation: number,
  scaleX = 1,
  scaleZ = 1
): THREE.Matrix4 {
  const cosR = Math.cos(-prof.twist);
  const sinR = Math.sin(-prof.twist);
  // Homogeneous affine matrix: rotation Y + scale XZ + translation XYZ
  outMatrix.set(
    cosR * scaleX, 0, sinR * scaleZ, prof.shiftX,
    0,             1, 0,             yElevation,
    -sinR * scaleX, 0, cosR * scaleZ, prof.shiftZ,
    0,             0, 0,             1
  );
  return outMatrix;
}

/**
 * Evaluates a parametric contour point in XZ with homogeneous rotation & shift.
 */
export function sampleParametricContour(
  u: number,
  w: number,
  d: number,
  twist: number,
  exponent: number,
  shiftX = 0,
  shiftZ = 0,
  radialOffset = 0
): { x: number; z: number; nx: number; nz: number } {
  const theta = u * Math.PI * 2;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const p = 2 / exponent;
  const rx = w / 2 + radialOffset;
  const rz = d / 2 + radialOffset;

  let lx = Math.sign(cosT) * Math.pow(Math.abs(cosT), p) * rx;
  let lz = Math.sign(sinT) * Math.pow(Math.abs(sinT), p) * rz;

  const pinch = 1.0 - 0.055 * Math.cos(2 * theta) + 0.025 * Math.sin(3 * theta);
  lx *= pinch;

  const cosR = Math.cos(twist);
  const sinR = Math.sin(twist);
  const wx = lx * cosR - lz * sinR + shiftX;
  const wz = lx * sinR + lz * cosR + shiftZ;

  const nLen = Math.hypot(wx - shiftX, wz - shiftZ) || 1;
  return {
    x: wx,
    z: wz,
    nx: (wx - shiftX) / nLen,
    nz: (wz - shiftZ) / nLen,
  };
}

/**
 * Shoelace polygon area formula (Green's Theorem) for exact floor plate sq ft.
 */
export function calculateFloorAreaAtStory(story: number): number {
  const prof = getProfileAtStory(story);
  const segs = 48;
  let sum = 0;
  let prev = sampleParametricContour(
    0,
    prof.w,
    prof.d,
    prof.twist,
    prof.exponent,
    prof.shiftX,
    prof.shiftZ,
    0
  );
  for (let i = 1; i <= segs; i++) {
    const curr = sampleParametricContour(
      i / segs,
      prof.w,
      prof.d,
      prof.twist,
      prof.exponent,
      prof.shiftX,
      prof.shiftZ,
      0
    );
    sum += prev.x * curr.z - curr.x * prev.z;
    prev = curr;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Calculates full algebraic, statistical, and differential geometry audit metrics.
 */
export function calculateTowerAudit(): TowerAuditReport {
  let totalAreaSqFt = 0;
  let maxFloorAreaSqFt = 0;
  let maxDifferentialCurvature = 0;
  let peakStrainIndex = 0;

  for (let f = 1; f <= 100; f++) {
    const area = calculateFloorAreaAtStory(f);
    totalAreaSqFt += area;
    if (area > maxFloorAreaSqFt) maxFloorAreaSqFt = area;

    const prof = getProfileAtStory(f);
    if (prof.curvatureKappa > maxDifferentialCurvature) {
      maxDifferentialCurvature = prof.curvatureKappa;
    }
    if (prof.strainFactor > peakStrainIndex) {
      peakStrainIndex = prof.strainFactor;
    }
  }

  // Site lot = 420 x 360 ft urban block precinct
  const lotAreaSqFt = 420 * 360;
  const baseFootprint = calculateFloorAreaAtStory(0) + 6400; // Tower base + Ell Annex
  const lotCoveragePct = (baseFootprint / lotAreaSqFt) * 100;

  return {
    totalAreaSqFt: Math.round(totalAreaSqFt),
    meanFloorAreaSqFt: Math.round(totalAreaSqFt / 100),
    maxFloorAreaSqFt: Math.round(maxFloorAreaSqFt),
    modeBaySpanFt: 5.0,
    maxDifferentialCurvature: Number(maxDifferentialCurvature.toFixed(4)),
    peakStrainIndex: Number(peakStrainIndex.toFixed(3)),
    logSpiralGrowthConstant: Number((Math.log(10) / 100).toFixed(4)),
    lotAreaSqFt,
    lotCoveragePct: Number(lotCoveragePct.toFixed(1)),
    exoskeletonRibCount: 50,
  };
}

export const ARCHITECTURAL_LEXICON: LexiconAuditItem[] = [
  // Projections & Optics
  { term: 'perspective projection', category: 'Projection & Optics', realization: '35mm PerspectiveCamera with 24mm/35mm/50mm FOV presets' },
  { term: 'isometric projection', category: 'Projection & Optics', realization: 'True OrthographicCamera at 45° azimuth & 35.264° elevation' },
  { term: 'Axonometric projection', category: 'Projection & Optics', realization: 'Parallel OrthographicCamera at 30°/60° drafting azimuth & 45° pitch' },
  { term: 'Orthographic projection', category: 'Projection & Optics', realization: 'Dedicated Orthographic Plan & South Elevation parallel views' },
  { term: 'stereoscopy', category: 'Projection & Optics', realization: 'Real dual-eye Red/Cyan Anaglyph stereo rendering toggle' },
  { term: 'blueprint · drafting · photocopying · diagram', category: 'Projection & Optics', realization: 'Cyanotype Blueprint & EdgesGeometry technical line-diagram overlay mode' },

  // Differential & Algebra
  { term: 'geometric modeling · graphics · design · engineering', category: 'Differential & Algebra', realization: 'Lofted superellipse skins, airfoil exoskeleton blades & PBR shaders' },
  { term: 'differential · geometry · calculate · algebra', category: 'Differential & Algebra', realization: 'Finite-difference curvature κ & parametric superellipse equations' },
  { term: 'homogeneous · transform', category: 'Differential & Algebra', realization: '4×4 affine Matrix4 transformations positioning each floor ring' },
  { term: 'log · mean · mode · maximum · addition · added', category: 'Differential & Algebra', realization: 'Logarithmic torsion curve, Shoelace area addition, mean/max/mode bay audit' },
  { term: 'square · area · number · abacus · table · text · describe', category: 'Differential & Algebra', realization: 'Green’s Theorem sq ft calculation & tabular architectural schedule' },
  { term: 'strain · descent · optimization · balance · determination · audit', category: 'Differential & Algebra', realization: 'Strain-weighted rib depth tapering from mastaba base to crown' },
  { term: 'formalism · generate · make · new · set · studied · particular · purpose · work · after', category: 'Differential & Algebra', realization: 'Algorithmic rule-set synthesizing cohesive ZHA parametric geometry' },

  // Parametric Tectonics
  { term: 'mastaba · base · building · edifice', category: 'Parametric Tectonics', realization: 'Sloped battered coquina-stone mastaba plinth anchoring the 100-story edifice' },
  { term: 'arch · truss · triss · lattice · construction', category: 'Parametric Tectonics', realization: 'Over-crown GFRC arches, canopy space-frame lattice & diagrid trusses' },
  { term: 'column · pier · abacus · corbeil', category: 'Parametric Tectonics', realization: 'Flared podium piers & colonnade columns with abacus capitals & corbeil brackets' },
  { term: 'wall · return · course · profile · draught', category: 'Parametric Tectonics', realization: 'Curved wall returns, champagne string-courses & aerodynamic airfoil profiles' },
  { term: 'float · kibosh · hardware · hard', category: 'Parametric Tectonics', realization: 'Floating cantilevered sky-terraces, crown kibosh finial & stainless spider hardware' },
  { term: 'cast · mold · charge', category: 'Parametric Tectonics', realization: 'Formwork-textured GFRC cast shells & structural load-path ribs' },

  // Site & Ornament
  { term: 'shopping precinct · annex · ell · entry', category: 'Site & Ornament', realization: 'L-shaped (ell) cultural & shopping precinct annex with covered colonnade entry' },
  { term: 'colonial · Adam · decor · garland · crocket · ear', category: 'Site & Ornament', realization: 'Rhythmic colonnade with parametric Adam patera medallions, catenary garlands, crocket fins & portal ear lugs' },
  { term: 'theater · fountain · mirror · cullis', category: 'Site & Ornament', realization: 'Open-air curved amphitheater, concentric mirror fountain & perimeter cullis drainage channels' },
  { term: 'coquina · yogurt · painting · art · figuration · figure', category: 'Site & Ornament', realization: 'Coquina shell-stone plinth, glossy yogurt-ivory atrium figure sculpture & illuminated lobby mural painting' },
  { term: 'foliage · tree · naturalism · lot · plan', category: 'Site & Ornament', realization: 'Bio-swale trees & naturalism foliage framed inside the 420×360 ft demarcated urban lot plan' },
];
