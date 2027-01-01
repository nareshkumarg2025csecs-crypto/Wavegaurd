/**
 * Generates Android-optimized, dimensionally grounded, MODULAR Seabased S2.7 .glb
 * part assets bundled directly inside android-oceanx/app/src/main/assets/models/.
 *
 * Why modular per-part GLBs?
 * - Zero Filament opaque-to-blend shader hacks: Exterior, Underwater X-Ray,
 *   Cutaway, and Exploded Inspection run natively at 60 FPS with zero flicker.
 * - Real synchronized animation: Buoy heaves/pitches while Translator slides
 *   inside the 8.3 m pressure housing and Tether stretches smoothly between them.
 * - Total bundled size stays well under 1 MB with zero external textures or
 *   internet downloads required.
 *
 * Design honesty:
 * - Published Seabased S2.7 dimensions preserved verbatim:
 *     Buoy:       6.1 m max width × 2.0 m height (4.4 t)
 *     Generator:  8.3 m height × 1.3 m pipe Ø × 2.3 m Ø w/ fins (20 t)
 *     Foundation: 5.1 m × 4.1 m × 0.65 m concrete gravity slab
 * - Flat-shouldered bolted cylindrical industrial pressure hull (NO rocket cone
 *   or swept tail fins!).
 * - Internal stator, translator, springs, and tether length/diameter are
 *   illustrative reconstructions explicitly labelled in the Android UI.
 *
 * Usage: node scripts/generate-oceanx-glb.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    result = null;
    onloadend = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
  };
}

// Exact published Seabased S2.7 reference dimensions (meters)
const BUOY_WIDTH = 6.1;
const BUOY_HEIGHT = 2.0;
const GEN_HEIGHT = 8.3;
const GEN_PIPE_R = 1.3 * 0.5; // 0.65 m
const GEN_FIN_MAX_R = 2.3 * 0.5; // 1.15 m
const FOUND_L = 5.1;
const FOUND_W = 4.1;
const FOUND_H = 0.65;
const FOUND_TOP_Y = FOUND_H; // 0.65 m
const GEN_TOP_Y = FOUND_TOP_Y + GEN_HEIGHT; // 8.95 m
const WATER_Y = 14.5; // Illustrative visual water depth (spec: 20–35 m)
const BARREL_H = GEN_HEIGHT - 0.5; // 7.8 m barrel + 0.5 m flat-shouldered bolted cap

const steelMat = () =>
  new THREE.MeshStandardMaterial({
    name: 'Mat_Anchor_Steel',
    color: 0x334155,
    roughness: 0.44,
    metalness: 0.74,
  });

function createHelixSpring(radius, height, turns, tubeR, mat) {
  const pts = [];
  const segs = turns * 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, t * height, Math.sin(a) * radius));
  }
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, tubeR, 8, false),
    mat
  );
}

function buildHalfShell(thetaStart, thetaLength, mat, name, includeCap) {
  const group = new THREE.Group();
  group.name = name;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R, GEN_PIPE_R, BARREL_H, 24, 1, true, thetaStart, thetaLength),
    mat
  );
  barrel.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(barrel);

  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R - 0.055, GEN_PIPE_R - 0.055, BARREL_H, 24, 1, true, thetaStart, thetaLength),
    mat
  );
  inner.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(inner);

  // Horizontal bolted stiffener rings — unmistakable offshore pressure vessel!
  const ringYs = [FOUND_TOP_Y + 0.25, FOUND_TOP_Y + 2.35, FOUND_TOP_Y + 4.85, FOUND_TOP_Y + 7.15, FOUND_TOP_Y + BARREL_H - 0.12];
  for (const ry of ringYs) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R + 0.075, GEN_PIPE_R + 0.075, 0.22, 24, 1, false, thetaStart, thetaLength),
      mat
    );
    band.position.y = ry;
    group.add(band);
  }

  if (includeCap) {
    const headPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R + 0.14, GEN_PIPE_R + 0.16, 0.32, 28),
      mat
    );
    headPlate.position.y = FOUND_TOP_Y + BARREL_H + 0.16;
    group.add(headPlate);

    const upperCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R * 0.62, GEN_PIPE_R * 0.85, 0.18, 24),
      steelMat()
    );
    upperCollar.position.y = GEN_TOP_Y - 0.09;
    group.add(upperCollar);
  }
  return group;
}

/** Local origin at buoy underside center (y = 0) so heave & tilt pivot cleanly */
function buildBuoy() {
  const group = new THREE.Group();
  group.name = 'Buoy';

  const outerR = BUOY_WIDTH * 0.5; // 3.05 m -> 6.1 m across
  const innerR = outerR * 0.62;

  const outer = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  }
  outer.closePath();

  const hole = new THREE.Path();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  outer.holes.push(hole);

  const yellow = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Yellow',
    color: 0xeab308,
    roughness: 0.36,
    metalness: 0.22,
  });
  const trim = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Trim',
    color: 0xca8a04,
    roughness: 0.48,
    metalness: 0.28,
  });
  const fenderMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Fender',
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.14,
  });

  const hullGeo = new THREE.ExtrudeGeometry(outer, {
    depth: BUOY_HEIGHT - 0.26,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.13,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, yellow);
  hull.position.y = 0.13;
  group.add(hull);

  // Dark waterline fender rub-strake collar
  const fShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * (outerR + 0.16);
    const y = Math.sin(a) * (outerR + 0.16);
    if (i === 0) fShape.moveTo(x, y);
    else fShape.lineTo(x, y);
  }
  fShape.closePath();
  const fHole = new THREE.Path();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * (outerR - 0.04);
    const y = Math.sin(a) * (outerR - 0.04);
    if (i === 0) fHole.moveTo(x, y);
    else fHole.lineTo(x, y);
  }
  fHole.closePath();
  fShape.holes.push(fHole);
  const fGeo = new THREE.ExtrudeGeometry(fShape, { depth: 0.34, bevelEnabled: false });
  fGeo.rotateX(-Math.PI / 2);
  const fender = new THREE.Mesh(fGeo, fenderMat);
  fender.position.y = 0.56;
  group.add(fender);

  // Recessed bottom deck plate + 4 structural radial bulkheads
  const deckGeo = new THREE.CylinderGeometry(innerR + 0.15, innerR * 0.9, 0.28, 8);
  deckGeo.rotateY(Math.PI / 8);
  const deck = new THREE.Mesh(deckGeo, trim);
  deck.position.y = 0.26;
  group.add(deck);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, innerR * 1.94), trim);
    rib.position.y = 0.72;
    rib.rotation.y = (i * Math.PI) / 4 + Math.PI / 8;
    group.add(rib);
  }

  // Lifting pad-eyes, side inspection hatch, underside clevis shackle
  const hw = steelMat();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 10), hw);
    pad.position.set(Math.cos(a) * (outerR * 0.79), BUOY_HEIGHT + 0.1, Math.sin(a) * (outerR * 0.79));
    group.add(pad);
  }
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.09), trim);
  hatch.position.set(0, BUOY_HEIGHT * 0.54, outerR * Math.cos(Math.PI / 8) + 0.12);
  group.add(hatch);

  const clevis = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.46, 12), hw);
  clevis.position.y = -0.18;
  group.add(clevis);
  return group;
}

function buildFoundation() {
  const group = new THREE.Group();
  group.name = 'Foundation';
  const concrete = new THREE.MeshStandardMaterial({
    name: 'Mat_Concrete_Foundation',
    color: 0xaab4be,
    roughness: 0.92,
    metalness: 0.05,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(FOUND_L, FOUND_H, FOUND_W), concrete);
  slab.position.y = FOUND_H * 0.5;
  group.add(slab);

  const hw = steelMat();
  for (const [ex, ez] of [
    [-FOUND_L * 0.44, -FOUND_W * 0.42],
    [FOUND_L * 0.44, -FOUND_W * 0.42],
    [-FOUND_L * 0.44, FOUND_W * 0.42],
    [FOUND_L * 0.44, FOUND_W * 0.42],
  ]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), hw);
    eye.position.set(ex, FOUND_H + 0.11, ez);
    group.add(eye);
  }

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R + 0.34, GEN_PIPE_R + 0.44, 0.26, 24),
    hw
  );
  pedestal.position.y = FOUND_TOP_Y + 0.13;
  group.add(pedestal);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.48), hw);
    gusset.position.set(
      Math.sin(a) * (GEN_PIPE_R + 0.28),
      FOUND_TOP_Y + 0.32,
      Math.cos(a) * (GEN_PIPE_R + 0.28)
    );
    gusset.rotation.y = a;
    group.add(gusset);
  }
  return group;
}

function buildFins() {
  const finsGroup = new THREE.Group();
  finsGroup.name = 'GeneratorFins';
  const finMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Fins',
    color: 0xcbd5e1,
    roughness: 0.42,
    metalness: 0.38,
  });
  const hw = steelMat();
  const finSpan = GEN_FIN_MAX_R - GEN_PIPE_R;
  const finH = BARREL_H * 0.88;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, finH, finSpan + 0.08), finMat);
    fin.position.set(
      Math.sin(a) * (GEN_PIPE_R + finSpan * 0.5 - 0.03),
      FOUND_TOP_Y + finH * 0.5 + 0.25,
      Math.cos(a) * (GEN_PIPE_R + finSpan * 0.5 - 0.03)
    );
    fin.rotation.y = a;
    finsGroup.add(fin);

    for (const cy of [FOUND_TOP_Y + 0.35, FOUND_TOP_Y + finH + 0.15]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, finSpan + 0.1), hw);
      cap.position.set(
        Math.sin(a) * (GEN_PIPE_R + finSpan * 0.5 - 0.03),
        cy,
        Math.cos(a) * (GEN_PIPE_R + finSpan * 0.5 - 0.03)
      );
      cap.rotation.y = a;
      finsGroup.add(cap);
    }
  }
  return finsGroup;
}

function buildGuideCollar() {
  const guide = new THREE.Group();
  guide.name = 'GuideCollar';
  const green = new THREE.MeshStandardMaterial({
    name: 'Mat_Guide_Collar_Green',
    color: 0x2e7d32,
    roughness: 0.42,
    metalness: 0.22,
  });
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.18, 20), steelMat());
  flange.position.y = GEN_TOP_Y + 0.09;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.58, 20), green);
  neck.position.y = GEN_TOP_Y + 0.47;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.055, 10, 22), green);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = GEN_TOP_Y + 0.76;
  guide.add(flange, neck, lip);
  return guide;
}

function buildStator() {
  const stator = new THREE.Group();
  stator.name = 'StatorCoils';
  const copper = new THREE.MeshStandardMaterial({
    name: 'Mat_Stator_Copper',
    color: 0xd97706,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.18,
    roughness: 0.3,
    metalness: 0.82,
  });
  for (let i = 0; i < 7; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(GEN_PIPE_R * 0.74, 0.08, 10, 24), copper);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = FOUND_TOP_Y + 1.5 + i * 0.65;
    stator.add(coil);
  }
  return stator;
}

function buildSprings() {
  const springs = new THREE.Group();
  springs.name = 'DampingSprings';
  const red = new THREE.MeshStandardMaterial({
    name: 'Mat_Damping_Springs',
    color: 0xdc2626,
    roughness: 0.36,
    metalness: 0.48,
  });
  const topSpring = createHelixSpring(0.19, 0.76, 6, 0.036, red);
  topSpring.position.y = GEN_TOP_Y - 1.38;
  const botSpring = createHelixSpring(0.21, 0.56, 4, 0.038, red);
  botSpring.position.y = FOUND_TOP_Y + 0.22;
  springs.add(topSpring, botSpring);
  return springs;
}

function buildTranslator() {
  const translator = new THREE.Group();
  translator.name = 'Translator';
  const coreMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Translator_Core',
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.76,
  });
  const magnetMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Translator_Magnets',
    color: 0x06b6d4,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.86,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R * 0.5, GEN_PIPE_R * 0.5, 3.0, 8), coreMat);
  core.position.y = FOUND_TOP_Y + 3.4;
  translator.add(core);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.06), magnetMat);
    strip.position.set(Math.sin(a) * (GEN_PIPE_R * 0.49), FOUND_TOP_Y + 3.4, Math.cos(a) * (GEN_PIPE_R * 0.49));
    strip.rotation.y = a;
    translator.add(strip);
  }
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 5.4, 12),
    new THREE.MeshStandardMaterial({ name: 'Mat_Guide_Rod', color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 })
  );
  rod.position.y = FOUND_TOP_Y + 5.75;
  translator.add(rod);
  return translator;
}

/** Unit-height tether (y = 0..1) so Android scales Y cleanly during live wave heave */
function buildTetherUnit() {
  const group = new THREE.Group();
  group.name = 'Tether';
  const cableMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Tether_Cable',
    color: 0x475569,
    metalness: 0.72,
    roughness: 0.34,
  });
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.0, 12), cableMat);
  cable.position.y = 0.5;
  group.add(cable);
  const bootMat = new THREE.MeshStandardMaterial({ name: 'Mat_Tether_Boot', color: 0x0ea5e9, roughness: 0.42, metalness: 0.35 });
  const topBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 12), bootMat);
  topBoot.position.y = 0.96;
  const botBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.08, 12), bootMat);
  botBoot.position.y = 0.04;
  group.add(topBoot, botBoot);
  return group;
}

function buildCable() {
  const cableGroup = new THREE.Group();
  cableGroup.name = 'SubseaCable';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(GEN_PIPE_R + 0.02, FOUND_TOP_Y + 0.9, 0),
    new THREE.Vector3(1.5, FOUND_TOP_Y + 0.35, 0.3),
    new THREE.Vector3(2.85, 0.14, 0.7),
    new THREE.Vector3(4.6, 0.14, 1.35),
    new THREE.Vector3(6.2, 0.14, 1.8),
  ]);
  const mat = new THREE.MeshStandardMaterial({
    name: 'Mat_Subsea_Cable',
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.45,
  });
  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.11, 10, false), mat));
  const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.78), steelMat());
  jBox.position.set(6.5, 0.26, 1.88);
  cableGroup.add(jBox);
  return cableGroup;
}

function buildWaterlineDisc() {
  const geo = new THREE.CircleGeometry(5.8, 40);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    name: 'Mat_Waterline_Disc',
    color: 0x0284c7,
    transparent: true,
    opacity: 0.30,
    roughness: 0.16,
    metalness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'WaterlineDisc';
  mesh.position.y = WATER_Y;
  return mesh;
}

function buildCompleteUnit() {
  const root = new THREE.Group();
  root.name = 'Seabased_S27_Unit';
  const opaqueFront = new THREE.MeshStandardMaterial({
    name: 'Mat_Gen_Front',
    color: 0xe6ecf2,
    roughness: 0.38,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const opaqueRear = new THREE.MeshStandardMaterial({
    name: 'Mat_Gen_Rear',
    color: 0xdce4ec,
    roughness: 0.42,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  root.add(buildFoundation());
  root.add(buildHalfShell(-Math.PI / 2, Math.PI, opaqueFront, 'ShellFront', false));
  root.add(buildHalfShell(Math.PI / 2, Math.PI, opaqueRear, 'ShellRear', true));
  root.add(buildFins());
  root.add(buildGuideCollar());
  root.add(buildCable());

  const tether = buildTetherUnit();
  const tBot = GEN_TOP_Y + 0.72;
  const tTop = WATER_Y - 0.82 - 0.36;
  tether.scale.set(1, tTop - tBot, 1);
  tether.position.y = tBot;
  root.add(tether);

  const buoy = buildBuoy();
  buoy.position.y = WATER_Y - 0.82;
  root.add(buoy);
  return root;
}

function exportGlb(object, outPath) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      object,
      (res) => {
        const buf = Buffer.from(res);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, buf);
        resolve(buf.byteLength);
      },
      reject,
      { binary: true, onlyVisible: true }
    );
  });
}

async function main() {
  const dir = path.resolve('android-oceanx/app/src/main/assets/models');
  fs.mkdirSync(dir, { recursive: true });

  const shellFrontOpaque = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Front',
    color: 0xe6ecf2,
    roughness: 0.38,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const shellRearOpaque = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Rear',
    color: 0xdce4ec,
    roughness: 0.42,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  const shellFrontXray = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Front_Xray',
    color: 0x0ea5e9,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.16,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shellRearXray = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Rear_Xray',
    color: 0x0ea5e9,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.22,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const parts = {
    's27_buoy.glb': buildBuoy(),
    's27_tether.glb': buildTetherUnit(),
    's27_guide_collar.glb': buildGuideCollar(),
    's27_shell_front.glb': buildHalfShell(-Math.PI / 2, Math.PI, shellFrontOpaque, 'GeneratorShellFront', false),
    's27_shell_front_xray.glb': buildHalfShell(-Math.PI / 2, Math.PI, shellFrontXray, 'GeneratorShellFrontXray', false),
    's27_shell_rear.glb': buildHalfShell(Math.PI / 2, Math.PI, shellRearOpaque, 'GeneratorShellRear', true),
    's27_shell_rear_xray.glb': buildHalfShell(Math.PI / 2, Math.PI, shellRearXray, 'GeneratorShellRearXray', true),
    's27_fins.glb': buildFins(),
    's27_stator.glb': buildStator(),
    's27_translator.glb': buildTranslator(),
    's27_springs.glb': buildSprings(),
    's27_foundation.glb': buildFoundation(),
    's27_cable.glb': buildCable(),
    's27_waterline.glb': buildWaterlineDisc(),
    'seabased_s27_unit.glb': buildCompleteUnit(),
  };

  let total = 0;
  for (const [file, obj] of Object.entries(parts)) {
    const bytes = await exportGlb(obj, path.join(dir, file));
    total += bytes;
    console.log(`  ${file.padEnd(28)} ${(bytes / 1024).toFixed(1).padStart(6)} KB`);
  }
  // Remove superseded monolithic file if present
  const old = path.join(dir, 'seabased_s27.glb');
  if (fs.existsSync(old)) fs.unlinkSync(old);
  console.log(`TOTAL bundled GLB assets: ${(total / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
