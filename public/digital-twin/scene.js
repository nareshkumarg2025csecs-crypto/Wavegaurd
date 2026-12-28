/* ============================================================================
 * WAVEGUARD DIGITAL TWIN — THREE.JS r128 3D SCENE & OCEAN SHOWROOM
 * Single shared mechanical prototype (white rectangular buoy + vertical
 * submerged induction coil generator — NO DC motor or rotating shaft).
 * Drives both the 90x50 cm Engineering Tank and the Open Ocean Showroom.
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.WaveGuardSim;
  if (!Sim) {
    console.error('[WaveGuardScene] WaveGuardSim must be loaded before scene.js');
    return;
  }

  // Internal references
  let container, canvas, renderer, scene, camera;
  let rafId = null;
  let lastFrameMs = 0;
  let isDisposed = false;
  let isWebGLReady = false;

  // Groups
  let worldRoot;
  let tankEnvGroup;
  let oceanEnvGroup;
  let gantryGroup;
  let buoyAssemblyGroup; // Moves vertically & pitches/rolls with waves
  let magnetRodGroup; // Rigidly follows buoy vertical displacement (aligned straight vertically)
  let coilHousingGroup; // Submerged stepped induction stator (spring-damped phase lag)
  let anchorGroup;
  let fieldLinesGroup;
  let signalPulseGroup;
  let marineLifeGroup;
  let shipGroup;
  let protectedZoneRing;
  let selectionRing;

  // Dynamic meshes / materials
  let tankWaterGeo, tankWaterMesh, tankWaterWire;
  let oceanWaterGeo, oceanWaterMesh, oceanFloorMesh;
  let skyMesh, sunMesh, lightRaysGroup;
  let sonarConeMat, ledStripMat, testLoadLedMat, relayArmMesh, relayLedMat;
  let buoyBodyMat, buoyPlateMat, coilOuterMat, coilInnerCopperMat, espLidMat, cableMat, shipWakeMesh;
  let tankGlassMat;
  let fieldLineMats = [];
  let cableMesh = null;
  let cableCurvePoints = [];
  let cableUpdateAccum = 0;
  let wirePathCurve = null;
  let pulseDots = [];

  // Instanced fish schools & particles
  let fishInstancedMesh = null;
  let fishData = [];
  let bubblePoints = null;
  let bubblePositions = null;
  let sprayPoints = null;
  let sprayPositions = null;
  let sprayVel = null;
  let planktonPoints = null;
  let kelpMeshes = [];

  // Raycasting for component inspection
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const inspectables = []; // Array of { mesh, componentId }
  const componentAnchors = {}; // componentId -> () => THREE.Vector3

  // Orbit Camera Rig
  const camRig = {
    theta: 0.72,
    phi: 1.12,
    radius: 13.5,
    target: new THREE.Vector3(0, -0.35, 0),
    goalTheta: 0.72,
    goalPhi: 1.12,
    goalRadius: 13.5,
    goalTarget: new THREE.Vector3(0, -0.35, 0),
    isDragging: false,
    isPanning: false,
    dragMoved: false,
    prevX: 0,
    prevY: 0,
    pinchDist: 0,
    minRadius: 3.6,
    maxRadius: 68,
    minPhi: 0.14,
    maxPhi: Math.PI - 0.18, // Allows UNDERWATER camera below y = 0!
  };

  // Camera presets (works smoothly across Engineering & Ocean Showroom)
  const CAMERA_PRESETS = {
    ISO: { theta: 0.68, phi: 1.12, radius: 13.6, target: [0.3, -0.5, 0] },
    SIDE: { theta: 0.0, phi: 1.48, radius: 12.8, target: [0.2, -0.85, 0] },
    FRONT: { theta: 1.57, phi: 1.42, radius: 12.0, target: [0, -0.5, 0] },
    TOP: { theta: 0.45, phi: 0.24, radius: 14.5, target: [0.2, -0.2, 0] },
    CABLE: { theta: 0.48, phi: 1.24, radius: 9.2, target: [2.2, -2.1, 0.7] },
    UNDERWATER: { theta: 0.55, phi: 1.88, radius: 9.6, target: [0, -1.9, 0] },
    AERIAL: { theta: 0.75, phi: 0.72, radius: 34.0, target: [2.0, 0.0, -2.0] },
    CLOSEUP: { theta: 0.62, phi: 1.18, radius: 5.8, target: [0, -0.1, 0] },
    FULL: { theta: 0.68, phi: 1.18, radius: 19.5, target: [0.5, -1.0, 0] },
    CINEMATIC: { theta: 0.8, phi: 1.04, radius: 22.0, target: [0, -0.6, 0] },
    SONAR: { theta: 0.52, phi: 1.08, radius: 6.8, target: [0, 2.3, 0] },
    IMU: { theta: 0.75, phi: 0.92, radius: 5.2, target: [0, 0.6, 0] },
    ESP32: { theta: -0.45, phi: 1.18, radius: 7.0, target: [-4.1, 1.55, 0] },
    GEN: { theta: 0.38, phi: 1.42, radius: 7.4, target: [0, -1.6, 0] },
    RESET: { theta: 0.68, phi: 1.12, radius: 13.6, target: [0.3, -0.5, 0] },
  };

  // Helper: create rounded rectangle THREE.Shape
  function createRoundedRectShape(width, height, radius) {
    const x = -width / 2;
    const y = -height / 2;
    const r = Math.min(radius, width / 2, height / 2);
    const shape = new THREE.Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + width - r, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + r);
    shape.lineTo(x + width, y + height - r);
    shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    shape.lineTo(x + r, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    return shape;
  }

  function tagInspectable(mesh, componentId) {
    mesh.userData.componentId = componentId;
    inspectables.push(mesh);
    return mesh;
  }

  // Create simple floating canvas sprite label for tank measurements (90 cm / 50 cm)
  function createTextSprite(text, colorHex, bgRgba) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgRgba || 'rgba(8, 13, 20, 0.8)';
    ctx.strokeStyle = colorHex || '#00E5FF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(6, 6, 244, 52, 12) : ctx.rect(6, 6, 244, 52);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 28px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(1.9, 0.48, 1);
    return spr;
  }

  // Create soft radial glow texture for particles / sun
  function createGlowTexture(innerRgba, outerRgba) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, innerRgba);
    g.addColorStop(1, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // -------------------------------------------------------------------------
  // BUILD EXACT WAVEGUARD PROTOTYPE MECHANICAL ASSEMBLY
  // Matches uploaded reference architecture image exactly:
  //   1. White Rectangular Floating Buoy Box ("Floating Buoy (White Box)")
  //   2. Upper Dark Circular Submerged Plate directly beneath the buoy
  //   3. Central Vertical Stainless Connecting Rod + Linear Magnet Stack
  //   4. Stepped Dark Submerged Induction Coil Housing (with copper windings)
  //   5. Lower Guide & Anchor Foot on tank floor / seabed
  //   6. External Sensor & Power Conditioning Suite (HC-SR04, MPU6050, ESP32,
  //      Rectifier, INA219, Test Load / Protection Cutoff Relay)
  // -------------------------------------------------------------------------
  function buildPrototypeAssembly() {
    // 1. FLOATING BUOY GROUP (White Rectangular Box + MPU6050 + Upper Dark Plate)
    buoyAssemblyGroup = new THREE.Group();
    worldRoot.add(buoyAssemblyGroup);

    // Main WHITE rectangular box hull (rounded bevel extrusion — NOT cylindrical!)
    const boxShape = createRoundedRectShape(2.45, 1.82, 0.24);
    const boxGeo = new THREE.ExtrudeGeometry(boxShape, {
      depth: 0.56,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    boxGeo.rotateX(Math.PI / 2); // Extrusion along Y
    boxGeo.translate(0, 0.36, 0); // Bottom near waterline y = -0.26, top at y = +0.42

    buoyBodyMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb, // Crisp matte white marine enclosure
      roughness: 0.32,
      metalness: 0.08,
      transparent: true,
      opacity: 1.0,
    });
    const buoyBoxMesh = tagInspectable(new THREE.Mesh(boxGeo, buoyBodyMat), 'BUOY');
    buoyBoxMesh.castShadow = true;
    buoyBoxMesh.receiveShadow = true;
    buoyAssemblyGroup.add(buoyBoxMesh);

    // Lid seam band around white box
    const seamShape = createRoundedRectShape(2.58, 1.95, 0.27);
    const seamGeo = new THREE.ExtrudeGeometry(seamShape, {
      depth: 0.06,
      bevelEnabled: false,
    });
    seamGeo.rotateX(Math.PI / 2);
    seamGeo.translate(0, 0.28, 0);
    const seamMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.4,
      metalness: 0.2,
    });
    buoyAssemblyGroup.add(new THREE.Mesh(seamGeo, seamMat));

    // WaveGuard blue accent stripe on front & back faces
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.3,
      metalness: 0.15,
    });
    const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.075, 0.04), stripeMat);
    frontStripe.position.set(0, 0.08, 0.96);
    buoyAssemblyGroup.add(frontStripe);
    const backStripe = frontStripe.clone();
    backStripe.position.z = -0.96;
    buoyAssemblyGroup.add(backStripe);

    // Glowing front status LED bar on white buoy
    ledStripMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.055, 0.045), ledStripMat);
    ledStrip.position.set(0, -0.02, 0.965);
    buoyAssemblyGroup.add(ledStrip);

    // Four waterproof stainless lid fasteners
    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8);
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    [[-0.98, -0.68], [0.98, -0.68], [-0.98, 0.68], [0.98, 0.68]].forEach(([bx, bz]) => {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(bx, 0.43, bz);
      buoyAssemblyGroup.add(bolt);
    });

    // Upper dark circular submerged float plate directly underneath the white rectangular box
    // (Clearly seen right under the white buoy in the uploaded reference image!)
    buoyPlateMat = new THREE.MeshStandardMaterial({
      color: 0x223041,
      roughness: 0.42,
      metalness: 0.55,
      transparent: true,
      opacity: 0.98,
    });
    const upperPlate = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.9, 0.28, 32), buoyPlateMat),
      'BUOY'
    );
    upperPlate.position.set(0, -0.4, 0);
    buoyAssemblyGroup.add(upperPlate);

    // Subtle upper white lip ring tying plate to white box
    const whiteCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.98, 0.98, 0.07, 32),
      buoyBodyMat
    );
    whiteCollar.position.set(0, -0.25, 0);
    buoyAssemblyGroup.add(whiteCollar);

    // Top cable gland & weatherproof dome cap for MPU6050
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
    );
    gland.position.set(-0.58, 0.48, 0);
    buoyAssemblyGroup.add(gland);

    // MPU6050 Motion Sensor (blue PCB module mounted visibly on top of the white buoy)
    const imuGroup = new THREE.Group();
    imuGroup.position.set(0.32, 0.45, 0.12);
    const imuPcb = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.06, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.4, metalness: 0.2 })
      ),
      'IMU'
    );
    imuGroup.add(imuPcb);
    const imuChip = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.05, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 })
      ),
      'IMU'
    );
    imuChip.position.y = 0.05;
    imuGroup.add(imuChip);
    const imuLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    imuLed.position.set(0.18, 0.045, -0.1);
    imuGroup.add(imuLed);
    buoyAssemblyGroup.add(imuGroup);

    // Compact waterproof junction gland on buoy side for umbilical cable
    const jGland = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.22, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
    );
    jGland.position.set(1.24, -0.04, 0.28);
    buoyAssemblyGroup.add(jGland);

    // 2. CENTRAL VERTICAL CONNECTING ROD + MAGNET ASSEMBLY (moves vertically with buoy!)
    magnetRodGroup = new THREE.Group();
    worldRoot.add(magnetRodGroup);

    const rodMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.9,
      roughness: 0.2,
    });
    const centralRod = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.0, 16), rodMat),
      'MAGNET'
    );
    centralRod.position.set(0, -1.65, 0);
    magnetRodGroup.add(centralRod);

    // Vertical Neodymium Magnet Stack (alternating N/S red & blue rings inside coil axis!)
    const magNorthMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x550c0c,
      metalness: 0.65,
      roughness: 0.28,
    });
    const magSouthMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x0c2455,
      metalness: 0.65,
      roughness: 0.28,
    });
    for (let i = 0; i < 6; i++) {
      const mRing = tagInspectable(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.23, 0.23, 0.14, 24),
          i % 2 === 0 ? magNorthMat : magSouthMat
        ),
        'MAGNET'
      );
      mRing.position.set(0, -1.32 - i * 0.17, 0);
      magnetRodGroup.add(mRing);
    }

    // Rod coupling collar just below upper dark plate
    const upperCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.14, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 })
    );
    upperCollar.position.set(0, -0.58, 0);
    magnetRodGroup.add(upperCollar);

    // 3. SUBMERGED INDUCTION COIL HOUSING (Matches stepped dark tapered shape in reference!)
    coilHousingGroup = new THREE.Group();
    coilHousingGroup.position.set(0, -1.65, 0);
    worldRoot.add(coilHousingGroup);

    coilOuterMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.62,
      transparent: true,
      opacity: 0.96,
    });

    // Wide upper cap flange (matching reference image)
    const coilTopFlange = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 28), coilOuterMat),
      'COIL'
    );
    coilTopFlange.position.y = 0.22;
    coilHousingGroup.add(coilTopFlange);

    // Upper stepped housing barrel
    const coilUpperBarrel = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.46, 28), coilOuterMat),
      'COIL'
    );
    coilUpperBarrel.position.y = -0.06;
    coilHousingGroup.add(coilUpperBarrel);

    // Mid flanged shoulder ring
    const coilMidRing = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.50, 0.16, 28), coilOuterMat),
      'COIL'
    );
    coilMidRing.position.y = -0.34;
    coilHousingGroup.add(coilMidRing);

    // Lower tapered sleeve (distinctive shape from reference photo!)
    const coilLowerSleeve = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.68, 24), coilOuterMat),
      'COIL'
    );
    coilLowerSleeve.position.y = -0.74;
    coilHousingGroup.add(coilLowerSleeve);

    // Copper Induction Coil Windings INSIDE the housing (glows in X-RAY / ELECTROMAGNETIC!)
    coilInnerCopperMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.24,
    });
    for (let i = 0; i < 8; i++) {
      const winding = tagInspectable(
        new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.042, 10, 28), coilInnerCopperMat),
        'COIL'
      );
      winding.rotation.x = Math.PI / 2;
      winding.position.y = 0.08 - i * 0.095;
      coilHousingGroup.add(winding);
    }

    // Coil side waterproof cable port
    const coilPort = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.5, roughness: 0.3 })
    );
    coilPort.rotation.z = Math.PI / 2;
    coilPort.position.set(0.46, -0.1, 0);
    coilHousingGroup.add(coilPort);

    // Subtle Electromagnetic Flux Field Lines (8 toroidal loops around coil)
    fieldLinesGroup = new THREE.Group();
    fieldLinesGroup.visible = false; // Enabled in X-RAY, ELECTROMAGNETIC, INSPECTION
    fieldLineMats = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x00e5ff : 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      fieldLineMats.push(mat);
      const fluxLoop = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.018, 8, 32), mat);
      fluxLoop.rotation.y = angle;
      fluxLoop.position.set(Math.cos(angle) * 0.42, -0.18, Math.sin(angle) * 0.42);
      fieldLinesGroup.add(fluxLoop);
    }
    coilHousingGroup.add(fieldLinesGroup);

    // 4. LOWER GUIDE & ANCHOR BASE (seated at tank floor y = -3.8)
    anchorGroup = new THREE.Group();
    anchorGroup.position.set(0, -3.72, 0);
    worldRoot.add(anchorGroup);

    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.38,
    });
    const anchorDisc = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.22, 24), anchorMat),
      'ANCHOR'
    );
    anchorGroup.add(anchorDisc);

    // Central rubber damper bushing
    const damperRing = tagInspectable(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.06, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      ),
      'ANCHOR'
    );
    damperRing.rotation.x = Math.PI / 2;
    damperRing.position.y = 0.14;
    anchorGroup.add(damperRing);

    // Thin stainless alignment tether between coil bottom & anchor base (ensures visual continuity)
    const guideWire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 })
    );
    guideWire.position.y = 0.8;
    anchorGroup.add(guideWire);

    // Umbilical seabed anchor terminal offset to the right
    const cableAnchor = tagInspectable(
      new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.24, 16), anchorMat),
      'ANCHOR'
    );
    cableAnchor.position.set(3.2, 0.0, 0.65);
    anchorGroup.add(cableAnchor);

    // 5. ENGINEERING GANTRY: ULTRASONIC SENSOR + ESP32 ENCLOSURE + RECTIFIER + INA219 + TEST LOAD
    gantryGroup = new THREE.Group();
    worldRoot.add(gantryGroup);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.28 });
    // Left vertical mast post (mounts ESP32 electronics box + supports ultrasonic arm)
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.45, 0.16), frameMat);
    leftPost.position.set(-4.35, -0.58, 0);
    gantryGroup.add(leftPost);

    // Horizontal boom extending over tank center for HC-SR04 Ultrasonic Sensor
    const topBoom = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.12, 0.14), frameMat);
    topBoom.position.set(-2.05, 2.58, 0);
    gantryGroup.add(topBoom);

    // HC-SR04 Ultrasonic Sensor (dual silver cylindrical transducers pointing down!)
    const sonarGroup = new THREE.Group();
    sonarGroup.position.set(0, 2.42, 0);
    const sonarPcb = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.12, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.25 })
      ),
      'SONAR'
    );
    sonarGroup.add(sonarPcb);
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });
    [-0.24, 0.24].forEach((dx) => {
      const drum = tagInspectable(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 20), drumMat), 'SONAR');
      drum.position.set(dx, -0.14, 0);
      sonarGroup.add(drum);
    });
    gantryGroup.add(sonarGroup);

    // Pulsing Ultrasonic Cone
    sonarConeMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sonarCone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.25, 24, 1, true), sonarConeMat);
    sonarCone.position.set(0, 1.16, 0);
    gantryGroup.add(sonarCone);

    // ESP32 Electronics Enclosure mounted on left gantry rail
    const espGroup = new THREE.Group();
    espGroup.position.set(-4.35, 1.55, 0.52);
    const espBoxBack = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.18, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.3 })
      ),
      'ESP32'
    );
    espGroup.add(espBoxBack);

    // Translucent front cover so ESP32 PCB is visible inside
    espLidMat = new THREE.MeshPhongMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.35,
      shininess: 90,
    });
    const espLid = tagInspectable(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.12, 0.05), espLidMat), 'ESP32');
    espLid.position.z = 0.22;
    espGroup.add(espLid);

    // Inner ESP32 board
    const espPcb = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.85, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.4 })
      ),
      'ESP32'
    );
    espPcb.position.z = 0.06;
    espGroup.add(espPcb);
    const rfShield = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.34, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9, roughness: 0.2 })
    );
    rfShield.position.set(0, 0.14, 0.1);
    espGroup.add(rfShield);
    const wifiAnt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    wifiAnt.position.set(0.36, 0.78, 0);
    espGroup.add(wifiAnt);
    gantryGroup.add(espGroup);

    // Power Conditioning Shelf: Rectifier Bridge -> INA219 Sensor -> Test Load / Relay
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.2), frameMat);
    shelf.position.set(-4.35, 0.4, 0.85);
    gantryGroup.add(shelf);

    // Rectifier Bridge Module (Red-accented diode bridge housing)
    const rectifierMesh = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.26, 0.48),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x3b0707, roughness: 0.38, metalness: 0.35 })
      ),
      'RECTIFIER'
    );
    rectifierMesh.position.set(-4.35, 0.58, 0.2);
    gantryGroup.add(rectifierMesh);

    // INA219 Voltage & Current Sensor (Blue/emerald PCB)
    const inaMesh = tagInspectable(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.26, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x047857, emissive: 0x022c22, roughness: 0.35, metalness: 0.3 })
      ),
      'INA219'
    );
    inaMesh.position.set(-4.35, 0.58, 0.86);
    gantryGroup.add(inaMesh);

    // Test Load & Protection Cutoff Relay indicator
    const loadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.26, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.4, metalness: 0.3 })
    );
    loadMesh.position.set(-4.35, 0.58, 1.52);
    gantryGroup.add(loadMesh);
    testLoadLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const loadLed = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), testLoadLedMat);
    loadLed.position.set(-4.15, 0.72, 1.52);
    gantryGroup.add(loadLed);

    // Subtle visual cutoff relay arm
    relayArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.2 })
    );
    relayArmMesh.position.set(-4.15, 0.58, 1.18);
    gantryGroup.add(relayArmMesh);
    relayLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

    // AC -> DC Signal Wire & animated pulse dots
    wirePathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, 0.4, 0.1),
      new THREE.Vector3(-2.6, 0.9, 0.2),
      new THREE.Vector3(-4.35, 0.65, 0.2),
      new THREE.Vector3(-4.35, 0.65, 0.86),
      new THREE.Vector3(-4.35, 0.65, 1.52),
    ]);
    const signalWire = new THREE.Mesh(
      new THREE.TubeGeometry(wirePathCurve, 28, 0.032, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    gantryGroup.add(signalWire);

    signalPulseGroup = new THREE.Group();
    pulseDots = [];
    for (let i = 0; i < 6; i++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 10),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf59e0b : 0x10b981 })
      );
      pulseDots.push({ mesh: dot, t: i / 6 });
      signalPulseGroup.add(dot);
    }
    gantryGroup.add(signalPulseGroup);

    // Register dynamic 3D world anchor points for callout pins & inspector focus
    componentAnchors.BUOY = () => new THREE.Vector3(0, buoyAssemblyGroup.position.y + 0.45, 0);
    componentAnchors.SONAR = () => new THREE.Vector3(0, 2.55, 0);
    componentAnchors.IMU = () => new THREE.Vector3(0.32, buoyAssemblyGroup.position.y + 0.62, 0.12);
    componentAnchors.ESP32 = () => new THREE.Vector3(-4.35, 1.75, 0.52);
    componentAnchors.COIL = () => new THREE.Vector3(0, coilHousingGroup.position.y - 0.15, 0.45);
    componentAnchors.MAGNET = () => new THREE.Vector3(0, magnetRodGroup.position.y - 1.5, 0);
    componentAnchors.RECTIFIER = () => new THREE.Vector3(-4.35, 0.72, 0.2);
    componentAnchors.INA219 = () => new THREE.Vector3(-4.35, 0.72, 0.86);
    componentAnchors.CABLE = () => new THREE.Vector3(2.2, -1.9, 0.52);
    componentAnchors.ANCHOR = () => new THREE.Vector3(0, -3.55, 0);

    // Highlight ring for selected inspected component
    selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.045, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.9 })
    );
    selectionRing.rotation.x = Math.PI / 2;
    selectionRing.visible = false;
    worldRoot.add(selectionRing);

    // Umbilical Cable Material (dynamically updated color based on load/stress)
    cableMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00556e,
      emissiveIntensity: 0.75,
      metalness: 0.42,
      roughness: 0.3,
    });
    for (let i = 0; i < 4; i++) cableCurvePoints.push(new THREE.Vector3());
  }

  // -------------------------------------------------------------------------
  // BUILD 90 x 50 cm ENGINEERING TANK ENVIRONMENT
  // -------------------------------------------------------------------------
  function buildTankEnvironment() {
    tankEnvGroup = new THREE.Group();
    worldRoot.add(tankEnvGroup);

    const tankL = 9.0; // 90 cm
    const tankH = 5.0; // 50 cm (floor y = -3.8, top rim y = +1.2)
    const tankW = 5.2; // 52 cm

    // Floor Grid under tank
    const floorGrid = new THREE.GridHelper(22, 22, 0x0ea5e9, 0x0f253a);
    floorGrid.position.y = -3.82;
    tankEnvGroup.add(floorGrid);

    // Translucent Acrylic Tank Walls
    tankGlassMat = new THREE.MeshPhongMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.09,
      shininess: 110,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tankBoxGeo = new THREE.BoxGeometry(tankL, tankH, tankW);
    const tankBox = new THREE.Mesh(tankBoxGeo, tankGlassMat);
    tankBox.position.y = -1.3;
    tankEnvGroup.add(tankBox);

    // Acrylic Tank Edge Wireframe Trim
    const edges = new THREE.EdgesGeometry(tankBoxGeo);
    const tankEdges = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 })
    );
    tankEdges.position.y = -1.3;
    tankEnvGroup.add(tankEdges);

    // Tank Floor Base Plate
    const tankBase = new THREE.Mesh(
      new THREE.BoxGeometry(tankL + 0.16, 0.12, tankW + 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.5 })
    );
    tankBase.position.y = -3.86;
    tankEnvGroup.add(tankBase);

    // Scale Dimension Labels matching reference diagram (90 cm Length, 50 cm Height)
    const lblLength = createTextSprite('90 cm (Length)', '#00E5FF', 'rgba(5, 8, 13, 0.78)');
    lblLength.position.set(0, -4.35, tankW / 2 + 0.5);
    tankEnvGroup.add(lblLength);

    const lblHeight = createTextSprite('50 cm (Height)', '#38BDF8', 'rgba(5, 8, 13, 0.78)');
    lblHeight.position.set(tankL / 2 + 1.2, -1.3, tankW / 2 + 0.25);
    tankEnvGroup.add(lblHeight);

    // Animated Tank Water Surface Mesh (strictly bounded inside 90 x 52 tank!)
    tankWaterGeo = new THREE.PlaneGeometry(tankL - 0.12, tankW - 0.12, 34, 20);
    tankWaterGeo.rotateX(-Math.PI / 2);
    const tankWaterMat = new THREE.MeshPhongMaterial({
      color: 0x0891b2,
      emissive: 0x042f42,
      shininess: 95,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    });
    tankWaterMesh = new THREE.Mesh(tankWaterGeo, tankWaterMat);
    tankEnvGroup.add(tankWaterMesh);

    tankWaterWire = new THREE.Mesh(
      tankWaterGeo,
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.2 })
    );
    tankEnvGroup.add(tankWaterWire);

    // Subtle side water fill tint inside tank below surface
    const sideTintMat = new THREE.MeshBasicMaterial({
      color: 0x0369a1,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waterBlock = new THREE.Mesh(new THREE.BoxGeometry(tankL - 0.14, 3.7, tankW - 0.14), sideTintMat);
    waterBlock.position.y = -1.9;
    tankEnvGroup.add(waterBlock);
  }

  // -------------------------------------------------------------------------
  // BUILD IMMERSIVE 3D OCEAN SHOWROOM (Sky, Sun, Waves, Ocean Floor, Light Rays,
  // Protected Operating Zone, Marine Life Fish Schools, Particles, Moving Ship)
  // -------------------------------------------------------------------------
  function buildOceanEnvironment() {
    oceanEnvGroup = new THREE.Group();
    oceanEnvGroup.visible = false;
    worldRoot.add(oceanEnvGroup);

    // Sky Gradient Dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const sg = sctx.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0.0, '#072244');
    sg.addColorStop(0.32, '#0c4a7d');
    sg.addColorStop(0.49, '#38bdf8');
    sg.addColorStop(0.51, '#08334d'); // Underwater horizon blend
    sg.addColorStop(0.75, '#031d30');
    sg.addColorStop(1.0, '#010a14');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 20),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    oceanEnvGroup.add(skyMesh);

    // Sun Glow Disc
    const sunTex = createGlowTexture('rgba(255,250,220,1)', 'rgba(255,200,100,0)');
    sunMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false }));
    sunMesh.position.set(34, 28, -58);
    sunMesh.scale.set(22, 22, 1);
    oceanEnvGroup.add(sunMesh);

    // High-resolution Gerstner/Trochoidal Animated Ocean Surface with physical color grading
    oceanWaterGeo = new THREE.PlaneGeometry(118, 118, 84, 84);
    oceanWaterGeo.rotateX(-Math.PI / 2);
    const vertCount = oceanWaterGeo.attributes.position.count;
    const colors = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      colors[i * 3] = 0.02;
      colors[i * 3 + 1] = 0.28;
      colors[i * 3 + 2] = 0.44;
    }
    oceanWaterGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const oceanWaterMat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      shininess: 145,
      specular: 0xe0f7ff,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    oceanWaterMesh = new THREE.Mesh(oceanWaterGeo, oceanWaterMat);
    oceanEnvGroup.add(oceanWaterMesh);

    // Dynamic breaking-crest Sea Spray / Whitecap Mist particle system (360 GPU sprites)
    const sprayCount = 360;
    const spGeo = new THREE.BufferGeometry();
    sprayPositions = new Float32Array(sprayCount * 3);
    sprayVel = new Float32Array(sprayCount);
    for (let i = 0; i < sprayCount; i++) {
      sprayPositions[i * 3] = (Math.random() - 0.5) * 44;
      sprayPositions[i * 3 + 1] = -20; // hidden until crest triggers spray
      sprayPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      sprayVel[i] = 0;
    }
    spGeo.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
    const spMat = new THREE.PointsMaterial({
      map: createGlowTexture('rgba(240,252,255,0.92)', 'rgba(186,230,253,0)'),
      size: 0.72,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    sprayPoints = new THREE.Points(spGeo, spMat);
    oceanEnvGroup.add(sprayPoints);

    // Ocean Floor Terrain far below
    const floorGeo = new THREE.PlaneGeometry(110, 110, 32, 32);
    floorGeo.rotateX(-Math.PI / 2);
    const fPos = floorGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fz = fPos.getZ(i);
      const mound = Math.sin(fx * 0.14) * Math.cos(fz * 0.14) * 0.75;
      fPos.setY(i, -11.0 + mound);
    }
    floorGeo.computeVertexNormals();
    oceanFloorMesh = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({ color: 0x0b2536, roughness: 0.92, metalness: 0.05 })
    );
    oceanEnvGroup.add(oceanFloorMesh);

    // Subtle Protected Operating Zone Ring floating at surface
    const zoneRadius = Sim.DIMENSIONS.protectedZoneRadiusUnits;
    protectedZoneRing = new THREE.Mesh(
      new THREE.RingGeometry(zoneRadius - 0.18, zoneRadius + 0.18, 64),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    protectedZoneRing.rotation.x = -Math.PI / 2;
    protectedZoneRing.position.y = 0.08;
    oceanEnvGroup.add(protectedZoneRing);

    // Volumetric Underwater Light Rays (sunbeams penetrating the surface!)
    lightRaysGroup = new THREE.Group();
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 9; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6 + (i % 3) * 1.1, 13.5, 16, 1, true), rayMat);
      const ang = (i / 9) * Math.PI * 2;
      const dist = 4 + (i % 3) * 5.5;
      cone.position.set(Math.cos(ang) * dist, -6.2, Math.sin(ang) * dist);
      cone.rotation.z = -0.18;
      cone.rotation.x = 0.08;
      lightRaysGroup.add(cone);
    }
    oceanEnvGroup.add(lightRaysGroup);

    // Marine Life Group (Fish Schools + Distant Kelp + Glowing Coral)
    marineLifeGroup = new THREE.Group();
    oceanEnvGroup.add(marineLifeGroup);
    buildFishSchools();
    buildDistantKelp();
    buildCoralReef();

    // Scenic Distant Island with Glowing Lighthouse + Aurora Horizon
    buildLighthouseIsland();
    buildAuroraSky();

    // Marine Vessel (Research Ship)
    buildMarineShip();
  }

  let lighthouseBeamMesh = null;
  let auroraMesh = null;

  function buildLighthouseIsland() {
    const islandGroup = new THREE.Group();
    islandGroup.name = 'Scenic_Island';
    islandGroup.position.set(16, -0.4, -38);

    // Sculpted solid coastal island mesh (smooth organic hill rising naturally from below waterline!)
    const islGeo = new THREE.PlaneGeometry(42, 26, 28, 18);
    islGeo.rotateX(-Math.PI / 2);
    const ip = islGeo.attributes.position;
    const iColors = new Float32Array(ip.count * 3);
    for (let i = 0; i < ip.count; i++) {
      const ix = ip.getX(i);
      const iz = ip.getZ(i);
      // Main peak around (1.5, 0) + smaller secondary ridge around (-10, 2)
      const d1 = Math.hypot((ix - 1.5) * 0.85, iz * 1.15);
      const d2 = Math.hypot((ix + 10.5) * 0.95, (iz - 2.0) * 1.1);
      const h1 = Math.max(0, 7.6 * Math.exp(-(d1 * d1) / 56));
      const h2 = Math.max(0, 4.4 * Math.exp(-(d2 * d2) / 28));
      const ridge = (Math.sin(ix * 0.45) * Math.cos(iz * 0.55) * 0.45) * Math.min(1, (h1 + h2) / 3);
      const y = -1.6 + Math.max(h1, h2 * 0.96) + ridge;
      ip.setY(i, y);

      // Blend sandy shore -> slate cliff -> lush emerald summit (no floating cap!)
      if (y < 0.75) {
        iColors[i * 3] = 0.58; iColors[i * 3 + 1] = 0.52; iColors[i * 3 + 2] = 0.42; // Wet sand/shore
      } else if (y < 3.1) {
        iColors[i * 3] = 0.16; iColors[i * 3 + 1] = 0.22; iColors[i * 3 + 2] = 0.29; // Dark rocky cliff
      } else {
        iColors[i * 3] = 0.08; iColors[i * 3 + 1] = 0.38; iColors[i * 3 + 2] = 0.26; // Lush mossy hilltop
      }
    }
    islGeo.setAttribute('color', new THREE.BufferAttribute(iColors, 3));
    islGeo.computeVertexNormals();
    const islandTerrain = new THREE.Mesh(
      islGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide })
    );
    islandGroup.add(islandTerrain);

    // Helper returning exact island terrain height at local (ix, iz) so lighthouse & trees sit firmly planted!
    const getIslY = (ix, iz) => {
      const d1 = Math.hypot((ix - 1.5) * 0.85, iz * 1.15);
      const d2 = Math.hypot((ix + 10.5) * 0.95, (iz - 2.0) * 1.1);
      const h1 = Math.max(0, 7.6 * Math.exp(-(d1 * d1) / 56));
      const h2 = Math.max(0, 4.4 * Math.exp(-(d2 * d2) / 28));
      return -1.6 + Math.max(h1, h2 * 0.96);
    };

    // White & red striped coastal lighthouse tower seated firmly inside the summit!
    const lh = new THREE.Group();
    lh.position.set(1.8, getIslY(1.8, 0.0) - 0.6, 0.0);
    const towerW = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.98, 5.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })
    );
    towerW.position.y = 2.7;
    lh.add(towerW);
    const stripeR = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.82, 1.25, 12),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    stripeR.position.y = 2.6;
    lh.add(stripeR);
    const lanternCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    lanternCap.position.y = 6.05;
    lh.add(lanternCap);
    const beaconBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    beaconBulb.position.y = 5.45;
    lh.add(beaconBulb);

    // Rotating volumetric amber beacon light beam!
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.ConeGeometry(3.2, 19, 16, 1, true);
    beamGeo.rotateZ(Math.PI / 2);
    beamGeo.translate(9.5, 0, 0);
    lighthouseBeamMesh = new THREE.Mesh(beamGeo, beamMat);
    lighthouseBeamMesh.position.y = 5.45;
    lh.add(lighthouseBeamMesh);
    islandGroup.add(lh);

    // Coastal pine/palm trees planted squarely onto terrain height!
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.8 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    [[-2.2, 1.2], [-0.4, -1.8], [4.8, 1.1], [6.2, -1.2], [-9.2, 2.2], [-11.5, 1.4]].forEach(([tx, tz]) => {
      const ty = getIslY(tx, tz) - 0.35;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 6), trunkMat);
      tr.position.set(tx, ty + 0.5, tz);
      islandGroup.add(tr);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.3, 7), treeMat);
      crown.position.set(tx, ty + 2.0, tz);
      islandGroup.add(crown);
    });

    oceanEnvGroup.add(islandGroup);
  }

  function buildAuroraSky() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0.0, 'rgba(0,229,255,0)');
    g.addColorStop(0.28, 'rgba(45,212,191,0.38)');
    g.addColorStop(0.55, 'rgba(56,189,248,0.42)');
    g.addColorStop(0.78, 'rgba(167,139,250,0.28)');
    g.addColorStop(1.0, 'rgba(0,229,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 64);

    const aMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    auroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(86, 16), aMat);
    auroraMesh.position.set(-8, 22, -52);
    auroraMesh.rotation.z = -0.06;
    oceanEnvGroup.add(auroraMesh);
  }

  function buildCoralReef() {
    const coralColors = [0xf472b6, 0xa78bfa, 0x2dd4bf, 0xfb923c];
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 7.5 + Math.random() * 14;
      const mat = new THREE.MeshStandardMaterial({
        color: coralColors[i % coralColors.length],
        emissive: coralColors[i % coralColors.length],
        emissiveIntensity: 0.22,
        roughness: 0.72,
      });
      const cluster = new THREE.Group();
      cluster.position.set(Math.cos(ang) * dist, -10.7, Math.sin(ang) * dist);
      for (let b = 0; b < 3; b++) {
        const h = 0.7 + Math.random() * 1.1;
        const branch = new THREE.Mesh(new THREE.ConeGeometry(0.28 + Math.random() * 0.16, h, 6), mat);
        branch.position.set((b - 1) * 0.28, h / 2, (Math.random() - 0.5) * 0.3);
        branch.rotation.z = (b - 1) * 0.22;
        cluster.add(branch);
      }
      marineLifeGroup.add(cluster);
    }
  }

  function buildFishSchools() {
    // Stylized low-poly reef & bioluminescent fish schools (96 fish, 4 species!)
    const fishGeo = new THREE.ConeGeometry(0.12, 0.48, 5);
    fishGeo.rotateX(Math.PI / 2); // Point forward along +Z
    const fishMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.42,
    });
    const FISH_COUNT = 96;
    fishInstancedMesh = new THREE.InstancedMesh(fishGeo, fishMat, FISH_COUNT);
    fishData = [];
    const color = new THREE.Color();

    for (let i = 0; i < FISH_COUNT; i++) {
      const school = i % 4;
      const orbitRadius = 4.6 + school * 2.5 + Math.random() * 2.2; // Strictly outside buoy/coil radius!
      const baseDepth = -1.4 - school * 1.35 + (Math.random() - 0.5) * 0.75;
      const speed = 0.32 + Math.random() * 0.24;
      const angle = Math.random() * Math.PI * 2;
      const dir = school % 2 === 1 ? -1 : 1;
      const scale = 0.78 + Math.random() * 0.62;
      fishData.push({ orbitRadius, baseDepth, speed, angle, dir, scale, bobOffset: Math.random() * Math.PI * 2 });

      if (school === 0) color.setHex(0x00e5ff); // Electric cyan (Theme 1)
      else if (school === 1) color.setHex(0xf97316); // Tropical clownfish orange (Theme 2)
      else if (school === 2) color.setHex(0x2dd4bf); // Seafoam teal (Theme 3)
      else color.setHex(0x60a5fa); // Horizon royal blue (Theme 4)
      fishInstancedMesh.setColorAt(i, color);
    }
    if (fishInstancedMesh.instanceColor) fishInstancedMesh.instanceColor.needsUpdate = true;
    marineLifeGroup.add(fishInstancedMesh);
  }

  function buildDistantKelp() {
    kelpMeshes = [];
    const kelpMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.2;
      const dist = 12 + Math.random() * 14;
      const h = 2.4 + Math.random() * 2.8;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.06), kelpMat);
      blade.position.set(Math.cos(ang) * dist, -10.8 + h / 2, Math.sin(ang) * dist);
      blade.rotation.y = Math.random() * Math.PI;
      blade.userData = { baseX: blade.position.x, phase: Math.random() * Math.PI * 2 };
      marineLifeGroup.add(blade);
      kelpMeshes.push(blade);
    }
  }

  function buildMarineShip() {
    shipGroup = new THREE.Group();

    // Lower hull (realistic research vessel scale relative to buoy!)
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.35, 8.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 })
    );
    hull.position.y = 0.55;
    shipGroup.add(hull);

    // Red lower waterline band
    const keel = new THREE.Mesh(
      new THREE.BoxGeometry(2.68, 0.45, 8.3),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6, metalness: 0.25 })
    );
    keel.position.y = -0.15;
    shipGroup.add(keel);

    // Tapered Bow nose
    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(1.85, 2.8, 4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 })
    );
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.45, 5.4);
    shipGroup.add(bow);

    // White Deck Superstructure
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.3, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.1 })
    );
    cabin.position.set(0, 1.85, 0.4);
    shipGroup.add(cabin);

    // Upper Bridge with glowing cyan windows
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.9, 1.7),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
    );
    bridge.position.set(0, 2.9, 1.0);
    shipGroup.add(bridge);
    const windows = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.32, 0.95),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    windows.position.set(0, 2.98, 1.42);
    shipGroup.add(windows);

    // Radar mast & navigation beacon
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 1.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 })
    );
    mast.position.set(0, 4.2, 0.9);
    shipGroup.add(mast);
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    navLight.position.set(0, 5.15, 0.9);
    shipGroup.add(navLight);

    // Wake foam trail behind stern
    shipWakeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 9.5),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shipWakeMesh.rotation.x = -Math.PI / 2;
    shipWakeMesh.position.set(0, 0.05, -8.8);
    shipGroup.add(shipWakeMesh);

    oceanEnvGroup.add(shipGroup);
  }

  // Rising bubbles & floating underwater dust particles (shared cleanly!)
  function buildUnderwaterParticles() {
    const glowTex = createGlowTexture('rgba(200,245,255,0.9)', 'rgba(56,189,248,0)');

    // Rising bubbles near submerged induction generator & anchor (as seen in reference image!)
    const bubbleCount = 64;
    bubblePositions = new Float32Array(bubbleCount * 3);
    for (let i = 0; i < bubbleCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.15 + Math.random() * 1.15;
      bubblePositions[i * 3] = Math.cos(ang) * r;
      bubblePositions[i * 3 + 1] = -3.7 + Math.random() * 3.5;
      bubblePositions[i * 3 + 2] = Math.sin(ang) * r;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
    bubblePoints = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        size: 0.16,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    worldRoot.add(bubblePoints);

    // Subtle ocean plankton / marine snow particles
    const pCount = 160;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 42;
      pPos[i * 3 + 1] = -0.5 - Math.random() * 9.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 42;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    planktonPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xbae6fd,
        size: 0.14,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })
    );
    oceanEnvGroup.add(planktonPoints);
  }

  // Dynamic umbilical power cable geometry update (disposes previous geometry to avoid leaks!)
  function updateUmbilicalCable(timeSec, force) {
    cableUpdateAccum += 1;
    if (!force && cableUpdateAccum % 2 !== 0) return;

    const coilExit = new THREE.Vector3(0.55, -0.1, 0).applyMatrix4(coilHousingGroup.matrixWorld);
    const buoyJunction = new THREE.Vector3(1.24, -0.08, 0.28).applyMatrix4(buoyAssemblyGroup.matrixWorld);
    const anchorTerm = new THREE.Vector3(3.2, -3.6, 0.65);

    const tension = Sim.state.physics.cableTensionN;
    const isFault = Sim.state.faults.cableFault;
    const sagScale = isFault ? 1.65 : Math.max(0.25, 1.0 - (tension - 8.0) / 28.0); // Fault sags sharply!

    cableCurvePoints[0].copy(coilExit);
    cableCurvePoints[1].set(
      (coilExit.x + anchorTerm.x) * 0.42,
      coilExit.y - 1.1 * sagScale + Math.sin(timeSec * 1.8) * 0.08,
      coilExit.z + 0.35 + Math.cos(timeSec * 1.4) * 0.06
    );
    cableCurvePoints[2].set(
      anchorTerm.x - 0.95,
      anchorTerm.y + 0.85 * sagScale,
      anchorTerm.z - 0.18
    );
    cableCurvePoints[3].copy(anchorTerm);

    // Also include buoy junction spur nicely using coilExit -> anchor curve
    const curve = new THREE.CatmullRomCurve3([buoyJunction, cableCurvePoints[0], cableCurvePoints[1], cableCurvePoints[2], cableCurvePoints[3]]);
    const nextGeo = new THREE.TubeGeometry(curve, 26, 0.065, 8, false);
    if (!cableMesh) {
      cableMesh = tagInspectable(new THREE.Mesh(nextGeo, cableMat), 'CABLE');
      worldRoot.add(cableMesh);
    } else {
      cableMesh.geometry.dispose();
      cableMesh.geometry = nextGeo;
    }

    // Dynamic stress coloring (+ injected cable fault blink!)
    const isOverload = tension > Sim.state.thresholds.maxCableTensionN || Sim.state.cutoffActive || isFault;
    const isHigh = tension > Sim.state.thresholds.maxCableTensionN * 0.78;
    if (isFault) {
      const blink = Math.sin(timeSec * 12) > 0;
      cableMat.color.setHex(blink ? 0xef4444 : 0x7f1d1d);
      cableMat.emissive.setHex(blink ? 0xef4444 : 0x450a0a);
      cableMat.emissiveIntensity = blink ? 1.8 : 0.4;
    } else if (Sim.state.viewMode === 'CABLE STRESS' || isOverload) {
      cableMat.color.setHex(isOverload ? 0xef4444 : 0xf59e0b);
      cableMat.emissive.setHex(isOverload ? 0x991b1b : 0xb45309);
      cableMat.emissiveIntensity = isOverload ? 1.35 : 0.95;
    } else if (isHigh) {
      cableMat.color.setHex(0xf59e0b);
      cableMat.emissive.setHex(0x92400e);
      cableMat.emissiveIntensity = 0.75;
    } else {
      cableMat.color.setHex(0x00e5ff);
      cableMat.emissive.setHex(0x00556e);
      cableMat.emissiveIntensity = 0.7;
    }
  }

  // Apply one of 6 render modes on the SINGLE shared mechanical model
  function applyRenderMode(mode) {
    Sim.state.viewMode = mode;
    const isWire = mode === 'WIREFRAME';
    const isXray = mode === 'X-RAY';
    const isStress = mode === 'CABLE STRESS';
    const isEm = mode === 'ELECTROMAGNETIC';
    const isInspect = mode === 'MECHANICAL INSPECTION';

    buoyBodyMat.wireframe = isWire;
    buoyPlateMat.wireframe = isWire;
    coilOuterMat.wireframe = isWire;
    buoyBodyMat.opacity = isXray ? 0.30 : isEm ? 0.42 : isStress ? 0.58 : 1.0;
    buoyBodyMat.transparent = buoyBodyMat.opacity < 0.99;

    buoyPlateMat.opacity = isXray || isEm ? 0.25 : 0.98;
    coilOuterMat.opacity = isXray || isEm ? 0.20 : isInspect ? 0.52 : 0.96;
    coilInnerCopperMat.emissiveIntensity = isXray || isEm ? 1.45 : 0.45;
    espLidMat.opacity = isXray || isInspect ? 0.14 : 0.35;

    fieldLinesGroup.visible = isXray || isEm || isInspect;
    if (tankWaterWire) tankWaterWire.material.opacity = isWire ? 0.48 : 0.18;
    if (tankGlassMat) tankGlassMat.opacity = isStress ? 0.04 : 0.09;
    updateUmbilicalCable(Sim.state.simElapsedSec, true);
  }

  // Switch between 90x50 Engineering Tank and Open Ocean Showroom (same prototype!)
  function applyAppView(viewName) {
    Sim.state.appView = viewName;
    const isShowroom = viewName === 'SHOWROOM';
    tankEnvGroup.visible = !isShowroom;
    oceanEnvGroup.visible = isShowroom;
    gantryGroup.visible = !isShowroom; // Clean open-ocean look without lab bench gantry

    if (isShowroom) {
      scene.fog = new THREE.FogExp2(0x093558, 0.011);
      scene.background = new THREE.Color(0x072b48);
      if (camRig.goalRadius < 10) focusCamera('CINEMATIC');
      else focusCamera('AERIAL');
    } else {
      scene.fog = new THREE.FogExp2(0x05080d, 0.022);
      scene.background = new THREE.Color(0x05080d);
      if (camRig.goalRadius > 24) focusCamera('ISO');
    }
    if (marineLifeGroup) marineLifeGroup.visible = Sim.state.marineLifeEnabled;
    if (shipGroup) shipGroup.visible = Sim.state.shipEnabled;
  }

  // ─── First-Person Tsunami View (FPV) & Procedural Web Audio Rumble ───────────
  const fpvState = {
    enabled: false,
    yaw: Math.PI * 0.56, // Face directly toward oncoming tsunami bore wall
    pitch: 0.14, // Tilted slightly upward to stare up at towering crest wall
    submerged: false,
    submergeDepth: 0,
    eyeY: 1.6,
    waveHeightAtEye: 0,
    waveAheadHeight: 0,
    posX: 11.5,
    posZ: 2.2,
    onFpvTelemetry: null,
  };

  let audioCtx = null;
  let audioNoiseGain = null;
  let audioNoiseFilter = null;
  let audioSubGain = null;
  let audioSubOsc = null;
  let audioEnabled = false;

  function ensureOceanAudio() {
    if (audioCtx) return true;
    const AudioCtor = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtor) return false;
    try {
      audioCtx = new AudioCtor();
      // Brown-noise ocean surf bed
      const bufSize = audioCtx.sampleRate * 2;
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
      const noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;

      audioNoiseFilter = audioCtx.createBiquadFilter();
      audioNoiseFilter.type = 'lowpass';
      audioNoiseFilter.frequency.value = 320;
      audioNoiseFilter.Q.value = 0.8;

      audioNoiseGain = audioCtx.createGain();
      audioNoiseGain.gain.value = 0.0001;

      noiseSrc.connect(audioNoiseFilter);
      audioNoiseFilter.connect(audioNoiseGain);
      audioNoiseGain.connect(audioCtx.destination);
      noiseSrc.start();

      // Deep sub-bass seismic tsunami rumble
      audioSubOsc = audioCtx.createOscillator();
      audioSubOsc.type = 'sine';
      audioSubOsc.frequency.value = 38;
      audioSubGain = audioCtx.createGain();
      audioSubGain.gain.value = 0.0001;
      audioSubOsc.connect(audioSubGain);
      audioSubGain.connect(audioCtx.destination);
      audioSubOsc.start();
      return true;
    } catch (_) {
      return false;
    }
  }

  function setOceanAudioEnabled(enable) {
    audioEnabled = Boolean(enable);
    if (audioEnabled) {
      if (!ensureOceanAudio()) { audioEnabled = false; return false; }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } else if (audioCtx && audioNoiseGain && audioSubGain) {
      const now = audioCtx.currentTime;
      audioNoiseGain.gain.setTargetAtTime(0.0001, now, 0.08);
      audioSubGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    return audioEnabled;
  }

  function setFirstPerson(enabled) {
    const next = Boolean(enabled);
    if (next && Sim.state.appView !== 'SHOWROOM') {
      applyAppView('SHOWROOM');
    }
    fpvState.enabled = next;
    if (next) {
      fpvState.yaw = -Math.PI * 0.44; // Face directly toward incoming bore (-X / buoy direction)
      fpvState.pitch = 0.14;
      fpvState.submerged = false;
    } else {
      fpvState.submerged = false;
      fpvState.submergeDepth = 0;
    }
    return fpvState.enabled;
  }

  function isFirstPerson() {
    return fpvState.enabled;
  }

  function setOnFpvTelemetry(cb) {
    fpvState.onFpvTelemetry = cb;
  }

  function focusCamera(presetKey) {
    fpvState.enabled = false;
    fpvState.submerged = false;
    const p = CAMERA_PRESETS[presetKey];
    if (!p) return;
    camRig.goalTheta = p.theta;
    camRig.goalPhi = p.phi;
    camRig.goalRadius = p.radius;
    camRig.goalTarget.set(p.target[0], p.target[1], p.target[2]);
  }

  function zoomBy(factor) {
    camRig.goalRadius = Math.max(camRig.minRadius, Math.min(camRig.maxRadius, camRig.goalRadius * factor));
  }

  function setZoomRadius(radius) {
    camRig.goalRadius = Math.max(camRig.minRadius, Math.min(camRig.maxRadius, Number(radius) || 13.6));
  }

  function getZoomInfo() {
    const base = Sim.state.appView === 'SHOWROOM' ? 22.0 : 13.6;
    const pct = Math.round((base / Math.max(1, camRig.goalRadius)) * 100);
    return { radius: camRig.goalRadius, min: camRig.minRadius, max: camRig.maxRadius, pct };
  }

  function setSelectedComponent(componentId) {
    Sim.state.selectedComponentId = componentId;
    if (selectionRing) selectionRing.visible = Boolean(componentId && componentAnchors[componentId]);
  }

  function getCalloutProjection(componentId) {
    if (!isWebGLReady || !container || !componentAnchors[componentId]) return null;
    const w = container.clientWidth;
    const h = container.clientHeight;
    const v = componentAnchors[componentId]().project(camera);
    if (v.z > 1 || v.z < -1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
    };
  }

  function resize() {
    if (!isWebGLReady || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function bindPointerControls() {
    canvas.addEventListener('mousedown', (e) => {
      camRig.isDragging = true;
      camRig.isPanning = e.button === 2 || e.shiftKey;
      camRig.dragMoved = false;
      camRig.prevX = e.clientX;
      camRig.prevY = e.clientY;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mouseup', () => {
      camRig.isDragging = false;
      camRig.isPanning = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!camRig.isDragging) return;
      const dx = e.clientX - camRig.prevX;
      const dy = e.clientY - camRig.prevY;
      if (Math.hypot(dx, dy) > 3) camRig.dragMoved = true;
      camRig.prevX = e.clientX;
      camRig.prevY = e.clientY;

      if (fpvState.enabled) {
        fpvState.yaw -= dx * 0.0055;
        fpvState.pitch = Math.max(-0.55, Math.min(1.05, fpvState.pitch - dy * 0.0052));
      } else if (camRig.isPanning) {
        const panScale = camRig.radius * 0.0014;
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        camRig.goalTarget.addScaledVector(right, -dx * panScale);
        camRig.goalTarget.addScaledVector(up, dy * panScale);
      } else {
        camRig.goalTheta -= dx * 0.0068;
        camRig.goalPhi = Math.max(camRig.minPhi, Math.min(camRig.maxPhi, camRig.goalPhi - dy * 0.0068));
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        camRig.goalRadius = Math.max(camRig.minRadius, Math.min(camRig.maxRadius, camRig.goalRadius + e.deltaY * 0.01));
      },
      { passive: false }
    );

    // Click to inspect 3D component (only if not dragging)
    canvas.addEventListener('click', (e) => {
      if (camRig.dragMoved) return;
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(inspectables, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId;
        if (compId && typeof onComponentClick === 'function') {
          onComponentClick(compId);
        }
      }
    });

    // Touch orbit + pinch zoom
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        camRig.isDragging = true;
        camRig.prevX = e.touches[0].clientX;
        camRig.prevY = e.touches[0].clientY;
      } else if (e.touches.length === 2) {
        camRig.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && camRig.isDragging) {
        const dx = e.touches[0].clientX - camRig.prevX;
        const dy = e.touches[0].clientY - camRig.prevY;
        camRig.prevX = e.touches[0].clientX;
        camRig.prevY = e.touches[0].clientY;
        camRig.goalTheta -= dx * 0.0075;
        camRig.goalPhi = Math.max(camRig.minPhi, Math.min(camRig.maxPhi, camRig.goalPhi - dy * 0.0075));
      } else if (e.touches.length === 2 && camRig.pinchDist > 0) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        camRig.goalRadius = Math.max(camRig.minRadius, Math.min(camRig.maxRadius, camRig.goalRadius + (camRig.pinchDist - d) * 0.05));
        camRig.pinchDist = d;
      }
    }, { passive: true });

    canvas.addEventListener('touchend', () => {
      camRig.isDragging = false;
      camRig.pinchDist = 0;
    });
  }

  let onComponentClick = null;
  let onFrameCallback = null;

  // Reusable math scratch objects (zero per-frame allocations!)
  const dummyObj = new THREE.Object3D();

  function animate(nowMs) {
    if (isDisposed) return;
    rafId = requestAnimationFrame(animate);
    if (document.hidden) {
      lastFrameMs = nowMs;
      return;
    }

    const dt = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : 0.016;
    lastFrameMs = nowMs;

    // 1. Advance central physics state
    Sim.step(dt);
    const p = Sim.state.physics;
    const t = Sim.state.simElapsedSec;

    // 2. Camera update — True First-Person Tsunami Ride OR Smooth Orbit
    const isTsunamiNow = Sim.state.scenario === 'TSUNAMI';
    const activeEvent = isTsunamiNow && Sim.getActiveMegatsunami ? Sim.getActiveMegatsunami() : null;

    if (fpvState.enabled && Sim.state.appView === 'SHOWROOM') {
      const fx = fpvState.posX;
      const fz = fpvState.posZ;
      const wyHere = Sim.sampleWaveSurface(fx, fz);
      const wyLeft = Sim.sampleWaveSurface(fx - 1.2, fz);
      const wyRight = Sim.sampleWaveSurface(fx + 1.2, fz);
      const wyBack = Sim.sampleWaveSurface(fx, fz - 1.2);
      const wyFront = Sim.sampleWaveSurface(fx, fz + 1.2);
      // Look slightly ahead into oncoming bore wall for dramatic height telemetry
      const aheadY = Sim.sampleWaveSurface(fx - 10.5, fz - 1.6);

      // Buoyant eye ride with wave heave + slight lag so massive bores tower overhead
      const targetEyeY = Math.max(wyHere * 0.72 + 1.85, -1.6);
      fpvState.eyeY += (targetEyeY - fpvState.eyeY) * Math.min(1, dt * 4.2);

      // Visceral impact camera shake scaled by wave steepness / event energy
      const slopeX = wyRight - wyLeft;
      const slopeZ = wyFront - wyBack;
      const powerFactor = activeEvent ? activeEvent.simScale : 0.7;
      const shakeAmp = isTsunamiNow
        ? Math.min(0.45, Math.abs(wyHere - aheadY) * 0.045 * powerFactor + (Math.abs(slopeX) > 0.6 ? 0.12 : 0))
        : 0.02;
      const sx = (Math.sin(t * 21.7) * 0.6 + Math.cos(t * 33.1) * 0.4) * shakeAmp;
      const sy = (Math.cos(t * 19.3) * 0.6 + Math.sin(t * 27.9) * 0.4) * shakeAmp;

      camera.position.set(fx + sx, fpvState.eyeY + sy, fz);

      const dirX = Math.sin(fpvState.yaw) * Math.cos(fpvState.pitch);
      const dirY = Math.sin(fpvState.pitch);
      const dirZ = Math.cos(fpvState.yaw) * Math.cos(fpvState.pitch);
      camera.lookAt(camera.position.x + dirX * 14, camera.position.y + dirY * 14, camera.position.z + dirZ * 14);
      camera.rotateZ(Math.max(-0.26, Math.min(0.26, slopeZ * 0.075)));

      fpvState.waveHeightAtEye = wyHere;
      fpvState.waveAheadHeight = aheadY;
      fpvState.submergeDepth = wyHere - fpvState.eyeY;
      fpvState.submerged = fpvState.submergeDepth > 0.15;

      if (typeof fpvState.onFpvTelemetry === 'function') {
        fpvState.onFpvTelemetry({
          submerged: fpvState.submerged,
          submergeDepth: fpvState.submergeDepth,
          eyeY: fpvState.eyeY,
          wallDelta: aheadY - fpvState.eyeY,
          event: activeEvent,
        });
      }
    } else {
      if (Sim.state.autoOrbit && !camRig.isDragging) {
        camRig.goalTheta += dt * (Sim.state.appView === 'SHOWROOM' ? 0.11 : 0.14);
      }
      const damp = Math.min(1, dt * 6.5);
      camRig.theta += (camRig.goalTheta - camRig.theta) * damp;
      camRig.phi += (camRig.goalPhi - camRig.phi) * damp;
      camRig.radius += (camRig.goalRadius - camRig.radius) * damp;
      camRig.target.lerp(camRig.goalTarget, damp);

      camera.position.set(
        camRig.target.x + camRig.radius * Math.sin(camRig.phi) * Math.sin(camRig.theta),
        camRig.target.y + camRig.radius * Math.cos(camRig.phi),
        camRig.target.z + camRig.radius * Math.sin(camRig.phi) * Math.cos(camRig.theta)
      );
      camera.lookAt(camRig.target);
    }

    // Dynamic Web Audio API ocean roar & sub-bass tsunami rumble
    if (audioEnabled && audioCtx && audioNoiseGain && audioNoiseFilter && audioSubGain && audioSubOsc) {
      const nowA = audioCtx.currentTime;
      const energy = isTsunamiNow
        ? Math.min(1.0, 0.25 + (Math.abs(fpvState.waveAheadHeight) + Math.abs(p.buoyYUnits)) * 0.16 * (activeEvent ? activeEvent.simScale : 1.0))
        : Math.min(0.45, 0.04 + (Sim.state.env.windIntensity || 15) * 0.003);
      const muffled = fpvState.submerged;
      audioNoiseGain.gain.setTargetAtTime(muffled ? energy * 0.22 : energy * 0.42, nowA, 0.12);
      audioNoiseFilter.frequency.setTargetAtTime(muffled ? 140 : 280 + energy * 1650, nowA, 0.12);
      audioSubGain.gain.setTargetAtTime(isTsunamiNow ? energy * 0.26 : energy * 0.03, nowA, 0.15);
      audioSubOsc.frequency.setTargetAtTime(isTsunamiNow ? 34 + energy * 18 : 44, nowA, 0.2);
    }

    // Underwater atmospheric tint transition when diving below water surface!
    if (Sim.state.appView === 'SHOWROOM') {
      if (fpvState.submerged || camera.position.y < -0.15) {
        scene.fog.color.setHex(activeEvent ? activeEvent.fogHex : 0x03263e);
        scene.fog.density = fpvState.submerged ? 0.095 : 0.048;
      } else {
        scene.fog.color.setHex(activeEvent ? activeEvent.fogHex : 0x093558);
        scene.fog.density = isTsunamiNow ? 0.0155 : 0.011;
      }
    }

    // 3. Animate Water Mesh (Tank OR Open Ocean — driven by SAME sampleWaveSurface!)
    if (tankEnvGroup.visible) {
      const pos = tankWaterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, Sim.sampleWaveSurface(pos.getX(i), pos.getZ(i)));
      }
      pos.needsUpdate = true;
      tankWaterGeo.computeVertexNormals();
    } else if (oceanEnvGroup.visible) {
      const pos = oceanWaterGeo.attributes.position;
      const col = oceanWaterGeo.attributes.color;
      const isTsunami = Sim.state.scenario === 'TSUNAMI';
      const isStorm = Sim.state.scenario === 'STORM' || Sim.state.scenario === 'EXTREME';
      const activeEvent = isTsunami && Sim.getActiveMegatsunami ? Sim.getActiveMegatsunami() : null;
      const baseRgb = activeEvent ? activeEvent.waterBaseRgb : [0.015, 0.11, 0.23];
      const crestRgb = activeEvent ? activeEvent.waterCrestRgb : [0.065, 0.45, 0.59];
      const foamThresh = isTsunami ? 0.42 : isStorm ? 0.22 : 0.14;
      const foamSpan = isTsunami ? (activeEvent ? 1.45 * activeEvent.simScale : 1.55) : isStorm ? 0.62 : 0.46;

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const wy = Sim.sampleWaveSurface(vx, vz);
        pos.setY(i, wy);
        // Geography-matched ocean color ramp: abyssal trough -> fjord/lake/sea crest -> white breaking foam
        const depthNorm = Math.max(0, Math.min(1, (wy + 1.0) / (isTsunami ? 3.2 : 2.2)));
        const foam = Math.max(0, Math.min(1, (wy - foamThresh) / foamSpan));
        const fPow = foam * foam;
        const r = baseRgb[0] + depthNorm * (crestRgb[0] - baseRgb[0]) + fPow * 0.90;
        const g = baseRgb[1] + depthNorm * (crestRgb[1] - baseRgb[1]) + fPow * 0.66;
        const b = baseRgb[2] + depthNorm * (crestRgb[2] - baseRgb[2]) + fPow * 0.58;
        col.setXYZ(i, Math.min(1, r), Math.min(1, g), Math.min(1, b));
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      oceanWaterGeo.computeVertexNormals();

      // Update breaking-crest sea spray / whitecap mist particles
      if (sprayPoints && sprayPositions && sprayVel) {
        const windFactor = Math.max(0.15, (Sim.state.env.windIntensity || 20) / 100);
        const activeThreshold = isTsunami ? 0.65 : isStorm ? 0.32 : 0.28;
        const spawnBoost = isTsunami ? 1.85 : isStorm ? 1.1 : 0.55;
        for (let i = 0; i < sprayVel.length; i++) {
          const sx = sprayPositions[i * 3];
          let sy = sprayPositions[i * 3 + 1];
          const sz = sprayPositions[i * 3 + 2];
          if (sy < -10) {
            const wy = Sim.sampleWaveSurface(sx, sz);
            if (wy > activeThreshold && Math.random() < windFactor * 0.28 * spawnBoost) {
              sprayPositions[i * 3 + 1] = wy + 0.08;
              sprayVel[i] = (0.9 + Math.random() * 1.9) * spawnBoost;
            }
          } else {
            sy += sprayVel[i] * dt;
            sprayVel[i] -= 3.2 * dt;
            sprayPositions[i * 3] = sx + Math.sin(t + i) * dt * 0.7;
            sprayPositions[i * 3 + 1] = sy;
            if (sy < Sim.sampleWaveSurface(sx, sz) - 0.1 || sy > 9.5) {
              sprayPositions[i * 3] = (Math.random() - 0.5) * 44;
              sprayPositions[i * 3 + 1] = -20;
              sprayPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
              sprayVel[i] = 0;
            }
          }
        }
        sprayPoints.geometry.attributes.position.needsUpdate = true;
      }

      // Dramatic atmosphere shift during Storm / Megatsunami (matched to geography)
      if (scene.fog) {
        if (isTsunami) {
          const ev = Sim.getActiveMegatsunami ? Sim.getActiveMegatsunami() : null;
          scene.fog.color.setHex(ev ? ev.fogHex : 0x162436);
          scene.fog.density = fpvState.submerged ? 0.095 : 0.0155;
        } else if (isStorm) {
          scene.fog.color.setHex(0x0b1f33);
          scene.fog.density = 0.013;
        }
      }

      // Drift underwater light rays, rotate lighthouse beacon & shimmer aurora
      if (lightRaysGroup) lightRaysGroup.rotation.y = Math.sin(t * 0.18) * 0.08;
      if (lighthouseBeamMesh) lighthouseBeamMesh.rotation.y += dt * 0.85;
      if (auroraMesh) auroraMesh.material.opacity = 0.36 + 0.14 * Math.sin(t * 0.7);
    }

    // 4. Sync Exact Mechanical Prototype (White Rectangular Buoy + Vertical Rod + Submerged Coil!)
    buoyAssemblyGroup.position.y = p.buoyYUnits;
    buoyAssemblyGroup.rotation.z = (p.pitchDeg * Math.PI) / 180;
    buoyAssemblyGroup.rotation.x = (p.rollDeg * Math.PI) / 180;

    // Vertical connecting rod & magnet assembly tracks buoy heave strictly along vertical axis
    magnetRodGroup.position.y = p.buoyYUnits;
    // Submerged induction coil housing lags slightly (spring-damped fluid drag -> real relative motion!)
    coilHousingGroup.position.y = p.coilYUnits;

    buoyAssemblyGroup.updateMatrixWorld(true);
    coilHousingGroup.updateMatrixWorld(true);

    // 5. Electromagnetic Induction Visualization (flux pulses proportional to |relVel| / induced AC!)
    const emStrength = Math.abs(p.fluxNormalized);
    if (fieldLinesGroup.visible) {
      fieldLineMats.forEach((mat, idx) => {
        const wave = 0.5 + 0.5 * Math.sin(t * 8.0 + idx * 0.8);
        mat.opacity = 0.15 + emStrength * 0.62 * wave;
        mat.color.setHex(p.inducedAcV >= 0 ? 0x00e5ff : 0xa855f7);
      });
      const fScale = 0.92 + emStrength * 0.25;
      fieldLinesGroup.scale.set(fScale, 1.0, fScale);
    }
    coilInnerCopperMat.emissiveIntensity = (Sim.state.viewMode === 'ELECTROMAGNETIC' || Sim.state.viewMode === 'X-RAY')
      ? 0.55 + emStrength * 1.65
      : 0.2 + emStrength * 0.7;

    // 6. Status LEDs, Cutoff Relay & Pulse Particles along AC→DC conditioning wire
    const sysStatus = Sim.state.telemetry.systemStatus;
    const statusHex = sysStatus === 'E-STOP' || sysStatus === 'CRITICAL' ? 0xef4444 : sysStatus === 'WARNING' ? 0xf59e0b : 0x10b981;
    ledStripMat.color.setHex(statusHex);
    testLoadLedMat.color.setHex(Sim.state.cutoffActive || Sim.state.emergencyStop ? 0xef4444 : 0x10b981);
    relayArmMesh.rotation.x = Sim.state.cutoffActive || Sim.state.emergencyStop ? 0.55 : 0.0; // Physically opens!

    const pulseSpeed = (Sim.state.cutoffActive || Sim.state.emergencyStop) ? 0 : (0.18 + emStrength * 0.65);
    pulseDots.forEach((pd) => {
      if (pulseSpeed > 0) pd.t = (pd.t + dt * pulseSpeed) % 1;
      pd.mesh.visible = pulseSpeed > 0;
      pd.mesh.position.copy(wirePathCurve.getPoint(pd.t));
    });

    // Sonar Acoustic Pulse (turns amber/red & dims when HC-SR04 echo-loss fault is injected!)
    if (Sim.state.faults.hcSr04Loss) {
      sonarConeMat.color.setHex(0xef4444);
      sonarConeMat.opacity = Math.sin(t * 10) > 0 ? 0.14 : 0.02;
    } else {
      sonarConeMat.color.setHex(0x00e5ff);
      sonarConeMat.opacity = 0.08 + 0.09 * Math.abs(Math.sin(t * 4.2));
    }

    // Visual Biofouling / Corrosion Drag tint on submerged plate & coil housing
    const foulT = Math.max(0, Math.min(1, Sim.state.faults.biofoulingPct / 100));
    buoyPlateMat.color.setRGB(0.13 + foulT * 0.18, 0.19 + foulT * 0.12, 0.25 - foulT * 0.15);
    coilOuterMat.color.setRGB(0.12 + foulT * 0.26, 0.16 + foulT * 0.15, 0.23 - foulT * 0.16);

    // 7. Rising Bubbles near coil & anchor
    if (bubblePoints && bubblePositions) {
      for (let i = 0; i < bubblePositions.length / 3; i++) {
        bubblePositions[i * 3 + 1] += dt * (0.45 + (i % 4) * 0.12);
        if (bubblePositions[i * 3 + 1] > -0.15) {
          bubblePositions[i * 3 + 1] = -3.7;
        }
      }
      bubblePoints.geometry.attributes.position.needsUpdate = true;
    }

    // 8. Ocean Showroom: Fish Schools, Kelp & Moving Ship
    if (oceanEnvGroup.visible) {
      if (marineLifeGroup) marineLifeGroup.visible = Sim.state.marineLifeEnabled;
      if (Sim.state.marineLifeEnabled && fishInstancedMesh) {
        for (let i = 0; i < fishData.length; i++) {
          const f = fishData[i];
          f.angle += f.speed * f.dir * dt;
          const fx = Math.cos(f.angle) * f.orbitRadius;
          const fz = Math.sin(f.angle) * f.orbitRadius;
          const fy = f.baseDepth + Math.sin(t * 1.6 + f.bobOffset) * 0.35;
          dummyObj.position.set(fx, fy, fz);
          const tx = fx - Math.sin(f.angle) * f.dir;
          const tz = fz + Math.cos(f.angle) * f.dir;
          dummyObj.lookAt(tx, fy, tz);
          dummyObj.scale.setScalar(f.scale);
          dummyObj.updateMatrix();
          fishInstancedMesh.setMatrixAt(i, dummyObj.matrix);
        }
        fishInstancedMesh.instanceMatrix.needsUpdate = true;

        kelpMeshes.forEach((k) => {
          k.rotation.z = Math.sin(t * 1.1 + k.userData.phase) * 0.16;
        });
      }

      // Marine Vessel position synced directly to central simulation state!
      if (shipGroup) {
        shipGroup.visible = Sim.state.shipEnabled;
        if (Sim.state.shipEnabled) {
          const v = Sim.state.vessel;
          const shipWaterY = Sim.sampleWaveSurface(v.x, v.z);
          shipGroup.position.set(v.x, shipWaterY, v.z);
          shipGroup.rotation.y = v.headingRad;
          shipGroup.rotation.z = Math.sin(t * 1.3) * 0.04;
          shipGroup.rotation.x = Math.cos(t * 1.1) * 0.03;
        }
      }

      // Highlight protected operating zone ring on vessel proximity
      if (protectedZoneRing) {
        const prox = Sim.state.vessel.proximityLevel;
        protectedZoneRing.material.color.setHex(
          prox === 'CRITICAL' ? 0xef4444 : prox === 'WARNING' ? 0xf59e0b : 0x00e5ff
        );
        protectedZoneRing.material.opacity = prox === 'CLEAR' ? 0.32 : 0.65 + 0.25 * Math.sin(t * 6.0);
      }
    }

    // 9. Update Dynamic Umbilical Cable
    updateUmbilicalCable(t, false);

    // 10. Update Component Selection Ring
    if (selectionRing && selectionRing.visible && Sim.state.selectedComponentId) {
      const anchorFn = componentAnchors[Sim.state.selectedComponentId];
      if (anchorFn) {
        selectionRing.position.copy(anchorFn());
        const pulse = 0.85 + 0.18 * Math.sin(t * 5.0);
        selectionRing.scale.set(pulse, pulse, pulse);
      }
    }

    renderer.render(scene, camera);
    if (typeof onFrameCallback === 'function') onFrameCallback();
  }

  function init(options) {
    container = options.container;
    canvas = options.canvas;
    onComponentClick = options.onComponentClick || null;
    onFrameCallback = options.onFrame || null;

    if (!global.THREE) {
      return { ok: false, reason: 'Three.js library failed to load (check network/CDN).' };
    }

    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (err) {
      return { ok: false, reason: 'WebGL is unavailable on this device or browser.' };
    }

    isWebGLReady = true;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05080d);
    scene.fog = new THREE.FogExp2(0x05080d, 0.022);

    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);

    // Balanced scientific lighting (good contrast for the white rectangular buoy!)
    scene.add(new THREE.AmbientLight(0xbbe1fa, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(10, 18, 12);
    scene.add(keyLight);
    const coolFill = new THREE.DirectionalLight(0x38bdf8, 0.55);
    coolFill.position.set(-12, 8, -8);
    scene.add(coolFill);
    const underLight = new THREE.PointLight(0x0ea5e9, 1.25, 22);
    underLight.position.set(0, -3.2, 3.0);
    scene.add(underLight);

    worldRoot = new THREE.Group();
    scene.add(worldRoot);

    buildPrototypeAssembly();
    buildTankEnvironment();
    buildOceanEnvironment();
    buildUnderwaterParticles();

    bindPointerControls();
    resize();
    applyRenderMode('SOLID');
    applyAppView('ENGINEERING');
    updateUmbilicalCable(0, true);

    global.addEventListener('resize', resize);
    global.addEventListener('beforeunload', dispose);

    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(animate);
    return { ok: true };
  }

  function dispose() {
    isDisposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    global.removeEventListener('resize', resize);
    if (renderer) renderer.dispose();
  }

  global.WaveGuardScene = {
    init,
    resize,
    applyRenderMode,
    applyAppView,
    focusCamera,
    setFirstPerson,
    isFirstPerson,
    setOnFpvTelemetry,
    setOceanAudioEnabled,
    isOceanAudioOn: () => audioEnabled,
    zoomBy,
    setZoomRadius,
    getZoomInfo,
    setSelectedComponent,
    getCalloutProjection,
    CAMERA_PRESETS,
    dispose,
  };
})(window);
