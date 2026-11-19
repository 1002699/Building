import * as THREE from 'three';
import { computeTowerMetrics, TowerMetrics } from '../types/scene';
import { MaterialLibrary } from './materials';
import {
  composeHomogeneousRingMatrix,
  getProfileAtStory,
  sampleParametricContour,
} from './parametricMath';

export interface TierHandle {
  group: THREE.Group;
  baseY: number;
  explodeIndex: number;
}

export interface SkyscraperAssembly {
  root: THREE.Group;
  tiers: TierHandle[];
  metrics: TowerMetrics;
  setBlueprintVisible: (visible: boolean) => void;
  dispose: () => void;
}

const _mat4 = new THREE.Matrix4();

function buildLoftedSkinGeometry(params: {
  startStory: number;
  endStory: number;
  totalH: number;
  verticalSteps: number;
  radialSegments: number;
  radialOffset: number;
  scaleFactor?: number;
  offsetX?: number;
  offsetZ?: number;
}): THREE.BufferGeometry {
  const {
    startStory,
    endStory,
    totalH,
    verticalSteps,
    radialSegments,
    radialOffset,
    scaleFactor = 1.0,
    offsetX = 0,
    offsetZ = 0,
  } = params;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= verticalSteps; iy++) {
    const v = iy / verticalSteps;
    const story = THREE.MathUtils.lerp(startStory, endStory, v);
    const prof = getProfileAtStory(story);
    const y = v * totalH;

    for (let ix = 0; ix <= radialSegments; ix++) {
      const u = ix / radialSegments;
      const pt = sampleParametricContour(
        u,
        prof.w * scaleFactor,
        prof.d * scaleFactor,
        prof.twist,
        prof.exponent,
        prof.shiftX + offsetX,
        prof.shiftZ + offsetZ,
        radialOffset
      );
      positions.push(pt.x, y, pt.z);
      uvs.push(u * 4, v * Math.max(1, (endStory - startStory) / 5));
    }
  }

  const rowStride = radialSegments + 1;
  for (let iy = 0; iy < verticalSteps; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = (iy + 1) * rowStride + ix;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildLoftedEdgeProfile(params: {
  points: THREE.Vector3[];
  outwardNormals: THREE.Vector3[];
  widthBase: number;
  depthBase: number;
  strainMultipliers?: number[];
  taperEnd?: number;
}): THREE.BufferGeometry {
  const {
    points,
    outwardNormals,
    widthBase,
    depthBase,
    strainMultipliers,
    taperEnd = 0.78,
  } = params;
  const steps = points.length;

  const profile2D: Array<[number, number]> = [
    [-widthBase * 0.52, -depthBase * 0.25],
    [widthBase * 0.52, -depthBase * 0.25],
    [widthBase * 0.42, depthBase * 0.35],
    [widthBase * 0.16, depthBase * 0.78],
    [-widthBase * 0.16, depthBase * 0.78],
    [-widthBase * 0.42, depthBase * 0.35],
  ];
  const pCount = profile2D.length;

  const positions: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < steps; i++) {
    const frac = i / (steps - 1);
    const strainMod = strainMultipliers ? strainMultipliers[i] : 1.0;
    const scale = THREE.MathUtils.lerp(1.0, taperEnd, frac) * strainMod;

    if (i < steps - 1) {
      tangent.subVectors(points[i + 1], points[i]).normalize();
    } else {
      tangent.subVectors(points[i], points[i - 1]).normalize();
    }

    normal.copy(outwardNormals[i]).normalize();
    binormal.crossVectors(tangent, normal).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    const center = points[i];
    for (let j = 0; j < pCount; j++) {
      const [bx, nz] = profile2D[j];
      const vx = center.x + binormal.x * bx * scale + normal.x * nz * scale;
      const vy = center.y + binormal.y * bx * scale + normal.y * nz * scale;
      const vz = center.z + binormal.z * bx * scale + normal.z * nz * scale;
      positions.push(vx, vy, vz);
    }
  }

  for (let i = 0; i < steps - 1; i++) {
    for (let j = 0; j < pCount; j++) {
      const nextJ = (j + 1) % pCount;
      const a = i * pCount + j;
      const b = i * pCount + nextJ;
      const c = (i + 1) * pCount + j;
      const d = (i + 1) * pCount + nextJ;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createNormalizedSuperellipseShape(exponent: number, segments = 64): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const pt = sampleParametricContour(u, 2, 2, 0, exponent, 0, 0, 0);
    if (i === 0) shape.moveTo(pt.x, pt.z);
    else shape.lineTo(pt.x, pt.z);
  }
  shape.closePath();
  return shape;
}

export function buildSkyscraper(
  useExactFloorHeight: boolean,
  materials: MaterialLibrary
): SkyscraperAssembly {
  const metrics = computeTowerMetrics(useExactFloorHeight);
  const root = new THREE.Group();
  root.name = 'One_Meridian_ZHA_Edifice';

  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const tiers: TierHandle[] = [];
  const blueprintLines: THREE.LineSegments[] = [];

  const addBlueprintOverlay = (parent: THREE.Group, geo: THREE.BufferGeometry, threshold = 24) => {
    const edges = trackGeo(new THREE.EdgesGeometry(geo, threshold));
    const lines = new THREE.LineSegments(edges, materials.blueprintLine);
    lines.visible = false;
    parent.add(lines);
    blueprintLines.push(lines);
  };

  const unitShape = createNormalizedSuperellipseShape(2.3, 64);
  const unitSlabGeo = trackGeo(
    new THREE.ExtrudeGeometry(unitShape, {
      depth: 0.55,
      bevelEnabled: false,
      curveSegments: 1,
    })
  );
  unitSlabGeo.rotateX(Math.PI / 2);

  const unitRibbonGeo = trackGeo(
    new THREE.ExtrudeGeometry(unitShape, {
      depth: 0.52,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.22,
      bevelSegments: 2,
    })
  );
  unitRibbonGeo.rotateX(Math.PI / 2);

  function createParametricTier(params: {
    name: string;
    startY: number;
    startStory: number;
    endStory: number;
    numFloors: number;
    flrH: number;
    isPodium: boolean;
    isLobby: boolean;
    explodeIndex: number;
    ribCount: number;
    ribWidth: number;
    ribDepth: number;
    ribFlareAtBase?: boolean;
  }): { group: THREE.Group; endY: number } {
    const {
      name,
      startY,
      startStory,
      endStory,
      numFloors,
      flrH,
      isPodium,
      isLobby,
      explodeIndex,
      ribCount,
      ribWidth,
      ribDepth,
      ribFlareAtBase = false,
    } = params;

    const totalH = numFloors * flrH;
    const group = new THREE.Group();
    group.name = name;
    group.position.y = startY;

    // 1. Seamless Lofted Curved Curtain Wall Glass Skin
    const vSteps = Math.max(10, Math.min(numFloors, 32));
    const glassGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory,
        endStory,
        totalH,
        verticalSteps: vSteps,
        radialSegments: 72,
        radialOffset: -0.35,
      })
    );
    const glassMesh = new THREE.Mesh(
      glassGeo,
      isLobby ? materials.lobbyGlass : materials.glass
    );
    glassMesh.receiveShadow = true;
    group.add(glassMesh);
    addBlueprintOverlay(group, glassGeo, 18);

    // 2. Podium Lobby Tectonics: Coquina Mastaba, Twin Cores, Yogurt Figuration, Mural Painting,
    //    Canopy Truss/Lattice, Piers/Columns/Abacus/Corbeil, Portal Ear Lugs & Garlands
    if (isLobby) {
      // Battered Coquina Mastaba Plinth around Podium Base (y = 0..8 ft)
      const mastabaGeo = trackGeo(
        buildLoftedSkinGeometry({
          startStory: 0,
          endStory: 0.6,
          totalH: 8.0,
          verticalSteps: 2,
          radialSegments: 72,
          radialOffset: 4.5,
          scaleFactor: 1.04,
        })
      );
      const mastabaMesh = new THREE.Mesh(mastabaGeo, materials.coquina);
      mastabaMesh.castShadow = true;
      mastabaMesh.receiveShadow = true;
      group.add(mastabaMesh);
      addBlueprintOverlay(group, mastabaGeo, 20);

      // Twin Sculptural Atrium Cores with Curved Wall Returns
      for (const sx of [-1, 1]) {
        const coreGeo = trackGeo(
          buildLoftedSkinGeometry({
            startStory,
            endStory,
            totalH: totalH - 0.5,
            verticalSteps: 8,
            radialSegments: 32,
            radialOffset: 0,
            scaleFactor: 0.23,
            offsetX: sx * 25,
            offsetZ: -5,
          })
        );
        const coreMesh = new THREE.Mesh(coreGeo, materials.exoskeleton);
        coreMesh.castShadow = true;
        coreMesh.receiveShadow = true;
        group.add(coreMesh);
      }

      // Glossy Alabaster-Ivory "Yogurt" Fluid Sculpture Figuration in Center Atrium
      const figCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.8, 12),
        new THREE.Vector3(-4.5, 6.5, 16),
        new THREE.Vector3(3.8, 13.0, 14),
        new THREE.Vector3(-1.8, 19.5, 10),
        new THREE.Vector3(0.5, 24.0, 12),
      ]);
      const figGeo = trackGeo(new THREE.TubeGeometry(figCurve, 36, 2.3, 14, false));
      const figureSculpture = new THREE.Mesh(figGeo, materials.yogurtShell);
      figureSculpture.castShadow = true;
      figureSculpture.receiveShadow = true;
      group.add(figureSculpture);

      // Illuminated Suprematist Lobby Mural Painting Panel mounted between Twin Cores
      const muralGeo = trackGeo(new THREE.PlaneGeometry(34, 17));
      const muralMesh = new THREE.Mesh(muralGeo, materials.muralArt);
      muralMesh.position.set(0, 14.5, 2.5);
      group.add(muralMesh);

      // 3 Warm 3000K Illuminated Organic Ceiling Coffer Rings
      const cofferGeo = trackGeo(new THREE.TorusGeometry(10.5, 1.35, 10, 36));
      cofferGeo.rotateX(Math.PI / 2);
      for (const lx of [-34, 0, 34]) {
        const panel = new THREE.Mesh(cofferGeo, materials.lobbyGlow);
        panel.position.set(lx, 26.5, 22);
        panel.scale.set(1.25, 1, 0.9);
        group.add(panel);
      }

      // Sweeping Cantilevered Organic Entrance Shell Canopy (+Z South Plaza)
      const canopyShape = new THREE.Shape();
      canopyShape.moveTo(-48, 0);
      canopyShape.bezierCurveTo(-38, 22, -18, 29, 0, 30);
      canopyShape.bezierCurveTo(18, 29, 38, 22, 48, 0);
      canopyShape.bezierCurveTo(34, 7, 16, 10, 0, 10);
      canopyShape.bezierCurveTo(-16, 10, -34, 7, -48, 0);

      const canopyGeo = trackGeo(
        new THREE.ExtrudeGeometry(canopyShape, {
          depth: 2.1,
          bevelEnabled: true,
          bevelThickness: 0.8,
          bevelSize: 1.0,
          bevelSegments: 5,
        })
      );
      canopyGeo.rotateX(Math.PI / 2 - 0.14);
      const canopyMesh = new THREE.Mesh(canopyGeo, materials.exoskeleton);
      canopyMesh.position.set(0, 19.5, 39);
      canopyMesh.castShadow = true;
      canopyMesh.receiveShadow = true;
      group.add(canopyMesh);
      addBlueprintOverlay(group, canopyGeo, 20);

      // Sweeping Canopy Space-Frame Truss & Lattice Struts underneath Canopy
      const trussChordGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 24, 8));
      trussChordGeo.rotateX(Math.PI / 2 - 0.14);
      for (const tx of [-28, -14, 0, 14, 28]) {
        const strut = new THREE.Mesh(trussChordGeo, materials.stainlessHardware);
        strut.position.set(tx, 16.8, 52);
        group.add(strut);
      }

      // Flared Canopy Support Columns + Piers + Abacus Capitals + Corbeil Brackets + Catenary Garlands
      const colShaftGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.55, 15.5, 16));
      const abacusGeo = trackGeo(new THREE.CylinderGeometry(2.6, 1.4, 1.2, 16));
      const corbeilGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.35, 8, 20, Math.PI));
      const earLugGeo = trackGeo(new THREE.CylinderGeometry(1.2, 2.8, 12, 16));

      for (const sx of [-1, 1]) {
        // Tapered Pier / Column supporting outer canopy wings
        const cx = sx * 36;
        const cz = 52;
        const col = new THREE.Mesh(colShaftGeo, materials.coquina);
        col.position.set(cx, 7.75, cz);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);

        // Abacus Capital Slab
        const abacus = new THREE.Mesh(abacusGeo, materials.champagneTrim);
        abacus.position.set(cx, 15.8, cz);
        group.add(abacus);

        // Corbeil Basket Bracket transition
        const corbeil = new THREE.Mesh(corbeilGeo, materials.exoskeleton);
        corbeil.position.set(cx, 15.0, cz);
        corbeil.rotation.y = sx * Math.PI * 0.25;
        group.add(corbeil);

        // Portal Ear Lugs (sculpted lateral wing projections flanking South entry)
        const ear = new THREE.Mesh(earLugGeo, materials.exoskeleton);
        ear.position.set(sx * 47, 6.0, 44);
        ear.rotation.z = -sx * 0.35;
        ear.scale.set(1.2, 1, 2.2);
        ear.castShadow = true;
        group.add(ear);
      }

      // Draped Catenary Garland Ribbon spanning across South Canopy Piers
      const garlandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-36, 15.5, 52),
        new THREE.Vector3(-18, 13.6, 56),
        new THREE.Vector3(0, 13.0, 57.5),
        new THREE.Vector3(18, 13.6, 56),
        new THREE.Vector3(36, 15.5, 52),
      ]);
      const garlandGeo = trackGeo(new THREE.TubeGeometry(garlandCurve, 28, 0.38, 8, false));
      const garlandMesh = new THREE.Mesh(garlandGeo, materials.champagneTrim);
      group.add(garlandMesh);

      // Stainless Spider-Glass Hardware Fittings along Lobby Glazing
      const spiderGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 1));
      const spiderInst = new THREE.InstancedMesh(
        spiderGeo,
        materials.stainlessHardware,
        18
      );
      for (let i = 0; i < 18; i++) {
        const u = 0.1 + (i / 17) * 0.3; // South arc
        const prof = getProfileAtStory(1);
        const pt = sampleParametricContour(
          u,
          prof.w,
          prof.d,
          prof.twist,
          prof.exponent,
          prof.shiftX,
          prof.shiftZ,
          0.1
        );
        _mat4.makeTranslation(pt.x, 12 + (i % 2) * 8, pt.z);
        spiderInst.setMatrixAt(i, _mat4);
      }
      spiderInst.instanceMatrix.needsUpdate = true;
      spiderInst.computeBoundingSphere();
      group.add(spiderInst);

      // Dual Curved Glass Revolving Entry Vestibules
      const drumGeo = trackGeo(new THREE.CylinderGeometry(4.4, 4.4, 10.0, 24));
      const drumCapGeo = trackGeo(new THREE.CylinderGeometry(4.8, 4.8, 0.65, 24));
      for (const dx of [-11, 11]) {
        const drum = new THREE.Mesh(drumGeo, materials.lobbyGlass);
        drum.position.set(dx, 5.0, 52);
        group.add(drum);

        const cap = new THREE.Mesh(drumCapGeo, materials.champagneTrim);
        cap.position.set(dx, 10.1, 52);
        group.add(cap);
      }
    } else {
      const coreGeo = trackGeo(
        buildLoftedSkinGeometry({
          startStory,
          endStory,
          totalH: totalH - 0.2,
          verticalSteps: Math.max(6, Math.floor(vSteps / 2)),
          radialSegments: 36,
          radialOffset: 0,
          scaleFactor: 0.43,
        })
      );
      const coreMesh = new THREE.Mesh(coreGeo, materials.core);
      group.add(coreMesh);
    }

    // 3. Instanced Curved Floor Slabs & Champagne String-Course Ribbons via Homogeneous Matrix4
    const slabInst = new THREE.InstancedMesh(
      unitSlabGeo,
      isPodium ? materials.concrete : materials.slab,
      numFloors
    );
    const ribbonInst = new THREE.InstancedMesh(
      unitRibbonGeo,
      materials.champagneTrim,
      numFloors
    );
    ribbonInst.castShadow = true;
    ribbonInst.receiveShadow = true;

    for (let f = 1; f <= numFloors; f++) {
      const storyF = THREE.MathUtils.lerp(startStory, endStory, f / numFloors);
      const prof = getProfileAtStory(storyF);
      const yPos = f * flrH;

      composeHomogeneousRingMatrix(
        _mat4,
        prof,
        yPos - 0.05,
        (prof.w - 1.2) / 2,
        (prof.d - 1.2) / 2
      );
      slabInst.setMatrixAt(f - 1, _mat4);

      composeHomogeneousRingMatrix(
        _mat4,
        prof,
        yPos + 0.1,
        (prof.w + 0.65) / 2,
        (prof.d + 0.65) / 2
      );
      ribbonInst.setMatrixAt(f - 1, _mat4);
    }
    slabInst.instanceMatrix.needsUpdate = true;
    ribbonInst.instanceMatrix.needsUpdate = true;
    slabInst.computeBoundingSphere();
    ribbonInst.computeBoundingSphere();
    group.add(slabInst, ribbonInst);

    // 4. Strain-Optimized Continuous Lofted Edge-Profile Exoskeleton Lattice Ribs
    const sampleSteps = Math.max(10, Math.min(numFloors + 2, 28));
    for (let r = 0; r < ribCount; r++) {
      const baseU = r / ribCount;
      const dir = r % 2 === 0 ? 1 : -1;
      const sweepSpan = (endStory - startStory) * 0.0042 * dir;

      const pts: THREE.Vector3[] = [];
      const normals: THREE.Vector3[] = [];
      const strainMods: number[] = [];

      for (let s = 0; s <= sampleSteps; s++) {
        const frac = s / sampleSteps;
        const story = THREE.MathUtils.lerp(startStory, endStory, frac);
        const prof = getProfileAtStory(story);
        const y = frac * totalH;

        const flare =
          ribFlareAtBase && frac < 0.9
            ? Math.pow(1 - frac / 0.9, 1.5) * 16.0
            : 0;

        const u = (baseU + sweepSpan * frac + 10) % 1;
        const pt = sampleParametricContour(
          u,
          prof.w,
          prof.d,
          prof.twist,
          prof.exponent,
          prof.shiftX,
          prof.shiftZ,
          0.95 + flare
        );
        pts.push(new THREE.Vector3(pt.x, y, pt.z));
        normals.push(new THREE.Vector3(pt.nx, 0.12, pt.nz).normalize());
        strainMods.push(THREE.MathUtils.clamp(prof.strainFactor * 0.72, 0.85, 1.35));
      }

      const finGeo = trackGeo(
        buildLoftedEdgeProfile({
          points: pts,
          outwardNormals: normals,
          widthBase: ribWidth,
          depthBase: ribDepth,
          strainMultipliers: strainMods,
          taperEnd: 0.84,
        })
      );
      const ribMesh = new THREE.Mesh(finGeo, materials.exoskeleton);
      ribMesh.castShadow = true;
      ribMesh.receiveShadow = true;
      group.add(ribMesh);
    }

    // 5. Fine Sweeping Aluminum Edge Mullions
    const mullionCount = 24;
    const mullSteps = 10;
    for (let m = 0; m < mullionCount; m++) {
      const u = m / mullionCount;
      const pts: THREE.Vector3[] = [];
      const normals: THREE.Vector3[] = [];
      for (let s = 0; s <= mullSteps; s++) {
        const frac = s / mullSteps;
        const story = THREE.MathUtils.lerp(startStory, endStory, frac);
        const prof = getProfileAtStory(story);
        const pt = sampleParametricContour(
          u,
          prof.w,
          prof.d,
          prof.twist,
          prof.exponent,
          prof.shiftX,
          prof.shiftZ,
          0.08
        );
        pts.push(new THREE.Vector3(pt.x, frac * totalH, pt.z));
        normals.push(new THREE.Vector3(pt.nx, 0, pt.nz));
      }
      const mGeo = trackGeo(
        buildLoftedEdgeProfile({
          points: pts,
          outwardNormals: normals,
          widthBase: 0.42,
          depthBase: 0.55,
          taperEnd: 0.95,
        })
      );
      const mMesh = new THREE.Mesh(mGeo, materials.aluminum);
      group.add(mMesh);
    }

    root.add(group);
    tiers.push({ group, baseY: startY, explodeIndex });

    return { group, endY: startY + totalH };
  }

  // Sculpted Floating Cantilevered Sky-Terrace Rim Collar + Cullis Drainage Groove
  function addCurvedTerraceCollar(
    parent: THREE.Group,
    story: number,
    yPos: number,
    height = 3.2
  ) {
    const prof = getProfileAtStory(story);
    const collarGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory: story - 0.5,
        endStory: story + 0.5,
        totalH: height,
        verticalSteps: 2,
        radialSegments: 72,
        radialOffset: 2.4, // cantilevered floating terrace overhang
      })
    );
    const collarMesh = new THREE.Mesh(collarGeo, materials.exoskeleton);
    collarMesh.position.y = yPos - height * 0.4;
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    parent.add(collarMesh);

    const railGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory: story,
        endStory: story,
        totalH: 2.8,
        verticalSteps: 1,
        radialSegments: 72,
        radialOffset: 1.4,
      })
    );
    const railMesh = new THREE.Mesh(railGeo, materials.lobbyGlass);
    railMesh.position.y = yPos + height * 0.55;
    parent.add(railMesh);

    const capGeo = trackGeo(new THREE.TorusGeometry(1, 0.015, 8, 64));
    capGeo.rotateX(Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, materials.champagneTrim);
    capMesh.position.set(prof.shiftX, yPos + height * 0.62, prof.shiftZ);
    capMesh.rotation.y = -prof.twist;
    capMesh.scale.set(prof.w / 2 + 2.4, 1, prof.d / 2 + 2.4);
    parent.add(capMesh);
  }

  // Build All 5 Parametric Zaha Hadid Tiers
  let yCur = 0.0;

  const podiumLobby = createParametricTier({
    name: 'ZHA_Podium_Lobby',
    startY: yCur,
    startStory: 0,
    endStory: 2,
    numFloors: 1,
    flrH: metrics.lobbyHeight,
    isPodium: true,
    isLobby: true,
    explodeIndex: 0,
    ribCount: 10,
    ribWidth: 3.8,
    ribDepth: 3.4,
    ribFlareAtBase: true,
  });
  yCur = podiumLobby.endY;

  const podiumUpper = createParametricTier({
    name: 'ZHA_Podium_Upper',
    startY: yCur,
    startStory: 2,
    endStory: 4,
    numFloors: 2,
    flrH: metrics.stdFloorHeight,
    isPodium: true,
    isLobby: false,
    explodeIndex: 1,
    ribCount: 10,
    ribWidth: 3.3,
    ribDepth: 2.9,
  });
  addCurvedTerraceCollar(podiumUpper.group, 4, 2 * metrics.stdFloorHeight, 3.0);
  yCur = podiumUpper.endY;

  const tier1 = createParametricTier({
    name: 'ZHA_Tower_T1_Fl05_70',
    startY: yCur,
    startStory: 4,
    endStory: 70,
    numFloors: 66,
    flrH: metrics.stdFloorHeight,
    isPodium: false,
    isLobby: false,
    explodeIndex: 2,
    ribCount: 12,
    ribWidth: 2.8,
    ribDepth: 2.4,
  });
  addCurvedTerraceCollar(tier1.group, 70, 66 * metrics.stdFloorHeight, 3.4);
  yCur = tier1.endY;

  const tier2 = createParametricTier({
    name: 'ZHA_Tower_T2_Fl71_90',
    startY: yCur,
    startStory: 70,
    endStory: 90,
    numFloors: 20,
    flrH: metrics.stdFloorHeight,
    isPodium: false,
    isLobby: false,
    explodeIndex: 3,
    ribCount: 10,
    ribWidth: 2.35,
    ribDepth: 2.05,
  });
  addCurvedTerraceCollar(tier2.group, 90, 20 * metrics.stdFloorHeight, 3.2);
  yCur = tier2.endY;

  const tier3 = createParametricTier({
    name: 'ZHA_Tower_T3_Fl91_100',
    startY: yCur,
    startStory: 90,
    endStory: 100,
    numFloors: 10,
    flrH: metrics.stdFloorHeight,
    isPodium: false,
    isLobby: false,
    explodeIndex: 4,
    ribCount: 8,
    ribWidth: 2.0,
    ribDepth: 1.75,
  });

  const tier3LocalTop = 10 * metrics.stdFloorHeight;
  const topProf = getProfileAtStory(100);

  // Sculptural Crown, Open Oculus Halo, Radial Helipad Truss, Flush Crocket Crests & Dorsal Kibosh Spire
  const crownGroup = new THREE.Group();
  crownGroup.name = 'ZHA_Sculptural_Crown_Helipad';
  crownGroup.position.y = tier3LocalTop;

  // Tapered Sculptural Elliptical Mechanical Penthouse
  const mechGeo = trackGeo(new THREE.CylinderGeometry(1, 1.18, 14, 48));
  const mechPenthouse = new THREE.Mesh(mechGeo, materials.exoskeleton);
  mechPenthouse.position.set(topProf.shiftX, 7.0, topProf.shiftZ);
  mechPenthouse.rotation.y = -topProf.twist;
  mechPenthouse.scale.set(23, 1, 15.5);
  mechPenthouse.castShadow = true;
  mechPenthouse.receiveShadow = true;
  crownGroup.add(mechPenthouse);

  // Clean Sweeping Cantilevered Oculus Halo Frame encircling the Helipad (open to the sky)
  const oculusR = 26.5;
  const oculusGeo = trackGeo(new THREE.TorusGeometry(oculusR, 1.15, 12, 64));
  oculusGeo.rotateX(Math.PI / 2);
  const oculusHalo = new THREE.Mesh(oculusGeo, materials.exoskeleton);
  oculusHalo.position.set(topProf.shiftX, 22.5, topProf.shiftZ);
  oculusHalo.rotation.set(0.08, -topProf.twist, -0.05); // subtle dynamic ZHA cant
  oculusHalo.scale.set(1.12, 1.0, 0.96);
  oculusHalo.castShadow = true;
  oculusHalo.receiveShadow = true;
  crownGroup.add(oculusHalo);

  // Champagne Trim Crest along the Oculus Halo
  const oculusTrimGeo = trackGeo(new THREE.TorusGeometry(oculusR + 0.95, 0.32, 8, 64));
  oculusTrimGeo.rotateX(Math.PI / 2);
  const oculusTrim = new THREE.Mesh(oculusTrimGeo, materials.champagneTrim);
  oculusTrim.position.copy(oculusHalo.position);
  oculusTrim.rotation.copy(oculusHalo.rotation);
  oculusTrim.scale.copy(oculusHalo.scale);
  crownGroup.add(oculusTrim);

  // 4 Sweeping Peripheral Wing-Arches rising cleanly from Floor 100 perimeter to support the Oculus Halo
  for (let a = 0; a < 4; a++) {
    const u = a / 4 + 0.125;
    const pBase = sampleParametricContour(
      u,
      topProf.w,
      topProf.d,
      topProf.twist,
      topProf.exponent,
      topProf.shiftX,
      topProf.shiftZ,
      1.0
    );

    const haloAngle = u * Math.PI * 2 - topProf.twist;
    const hx = topProf.shiftX + Math.cos(haloAngle) * oculusR * 1.12;
    const hz = topProf.shiftZ + Math.sin(haloAngle) * oculusR * 0.96;
    const hy = 22.5 - Math.sin(haloAngle) * 1.8;

    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(pBase.x, -0.5, pBase.z),
      new THREE.Vector3(
        THREE.MathUtils.lerp(pBase.x, hx, 0.45),
        11.5,
        THREE.MathUtils.lerp(pBase.z, hz, 0.45)
      ),
      new THREE.Vector3(hx, hy, hz),
    ]);

    const wingPts = wingCurve.getPoints(16);
    const wingNormals = wingPts.map((pt) =>
      new THREE.Vector3(pt.x - topProf.shiftX, 2.0, pt.z - topProf.shiftZ).normalize()
    );

    const wingGeo = trackGeo(
      buildLoftedEdgeProfile({
        points: wingPts,
        outwardNormals: wingNormals,
        widthBase: 2.3,
        depthBase: 1.9,
        taperEnd: 0.72,
      })
    );
    const wingMesh = new THREE.Mesh(wingGeo, materials.exoskeleton);
    wingMesh.castShadow = true;
    crownGroup.add(wingMesh);

    // Sleek Flush Champagne Dorsal Crocket Ridge integrated along Wing-Arch Shoulder
    const crocketPt = wingCurve.getPoint(0.62);
    const crocketGeo = trackGeo(new THREE.BoxGeometry(0.45, 3.8, 1.4));
    const crocket = new THREE.Mesh(crocketGeo, materials.champagneTrim);
    crocket.position.copy(crocketPt);
    crocket.lookAt(topProf.shiftX, crocketPt.y + 4, topProf.shiftZ);
    crownGroup.add(crocket);
  }

  // Sleek Asymmetric Dorsal Kibosh Crown Finial rising cleanly from the North-West Oculus Shoulder (clear of helipad)
  const spireBaseAngle = -Math.PI * 0.75 - topProf.twist;
  const sx0 = topProf.shiftX + Math.cos(spireBaseAngle) * oculusR * 1.12;
  const sz0 = topProf.shiftZ + Math.sin(spireBaseAngle) * oculusR * 0.96;
  const spireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx0, 20.5, sz0),
    new THREE.Vector3(sx0 * 0.92 + topProf.shiftX * 0.08, 32.0, sz0 * 0.92 + topProf.shiftZ * 0.08),
    new THREE.Vector3(sx0 * 0.85 + topProf.shiftX * 0.15, 44.0, sz0 * 0.85 + topProf.shiftZ * 0.15),
  ]);
  const spirePts = spireCurve.getPoints(16);
  const spireNormals = spirePts.map((pt) =>
    new THREE.Vector3(pt.x - topProf.shiftX, 0.5, pt.z - topProf.shiftZ).normalize()
  );
  const spireGeo = trackGeo(
    buildLoftedEdgeProfile({
      points: spirePts,
      outwardNormals: spireNormals,
      widthBase: 1.8,
      depthBase: 2.2,
      taperEnd: 0.12, // razor-sharp aerodynamic tip
    })
  );
  const kiboshSpire = new THREE.Mesh(spireGeo, materials.champagneTrim);
  kiboshSpire.castShadow = true;
  crownGroup.add(kiboshSpire);

  // Helipad Pedestal & Radial Stainless Under-Deck Truss Struts
  const pedGeo = trackGeo(new THREE.CylinderGeometry(11.5, 14.0, 4.0, 36));
  const helipadPedestal = new THREE.Mesh(pedGeo, materials.concrete);
  helipadPedestal.position.set(topProf.shiftX, 14.0 + 2.0, topProf.shiftZ);
  helipadPedestal.castShadow = true;
  helipadPedestal.receiveShadow = true;
  crownGroup.add(helipadPedestal);

  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 12.0, 8));
  for (let s = 0; s < 8; s++) {
    const ang = (s / 8) * Math.PI * 2;
    const strut = new THREE.Mesh(strutGeo, materials.stainlessHardware);
    strut.position.set(
      topProf.shiftX + Math.cos(ang) * 14.5,
      15.8,
      topProf.shiftZ + Math.sin(ang) * 14.5
    );
    strut.lookAt(topProf.shiftX, 11.5, topProf.shiftZ);
    strut.rotateX(Math.PI / 2);
    crownGroup.add(strut);
  }

  const padGeo = trackGeo(new THREE.CylinderGeometry(21.5, 21.5, 1.2, 48));
  const helipadDeck = new THREE.Mesh(padGeo, [
    materials.helipadSide,
    materials.helipadTop,
    materials.helipadSide,
  ]);
  helipadDeck.position.set(topProf.shiftX, 18.0 + 0.6, topProf.shiftZ);
  helipadDeck.castShadow = true;
  helipadDeck.receiveShadow = true;
  crownGroup.add(helipadDeck);

  const ringGeo = trackGeo(new THREE.TorusGeometry(21.8, 0.32, 10, 48));
  ringGeo.rotateX(Math.PI / 2);
  const safetyRing = new THREE.Mesh(ringGeo, materials.champagneTrim);
  safetyRing.position.set(topProf.shiftX, 18.6, topProf.shiftZ);
  crownGroup.add(safetyRing);

  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.6, 12, 12));
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const beacon = new THREE.Mesh(beaconGeo, materials.beaconRed);
    beacon.position.set(
      topProf.shiftX + Math.cos(ang) * 21.8,
      19.25,
      topProf.shiftZ + Math.sin(ang) * 21.8
    );
    crownGroup.add(beacon);
  }

  tier3.group.add(crownGroup);

  return {
    root,
    tiers,
    metrics,
    setBlueprintVisible: (visible: boolean) => {
      blueprintLines.forEach((l) => {
        l.visible = visible;
      });
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
