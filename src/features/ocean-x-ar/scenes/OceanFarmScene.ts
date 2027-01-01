import * as THREE from 'three';
import {
  buildSeabasedS27Assembly,
  type SeabasedAssemblyRefs,
} from './SeabasedS27Scene';
import type { WaveMotionController } from '../systems/WaveMotionController';

/**
 * Proposed offshore array visualization (Priority 3 — optional expansion).
 * Places 6 additional Seabased S2.7 units around the primary converter with
 * ~22 m spatial separation, wired via armored subsea cables to a central
 * seabed collection junction hub with animated export line.
 *
 * Explicitly labelled in the UI as a *proposed array visualization*,
 * NOT an existing commissioned Seabased installation.
 */

interface FarmUnit {
  refs: SeabasedAssemblyRefs;
  phaseOffset: number;
  x: number;
  z: number;
}

export interface OceanFarmRefs {
  root: THREE.Group;
  units: FarmUnit[];
  hubGroup: THREE.Group;
  exportPulseSpheres: THREE.Mesh[];
  cableCurves: THREE.CatmullRomCurve3[];
}

const FARM_OFFSETS: ReadonlyArray<{ x: number; z: number; phase: number }> = [
  { x: -22, z: -12, phase: 0.7 },
  { x: 0, z: -26, phase: 1.4 },
  { x: 22, z: -12, phase: 2.1 },
  { x: -22, z: 16, phase: 2.9 },
  { x: 22, z: 16, phase: 3.6 },
  { x: 0, z: 28, phase: 4.4 },
];

export function buildProposedOceanFarm(visualWaterDepthM = 16.5): OceanFarmRefs {
  const root = new THREE.Group();
  root.name = 'Proposed_Ocean_Energy_Farm_Illustrative';

  // Central seabed collection hub offset slightly off the primary unit
  const hubPos = new THREE.Vector3(10.5, 0, 2.5);
  const hubGroup = new THREE.Group();
  hubGroup.name = 'Subsea_Collection_Hub_Proposed';

  const hubBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.55, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.15 })
  );
  hubBase.position.set(hubPos.x, 0.275, hubPos.z);

  const hubBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.45, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x0f2942, roughness: 0.4, metalness: 0.6 })
  );
  hubBody.position.set(hubPos.x, 1.25, hubPos.z);

  const hubBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.35, 16),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff })
  );
  hubBeacon.position.set(hubPos.x, 2.15, hubPos.z);

  hubGroup.add(hubBase, hubBody, hubBeacon);
  root.add(hubGroup);

  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.6,
    metalness: 0.4,
  });

  const units: FarmUnit[] = [];
  const cableCurves: THREE.CatmullRomCurve3[] = [];
  const exportPulseSpheres: THREE.Mesh[] = [];

  // Shared cable from primary unit (0,0) -> hub
  const primaryCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(8.5, 0.14, 2.2),
    new THREE.Vector3(hubPos.x, 0.24, hubPos.z),
  ]);
  cableCurves.push(primaryCable);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(primaryCable, 12, 0.1, 8, false), cableMat));

  // Main offshore export cable leaving hub toward shore
  const shoreExportCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(hubPos.x + 1.2, 0.22, hubPos.z),
    new THREE.Vector3(hubPos.x + 14, 0.14, hubPos.z - 2),
    new THREE.Vector3(hubPos.x + 30, 0.14, hubPos.z - 6),
  ]);
  cableCurves.push(shoreExportCurve);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(shoreExportCurve, 20, 0.15, 10, false), cableMat));

  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.9 })
    );
    sp.userData.curve = shoreExportCurve;
    sp.userData.offset = i / 4;
    exportPulseSpheres.push(sp);
    root.add(sp);
  }

  for (const cfg of FARM_OFFSETS) {
    const unitRefs = buildSeabasedS27Assembly(visualWaterDepthM);
    // Avoid duplicating overlapping seabed/ocean discs & flux rings for crisp perf
    unitRefs.oceanSurfaceMesh.visible = false;
    unitRefs.seabedMesh.visible = false;
    unitRefs.fluxRingsGroup.visible = false;
    unitRefs.cableGroup.visible = false;
    unitRefs.root.position.set(cfg.x, 0, cfg.z);
    unitRefs.root.rotation.y = Math.atan2(hubPos.x - cfg.x, hubPos.z - cfg.z) * 0.25;
    root.add(unitRefs.root);

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cfg.x, 0.45, cfg.z),
      new THREE.Vector3((cfg.x + hubPos.x) * 0.52, 0.12, (cfg.z + hubPos.z) * 0.48),
      new THREE.Vector3(hubPos.x, 0.25, hubPos.z),
    ]);
    cableCurves.push(cableCurve);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 18, 0.09, 8, false), cableMat));

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 })
    );
    pulse.userData.curve = cableCurve;
    pulse.userData.offset = (cfg.phase / (Math.PI * 2)) % 1;
    exportPulseSpheres.push(pulse);
    root.add(pulse);

    units.push({
      refs: unitRefs,
      phaseOffset: cfg.phase,
      x: cfg.x,
      z: cfg.z,
    });
  }

  // Wide proposed farm ocean canopy & seabed patch (kept subtle so primary stays focal)
  const farmOceanGeo = new THREE.CircleGeometry(52, 64);
  farmOceanGeo.rotateX(-Math.PI / 2);
  const farmOcean = new THREE.Mesh(
    farmOceanGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      roughness: 0.2,
      metalness: 0.08,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  farmOcean.position.y = visualWaterDepthM - 0.06;
  farmOcean.name = 'Farm_Ocean_Plane';
  root.add(farmOcean);

  const farmSeabedGeo = new THREE.CircleGeometry(52, 48);
  farmSeabedGeo.rotateX(-Math.PI / 2);
  const farmSeabed = new THREE.Mesh(
    farmSeabedGeo,
    new THREE.MeshStandardMaterial({
      color: 0x091b2b,
      roughness: 0.96,
      side: THREE.DoubleSide,
    })
  );
  farmSeabed.position.y = -0.05;
  farmSeabed.name = 'Farm_Seabed_Plane';
  root.add(farmSeabed);

  return { root, units, hubGroup, exportPulseSpheres, cableCurves };
}

export function updateProposedOceanFarm(
  farm: OceanFarmRefs,
  waveCtrl: WaveMotionController,
  opts: {
    oceanXray: boolean;
    energyFlowOn: boolean;
    cablePulse: number;
    elapsedS: number;
    dtS: number;
  }
): void {
  const damp = Math.min(1, opts.dtS * 5.0);
  const oceanPlane = farm.root.getObjectByName('Farm_Ocean_Plane') as THREE.Mesh | undefined;
  if (oceanPlane && oceanPlane.material instanceof THREE.MeshPhysicalMaterial) {
    const targetOp = opts.oceanXray ? 0.08 : 0.32;
    oceanPlane.material.opacity += (targetOp - oceanPlane.material.opacity) * damp;
  }

  for (const unit of farm.units) {
    const s = waveCtrl.step(0, unit.phaseOffset);
    const refs = unit.refs;
    refs.buoyGroup.position.y = refs.waterDepthY - 0.85 + s.heaveM;
    refs.buoyGroup.rotation.x = s.pitchRad;
    refs.buoyGroup.rotation.z = s.rollRad;
    refs.translatorGroup.position.y = s.translatorNorm * 0.9;

    const tetherBottomY = refs.baseGeneratorTopY + 0.86;
    const tetherTopY = refs.buoyGroup.position.y - 0.14;
    const len = Math.max(0.5, tetherTopY - tetherBottomY);
    refs.tetherMesh.scale.set(1, len, 1);
    refs.tetherMesh.position.set(0, tetherBottomY + len * 0.5, 0);

    const targetHousingAlpha = opts.oceanXray ? 0.3 : 1.0;
    refs.housingShellMat.opacity += (targetHousingAlpha - refs.housingShellMat.opacity) * damp;
    refs.housingShellMat.depthWrite = refs.housingShellMat.opacity > 0.72;
    refs.housingFinMat.opacity += ((opts.oceanXray ? 0.42 : 1.0) - refs.housingFinMat.opacity) * damp;
    refs.housingFinMat.depthWrite = refs.housingFinMat.opacity > 0.72;

    refs.statorMat.emissiveIntensity =
      opts.energyFlowOn && s.aboveMinOperating ? s.fluxActivity * 0.65 : 0;
  }

  const showPulses = opts.energyFlowOn && opts.cablePulse > 0.04;
  for (const sp of farm.exportPulseSpheres) {
    sp.visible = showPulses;
    if (!showPulses) continue;
    const curve = sp.userData.curve as THREE.CatmullRomCurve3;
    const offset = sp.userData.offset as number;
    const u = (opts.elapsedS * (0.28 + opts.cablePulse * 0.52) + offset) % 1;
    curve.getPointAt(u, sp.position);
  }
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}
