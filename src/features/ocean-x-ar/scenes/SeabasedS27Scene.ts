import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  SEABASED_S27_SPECS,
  type ComponentKey,
  type InspectionMode,
} from '../data/seabasedS27Specifications';
import type { WaveMotionSample } from '../systems/WaveMotionController';

/**
 * Dimensionally grounded Three.js reconstruction of the real-world Seabased S2.7 WEC
 * matching published specifications and the uploaded cutaway reference image:
 *  - Surface Buoy: 6.1 m max width × 2.0 m height, 4.4 t (marine-yellow octagonal steel float)
 *  - Submerged Linear Generator: 8.3 m height × 1.3 m pipe Ø × 2.3 m Ø incl. 4 radial fins, 20 t
 *  - Foundation Plate: 5.1 m × 4.1 m × 0.65 m concrete gravity slab seated flush at y = 0
 *
 * Coordinate convention (meters):
 *  - y = 0.0                -> Seabed / AR floor placement plane
 *  - y = 0.0  .. 0.65       -> Gravity foundation plate
 *  - y = 0.65 .. 8.95       -> Submerged linear generator housing (8.3 m tall)
 *  - y = 8.95 .. 10.15      -> Green conical funnel guide collar (illustrative)
 *  - y = 10.15 .. waterY    -> Vertical mechanical tether line (scaled for site depth; default 15 m visual / 20–35 m spec)
 *  - y = waterY .. waterY+2 -> Yellow octagonal floating buoy (6.1 m × 2.0 m)
 */

function tagComponent(obj: THREE.Object3D, key: ComponentKey): void {
  obj.userData.componentKey = key;
  obj.traverse((child) => {
    child.userData.componentKey = key;
  });
}

/** Create an authentic helical steel coil spring geometry */
function createHelixSpringGeometry(
  radius: number,
  height: number,
  turns: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const segments = turns * 20;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments, tubeRadius, 8, false);
}

/** Create the iconic yellow octagonal hollow steel buoy (6.1 m across flats/corners, 2.0 m tall) */
function buildOctagonalBuoy(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Seabased_S27_Steel_Buoy';

  const outerR = SEABASED_S27_SPECS.buoy.maxWidthM * 0.5; // 3.05 m -> 6.1 m max width
  const innerR = outerR * 0.62;
  const h = SEABASED_S27_SPECS.buoy.heightM; // 2.0 m

  const outerShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) outerShape.moveTo(x, y);
    else outerShape.lineTo(x, y);
  }
  outerShape.closePath();

  const innerHole = new THREE.Path();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) innerHole.moveTo(x, y);
    else innerHole.lineTo(x, y);
  }
  innerHole.closePath();
  outerShape.holes.push(innerHole);

  const buoyYellowMat = new THREE.MeshStandardMaterial({
    color: 0xf2b729, // Marine safety yellow matching S2.7 reference
    roughness: 0.38,
    metalness: 0.25,
    transparent: true,
    opacity: 1.0,
  });
  const innerRibMat = new THREE.MeshStandardMaterial({
    color: 0xdca01e,
    roughness: 0.48,
    metalness: 0.28,
    transparent: true,
    opacity: 1.0,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.65,
  });

  // Main beveled octagonal hull wall
  const hullGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: h - 0.24,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, buoyYellowMat);
  hullMesh.position.y = 0.12;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Inner bottom deck plate closing lower cavity
  const floorGeo = new THREE.CylinderGeometry(innerR + 0.15, innerR * 0.9, 0.24, 8);
  floorGeo.rotateY(Math.PI / 8);
  const floorMesh = new THREE.Mesh(floorGeo, innerRibMat);
  floorMesh.position.y = 0.22;
  group.add(floorMesh);

  // 4 internal radial structural ribs visible from above (matches reference cutaway!)
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, innerR * 1.92), innerRibMat);
    rib.position.y = 0.68;
    rib.rotation.y = (i * Math.PI) / 4 + Math.PI / 8;
    group.add(rib);
  }

  // Central tether attachment boss on underside
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.36, 12), darkMetalMat);
  boss.position.y = -0.14;
  group.add(boss);

  // Subtle side inspection hatch plate matching S2.7 photo
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.08), innerRibMat);
  hatch.position.set(0, h * 0.52, outerR * Math.cos(Math.PI / 8) + 0.06);
  group.add(hatch);

  tagComponent(group, 'buoy');
  return group;
}

export interface SeabasedAssemblyRefs {
  root: THREE.Group;
  buoyGroup: THREE.Group;
  tetherMesh: THREE.Mesh;
  guideCollarGroup: THREE.Group;
  housingGroup: THREE.Group;
  housingShellMat: THREE.MeshStandardMaterial;
  housingFinMat: THREE.MeshStandardMaterial;
  translatorGroup: THREE.Group;
  statorGroup: THREE.Group;
  statorMat: THREE.MeshStandardMaterial;
  springsGroup: THREE.Group;
  foundationGroup: THREE.Group;
  cableGroup: THREE.Group;
  cablePulseSpheres: THREE.Mesh[];
  fluxRingsGroup: THREE.Group;
  fluxRingMats: THREE.MeshBasicMaterial[];
  oceanSurfaceMesh: THREE.Mesh;
  oceanMat: THREE.MeshPhysicalMaterial;
  seabedMesh: THREE.Mesh;
  waterDepthY: number;
  baseGeneratorTopY: number;
  inspectableObjects: THREE.Object3D[];
}

/**
 * Construct the complete, separable Seabased S2.7 3D engineering assembly.
 * Foundation sits flush at y = 0 for accurate real-world WebXR floor placement.
 */
export function buildSeabasedS27Assembly(visualWaterDepthM = 16.5): SeabasedAssemblyRefs {
  const root = new THREE.Group();
  root.name = 'WAVEGUARD_OCEAN_X_S27';

  const fL = SEABASED_S27_SPECS.foundation.lengthM; // 5.1 m
  const fW = SEABASED_S27_SPECS.foundation.widthM; // 4.1 m
  const fH = SEABASED_S27_SPECS.foundation.heightM; // 0.65 m
  const gH = SEABASED_S27_SPECS.generator.heightM; // 8.3 m
  const pipeR = SEABASED_S27_SPECS.generator.pipeDiameterM * 0.5; // 0.65 m -> 1.3 m Ø
  const finOuterR = SEABASED_S27_SPECS.generator.maxDiameterWithFinsM * 0.5; // 1.15 m -> 2.3 m Ø

  const foundationTopY = fH; // 0.65 m
  const generatorTopY = foundationTopY + gH; // 8.95 m
  const waterY = Math.max(generatorTopY + 5.2, visualWaterDepthM); // Mean water surface height above seabed

  // ── 1. Gravity Foundation Plate (5.1 × 4.1 × 0.65 m) ──
  const foundationGroup = new THREE.Group();
  foundationGroup.name = 'Gravity_Foundation';
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xbec3c8,
    roughness: 0.9,
    metalness: 0.06,
  });
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(fL, fH, fW), concreteMat);
  plateMesh.position.y = fH * 0.5;
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  foundationGroup.add(plateMesh);

  // Corner chamfer base skirt / mounting flange bolts
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), boltMat);
    bolt.position.set(Math.cos(a) * (pipeR + 0.16), fH + 0.06, Math.sin(a) * (pipeR + 0.16));
    foundationGroup.add(bolt);
  }
  tagComponent(foundationGroup, 'foundation');
  root.add(foundationGroup);

  // ── 2. Submerged Linear Generator Housing (8.3 m tall, 1.3 m Ø, 2.3 m Ø w/ fins) ──
  const housingGroup = new THREE.Group();
  housingGroup.name = 'Linear_Generator_Housing';
  const housingShellMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    roughness: 0.36,
    metalness: 0.25,
    transparent: true,
    opacity: 1.0,
    side: THREE.DoubleSide,
  });
  const housingFinMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.32,
    transparent: true,
    opacity: 1.0,
  });

  // Main outer cylinder (slight front cutaway window opens when in cutaway mode via opacity!)
  const cylH = gH - 1.1; // 7.2 m barrel + 1.1 m conical top cap = 8.3 m total
  const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, cylH, 32, 1, false), housingShellMat);
  cylMesh.position.y = foundationTopY + cylH * 0.5;
  cylMesh.castShadow = true;
  housingGroup.add(cylMesh);

  // Conical upper dome cap
  const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, pipeR, 1.1, 32), housingShellMat);
  capMesh.position.y = foundationTopY + cylH + 0.55;
  housingGroup.add(capMesh);

  // Bolted base mounting flange
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.22, pipeR + 0.25, 0.22, 24), housingFinMat);
  baseFlange.position.y = foundationTopY + 0.11;
  housingGroup.add(baseFlange);

  // 4 radial vertical fins extending diameter from 1.3 m -> exact 2.3 m
  const finDepth = finOuterR - pipeR; // 0.50 m each side -> +1.0 m total = 2.3 m max Ø
  const finH = cylH * 0.86;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, finH, finDepth + 0.08), housingFinMat);
    fin.position.set(
      Math.sin(a) * (pipeR + finDepth * 0.5 - 0.02),
      foundationTopY + cylH * 0.46,
      Math.cos(a) * (pipeR + finDepth * 0.5 - 0.02)
    );
    fin.rotation.y = a;
    fin.castShadow = true;
    housingGroup.add(fin);
  }
  tagComponent(housingGroup, 'housing');
  root.add(housingGroup);

  // ── 3. Green Conical Funnel Guide Collar (exact visual cue from S2.7 reference!) ──
  const guideCollarGroup = new THREE.Group();
  guideCollarGroup.name = 'Top_Funnel_Guide';
  const greenGuideMat = new THREE.MeshStandardMaterial({
    color: 0x2e7d32,
    roughness: 0.42,
    metalness: 0.28,
  });
  const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.88, 24), greenGuideMat);
  collarBase.position.y = generatorTopY + 0.44;
  const collarLip = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 10, 24), greenGuideMat);
  collarLip.rotation.x = Math.PI / 2;
  collarLip.position.y = generatorTopY + 0.88;
  guideCollarGroup.add(collarBase, collarLip);
  tagComponent(guideCollarGroup, 'guide_collar');
  root.add(guideCollarGroup);

  // ── 4. Internal Illustrative Cutaway: Stator Copper Windings ──
  const statorGroup = new THREE.Group();
  statorGroup.name = 'Copper_Stator_Windings_Illustrative';
  const statorMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.0,
    roughness: 0.32,
    metalness: 0.82,
    transparent: true,
    opacity: 0.94,
  });
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pipeR * 0.78, 0.075, 10, 28), statorMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = foundationTopY + 1.9 + i * 0.62;
    statorGroup.add(ring);
  }
  tagComponent(statorGroup, 'stator');
  root.add(statorGroup);

  // ── 5. Internal Illustrative Cutaway: Red Upper & Lower Springs ──
  const springsGroup = new THREE.Group();
  springsGroup.name = 'Damping_Springs_Illustrative';
  const redSpringMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.5,
  });
  const topSpring = new THREE.Mesh(createHelixSpringGeometry(0.16, 0.78, 6, 0.03), redSpringMat);
  topSpring.position.y = generatorTopY - 1.58;
  const botSpring = new THREE.Mesh(createHelixSpringGeometry(0.18, 0.52, 4, 0.032), redSpringMat);
  botSpring.position.y = foundationTopY + 0.16;
  springsGroup.add(topSpring, botSpring);
  tagComponent(springsGroup, 'springs');
  root.add(springsGroup);

  // ── 6. Internal Illustrative Cutaway: Moving Linear Translator + Central Rod ──
  const translatorGroup = new THREE.Group();
  translatorGroup.name = 'Linear_Translator_Illustrative';
  const translatorCoreMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.75,
  });
  const magnetStripMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.85,
  });
  const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(pipeR * 0.54, pipeR * 0.54, 2.85, 8), translatorCoreMat);
  coreMesh.position.y = foundationTopY + 3.45;
  translatorGroup.add(coreMesh);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 0.05), magnetStripMat);
    strip.position.set(
      Math.sin(a) * (pipeR * 0.53),
      foundationTopY + 3.45,
      Math.cos(a) * (pipeR * 0.53)
    );
    strip.rotation.y = a;
    translatorGroup.add(strip);
  }
  const guideRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 })
  );
  guideRod.position.y = foundationTopY + 5.75;
  translatorGroup.add(guideRod);
  tagComponent(translatorGroup, 'translator');
  root.add(translatorGroup);

  // ── 7. Electromagnetic Flux Pulse Rings (hidden until active) ──
  const fluxRingsGroup = new THREE.Group();
  fluxRingsGroup.name = 'EM_Flux_Rings_Conceptual';
  const fluxRingMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const fm = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0x00e5ff : 0x2dd4bf,
      transparent: true,
      opacity: 0.0,
    });
    fluxRingMats.push(fm);
    const fr = new THREE.Mesh(new THREE.TorusGeometry(pipeR * 0.96 + i * 0.14, 0.032, 8, 32), fm);
    fr.rotation.x = Math.PI / 2;
    fr.position.y = foundationTopY + 2.4 + i * 0.72;
    fluxRingsGroup.add(fr);
  }
  root.add(fluxRingsGroup);

  // ── 8. Mechanical Transmission Line (Tensioned Steel Tether) ──
  const tetherMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.8,
    roughness: 0.3,
  });
  const tetherMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 10), tetherMat);
  tetherMesh.name = 'Mechanical_Tether_Illustrative';
  tagComponent(tetherMesh, 'tether');
  root.add(tetherMesh);

  // ── 9. Surface Floating Yellow Octagonal Buoy (6.1 m × 2.0 m) ──
  const buoyGroup = buildOctagonalBuoy();
  buoyGroup.position.y = waterY - 0.85; // Realistic waterline intersection
  root.add(buoyGroup);

  // ── 10. Subsea Electrical Output Cable + Energy Flow Pulses ──
  const cableGroup = new THREE.Group();
  cableGroup.name = 'Subsea_Electrical_Cable';
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(pipeR + 0.02, foundationTopY + 0.75, 0),
    new THREE.Vector3(2.2, foundationTopY + 0.18, 0.55),
    new THREE.Vector3(4.6, 0.14, 1.15),
    new THREE.Vector3(8.5, 0.14, 2.2),
  ]);
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.35 });
  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 28, 0.095, 10, false), cableMat));

  const cablePulseSpheres: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const sm = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 });
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), sm);
    sp.userData.curve = cableCurve;
    sp.userData.offset = i / 6;
    cablePulseSpheres.push(sp);
    cableGroup.add(sp);
  }
  tagComponent(cableGroup, 'subsea_cable');
  root.add(cableGroup);

  // ── 11. Interactive Ocean Surface & Seabed Disc (hidden in real camera WebXR AR!) ──
  const oceanGeo = new THREE.CircleGeometry(28, 56);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.16,
    metalness: 0.1,
    transmission: 0.0,
    transparent: true,
    opacity: 0.66,
    side: THREE.DoubleSide,
  });
  const oceanSurfaceMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanSurfaceMesh.position.y = waterY;
  root.add(oceanSurfaceMesh);

  const seabedGeo = new THREE.CircleGeometry(28, 48);
  seabedGeo.rotateX(-Math.PI / 2);
  const seabedMesh = new THREE.Mesh(
    seabedGeo,
    new THREE.MeshStandardMaterial({ color: 0x0c2438, roughness: 0.96, side: THREE.DoubleSide })
  );
  seabedMesh.position.y = -0.02;
  seabedMesh.receiveShadow = true;
  root.add(seabedMesh);

  const inspectableObjects = [
    buoyGroup,
    tetherMesh,
    guideCollarGroup,
    housingGroup,
    translatorGroup,
    statorGroup,
    springsGroup,
    foundationGroup,
    cableGroup,
  ];

  return {
    root,
    buoyGroup,
    tetherMesh,
    guideCollarGroup,
    housingGroup,
    housingShellMat,
    housingFinMat,
    translatorGroup,
    statorGroup,
    statorMat,
    springsGroup,
    foundationGroup,
    cableGroup,
    cablePulseSpheres,
    fluxRingsGroup,
    fluxRingMats,
    oceanSurfaceMesh,
    oceanMat,
    seabedMesh,
    waterDepthY: waterY,
    baseGeneratorTopY: generatorTopY,
    inspectableObjects,
  };
}

/** Update buoy heave, internal translator motion, tether stretch, exploded offsets & X-Ray opacity */
export function updateSeabasedS27Frame(
  refs: SeabasedAssemblyRefs,
  sample: WaveMotionSample,
  opts: {
    mode: InspectionMode;
    oceanXray: boolean;
    energyFlowOn: boolean;
    cablePulse: number;
    elapsedS: number;
    dtS: number;
  }
): void {
  const damp = Math.min(1, opts.dtS * 6.0);
  const isExploded = opts.mode === 'exploded';
  const isCutaway = opts.mode === 'cutaway' || opts.oceanXray;

  // Target exploded separation offsets so judges understand full assembly order
  const buoyTargetY = refs.waterDepthY - 0.85 + sample.heaveM + (isExploded ? 4.2 : 0);
  refs.buoyGroup.position.y += (buoyTargetY - refs.buoyGroup.position.y) * damp;
  refs.buoyGroup.rotation.x = sample.pitchRad;
  refs.buoyGroup.rotation.z = sample.rollRad;

  const collarTargetY = isExploded ? 2.6 : 0;
  refs.guideCollarGroup.position.y += (collarTargetY - refs.guideCollarGroup.position.y) * damp;

  const housingTargetX = isExploded ? -3.4 : 0;
  refs.housingGroup.position.x += (housingTargetX - refs.housingGroup.position.x) * damp;

  const statorTargetX = isExploded ? 3.2 : 0;
  refs.statorGroup.position.x += (statorTargetX - refs.statorGroup.position.x) * damp;

  const foundationTargetY = isExploded ? -1.4 : 0;
  refs.foundationGroup.position.y += (foundationTargetY - refs.foundationGroup.position.y) * damp;

  // Reciprocating linear translator slides vertically through stator
  const translatorStrokeM = sample.translatorNorm * 0.95;
  refs.translatorGroup.position.y = translatorStrokeM + (isExploded ? 1.2 : 0);

  // Stretch tensioned tether cleanly from green funnel entry to bottom of floating buoy
  const tetherBottomY = refs.baseGeneratorTopY + 0.86 + refs.guideCollarGroup.position.y;
  const tetherTopY = refs.buoyGroup.position.y - 0.14;
  const len = Math.max(0.5, tetherTopY - tetherBottomY);
  refs.tetherMesh.scale.set(1, len, 1);
  refs.tetherMesh.position.set(0, tetherBottomY + len * 0.5, 0);

  // Smooth X-Ray / Cutaway transparency so internal coils, springs & translator shine clearly!
  const targetHousingAlpha = isCutaway ? 0.22 : 1.0;
  refs.housingShellMat.opacity += (targetHousingAlpha - refs.housingShellMat.opacity) * damp;
  refs.housingShellMat.depthWrite = refs.housingShellMat.opacity > 0.72;
  refs.housingFinMat.opacity += ((isCutaway ? 0.34 : 1.0) - refs.housingFinMat.opacity) * damp;
  refs.housingFinMat.depthWrite = refs.housingFinMat.opacity > 0.72;

  // Ocean surface becomes crystal-transparent when OCEAN X-RAY is toggled ON
  const targetOceanAlpha = opts.oceanXray ? 0.14 : 0.64;
  refs.oceanMat.opacity += (targetOceanAlpha - refs.oceanMat.opacity) * damp;
  refs.oceanMat.depthWrite = refs.oceanMat.opacity > 0.45;
  refs.oceanSurfaceMesh.position.y = refs.waterDepthY + sample.heaveM * 0.35;

  // Electromagnetic flux rings & copper stator glow proportional to real velocity!
  const showEnergy = opts.energyFlowOn && sample.aboveMinOperating;
  refs.statorMat.emissiveIntensity = showEnergy ? sample.fluxActivity * 0.85 : 0.0;
  refs.fluxRingMats.forEach((mat, idx) => {
    if (!showEnergy) {
      mat.opacity = 0;
      return;
    }
    const wave = 0.5 + 0.5 * Math.sin(opts.elapsedS * 6.5 + idx * 1.1);
    mat.opacity = 0.18 + sample.fluxActivity * 0.65 * wave;
  });

  // Animated electrical power pulses travelling down subsea cable
  refs.cablePulseSpheres.forEach((sp) => {
    const curve = sp.userData.curve as THREE.CatmullRomCurve3;
    const offset = sp.userData.offset as number;
    const u = (opts.elapsedS * (0.35 + opts.cablePulse * 0.65) + offset) % 1;
    curve.getPointAt(u, sp.position);
    sp.visible = showEnergy && opts.cablePulse > 0.05;
  });
}

/** Export the Seabased S2.7 machine (without ocean/seabed discs) as a real binary .GLB for Quick Look / Scene Viewer AR */
export function exportSeabasedGlb(refs: SeabasedAssemblyRefs): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const prevOcean = refs.oceanSurfaceMesh.visible;
    const prevSeabed = refs.seabedMesh.visible;
    const prevFlux = refs.fluxRingsGroup.visible;
    refs.oceanSurfaceMesh.visible = false;
    refs.seabedMesh.visible = false;
    refs.fluxRingsGroup.visible = false;

    const exporter = new GLTFExporter();
    exporter.parse(
      refs.root,
      (res) => {
        refs.oceanSurfaceMesh.visible = prevOcean;
        refs.seabedMesh.visible = prevSeabed;
        refs.fluxRingsGroup.visible = prevFlux;
        if (res instanceof ArrayBuffer) {
          resolve(new Blob([res], { type: 'model/gltf-binary' }));
        } else {
          resolve(new Blob([JSON.stringify(res)], { type: 'model/gltf+json' }));
        }
      },
      (err) => {
        refs.oceanSurfaceMesh.visible = prevOcean;
        refs.seabedMesh.visible = prevSeabed;
        refs.fluxRingsGroup.visible = prevFlux;
        reject(err);
      },
      { binary: true, onlyVisible: true }
    );
  });
}
