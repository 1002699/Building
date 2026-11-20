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
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function safeComputeTangents(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index && geo.attributes.position && geo.attributes.normal && geo.attributes.uv) {
    geo.computeTangents();
  }
  return geo;
}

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
  uvRepeatU?: number;
  uvRepeatV?: number;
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
    uvRepeatU = 4,
    uvRepeatV,
  } = params;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const vScale = uvRepeatV ?? Math.max(1, (endStory - startStory) / 5);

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
      uvs.push(u * uvRepeatU, v * vScale);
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
  return safeComputeTangents(geo);
}

/**
 * Builds a high-subdivision, UV-mapped 8-point chamfered aerodynamic lofted edge profile
 * so satin brushed metal normal maps and anisotropic specular highlights flow continuously
 * along the sweeping exoskeleton ribs, mullions, wing-arches, and dorsal spire.
 */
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

  // 8-point sculpted aerodynamic bevel section (duplicated seam vertex at end for clean UVs)
  const profile2D: Array<[number, number]> = [
    [-widthBase * 0.52, -depthBase * 0.28],
    [widthBase * 0.52, -depthBase * 0.28],
    [widthBase * 0.48, depthBase * 0.14],
    [widthBase * 0.34, depthBase * 0.52],
    [widthBase * 0.14, depthBase * 0.82],
    [-widthBase * 0.14, depthBase * 0.82],
    [-widthBase * 0.34, depthBase * 0.52],
    [-widthBase * 0.48, depthBase * 0.14],
    [-widthBase * 0.52, -depthBase * 0.28],
  ];
  const pCount = profile2D.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();

  // Precompute cumulative arc length for distortion-free V UVs
  const arcLengths: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < steps; i++) {
    totalLen += points[i].distanceTo(points[i - 1]);
    arcLengths.push(totalLen);
  }
  const uvVScale = Math.max(1, totalLen / 32);

  for (let i = 0; i < steps; i++) {
    const frac = i / (steps - 1);
    const vCoord = totalLen > 0.001 ? (arcLengths[i] / totalLen) * uvVScale : frac;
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
      uvs.push(j / (pCount - 1), vCoord);
    }
  }

  for (let i = 0; i < steps - 1; i++) {
    for (let j = 0; j < pCount - 1; j++) {
      const a = i * pCount + j;
      const b = a + 1;
      const c = (i + 1) * pCount + j;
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
  return safeComputeTangents(geo);
}

function createNormalizedSuperellipseShape(exponent: number, segments = 96): THREE.Shape {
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

/**
 * Helper to compose an instance matrix connecting point A to point B with a unit-height Y cylinder.
 */
function setStrutMatrix(
  inst: THREE.InstancedMesh,
  index: number,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number
) {
  _pos.addVectors(a, b).multiplyScalar(0.5);
  _dir.subVectors(b, a);
  const len = _dir.length();
  if (len < 0.0001) return;
  _dir.divideScalar(len);
  _quat.setFromUnitVectors(_up, _dir);
  _scale.set(radius, len, radius);
  _mat4.compose(_pos, _quat, _scale);
  inst.setMatrixAt(index, _mat4);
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

  // High-subdivision superellipse floor slabs & chamfered champagne-bronze spandrel trim ribbons
  const unitShape = createNormalizedSuperellipseShape(2.3, 96);
  const unitSlabGeo = trackGeo(
    new THREE.ExtrudeGeometry(unitShape, {
      depth: 0.58,
      bevelEnabled: false,
      curveSegments: 1,
    })
  );
  unitSlabGeo.rotateX(Math.PI / 2);

  const unitRibbonGeo = trackGeo(
    new THREE.ExtrudeGeometry(unitShape, {
      depth: 0.54,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.24,
      bevelSegments: 4,
    })
  );
  unitRibbonGeo.rotateX(Math.PI / 2);
  unitRibbonGeo.computeVertexNormals();

  // Shared unit cylinder & node sphere for instanced space-frames & balustrade stanchions
  const unitTubeGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 14, 1));
  const unitNodeGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));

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

    // 1. High-Subdivision Lofted Curved Curtain-Wall Architectural Glass Skin
    const vSteps = Math.max(14, Math.min(numFloors, 44));
    const glassGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory,
        endStory,
        totalH,
        verticalSteps: vSteps,
        radialSegments: 96,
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

    // 2. Podium Lobby Tectonics: High-Subdivision Displaced Coquina Mastaba & Piers,
    //    3000K Architectural Coffer Ceiling, Triangulated Cantilevered Canopy Space-Frame,
    //    Twin Atrium Cores, Yogurt Figuration & Illuminated Suprematist Mural
    if (isLobby) {
      // High-Subdivision Battered Porous Coquina Limestone Mastaba Plinth (y = 0..8.5 ft)
      // 28 vertical steps × 160 radial segments so vertex displacement carves genuine limestone relief
      const mastabaGeo = trackGeo(
        buildLoftedSkinGeometry({
          startStory: 0,
          endStory: 0.7,
          totalH: 8.5,
          verticalSteps: 28,
          radialSegments: 160,
          radialOffset: 4.8,
          scaleFactor: 1.04,
          uvRepeatU: 10,
          uvRepeatV: 1.4,
        })
      );
      const mastabaMesh = new THREE.Mesh(mastabaGeo, materials.coquina);
      mastabaMesh.castShadow = true;
      mastabaMesh.receiveShadow = true;
      group.add(mastabaMesh);
      addBlueprintOverlay(group, mastabaGeo, 22);

      // Chamfered Champagne-Bronze Mastaba Coping Collar (y = 8.5 ft)
      const mastabaProf = getProfileAtStory(0.7);
      const copingCurvePts: THREE.Vector3[] = [];
      for (let i = 0; i < 96; i++) {
        const pt = sampleParametricContour(
          i / 96,
          mastabaProf.w * 1.04,
          mastabaProf.d * 1.04,
          mastabaProf.twist,
          mastabaProf.exponent,
          mastabaProf.shiftX,
          mastabaProf.shiftZ,
          4.85
        );
        copingCurvePts.push(new THREE.Vector3(pt.x, 8.55, pt.z));
      }
      const copingGeo = trackGeo(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(copingCurvePts, true), 112, 0.32, 10, true)
      );
      const copingMesh = new THREE.Mesh(copingGeo, materials.champagneTrim);
      copingMesh.castShadow = true;
      group.add(copingMesh);

      // Twin Sculptural Atrium Cores
      for (const sx of [-1, 1]) {
        const coreGeo = trackGeo(
          buildLoftedSkinGeometry({
            startStory,
            endStory,
            totalH: totalH - 0.5,
            verticalSteps: 12,
            radialSegments: 48,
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

      // Sculpted Coquina & Champagne Bronze Lobby Reception Monolith
      const deskGeo = trackGeo(new THREE.CylinderGeometry(8.5, 9.2, 3.6, 48, 8));
      const deskMesh = new THREE.Mesh(deskGeo, materials.coquina);
      deskMesh.position.set(0, 1.8, 22);
      deskMesh.scale.set(1.5, 1, 0.52);
      deskMesh.castShadow = true;
      deskMesh.receiveShadow = true;
      group.add(deskMesh);

      const deskTopGeo = trackGeo(new THREE.CylinderGeometry(8.7, 8.7, 0.28, 48));
      const deskTop = new THREE.Mesh(deskTopGeo, materials.champagneTrim);
      deskTop.position.set(0, 3.74, 22);
      deskTop.scale.set(1.5, 1, 0.52);
      group.add(deskTop);

      // Glossy Alabaster-Ivory "Yogurt" Fluid Sculpture Figuration in Center Atrium
      const figCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.8, 12),
        new THREE.Vector3(-4.5, 6.5, 16),
        new THREE.Vector3(3.8, 13.0, 14),
        new THREE.Vector3(-1.8, 19.5, 10),
        new THREE.Vector3(0.5, 24.0, 12),
      ]);
      const figGeo = trackGeo(new THREE.TubeGeometry(figCurve, 64, 2.3, 24, false));
      const figureSculpture = new THREE.Mesh(figGeo, materials.yogurtShell);
      figureSculpture.castShadow = true;
      figureSculpture.receiveShadow = true;
      group.add(figureSculpture);

      // Illuminated Suprematist Lobby Mural Painting Panel mounted between Twin Cores
      const muralGeo = trackGeo(new THREE.PlaneGeometry(34, 17));
      const muralMesh = new THREE.Mesh(muralGeo, materials.muralArt);
      muralMesh.position.set(0, 14.5, 2.5);
      group.add(muralMesh);

      // Warm 3000K Architectural Coffer Ceiling Assemblies (recessed bronze bezel + luminous diffuser)
      const cofferLightGeo = trackGeo(new THREE.TorusGeometry(10.5, 1.25, 16, 56));
      cofferLightGeo.rotateX(Math.PI / 2);
      const cofferOuterBezelGeo = trackGeo(new THREE.TorusGeometry(12.2, 0.45, 12, 56));
      cofferOuterBezelGeo.rotateX(Math.PI / 2);
      const cofferInnerDiskGeo = trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.4, 40));

      for (const lx of [-34, 0, 34]) {
        const lightRing = new THREE.Mesh(cofferLightGeo, materials.lobbyGlow);
        lightRing.position.set(lx, 26.8, 22);
        lightRing.scale.set(1.25, 1, 0.9);
        group.add(lightRing);

        const bezel = new THREE.Mesh(cofferOuterBezelGeo, materials.champagneTrim);
        bezel.position.set(lx, 26.5, 22);
        bezel.scale.set(1.25, 1, 0.9);
        group.add(bezel);

        const coreGlow = new THREE.Mesh(cofferInnerDiskGeo, materials.lobbyGlow);
        coreGlow.position.set(lx, 27.1, 22);
        coreGlow.scale.set(1.25, 1, 0.9);
        group.add(coreGlow);
      }

      // Warm 3000K Perimeter Lobby Cove Linear Strip
      const coveCurvePts: THREE.Vector3[] = [];
      const lobbyProf = getProfileAtStory(1.6);
      for (let i = 0; i < 72; i++) {
        const pt = sampleParametricContour(
          i / 72,
          lobbyProf.w * 0.92,
          lobbyProf.d * 0.92,
          lobbyProf.twist,
          lobbyProf.exponent,
          lobbyProf.shiftX,
          lobbyProf.shiftZ,
          0
        );
        coveCurvePts.push(new THREE.Vector3(pt.x, 28.1, pt.z));
      }
      const coveGeo = trackGeo(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coveCurvePts, true), 96, 0.35, 8, true)
      );
      const coveStrip = new THREE.Mesh(coveGeo, materials.lobbyGlow);
      group.add(coveStrip);

      // Sweeping Cantilevered Organic Entrance Shell Canopy (+Z South Plaza)
      const canopyShape = new THREE.Shape();
      canopyShape.moveTo(-48, 0);
      canopyShape.bezierCurveTo(-38, 22, -18, 29, 0, 30);
      canopyShape.bezierCurveTo(18, 29, 38, 22, 48, 0);
      canopyShape.bezierCurveTo(34, 7, 16, 10, 0, 10);
      canopyShape.bezierCurveTo(-16, 10, -34, 7, -48, 0);

      const canopyGeo = trackGeo(
        new THREE.ExtrudeGeometry(canopyShape, {
          depth: 1.9,
          bevelEnabled: true,
          bevelThickness: 0.72,
          bevelSize: 0.95,
          bevelSegments: 6,
          curveSegments: 32,
        })
      );
      canopyGeo.rotateX(Math.PI / 2 - 0.14);
      const canopyMesh = new THREE.Mesh(canopyGeo, materials.exoskeleton);
      canopyMesh.position.set(0, 19.8, 39);
      canopyMesh.castShadow = true;
      canopyMesh.receiveShadow = true;
      group.add(canopyMesh);
      addBlueprintOverlay(group, canopyGeo, 20);

      // -----------------------------------------------------------------------
      // FULL 3D TRIANGULATED CANTILEVERED CANOPY SPACE-FRAME TRUSS
      // Upper swept grid + lower catenary chords + triangulated V-web + spherical nodes
      // -----------------------------------------------------------------------
      const sfGroup = new THREE.Group();
      sfGroup.name = 'ZHA_Canopy_SpaceFrame';
      const uCols = 9; // span across -38..+38
      const vRows = 5; // cantilever depth z = 44..64

      const topNodes: THREE.Vector3[][] = [];
      const botNodes: THREE.Vector3[][] = [];

      for (let r = 0; r < vRows; r++) {
        const vf = r / (vRows - 1); // 0 near building, 1 at outer tip
        const zBase = THREE.MathUtils.lerp(44.5, 64.5, vf);
        const halfSpan = THREE.MathUtils.lerp(40.0, 24.5, Math.pow(vf, 1.35));
        const yTopBase = THREE.MathUtils.lerp(18.6, 21.3, vf);
        const trussDepth = THREE.MathUtils.lerp(3.1, 1.15, vf);

        const tRow: THREE.Vector3[] = [];
        const bRow: THREE.Vector3[] = [];

        for (let c = 0; c < uCols; c++) {
          const uf = c / (uCols - 1) - 0.5; // -0.5..0.5
          const archLift = (1 - 4 * uf * uf) * (1.2 + vf * 1.4);
          const zCurve = zBase + (1 - 4 * uf * uf) * (vf * 3.8);
          const x = uf * 2 * halfSpan;
          const yTop = yTopBase + archLift;
          tRow.push(new THREE.Vector3(x, yTop, zCurve));
          if (c < uCols - 1 && r < vRows - 1) {
            const ufMid = (c + 0.5) / (uCols - 1) - 0.5;
            const vfMid = (r + 0.5) / (vRows - 1);
            const zMid = THREE.MathUtils.lerp(44.5, 64.5, vfMid) + (1 - 4 * ufMid * ufMid) * (vfMid * 3.8);
            const halfMid = THREE.MathUtils.lerp(40.0, 24.5, Math.pow(vfMid, 1.35));
            const yMidTop = THREE.MathUtils.lerp(18.6, 21.3, vfMid) + (1 - 4 * ufMid * ufMid) * (1.2 + vfMid * 1.4);
            bRow.push(new THREE.Vector3(ufMid * 2 * halfMid, yMidTop - trussDepth, zMid));
          }
        }
        topNodes.push(tRow);
        if (bRow.length > 0) botNodes.push(bRow);
      }

      const struts: Array<[THREE.Vector3, THREE.Vector3, number]> = [];
      const spherePositions: THREE.Vector3[] = [];

      // Collect upper chord members & nodes
      for (let r = 0; r < vRows; r++) {
        for (let c = 0; c < uCols; c++) {
          spherePositions.push(topNodes[r][c]);
          if (c < uCols - 1) {
            struts.push([topNodes[r][c], topNodes[r][c + 1], 0.2]);
          }
          if (r < vRows - 1) {
            struts.push([topNodes[r][c], topNodes[r + 1][c], 0.22]);
          }
        }
      }

      // Collect lower catenary chord members & 4-way pyramidal web diagonals
      for (let r = 0; r < vRows - 1; r++) {
        for (let c = 0; c < uCols - 1; c++) {
          const bn = botNodes[r][c];
          spherePositions.push(bn);
          // 4 pyramidal diagonals up to the 4 surrounding top nodes
          struts.push([bn, topNodes[r][c], 0.14]);
          struts.push([bn, topNodes[r][c + 1], 0.14]);
          struts.push([bn, topNodes[r + 1][c], 0.14]);
          struts.push([bn, topNodes[r + 1][c + 1], 0.14]);

          if (c < uCols - 2) {
            struts.push([bn, botNodes[r][c + 1], 0.18]);
          }
          if (r < vRows - 2) {
            struts.push([bn, botNodes[r + 1][c], 0.2]);
          }
        }
      }

      const strutInst = new THREE.InstancedMesh(
        unitTubeGeo,
        materials.stainlessHardware,
        struts.length
      );
      struts.forEach(([a, b, rad], idx) => setStrutMatrix(strutInst, idx, a, b, rad));
      strutInst.instanceMatrix.needsUpdate = true;
      strutInst.computeBoundingSphere();
      strutInst.castShadow = true;
      sfGroup.add(strutInst);

      const nodeInst = new THREE.InstancedMesh(
        unitNodeGeo,
        materials.champagneTrim,
        spherePositions.length
      );
      spherePositions.forEach((p, idx) => {
        _mat4.makeTranslation(p.x, p.y, p.z);
        _scale.setScalar(0.36);
        _mat4.scale(_scale);
        nodeInst.setMatrixAt(idx, _mat4);
      });
      nodeInst.instanceMatrix.needsUpdate = true;
      nodeInst.computeBoundingSphere();
      sfGroup.add(nodeInst);
      group.add(sfGroup);

      // High-Subdivision Displaced Porous Coquina Support Piers & Columns + Abacus + Corbeils
      const colShaftGeo = trackGeo(new THREE.CylinderGeometry(1.18, 1.62, 15.5, 48, 32));
      safeComputeTangents(colShaftGeo);
      const colPedestalGeo = trackGeo(new THREE.CylinderGeometry(1.95, 2.25, 1.8, 48, 8));
      safeComputeTangents(colPedestalGeo);
      const abacusGeo = trackGeo(new THREE.CylinderGeometry(2.7, 1.45, 1.25, 32));
      const corbeilGeo = trackGeo(new THREE.TorusGeometry(2.15, 0.36, 14, 32, Math.PI));
      const earLugGeo = trackGeo(new THREE.CylinderGeometry(1.2, 2.8, 12, 36, 12));

      for (const sx of [-1, 1]) {
        const cx = sx * 36;
        const cz = 52;

        const pedestal = new THREE.Mesh(colPedestalGeo, materials.coquina);
        pedestal.position.set(cx, 0.9, cz);
        pedestal.castShadow = true;
        pedestal.receiveShadow = true;
        group.add(pedestal);

        const col = new THREE.Mesh(colShaftGeo, materials.coquina);
        col.position.set(cx, 8.6, cz);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);

        const abacus = new THREE.Mesh(abacusGeo, materials.champagneTrim);
        abacus.position.set(cx, 16.4, cz);
        group.add(abacus);

        const corbeil = new THREE.Mesh(corbeilGeo, materials.exoskeleton);
        corbeil.position.set(cx, 15.6, cz);
        corbeil.rotation.y = sx * Math.PI * 0.25;
        group.add(corbeil);

        const ear = new THREE.Mesh(earLugGeo, materials.exoskeleton);
        ear.position.set(sx * 47, 6.0, 44);
        ear.rotation.z = -sx * 0.35;
        ear.scale.set(1.2, 1, 2.2);
        ear.castShadow = true;
        group.add(ear);
      }

      // Draped Catenary Garland Ribbon spanning across South Canopy Piers
      const garlandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-36, 16.0, 52),
        new THREE.Vector3(-18, 14.1, 56),
        new THREE.Vector3(0, 13.5, 57.5),
        new THREE.Vector3(18, 14.1, 56),
        new THREE.Vector3(36, 16.0, 52),
      ]);
      const garlandGeo = trackGeo(new THREE.TubeGeometry(garlandCurve, 44, 0.38, 12, false));
      const garlandMesh = new THREE.Mesh(garlandGeo, materials.champagneTrim);
      group.add(garlandMesh);

      // Machined Stainless Spider-Glass Hardware Fittings along Lobby Glazing
      const spiderGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 2));
      const spiderInst = new THREE.InstancedMesh(
        spiderGeo,
        materials.stainlessHardware,
        24
      );
      for (let i = 0; i < 24; i++) {
        const u = 0.08 + (i / 23) * 0.34;
        const prof = getProfileAtStory(1);
        const pt = sampleParametricContour(
          u,
          prof.w,
          prof.d,
          prof.twist,
          prof.exponent,
          prof.shiftX,
          prof.shiftZ,
          0.12
        );
        _mat4.makeTranslation(pt.x, 11 + (i % 2) * 9, pt.z);
        spiderInst.setMatrixAt(i, _mat4);
      }
      spiderInst.instanceMatrix.needsUpdate = true;
      spiderInst.computeBoundingSphere();
      group.add(spiderInst);

      // Dual Curved Glass Revolving Entry Vestibules
      const drumGeo = trackGeo(new THREE.CylinderGeometry(4.4, 4.4, 10.0, 40));
      const drumCapGeo = trackGeo(new THREE.CylinderGeometry(4.85, 4.85, 0.7, 40));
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
          verticalSteps: Math.max(8, Math.floor(vSteps / 2)),
          radialSegments: 48,
          radialOffset: 0,
          scaleFactor: 0.43,
        })
      );
      const coreMesh = new THREE.Mesh(coreGeo, materials.core);
      group.add(coreMesh);
    }

    // 3. Instanced Curved Floor Slabs & Champagne-Bronze Trim Ribbons via Homogeneous Matrix4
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

    // 4. High-Subdivision Strain-Weighted Champagne-Titanium Exoskeleton Lattice Ribs
    const sampleSteps = Math.max(16, Math.min(numFloors + 6, 44));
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

    // 5. Fine Sweeping Satin Anodized Aluminum Curtain-Wall Mullions
    const mullionCount = 28;
    const mullSteps = 16;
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
          depthBase: 0.58,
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

  // ---------------------------------------------------------------------------
  // ARCHITECTURAL CANTILEVERED SKY-TERRACE COLLAR + LAMINATED GLASS RAILINGS
  // Recessed bronze base shoe + stainless spider stanchions + laminated glass + top bronze handrail
  // ---------------------------------------------------------------------------
  function addCurvedTerraceCollar(
    parent: THREE.Group,
    story: number,
    yPos: number,
    height = 3.2
  ) {
    const prof = getProfileAtStory(story);
    const overhang = 2.6;

    // 1. Sculpted cantilevered titanium collar slab
    const collarGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory: story - 0.5,
        endStory: story + 0.5,
        totalH: height,
        verticalSteps: 4,
        radialSegments: 96,
        radialOffset: overhang,
      })
    );
    const collarMesh = new THREE.Mesh(collarGeo, materials.exoskeleton);
    collarMesh.position.y = yPos - height * 0.4;
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    parent.add(collarMesh);

    const railBaseY = yPos + height * 0.6;
    const railHeight = 3.8;

    // 2. Continuous laminated transmissive glass balustrade skin
    const railGeo = trackGeo(
      buildLoftedSkinGeometry({
        startStory: story,
        endStory: story,
        totalH: railHeight,
        verticalSteps: 2,
        radialSegments: 96,
        radialOffset: overhang - 0.45,
      })
    );
    const railMesh = new THREE.Mesh(railGeo, materials.lobbyGlass);
    railMesh.position.y = railBaseY;
    parent.add(railMesh);

    // 3. Swept champagne-bronze base shoe channel & top handrail along exact superellipse contour
    const shoePts: THREE.Vector3[] = [];
    const topRailPts: THREE.Vector3[] = [];
    const contourSegs = 80;
    for (let i = 0; i < contourSegs; i++) {
      const pt = sampleParametricContour(
        i / contourSegs,
        prof.w,
        prof.d,
        prof.twist,
        prof.exponent,
        prof.shiftX,
        prof.shiftZ,
        overhang - 0.45
      );
      shoePts.push(new THREE.Vector3(pt.x, railBaseY + 0.14, pt.z));
      topRailPts.push(new THREE.Vector3(pt.x, railBaseY + railHeight + 0.08, pt.z));
    }

    const shoeGeo = trackGeo(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shoePts, true), 96, 0.24, 10, true)
    );
    const shoeMesh = new THREE.Mesh(shoeGeo, materials.champagneTrim);
    parent.add(shoeMesh);

    const topRailGeo = trackGeo(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topRailPts, true), 96, 0.22, 12, true)
    );
    const topRailMesh = new THREE.Mesh(topRailGeo, materials.champagneTrim);
    topRailMesh.castShadow = true;
    parent.add(topRailMesh);

    // 4. Instanced brushed stainless vertical stanchions & spider glass clamps
    const postCount = 36;
    const postInst = new THREE.InstancedMesh(
      unitTubeGeo,
      materials.stainlessHardware,
      postCount
    );
    for (let i = 0; i < postCount; i++) {
      const pt = sampleParametricContour(
        i / postCount,
        prof.w,
        prof.d,
        prof.twist,
        prof.exponent,
        prof.shiftX,
        prof.shiftZ,
        overhang - 0.65
      );
      const pBot = new THREE.Vector3(pt.x, railBaseY, pt.z);
      const pTop = new THREE.Vector3(pt.x, railBaseY + railHeight + 0.05, pt.z);
      setStrutMatrix(postInst, i, pBot, pTop, 0.14);
    }
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    parent.add(postInst);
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

  // ---------------------------------------------------------------------------
  // CLEAN SCULPTURAL CROWN: OPEN CANTILEVERED OCULUS HALO, 4 WING-ARCHES,
  // ASYMMETRIC NW DORSAL KIBOSH SPIRE, FAA/ICAO HELIPAD, SAFETY NET & BEACONS
  // ---------------------------------------------------------------------------
  const crownGroup = new THREE.Group();
  crownGroup.name = 'ZHA_Sculptural_Crown_Helipad';
  crownGroup.position.y = tier3LocalTop;

  // Tapered Sculptural Elliptical Mechanical Penthouse
  const mechGeo = trackGeo(new THREE.CylinderGeometry(1, 1.18, 14, 64, 4));
  const mechPenthouse = new THREE.Mesh(mechGeo, materials.exoskeleton);
  mechPenthouse.position.set(topProf.shiftX, 7.0, topProf.shiftZ);
  mechPenthouse.rotation.y = -topProf.twist;
  mechPenthouse.scale.set(23, 1, 15.5);
  mechPenthouse.castShadow = true;
  mechPenthouse.receiveShadow = true;
  crownGroup.add(mechPenthouse);

  // Clean Sweeping Cantilevered Oculus Halo Frame encircling the Helipad (open to the sky)
  const oculusR = 26.5;
  const oculusGeo = trackGeo(new THREE.TorusGeometry(oculusR, 1.15, 20, 96));
  oculusGeo.rotateX(Math.PI / 2);
  const oculusHalo = new THREE.Mesh(oculusGeo, materials.exoskeleton);
  oculusHalo.position.set(topProf.shiftX, 22.5, topProf.shiftZ);
  oculusHalo.rotation.set(0.08, -topProf.twist, -0.05);
  oculusHalo.scale.set(1.12, 1.0, 0.96);
  oculusHalo.castShadow = true;
  oculusHalo.receiveShadow = true;
  crownGroup.add(oculusHalo);

  // Champagne-Bronze Trim Crest along the Oculus Halo
  const oculusTrimGeo = trackGeo(new THREE.TorusGeometry(oculusR + 0.95, 0.34, 14, 96));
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

    const wingPts = wingCurve.getPoints(24);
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

    // Flush Champagne-Bronze Dorsal Crocket Ridge integrated along Wing-Arch Shoulder
    const crocketPt = wingCurve.getPoint(0.62);
    const crocketGeo = trackGeo(new THREE.BoxGeometry(0.45, 3.8, 1.4));
    const crocket = new THREE.Mesh(crocketGeo, materials.champagneTrim);
    crocket.position.copy(crocketPt);
    crocket.lookAt(topProf.shiftX, crocketPt.y + 4, topProf.shiftZ);
    crownGroup.add(crocket);
  }

  // Sleek Asymmetric Dorsal Kibosh Crown Finial rising cleanly from the North-West Oculus Shoulder
  const spireBaseAngle = -Math.PI * 0.75 - topProf.twist;
  const sx0 = topProf.shiftX + Math.cos(spireBaseAngle) * oculusR * 1.12;
  const sz0 = topProf.shiftZ + Math.sin(spireBaseAngle) * oculusR * 0.96;
  const spireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx0, 20.5, sz0),
    new THREE.Vector3(sx0 * 0.92 + topProf.shiftX * 0.08, 32.0, sz0 * 0.92 + topProf.shiftZ * 0.08),
    new THREE.Vector3(sx0 * 0.85 + topProf.shiftX * 0.15, 44.0, sz0 * 0.85 + topProf.shiftZ * 0.15),
  ]);
  const spirePts = spireCurve.getPoints(24);
  const spireNormals = spirePts.map((pt) =>
    new THREE.Vector3(pt.x - topProf.shiftX, 0.5, pt.z - topProf.shiftZ).normalize()
  );
  const spireGeo = trackGeo(
    buildLoftedEdgeProfile({
      points: spirePts,
      outwardNormals: spireNormals,
      widthBase: 1.8,
      depthBase: 2.2,
      taperEnd: 0.12,
    })
  );
  const kiboshSpire = new THREE.Mesh(spireGeo, materials.champagneTrim);
  kiboshSpire.castShadow = true;
  crownGroup.add(kiboshSpire);

  // Helipad Pedestal & Radial Stainless Under-Deck Truss Struts
  const pedGeo = trackGeo(new THREE.CylinderGeometry(11.5, 14.0, 4.0, 48));
  const helipadPedestal = new THREE.Mesh(pedGeo, materials.concrete);
  helipadPedestal.position.set(topProf.shiftX, 14.0 + 2.0, topProf.shiftZ);
  helipadPedestal.castShadow = true;
  helipadPedestal.receiveShadow = true;
  crownGroup.add(helipadPedestal);

  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 12.0, 12));
  for (let s = 0; s < 12; s++) {
    const ang = (s / 12) * Math.PI * 2;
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

  // High-Resolution Helipad Deck with FAA/ICAO Markings & Anti-Skid Normal Map
  const padGeo = trackGeo(new THREE.CylinderGeometry(21.5, 21.5, 1.2, 96));
  const helipadDeck = new THREE.Mesh(padGeo, [
    materials.helipadSide,
    materials.helipadTop,
    materials.helipadSide,
  ]);
  helipadDeck.position.set(topProf.shiftX, 18.0 + 0.6, topProf.shiftZ);
  helipadDeck.castShadow = true;
  helipadDeck.receiveShadow = true;
  crownGroup.add(helipadDeck);

  // Champagne-Bronze Perimeter Safety Ring
  const ringGeo = trackGeo(new THREE.TorusGeometry(21.8, 0.34, 14, 96));
  ringGeo.rotateX(Math.PI / 2);
  const safetyRing = new THREE.Mesh(ringGeo, materials.champagneTrim);
  safetyRing.position.set(topProf.shiftX, 18.6, topProf.shiftZ);
  crownGroup.add(safetyRing);

  // Cantilevered Aluminum Helipad Perimeter Safety-Net Outrigger Frame
  const outriggerCount = 32;
  const outriggerInst = new THREE.InstancedMesh(
    unitTubeGeo,
    materials.aluminum,
    outriggerCount
  );
  for (let i = 0; i < outriggerCount; i++) {
    const ang = (i / outriggerCount) * Math.PI * 2;
    const innerPt = new THREE.Vector3(
      topProf.shiftX + Math.cos(ang) * 21.5,
      18.2,
      topProf.shiftZ + Math.sin(ang) * 21.5
    );
    const outerPt = new THREE.Vector3(
      topProf.shiftX + Math.cos(ang) * 24.3,
      19.05,
      topProf.shiftZ + Math.sin(ang) * 24.3
    );
    setStrutMatrix(outriggerInst, i, innerPt, outerPt, 0.14);
  }
  outriggerInst.instanceMatrix.needsUpdate = true;
  outriggerInst.computeBoundingSphere();
  crownGroup.add(outriggerInst);

  const safetyNetRimGeo = trackGeo(new THREE.TorusGeometry(24.3, 0.14, 8, 96));
  safetyNetRimGeo.rotateX(Math.PI / 2);
  const safetyNetRim = new THREE.Mesh(safetyNetRimGeo, materials.stainlessHardware);
  safetyNetRim.position.set(topProf.shiftX, 19.05, topProf.shiftZ);
  crownGroup.add(safetyNetRim);

  // Detailed Multi-Part Aviation Obstruction Beacons seated flush on the 21.8 ft safety ring
  const beaconBaseGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 0.55, 16));
  const beaconLensGeo = trackGeo(new THREE.SphereGeometry(0.54, 18, 16));
  const beaconCollarGeo = trackGeo(new THREE.TorusGeometry(0.52, 0.08, 8, 20));
  beaconCollarGeo.rotateX(Math.PI / 2);

  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const bx = topProf.shiftX + Math.cos(ang) * 21.8;
    const bz = topProf.shiftZ + Math.sin(ang) * 21.8;

    const base = new THREE.Mesh(beaconBaseGeo, materials.aluminum);
    base.position.set(bx, 18.95, bz);
    crownGroup.add(base);

    const collar = new THREE.Mesh(beaconCollarGeo, materials.champagneTrim);
    collar.position.set(bx, 19.22, bz);
    crownGroup.add(collar);

    const lens = new THREE.Mesh(beaconLensGeo, materials.beaconRed);
    lens.position.set(bx, 19.55, bz);
    crownGroup.add(lens);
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
