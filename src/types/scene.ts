export type CameraPresetId =
  | 'lowAngle24mm'
  | 'aerialCrown'
  | 'lobbyPlaza'
  | 'urbanContext';

export type ProjectionMode =
  | 'perspective'
  | 'isometric'
  | 'axonometric'
  | 'orthographicPlan'
  | 'orthographicElevation';

export type LightingPresetId = 'goldenHour' | 'midday' | 'blueHour';

export interface SceneConfig {
  useExactFloorHeight: boolean;
  cameraPreset: CameraPresetId;
  projectionMode: ProjectionMode;
  lightingPreset: LightingPresetId;
  sunAzimuth: number;
  sunAltitude: number;
  explodedFactor: number;
  autoRotate: boolean;
  blueprintMode: boolean;
  stereoscopyMode: boolean;
  pathTraceAccumulation: boolean;
  aiDenoiser: boolean;
  targetSamples: number;
  dofEnabled: boolean;
  dofAperture: number;
  dofFocusOffset: number;
}

export interface RenderStatus {
  mode: 'interactive' | 'accumulating' | 'converged' | 'rendering4k' | 'denoising';
  currentSample: number;
  targetSamples: number;
  resolution: string;
}

export interface CameraPresetSpec {
  id: CameraPresetId;
  label: string;
  focalLengthMm: number;
  fovDeg: number;
  description: string;
}

export interface ProjectionSpec {
  id: ProjectionMode;
  label: string;
  description: string;
}

export interface LightingPresetSpec {
  id: LightingPresetId;
  label: string;
  sunAzimuth: number;
  sunAltitude: number;
  kelvin: number;
  sunColor: string;
  sunIntensity: number;
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  lobbyGlowIntensity: number;
  exposure: number;
}

export interface TowerMetrics {
  lobbyHeight: number;
  stdFloorHeight: number;
  roofZ: number;
  helipadTopZ: number;
  tierElevations: {
    podiumLobbyTop: number;
    podiumUpperTop: number;
    tier1Top: number;
    tier2Top: number;
    tier3Top: number;
  };
}

export const PROJECTION_MODES: Record<ProjectionMode, ProjectionSpec> = {
  perspective: {
    id: 'perspective',
    label: 'Perspective',
    description: '24mm–50mm Perspective Projection · Natural vanishing convergence',
  },
  isometric: {
    id: 'isometric',
    label: 'Isometric',
    description: 'True Isometric Projection · 45° azimuth · 35.264° elevation',
  },
  axonometric: {
    id: 'axonometric',
    label: 'Axonometric',
    description: 'Axonometric Projection · 30°/60° parallel drafting view',
  },
  orthographicPlan: {
    id: 'orthographicPlan',
    label: 'Ortho Plan',
    description: 'Orthographic Plan Projection · Top-down site lot & precinct',
  },
  orthographicElevation: {
    id: 'orthographicElevation',
    label: 'Ortho Elev',
    description: 'Orthographic Elevation · True parallel South facade profile',
  },
};

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetSpec> = {
  lowAngle24mm: {
    id: 'lowAngle24mm',
    label: '24mm Low-Angle',
    focalLengthMm: 24,
    fovDeg: 53.1,
    description: '24mm low-angle upward hero view along sweeping exoskeleton twist',
  },
  aerialCrown: {
    id: 'aerialCrown',
    label: 'Crown & Helipad',
    focalLengthMm: 35,
    fovDeg: 38.0,
    description: 'Elevated ¾ view · Setback glass railings · Oculus & helipad',
  },
  lobbyPlaza: {
    id: 'lobbyPlaza',
    label: 'Lobby & Canopy',
    focalLengthMm: 28,
    fovDeg: 46.4,
    description: 'Street level · Displaced coquina mastaba · Space-frame canopy & 3000K lobby',
  },
  urbanContext: {
    id: 'urbanContext',
    label: 'Urban Context',
    focalLengthMm: 50,
    fovDeg: 27.0,
    description: '200–350 ft context skyline · Lofted mid-rise neighbors',
  },
};

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetSpec> = {
  goldenHour: {
    id: 'goldenHour',
    label: 'Golden Hour 4200K',
    sunAzimuth: 238,
    sunAltitude: 22,
    kelvin: 4200,
    sunColor: '#ffcf96',
    sunIntensity: 3.6,
    skyTopColor: '#1b3d73',
    skyHorizonColor: '#e8ad76',
    fogColor: '#cf9f7c',
    fogDensity: 0.00046,
    hemiSkyColor: '#7ba6dc',
    hemiGroundColor: '#665041',
    hemiIntensity: 0.78,
    lobbyGlowIntensity: 2.8,
    exposure: 1.06,
  },
  midday: {
    id: 'midday',
    label: 'Clear Midday',
    sunAzimuth: 195,
    sunAltitude: 65,
    kelvin: 5600,
    sunColor: '#fff6eb',
    sunIntensity: 3.5,
    skyTopColor: '#1d5ca8',
    skyHorizonColor: '#bdd8f2',
    fogColor: '#b7cde0',
    fogDensity: 0.0004,
    hemiSkyColor: '#a6ccf0',
    hemiGroundColor: '#66635e',
    hemiIntensity: 0.88,
    lobbyGlowIntensity: 1.35,
    exposure: 1.0,
  },
  blueHour: {
    id: 'blueHour',
    label: 'Dusk 3000K Lobby',
    sunAzimuth: 258,
    sunAltitude: 6,
    kelvin: 3200,
    sunColor: '#ff8e4a',
    sunIntensity: 1.65,
    skyTopColor: '#0c1830',
    skyHorizonColor: '#614258',
    fogColor: '#3a3446',
    fogDensity: 0.00068,
    hemiSkyColor: '#3a5788',
    hemiGroundColor: '#2d2528',
    hemiIntensity: 0.5,
    lobbyGlowIntensity: 4.8,
    exposure: 1.14,
  },
};

export function computeTowerMetrics(useExactFloorHeight: boolean): TowerMetrics {
  const lobbyHeight = 30.0;
  const stdFloorHeight = useExactFloorHeight ? 8.0 : (450.0 - lobbyHeight) / 98.0;

  const podiumLobbyTop = lobbyHeight;
  const podiumUpperTop = podiumLobbyTop + 2 * stdFloorHeight;
  const tier1Top = podiumUpperTop + 66 * stdFloorHeight;
  const tier2Top = tier1Top + 20 * stdFloorHeight;
  const tier3Top = tier2Top + 10 * stdFloorHeight;
  const helipadTopZ = tier3Top + 14.0 + 4.0 + 1.2;

  return {
    lobbyHeight,
    stdFloorHeight,
    roofZ: tier3Top,
    helipadTopZ,
    tierElevations: {
      podiumLobbyTop,
      podiumUpperTop,
      tier1Top,
      tier2Top,
      tier3Top,
    },
  };
}
