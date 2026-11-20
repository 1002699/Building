import * as THREE from 'three';
import { ProceduralTexturePack } from './proceduralTextures';

export interface MaterialLibrary {
  glass: THREE.MeshPhysicalMaterial;
  lobbyGlass: THREE.MeshPhysicalMaterial;
  aluminum: THREE.MeshPhysicalMaterial;
  exoskeleton: THREE.MeshPhysicalMaterial;
  champagneTrim: THREE.MeshPhysicalMaterial;
  coquina: THREE.MeshStandardMaterial;
  yogurtShell: THREE.MeshPhysicalMaterial;
  mirrorPool: THREE.MeshPhysicalMaterial;
  stainlessHardware: THREE.MeshPhysicalMaterial;
  muralArt: THREE.MeshStandardMaterial;
  blueprintLine: THREE.LineBasicMaterial;
  concrete: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  plazaStone: THREE.MeshStandardMaterial;
  slab: THREE.MeshStandardMaterial;
  core: THREE.MeshStandardMaterial;
  lobbyGlow: THREE.MeshStandardMaterial;
  contextFacade: THREE.MeshStandardMaterial;
  contextConcrete: THREE.MeshStandardMaterial;
  helipadSide: THREE.MeshStandardMaterial;
  helipadTop: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  carBody: THREE.MeshPhysicalMaterial;
  carGlass: THREE.MeshPhysicalMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  alloyRim: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  pedestrian: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): MaterialLibrary {
  const allMaterials: THREE.Material[] = [];
  const envIntensity = isSoftwareGl ? 0.95 : 2.1;

  const track = <T extends THREE.Material>(mat: T): T => {
    allMaterials.push(mat);
    return mat;
  };

  // A. Physically Based Architectural Curtain-Wall Glass
  //    IOR 1.52, real transmission, subtle panel-to-panel tint/reflectivity variation & thermal-bow normals
  const glass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x9ac4de,
      map: textures.glassNormalTintMap,
      metalness: 0.0,
      roughness: 0.06,
      roughnessMap: textures.glassRoughnessMap,
      normalMap: textures.glassNormalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      transmission: isSoftwareGl ? 0 : 1.0,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.36 : 1.0,
      depthWrite: !isSoftwareGl,
      thickness: 2.2,
      ior: 1.52,
      reflectivity: 0.94,
      envMapIntensity: envIntensity * 1.55,
      attenuationColor: new THREE.Color(0x88c4e4),
      attenuationDistance: 14.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    })
  );

  // Double-Height Lobby & Terrace Balustrade Architectural Laminated Glass
  const lobbyGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc4ddf0,
      metalness: 0.0,
      roughness: 0.025,
      normalMap: textures.glassNormalMap,
      normalScale: new THREE.Vector2(0.06, 0.06),
      transmission: isSoftwareGl ? 0 : 1.0,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.28 : 1.0,
      depthWrite: !isSoftwareGl,
      thickness: 2.8,
      ior: 1.52,
      envMapIntensity: envIntensity * 1.85,
      attenuationColor: new THREE.Color(0xa6d4f2),
      attenuationDistance: 10.0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  // B. Satin Anodized Aluminum Mullions (Anisotropic Brushed Physical Metal)
  const aluminum = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc4ccd4,
      metalness: 0.94,
      roughness: 0.24,
      roughnessMap: textures.brushedMetalRoughnessMap,
      normalMap: textures.brushedMetalNormalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      anisotropy: 0.78,
      anisotropyRotation: Math.PI / 2,
      clearcoat: 0.2,
      clearcoatRoughness: 0.22,
      envMapIntensity: envIntensity * 1.35,
    })
  );

  // B2. Sculpted Champagne-Titanium Exoskeleton Ribs (Anisotropic Brushed + Subtle Iridescence)
  const exoskeleton = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb4aea5,
      metalness: 0.93,
      roughness: 0.23,
      roughnessMap: textures.brushedMetalRoughnessMap,
      normalMap: textures.brushedMetalNormalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      anisotropy: 0.82,
      anisotropyRotation: Math.PI / 2,
      envMapIntensity: envIntensity * 1.6,
      iridescence: 0.36,
      iridescenceIOR: 1.75,
      iridescenceThicknessRange: [120, 380],
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
    })
  );

  // B3. Satin-Polished Champagne Bronze Trim Ribbons, Handrails & Dorsal Kibosh Spire
  const champagneTrim = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8ac64,
      metalness: 0.98,
      roughness: 0.16,
      roughnessMap: textures.brushedMetalRoughnessMap,
      normalMap: textures.brushedMetalNormalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      anisotropy: 0.85,
      envMapIntensity: envIntensity * 2.0,
      clearcoat: 0.75,
      clearcoatRoughness: 0.06,
    })
  );

  // B4. Porous Coquina Shell-Limestone (High-Subdivision Vertex Displacement + Sobel Normal + Bump)
  const coquina = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4ece0,
      map: textures.coquinaAlbedoMap,
      normalMap: textures.coquinaNormalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      bumpMap: textures.coquinaHeightMap,
      bumpScale: 0.22,
      displacementMap: textures.coquinaHeightMap,
      displacementScale: 0.24,
      displacementBias: -0.12,
      roughnessMap: textures.coquinaRoughnessMap,
      metalness: 0.02,
      roughness: 1.0,
      envMapIntensity: envIntensity * 0.35,
    })
  );

  // B5. Glossy Alabaster-Ivory "Yogurt" Fluid Sculpture Shell with Clearcoat & Sheen
  const yogurtShell = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf5f0e8,
      metalness: 0.0,
      roughness: 0.15,
      envMapIntensity: envIntensity * 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      sheen: 0.5,
      sheenColor: new THREE.Color(0xfff8f0),
      sheenRoughness: 0.3,
    })
  );

  // B6. Mirror Pool & Fountain Water Surface
  const mirrorPool = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d222b,
      roughness: 0.025,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: envIntensity * 1.45,
    })
  );

  // B7. Mirror-Brushed Stainless Steel Structural Space-Frame, Spider Clamps & Hardware
  const stainlessHardware = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4d8de,
      metalness: 1.0,
      roughness: 0.1,
      anisotropy: 0.65,
      clearcoat: 0.35,
      clearcoatRoughness: 0.08,
      envMapIntensity: envIntensity * 2.2,
    })
  );

  // B8. Illuminated Lobby Mural Painting Art Panel
  const muralArt = track(
    new THREE.MeshStandardMaterial({
      map: textures.muralPaintingMap,
      emissiveMap: textures.muralPaintingMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      metalness: 0.0,
      roughness: 0.5,
    })
  );

  const blueprintLine = new THREE.LineBasicMaterial({
    color: 0x4488ff,
    transparent: true,
    opacity: 0.6,
  });

  // C. Architectural Concrete Podium & Helipad Pedestal
  const concrete = track(
    new THREE.MeshStandardMaterial({
      color: 0xb0aba5,
      map: textures.concreteAlbedoMap,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteRoughnessMap,
      bumpScale: 0.14,
      metalness: 0.0,
      roughness: 0.88,
      envMapIntensity: envIntensity * 0.24,
    })
  );

  // D. Ground Asphalt: PBR Roughness Map
  const asphalt = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltAlbedoMap,
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: envIntensity * 0.25,
    })
  );

  const plazaStone = track(
    new THREE.MeshStandardMaterial({
      color: 0xd1cec9,
      map: textures.plazaPaverMap,
      roughness: 0.64,
      metalness: 0.05,
      envMapIntensity: envIntensity * 0.32,
    })
  );

  // E. Interior Slabs & Dark Structural Steel Core (clearly visible through refractive glass)
  const slab = track(
    new THREE.MeshStandardMaterial({
      color: 0xc8c0b8,
      metalness: 0.05,
      roughness: 0.58,
      envMapIntensity: envIntensity * 0.42,
    })
  );

  const core = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a3040,
      metalness: 0.85,
      roughness: 0.38,
      envMapIntensity: envIntensity * 0.65,
    })
  );

  // F. Warm 3000K Interior Lobby Coffer & Area Diffusers
  const lobbyGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a1a0c,
      emissive: 0xffba6b,
      emissiveIntensity: 2.8,
      metalness: 0.0,
      roughness: 0.35,
    })
  );

  // G. Context Mid-Rise Buildings
  const contextFacade = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd2dc,
      map: textures.contextFacadeAlbedoMap,
      roughnessMap: textures.contextFacadeRoughnessMap,
      roughness: 0.66,
      metalness: 0.24,
      envMapIntensity: envIntensity * 0.78,
    })
  );

  const contextConcrete = track(
    new THREE.MeshStandardMaterial({
      color: 0x6e737b,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: envIntensity * 0.3,
    })
  );

  // H. Roof Helipad (FAA/ICAO 2048px Markings + Anti-Skid Normal)
  const helipadSide = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a3e45,
      metalness: 0.72,
      roughness: 0.35,
      envMapIntensity: envIntensity * 0.7,
    })
  );

  const helipadTop = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.helipadDeckMap,
      normalMap: textures.helipadNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.14,
      roughness: 0.76,
      envMapIntensity: envIntensity * 0.38,
    })
  );

  const beaconRed = track(
    new THREE.MeshStandardMaterial({
      color: 0x450502,
      emissive: 0xff2810,
      emissiveIntensity: 3.4,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  // I. Street Trees, Parked Cars & Pedestrians
  const foliage = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // Tinted via InstancedMesh.setColorAt
      roughness: 0.76,
      metalness: 0.02,
      envMapIntensity: envIntensity * 0.25,
    })
  );

  const trunk = track(
    new THREE.MeshStandardMaterial({
      color: 0x523f30,
      roughness: 0.9,
      metalness: 0.0,
    })
  );

  const carBody = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, // Tinted per car
      metalness: 0.7,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: envIntensity * 1.1,
    })
  );

  const carGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      envMapIntensity: envIntensity * 1.25,
    })
  );

  const tireRubber = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2022,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const alloyRim = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4d8de,
      metalness: 0.95,
      roughness: 0.16,
      envMapIntensity: envIntensity * 1.35,
    })
  );

  const headlight = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e0,
      emissive: 0xffe8ba,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
  );

  const pedestrian = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // Tinted per instance
      roughness: 0.82,
      metalness: 0.02,
    })
  );

  const contactShadow = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  return {
    glass,
    lobbyGlass,
    aluminum,
    exoskeleton,
    champagneTrim,
    coquina,
    yogurtShell,
    mirrorPool,
    stainlessHardware,
    muralArt,
    blueprintLine,
    concrete,
    asphalt,
    plazaStone,
    slab,
    core,
    lobbyGlow,
    contextFacade,
    contextConcrete,
    helipadSide,
    helipadTop,
    beaconRed,
    foliage,
    trunk,
    carBody,
    carGlass,
    tireRubber,
    alloyRim,
    headlight,
    pedestrian,
    contactShadow,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      blueprintLine.dispose();
    },
  };
}
