import * as THREE from 'three';
import { MaterialLibrary } from './materials';

export interface ContextAssembly {
  root: THREE.Group;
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

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export function buildUrbanContext(materials: MaterialLibrary): ContextAssembly {
  const rand = seededRandom(2026);
  const root = new THREE.Group();
  root.name = 'Urban_Context';

  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // 1. Ground Asphalt Plane (1600 x 1600 ft for generous horizon fade)
  const groundGeo = trackGeo(new THREE.PlaneGeometry(1600, 1600, 1, 1));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMesh = new THREE.Mesh(groundGeo, materials.asphalt);
  groundMesh.position.y = 0;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // 2. Sculpted Zaha Hadid Organic Granite Plaza & Sweeping Ribbon Planters
  const plazaShape = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const theta = (i / 64) * Math.PI * 2;
    const wave = 1.0 + 0.06 * Math.sin(theta * 3) + 0.04 * Math.cos(theta * 2);
    const px = Math.cos(theta) * 102 * wave;
    const pz = Math.sin(theta) * 76 * wave;
    if (i === 0) plazaShape.moveTo(px, pz);
    else plazaShape.lineTo(px, pz);
  }
  plazaShape.closePath();

  const plazaGeo = trackGeo(
    new THREE.ExtrudeGeometry(plazaShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.8,
      bevelSegments: 2,
    })
  );
  plazaGeo.rotateX(Math.PI / 2);
  const plazaMesh = new THREE.Mesh(plazaGeo, materials.plazaStone);
  plazaMesh.position.set(0, 0.52, 4);
  plazaMesh.receiveShadow = true;
  plazaMesh.castShadow = true;
  root.add(plazaMesh);

  // Sweeping ZHA Pearl-White Sculptural Plaza Ribbon Benches / Planter Walls
  for (const sx of [-1, 1]) {
    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 34, 1.15, 62),
      new THREE.Vector3(sx * 58, 1.35, 56),
      new THREE.Vector3(sx * 78, 1.25, 36),
      new THREE.Vector3(sx * 84, 1.05, 8),
    ]);
    const ribbonGeo = trackGeo(new THREE.TubeGeometry(ribbonCurve, 28, 1.35, 10, false));
    const ribbonMesh = new THREE.Mesh(ribbonGeo, materials.exoskeleton);
    ribbonMesh.scale.set(1, 0.68, 1);
    ribbonMesh.castShadow = true;
    ribbonMesh.receiveShadow = true;
    root.add(ribbonMesh);
  }

  // 2B. Perimeter Cullis Drainage Groove & 420x360 ft Urban Lot Boundary Curb
  const cullisCurvePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 64; i++) {
    const theta = (i / 64) * Math.PI * 2;
    const wave = 1.0 + 0.06 * Math.sin(theta * 3) + 0.04 * Math.cos(theta * 2);
    cullisCurvePts.push(
      new THREE.Vector3(Math.cos(theta) * 100.5 * wave, 0.66, 4 + Math.sin(theta) * 74.5 * wave)
    );
  }
  const cullisGeo = trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cullisCurvePts, true), 72, 0.32, 6, true)
  );
  const cullisMesh = new THREE.Mesh(cullisGeo, materials.stainlessHardware);
  root.add(cullisMesh);

  // Demarcated Site Lot Perimeter Curb (420 x 360 ft parcel)
  const lotLineGeo = trackGeo(new THREE.RingGeometry(1, 1.006, 4, 1));
  lotLineGeo.rotateX(-Math.PI / 2);
  lotLineGeo.rotateY(Math.PI / 4);
  const lotCurb = new THREE.Mesh(lotLineGeo, materials.champagneTrim);
  lotCurb.position.set(0, 0.05, 0);
  lotCurb.scale.set(295, 1, 255);
  root.add(lotCurb);

  // 2C. L-Shaped ("ell") Cultural & Shopping Precinct Annex on East Plaza (x: 92..138, z: -26..56)
  const annexGroup = new THREE.Group();
  annexGroup.name = 'Shopping_Precinct_Ell_Annex';
  const ellShape = new THREE.Shape();
  ellShape.moveTo(92, -26);
  ellShape.lineTo(132, -26);
  ellShape.bezierCurveTo(138, 10, 138, 36, 132, 56);
  ellShape.lineTo(74, 56);
  ellShape.bezierCurveTo(72, 42, 80, 38, 96, 38);
  ellShape.lineTo(96, -26);
  ellShape.closePath();

  const annexRoofGeo = trackGeo(
    new THREE.ExtrudeGeometry(ellShape, {
      depth: 2.2,
      bevelEnabled: true,
      bevelThickness: 0.7,
      bevelSize: 0.9,
      bevelSegments: 3,
    })
  );
  annexRoofGeo.rotateX(Math.PI / 2);
  const annexRoof = new THREE.Mesh(annexRoofGeo, materials.exoskeleton);
  annexRoof.position.y = 18.0;
  annexRoof.castShadow = true;
  annexRoof.receiveShadow = true;
  annexGroup.add(annexRoof);

  // Glazed Shopping Precinct Retail Wall recessed inside L-shaped Annex
  const annexWallGeo = trackGeo(
    new THREE.ExtrudeGeometry(ellShape, {
      depth: 15.5,
      bevelEnabled: false,
    })
  );
  annexWallGeo.rotateX(Math.PI / 2);
  const annexGlassWall = new THREE.Mesh(annexWallGeo, materials.lobbyGlass);
  annexGlassWall.position.set(0, 16.0, 0);
  annexGlassWall.scale.set(0.95, 1, 0.95);
  annexGroup.add(annexGlassWall);

  // Colonial-Parametric Fluted Colonnade + Adam Oval Patera Medallions along Annex Arcade
  const colonnadeColGeo = trackGeo(new THREE.CylinderGeometry(0.85, 1.05, 15.5, 32, 20));
  const adamPateraGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 0.35, 24));
  adamPateraGeo.rotateZ(Math.PI / 2);

  const colonnadeCoords: Array<[number, number]> = [
    [94, -18], [94, -4], [94, 10], [94, 24], [94, 38],
    [82, 54], [98, 54], [114, 54], [128, 54],
  ];
  colonnadeCoords.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(colonnadeColGeo, materials.coquina);
    col.position.set(cx, 8.2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    annexGroup.add(col);

    // Parametric Adam Patera Medallion on spandrel frieze above each column
    const patera = new THREE.Mesh(adamPateraGeo, materials.champagneTrim);
    patera.position.set(cx, 17.0, cz);
    patera.scale.set(1, 0.75, 1.35);
    annexGroup.add(patera);
  });
  root.add(annexGroup);

  // 2D. Open-Air Parametric Amphitheater ("theater") & Concentric Mirror Fountain on West Plaza
  const theaterGroup = new THREE.Group();
  theaterGroup.name = 'Plaza_Theater_And_Mirror_Fountain';
  theaterGroup.position.set(-108, 0.4, 32);

  // Concentric Mirror Water Fountain Basin
  const basinRimGeo = trackGeo(new THREE.TorusGeometry(15.5, 1.2, 24, 96));
  basinRimGeo.rotateX(Math.PI / 2);
  const basinRim = new THREE.Mesh(basinRimGeo, materials.coquina);
  basinRim.position.y = 0.8;
  basinRim.receiveShadow = true;
  theaterGroup.add(basinRim);

  const waterGeo = trackGeo(new THREE.CircleGeometry(15.0, 64));
  waterGeo.rotateX(-Math.PI / 2);
  const mirrorWater = new THREE.Mesh(waterGeo, materials.mirrorPool);
  mirrorWater.position.y = 0.95;
  theaterGroup.add(mirrorWater);

  // Sculptural Fountain Jet Crest in Yogurt-Alabaster
  const fountainSculptGeo = trackGeo(new THREE.TorusKnotGeometry(3.2, 0.55, 96, 18, 2, 3));
  const fountainSculpt = new THREE.Mesh(fountainSculptGeo, materials.yogurtShell);
  fountainSculpt.position.y = 4.2;
  fountainSculpt.castShadow = true;
  theaterGroup.add(fountainSculpt);

  // Stepped Coquina Stone Amphitheater Seating Arcs facing the Mirror Fountain
  for (let tier = 0; tier < 4; tier++) {
    const rInner = 19 + tier * 3.6;
    const arcGeo = trackGeo(
      new THREE.CylinderGeometry(rInner + 2.8, rInner + 3.2, 1.1 + tier * 0.95, 64, 10, false, Math.PI * 0.55, Math.PI * 0.9)
    );
    const arcMesh = new THREE.Mesh(arcGeo, materials.coquina);
    arcMesh.position.y = (1.1 + tier * 0.95) / 2;
    arcMesh.castShadow = true;
    arcMesh.receiveShadow = true;
    theaterGroup.add(arcMesh);
  }
  root.add(theaterGroup);

  // Subtle pedestrian crosswalk stripes along South street (z = 92)
  const stripeGeo = trackGeo(new THREE.PlaneGeometry(3.2, 10.0));
  stripeGeo.rotateX(-Math.PI / 2);
  const stripeMat = materials.plazaStone;
  const stripeInst = new THREE.InstancedMesh(stripeGeo, stripeMat, 12);
  for (let s = 0; s < 12; s++) {
    _dummy.position.set(-44 + s * 8.0, 0.03, 92);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    stripeInst.setMatrixAt(s, _dummy.matrix);
  }
  stripeInst.instanceMatrix.needsUpdate = true;
  stripeInst.computeBoundingSphere();
  root.add(stripeInst);

  // Contact shadow grounding plane around skyscraper podium base
  const contactGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  contactGeo.rotateX(-Math.PI / 2);
  const towerShadow = new THREE.Mesh(contactGeo, materials.contactShadow);
  towerShadow.position.set(0, 0.55, 0);
  towerShadow.scale.set(195, 1, 145);
  root.add(towerShadow);

  // 3. Surrounding Mid-Rise Context Buildings (MaxScript coords mapped Y-up: [x, -y])
  // MaxScript: [x, y, width, length, height]
  const contextSpecs: Array<[number, number, number, number, number]> = [
    [-190, 40, 85, 70, 140],
    [-185, -90, 75, 80, 115],
    [190, 50, 90, 75, 165],
    [185, -80, 80, 70, 125],
    [-60, 195, 95, 75, 180],
    [75, 195, 85, 80, 150],
    [-195, 190, 90, 90, 210],
    [195, 190, 85, 85, 175],
    // Secondary outer skyline silhouette blocks for horizon depth
    [-340, 140, 110, 95, 195],
    [340, 160, 105, 90, 225],
    [-310, -190, 95, 85, 130],
    [325, -175, 90, 85, 145],
  ];

  // Helper to loft a curved parametric building mass with sweeping continuous edge profile
  function createLoftedCurvedMass(params: {
    w: number;
    d: number;
    yStart: number;
    yEnd: number;
    vSteps: number;
    rSegs: number;
    twistStart: number;
    twistEnd: number;
    taperTop: number;
    taperMidBulge: number;
    exponent: number;
    capTop?: boolean;
  }): THREE.BufferGeometry {
    const {
      w,
      d,
      yStart,
      yEnd,
      vSteps,
      rSegs,
      twistStart,
      twistEnd,
      taperTop,
      taperMidBulge,
      exponent,
      capTop = true,
    } = params;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const p = 2 / exponent;

    for (let iy = 0; iy <= vSteps; iy++) {
      const v = iy / vSteps;
      const y = THREE.MathUtils.lerp(yStart, yEnd, v);
      const scale =
        THREE.MathUtils.lerp(1.0, taperTop, v) + Math.sin(v * Math.PI) * taperMidBulge;
      const twist = THREE.MathUtils.lerp(twistStart, twistEnd, v);
      const cosR = Math.cos(twist);
      const sinR = Math.sin(twist);

      for (let ix = 0; ix <= rSegs; ix++) {
        const u = ix / rSegs;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const lx = Math.sign(cosT) * Math.pow(Math.abs(cosT), p) * (w / 2) * scale;
        const lz = Math.sign(sinT) * Math.pow(Math.abs(sinT), p) * (d / 2) * scale;

        const wx = lx * cosR - lz * sinR;
        const wz = lx * sinR + lz * cosR;
        positions.push(wx, y, wz);
        uvs.push(u * 2, (y - yStart) / 48);
      }
    }

    const rowStride = rSegs + 1;
    for (let iy = 0; iy < vSteps; iy++) {
      for (let ix = 0; ix < rSegs; ix++) {
        const a = iy * rowStride + ix;
        const b = a + 1;
        const c = (iy + 1) * rowStride + ix;
        const dIdx = c + 1;
        indices.push(a, b, dIdx);
        indices.push(a, dIdx, c);
      }
    }

    if (capTop) {
      const topCenterIdx = positions.length / 3;
      positions.push(0, yEnd, 0);
      uvs.push(0.5, 0.5);
      const topRowStart = vSteps * rowStride;
      for (let ix = 0; ix < rSegs; ix++) {
        indices.push(topRowStart + ix, topRowStart + ix + 1, topCenterIdx);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  contextSpecs.forEach(([mx, my, w, d, h], idx) => {
    const threeZ = -my;
    const bGroup = new THREE.Group();
    bGroup.name = `Context_Curved_MidRise_${idx + 1}`;
    bGroup.position.set(mx, 0, threeZ);

    const twistDir = idx % 2 === 0 ? 1 : -1;
    const maxTwist = twistDir * THREE.MathUtils.degToRad(14 + (idx % 3) * 4);
    const baseH = 20;

    // Part 1: Flared Curved Ground Podium Skirt (0 -> 20 ft)
    const baseGeo = trackGeo(
      createLoftedCurvedMass({
        w: w * 1.12,
        d: d * 1.12,
        yStart: 0,
        yEnd: baseH,
        vSteps: 4,
        rSegs: 40,
        twistStart: 0,
        twistEnd: maxTwist * 0.15,
        taperTop: 0.91,
        taperMidBulge: -0.03,
        exponent: 2.35,
      })
    );
    const baseMesh = new THREE.Mesh(baseGeo, materials.contextConcrete);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    bGroup.add(baseMesh);

    // Part 2: Sweeping Lofted Facade Shaft with Continuous Entasis & Torsion
    const shaftGeo = trackGeo(
      createLoftedCurvedMass({
        w,
        d,
        yStart: baseH,
        yEnd: h,
        vSteps: 10,
        rSegs: 44,
        twistStart: maxTwist * 0.15,
        twistEnd: maxTwist,
        taperTop: 0.84,
        taperMidBulge: 0.06,
        exponent: 2.2,
      })
    );
    const shaftMesh = new THREE.Mesh(shaftGeo, materials.contextFacade);
    shaftMesh.castShadow = true;
    shaftMesh.receiveShadow = true;
    bGroup.add(shaftMesh);

    // Part 3: Sweeping Cantilevered Roof Rim Overhang
    const corniceGeo = trackGeo(
      createLoftedCurvedMass({
        w: w * 0.9,
        d: d * 0.9,
        yStart: h - 0.5,
        yEnd: h + 3.2,
        vSteps: 2,
        rSegs: 40,
        twistStart: maxTwist,
        twistEnd: maxTwist * 1.03,
        taperTop: 1.05,
        taperMidBulge: 0.02,
        exponent: 2.1,
      })
    );
    const corniceMesh = new THREE.Mesh(corniceGeo, materials.contextConcrete);
    bGroup.add(corniceMesh);

    // Part 4: Sculpted Curved Rooftop Mechanical Crown
    const mechH = 12 + (idx % 3) * 3;
    const mechGeo = trackGeo(
      createLoftedCurvedMass({
        w: w * 0.48,
        d: d * 0.44,
        yStart: h + 3.2,
        yEnd: h + 3.2 + mechH,
        vSteps: 4,
        rSegs: 32,
        twistStart: maxTwist * 1.03,
        twistEnd: maxTwist * 1.08,
        taperTop: 0.72,
        taperMidBulge: 0.04,
        exponent: 2.0,
      })
    );
    const mechMesh = new THREE.Mesh(mechGeo, materials.contextConcrete);
    mechMesh.castShadow = true;
    bGroup.add(mechMesh);

    // Ground Contact Shadow
    const cShadow = new THREE.Mesh(contactGeo, materials.contactShadow);
    cShadow.position.y = 0.03;
    cShadow.scale.set(w * 1.32, 1, d * 1.32);
    bGroup.add(cShadow);

    root.add(bGroup);
  });

  // 4. Composite Street Trees (Tapered Trunk + 3-Lobe Organic Canopy via InstancedMesh)
  const treePositions: Array<[number, number]> = [];
  for (let i = -5; i <= 5; i++) {
    if (i !== 0) {
      treePositions.push([i * 28.0, 65.0]); // South plaza curb (Max y = -65 => Three z = +65)
    }
  }
  // Additional flanking avenue trees
  for (const sx of [-1, 1]) {
    treePositions.push([sx * 102, 20], [sx * 102, -25], [sx * 102, -68]);
  }

  const treeCount = treePositions.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.78, 9.0, 10));
  const lobeGeo = trackGeo(new THREE.IcosahedronGeometry(1.0, 2));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, materials.trunk, treeCount);
  const canopyInst = new THREE.InstancedMesh(lobeGeo, materials.foliage, treeCount * 3);
  const treeShadowInst = new THREE.InstancedMesh(
    contactGeo,
    materials.contactShadow,
    treeCount
  );
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  let lobeIdx = 0;
  treePositions.forEach(([tx, tz], tIdx) => {
    const scaleVar = 0.88 + rand() * 0.26;
    const baseRadius = 5.5 + rand() * 2.2;

    // Trunk seated flush at plaza/ground
    const baseElevation = Math.abs(tx) < 92 && tz > -68 && tz < 74 ? 0.35 : 0.0;
    _dummy.position.set(tx, baseElevation + 4.5 * scaleVar, tz);
    _dummy.rotation.set(0, rand() * Math.PI, 0);
    _dummy.scale.set(scaleVar, scaleVar, scaleVar);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, _dummy.matrix);

    // Contact shadow
    _dummy.position.set(tx, baseElevation + 0.04, tz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(baseRadius * 2.2, 1, baseRadius * 2.2);
    _dummy.updateMatrix();
    treeShadowInst.setMatrixAt(tIdx, _dummy.matrix);

    // 3-Lobe Canopy with botanical green variation
    const lobeOffsets: Array<[number, number, number, number]> = [
      [0, 12.2, 0, baseRadius],
      [-baseRadius * 0.42, 10.6, baseRadius * 0.28, baseRadius * 0.72],
      [baseRadius * 0.44, 11.1, -baseRadius * 0.25, baseRadius * 0.68],
    ];
    for (const [ox, oy, oz, r] of lobeOffsets) {
      _dummy.position.set(tx + ox, baseElevation + oy * scaleVar, tz + oz);
      _dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
      _dummy.scale.set(r * 1.05, r * 0.82, r * 1.02);
      _dummy.updateMatrix();
      canopyInst.setMatrixAt(lobeIdx, _dummy.matrix);

      _color.setRGB(
        0.16 + rand() * 0.08,
        0.30 + rand() * 0.12,
        0.13 + rand() * 0.06
      );
      canopyInst.setColorAt(lobeIdx, _color);
      lobeIdx++;
    }
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  treeShadowInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  treeShadowInst.computeBoundingSphere();

  root.add(trunkInst, canopyInst, treeShadowInst);

  // 5. Composite 7-Part Parked Vehicles along South Curb (z = 78)
  const carShape = new THREE.Shape();
  carShape.moveTo(-7.2, 0.9);
  carShape.lineTo(7.2, 0.9);
  carShape.lineTo(7.4, 2.2);
  carShape.lineTo(4.2, 2.75);
  carShape.lineTo(2.4, 4.4);
  carShape.lineTo(-3.2, 4.4);
  carShape.lineTo(-5.8, 2.65);
  carShape.lineTo(-7.3, 2.2);
  carShape.closePath();

  const carBodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(carShape, {
      depth: 5.8,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.22,
      bevelSegments: 2,
    })
  );
  carBodyGeo.translate(0, 0, -2.9);

  const cabinGeo = trackGeo(new THREE.BoxGeometry(6.2, 1.55, 5.1));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 0.85, 16));
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.9, 12));
  rimGeo.rotateX(Math.PI / 2);
  const lightBarGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.45, 4.8));

  const carColors = [0x242933, 0x7c8490, 0x1a2636, 0x454a52, 0x8b2626, 0xd4d8de];
  let carIdx = 0;

  for (let i = -4; i <= 4; i += 2) {
    if (i === 0) continue;
    const cx = i * 28.0;
    const cz = 80.0;
    const carGroup = new THREE.Group();
    carGroup.name = `Parked_Sedan_${carIdx + 1}`;
    carGroup.position.set(cx, 0, cz);
    if (i < 0) carGroup.rotation.y = Math.PI;

    const bodyMat = materials.carBody.clone();
    bodyMat.color.setHex(carColors[carIdx % carColors.length]);
    const bodyMesh = new THREE.Mesh(carBodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    carGroup.add(bodyMesh);

    const cabinMesh = new THREE.Mesh(cabinGeo, materials.carGlass);
    cabinMesh.position.set(-0.35, 3.45, 0);
    carGroup.add(cabinMesh);

    const headMesh = new THREE.Mesh(lightBarGeo, materials.headlight);
    headMesh.position.set(7.4, 2.0, 0);
    carGroup.add(headMesh);

    for (const wx of [-4.5, 4.5]) {
      for (const wz of [-2.85, 2.85]) {
        const tire = new THREE.Mesh(wheelGeo, materials.tireRubber);
        tire.position.set(wx, 1.15, wz);
        tire.castShadow = true;
        carGroup.add(tire);

        const rim = new THREE.Mesh(rimGeo, materials.alloyRim);
        rim.position.set(wx, 1.15, wz);
        carGroup.add(rim);
      }
    }

    const carShadow = new THREE.Mesh(contactGeo, materials.contactShadow);
    carShadow.position.set(0, 0.04, 0);
    carShadow.scale.set(17.5, 1, 8.6);
    carGroup.add(carShadow);

    root.add(carGroup);
    carIdx++;
  }

  // 6. Composite 3-Part Pedestrians near South Lobby Plaza (18 figures via InstancedMesh)
  const pedCount = 18;
  const legsGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.42, 2.6, 8));
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.36, 2.3, 8));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.42, 10, 10));

  const legsInst = new THREE.InstancedMesh(legsGeo, materials.pedestrian, pedCount);
  const torsoInst = new THREE.InstancedMesh(torsoGeo, materials.pedestrian, pedCount);
  const headInst = new THREE.InstancedMesh(headGeo, materials.pedestrian, pedCount);
  const pedShadowInst = new THREE.InstancedMesh(
    contactGeo,
    materials.contactShadow,
    pedCount
  );
  legsInst.castShadow = true;
  torsoInst.castShadow = true;
  headInst.castShadow = true;

  for (let p = 0; p < pedCount; p++) {
    const px = -68 + rand() * 136;
    const pz = 58 + rand() * 14;
    const hScale = 0.92 + rand() * 0.16;
    const rotY = rand() * Math.PI * 2;
    const plazaY = 0.66;

    _dummy.position.set(px, plazaY + 1.3 * hScale, pz);
    _dummy.rotation.set(0, rotY, 0);
    _dummy.scale.set(1, hScale, 1);
    _dummy.updateMatrix();
    legsInst.setMatrixAt(p, _dummy.matrix);
    _color.setHex(0x282d38);
    legsInst.setColorAt(p, _color);

    _dummy.position.set(px, plazaY + 3.65 * hScale, pz);
    _dummy.updateMatrix();
    torsoInst.setMatrixAt(p, _dummy.matrix);
    _color.setHSL(rand(), 0.25, 0.35 + rand() * 0.25);
    torsoInst.setColorAt(p, _color);

    _dummy.position.set(px, plazaY + 5.25 * hScale, pz);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    headInst.setMatrixAt(p, _dummy.matrix);
    _color.setHex(0xd4a688);
    headInst.setColorAt(p, _color);

    _dummy.position.set(px, plazaY + 0.03, pz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(2.4, 1, 2.4);
    _dummy.updateMatrix();
    pedShadowInst.setMatrixAt(p, _dummy.matrix);
  }

  legsInst.instanceMatrix.needsUpdate = true;
  torsoInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  pedShadowInst.instanceMatrix.needsUpdate = true;
  if (legsInst.instanceColor) legsInst.instanceColor.needsUpdate = true;
  if (torsoInst.instanceColor) torsoInst.instanceColor.needsUpdate = true;
  if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
  legsInst.computeBoundingSphere();
  torsoInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  pedShadowInst.computeBoundingSphere();

  root.add(legsInst, torsoInst, headInst, pedShadowInst);

  return {
    root,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
