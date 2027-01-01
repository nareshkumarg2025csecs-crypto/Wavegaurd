/**
 * MUSEUM-GRADE, PHOTO-MATCHED, PBR NORMAL-MAPPED SEABASED S2.7 / SG33 GLB GENERATOR
 *
 * Built directly from the 3 real-world reference photos:
 *  Photo 1 (SG33): Off-white epoxy 1.3 m Ø pipe (8.3 m tall, 20 t), 4 large horizontal
 *                  circular annular flange fins (exact 2.30 m max Ø) WITH 8 welded
 *                  radial stiffener gussets underneath each disc, 16-bolt base flange,
 *                  12-bolt top head, flared matte-black bell-mouth funnel w/ ribs &
 *                  P-clamped side conduit, hoisting lugs/retainer hoop & crisp vertical
 *                  "SG33" stencil (NO cartoon brand banner).
 *  Photo 2 (Buoy): Authentic weathered safety-yellow 6.10 m × 2.00 m (4.4 t) open-top
 *                  steel float with welded seams/rivets/tide algae line, small offshore
 *                  stencil (S2.7 • 100 kW / SWL 4.4 t), 4 bolted white bumper pods,
 *                  galvanized corner U-shackles, draped mooring ropes, yellow A-frame
 *                  gantry truss + solar panel array + AIS/telemetry mast + strobe,
 *                  orange recovery pack with steel straps & underside cruciform spider.
 *  Photo 3 (Hub):  Chartreuse-yellow tubular steel A-frame switchgear cage with diagonal
 *                  bracing, pressurized transformer drums, bolted HV cabinets, 3 phase-coded
 *                  stainless wet-mate manifolds & snaking armored subsea umbilicals.
 *  Seabed:         Exact 5.10 × 4.10 × 0.65 m weathered concrete gravity slab with zinc
 *                  anodes, D-rings & 12-gusset pedestal seated flush on rippled sandy seabed
 *                  surrounded by scattered natural marine rocks/cobbles.
 *
 * Note: Embeds BOTH baseColorTexture AND normalTexture directly inside GLB BIN chunks
 *       for crisp Filament PBR lighting with zero external downloads.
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

// EXACT published Seabased S2.7 dimensions (meters)
const BUOY_HEIGHT = 2.0;
const GEN_HEIGHT = 8.3;
const GEN_PIPE_R = 1.3 * 0.5; // 0.65 m -> 1.30 m main pipe Ø
const GEN_FIN_MAX_R = 2.3 * 0.5; // 1.15 m -> 2.30 m max Ø incl. horizontal flange fins
const FOUND_L = 5.1;
const FOUND_W = 4.1;
const FOUND_H = 0.65;
const FOUND_TOP_Y = FOUND_H; // 0.65 m
const GEN_TOP_Y = FOUND_TOP_Y + GEN_HEIGHT; // 8.95 m
const BARREL_H = GEN_HEIGHT - 0.38; // 7.92 m barrel + 0.38 m bolted flat head

const darkSteel = () =>
  new THREE.MeshStandardMaterial({ name: 'Mat_Dark_Steel', color: 0x222c36, roughness: 0.42, metalness: 0.8 });

const galvSteel = () =>
  new THREE.MeshStandardMaterial({ name: 'Mat_Galv_Steel', color: 0x9aa6b2, roughness: 0.3, metalness: 0.86 });

const chromeMat = () =>
  new THREE.MeshStandardMaterial({ name: 'Mat_Chrome_Shaft', color: 0xdbe2e8, roughness: 0.14, metalness: 0.96 });

const brassMat = () =>
  new THREE.MeshStandardMaterial({ name: 'Mat_Brass_Bushing', color: 0xb88d3e, roughness: 0.32, metalness: 0.88 });

const zincMat = () =>
  new THREE.MeshStandardMaterial({ name: 'Mat_Zinc_Anode', color: 0xbcc5cb, roughness: 0.62, metalness: 0.6 });

const creamEpoxy = (name = 'Mat_SG33_Cream') =>
  new THREE.MeshStandardMaterial({ name, color: 0xe8e6dc, roughness: 0.44, metalness: 0.14, side: THREE.DoubleSide });

function createHelixSpring(radius, height, turns, tubeR, mat) {
  const pts = [];
  const segs = turns * 20;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, t * height, Math.sin(a) * radius));
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, tubeR, 8, false), mat);
}

/**
 * Pure-Node glTF 2.0 binary patcher embedding BOTH baseColorTexture AND normalTexture
 * cleanly inside the GLB binary chunk (4-byte aligned, zero external fetches).
 */
function embedPbrTextures(glbBuf, bindings) {
  if (glbBuf.readUInt32LE(0) !== 0x46546c67) throw new Error('Invalid GLB magic');
  const jsonLen = glbBuf.readUInt32LE(12);
  const jsonEnd = 20 + jsonLen;
  const json = JSON.parse(glbBuf.slice(20, jsonEnd).toString('utf8'));

  const origBinLen = glbBuf.readUInt32LE(jsonEnd);
  let binBuf = glbBuf.slice(jsonEnd + 8, jsonEnd + 8 + origBinLen);

  const pad4 = (buf) => {
    const rem = buf.length % 4;
    return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem, 0)]);
  };
  binBuf = pad4(binBuf);

  json.bufferViews = json.bufferViews || [];
  json.images = json.images || [];
  json.samplers = json.samplers || [];
  json.textures = json.textures || [];

  const samplerIdx = json.samplers.length;
  json.samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 });

  const addPngTex = (pngPath) => {
    const pngBytes = fs.readFileSync(pngPath);
    const offset = binBuf.length;
    binBuf = pad4(Buffer.concat([binBuf, pngBytes]));
    const bvIdx = json.bufferViews.length;
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: pngBytes.length });
    const imgIdx = json.images.length;
    json.images.push({ bufferView: bvIdx, mimeType: 'image/png' });
    const texIdx = json.textures.length;
    json.textures.push({ sampler: samplerIdx, source: imgIdx });
    return texIdx;
  };

  for (const b of bindings) {
    const texIdx = b.pngPath && fs.existsSync(b.pngPath) ? addPngTex(b.pngPath) : null;
    for (const mat of json.materials || []) {
      if (!b.matNames.includes(mat.name)) continue;
      if (texIdx !== null && (b.slot || 'baseColor') === 'baseColor') {
        mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
        mat.pbrMetallicRoughness.baseColorTexture = { index: texIdx };
        mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      } else if (texIdx !== null && b.slot === 'normal') {
        mat.normalTexture = { index: texIdx, scale: b.normalScale ?? 1.0 };
      }
    }
  }

  json.buffers[0].byteLength = binBuf.length;
  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  if (jsonBytes.length % 4 !== 0) {
    jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(4 - (jsonBytes.length % 4), 0x20)]);
  }

  const totalLen = 12 + 8 + jsonBytes.length + 8 + binBuf.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonBytes.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(out, 20);
  const binPos = 20 + jsonBytes.length;
  out.writeUInt32LE(binBuf.length, binPos);
  out.writeUInt32LE(0x004e4942, binPos + 4);
  binBuf.copy(out, binPos + 8);
  return out;
}

/** Add ring of hex bolts around a flange radius */
function addBoltRing(parent, radius, y, count, mat, boltR = 0.032, boltH = 0.055) {
  const geo = new THREE.CylinderGeometry(boltR, boltR, boltH, 6);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const bolt = new THREE.Mesh(geo, mat);
    bolt.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
    parent.add(bolt);
  }
}

/** Photo 1 off-white marine epoxy cylindrical hull half-shell (`1.30 m` Ø, `8.30 m` total height) */
function buildHalfShell(thetaStart, thetaLength, mat, name, includeCap) {
  const group = new THREE.Group();
  group.name = name;

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R, GEN_PIPE_R, BARREL_H, 36, 1, true, thetaStart, thetaLength),
    mat
  );
  barrel.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(barrel);

  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R - 0.052, GEN_PIPE_R - 0.052, BARREL_H, 36, 1, true, thetaStart, thetaLength),
    mat
  );
  inner.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(inner);

  // Welded circumferential reinforcement seam bands
  for (const ry of [FOUND_TOP_Y + 0.16, FOUND_TOP_Y + 4.35, FOUND_TOP_Y + 6.45, FOUND_TOP_Y + BARREL_H - 0.14]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R + 0.052, GEN_PIPE_R + 0.052, 0.16, 36, 1, false, thetaStart, thetaLength),
      mat
    );
    band.position.y = ry;
    group.add(band);
  }

  if (includeCap) {
    const headPlate = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R + 0.1, GEN_PIPE_R + 0.12, 0.28, 36), mat);
    headPlate.position.y = FOUND_TOP_Y + BARREL_H + 0.14;
    group.add(headPlate);

    const hw = darkSteel();
    const topRing = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R * 0.68, GEN_PIPE_R * 0.74, 0.1, 28), hw);
    topRing.position.y = GEN_TOP_Y - 0.04;
    group.add(topRing);
    // 12 real hex bolts around top bolted head!
    addBoltRing(group, GEN_PIPE_R + 0.04, FOUND_TOP_Y + BARREL_H + 0.29, 12, hw, 0.028, 0.048);
  }
  return group;
}

/**
 * Photo 1 SIGNATURE DETAIL (UPGRADED TO CAD GRADE!):
 * 4 thick horizontal circular annular flange discs (exact 2.30 m max Ø incl. bevel)
 * WITH 8 welded triangular radial stiffener gusset ribs underneath EVERY disc,
 * 16-bolt lower mounting flange, sacrificial zinc anodes, and mid-height hoisting hoop!
 */
function buildHorizontalFlangeFins() {
  const group = new THREE.Group();
  group.name = 'SG33_Horizontal_Fins';

  const flangeMat = creamEpoxy('Mat_SG33_Flange');
  const hw = galvSteel();
  const dk = darkSteel();
  const zn = zincMat();
  const finYs = [FOUND_TOP_Y + 0.9, FOUND_TOP_Y + 1.85, FOUND_TOP_Y + 2.8, FOUND_TOP_Y + 3.75];

  for (const fy of finYs) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, GEN_FIN_MAX_R - 0.025, 0, Math.PI * 2, false); // exact 2.30 m max Ø!
    const hole = new THREE.Path();
    hole.absarc(0, 0, GEN_PIPE_R - 0.03, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.115,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 40,
    });
    geo.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(geo, flangeMat);
    disc.position.y = fy;
    group.add(disc);

    // 8 welded triangular radial stiffener gusset ribs beneath each flange disc!
    const gussetShape = new THREE.Shape();
    gussetShape.moveTo(0, 0);
    gussetShape.lineTo(0.45, 0);
    gussetShape.lineTo(0, -0.34);
    gussetShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gussetShape, { depth: 0.04, bevelEnabled: false });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const gMesh = new THREE.Mesh(gGeo, flangeMat);
      gMesh.position.set(Math.cos(a) * (GEN_PIPE_R - 0.01), fy, Math.sin(a) * (GEN_PIPE_R - 0.01));
      gMesh.rotation.y = -a;
      group.add(gMesh);
    }
  }

  // Heavy lower bolted mounting flange ring + 16 real hex bolts!
  const baseFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_FIN_MAX_R * 0.85, GEN_FIN_MAX_R * 0.88, 0.2, 36),
    flangeMat
  );
  baseFlange.position.y = FOUND_TOP_Y + 0.1;
  group.add(baseFlange);
  addBoltRing(group, GEN_FIN_MAX_R * 0.78, FOUND_TOP_Y + 0.22, 16, dk, 0.036, 0.06);

  // Sacrificial zinc anode blocks bolted onto lower hull (authentic subsea corrosion protection!)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const anode = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.07), zn);
    anode.position.set(
      Math.cos(a) * (GEN_PIPE_R + 0.035),
      FOUND_TOP_Y + 4.95,
      Math.sin(a) * (GEN_PIPE_R + 0.035)
    );
    anode.rotation.y = -a + Math.PI / 2;
    group.add(anode);
  }

  // Mid-height hoisting lug brackets + curved galvanized lifting retainer hoop (exact Photo 1!)
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(GEN_PIPE_R + 0.12, 0.03, 10, 36), hw);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = FOUND_TOP_Y + 5.75;
  group.add(hoop);
  for (const side of [-1, 1]) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.28), hw);
    lug.position.set(side * (GEN_PIPE_R + 0.09), FOUND_TOP_Y + 5.75, 0);
    group.add(lug);
    // Shackle pin across each lug
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16, Math.PI), dk);
    shackle.position.set(side * (GEN_PIPE_R + 0.2), FOUND_TOP_Y + 5.75, 0);
    shackle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(shackle);
  }

  return group;
}

/** Photo 1 matte-black flared bell-mouth funnel w/ ribbed gussets, bolts & P-clamped whip conduit */
function buildBlackGuideFunnel() {
  const group = new THREE.Group();
  group.name = 'Black_Guide_Funnel';

  const matteBlack = new THREE.MeshStandardMaterial({
    name: 'Mat_Funnel_Black',
    color: 0x10161e,
    roughness: 0.44,
    metalness: 0.36,
  });
  const hw = galvSteel();
  const dk = darkSteel();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.49, 0.12, 28), dk);
  base.position.y = GEN_TOP_Y + 0.06;
  group.add(base);
  addBoltRing(group, 0.41, GEN_TOP_Y + 0.13, 12, hw, 0.022, 0.04);

  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 0.88, 32), matteBlack);
  cone.position.y = GEN_TOP_Y + 0.54;
  group.add(cone);

  // 4 vertical reinforcing web ribs along outer black funnel body
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.16), matteBlack);
    rib.position.set(Math.sin(a) * 0.29, GEN_TOP_Y + 0.46, Math.cos(a) * 0.29);
    rib.rotation.y = a;
    group.add(rib);
  }

  // Flared bell-mouth upper lip
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.18, 0.24, 32), matteBlack);
  flare.position.y = GEN_TOP_Y + 1.05;
  group.add(flare);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 12, 32), matteBlack);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = GEN_TOP_Y + 1.16;
  group.add(lip);

  // Curved external armored sensor/hydraulic whip conduit strapped with stainless P-clamps
  const whipPts = [
    new THREE.Vector3(-0.26, GEN_TOP_Y + 1.04, 0),
    new THREE.Vector3(-0.56, GEN_TOP_Y + 0.88, 0),
    new THREE.Vector3(-0.66, GEN_TOP_Y + 0.12, 0),
    new THREE.Vector3(-0.69, GEN_TOP_Y - 1.5, 0),
    new THREE.Vector3(-0.69, GEN_TOP_Y - 3.6, 0),
  ];
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(whipPts), 24, 0.042, 8, false), matteBlack));
  for (const cy of [GEN_TOP_Y - 0.5, GEN_TOP_Y - 1.6, GEN_TOP_Y - 2.9]) {
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.015, 6, 12), hw);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.set(-0.68, cy, 0);
    group.add(clamp);
  }

  return group;
}

/**
 * Photo 2 ULTRA-REALISTIC YELLOW OPEN-TOP OFFSHORE BUOY
 * Exact 6.10 m max corner-to-corner width × 2.00 m height (4.4 t), NO cartoon banner!
 */
function buildRealPhotoBuoy() {
  const group = new THREE.Group();
  group.name = 'Buoy_S27';

  const wallT = 0.24;
  const sideLen = 4.86; // exact 6.10 m corner-to-corner max width!
  const halfSide = sideLen * 0.5;
  const cornerChamfer = 0.62;

  const yellowMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Yellow',
    color: 0xe6b622,
    roughness: 0.42,
    metalness: 0.24,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Decal',
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.22,
  });
  const trimYellow = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Trim',
    color: 0xc99a16,
    roughness: 0.5,
    metalness: 0.28,
  });
  const podWhite = new THREE.MeshStandardMaterial({
    name: 'Mat_Fender_Pod_White',
    color: 0xdce2e8,
    roughness: 0.54,
    metalness: 0.14,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Black',
    color: 0x11171f,
    roughness: 0.58,
    metalness: 0.28,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Solar_Panel',
    color: 0x12315c,
    roughness: 0.18,
    metalness: 0.62,
  });
  const orangeGear = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Orange_Pack',
    color: 0xd95314,
    roughness: 0.72,
    metalness: 0.08,
  });
  const hw = galvSteel();
  const dk = darkSteel();

  // Chamfered boxy octagonal open-top hull
  const pts = [
    [-halfSide, -halfSide + cornerChamfer],
    [-halfSide + cornerChamfer, -halfSide],
    [halfSide - cornerChamfer, -halfSide],
    [halfSide, -halfSide + cornerChamfer],
    [halfSide, halfSide - cornerChamfer],
    [halfSide - cornerChamfer, halfSide],
    [-halfSide + cornerChamfer, halfSide],
    [-halfSide, halfSide - cornerChamfer],
  ];
  const outerShape = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? outerShape.moveTo(x, y) : outerShape.lineTo(x, y)));
  outerShape.closePath();
  const innerHole = new THREE.Path();
  const scaleIn = (halfSide - wallT) / halfSide;
  pts.forEach(([x, y], i) =>
    i === 0 ? innerHole.moveTo(x * scaleIn, y * scaleIn) : innerHole.lineTo(x * scaleIn, y * scaleIn)
  );
  innerHole.closePath();
  outerShape.holes.push(innerHole);

  const hullGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: BUOY_HEIGHT - 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, yellowMat);
  hull.position.y = 0.04;
  group.add(hull);

  // Heavy top angle-iron rim lip around open deck bay
  const lipGeo = new THREE.ExtrudeGeometry(outerShape, { depth: 0.08, bevelEnabled: false });
  lipGeo.rotateX(-Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, trimYellow);
  lip.position.y = BUOY_HEIGHT - 0.02;
  group.add(lip);

  // Interior recessed watertight floor & structural cross-bulkheads
  const floor = new THREE.Mesh(new THREE.BoxGeometry(sideLen - 0.48, 0.26, sideLen - 0.48), trimYellow);
  floor.position.y = 0.34;
  group.add(floor);
  for (const ang of [0, Math.PI / 2]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, sideLen - 0.54), trimYellow);
    rib.position.y = 0.72;
    rib.rotation.y = ang;
    group.add(rib);
  }

  // Normal-mapped weathered steel outer plates w/ subtle industrial stencil ("S2.7 • 100 kW")
  const decalGeo = new THREE.PlaneGeometry(sideLen - cornerChamfer * 2.05, BUOY_HEIGHT - 0.14);
  const faceDist = halfSide + 0.048;
  for (const f of [
    { pos: [0, BUOY_HEIGHT * 0.5, faceDist], rotY: 0 },
    { pos: [0, BUOY_HEIGHT * 0.5, -faceDist], rotY: Math.PI },
    { pos: [faceDist, BUOY_HEIGHT * 0.5, 0], rotY: Math.PI / 2 },
    { pos: [-faceDist, BUOY_HEIGHT * 0.5, 0], rotY: -Math.PI / 2 },
  ]) {
    const plate = new THREE.Mesh(decalGeo, decalMat);
    plate.position.set(...f.pos);
    plate.rotation.y = f.rotY;
    group.add(plate);
  }

  // 4 bolted white marine bumper/anode fender pods on each lower waterline face
  for (const zSide of [-1, 1]) {
    for (const xPos of [-1.52, 1.52]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.15), podWhite);
      pod.position.set(xPos, 0.28, zSide * (halfSide + 0.08));
      group.add(pod);
    }
  }
  for (const xSide of [-1, 1]) {
    for (const zPos of [-1.52, 1.52]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.62), podWhite);
      pod.position.set(xSide * (halfSide + 0.08), 0.28, zPos);
      group.add(pod);
    }
  }

  // Draped black mooring / safety tagline ropes on front & rear faces
  for (const zSign of [1, -1]) {
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.05, 1.58, zSign * (halfSide + 0.08)),
      new THREE.Vector3(-1.2, 0.54, zSign * (halfSide + 0.17)),
      new THREE.Vector3(0.0, 0.4, zSign * (halfSide + 0.19)),
      new THREE.Vector3(1.2, 0.54, zSign * (halfSide + 0.17)),
      new THREE.Vector3(2.05, 1.58, zSign * (halfSide + 0.08)),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 22, 0.034, 8, false), blackMat));
  }

  // Corner galvanized lifting pad-eyes WITH real U-shaped bow shackles!
  for (const [cx, cz] of [
    [-halfSide + 0.4, halfSide - 0.4],
    [halfSide - 0.4, halfSide - 0.4],
    [-halfSide + 0.4, -halfSide + 0.4],
    [halfSide - 0.4, -halfSide + 0.4],
  ]) {
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 12), hw);
    lug.position.set(cx, BUOY_HEIGHT + 0.13, cz);
    group.add(lug);
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 16), dk);
    sh.position.set(cx, BUOY_HEIGHT + 0.3, cz);
    group.add(sh);
  }

  // Yellow A-frame steel gantry truss + diagonal cross-braces holding black AIS/telemetry mast + amber marine strobe!
  const mastBase = new THREE.Vector3(-1.05, 0.85, 0.55);
  for (const [dx, dz] of [[-0.6, -0.5], [0.6, -0.5], [0, 0.6]]) {
    const lc = new THREE.LineCurve3(
      new THREE.Vector3(mastBase.x + dx, mastBase.y, mastBase.z + dz),
      new THREE.Vector3(mastBase.x, BUOY_HEIGHT + 0.72, mastBase.z)
    );
    group.add(new THREE.Mesh(new THREE.TubeGeometry(lc, 2, 0.048, 8, false), yellowMat));
  }
  const mastCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), yellowMat);
  mastCap.position.set(mastBase.x, BUOY_HEIGHT + 0.72, mastBase.z);
  group.add(mastCap);

  const blackMast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 1.48, 16), blackMat);
  blackMast.position.set(mastBase.x, BUOY_HEIGHT + 1.46, mastBase.z);
  group.add(blackMast);

  const amberStrobe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.2, 14),
    new THREE.MeshStandardMaterial({
      name: 'Mat_Amber_Strobe',
      color: 0xf59e0b,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    })
  );
  amberStrobe.position.set(mastBase.x, BUOY_HEIGHT + 2.26, mastBase.z);
  group.add(amberStrobe);

  // Small tilted marine solar panel powering onboard telemetry & navigation beacon
  const solarFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.56), hw);
  solarFrame.position.set(-1.05, BUOY_HEIGHT + 0.55, -0.78);
  solarFrame.rotation.x = 0.35;
  group.add(solarFrame);
  const solarCells = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.02, 0.48), solarMat);
  solarCells.position.set(-1.05, BUOY_HEIGHT + 0.58, -0.77);
  solarCells.rotation.x = 0.35;
  group.add(solarCells);

  // Photo 2 orange recovery pack strapped cleanly inside steel rail bars
  const pack = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.88, 0.74), orangeGear);
  pack.position.set(1.25, BUOY_HEIGHT + 0.26, -0.78);
  group.add(pack);
  for (const sx of [0.95, 1.55]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.78), blackMat);
    strap.position.set(sx, BUOY_HEIGHT + 0.26, -0.78);
    group.add(strap);
  }
  const railGuard = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.065, 0.065), yellowMat);
  railGuard.position.set(1.25, BUOY_HEIGHT + 0.8, -0.36);
  group.add(railGuard);

  // Heavy underside forged steel cruciform spider + central swivel clevis shackle
  for (const ang of [0, Math.PI / 2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, sideLen - 1.1), dk);
    beam.position.y = -0.08;
    beam.rotation.y = ang;
    group.add(beam);
  }
  const clevis = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.48, 16), dk);
  clevis.position.y = -0.24;
  group.add(clevis);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.76, 12), hw);
  pin.rotation.z = Math.PI / 2;
  pin.position.y = -0.44;
  group.add(pin);

  return group;
}

/** Exact 5.10 × 4.10 × 0.65 m concrete gravity foundation + 12-gusset steel pedestal + zinc anodes */
function buildFoundation() {
  const group = new THREE.Group();
  group.name = 'Foundation_Concrete';

  const concreteMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Concrete_Slab',
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.04,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(FOUND_L, FOUND_H, FOUND_W), concreteMat);
  slab.position.y = FOUND_H * 0.5;
  group.add(slab);

  const dk = darkSteel();
  const hw = galvSteel();
  const zn = zincMat();
  // Corner lifting D-rings
  for (const [ex, ez] of [
    [-FOUND_L * 0.44, -FOUND_W * 0.42],
    [FOUND_L * 0.44, -FOUND_W * 0.42],
    [-FOUND_L * 0.44, FOUND_W * 0.42],
    [FOUND_L * 0.44, FOUND_W * 0.42],
  ]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), dk);
    pad.position.set(ex, FOUND_H + 0.07, ez);
    group.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), hw);
    ring.position.set(ex, FOUND_H + 0.18, ez);
    group.add(ring);
  }

  // Sacrificial zinc anodes bolted onto slab rim
  for (const sx of [-1.4, 1.4]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.16), zn);
    a.position.set(sx, FOUND_H + 0.06, FOUND_W * 0.43);
    group.add(a);
  }

  // Heavy bolted circular pedestal collar + 12 thick radial gusset knees
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R + 0.4, GEN_PIPE_R + 0.54, 0.24, 32), dk);
  collar.position.y = FOUND_TOP_Y + 0.12;
  group.add(collar);
  addBoltRing(group, GEN_PIPE_R + 0.46, FOUND_TOP_Y + 0.25, 16, hw, 0.028, 0.05);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.54), dk);
    gusset.position.set(
      Math.sin(a) * (GEN_PIPE_R + 0.32),
      FOUND_TOP_Y + 0.3,
      Math.cos(a) * (GEN_PIPE_R + 0.32)
    );
    gusset.rotation.y = a;
    group.add(gusset);
  }
  return group;
}

/** Rippled natural seabed terrain (r = 11 m) WITH 22 scattered realistic marine rocks/cobbles! */
function buildNaturalSeabedPatch() {
  const group = new THREE.Group();
  group.name = 'Natural_Seabed_Patch';

  const geo = new THREE.CircleGeometry(11.0, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    const mask = Math.max(0, Math.min(1, (dist - 3.35) / 2.4));
    const ripple = (Math.sin(x * 0.65) * 0.12 + Math.cos(z * 0.78) * 0.1) * mask;
    pos.setY(i, ripple - 0.02);
  }
  geo.computeVertexNormals();
  const sandMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Natural_Seabed',
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(geo, sandMat));

  // Scattered natural seabed cobbles/rocks around the slab perimeter
  const rockMat = new THREE.MeshStandardMaterial({ name: 'Mat_Seabed_Rock', color: 0x455359, roughness: 0.95, metalness: 0.04 });
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + (i % 3) * 0.14;
    const rad = 3.55 + ((i * 7) % 10) * 0.55;
    const rx = 0.18 + ((i * 11) % 7) * 0.06;
    const ry = 0.1 + ((i * 5) % 5) * 0.04;
    const rz = 0.16 + ((i * 13) % 7) * 0.05;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
    rock.scale.set(rx, ry, rz);
    rock.position.set(Math.cos(ang) * rad, ry * 0.4 - 0.02, Math.sin(ang) * rad);
    rock.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    group.add(rock);
  }
  return group;
}

/** Photo 3 authentic chartreuse-yellow tubular steel subsea switchgear hub cage */
function buildSubseaHubCage() {
  const group = new THREE.Group();
  group.name = 'Subsea_Switchgear_Hub_Photo3';

  const frameYellow = new THREE.MeshStandardMaterial({ name: 'Mat_Hub_Chartreuse', color: 0xb7c626, roughness: 0.4, metalness: 0.46 });
  const cabinetDark = new THREE.MeshStandardMaterial({ name: 'Mat_Hub_Cabinets', color: 0x3b4832, roughness: 0.56, metalness: 0.58 });
  const cableUmb = new THREE.MeshStandardMaterial({ name: 'Mat_Hub_Umbilical', color: 0x9aa822, roughness: 0.48, metalness: 0.26 });
  const hw = galvSteel();
  const dk = darkSteel();

  const W = 4.6, D = 3.6, H = 2.08;
  const addTube = (p1, p2, r = 0.095, mat = frameYellow) => {
    const c = new THREE.LineCurve3(new THREE.Vector3(...p1), new THREE.Vector3(...p2));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 2, r, 10, false), mat));
  };

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addTube([sx * W * 0.5, 0, sz * D * 0.5], [sx * W * 0.5, H, sz * D * 0.5], 0.11);
      addTube([sx * W * 0.5, H * 0.94, sz * D * 0.5], [sx * (W * 0.5 + 1.08), 0, sz * D * 0.5], 0.105);
      addTube([sx * W * 0.5, 0.08, sz * D * 0.5], [sx * (W * 0.5 + 1.08), 0.08, sz * D * 0.5], 0.08);
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), frameYellow);
      eye.position.set(sx * W * 0.5, H + 0.13, sz * D * 0.5);
      group.add(eye);
    }
    addTube([sx * W * 0.5, H, -D * 0.5], [sx * W * 0.5, H, D * 0.5], 0.11);
    addTube([sx * W * 0.5, 0.1, -D * 0.5], [sx * W * 0.5, 0.1, D * 0.5], 0.09);
    // Diagonal side crash X-bracing
    addTube([sx * W * 0.5, 0.1, -D * 0.5], [sx * W * 0.5, H, D * 0.5], 0.055);
  }
  for (const sz of [-1, 1]) {
    addTube([-W * 0.5, H, sz * D * 0.5], [W * 0.5, H, sz * D * 0.5], 0.11);
    addTube([-W * 0.5, 0.1, sz * D * 0.5], [W * 0.5, 0.1, sz * D * 0.5], 0.09);
    addTube([-W * 0.5, H * 0.55, sz * D * 0.5], [W * 0.5, H * 0.55, sz * D * 0.5], 0.065);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.1, D - 0.1), frameYellow);
  roof.position.y = H - 0.04;
  group.add(roof);
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.25, 0.18, D + 0.25), cabinetDark);
  base.position.y = 0.09;
  group.add(base);

  // Internal switchgear cabinets & pressurized cylindrical transformer vessel
  const cab1 = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.38, 1.9), frameYellow);
  cab1.position.set(-1.12, 0.85, -0.18);
  group.add(cab1);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.4, 24), cabinetDark);
  drum.position.set(0.95, 0.88, -0.25);
  group.add(drum);
  const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.1, 24), hw);
  drumCap.position.set(0.95, 1.6, -0.25);
  group.add(drumCap);

  // 3 phase-coded wet-mate connector manifolds (red/green/blue locking rings!) + snaking umbilicals
  const phaseColors = [0xdc2626, 0x16a34a, 0x0284c7];
  [-0.5, 0.12, 0.74].forEach((mx, idx) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.54, 16), hw);
    cyl.position.set(mx, 0.92, D * 0.5 - 0.35);
    group.add(cyl);
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 12), dk);
    plug.rotation.x = Math.PI / 2;
    plug.position.set(mx, 0.82, D * 0.5 + 0.06);
    group.add(plug);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.022, 8, 16),
      new THREE.MeshStandardMaterial({ color: phaseColors[idx], roughness: 0.35, metalness: 0.4 })
    );
    ring.position.set(mx, 0.82, D * 0.5 + 0.16);
    group.add(ring);

    const umb = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mx, 0.82, D * 0.5 + 0.2),
      new THREE.Vector3(mx + 0.15, 0.28, D * 0.5 + 1.25),
      new THREE.Vector3(mx * 2.2 - 0.5, 0.09, D * 0.5 + 3.2),
      new THREE.Vector3(mx * 3.1 - 1.2, 0.09, D * 0.5 + 5.6),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(umb, 22, 0.085, 10, false), cableUmb));
  });
  return group;
}

/** High-detail copper-wound stator ring stack w/ vertical laminated steel backing bars */
function buildStator() {
  const stator = new THREE.Group();
  stator.name = 'StatorCoils';
  const copper = new THREE.MeshStandardMaterial({
    name: 'Mat_Stator_Copper',
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.88,
  });
  const ironBar = darkSteel();
  for (let i = 0; i < 7; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(GEN_PIPE_R * 0.74, 0.09, 12, 32), copper);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = FOUND_TOP_Y + 1.55 + i * 0.65;
    stator.add(coil);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.55, 0.09), ironBar);
    bar.position.set(Math.cos(a) * (GEN_PIPE_R * 0.84), FOUND_TOP_Y + 3.5, Math.sin(a) * (GEN_PIPE_R * 0.84));
    bar.rotation.y = -a;
    stator.add(bar);
  }
  return stator;
}

function buildSprings() {
  const springs = new THREE.Group();
  springs.name = 'DampingSprings';
  const red = new THREE.MeshStandardMaterial({ name: 'Mat_Damping_Springs', color: 0xc81e1e, roughness: 0.34, metalness: 0.56 });
  const hw = galvSteel();
  const topSpring = createHelixSpring(0.19, 0.76, 6, 0.036, red);
  topSpring.position.y = GEN_TOP_Y - 1.38;
  const botSpring = createHelixSpring(0.21, 0.56, 4, 0.038, red);
  botSpring.position.y = FOUND_TOP_Y + 0.22;
  const topSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 20), hw);
  topSeat.position.y = GEN_TOP_Y - 1.4;
  const botSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20), hw);
  botSeat.position.y = FOUND_TOP_Y + 0.79;
  springs.add(topSpring, botSpring, topSeat, botSeat);
  return springs;
}

function buildTranslator() {
  const translator = new THREE.Group();
  translator.name = 'Translator';
  const coreMat = new THREE.MeshStandardMaterial({ name: 'Mat_Translator_Core', color: 0x1e2832, roughness: 0.36, metalness: 0.84 });
  const magnetN = new THREE.MeshStandardMaterial({ name: 'Mat_Magnet_N', color: 0x0284c7, roughness: 0.22, metalness: 0.9 });
  const magnetS = new THREE.MeshStandardMaterial({ name: 'Mat_Magnet_S', color: 0x64748b, roughness: 0.24, metalness: 0.92 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R * 0.5, GEN_PIPE_R * 0.5, 3.1, 8), coreMat);
  core.position.y = FOUND_TOP_Y + 3.4;
  translator.add(core);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    for (let row = -1; row <= 1; row++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.145, 0.76, 0.065),
        (i + row + 4) % 2 === 0 ? magnetN : magnetS
      );
      strip.position.set(
        Math.sin(a) * (GEN_PIPE_R * 0.49),
        FOUND_TOP_Y + 3.4 + row * 0.92,
        Math.cos(a) * (GEN_PIPE_R * 0.49)
      );
      strip.rotation.y = a;
      translator.add(strip);
    }
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 5.4, 16), chromeMat());
  rod.position.y = FOUND_TOP_Y + 5.75;
  translator.add(rod);
  // Brass guide bushings
  const bTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 16), brassMat());
  bTop.position.y = FOUND_TOP_Y + 5.05;
  const bBot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 16), brassMat());
  bBot.position.y = FOUND_TOP_Y + 1.75;
  translator.add(bTop, bBot);
  return translator;
}

/** Braided steel wire tether w/ normal map + conical bend-restrictor elastomer boots */
function buildTetherUnit() {
  const group = new THREE.Group();
  group.name = 'Tether';
  const cableMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Tether_Cable',
    color: 0xffffff,
    metalness: 0.76,
    roughness: 0.34,
  });
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.0, 14), cableMat);
  cable.position.y = 0.5;
  group.add(cable);
  const bootMat = new THREE.MeshStandardMaterial({ name: 'Mat_Tether_Boot', color: 0x1e293b, roughness: 0.55, metalness: 0.25 });
  const topBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.115, 0.06, 14), bootMat);
  topBoot.position.y = 0.97;
  const botBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.16, 0.06, 14), bootMat);
  botBoot.position.y = 0.03;
  group.add(topBoot, botBoot);
  return group;
}

function buildCable() {
  const cableGroup = new THREE.Group();
  cableGroup.name = 'SubseaCable';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(GEN_PIPE_R + 0.02, FOUND_TOP_Y + 0.9, 0),
    new THREE.Vector3(1.65, FOUND_TOP_Y + 0.32, 0.25),
    new THREE.Vector3(3.1, 0.13, 0.65),
    new THREE.Vector3(4.9, 0.13, 1.25),
    new THREE.Vector3(6.8, 0.13, 1.8),
  ]);
  const umbMat = new THREE.MeshStandardMaterial({ name: 'Mat_Subsea_Cable', color: 0x9aa822, roughness: 0.46, metalness: 0.28 });
  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.115, 10, false), umbMat));
  return cableGroup;
}

function buildWaterlineDisc() {
  const geo = new THREE.CircleGeometry(6.8, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    name: 'Mat_Waterline_Disc',
    color: 0x0369a1,
    transparent: true,
    opacity: 0.24,
    roughness: 0.12,
    metalness: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'WaterlineDisc';
  return mesh;
}

function buildCompleteUnit() {
  const root = new THREE.Group();
  root.name = 'Seabased_S27_SG33_Unit';
  root.add(buildFoundation());
  root.add(buildHalfShell(-Math.PI / 2, Math.PI, creamEpoxy('Mat_SG33_Shell_Front'), 'ShellFront', false));
  root.add(buildHalfShell(Math.PI / 2, Math.PI, creamEpoxy('Mat_SG33_Shell_Rear'), 'ShellRear', true));
  root.add(buildHorizontalFlangeFins());
  root.add(buildBlackGuideFunnel());
  root.add(buildCable());

  const waterY = 20.0;
  const tether = buildTetherUnit();
  const tBot = GEN_TOP_Y + 1.05;
  const tTop = waterY - 0.85 - 0.36;
  tether.scale.set(1, tTop - tBot, 1);
  tether.position.y = tBot;
  root.add(tether);

  const buoy = buildRealPhotoBuoy();
  buoy.position.y = waterY - 0.85;
  root.add(buoy);
  return root;
}

function exportRawGlb(object) {
  return new Promise((resolve, reject) => {
    new GLTFExporter().parse(object, (res) => resolve(Buffer.from(res)), reject, { binary: true, onlyVisible: true });
  });
}

async function writeGlb(object, outPath, bindings = []) {
  let buf = await exportRawGlb(object);
  if (bindings.length > 0) buf = embedPbrTextures(buf, bindings);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return buf.byteLength;
}

async function main() {
  const dir = path.resolve('android-oceanx/app/src/main/assets/models');
  const tex = (n) => path.resolve('scripts/textures', n);
  fs.mkdirSync(dir, { recursive: true });

  const frontXray = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Front_Xray',
    color: 0x0ea5e9,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.16,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rearXray = new THREE.MeshStandardMaterial({
    name: 'Mat_Generator_Shell_Rear_Xray',
    color: 0x0ea5e9,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.22,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const jobs = [
    ['s27_buoy.glb', buildRealPhotoBuoy(), [
      { matNames: ['Mat_Buoy_Decal'], pngPath: tex('buoy_decal.png'), slot: 'baseColor' },
      { matNames: ['Mat_Buoy_Decal'], pngPath: tex('buoy_normal.png'), slot: 'normal', normalScale: 0.85 },
    ]],
    ['s27_tether.glb', buildTetherUnit(), [
      { matNames: ['Mat_Tether_Cable'], pngPath: tex('rope_steel.png'), slot: 'baseColor' },
      { matNames: ['Mat_Tether_Cable'], pngPath: tex('rope_normal.png'), slot: 'normal', normalScale: 1.0 },
    ]],
    ['s27_guide_collar.glb', buildBlackGuideFunnel(), []],
    ['s27_shell_front.glb', buildHalfShell(-Math.PI / 2, Math.PI, creamEpoxy('Mat_SG33_Shell_Front'), 'GeneratorShellFront', false), [
      { matNames: ['Mat_SG33_Shell_Front'], pngPath: tex('generator_hull.png'), slot: 'baseColor' },
    ]],
    ['s27_shell_front_xray.glb', buildHalfShell(-Math.PI / 2, Math.PI, frontXray, 'GeneratorShellFrontXray', false), []],
    ['s27_shell_rear.glb', buildHalfShell(Math.PI / 2, Math.PI, creamEpoxy('Mat_SG33_Shell_Rear'), 'GeneratorShellRear', true), [
      { matNames: ['Mat_SG33_Shell_Rear'], pngPath: tex('generator_hull.png'), slot: 'baseColor' },
    ]],
    ['s27_shell_rear_xray.glb', buildHalfShell(Math.PI / 2, Math.PI, rearXray, 'GeneratorShellRearXray', true), []],
    ['s27_fins.glb', buildHorizontalFlangeFins(), []],
    ['s27_stator.glb', buildStator(), [
      { matNames: ['Mat_Stator_Copper'], pngPath: tex('copper_wire.png'), slot: 'baseColor' },
      { matNames: ['Mat_Stator_Copper'], pngPath: tex('copper_normal.png'), slot: 'normal', normalScale: 1.1 },
    ]],
    ['s27_translator.glb', buildTranslator(), []],
    ['s27_springs.glb', buildSprings(), []],
    ['s27_foundation.glb', buildFoundation(), [
      { matNames: ['Mat_Concrete_Slab'], pngPath: tex('concrete_slab.png'), slot: 'baseColor' },
      { matNames: ['Mat_Concrete_Slab'], pngPath: tex('concrete_normal.png'), slot: 'normal', normalScale: 0.9 },
    ]],
    ['s27_seabed_patch.glb', buildNaturalSeabedPatch(), [
      { matNames: ['Mat_Natural_Seabed'], pngPath: tex('seabed_sand.png'), slot: 'baseColor' },
      { matNames: ['Mat_Natural_Seabed'], pngPath: tex('seabed_normal.png'), slot: 'normal', normalScale: 0.95 },
    ]],
    ['s27_subsea_hub.glb', buildSubseaHubCage(), []],
    ['s27_cable.glb', buildCable(), []],
    ['s27_waterline.glb', buildWaterlineDisc(), []],
    ['seabased_s27_unit.glb', buildCompleteUnit(), [
      { matNames: ['Mat_Buoy_Decal'], pngPath: tex('buoy_decal.png'), slot: 'baseColor' },
      { matNames: ['Mat_SG33_Shell_Front', 'Mat_SG33_Shell_Rear'], pngPath: tex('generator_hull.png'), slot: 'baseColor' },
      { matNames: ['Mat_Concrete_Slab'], pngPath: tex('concrete_slab.png'), slot: 'baseColor' },
      { matNames: ['Mat_Tether_Cable'], pngPath: tex('rope_steel.png'), slot: 'baseColor' },
    ]],
  ];

  let total = 0;
  for (const [name, obj, bindings] of jobs) {
    const bytes = await writeGlb(obj, path.join(dir, name), bindings);
    total += bytes;
    console.log(`  ${name.padEnd(28)} ${(bytes / 1024).toFixed(1).padStart(6)} KB`);
  }
  console.log(`TOTAL PBR normal-mapped GLBs: ${(total / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
