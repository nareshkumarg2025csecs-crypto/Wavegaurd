/* ============================================================================
 * WAVEGUARD — COMPLETE INTERACTIVE 3D ENGINEERING EXPLORER
 * Uses Three.js r128 with exact named object hierarchy matching Section 10:
 *   WAVEGUARD -> Floating_Buoy, Upper_Mechanical_Assembly, Vertical_Rod,
 *   Magnet_Assembly, Induction_Coil, Generator_Assembly, Ultrasonic_Sensor,
 *   MPU6050, ESP32_Enclosure, INA219, Rectifier, Test_Load, Power_Cable,
 *   Signal_Cables, Ocean_Environment, Marine_Life, Ship, Lighting, Cameras.
 * ============================================================================ */
(function (global) {
  'use strict';

  const Data = global.ExplorerData;
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };

  // Explorer simulation state (clearly labeled as visual/simulated approximation)
  const expState = {
    playing: true,
    slowMo: false,
    speed: 1.0,
    autoRotate: true,
    showMarineLife: true,
    showShip: true,
    showPaths: true,
    showFlux: true,
    showInfoPins: true,
    xrayShells: false,
    scenario: 'NORMAL',
    ampCm: 3.5,
    freqHz: 0.55,
    waveSpeed: 1.0,
    phase: 0,
    elapsed: 0,
    selectedId: null,
    activeNav: 'SHOWROOM', // SHOWROOM | EXPLORER | WORKFLOW | PRINCIPLE | WAVE | EMERGENCY
    workflowIdx: 0,
    emergencyKey: null,
    emergencyCutoff: false,
    tiltOverride: null,
    cableFault: false,
    sensorFault: false,
    // Live derived visual kinematics
    buoyY: 0,
    coilY: -1.65,
    relVel: 0,
    acV: 0,
    dcV: 0,
    tiltDeg: 0,
  };

  // Three.js objects
  let container, canvas, renderer, scene, camera;
  let rootGroup; // Named "WAVEGUARD"
  const groups = {}; // id -> THREE.Group
  const inspectMeshes = [];
  const pathGroups = { mechanical: null, electrical: null, sensor: null, comms: null };
  const pathPulses = []; // { mesh, curve, t, speed, kind }
  let buoyBodyMat, coilOuterMat, coilCopperMat, espLidMat, cableMat, sonarConeMat, relayArm, loadLedMat, fluxGroup;
  let fluxMats = [];
  let oceanGeo, oceanMesh, lightRays, bubblesPoints, bubbleArr;
  let fishMesh, fishData = [], shipGroup, shipAngle = 0.7;
  let selRing, cableMesh = null;
  let rafId = null, lastMs = 0;

  // Orbit Camera Rig
  const cam = {
    theta: 0.68, phi: 1.12, radius: 13.8,
    target: new THREE.Vector3(-0.6, -0.4, 0.2),
    gTheta: 0.68, gPhi: 1.12, gRadius: 13.8,
    gTarget: new THREE.Vector3(-0.6, -0.4, 0.2),
    dragging: false, panning: false, moved: false,
    px: 0, py: 0, pinch: 0,
    minR: 3.4, maxR: 58,
  };

  const PRESETS = {
    FULL:        { theta: 0.68,  phi: 1.14, radius: 14.5, target: [-0.8, -0.4, 0.2] },
    FRONT:       { theta: 0.0,   phi: 1.46, radius: 13.2, target: [-0.5, -0.4, 0] },
    SIDE:        { theta: 1.57,  phi: 1.46, radius: 13.5, target: [0.0, -0.5, 0.3] },
    TOP:         { theta: 0.2,   phi: 0.22, radius: 15.0, target: [-0.8, 0.0, 0.2] },
    ISO:         { theta: 0.72,  phi: 1.08, radius: 13.8, target: [-0.6, -0.4, 0.2] },
    UNDERWATER:  { theta: 0.52,  phi: 1.92, radius: 9.2,  target: [0.0, -1.9, 0.0] },
    BUOY:        { theta: 0.68,  phi: 1.05, radius: 5.8,  target: [0.0, 0.1, 0.0] },
    GENERATOR:   { theta: 0.42,  phi: 1.42, radius: 5.8,  target: [0.0, -1.7, 0.0] },
    ELECTRONICS: { theta: -0.58, phi: 1.18, radius: 6.4,  target: [-3.9, 1.15, 0.6] },
    CABLE:       { theta: 0.55,  phi: 1.32, radius: 8.6,  target: [1.5, -1.9, 0.4] },
  };

  function roundRectShape(w, h, r) {
    const x = -w / 2, y = -h / 2;
    const s = new THREE.Shape();
    s.moveTo(x + r, y); s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function makeGroup(name, parent) {
    const g = new THREE.Group();
    g.name = name;
    (parent || rootGroup).add(g);
    groups[name] = g;
    return g;
  }

  function tag(mesh, id) {
    mesh.userData.componentId = id;
    inspectMeshes.push(mesh);
    return mesh;
  }

  function makeGlowTex(c0, c1) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  function buildScene() {
    rootGroup = new THREE.Group();
    rootGroup.name = 'WAVEGUARD';
    scene.add(rootGroup);

    // Lighting group
    const lightGroup = makeGroup('Lighting');
    lightGroup.add(new THREE.AmbientLight(0xbbe1fa, 0.72));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(12, 20, 12);
    lightGroup.add(sun);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.55);
    fill.position.set(-14, 8, -10);
    lightGroup.add(fill);
    const under = new THREE.PointLight(0x0ea5e9, 1.35, 22);
    under.position.set(0, -3.5, 3.0);
    lightGroup.add(under);

    // Cameras placeholder group for clean hierarchy
    makeGroup('Cameras');

    // 1. Floating_Buoy (White rectangular enclosure!)
    const gBuoy = makeGroup('Floating_Buoy');
    const boxGeo = new THREE.ExtrudeGeometry(roundRectShape(2.45, 1.82, 0.24), {
      depth: 0.56, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3,
    });
    boxGeo.rotateX(Math.PI / 2); boxGeo.translate(0, 0.36, 0);
    buoyBodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.3, metalness: 0.08, transparent: true, opacity: 1 });
    gBuoy.add(tag(new THREE.Mesh(boxGeo, buoyBodyMat), 'Floating_Buoy'));

    const seamGeo = new THREE.ExtrudeGeometry(roundRectShape(2.58, 1.95, 0.27), { depth: 0.055, bevelEnabled: false });
    seamGeo.rotateX(Math.PI / 2); seamGeo.translate(0, 0.28, 0);
    gBuoy.add(tag(new THREE.Mesh(seamGeo, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4 })), 'Floating_Buoy'));

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
    const fs = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.04), stripeMat); fs.position.set(0, 0.08, 0.96); gBuoy.add(fs);
    const bs = fs.clone(); bs.position.z = -0.96; gBuoy.add(bs);

    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8);
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    [[-0.98, -0.68], [0.98, -0.68], [-0.98, 0.68], [0.98, 0.68]].forEach(([x, z]) => {
      const b = new THREE.Mesh(boltGeo, boltMat); b.position.set(x, 0.43, z); gBuoy.add(b);
    });

    // 2. Upper_Mechanical_Assembly (Dark circular collar directly beneath buoy)
    const gUpper = makeGroup('Upper_Mechanical_Assembly', gBuoy);
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x223041, roughness: 0.42, metalness: 0.58 });
    const plate = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.9, 0.28, 32), collarMat), 'Upper_Mechanical_Assembly');
    plate.position.y = -0.4; gUpper.add(plate);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 32), buoyBodyMat);
    lip.position.y = -0.25; gUpper.add(lip);

    // 3. MPU6050 (Blue 6-axis IMU PCB on top of white buoy!)
    const gImu = makeGroup('MPU6050', gBuoy);
    gImu.position.set(0.32, 0.45, 0.12);
    gImu.add(tag(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.35 })), 'MPU6050'));
    const imuIc = tag(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.2), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })), 'MPU6050');
    imuIc.position.y = 0.05; gImu.add(imuIc);
    const imuLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    imuLed.position.set(0.18, 0.045, -0.1); gImu.add(imuLed);

    // 4. Vertical_Rod
    const gRod = makeGroup('Vertical_Rod');
    const rod = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 3.05, 16), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })), 'Vertical_Rod');
    rod.position.y = -1.65; gRod.add(rod);

    // 5. Magnet_Assembly (Alternating N/S ring stack mounted on Vertical_Rod)
    const gMag = makeGroup('Magnet_Assembly', gRod);
    const nMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x450a0a, metalness: 0.65, roughness: 0.28 });
    const sMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x0c2455, metalness: 0.65, roughness: 0.28 });
    for (let i = 0; i < 6; i++) {
      const m = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.145, 24), i % 2 === 0 ? nMat : sMat), 'Magnet_Assembly');
      m.position.y = -1.28 - i * 0.175; gMag.add(m);
    }

    // 6. Induction_Coil (Stepped dark waterproof housing + internal copper windings + flux lines)
    const gCoil = makeGroup('Induction_Coil');
    gCoil.position.set(0, -1.65, 0);
    coilOuterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.6, transparent: true, opacity: 0.92 });
    const topF = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.14, 28), coilOuterMat), 'Induction_Coil'); topF.position.y = 0.22; gCoil.add(topF);
    const midB = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.46, 28), coilOuterMat), 'Induction_Coil'); midB.position.y = -0.06; gCoil.add(midB);
    const midR = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.50, 0.16, 28), coilOuterMat), 'Induction_Coil'); midR.position.y = -0.34; gCoil.add(midR);
    const botT = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.68, 24), coilOuterMat), 'Induction_Coil'); botT.position.y = -0.74; gCoil.add(botT);

    coilCopperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x78350f, emissiveIntensity: 0.55, metalness: 0.82, roughness: 0.22 });
    for (let i = 0; i < 8; i++) {
      const w = tag(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.042, 10, 28), coilCopperMat), 'Induction_Coil');
      w.rotation.x = Math.PI / 2; w.position.y = 0.08 - i * 0.095; gCoil.add(w);
    }

    // Animated magnetic field flux loops
    fluxGroup = new THREE.Group();
    fluxMats = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fm = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x00e5ff : 0x38bdf8, transparent: true, opacity: 0.35, depthWrite: false });
      fluxMats.push(fm);
      const fl = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.016, 8, 28), fm);
      fl.rotation.y = a; fl.position.set(Math.cos(a) * 0.44, -0.18, Math.sin(a) * 0.44);
      fluxGroup.add(fl);
    }
    gCoil.add(fluxGroup);

    // 7. Generator_Assembly (Lower guide & anchor base)
    const gGen = makeGroup('Generator_Assembly');
    gGen.position.set(0, -3.72, 0);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.38 });
    gGen.add(tag(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.7, 0.22, 24), baseMat), 'Generator_Assembly'));
    const damper = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 24), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }));
    damper.rotation.x = Math.PI / 2; damper.position.y = 0.14; gGen.add(damper);
    const tether = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85 }));
    tether.position.y = 0.8; gGen.add(tether);
    const cAnc = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.24, 16), baseMat), 'Generator_Assembly');
    cAnc.position.set(3.0, 0, 0.6); gGen.add(cAnc);

    // Support mast for overhead sensor & electronics shelf
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.28 });
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.45, 0.16), mastMat); leftPost.position.set(-4.2, -0.58, 0); rootGroup.add(leftPost);
    const topBoom = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 0.14), mastMat); topBoom.position.set(-1.95, 2.58, 0); rootGroup.add(topBoom);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 2.45), mastMat); shelf.position.set(-4.2, 0.36, 0.82); rootGroup.add(shelf);

    // 8. Ultrasonic_Sensor (HC-SR04 with dual silver transducer drums!)
    const gSonar = makeGroup('Ultrasonic_Sensor');
    gSonar.position.set(0, 2.42, 0);
    gSonar.add(tag(new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 0.48), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32 })), 'Ultrasonic_Sensor'));
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });
    [-0.25, 0.25].forEach((dx) => {
      const d = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 20), drumMat), 'Ultrasonic_Sensor');
      d.position.set(dx, -0.14, 0); gSonar.add(d);
    });
    sonarConeMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.25, 24, 1, true), sonarConeMat);
    cone.position.y = -1.25; gSonar.add(cone);

    // 9. ESP32_Enclosure (Detailed ESP32 PCB + RF shield + antenna + USB-C)
    const gEsp = makeGroup('ESP32_Enclosure');
    gEsp.position.set(-4.2, 1.56, 0.48);
    gEsp.add(tag(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.24, 0.44), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42 })), 'ESP32_Enclosure'));
    espLidMat = new THREE.MeshPhongMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.32, shininess: 95 });
    const lid = tag(new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.18, 0.05), espLidMat), 'ESP32_Enclosure'); lid.position.z = 0.23; gEsp.add(lid);
    const pcb = tag(new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.88, 0.06), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.4 })), 'ESP32_Enclosure'); pcb.position.z = 0.06; gEsp.add(pcb);
    const rf = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.08), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9, roughness: 0.2 })); rf.position.set(0, 0.14, 0.1); gEsp.add(rf);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b })); ant.position.set(0.38, 0.82, 0); gEsp.add(ant);
    const usb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.12), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9 })); usb.position.set(0, -0.46, 0.08); gEsp.add(usb);

    // 10. Rectifier (Red 4-diode bridge pack)
    const gRect = makeGroup('Rectifier');
    gRect.position.set(-4.2, 0.56, 0.12);
    gRect.add(tag(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.52), new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x3b0707, roughness: 0.35 })), 'Rectifier'));

    // 11. INA219 (Green/blue precision power sensor PCB)
    const gIna = makeGroup('INA219');
    gIna.position.set(-4.2, 0.56, 0.84);
    gIna.add(tag(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.52), new THREE.MeshStandardMaterial({ color: 0x047857, emissive: 0x022c22, roughness: 0.35 })), 'INA219'));
    const shunt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.12), new THREE.MeshStandardMaterial({ color: 0x1e293b })); shunt.position.set(0.18, 0.08, 0); gIna.add(shunt);

    // 12. Test_Load (Violet load module + cutoff relay arm + status LED)
    const gLoad = makeGroup('Test_Load');
    gLoad.position.set(-4.2, 0.56, 1.56);
    gLoad.add(tag(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.52), new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.4 })), 'Test_Load'));
    loadLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const lLed = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), loadLedMat); lLed.position.set(0.22, 0.14, 0); gLoad.add(lLed);
    relayArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.3), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8 }));
    relayArm.position.set(0.22, 0.0, -0.34); gLoad.add(relayArm);

    // 13. Power_Cable (Dynamic umbilical cable updated each frame!)
    makeGroup('Power_Cable');
    cableMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x065f46, emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.4 });

    // 14. Signal_Cables (Organized sensor harness lines)
    const gSig = makeGroup('Signal_Cables');
    const sigMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.7 });
    const sigCurve1 = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.4, 2.42, 0), new THREE.Vector3(-4.05, 2.42, 0.15), new THREE.Vector3(-4.2, 1.85, 0.48)]);
    const sigCurve2 = new THREE.CatmullRomCurve3([new THREE.Vector3(-4.2, 0.72, 0.84), new THREE.Vector3(-4.2, 1.12, 0.65), new THREE.Vector3(-4.2, 1.35, 0.48)]);
    gSig.add(tag(new THREE.Mesh(new THREE.TubeGeometry(sigCurve1, 18, 0.032, 6, false), sigMat), 'Signal_Cables'));
    gSig.add(tag(new THREE.Mesh(new THREE.TubeGeometry(sigCurve2, 12, 0.032, 6, false), sigMat), 'Signal_Cables'));

    // Build 4 Color-Coded Animated Connection Paths!
    buildConnectionPaths();

    // 15. Ocean_Environment
    buildOceanEnvironment();

    // 16. Marine_Life
    buildMarineLife();

    // 17. Ship
    buildShip();

    // Selection highlight ring
    selRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.048, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.92 })
    );
    selRing.rotation.x = Math.PI / 2;
    selRing.visible = false;
    rootGroup.add(selRing);
  }

  function addAnimatedPath(kind, pts, colorHex, speed) {
    if (!pathGroups[kind]) {
      const pg = new THREE.Group();
      pg.name = `Path_${kind}`;
      rootGroup.add(pg);
      pathGroups[kind] = pg;
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.028, 6, false),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    pathGroups[kind].add(tube);

    for (let i = 0; i < 3; i++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      pathGroups[kind].add(dot);
      pathPulses.push({ mesh: dot, curve, t: i / 3, speed, kind });
    }
  }

  function buildConnectionPaths() {
    // Mechanical energy path (Amber)
    addAnimatedPath('mechanical', [
      new THREE.Vector3(2.2, 0.0, 0), new THREE.Vector3(0.0, 0.1, 0),
      new THREE.Vector3(0.0, -0.5, 0), new THREE.Vector3(0.0, -1.65, 0),
    ], 0xf59e0b, 0.42);
    // Electrical power path (Emerald)
    addAnimatedPath('electrical', [
      new THREE.Vector3(-0.5, -1.65, 0.2), new THREE.Vector3(-2.3, -0.6, 0.2),
      new THREE.Vector3(-4.2, 0.56, 0.12), new THREE.Vector3(-4.2, 0.56, 0.84), new THREE.Vector3(-4.2, 0.56, 1.56),
    ], 0x10b981, 0.52);
    // Sensor signal path (Cyan)
    addAnimatedPath('sensor', [
      new THREE.Vector3(0.32, 0.55, 0.12), new THREE.Vector3(-1.9, 1.25, 0.35), new THREE.Vector3(-4.2, 1.56, 0.48),
    ], 0x00e5ff, 0.48);
    // Wireless communication path (Violet: ESP32 -> Wi-Fi/MQTT -> Cloud)
    addAnimatedPath('comms', [
      new THREE.Vector3(-3.82, 2.28, 0.48), new THREE.Vector3(-3.82, 3.6, 0.48), new THREE.Vector3(-3.82, 5.2, 0.48),
    ], 0xa855f7, 0.55);
  }

  function buildOceanEnvironment() {
    const gOcean = makeGroup('Ocean_Environment');

    // Sky gradient dome
    const sc = document.createElement('canvas'); sc.width = 4; sc.height = 256;
    const sctx = sc.getContext('2d');
    const sg = sctx.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0.0, '#072244'); sg.addColorStop(0.35, '#0c4a7d');
    sg.addColorStop(0.49, '#38bdf8'); sg.addColorStop(0.51, '#08334d');
    sg.addColorStop(0.78, '#031d30'); sg.addColorStop(1.0, '#010912');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 4, 256);
    gOcean.add(new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 18),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), side: THREE.BackSide, fog: false })
    ));

    // Glowing Sun
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTex('rgba(255,250,220,1)', 'rgba(255,200,100,0)'), transparent: true, fog: false }));
    sun.position.set(32, 26, -55); sun.scale.set(22, 22, 1); gOcean.add(sun);

    // Animated blue ocean surface with vertex color crests
    oceanGeo = new THREE.PlaneGeometry(100, 100, 52, 52);
    oceanGeo.rotateX(-Math.PI / 2);
    const cols = new Float32Array(oceanGeo.attributes.position.count * 3);
    oceanGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    oceanMesh = new THREE.Mesh(oceanGeo, new THREE.MeshPhongMaterial({
      vertexColors: true, shininess: 110, specular: 0xbae6fd, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
    }));
    gOcean.add(oceanMesh);

    // Seabed floor
    const fGeo = new THREE.PlaneGeometry(100, 100, 26, 26); fGeo.rotateX(-Math.PI / 2);
    const fp = fGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) fp.setY(i, -4.0 - Math.min(6, Math.hypot(fp.getX(i), fp.getZ(i)) * 0.14) + Math.sin(fp.getX(i) * 0.2) * 0.25);
    fGeo.computeVertexNormals();
    gOcean.add(new THREE.Mesh(fGeo, new THREE.MeshStandardMaterial({ color: 0x0a2334, roughness: 0.92 })));

    // Subtle underwater light rays
    lightRays = new THREE.Group();
    const rMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11, 14, 1, true), rMat);
      cone.position.set(Math.cos(a) * 8, -5.0, Math.sin(a) * 8); cone.rotation.z = -0.18;
      lightRays.add(cone);
    }
    gOcean.add(lightRays);

    // Rising bubbles & underwater particles
    const cnt = 64; bubbleArr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 1.4;
      bubbleArr[i * 3] = Math.cos(a) * r; bubbleArr[i * 3 + 1] = -3.7 + Math.random() * 3.5; bubbleArr[i * 3 + 2] = Math.sin(a) * r;
    }
    const bGeo = new THREE.BufferGeometry(); bGeo.setAttribute('position', new THREE.BufferAttribute(bubbleArr, 3));
    bubblesPoints = new THREE.Points(bGeo, new THREE.PointsMaterial({ map: makeGlowTex('rgba(200,245,255,0.85)', 'rgba(56,189,248,0)'), size: 0.14, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending }));
    gOcean.add(bubblesPoints);

    // Scenic distant lighthouse island (solid continuous terrain rising from ocean floor!)
    const island = new THREE.Group();
    island.position.set(16, -0.4, -38);
    const islGeo = new THREE.PlaneGeometry(42, 26, 26, 16);
    islGeo.rotateX(-Math.PI / 2);
    const ip = islGeo.attributes.position;
    const iColors = new Float32Array(ip.count * 3);
    for (let i = 0; i < ip.count; i++) {
      const ix = ip.getX(i), iz = ip.getZ(i);
      const d1 = Math.hypot((ix - 1.5) * 0.85, iz * 1.15);
      const d2 = Math.hypot((ix + 10.5) * 0.95, (iz - 2.0) * 1.1);
      const h1 = Math.max(0, 7.6 * Math.exp(-(d1 * d1) / 56));
      const h2 = Math.max(0, 4.4 * Math.exp(-(d2 * d2) / 28));
      const ridge = (Math.sin(ix * 0.45) * Math.cos(iz * 0.55) * 0.42) * Math.min(1, (h1 + h2) / 3);
      const y = -1.6 + Math.max(h1, h2 * 0.96) + ridge;
      ip.setY(i, y);
      if (y < 0.75) { iColors[i * 3] = 0.58; iColors[i * 3 + 1] = 0.52; iColors[i * 3 + 2] = 0.42; }
      else if (y < 3.1) { iColors[i * 3] = 0.16; iColors[i * 3 + 1] = 0.22; iColors[i * 3 + 2] = 0.29; }
      else { iColors[i * 3] = 0.08; iColors[i * 3 + 1] = 0.38; iColors[i * 3 + 2] = 0.26; }
    }
    islGeo.setAttribute('color', new THREE.BufferAttribute(iColors, 3));
    islGeo.computeVertexNormals();
    island.add(new THREE.Mesh(islGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide })));

    const getIslY = (ix, iz) => {
      const d1 = Math.hypot((ix - 1.5) * 0.85, iz * 1.15);
      const d2 = Math.hypot((ix + 10.5) * 0.95, (iz - 2.0) * 1.1);
      return -1.6 + Math.max(7.6 * Math.exp(-(d1 * d1) / 56), 4.4 * Math.exp(-(d2 * d2) / 28) * 0.96);
    };

    const lhY = getIslY(1.8, 0) - 0.5;
    const twr = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.98, 5.4, 12), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }));
    twr.position.set(1.8, lhY + 2.7, 0); island.add(twr);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
    stripe.position.set(1.8, lhY + 2.6, 0); island.add(stripe);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    bulb.position.set(1.8, lhY + 5.5, 0); island.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    cap.position.set(1.8, lhY + 6.1, 0); island.add(cap);

    const tMat = new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.8 });
    const trMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    [[-2.2, 1.2], [-0.4, -1.8], [4.8, 1.1], [6.2, -1.2], [-9.2, 2.2]].forEach(([tx, tz]) => {
      const ty = getIslY(tx, tz) - 0.35;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 6), trMat);
      trunk.position.set(tx, ty + 0.5, tz); island.add(trunk);
      const tr = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.3, 7), tMat);
      tr.position.set(tx, ty + 2.0, tz); island.add(tr);
    });
    gOcean.add(island);

    // Subtle glowing Aurora band behind the island
    const ac = document.createElement('canvas'); ac.width = 256; ac.height = 64;
    const actx = ac.getContext('2d');
    const ag = actx.createLinearGradient(0, 0, 256, 0);
    ag.addColorStop(0.0, 'rgba(0,229,255,0)'); ag.addColorStop(0.32, 'rgba(45,212,191,0.38)');
    ag.addColorStop(0.62, 'rgba(56,189,248,0.4)'); ag.addColorStop(0.84, 'rgba(167,139,250,0.28)');
    ag.addColorStop(1.0, 'rgba(0,229,255,0)');
    actx.fillStyle = ag; actx.fillRect(0, 0, 256, 64);
    const aurora = new THREE.Mesh(
      new THREE.PlaneGeometry(86, 16),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ac), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    );
    aurora.position.set(-8, 22, -52);
    gOcean.add(aurora);
  }

  function buildMarineLife() {
    const gFish = makeGroup('Marine_Life');
    const fGeo = new THREE.ConeGeometry(0.12, 0.46, 5); fGeo.rotateX(Math.PI / 2);
    fishMesh = new THREE.InstancedMesh(fGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x0c4a6e, emissiveIntensity: 0.45, roughness: 0.32 }), 96);
    fishData = [];
    const col = new THREE.Color();
    for (let i = 0; i < 96; i++) {
      const sc = i % 4;
      fishData.push({ r: 5.2 + sc * 2.5 + Math.random() * 2.0, y: -1.4 - sc * 1.25 + (Math.random() - 0.5) * 0.65, sp: 0.32 + Math.random() * 0.22, ang: Math.random() * Math.PI * 2, dir: sc % 2 === 1 ? -1 : 1, s: 0.78 + Math.random() * 0.6, ph: Math.random() * 6 });
      col.setHex(sc === 0 ? 0x00e5ff : sc === 1 ? 0xf97316 : sc === 2 ? 0x2dd4bf : 0x60a5fa);
      fishMesh.setColorAt(i, col);
    }
    if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;
    gFish.add(fishMesh);

    // Subtle glowing reef corals on the seafloor perimeter
    const coralCols = [0xf472b6, 0xa78bfa, 0x2dd4bf, 0xfb923c];
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 7.5 + Math.random() * 12;
      const cm = new THREE.MeshStandardMaterial({ color: coralCols[i % coralCols.length], emissive: coralCols[i % coralCols.length], emissiveIntensity: 0.24, roughness: 0.72 });
      const branch = new THREE.Mesh(new THREE.ConeGeometry(0.32 + Math.random() * 0.16, 1.0 + Math.random() * 0.9, 6), cm);
      branch.position.set(Math.cos(ang) * dist, -5.0, Math.sin(ang) * dist);
      gFish.add(branch);
    }
  }

  function buildShip() {
    shipGroup = makeGroup('Ship');
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 8.0), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 })); hull.position.y = 0.5; shipGroup.add(hull);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.42, 8.1), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 })); keel.position.y = -0.15; shipGroup.add(keel);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.6, 4), new THREE.MeshStandardMaterial({ color: 0x1e293b })); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, 0.42, 5.2); shipGroup.add(bow);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 3.0), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 })); cab.position.set(0, 1.8, 0.4); shipGroup.add(cab);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.3, 0.9), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); win.position.set(0, 2.15, 1.45); shipGroup.add(win);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 9.0), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
    wake.rotation.x = -Math.PI / 2; wake.position.set(0, 0.05, -8.5); shipGroup.add(wake);
  }

  function sampleWave(x, z) {
    const a = expState.ampCm * 0.115;
    return Math.sin(x * 0.4 - expState.phase) * a * 0.72 + Math.cos(z * 0.3 - expState.phase * 0.75) * a * 0.28;
  }

  function updatePowerCable(t) {
    const start = new THREE.Vector3(0.55, -0.1, 0).applyMatrix4(groups.Induction_Coil.matrixWorld);
    const anc = new THREE.Vector3(3.0, -3.55, 0.6);
    const sag = expState.cableFault ? 1.65 : 0.75;
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3((start.x + anc.x) * 0.45, start.y - sag + Math.sin(t * 2) * 0.06, 0.35),
      new THREE.Vector3(anc.x - 0.85, anc.y + 0.6, 0.45),
      anc,
    ]);
    const g = new THREE.TubeGeometry(curve, 22, 0.062, 8, false);
    if (!cableMesh) {
      cableMesh = tag(new THREE.Mesh(g, cableMat), 'Power_Cable');
      groups.Power_Cable.add(cableMesh);
    } else {
      cableMesh.geometry.dispose();
      cableMesh.geometry = g;
    }
    if (expState.cableFault) {
      const blink = Math.sin(t * 12) > 0;
      cableMat.color.setHex(blink ? 0xef4444 : 0x7f1d1d);
      cableMat.emissive.setHex(blink ? 0xef4444 : 0x450a0a);
    } else {
      cableMat.color.setHex(0x10b981);
      cableMat.emissive.setHex(0x065f46);
    }
  }

  function focusPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    cam.gTheta = p.theta; cam.gPhi = p.phi; cam.gRadius = p.radius;
    cam.gTarget.set(p.target[0], p.target[1], p.target[2]);
  }

  function getWorldCenter(id) {
    const g = groups[id];
    if (!g) return new THREE.Vector3();
    if (id === 'Power_Cable') return new THREE.Vector3(1.8, -2.0, 0.45);
    if (id === 'Signal_Cables') return new THREE.Vector3(-2.4, 2.0, 0.3);
    const v = new THREE.Vector3();
    g.getWorldPosition(v);
    if (id === 'Vertical_Rod' || id === 'Magnet_Assembly') v.y += -1.55;
    return v;
  }

  function selectComponent(id, shouldZoom) {
    expState.selectedId = id;
    const comp = Data.COMPONENT_MAP[id];
    selRing.visible = Boolean(comp);

    // Highlight matching connection paths & dim unrelated ones
    Object.keys(pathGroups).forEach((k) => {
      const pg = pathGroups[k];
      if (!pg) return;
      const active = !comp || comp.paths.includes(k);
      pg.children.forEach((ch) => {
        if (ch.material && ch.material.opacity !== undefined) {
          ch.material.transparent = true;
          ch.material.opacity = active ? 0.85 : 0.12;
        }
      });
    });

    const panel = $('inspector-panel');
    if (!comp) { panel && panel.classList.add('hidden'); return; }

    if (shouldZoom && comp.cameraPreset) focusPreset(comp.cameraPreset);
    if (panel) panel.classList.remove('hidden');

    setText('i-name', comp.name);
    setText('i-cat', comp.category);
    setText('i-loc', comp.location);
    setText('i-purpose', comp.purpose);
    setText('i-how', comp.howItWorks);
    setText('i-why', comp.whyNeeded);
    setText('i-input', comp.input);
    setText('i-output', comp.output);
    setText('i-principle', comp.principle);
    setText('i-failures', comp.failures);
    setText('i-inside', comp.explanation.inside);
    setText('i-measures', comp.explanation.measuresControls);
    setText('i-contrib', comp.explanation.contribution);
    setText('i-stops', comp.explanation.ifStops);

    const connBox = $('i-connections');
    if (connBox) {
      connBox.innerHTML = comp.connections.map((cid) => {
        const cm = Data.COMPONENT_MAP[cid];
        return `<button data-pick="${cid}" class="px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/35 text-[9px] font-mono text-cyan-200">${cm ? cm.shortName : cid}</button>`;
      }).join('');
      connBox.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => selectComponent(b.dataset.pick, true)));
    }
    document.querySelectorAll('.explorer-item').forEach((el) => el.classList.toggle('active-item', el.dataset.id === id));
  }

  // Project clickable info icons over every major 3D component
  let pinEls = [];
  function buildInfoPins() {
    const layer = $('info-pin-layer');
    if (!layer) return;
    layer.innerHTML = '';
    pinEls = Data.COMPONENTS.filter((c) => !['Signal_Cables', 'Upper_Mechanical_Assembly'].includes(c.id)).map((c) => {
      const btn = document.createElement('button');
      btn.className = 'info-pin';
      btn.innerHTML = `<span class="w-4 h-4 rounded-full bg-cyan-500/90 text-obsidian-950 font-bold text-[10px] inline-flex items-center justify-center">i</span><span class="hidden sm:inline">${c.shortName}</span>`;
      btn.title = `Inspect ${c.name}`;
      btn.addEventListener('click', () => selectComponent(c.id, true));
      layer.appendChild(btn);
      return { id: c.id, el: btn };
    });
  }

  function updateInfoPins() {
    const layer = $('info-pin-layer');
    if (!layer) return;
    layer.style.display = expState.showInfoPins ? 'block' : 'none';
    if (!expState.showInfoPins) return;
    const w = container.clientWidth, h = container.clientHeight;
    pinEls.forEach((p) => {
      const pos = getWorldCenter(p.id).project(camera);
      if (pos.z > 1 || pos.z < -1) { p.el.style.opacity = '0'; return; }
      p.el.style.opacity = '1';
      p.el.style.left = `${Math.max(40, Math.min(w - 40, (pos.x * 0.5 + 0.5) * w))}px`;
      p.el.style.top = `${Math.max(58, Math.min(h - 72, (-pos.y * 0.5 + 0.5) * h))}px`;
      p.el.classList.toggle('active-pin', expState.selectedId === p.id);
    });
  }

  // Induction scope canvas in WORKING PRINCIPLE tab
  let scopeHistAc = new Array(80).fill(0);
  let scopeHistDc = new Array(80).fill(0);
  function drawScope() {
    const sc = $('principle-scope');
    if (!sc || sc.offsetParent === null) return;
    const ctx = sc.getContext('2d'), w = sc.width, h = sc.height, mid = h / 2;
    ctx.fillStyle = '#040910'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
    const drawLine = (arr, color) => {
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / (arr.length - 1)) * w;
        const y = mid - (v / 10) * (h * 0.42);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    };
    drawLine(scopeHistAc, '#38bdf8');
    drawLine(scopeHistDc, '#10b981');
  }

  const dummy = new THREE.Object3D();
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (document.hidden) { lastMs = now; return; }
    const rawDt = lastMs ? Math.min(0.05, (now - lastMs) / 1000) : 0.016;
    lastMs = now;
    const simDt = expState.playing ? rawDt * expState.speed * (expState.slowMo ? 0.25 : 1.0) : 0;

    if (simDt > 0) {
      expState.elapsed += simDt;
      expState.phase += 2 * Math.PI * expState.freqHz * expState.waveSpeed * simDt;
    }

    // Orbit damping
    if (expState.autoRotate && !cam.dragging) cam.gTheta += rawDt * 0.12;
    const d = Math.min(1, rawDt * 6.5);
    cam.theta += (cam.gTheta - cam.theta) * d;
    cam.phi += (cam.gPhi - cam.phi) * d;
    cam.radius += (cam.gRadius - cam.radius) * d;
    cam.target.lerp(cam.gTarget, d);
    camera.position.set(
      cam.target.x + cam.radius * Math.sin(cam.phi) * Math.sin(cam.theta),
      cam.target.y + cam.radius * Math.cos(cam.phi),
      cam.target.z + cam.radius * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
    scene.fog.color.setHex(camera.position.y < -0.15 ? 0x03263e : 0x072b48);
    scene.fog.density = camera.position.y < -0.15 ? 0.048 : 0.011;

    // Ocean mesh
    const op = oceanGeo.attributes.position, oc = oceanGeo.attributes.color;
    for (let i = 0; i < op.count; i++) {
      const y = sampleWave(op.getX(i), op.getZ(i));
      op.setY(i, y);
      const foam = Math.max(0, Math.min(1, (y - 0.16) / 0.5));
      oc.setXYZ(i, 0.03 + foam * 0.62, 0.30 + foam * 0.52, 0.50 + foam * 0.42);
    }
    op.needsUpdate = true; oc.needsUpdate = true; oceanGeo.computeVertexNormals();

    // Synchronized Buoy, Rod, Magnets, and Damped Submerged Coil!
    const prevBuoyY = expState.buoyY;
    const targetY = sampleWave(0, 0);
    expState.buoyY += (targetY - expState.buoyY) * Math.min(1, rawDt * 12);
    const prevCoilY = expState.coilY;
    expState.coilY += (-1.65 + expState.buoyY * 0.22 - expState.coilY) * Math.min(1, rawDt * 3.2);
    const targetTilt = expState.tiltOverride !== null ? expState.tiltOverride : Math.cos(expState.phase) * expState.ampCm * 2.1;
    expState.tiltDeg += (targetTilt - expState.tiltDeg) * Math.min(1, rawDt * 6);

    groups.Floating_Buoy.position.y = expState.buoyY;
    groups.Floating_Buoy.rotation.z = (expState.tiltDeg * Math.PI) / 180;
    groups.Vertical_Rod.position.y = expState.buoyY;
    groups.Induction_Coil.position.y = expState.coilY;
    groups.Floating_Buoy.updateMatrixWorld(true);
    groups.Induction_Coil.updateMatrixWorld(true);

    // Relative velocity & conceptual Faraday AC/DC waveform
    if (simDt > 0) {
      expState.relVel = ((expState.buoyY - prevBuoyY) - (expState.coilY - prevCoilY)) / simDt * 10;
      expState.acV = Math.max(-9.5, Math.min(9.5, expState.relVel * 0.85));
      expState.dcV = expState.emergencyCutoff ? 0 : Math.max(0, Math.abs(expState.acV) - 0.5);
      scopeHistAc.shift(); scopeHistAc.push(expState.acV);
      scopeHistDc.shift(); scopeHistDc.push(expState.dcV);
    }

    // X-ray shells & magnetic flux lines
    buoyBodyMat.opacity = expState.xrayShells ? 0.34 : 1.0;
    coilOuterMat.opacity = expState.xrayShells ? 0.24 : 0.92;
    espLidMat.opacity = expState.xrayShells ? 0.14 : 0.32;
    fluxGroup.visible = expState.showFlux;
    const em = Math.min(1, Math.abs(expState.acV) / 6.0);
    coilCopperMat.emissiveIntensity = 0.35 + em * 1.45;
    fluxMats.forEach((m, i) => {
      m.opacity = 0.12 + em * 0.65 * (0.5 + 0.5 * Math.sin(expState.elapsed * 7 + i));
      m.color.setHex(expState.acV >= 0 ? 0x00e5ff : 0xa855f7);
    });

    // Sensor fault & cutoff relay visuals
    sonarConeMat.color.setHex(expState.sensorFault ? 0xef4444 : 0x00e5ff);
    sonarConeMat.opacity = expState.sensorFault ? (Math.sin(expState.elapsed * 10) > 0 ? 0.18 : 0.02) : 0.08 + 0.08 * Math.abs(Math.sin(expState.elapsed * 4));
    relayArm.rotation.x = expState.emergencyCutoff ? 0.58 : 0;
    loadLedMat.color.setHex(expState.emergencyCutoff ? 0xef4444 : 0x10b981);

    // Animated connection paths
    Object.values(pathGroups).forEach((pg) => { if (pg) pg.visible = expState.showPaths; });
    pathPulses.forEach((pp) => {
      if (expState.playing && !(pp.kind === 'electrical' && expState.emergencyCutoff)) {
        pp.t = (pp.t + simDt * pp.speed) % 1;
      }
      pp.mesh.position.copy(pp.curve.getPoint(pp.t));
    });

    updatePowerCable(expState.elapsed);

    // Marine life & Ship
    groups.Marine_Life.visible = expState.showMarineLife;
    if (expState.showMarineLife && fishMesh) {
      for (let i = 0; i < fishData.length; i++) {
        const f = fishData[i]; f.ang += f.sp * f.dir * (simDt || 0);
        const fx = Math.cos(f.ang) * f.r, fz = Math.sin(f.ang) * f.r, fy = f.y + Math.sin(expState.elapsed * 1.6 + f.ph) * 0.28;
        dummy.position.set(fx, fy, fz);
        dummy.lookAt(fx - Math.sin(f.ang) * f.dir, fy, fz + Math.cos(f.ang) * f.dir);
        dummy.scale.setScalar(f.s); dummy.updateMatrix();
        fishMesh.setMatrixAt(i, dummy.matrix);
      }
      fishMesh.instanceMatrix.needsUpdate = true;
    }

    groups.Ship.visible = expState.showShip;
    if (expState.showShip) {
      shipAngle += (simDt || 0) * 0.09;
      const sx = Math.cos(shipAngle) * 28, sz = Math.sin(shipAngle) * 24;
      shipGroup.position.set(sx, sampleWave(sx, sz), sz);
      shipGroup.rotation.y = Math.atan2(-Math.sin(shipAngle) * 28, Math.cos(shipAngle) * 24);
    }

    // Bubbles & light rays
    for (let i = 0; i < bubbleArr.length / 3; i++) {
      bubbleArr[i * 3 + 1] += rawDt * (0.4 + (i % 4) * 0.12);
      if (bubbleArr[i * 3 + 1] > -0.15) bubbleArr[i * 3 + 1] = -3.7;
    }
    bubblesPoints.geometry.attributes.position.needsUpdate = true;
    lightRays.rotation.y = Math.sin(expState.elapsed * 0.16) * 0.08;

    if (selRing.visible && expState.selectedId) {
      selRing.position.copy(getWorldCenter(expState.selectedId));
      const s = 0.85 + 0.18 * Math.sin(expState.elapsed * 5);
      selRing.scale.set(s, s, s);
    }

    // Live UI readouts
    setText('zoom-pct-label', `${Math.round((13.8 / Math.max(1, cam.gRadius)) * 100)}%`);
    const zs = $('slider-zoom'); if (zs && document.activeElement !== zs) zs.value = cam.gRadius.toFixed(1);
    setText('pr-rel-vel', `${expState.relVel.toFixed(1)} cm/s`);
    setText('pr-ac-v', `${expState.acV.toFixed(2)} V`);
    setText('pr-dc-v', `${expState.dcV.toFixed(2)} V`);
    drawScope();

    updateInfoPins();
    renderer.render(scene, camera);
  }

  function setNav(nav) {
    expState.activeNav = nav;
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.className = b.dataset.nav === nav
        ? 'nav-btn px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-[#00E5FF] text-obsidian-950 transition'
        : 'nav-btn px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 transition';
    });
    ['EXPLORER', 'WORKFLOW', 'PRINCIPLE', 'WAVE', 'EMERGENCY'].forEach((k) => {
      const el = $(`panel-${k}`);
      if (el) el.classList.toggle('hidden', k !== nav);
    });
  }

  function renderExplorerList(filter) {
    const q = (filter || '').toLowerCase();
    const el = $('explorer-list');
    if (!el) return;
    el.innerHTML = Data.COMPONENTS.filter((c) => !q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
      .map((c) => `<button data-id="${c.id}" class="explorer-item w-full text-left p-2 rounded-lg bg-obsidian-950/90 hover:bg-cyan-500/15 border border-slate-800 hover:border-cyan-400/45 transition ${expState.selectedId === c.id ? 'active-item' : ''}">
        <div class="text-[11px] font-semibold text-white">${c.name}</div>
        <div class="text-[9px] font-mono text-cyan-300/80">${c.category}</div>
      </button>`).join('');
    el.querySelectorAll('.explorer-item').forEach((btn) => btn.addEventListener('click', () => selectComponent(btn.dataset.id, true)));
  }

  function renderWorkflowStep(idx) {
    expState.workflowIdx = (idx + Data.WORKFLOW_STEPS.length) % Data.WORKFLOW_STEPS.length;
    const s = Data.WORKFLOW_STEPS[expState.workflowIdx];
    setText('wf-step-num', `STEP ${s.step} / ${Data.WORKFLOW_STEPS.length}`);
    setText('wf-step-title', s.title);
    setText('wf-step-desc', s.desc);
    selectComponent(s.component, true);
  }

  function applyWaveScenario(key) {
    const s = Data.WAVE_SCENARIOS[key];
    if (!s) return;
    expState.scenario = key;
    expState.ampCm = s.ampCm; expState.freqHz = s.freqHz; expState.waveSpeed = s.speed;
    setText('wave-status-text', `${s.label.toUpperCase()} — ${s.note}`);
    const box = $('wave-status-box');
    if (box) box.className = s.warn ? 'text-[10px] font-mono rounded p-2 bg-amber-500/20 text-amber-200 border border-amber-400/50' : 'text-[10px] font-mono rounded p-2 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    document.querySelectorAll('.wave-btn').forEach((b) => b.classList.toggle('active-wave', b.dataset.wave === key));
  }

  function applyEmergencyDemo(key) {
    const em = Data.EMERGENCY_DEMOS[key];
    if (!em) return;
    expState.emergencyKey = key;
    applyWaveScenario(em.apply.scenario);
    expState.tiltOverride = em.apply.tiltOverride;
    expState.cableFault = em.apply.cableFault;
    expState.sensorFault = em.apply.sensorFault;
    expState.emergencyCutoff = em.apply.cutoff;
    setText('em-status-badge', em.severity);
    setText('em-response-text', em.response);
    const badge = $('em-status-badge');
    if (badge) badge.className = em.severity === 'WARNING' ? 'px-2 py-0.5 rounded text-[9px] font-bold bg-amber-500/25 text-amber-200 border border-amber-400/60' : 'px-2 py-0.5 rounded text-[9px] font-bold bg-red-500/25 text-red-200 border border-red-400/60 animate-pulse';
    selectComponent(em.component, true);
  }

  function resetEmergency() {
    expState.emergencyKey = null;
    expState.tiltOverride = null;
    expState.cableFault = false;
    expState.sensorFault = false;
    expState.emergencyCutoff = false;
    applyWaveScenario('NORMAL');
    setText('em-status-badge', 'NORMAL');
    setText('em-response-text', 'All components operating normally (simulated values).');
    const badge = $('em-status-badge');
    if (badge) badge.className = 'px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  }

  function bindControls() {
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    canvas.addEventListener('mousedown', (e) => { cam.dragging = true; cam.panning = e.button === 2 || e.shiftKey; cam.moved = false; cam.px = e.clientX; cam.py = e.clientY; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mouseup', () => { cam.dragging = false; cam.panning = false; });
    window.addEventListener('mousemove', (e) => {
      if (!cam.dragging) return;
      const dx = e.clientX - cam.px, dy = e.clientY - cam.py;
      if (Math.hypot(dx, dy) > 3) cam.moved = true;
      cam.px = e.clientX; cam.py = e.clientY;
      if (cam.panning) {
        const s = cam.radius * 0.0014;
        cam.gTarget.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), -dx * s);
        cam.gTarget.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1), dy * s);
      } else {
        cam.gTheta -= dx * 0.0068;
        cam.gPhi = Math.max(0.14, Math.min(Math.PI - 0.16, cam.gPhi - dy * 0.0068));
      }
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.gRadius = Math.max(cam.minR, Math.min(cam.maxR, cam.gRadius + e.deltaY * 0.01)); }, { passive: false });
    canvas.addEventListener('click', (e) => {
      if (cam.moved) return;
      const r = canvas.getBoundingClientRect();
      ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const hits = ray.intersectObjects(inspectMeshes, false);
      if (hits.length) selectComponent(hits[0].object.userData.componentId, false);
    });
    canvas.addEventListener('dblclick', (e) => {
      const r = canvas.getBoundingClientRect();
      ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const hits = ray.intersectObjects(inspectMeshes, false);
      if (hits.length) selectComponent(hits[0].object.userData.componentId, true);
    });

    // Navigation & Presets
    document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => setNav(b.dataset.nav)));
    document.querySelectorAll('.cam-btn').forEach((b) => b.addEventListener('click', () => focusPreset(b.dataset.cam)));
    $('btn-reset-view')?.addEventListener('click', () => { selectComponent(null, false); focusPreset('FULL'); });
    $('btn-close-inspector')?.addEventListener('click', () => selectComponent(null, false));
    $('btn-zoom-selected')?.addEventListener('click', () => { const c = Data.COMPONENT_MAP[expState.selectedId]; if (c) focusPreset(c.cameraPreset); });

    // Vertical Zoom Bar
    $('btn-zoom-in')?.addEventListener('click', () => { cam.gRadius = Math.max(cam.minR, cam.gRadius * 0.78); });
    $('btn-zoom-out')?.addEventListener('click', () => { cam.gRadius = Math.min(cam.maxR, cam.gRadius * 1.28); });
    $('slider-zoom')?.addEventListener('input', (e) => { cam.gRadius = parseFloat(e.target.value); });
    $('btn-zoom-reset')?.addEventListener('click', () => focusPreset('FULL'));

    // Toggles
    $('btn-play')?.addEventListener('click', () => { expState.playing = !expState.playing; setText('btn-play', expState.playing ? 'PAUSE' : 'PLAY'); });
    $('btn-slowmo')?.addEventListener('click', () => { expState.slowMo = !expState.slowMo; $('btn-slowmo').classList.toggle('bg-cyan-500/30', expState.slowMo); setText('btn-slowmo', expState.slowMo ? 'SLOW-MO: ON' : 'SLOW-MO'); });
    $('btn-autorot')?.addEventListener('click', () => { expState.autoRotate = !expState.autoRotate; setText('btn-autorot', `ORBIT: ${expState.autoRotate ? 'ON' : 'OFF'}`); });
    $('btn-xray')?.addEventListener('click', () => { expState.xrayShells = !expState.xrayShells; setText('btn-xray', `X-RAY: ${expState.xrayShells ? 'ON' : 'OFF'}`); });
    $('toggle-fish')?.addEventListener('change', (e) => { expState.showMarineLife = e.target.checked; });
    $('toggle-ship')?.addEventListener('change', (e) => { expState.showShip = e.target.checked; });
    $('toggle-paths')?.addEventListener('change', (e) => { expState.showPaths = e.target.checked; });
    $('toggle-flux')?.addEventListener('change', (e) => { expState.showFlux = e.target.checked; });
    $('toggle-pins')?.addEventListener('change', (e) => { expState.showInfoPins = e.target.checked; });
    $('wave-speed-slider')?.addEventListener('input', (e) => { expState.speed = parseFloat(e.target.value); setText('wave-speed-val', `${expState.speed.toFixed(2)}×`); });

    // Search Explorer
    $('explorer-search')?.addEventListener('input', (e) => renderExplorerList(e.target.value));

    // Workflow Steps
    $('wf-prev')?.addEventListener('click', () => renderWorkflowStep(expState.workflowIdx - 1));
    $('wf-next')?.addEventListener('click', () => renderWorkflowStep(expState.workflowIdx + 1));

    // Wave Scenarios & Emergency Demos
    document.querySelectorAll('.wave-btn').forEach((b) => b.addEventListener('click', () => applyWaveScenario(b.dataset.wave)));
    document.querySelectorAll('.em-btn').forEach((b) => b.addEventListener('click', () => applyEmergencyDemo(b.dataset.em)));
    $('btn-em-reset')?.addEventListener('click', resetEmergency);
  }

  function resize() {
    if (!renderer || !container) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function boot() {
    container = $('explorer-viewport');
    canvas = $('explorer-canvas');
    if (!global.THREE) { $('webgl-fallback')?.classList.remove('hidden'); return; }
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (_) {
      $('webgl-fallback')?.classList.remove('hidden'); return;
    }
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x072b48);
    scene.fog = new THREE.FogExp2(0x072b48, 0.011);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);

    buildScene();
    buildInfoPins();
    renderExplorerList('');
    bindControls();
    applyWaveScenario('NORMAL');
    resize();
    global.addEventListener('resize', resize);
    lastMs = performance.now();
    rafId = requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
