/**
 * WAVEGUARD Mega-Scale Offshore WEC AR & Concept Lab (Three.js r128)
 * Visualizes 4 gigantic unbuilt ocean mechanical-to-electrical energy megastructures
 * scaled in real physical meters (1.8 m human silhouette on deck for visceral scale!),
 * driven by live Open-Meteo Marine wave flux (with explicit fallback labeling) and
 * supporting one-click GLTFExporter binary `.glb` export into `<model-viewer>` WebAR.
 */
(function () {
  'use strict';

  // Sync light/dark theme from main WaveGuard app
  try {
    const saved = localStorage.getItem('waveguard-theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch (_) {}
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';

  const PORTS = [
    { id: 'INMAA', name: 'Chennai Port (Bay of Bengal)', lat: 13.0844, lon: 80.2899, refHs: 1.4, refTp: 8.2 },
    { id: 'INVTZ', name: 'Visakhapatnam Port', lat: 17.6983, lon: 83.2786, refHs: 1.7, refTp: 8.8 },
    { id: 'INPRT', name: 'Paradip Port', lat: 20.2654, lon: 86.6763, refHs: 1.9, refTp: 9.0 },
    { id: 'INIXZ', name: 'Port Blair (Andaman Sea)', lat: 11.6683, lon: 92.7378, refHs: 2.2, refTp: 10.1 },
    { id: 'LKCMB', name: 'Port of Colombo (Indian Ocean)', lat: 6.9528, lon: 79.8447, refHs: 2.4, refTp: 10.8 },
    { id: 'INCOK', name: 'Kochi Port (Arabian Sea)', lat: 9.9676, lon: 76.2682, refHs: 2.0, refTp: 9.6 },
    { id: 'INNSA', name: 'JNPT Mumbai (Arabian Sea)', lat: 18.9500, lon: 72.9500, refHs: 1.8, refTp: 9.0 },
  ];

  const ARCH_META = {
    tower: {
      label: 'Mega WAVEGUARD Tower',
      units: 1,
      captureWidthM: 24,
      efficiency: 0.34,
      ratedMw: 2.0,
      steelTonnes: 620,
      desc: 'Full-scale 24×12 m white rectangular pontoon driving a 42 m submerged vertical linear-induction column with 8 glowing coil stacks and 4 deep-sea catenary moorings.',
    },
    farm: {
      label: '12-Unit Hex Ocean Farm',
      units: 12,
      captureWidthM: 24,
      efficiency: 0.33,
      ratedMw: 24.0,
      steelTonnes: 7440,
      desc: '300 m-wide hexagonal offshore array of 12 synchronized WAVEGUARD Mega Towers feeding a pressurized -58 m subsea transformer hub and armored 33 kV coastal export cable.',
    },
    owc: {
      label: 'Harbor Breakwater OWC',
      units: 6,
      captureWidthM: 18,
      efficiency: 0.38,
      ratedMw: 8.0,
      steelTonnes: 4800,
      desc: '110 m concrete harbor breakwater wall (Chennai/Ennore style) with 6 pneumatic oscillating-water-column chambers forcing pressurized air through Wells turbines.',
    },
    desal: {
      label: 'Abyssal Surge + Desal Pod',
      units: 1,
      captureWidthM: 32,
      efficiency: 0.36,
      ratedMw: 5.0,
      steelTonnes: 1450,
      desc: '52 m deep-ocean dual-mode converter pairing giant linear wave induction with pressurized subsea reverse-osmosis desalination pods producing grid power and fresh water.',
    },
  };

  const SEA_STATES = {
    calm: { hsScale: 0.55, speed: 0.7, amp: 0.85, fogDensity: 0.0022 },
    normal: { hsScale: 1.0, speed: 1.15, amp: 2.3, fogDensity: 0.0028 },
    cyclone: { hsScale: 2.3, speed: 2.2, amp: 6.4, fogDensity: 0.0052 },
  };

  const state = {
    arch: 'tower',
    sea: 'normal',
    survivalLock: false,
    xray: false,
    hs: PORTS[0].refHs,
    tp: PORTS[0].refTp,
    sourceLabel: 'REFERENCE',
    lastGlbUrl: null,
  };

  // ─── Three.js Scene Setup ──────────────────────────────────────────────────
  const root = document.getElementById('scene-root');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(isLight ? 0xcbe6fb : 0x030c1a);
  scene.fog = new THREE.FogExp2(isLight ? 0xcbe6fb : 0x05182e, 0.0028);

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.2, 900);
  camera.position.set(58, 22, 68);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  root.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 4;
  controls.maxDistance = 360;
  controls.target.set(0, -4, 0);

  // Lighting
  scene.add(new THREE.HemisphereLight(isLight ? 0xe0f2fe : 0x7dd3fc, 0x062038, isLight ? 1.15 : 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, isLight ? 1.35 : 1.15);
  sun.position.set(95, 130, 80);
  sun.castShadow = true;
  scene.add(sun);

  const underLight = new THREE.PointLight(0x00e5ff, 2.2, 180);
  underLight.position.set(0, -32, 0);
  scene.add(underLight);

  // Animated Open Ocean Surface (excluded from .glb export so AR shows just the machine!)
  const oceanGeo = new THREE.PlaneGeometry(520, 520, 72, 72);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: isLight ? 0x0284c7 : 0x063b63,
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: isLight ? 0.62 : 0.56,
    side: THREE.DoubleSide,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  scene.add(oceanMesh);

  // Seabed Floor at -60 m
  const seabedGeo = new THREE.PlaneGeometry(520, 520, 24, 24);
  seabedGeo.rotateX(-Math.PI / 2);
  const seabedMat = new THREE.MeshStandardMaterial({
    color: isLight ? 0x1e3a5f : 0x07192c,
    roughness: 0.95,
  });
  const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
  seabedMesh.position.y = -60;
  scene.add(seabedMesh);

  // Shared materials (toggleable X-ray translucency)
  const hullMaterials = [];
  const coilMaterials = [];
  const cableMaterials = [];
  const animatedParts = {
    buoys: [],
    magnets: [],
    waterCols: [],
    turbineRings: [],
    rovGroup: null,
  };

  function makeHullMat(hex, opacity = 1.0) {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.35,
      metalness: 0.25,
      transparent: true,
      opacity,
    });
    hullMaterials.push({ mat: m, baseOpacity: opacity });
    return m;
  }

  function makeCoilMat(hex) {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.6,
    });
    coilMaterials.push(m);
    return m;
  }

  function makeCableMat(hex) {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    cableMaterials.push(m);
    return m;
  }

  /** Tiny 1.8 m human silhouette standing on the deck for unmistakable jaw-dropping scale! */
  function createHumanFigure() {
    const g = new THREE.Group();
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.3 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    legs.position.y = 0.45;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.62, 8), vestMat);
    torso.position.y = 1.18;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), headMat);
    head.position.y = 1.66;
    g.add(legs, torso, head);
    g.name = 'Scale_Human_1.8m';
    return g;
  }

  /** Build one full-scale white rectangular WAVEGUARD Mega Tower (24×12 m pontoon, 42 m column) */
  function createMegaTowerUnit(scale = 1.0, addHuman = true) {
    const unit = new THREE.Group();
    unit.scale.setScalar(scale);

    // Floating white rectangular pontoon assembly (moves with waves!)
    const floatGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(24, 5.5, 12), makeHullMat(0xf1f5f9, 1.0));
    hull.position.y = 1.5;
    hull.castShadow = true;
    const deckRail = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.45, 12.4), makeHullMat(0x0ea5e9, 0.95));
    deckRail.position.y = 4.4;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.4), makeHullMat(0x0f172a, 1.0));
    cabin.position.set(7.5, 5.8, 0);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), makeCoilMat(0xf59e0b));
    beacon.position.set(7.5, 7.9, 0);
    floatGroup.add(hull, deckRail, cabin, beacon);
    if (addHuman) {
      const human = createHumanFigure();
      human.position.set(-4.5, 4.25, 2.2);
      floatGroup.add(human);
    }

    // Upper collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 3.2, 24), makeHullMat(0x334155, 1.0));
    collar.position.y = -2.4;
    floatGroup.add(collar);

    // Giant central magnet core shaft moving vertically inside the submerged coils
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 34, 18), makeHullMat(0xe2e8f0, 1.0));
    rod.position.y = -18;
    const magnetCore = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 11, 20), makeCoilMat(0xf43f5e));
    magnetCore.position.y = -22;
    floatGroup.add(rod, magnetCore);

    unit.add(floatGroup);
    animatedParts.buoys.push({ group: floatGroup, baseY: 0, phase: Math.random() * Math.PI * 2 });
    animatedParts.magnets.push(magnetCore);

    // Submerged 42 m induction coil column (anchored vertically toward seabed)
    const housingOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 36, 24, 1, true), makeHullMat(0x0f2744, 0.72));
    housingOuter.position.y = -23;
    unit.add(housingOuter);

    for (let i = 0; i < 8; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.48, 12, 32), makeCoilMat(i % 2 === 0 ? 0x00e5ff : 0x2dd4bf));
      coil.rotation.x = Math.PI / 2;
      coil.position.y = -9 - i * 3.8;
      unit.add(coil);
    }

    // Lower seabed anchor foot
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 6.2, 3.2, 24), makeHullMat(0x1e293b, 1.0));
    baseFoot.position.y = -42;
    unit.add(baseFoot);

    // 4 catenary mooring lines down to seabed (-60 m)
    const anchorPts = [
      [-28, -60, -20],
      [28, -60, -20],
      [-28, -60, 20],
      [28, -60, 20],
    ];
    for (const [ax, ay, az] of anchorPts) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax > 0 ? 11 : -11, -1.2, az > 0 ? 5.5 : -5.5),
        new THREE.Vector3(ax * 0.55, -34, az * 0.55),
        new THREE.Vector3(ax, ay, az),
      ]);
      unit.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.22, 6, false), makeHullMat(0x64748b, 0.9)));
    }
    return unit;
  }

  /** Central pressurized subsea transformer hub at -58 m */
  function createSubseaHub() {
    const hub = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(9, 10.5, 6.5, 12), makeHullMat(0x0f2744, 1.0));
    body.position.y = -56.5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), makeCoilMat(0x00e5ff));
    dome.position.y = -53.2;
    dome.material.transparent = true;
    dome.material.opacity = 0.6;
    hub.add(body, dome);

    // Tiny ROV maintenance drone orbiting hub
    const rov = new THREE.Group();
    const rovBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 1.8), makeHullMat(0xfacc15, 1.0));
    const rovLight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), makeCoilMat(0xffffff));
    rovLight.position.set(1.4, 0, 0);
    rov.add(rovBox, rovLight);
    rov.position.set(18, -48, 0);
    hub.add(rov);
    animatedParts.rovGroup = rov;
    return hub;
  }

  function buildCable(p1, p2, midY, hex = 0x00e5ff, radius = 0.36) {
    const curve = new THREE.CatmullRomCurve3([
      p1,
      new THREE.Vector3((p1.x + p2.x) * 0.5, midY, (p1.z + p2.z) * 0.5),
      p2,
    ]);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), makeCableMat(hex));
  }

  const activeModelGroup = new THREE.Group();
  activeModelGroup.name = 'WAVEGUARD_MEGA_STRUCTURE';
  scene.add(activeModelGroup);

  function clearGroup(grp) {
    while (grp.children.length > 0) {
      const ch = grp.children[0];
      grp.remove(ch);
    }
    hullMaterials.length = 0;
    coilMaterials.length = 0;
    cableMaterials.length = 0;
    animatedParts.buoys.length = 0;
    animatedParts.magnets.length = 0;
    animatedParts.waterCols.length = 0;
    animatedParts.turbineRings.length = 0;
    animatedParts.rovGroup = null;
  }

  function buildArchitecture(archId) {
    clearGroup(activeModelGroup);

    if (archId === 'tower') {
      const tower = createMegaTowerUnit(1.0, true);
      activeModelGroup.add(tower);
      activeModelGroup.add(createSubseaHub());
      activeModelGroup.add(buildCable(new THREE.Vector3(0, -42, 0), new THREE.Vector3(0, -54, 0), -49, 0x00e5ff, 0.48));
      activeModelGroup.add(buildCable(new THREE.Vector3(9, -58, 0), new THREE.Vector3(145, -58.5, 45), -58.8, 0x2dd4bf, 0.65));
    } else if (archId === 'farm') {
      const hub = createSubseaHub();
      activeModelGroup.add(hub);
      // Two concentric hexagonal rings = 12 full-scale Mega Towers!
      const positions = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        positions.push([Math.cos(a) * 58, Math.sin(a) * 58]);
        positions.push([Math.cos(a + Math.PI / 6) * 112, Math.sin(a + Math.PI / 6) * 112]);
      }
      positions.forEach(([px, pz], idx) => {
        const t = createMegaTowerUnit(0.85, idx === 0);
        t.position.set(px, 0, pz);
        activeModelGroup.add(t);
        activeModelGroup.add(buildCable(new THREE.Vector3(px, -36, pz), new THREE.Vector3(0, -55, 0), -54, idx % 2 ? 0x00e5ff : 0x2dd4bf, 0.36));
      });
      activeModelGroup.add(buildCable(new THREE.Vector3(0, -58, 0), new THREE.Vector3(0, -58.5, 210), -58.6, 0xf59e0b, 0.9));
    } else if (archId === 'owc') {
      // 110 m Concrete Harbor Breakwater Wall with 6 Pneumatic Air Chambers
      const baseWall = new THREE.Mesh(new THREE.BoxGeometry(110, 26, 20), makeHullMat(0x64748b, 0.96));
      baseWall.position.y = -3;
      activeModelGroup.add(baseWall);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(112, 2.2, 22), makeHullMat(0x94a3b8, 1.0));
      deck.position.y = 10.6;
      activeModelGroup.add(deck);

      const human = createHumanFigure();
      human.position.set(-48, 11.7, 6);
      activeModelGroup.add(human);

      for (let i = 0; i < 6; i++) {
        const cx = -45 + i * 18;
        const chamber = new THREE.Mesh(new THREE.BoxGeometry(13.5, 16, 13), makeHullMat(0x0f2744, 0.65));
        chamber.position.set(cx, 1, 5.5);
        const waterSlug = new THREE.Mesh(new THREE.BoxGeometry(11.8, 11, 10.5), makeCoilMat(0x0ea5e9));
        waterSlug.position.set(cx, -2, 5.2);
        waterSlug.material.transparent = true;
        waterSlug.material.opacity = 0.65;
        const duct = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 12, 20), makeHullMat(0xe2e8f0, 0.9));
        duct.position.set(cx, 16.5, 0);
        const turbine = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.45, 10, 24), makeCoilMat(i % 2 ? 0x00e5ff : 0x2dd4bf));
        turbine.rotation.x = Math.PI / 2;
        turbine.position.set(cx, 20.5, 0);
        activeModelGroup.add(chamber, waterSlug, duct, turbine);
        animatedParts.waterCols.push({ mesh: waterSlug, phase: i * 0.55 });
        animatedParts.turbineRings.push(turbine);
      }
      activeModelGroup.add(buildCable(new THREE.Vector3(55, 8, -9), new THREE.Vector3(120, -10, -40), 2, 0x00e5ff, 0.6));
    } else if (archId === 'desal') {
      // Abyssal Surge + Reverse-Osmosis Desalination Pod (52 m dual-purpose megastructure)
      const tower = createMegaTowerUnit(1.25, true);
      activeModelGroup.add(tower);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 18, 20), makeHullMat(0x0ea5e9, 0.85));
        tank.position.set(Math.cos(a) * 14, -29, Math.sin(a) * 14);
        const pipe = buildCable(
          new THREE.Vector3(Math.cos(a) * 14, -20, Math.sin(a) * 14),
          new THREE.Vector3(0, -16, 0),
          -18,
          0x2dd4bf,
          0.55
        );
        activeModelGroup.add(tank, pipe);
      }
      activeModelGroup.add(createSubseaHub());
      activeModelGroup.add(buildCable(new THREE.Vector3(0, -56, 0), new THREE.Vector3(140, -58, 0), -57, 0x38bdf8, 0.72));
    }

    applyXrayState();
    updateSizerStats();
  }

  function applyXrayState() {
    hullMaterials.forEach(({ mat, baseOpacity }) => {
      mat.opacity = state.xray ? Math.min(0.28, baseOpacity * 0.3) : baseOpacity;
      mat.depthWrite = !state.xray;
    });
  }

  function setCameraPreset(preset) {
    if (preset === 'human') {
      camera.position.set(-10, 6.2, 11);
      controls.target.set(0, 2.5, -2);
    } else if (preset === 'subsea') {
      camera.position.set(42, -46, 52);
      controls.target.set(0, -50, 0);
    } else if (preset === 'aerial') {
      camera.position.set(0, 145, 165);
      controls.target.set(0, -10, 0);
    } else {
      const far = state.arch === 'farm' ? 145 : state.arch === 'owc' ? 112 : 68;
      camera.position.set(far * 0.85, far * 0.34, far);
      controls.target.set(0, -8, 0);
    }
    controls.update();
  }

  // ─── Physics-Informed Conceptual Power Sizer ───────────────────────────────
  function updateSizerStats() {
    const meta = ARCH_META[state.arch];
    const sea = SEA_STATES[state.sea];
    const effHs = state.hs * sea.hsScale;
    const waveFluxKwM = 0.49 * effHs * effHs * state.tp;
    const rawMw = (waveFluxKwM * meta.captureWidthM * meta.efficiency * meta.units) / 1000;
    const clampedMw = state.survivalLock ? 0 : Math.min(meta.ratedMw, rawMw);
    const annualMwh = clampedMw * 8760 * 0.36; // 36% conceptual capacity factor
    const homes = Math.round((annualMwh * 1000) / 3600);
    const co2 = Math.round(annualMwh * 0.72);

    document.getElementById('stat-flux').textContent = waveFluxKwM.toFixed(1);
    document.getElementById('stat-mw').textContent = clampedMw.toFixed(2);
    document.getElementById('stat-mwh').textContent = Math.round(annualMwh).toLocaleString();
    document.getElementById('stat-homes').textContent = homes.toLocaleString();
    document.getElementById('stat-co2').textContent = co2.toLocaleString();
    document.getElementById('stat-steel').textContent = meta.steelTonnes.toLocaleString();
    document.getElementById('stat-hs').textContent = `Hs ${effHs.toFixed(2)} m`;
    document.getElementById('stat-tp').textContent = `Tp ${state.tp.toFixed(1)} s`;
    document.getElementById('arch-desc').textContent = meta.desc;

    const st = document.getElementById('btn-status');
    if (state.survivalLock) {
      st.textContent = 'STATUS: SURVIVAL LOCK (SAFE)';
    } else if (state.sea === 'cyclone') {
      st.textContent = 'STATUS: EXTREME SURGE WARNING';
    } else {
      st.textContent = `STATUS: GENERATING (${clampedMw.toFixed(2)} MW)`;
    }
  }

  async function fetchPortWave(port) {
    const srcEl = document.getElementById('site-source');
    try {
      const apiBase = `${location.protocol}//${location.hostname || 'localhost'}:8008`;
      const resp = await fetch(`${apiBase}/api/ocean/waves?lat=${port.lat}&lon=${port.lon}&forecast_days=1`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const pt = data?.current || (Array.isArray(data?.hourly) ? data.hourly[0] : null);
      if (pt && Number.isFinite(pt.significant_wave_height_m) && Number.isFinite(pt.wave_period_s)) {
        state.hs = Math.max(0.4, pt.significant_wave_height_m);
        state.tp = Math.max(4.0, pt.wave_period_s);
        state.sourceLabel = 'LIVE OPEN-METEO';
        srcEl.textContent = `Live Open-Meteo Marine: Hs ${state.hs.toFixed(2)} m, Tp ${state.tp.toFixed(1)} s`;
        updateSizerStats();
        return;
      }
      throw new Error('No wave fields');
    } catch (_) {
      state.hs = port.refHs;
      state.tp = port.refTp;
      state.sourceLabel = 'REFERENCE';
      srcEl.textContent = `Offline reference wave state (Hs ${port.refHs} m, Tp ${port.refTp} s — conceptual)`;
      updateSizerStats();
    }
  }

  // ─── GLTFExporter -> Binary .GLB for Real WebAR `<model-viewer>` ───────────
  function exportActiveGlb(callback) {
    if (!THREE.GLTFExporter) {
      alert('GLTFExporter failed to load from CDN.');
      return;
    }
    const exporter = new THREE.GLTFExporter();
    exporter.parse(
      activeModelGroup,
      (result) => {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        if (state.lastGlbUrl) URL.revokeObjectURL(state.lastGlbUrl);
        state.lastGlbUrl = URL.createObjectURL(blob);
        callback(state.lastGlbUrl, blob.size);
      },
      { binary: true, onlyVisible: true }
    );
  }

  function downloadGlb(url) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `waveguard-mega-${state.arch}.glb`;
    a.click();
  }

  // ─── UI Wiring ─────────────────────────────────────────────────────────────
  const siteSel = document.getElementById('site-select');
  PORTS.forEach((p) => {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = `${p.id} — ${p.name}`;
    siteSel.appendChild(o);
  });
  siteSel.addEventListener('change', () => {
    const p = PORTS.find((x) => x.id === siteSel.value) || PORTS[0];
    fetchPortWave(p);
  });

  document.querySelectorAll('.arch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.arch-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.arch = btn.dataset.arch;
      buildArchitecture(state.arch);
      setCameraPreset('hero');
    });
  });

  document.querySelectorAll('.sea-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sea-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.sea = btn.dataset.sea;
      scene.fog.density = SEA_STATES[state.sea].fogDensity;
      updateSizerStats();
    });
  });

  document.getElementById('btn-survival').addEventListener('click', (e) => {
    state.survivalLock = !state.survivalLock;
    e.currentTarget.classList.toggle('active', state.survivalLock);
    updateSizerStats();
  });

  document.getElementById('btn-xray').addEventListener('click', (e) => {
    state.xray = !state.xray;
    e.currentTarget.classList.toggle('active', state.xray);
    applyXrayState();
  });

  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setCameraPreset(btn.dataset.cam);
    });
  });

  const arModal = document.getElementById('ar-modal');
  const mv = document.getElementById('ar-model-viewer');
  document.getElementById('btn-ar').addEventListener('click', () => {
    arModal.classList.add('open');
    document.getElementById('ar-note').textContent = 'Generating binary .GLB from live 3D megastructure...';
    exportActiveGlb((url, bytes) => {
      mv.setAttribute('src', url);
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      document.getElementById('ar-note').textContent = `Ready (${mb} MB .GLB). Tap AR icon on Android/iOS over HTTPS, or download .GLB for offline AR viewers.`;
    });
  });
  document.getElementById('btn-glb').addEventListener('click', () => {
    exportActiveGlb((url) => downloadGlb(url));
  });
  document.getElementById('btn-ar-download').addEventListener('click', () => {
    if (state.lastGlbUrl) downloadGlb(state.lastGlbUrl);
    else exportActiveGlb((url) => downloadGlb(url));
  });
  document.getElementById('btn-close-ar').addEventListener('click', () => arModal.classList.remove('open'));

  // ─── Animation Loop ────────────────────────────────────────────────────────
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const sea = SEA_STATES[state.sea];
    const amp = sea.amp;
    const spd = sea.speed;

    // Animated ocean surface vertices
    const pos = oceanGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const y =
        Math.sin(vx * 0.045 + t * spd * 1.4) * amp * 0.65 +
        Math.cos(vz * 0.055 - t * spd * 1.1) * amp * 0.35;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    oceanGeo.computeVertexNormals();

    // Heave & lock giant floating pontoons
    const lockDrop = state.survivalLock ? -9.5 : 0;
    animatedParts.buoys.forEach((b) => {
      const heave = state.survivalLock
        ? 0.25 * Math.sin(t * 0.6 + b.phase)
        : Math.sin(t * spd * 1.35 + b.phase) * amp * 0.72;
      b.group.position.y += (lockDrop + heave - b.group.position.y) * 0.08;
      b.group.rotation.z = state.survivalLock ? 0 : Math.cos(t * spd * 1.1 + b.phase) * amp * 0.012;
    });

    // Pulse electromagnetic induction coils & energy cables
    const glowBase = state.survivalLock ? 0.12 : 0.65 + amp * 0.12;
    coilMaterials.forEach((m, i) => {
      m.emissiveIntensity = glowBase + Math.sin(t * 3.8 + i) * 0.35;
    });
    cableMaterials.forEach((m, i) => {
      m.emissiveIntensity = state.survivalLock ? 0.1 : 0.45 + 0.35 * Math.sin(t * 4.5 + i * 0.7);
    });

    // Breakwater OWC oscillating water columns & turbines
    animatedParts.waterCols.forEach((wc) => {
      wc.mesh.position.y = -2.5 + Math.sin(t * spd * 1.5 + wc.phase) * amp * 0.55;
    });
    animatedParts.turbineRings.forEach((tr) => {
      tr.rotation.z += state.survivalLock ? 0.0 : 0.05 + amp * 0.02;
    });

    // Orbit ROV maintenance drone around subsea hub
    if (animatedParts.rovGroup) {
      animatedParts.rovGroup.position.x = Math.cos(t * 0.42) * 20;
      animatedParts.rovGroup.position.z = Math.sin(t * 0.42) * 20;
      animatedParts.rovGroup.position.y = -48 + Math.sin(t * 1.2) * 1.4;
      animatedParts.rovGroup.rotation.y = -t * 0.42 + Math.PI / 2;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  buildArchitecture('tower');
  setCameraPreset('hero');
  fetchPortWave(PORTS[0]);
  animate();
})();
