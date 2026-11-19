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
    description: '35mm Perspective Projection · Natural vanishing convergence',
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
    description: 'VRayPhysicalCamera · 300 ft SE corner · upward pitch',
  },
  aerialCrown: {
    id: 'aerialCrown',
    label: 'Crown & Helipad',
    focalLengthMm: 35,
    fovDeg: 38.0,
    description: 'Elevated ¾ view · Setbacks at Fl 70 & 90 · Helipad',
  },
  lobbyPlaza: {
    id: 'lobbyPlaza',
    label: 'Lobby & Precinct',
    focalLengthMm: 28,
    fovDeg: 46.4,
    description: 'Street level · Mastaba podium · Theater & L-annex precinct',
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
    label: 'Golden Hour 4500K',
    sunAzimuth: 240,
    sunAltitude: 45,
    kelvin: 4500,
    sunColor: '#ffd6aa',
    sunIntensity: 3.1,
    skyTopColor: '#254b7c',
    skyHorizonColor: '#e2b88c',
    fogColor: '#c9a98b',
    fogDensity: 0.00055,
    hemiSkyColor: '#7ca7d9',
    hemiGroundColor: '#5c4d42',
    hemiIntensity: 0.72,
    lobbyGlowIntensity: 2.3,
    exposure: 1.08,
  },
  midday: {
    id: 'midday',
    label: 'Clear Midday',
    sunAzimuth: 195,
    sunAltitude: 65,
    kelvin: 5600,
    sunColor: '#fff6eb',
    sunIntensity: 3.4,
    skyTopColor: '#1f5ea8',
    skyHorizonColor: '#bcd7ef',
    fogColor: '#b7cde0',
    fogDensity: 0.00045,
    hemiSkyColor: '#a6ccf0',
    hemiGroundColor: '#66635e',
    hemiIntensity: 0.85,
    lobbyGlowIntensity: 1.2,
    exposure: 1.0,
  },
  blueHour: {
    id: 'blueHour',
    label: 'Dusk 3000K Lobby',
    sunAzimuth: 258,
    sunAltitude: 7,
    kelvin: 3200,
    sunColor: '#ff9654',
    sunIntensity: 1.45,
    skyTopColor: '#0e1b33',
    skyHorizonColor: '#5b4356',
    fogColor: '#3a3446',
    fogDensity: 0.00075,
    hemiSkyColor: '#375380',
    hemiGroundColor: '#2b2528',
    hemiIntensity: 0.45,
    lobbyGlowIntensity: 4.5,
    exposure: 1.15,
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
