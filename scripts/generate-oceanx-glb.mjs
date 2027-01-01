/**
 * Generates ULTRA-REALISTIC, dimensionally exact, Android-bundled Seabased S2.7 / SG33
 * modular .glb models matched directly to the 3 real-world reference photos:
 *
 *  Photo 1 (SG33 at sea):
 *    - Off-white/cream 1.3 m Ø vertical cylindrical hull (8.3 m total height, 20 t)
 *    - 4 LARGE HORIZONTAL CIRCULAR ANNULAR FLANGE FINS expanding outer Ø to EXACT 2.3 m!
 *    - Flared matte-black top bell-mouth guide funnel + side conduit + lifting hoop
 *    - Mid-height steel hoisting pad-eye retainer ring + vertical "SG33 • S2.7" stencil
 *
 *  Photo 2 (Yellow open-top Seabased buoy at sea):
 *    - Broad 6.1 m max width × 2.0 m height (4.4 t) safety-yellow octagonal/boxy open-top float
 *    - 4 white marine bumper/anode fender pods at lower corners
 *    - Black draped mooring/safety tagline rope between lifting shackles
 *    - Interior yellow A-frame gantry holding black telemetry/AIS sensor mast + strobe
 *    - Orange marine equipment cover pack + embedded "WAVEGUARD S2.7" stencil texture
 *
 *  Photo 3 (Subsea yellow switchgear/collection hub cage on natural seabed):
 *    - Chartreuse-yellow tubular steel frame with 4 angled A-frame crash-protection legs
 *    - Internal switchgear cabinets, manifold cylinders & wet-mate cable connectors
 *    - Thick curved chartreuse-yellow subsea umbilical cables snaking along seabed
 *
 *  Foundation:
 *    - Exact 5.1 m × 4.1 m × 0.65 m poured concrete gravity slab resting flush on natural seabed (y = 0)
 *
 * Note: Unit-scale tether stretches smoothly in Android to cover exact 20–35 m water depth!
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
const BUOY_WIDTH = 6.1;
const BUOY_HEIGHT = 2.0;
const GEN_HEIGHT = 8.3;
const GEN_PIPE_R = 1.3 * 0.5; // 0.65 m -> 1.3 m main pipe diameter
const GEN_FIN_MAX_R = 2.3 * 0.5; // 1.15 m -> 2.3 m max diameter including horizontal flange fins
const FOUND_L = 5.1;
const FOUND_W = 4.1;
const FOUND_H = 0.65;
const FOUND_TOP_Y = FOUND_H; // 0.65 m
const GEN_TOP_Y = FOUND_TOP_Y + GEN_HEIGHT; // 8.95 m
const BARREL_H = GEN_HEIGHT - 0.38; // 7.92 m barrel + 0.38 m bolted flat head flange

const darkSteel = () =>
  new THREE.MeshStandardMaterial({
    name: 'Mat_Dark_Steel',
    color: 0x26323e,
    roughness: 0.42,
    metalness: 0.78,
  });

const brushedSteel = () =>
  new THREE.MeshStandardMaterial({
    name: 'Mat_Brushed_Steel',
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.85,
  });

const creamPaint = (name = 'Mat_SG33_Cream') =>
  new THREE.MeshStandardMaterial({
    name,
    color: 0xeeede5,
    roughness: 0.46,
    metalness: 0.14,
    side: THREE.DoubleSide,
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

/**
 * Pure-Node glTF 2.0 binary patcher that embeds an actual PNG texture buffer
 * into a GLB's BIN chunk and binds it as `baseColorTexture` on named materials.
 * Keeps APK 100% offline with zero external image fetches and zero canvas deps.
 */
function embedPngTextures(glbBuf, textureBindings) {
  const magic = glbBuf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic');
  const jsonLen = glbBuf.readUInt32LE(12);
  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLen;
  const json = JSON.parse(glbBuf.slice(jsonStart, jsonEnd).toString('utf8'));

  const binHeaderStart = jsonEnd;
  const origBinLen = glbBuf.readUInt32LE(binHeaderStart);
  let binBuf = glbBuf.slice(binHeaderStart + 8, binHeaderStart + 8 + origBinLen);

  // Align helper (4-byte glTF spec)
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

  for (const { matNames, pngPath } of textureBindings) {
    const pngBytes = fs.readFileSync(pngPath);
    const offset = binBuf.length;
    binBuf = pad4(Buffer.concat([binBuf, pngBytes]));

    const bvIdx = json.bufferViews.length;
    json.bufferViews.push({
      buffer: 0,
      byteOffset: offset,
      byteLength: pngBytes.length,
    });

    const imgIdx = json.images.length;
    json.images.push({
      bufferView: bvIdx,
      mimeType: 'image/png',
    });

    const texIdx = json.textures.length;
    json.textures.push({
      sampler: samplerIdx,
      source: imgIdx,
    });

    for (const mat of json.materials || []) {
      if (matNames.includes(mat.name)) {
        mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
        mat.pbrMetallicRoughness.baseColorTexture = { index: texIdx };
        // White factor so embedded texture displays true authored brightness
        mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      }
    }
  }

  json.buffers[0].byteLength = binBuf.length;

  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonRem = jsonBytes.length % 4;
  if (jsonRem !== 0) {
    jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(4 - jsonRem, 0x20)]); // space pad JSON
  }

  const totalLen = 12 + 8 + jsonBytes.length + 8 + binBuf.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0); // 'glTF'
  out.writeUInt32LE(2, 4); // version 2
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonBytes.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
  jsonBytes.copy(out, 20);
  const binChunkPos = 20 + jsonBytes.length;
  out.writeUInt32LE(binBuf.length, binChunkPos);
  out.writeUInt32LE(0x004e4942, binChunkPos + 4); // 'BIN\0'
  binBuf.copy(out, binChunkPos + 8);
  return out;
}

/** Build Photo 1 off-white cylindrical hull half-shell (`1.3 m` Ø, `8.3 m` total height) */
function buildHalfShell(thetaStart, thetaLength, mat, name, includeCap) {
  const group = new THREE.Group();
  group.name = name;

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R, GEN_PIPE_R, BARREL_H, 32, 1, true, thetaStart, thetaLength),
    mat
  );
  barrel.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(barrel);

  // Solid inner steel wall thickness
  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_PIPE_R - 0.05, GEN_PIPE_R - 0.05, BARREL_H, 32, 1, true, thetaStart, thetaLength),
    mat
  );
  inner.position.y = FOUND_TOP_Y + BARREL_H * 0.5;
  group.add(inner);

  // Subtle welded collar bands matching Photo 1 upper body seam
  for (const ry of [FOUND_TOP_Y + 0.16, FOUND_TOP_Y + 4.35, FOUND_TOP_Y + BARREL_H - 0.14]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R + 0.055, GEN_PIPE_R + 0.055, 0.18, 32, 1, false, thetaStart, thetaLength),
      mat
    );
    band.position.y = ry;
    group.add(band);
  }

  if (includeCap) {
    // Broad flat-shouldered bolted top flange head (exact Photo 1 profile!)
    const headPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R + 0.09, GEN_PIPE_R + 0.11, 0.3, 32),
      mat
    );
    headPlate.position.y = FOUND_TOP_Y + BARREL_H + 0.15;
    group.add(headPlate);

    const boltRing = new THREE.Mesh(
      new THREE.CylinderGeometry(GEN_PIPE_R * 0.65, GEN_PIPE_R * 0.72, 0.12, 24),
      darkSteel()
    );
    boltRing.position.y = GEN_TOP_Y - 0.04;
    group.add(boltRing);
  }
  return group;
}

/**
 * Photo 1 SIGNATURE DETAIL:
 * 4 LARGE HORIZONTAL CIRCULAR ANNULAR FLANGE FINS wrapping around the lower half
 * of the 1.3 m Ø SG33 generator pipe, expanding outer diameter to EXACT 2.3 m!
 * Plus mid-height hoisting retainer bar & side lifting lug brackets.
 */
function buildHorizontalFlangeFins() {
  const group = new THREE.Group();
  group.name = 'SG33_Horizontal_Fins';

  const flangeMat = creamPaint('Mat_SG33_Flange');
  const hw = brushedSteel();
  const finYs = [FOUND_TOP_Y + 0.9, FOUND_TOP_Y + 1.85, FOUND_TOP_Y + 2.8, FOUND_TOP_Y + 3.75];

  for (const fy of finYs) {
    // Solid circular flange plate: inner cylinder hole overlapped tightly around 1.3 m pipe
    const shape = new THREE.Shape();
    shape.absarc(0, 0, GEN_FIN_MAX_R - 0.025, 0, Math.PI * 2, false); // exact 2.30 m max Ø incl. bevel!
    const hole = new THREE.Path();
    hole.absarc(0, 0, GEN_PIPE_R - 0.03, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 36,
    });
    geo.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(geo, flangeMat);
    disc.position.y = fy;
    group.add(disc);
  }

  // Lower bolted mounting flange ring seating firmly onto the concrete foundation pedestal
  const baseFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(GEN_FIN_MAX_R * 0.85, GEN_FIN_MAX_R * 0.88, 0.2, 32),
    flangeMat
  );
  baseFlange.position.y = FOUND_TOP_Y + 0.1;
  group.add(baseFlange);

  // Mid-height hoisting lug brackets + curved steel lifting retainer hoop (exact Photo 1!)
  const hoop = new THREE.Mesh(
    new THREE.TorusGeometry(GEN_PIPE_R + 0.11, 0.028, 8, 32),
    hw
  );
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = FOUND_TOP_Y + 5.75;
  group.add(hoop);

  for (const side of [-1, 1]) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.24), hw);
    lug.position.set(side * (GEN_PIPE_R + 0.08), FOUND_TOP_Y + 5.75, 0);
    group.add(lug);
  }

  return group;
}

/**
 * Photo 1 TOP BLACK CONICAL BELL-MOUTH GUIDE FUNNEL + external umbilical whip conduit!
 */
function buildBlackGuideFunnel() {
  const group = new THREE.Group();
  group.name = 'Black_Guide_Funnel';

  const matteBlack = new THREE.MeshStandardMaterial({
    name: 'Mat_Funnel_Black',
    color: 0x111827,
    roughness: 0.42,
    metalness: 0.35,
  });
  const hw = darkSteel();

  // Base flange bolted flat onto top plate
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.12, 24), hw);
  base.position.y = GEN_TOP_Y + 0.06;
  group.add(base);

  // Tapered black conical guide funnel (exact Photo 1 shape!)
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.88, 28), matteBlack);
  cone.position.y = GEN_TOP_Y + 0.54;
  group.add(cone);

  // Flared upper bell-mouth collar rim
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.22, 28), matteBlack);
  flare.position.y = GEN_TOP_Y + 1.04;
  group.add(flare);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.04, 10, 28), matteBlack);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = GEN_TOP_Y + 1.14;
  group.add(lip);

  // Curved armored hydraulic/sensor whip conduit looping into side port (seen left side Photo 1!)
  const whipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, GEN_TOP_Y + 1.02, 0),
    new THREE.Vector3(-0.54, GEN_TOP_Y + 0.86, 0),
    new THREE.Vector3(-0.62, GEN_TOP_Y + 0.1, 0),
    new THREE.Vector3(-0.66, GEN_TOP_Y - 1.2, 0),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(whipCurve, 18, 0.04, 8, false), matteBlack));

  return group;
}

/**
 * Photo 2 AUTHENTIC YELLOW OPEN-TOP BUOY (`6.1 m max width × 2.0 m height`, `4.4 tonnes`)!
 * Features:
 *  - Broad flat-sided marine yellow open-top steel hull with UV-mapped decal plates
 *  - 4 white marine bumper/anode fender pods at lower corners
 *  - Black draped mooring/safety tagline rope connecting pad-eye shackles
 *  - Interior yellow A-frame gantry holding black telemetry/AIS mast + yellow strobe dome
 *  - Orange recovery/buoyancy equipment cover pack on rear rail
 */
function buildRealPhotoBuoy() {
  const group = new THREE.Group();
  group.name = 'Buoy_S27';

  // Exact 6.1 m max width across corners (slightly elongated boxy octagonal look matching Photo 2!)
  const outerR = BUOY_WIDTH * 0.5; // 3.05 m radius -> 6.1 m max width
  const wallT = 0.24;
  const sideLen = 4.86; // Corner-to-corner max width = exact 6.10 m matching spec!
  const halfSide = sideLen * 0.5;
  const cornerChamfer = 0.62;

  const yellowMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Yellow',
    color: 0xf2c524,
    roughness: 0.4,
    metalness: 0.2,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Decal',
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.18,
  });
  const trimYellow = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Trim',
    color: 0xd4a414,
    roughness: 0.48,
    metalness: 0.26,
  });
  const podWhite = new THREE.MeshStandardMaterial({
    name: 'Mat_Fender_Pod_White',
    color: 0xe5e9ee,
    roughness: 0.52,
    metalness: 0.12,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Black',
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.3,
  });
  const orangeGear = new THREE.MeshStandardMaterial({
    name: 'Mat_Buoy_Orange_Pack',
    color: 0xea580c,
    roughness: 0.72,
    metalness: 0.08,
  });

  // Build authentic chamfered square/octagonal open-top steel hull (exact 6.1 m diagonal!)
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

  // Recessed bottom watertight floor plate inside open bay
  const floorGeo = new THREE.BoxGeometry(sideLen - 0.5, 0.24, sideLen - 0.5);
  const floor = new THREE.Mesh(floorGeo, trimYellow);
  floor.position.y = 0.34;
  group.add(floor);

  // Cross-bracing bulkheads inside open bay
  for (const ang of [0, Math.PI / 2]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, sideLen - 0.55), trimYellow);
    rib.position.y = 0.72;
    rib.rotation.y = ang;
    group.add(rib);
  }

  // UV-mapped WAVEGUARD S2.7 industrial stencil decal plates on all 4 vertical outer faces!
  const decalGeo = new THREE.PlaneGeometry(sideLen - cornerChamfer * 2.1, BUOY_HEIGHT - 0.22);
  const faceDist = halfSide + 0.052;
  const faces = [
    { pos: [0, BUOY_HEIGHT * 0.52, faceDist], rotY: 0 },
    { pos: [0, BUOY_HEIGHT * 0.52, -faceDist], rotY: Math.PI },
    { pos: [faceDist, BUOY_HEIGHT * 0.52, 0], rotY: Math.PI / 2 },
    { pos: [-faceDist, BUOY_HEIGHT * 0.52, 0], rotY: -Math.PI / 2 },
  ];
  for (const f of faces) {
    const plate = new THREE.Mesh(decalGeo, decalMat);
    plate.position.set(...f.pos);
    plate.rotation.y = f.rotY;
    group.add(plate);
  }

  // Photo 2: 4 white elongated marine navigation bumper / anode fender pods along lower corners
  for (const zSide of [-1, 1]) {
    for (const xPos of [-1.45, 1.45]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 0.14), podWhite);
      pod.position.set(xPos, 0.28, zSide * (halfSide + 0.08));
      group.add(pod);
    }
  }
  for (const xSide of [-1, 1]) {
    for (const zPos of [-1.45, 1.45]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.58), podWhite);
      pod.position.set(xSide * (halfSide + 0.08), 0.28, zPos);
      group.add(pod);
    }
  }

  // Photo 2: Draped black mooring / safety tagline rope slung neatly below the WAVEGUARD logo & text
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.95, 1.55, halfSide + 0.08),
    new THREE.Vector3(-1.15, 0.56, halfSide + 0.16),
    new THREE.Vector3(0.0, 0.42, halfSide + 0.18),
    new THREE.Vector3(1.15, 0.56, halfSide + 0.16),
    new THREE.Vector3(1.95, 1.55, halfSide + 0.08),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 20, 0.032, 8, false), blackMat));

  // Corner vertical lifting pad-eye shackles
  const hw = brushedSteel();
  for (const [cx, cz] of [
    [-halfSide + 0.4, halfSide - 0.4],
    [halfSide - 0.4, halfSide - 0.4],
    [-halfSide + 0.4, -halfSide + 0.4],
    [halfSide - 0.4, -halfSide + 0.4],
  ]) {
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 10), hw);
    lug.position.set(cx, BUOY_HEIGHT + 0.1, cz);
    group.add(lug);
  }

  // Photo 2: Interior yellow A-frame gantry holding the vertical BLACK telemetry/AIS sensor mast!
  const mastBase = new THREE.Vector3(-0.95, 0.85, 0.55);
  for (const [dx, dz] of [
    [-0.55, -0.45],
    [0.55, -0.45],
    [0, 0.55],
  ]) {
    const legCurve = new THREE.LineCurve3(
      new THREE.Vector3(mastBase.x + dx, mastBase.y, mastBase.z + dz),
      new THREE.Vector3(mastBase.x, BUOY_HEIGHT + 0.65, mastBase.z)
    );
    group.add(new THREE.Mesh(new THREE.TubeGeometry(legCurve, 2, 0.045, 8, false), yellowMat));
  }
  const mastCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), yellowMat);
  mastCap.position.set(mastBase.x, BUOY_HEIGHT + 0.65, mastBase.z);
  group.add(mastCap);

  const blackMast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 1.35, 14), blackMat);
  blackMast.position.set(mastBase.x, BUOY_HEIGHT + 1.35, mastBase.z);
  group.add(blackMast);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.18, 12),
    new THREE.MeshStandardMaterial({
      name: 'Mat_Beacon_Strobe',
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  beacon.position.set(mastBase.x, BUOY_HEIGHT + 2.08, mastBase.z);
  group.add(beacon);

  // Photo 2: Orange marine recovery / equipment pack mounted inside rear rail frame
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.72), orangeGear);
  pack.position.set(1.25, BUOY_HEIGHT + 0.25, -0.75);
  group.add(pack);
  const railGuard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.06), yellowMat);
  railGuard.position.set(1.25, BUOY_HEIGHT + 0.78, -0.35);
  group.add(railGuard);

  // Underside central heavy steel clevis shackle tying cleanly to vertical tether
  const clevis = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.34, 0.48, 14), darkSteel());
  clevis.position.y = -0.2;
  group.add(clevis);

  // Verify exact outerR reference
  void outerR;
  return group;
}

/** Exact 5.1 m × 4.1 m × 0.65 m poured concrete gravity foundation resting flush at y = 0 */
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

  const hw = darkSteel();
  // 4 corner steel lifting eyes
  for (const [ex, ez] of [
    [-FOUND_L * 0.44, -FOUND_W * 0.42],
    [FOUND_L * 0.44, -FOUND_W * 0.42],
    [-FOUND_L * 0.44, FOUND_W * 0.42],
    [FOUND_L * 0.44, FOUND_W * 0.42],
  ]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), hw);
    eye.position.set(ex, FOUND_H + 0.11, ez);
    group.add(eye);
  }

  // Heavy circular mounting collar + 8 structural gusset plates holding the 20 t generator
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(GEN_PIPE_R + 0.38, GEN_PIPE_R + 0.5, 0.24, 28), hw);
  collar.position.y = FOUND_TOP_Y + 0.12;
  group.add(collar);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.52), hw);
    gusset.position.set(
      Math.sin(a) * (GEN_PIPE_R + 0.3),
      FOUND_TOP_Y + 0.3,
      Math.cos(a) * (GEN_PIPE_R + 0.3)
    );
    gusset.rotation.y = a;
    group.add(gusset);
  }

  return group;
}

/** Subtle rippled sandy/silty seabed terrain disc so foundation rests visibly on natural seabed */
function buildNaturalSeabedPatch() {
  const geo = new THREE.CircleGeometry(8.5, 48);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    // Keep flat directly beneath the 5.1×4.1 m foundation slab, gentle natural ripples outside!
    const mask = Math.max(0, Math.min(1, (dist - 3.3) / 2.2));
    const ripple = (Math.sin(x * 0.7) * 0.11 + Math.cos(z * 0.85) * 0.09) * mask;
    pos.setY(i, ripple - 0.02);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    name: 'Mat_Natural_Seabed',
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Natural_Seabed_Patch';
  return mesh;
}

/**
 * Photo 3 AUTHENTIC SUBSEA SWITCHGEAR / COLLECTION HUB CAGE (`media_1798818535147_a674b7c9.jpg`)!
 * Chartreuse-yellow tubular steel frame with angled A-frame crash-protection legs,
 * internal electrical cabinets, wet-mate connector manifolds & snaking armored subsea cables!
 */
function buildSubseaHubCage() {
  const group = new THREE.Group();
  group.name = 'Subsea_Switchgear_Hub_Photo3';

  const frameYellow = new THREE.MeshStandardMaterial({
    name: 'Mat_Hub_Chartreuse',
    color: 0xb7c626,
    roughness: 0.42,
    metalness: 0.42,
  });
  const cabinetDark = new THREE.MeshStandardMaterial({
    name: 'Mat_Hub_Cabinets',
    color: 0x3f4c36,
    roughness: 0.58,
    metalness: 0.55,
  });
  const cableGreenYellow = new THREE.MeshStandardMaterial({
    name: 'Mat_Hub_Umbilical',
    color: 0x9aa822,
    roughness: 0.48,
    metalness: 0.25,
  });

  const W = 4.6;
  const D = 3.6;
  const H = 2.05;
  const tubeR = 0.095;

  const addTube = (p1, p2, r = tubeR, mat = frameYellow) => {
    const c = new THREE.LineCurve3(new THREE.Vector3(...p1), new THREE.Vector3(...p2));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 2, r, 10, false), mat));
  };

  // Rectangular tubular corner posts & perimeter beams
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addTube([sx * W * 0.5, 0, sz * D * 0.5], [sx * W * 0.5, H, sz * D * 0.5], 0.11);
      // Photo 3 signature angled A-frame crash-protection outrigger legs!
      addTube([sx * W * 0.5, H * 0.92, sz * D * 0.5], [sx * (W * 0.5 + 1.05), 0, sz * D * 0.5], 0.105);
      addTube([sx * W * 0.5, 0.08, sz * D * 0.5], [sx * (W * 0.5 + 1.05), 0.08, sz * D * 0.5], 0.08);
      // Lifting pad-eye top cap
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), frameYellow);
      eye.position.set(sx * W * 0.5, H + 0.13, sz * D * 0.5);
      group.add(eye);
    }
    addTube([sx * W * 0.5, H, -D * 0.5], [sx * W * 0.5, H, D * 0.5], 0.11);
    addTube([sx * W * 0.5, 0.1, -D * 0.5], [sx * W * 0.5, 0.1, D * 0.5], 0.09);
  }
  for (const sz of [-1, 1]) {
    addTube([-W * 0.5, H, sz * D * 0.5], [W * 0.5, H, sz * D * 0.5], 0.11);
    addTube([-W * 0.5, 0.1, sz * D * 0.5], [W * 0.5, 0.1, sz * D * 0.5], 0.09);
    addTube([-W * 0.5, H * 0.55, sz * D * 0.5], [W * 0.5, H * 0.55, sz * D * 0.5], 0.065);
  }

  // Flat canopy steel roof grate
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.1, D - 0.1), frameYellow);
  roof.position.y = H - 0.04;
  group.add(roof);

  // Mud-mat concrete/steel floor base
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.18, D + 0.2), cabinetDark);
  base.position.y = 0.09;
  group.add(base);

  // Internal switchgear cabinet banks & wet-mate manifold cylinders
  const cab1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 1.9), frameYellow);
  cab1.position.set(-1.1, 0.85, -0.15);
  group.add(cab1);
  const cab2 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.25, 1.85), cabinetDark);
  cab2.position.set(1.05, 0.82, -0.15);
  group.add(cab2);

  for (const mx of [-0.45, 0.15, 0.75]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.52, 16), brushedSteel());
    cyl.position.set(mx, 0.92, D * 0.5 - 0.35);
    group.add(cyl);
    // Wet-mate connector plug + snaking curved yellow-green umbilical cable!
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 12), darkSteel());
    plug.rotation.x = Math.PI / 2;
    plug.position.set(mx, 0.82, D * 0.5 + 0.06);
    group.add(plug);

    const umb = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mx, 0.82, D * 0.5 + 0.18),
      new THREE.Vector3(mx + 0.15, 0.28, D * 0.5 + 1.25),
      new THREE.Vector3(mx * 2.2 - 0.5, 0.09, D * 0.5 + 3.2),
      new THREE.Vector3(mx * 3.1 - 1.2, 0.09, D * 0.5 + 5.6),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(umb, 22, 0.085, 10, false), cableGreenYellow));
  }

  return group;
}

function buildStator() {
  const stator = new THREE.Group();
  stator.name = 'StatorCoils';
  const copper = new THREE.MeshStandardMaterial({
    name: 'Mat_Stator_Copper',
    color: 0xd97706,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.2,
    roughness: 0.28,
    metalness: 0.84,
  });
  for (let i = 0; i < 7; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(GEN_PIPE_R * 0.74, 0.082, 10, 28), copper);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = FOUND_TOP_Y + 1.55 + i * 0.65;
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
    roughness: 0.34,
    metalness: 0.52,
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
    roughness: 0.38,
    metalness: 0.78,
  });
  const magnetMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Translator_Magnets',
    color: 0x06b6d4,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.55,
    roughness: 0.26,
    metalness: 0.88,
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
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 5.4, 14), brushedSteel());
  rod.position.y = FOUND_TOP_Y + 5.75;
  translator.add(rod);
  return translator;
}

/** Unit-height armored tension tether (y = 0..1) scaled cleanly for true 20–35 m water depth */
function buildTetherUnit() {
  const group = new THREE.Group();
  group.name = 'Tether';
  const cableMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Tether_Cable',
    color: 0x334155,
    metalness: 0.74,
    roughness: 0.32,
  });
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.0, 12), cableMat);
  cable.position.y = 0.5;
  group.add(cable);
  const bootMat = new THREE.MeshStandardMaterial({ name: 'Mat_Tether_Boot', color: 0x0ea5e9, roughness: 0.4, metalness: 0.35 });
  const topBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.06, 12), bootMat);
  topBoot.position.y = 0.97;
  const botBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.06, 12), bootMat);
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
  const umbMat = new THREE.MeshStandardMaterial({
    name: 'Mat_Subsea_Cable',
    color: 0x9aa822, // Photo 3 chartreuse-yellow armored subsea umbilical!
    roughness: 0.48,
    metalness: 0.28,
  });
  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.115, 10, false), umbMat));
  return cableGroup;
}

function buildWaterlineDisc() {
  const geo = new THREE.CircleGeometry(6.6, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    name: 'Mat_Waterline_Disc',
    color: 0x0284c7,
    transparent: true,
    opacity: 0.28,
    roughness: 0.14,
    metalness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'WaterlineDisc';
  return mesh;
}

/** Complete single SG33/S2.7 unit for Proposed Offshore Array (depth = 20 m default) */
function buildCompleteUnit() {
  const root = new THREE.Group();
  root.name = 'Seabased_S27_SG33_Unit';
  root.add(buildFoundation());
  root.add(buildHalfShell(-Math.PI / 2, Math.PI, creamPaint('Mat_SG33_Shell_Front'), 'ShellFront', false));
  root.add(buildHalfShell(Math.PI / 2, Math.PI, creamPaint('Mat_SG33_Shell_Rear'), 'ShellRear', true));
  root.add(buildHorizontalFlangeFins());
  root.add(buildBlackGuideFunnel());
  root.add(buildCable());

  const waterY = 20.0; // Exact minimum real-world water depth (spec: 20–35 m)
  const tBot = GEN_TOP_Y + 1.05;
  const tTop = waterY - 0.85 - 0.36;
  const tether = buildTetherUnit();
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
    const exporter = new GLTFExporter();
    exporter.parse(
      object,
      (res) => resolve(Buffer.from(res)),
      reject,
      { binary: true, onlyVisible: true }
    );
  });
}

async function writeGlb(object, outPath, textureBindings = []) {
  let buf = await exportRawGlb(object);
  if (textureBindings.length > 0) {
    buf = embedPngTextures(buf, textureBindings);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return buf.byteLength;
}

async function main() {
  const dir = path.resolve('android-oceanx/app/src/main/assets/models');
  const texDir = path.resolve('scripts/textures');
  fs.mkdirSync(dir, { recursive: true });

  const buoyTex = path.join(texDir, 'buoy_decal.png');
  const genTex = path.join(texDir, 'generator_hull.png');
  const slabTex = path.join(texDir, 'concrete_slab.png');
  const sandTex = path.join(texDir, 'seabed_sand.png');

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
    ['s27_buoy.glb', buildRealPhotoBuoy(), [{ matNames: ['Mat_Buoy_Decal'], pngPath: buoyTex }]],
    ['s27_tether.glb', buildTetherUnit(), []],
    ['s27_guide_collar.glb', buildBlackGuideFunnel(), []],
    ['s27_shell_front.glb', buildHalfShell(-Math.PI / 2, Math.PI, creamPaint('Mat_SG33_Shell_Front'), 'GeneratorShellFront', false), [{ matNames: ['Mat_SG33_Shell_Front'], pngPath: genTex }]],
    ['s27_shell_front_xray.glb', buildHalfShell(-Math.PI / 2, Math.PI, frontXray, 'GeneratorShellFrontXray', false), []],
    ['s27_shell_rear.glb', buildHalfShell(Math.PI / 2, Math.PI, creamPaint('Mat_SG33_Shell_Rear'), 'GeneratorShellRear', true), [{ matNames: ['Mat_SG33_Shell_Rear'], pngPath: genTex }]],
    ['s27_shell_rear_xray.glb', buildHalfShell(Math.PI / 2, Math.PI, rearXray, 'GeneratorShellRearXray', true), []],
    ['s27_fins.glb', buildHorizontalFlangeFins(), []],
    ['s27_stator.glb', buildStator(), []],
    ['s27_translator.glb', buildTranslator(), []],
    ['s27_springs.glb', buildSprings(), []],
    ['s27_foundation.glb', buildFoundation(), [{ matNames: ['Mat_Concrete_Slab'], pngPath: slabTex }]],
    ['s27_seabed_patch.glb', buildNaturalSeabedPatch(), [{ matNames: ['Mat_Natural_Seabed'], pngPath: sandTex }]],
    ['s27_subsea_hub.glb', buildSubseaHubCage(), []],
    ['s27_cable.glb', buildCable(), []],
    ['s27_waterline.glb', buildWaterlineDisc(), []],
    ['seabased_s27_unit.glb', buildCompleteUnit(), [
      { matNames: ['Mat_Buoy_Decal'], pngPath: buoyTex },
      { matNames: ['Mat_SG33_Shell_Front', 'Mat_SG33_Shell_Rear'], pngPath: genTex },
      { matNames: ['Mat_Concrete_Slab'], pngPath: slabTex },
    ]],
  ];

  let total = 0;
  for (const [name, obj, bindings] of jobs) {
    const bytes = await writeGlb(obj, path.join(dir, name), bindings);
    total += bytes;
    console.log(`  ${name.padEnd(28)} ${(bytes / 1024).toFixed(1).padStart(6)} KB`);
  }
  console.log(`TOTAL bundled textured GLBs: ${(total / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
