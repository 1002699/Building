import * as THREE from 'three';
import { ProceduralTexturePack } from './proceduralTextures';

export interface MaterialLibrary {
  glass: THREE.MeshPhysicalMaterial;
  lobbyGlass: THREE.MeshPhysicalMaterial;
  aluminum: THREE.MeshStandardMaterial;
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
  const envIntensity = isSoftwareGl ? 0.9 : 2.0;

  const track = <T extends THREE.Material>(mat: T): T => {
    allMaterials.push(mat);
    return mat;
  };

  // A. Curtain Wall Glass: Real physical transmission (IOR 1.52) refracting interior slabs/cores/sky
  // On software WebGL (SwiftShader), skip the extra transmission FBO pass with an opacity fallback.
  const glass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8ab4d4,
      metalness: 0.0,
      roughness: 0.05,
      roughnessMap: textures.glassRoughnessMap,
      transmission: isSoftwareGl ? 0 : 1.0,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.35 : 1.0,
      depthWrite: !isSoftwareGl,
      thickness: 2.0,
      ior: 1.52,
      envMapIntensity: envIntensity * 1.5,
      attenuationColor: new THREE.Color(0x8ec8e8),
      attenuationDistance: 12.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    })
  );

  // Double-height Lobby Glass (higher clarity & warmer cyan-blue refraction for 3000K interior glow)
  const lobbyGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8d4e8,
      metalness: 0.0,
      roughness: 0.02,
      transmission: isSoftwareGl ? 0 : 1.0,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.3 : 1.0,
      depthWrite: !isSoftwareGl,
      thickness: 3.0,
      ior: 1.52,
      envMapIntensity: envIntensity * 1.8,
      attenuationColor: new THREE.Color(0xa0d0f0),
      attenuationDistance: 8.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  // B. Anodized Aluminum Mullions: High-metalness architectural trim
  const aluminum = track(
    new THREE.MeshStandardMaterial({
      color: 0xb0b8c0,
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: envIntensity * 1.2,
    })
  );

  // B2. Signature ZHA Brushed Titanium Exoskeleton Ribs with Iridescence & Clearcoat
  const exoskeleton = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8a9aaa,
      metalness: 0.95,
      roughness: 0.25,
      envMapIntensity: envIntensity * 1.4,
      iridescence: 0.4,
      iridescenceIOR: 1.8,
      iridescenceThicknessRange: [100, 400],
      clearcoat: 0.4,
      clearcoatRoughness: 0.15,
    })
  );

  // B3. Polished Champagne-Brass Accent Fins, Spandrel Ribbons & Kibosh Spire
  const champagneTrim = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4a855,
      metalness: 1.0,
      roughness: 0.12,
      envMapIntensity: envIntensity * 2.0,
      clearcoat: 0.8,
      clearcoatRoughness: 0.05,
    })
  );

  // B4. Coquina Shell-Limestone (Mastaba plinth, colonial colonnade & amphitheater stone)
  const coquina = track(
    new THREE.MeshStandardMaterial({
      color: 0xf7f1e8,
      map: textures.coquinaAlbedoMap,
      roughnessMap: textures.concreteRoughnessMap,
      metalness: 0.0,
      roughness: 0.85,
      envMapIntensity: envIntensity * 0.3,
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
      roughness: 0.03,
      metalness: 0.85,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: envIntensity * 1.35,
    })
  );

  // B7. Mirror-Brushed Stainless Steel Structural Hardware, Truss & Spider Fittings
  const stainlessHardware = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd0d4d8,
      metalness: 1.0,
      roughness: 0.08,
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

  // C. Concrete Podium & Helipad Pedestal
  const concrete = track(
    new THREE.MeshStandardMaterial({
      color: 0xb0aba5,
      map: textures.concreteAlbedoMap,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteRoughnessMap,
      bumpScale: 0.14,
      metalness: 0.0,
      roughness: 0.9,
      envMapIntensity: envIntensity * 0.2,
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
      roughness: 0.66,
      metalness: 0.04,
      envMapIntensity: envIntensity * 0.3,
    })
  );

  // E. Interior Slabs & Dark Structural Steel Core (clearly visible through refractive glass)
  const slab = track(
    new THREE.MeshStandardMaterial({
      color: 0xc8c0b8,
      metalness: 0.05,
      roughness: 0.6,
      envMapIntensity: envIntensity * 0.4,
    })
  );

  const core = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a3040,
      metalness: 0.85,
      roughness: 0.4,
      envMapIntensity: envIntensity * 0.6,
    })
  );

  // F. 3000K Warm Interior Lobby Lighting Coffer Rings
  const lobbyGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1008,
      emissive: 0xffb45c,
      emissiveIntensity: 1.4,
      metalness: 0.0,
      roughness: 0.5,
    })
  );

  // G. Context Mid-Rise Buildings
  const contextFacade = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd2dc,
      map: textures.contextFacadeAlbedoMap,
      roughnessMap: textures.contextFacadeRoughnessMap,
      roughness: 0.68,
      metalness: 0.22,
      envMapIntensity: envIntensity * 0.75,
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

  // H. Roof Helipad
  const helipadSide = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a3a3a,
      metalness: 0.6,
      roughness: 0.4,
      envMapIntensity: envIntensity * 0.5,
    })
  );

  const helipadTop = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.helipadDeckMap,
      metalness: 0.1,
      roughness: 0.8,
      envMapIntensity: envIntensity * 0.3,
    })
  );

  const beaconRed = track(
    new THREE.MeshStandardMaterial({
      color: 0x330000,
      emissive: 0xff2200,
      emissiveIntensity: 2.0,
      roughness: 0.2,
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
