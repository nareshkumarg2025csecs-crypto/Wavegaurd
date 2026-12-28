/* ============================================================================
 * WAVEGUARD DIGITAL TWIN — CENTRALIZED PHYSICS & SIMULATION ENGINE
 * Shared single source of truth for 3D scene, telemetry, charts, alerts & HUD.
 * Data mode: MOCK SIMULATION (configurable architecture ready for LIVE/REPLAY).
 * ============================================================================ */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    notes: 'waveguard_twin_notes_v1',
    alerts: 'waveguard_twin_alerts_v1',
    thresholds: 'waveguard_twin_thresholds_v1',
  };

  // Physical reference dimensions (1 Three.js unit = 10 cm)
  const DIMENSIONS = {
    tankLengthCm: 90,
    tankHeightCm: 50,
    tankWidthCm: 52,
    unitScale: 0.1, // 10 cm = 1.0 unit
    buoyWidthCm: 24,
    buoyDepthCm: 18,
    buoyHeightCm: 6.5,
    loadResistanceOhm: 21.3, // Configurable test load resistance (3.20V / 0.15A ≈ 21.3 Ω)
    coilConstant: 0.62, // Simulated Faraday induction factor (V per cm/s)
    diodeDropV: 0.55, // Full-bridge rectifier voltage drop (simulated)
    protectedZoneRadiusUnits: 14.0, // Vessel safety exclusion radius in showroom
  };

  const SCENARIOS = {
    CALM: {
      id: 'CALM',
      label: 'Calm Sea',
      waveHeightCm: 1.4,
      amplitudeCm: 1.4,
      frequencyHz: 0.35,
      periodS: 2.86,
      directionDeg: 15,
      speedMult: 0.65,
      windIntensity: 10,
      currentIntensity: 12,
      description: 'Gentle surface ripples with low induction output.',
    },
    NORMAL: {
      id: 'NORMAL',
      label: 'Normal Waves',
      waveHeightCm: 3.5,
      amplitudeCm: 3.5,
      frequencyHz: 0.55,
      periodS: 1.82,
      directionDeg: 0,
      speedMult: 1.0,
      windIntensity: 25,
      currentIntensity: 22,
      description: 'Nominal prototype operating condition matching reference architecture.',
    },
    MODERATE: {
      id: 'MODERATE',
      label: 'Moderate Waves',
      waveHeightCm: 4.3,
      amplitudeCm: 4.3,
      frequencyHz: 0.62,
      periodS: 1.61,
      directionDeg: 22,
      speedMult: 1.18,
      windIntensity: 42,
      currentIntensity: 35,
      description: 'Elevated swell approaching wave height warning threshold.',
    },
    ROUGH: {
      id: 'ROUGH',
      label: 'Rough Sea',
      waveHeightCm: 5.4,
      amplitudeCm: 5.4,
      frequencyHz: 0.72,
      periodS: 1.39,
      directionDeg: 35,
      speedMult: 1.42,
      windIntensity: 68,
      currentIntensity: 55,
      description: 'Strong multi-directional swell with high buoyancy dynamics.',
    },
    EXTREME: {
      id: 'EXTREME',
      label: 'Extreme Waves',
      waveHeightCm: 6.9,
      amplitudeCm: 6.9,
      frequencyHz: 0.82,
      periodS: 1.22,
      directionDeg: -28,
      speedMult: 1.72,
      windIntensity: 86,
      currentIntensity: 78,
      description: 'Severe wave load testing protection cutoff and umbilical stress.',
    },
    STORM: {
      id: 'STORM',
      label: 'Storm Surge',
      waveHeightCm: 8.4,
      amplitudeCm: 8.4,
      frequencyHz: 0.90,
      periodS: 1.11,
      directionDeg: -45,
      speedMult: 2.05,
      windIntensity: 100,
      currentIntensity: 95,
      description: 'Peak storm surge triggering simulated automatic power cutoff.',
    },
    TSUNAMI: {
      id: 'TSUNAMI',
      label: 'Tsunami Bore',
      waveHeightCm: 14.5,
      amplitudeCm: 14.5,
      frequencyHz: 0.32,
      periodS: 3.12,
      directionDeg: -12,
      speedMult: 2.35,
      windIntensity: 96,
      currentIntensity: 100,
      restricted: true,
      description: 'Authorized Lab-Engineer-only 3-phase tsunami: sea drawdown -> traveling solitary bore wall -> soliton train.',
    },
  };

  const DEFAULT_THRESHOLDS = {
    maxWaveHeightCm: 4.5,
    maxDisplacementCm: 6.5,
    maxMechLoadN: 28.0,
    maxCableTensionN: 24.5,
    maxTiltDeg: 22.0,
    maxPowerW: 2.0, // Realistic scaled prototype limit (adjustable)
    vesselWarningRadius: 16.0,
  };

  // Clickable component metadata catalog (10 components per spec)
  const COMPONENT_CATALOG = {
    BUOY: {
      id: 'BUOY',
      name: 'White Floating Buoy (Box)',
      role: 'Primary Wave Capture Float',
      fn: 'White rectangular buoyant enclosure riding the water surface. Converts wave heave directly into vertical linear motion for the central connecting rod and submerged induction assembly.',
      focusPreset: 'ISO',
    },
    SONAR: {
      id: 'SONAR',
      name: 'HC-SR04 Ultrasonic Sensor',
      role: 'Water-Surface Distance Sensor',
      fn: 'Mounted overhead above the tank waterline to measure instantaneous surface height and wave period using 40 kHz acoustic pulse echo timing.',
      focusPreset: 'SONAR',
    },
    IMU: {
      id: 'IMU',
      name: 'MPU6050 6-Axis IMU',
      role: 'Buoy Motion & Tilt Monitor',
      fn: 'Mounted on top of the white rectangular buoy to measure vertical heave acceleration (m/s²) and pitch/roll tilt angles (°) for stability and abnormal-tilt protection.',
      focusPreset: 'IMU',
    },
    ESP32: {
      id: 'ESP32',
      name: 'ESP32 Controller Enclosure',
      role: 'Edge Processing & Telemetry MCU',
      fn: 'Weather-sealed electronics enclosure housing the ESP32 controller, Wi-Fi/MQTT transmitter, microSD local logger, and automatic power cutoff control logic.',
      focusPreset: 'ESP32',
    },
    COIL: {
      id: 'COIL',
      name: 'Submerged Induction Coil',
      role: 'Linear Electromagnetic Stator',
      fn: 'Stepped dark submerged housing containing copper induction windings. Relative vertical movement of the magnet stack inside induces alternating EMF (AC) with no DC motor or rotating shaft.',
      focusPreset: 'UNDERWATER',
    },
    MAGNET: {
      id: 'MAGNET',
      name: 'Linear Magnet Assembly',
      role: 'Vertical Moving Flux Source',
      fn: 'Alternating N/S permanent magnet array attached to the central vertical connecting rod beneath the white floating buoy. Vertical wave heave drives flux changes through the coil.',
      focusPreset: 'UNDERWATER',
    },
    RECTIFIER: {
      id: 'RECTIFIER',
      name: 'Bridge Rectifier Stage',
      role: 'AC → DC Power Conditioning',
      fn: 'Full-wave diode bridge converting bipolar induced AC voltage from the submerged coil into unidirectional DC power before voltage/current measurement and test load.',
      focusPreset: 'ESP32',
    },
    INA219: {
      id: 'INA219',
      name: 'INA219 Voltage & Current Sensor',
      role: 'I²C Power Shunt Monitor',
      fn: 'Precision high-side current shunt and bus voltage monitor measuring rectified DC voltage, load current, and power output delivered to the test load.',
      focusPreset: 'ESP32',
    },
    CABLE: {
      id: 'CABLE',
      name: 'Umbilical Power & Data Cable',
      role: 'Subsea Electrical Conduit',
      fn: 'Reinforced flexible umbilical linking the submerged induction coil and buoy sensors to the electronics enclosure and seabed anchor terminal. Visualizes real-time tension stress.',
      focusPreset: 'CABLE',
    },
    ANCHOR: {
      id: 'ANCHOR',
      name: 'Lower Guide & Anchor Base',
      role: 'Reaction Frame & Mooring Base',
      fn: 'Bottom mechanical assembly seated on the tank floor / seabed that stabilizes the vertical induction axis, provides mechanical end-stop damping, and anchors the umbilical cable.',
      focusPreset: 'UNDERWATER',
    },
  };

  function safeLoad(key, fallback) {
    try {
      const raw = global.localStorage && global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeSave(key, value) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Ignore storage quota issues
    }
  }

  function formatTime(d = new Date()) {
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }

  function formatAlertTime(d = new Date()) {
    return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${formatTime(d)}`;
  }

  // Deterministic tiny sensor jitter (never replaces main physics model)
  function tinyNoise(seed, mag) {
    return (Math.sin(seed * 12.9898) * 43758.5453 % 1) * mag;
  }

  const state = {
    // Workspace / view state
    appView: 'ENGINEERING', // ENGINEERING | SHOWROOM | EMERGENCY | ANALYTICS
    viewMode: 'SOLID', // SOLID | WIREFRAME | X-RAY | CABLE STRESS | ELECTROMAGNETIC | MECHANICAL INSPECTION
    dataSource: 'MOCK SIMULATION', // MOCK SIMULATION | LIVE HARDWARE | REPLAY
    isStreaming: true,
    protectionArmed: true,
    autoOrbit: true,
    marineLifeEnabled: true,
    shipEnabled: true,
    shipApproachTest: false, // Allows testing proximity alert safely
    showCallouts: true,
    soundAlerts: false,
    selectedComponentId: null,

    // Self-Rechargeable Battery & BMS (Simulated)
    battery: {
      chemistry: 'LiFePO4', // 'LiFePO4' | 'Li-ion'
      capacityWh: 18.0,
      socPct: 68.5,
      voltageV: 3.31,
      chargeW: 0.42,
      loadW: 0.24,
      netW: 0.18,
      state: 'CHARGING', // CHARGING | DISCHARGING | OVERCHARGE_PROTECT | LOW_BATTERY_SLEEP | IDLE
      simSpeedMult: 60, // Accelerated time factor so SoC moves visibly during lab demos
    },

    // Offline Mode & microSD Ring-Buffer Logger (Simulated)
    offline: {
      wifiOnline: true,
      sdCapacityRecords: 500,
      bufferedCount: 0,
      totalSynced: 142,
      syncing: false,
      lastSyncText: 'Live',
      sampleAccumSec: 0,
    },

    // Simulated GPS Drift & Geofence (Mock drift from current & wind)
    gps: {
      homeLat: 13.0827,
      homeLng: 80.2707,
      lat: 13.0827,
      lng: 80.2707,
      driftX: 0, // meters East/West
      driftZ: 0, // meters North/South
      distanceM: 0,
      geofenceRadiusM: 35,
      breached: false,
      trail: [{ x: 0, z: 0 }],
      trailAccumSec: 0,
    },

    // Remote Control Commands (Dashboard -> ESP32 simulated link)
    remote: {
      samplingRateHz: 1,
      lowPowerMode: false,
      bleBeaconOn: true,
      pendingCommands: [],
      commandLog: [
        { time: 'Boot', cmd: 'TELEMETRY_START', status: 'ACKED' },
      ],
    },

    // Fault Injection Controls
    faults: {
      hcSr04Loss: false,
      mpuStuckNoise: false,
      inaOpenCircuit: false,
      cableFault: false,
      biofoulingPct: 0, // 0..100% drag & efficiency loss
      capsized: false,
      frozenTiltDeg: 2.1,
      frozenAccelZ: 0.42,
    },

    // Environmental simulation controls
    scenario: 'NORMAL',
    env: {
      waveHeightCm: 3.5,
      amplitudeCm: 3.5,
      frequencyHz: 0.55,
      periodS: 1.82,
      directionDeg: 0,
      speedMult: 1.0,
      windIntensity: 25,
      currentIntensity: 22,
      durationSec: 60,
    },
    simElapsedSec: 0,
    scenarioElapsedSec: 0,
    activeMegatsunamiId: 'lituya_1958',
    surgeRemainingSec: 0,
    emergencyStop: false,
    cutoffActive: false,
    cutoffReason: '',
    uptimeSeconds: 136,
    activeTimeframe: '1h',
    activeNoteFilter: 'All',
    phase: 0, // Wave propagation phase (rad)

    // Protection thresholds (configurable)
    thresholds: Object.assign({}, DEFAULT_THRESHOLDS, safeLoad(STORAGE_KEYS.thresholds, {})),

    // Live mechanical & electrical state (single source of truth)
    physics: {
      buoyYUnits: 0,
      buoyDispCm: 0,
      buoyVelCmS: 0,
      coilYUnits: -1.65,
      coilDispCm: 0,
      relMotionCm: 0,
      relVelCmS: 0,
      pitchDeg: 0,
      rollDeg: 0,
      accelZ: 0,
      fluxNormalized: 0,
      inducedAcV: 0,
      rectifiedDcV: 0,
      currentA: 0,
      powerW: 0,
      energyWh: 0.142,
      mechLoadN: 9.2,
      cableTensionN: 11.4,
      resonancePct: 99.2,
    },

    // Display telemetry (with subtle sensor noise where appropriate)
    telemetry: {
      waveHeight: 3.5,
      wavePeriod: 1.82,
      voltage: 3.2,
      acVoltage: 3.85,
      current: 0.15,
      power: 0.48,
      accelZ: 0.42,
      tilt: 2.1,
      roll: 0.8,
      tensionN: 11.4,
      mechLoadN: 9.2,
      connQuality: 99.4,
      buoyMotionLabel: 'Stable',
      protectionState: 'ARMED', // ARMED | TRIPPED | E-STOP | DISARMED
      systemStatus: 'NORMAL', // NORMAL | WARNING | CRITICAL | E-STOP
    },

    previousTelemetry: null,

    // Marine vessel tracking
    vessel: {
      angle: 0.65,
      x: 24,
      z: -20,
      headingRad: 0,
      distanceUnits: 31.2,
      distanceMeters: 312, // Scaled display distance for showroom feel
      proximityLevel: 'CLEAR', // CLEAR | WARNING | CRITICAL
      speedKnots: 12.4,
    },

    // Waveform ring buffer for AC vs Rectified DC induction plot
    waveform: {
      ac: new Array(60).fill(0),
      dc: new Array(60).fill(0),
      relVel: new Array(60).fill(0),
    },

    // Subsystem health percentages
    health: {
      BUOY: 99.2,
      SONAR: 98.4,
      IMU: 99.1,
      ESP32: 99.4,
      COIL: 97.8,
      MAGNET: 98.6,
      RECTIFIER: 98.9,
      INA219: 98.8,
      CABLE: 97.6,
      ANCHOR: 99.0,
    },

    // Alert cooldowns to avoid spamming duplicates every frame
    lastAlertTimes: {},

    alerts: safeLoad(STORAGE_KEYS.alerts, [
      {
        id: 1,
        severity: 'Info',
        componentId: 'ESP32',
        time: formatAlertTime(new Date(Date.now() - 180000)),
        title: 'Digital twin initialized (Mock Simulation)',
        detail: 'Centralized induction physics loop running with reference 90×50 cm tank geometry.',
        acked: true,
      },
      {
        id: 2,
        severity: 'Warning',
        componentId: 'SONAR',
        time: formatAlertTime(new Date(Date.now() - 95000)),
        title: 'Wave height exceeded 4.5 cm (Prior test)',
        detail: 'Measured 4.62 cm on ultrasonic sensor during swell validation (simulated limit 4.5 cm).',
        acked: false,
      },
      {
        id: 3,
        severity: 'Info',
        componentId: 'COIL',
        time: formatAlertTime(new Date(Date.now() - 45000)),
        title: 'Rectifier & INA219 calibration check',
        detail: 'Induction AC→DC stage operating within simulated ±1.2% test tolerance.',
        acked: false,
      },
    ]),

    notes: safeLoad(STORAGE_KEYS.notes, [
      {
        id: 101,
        category: 'Observation',
        timeAgo: '43m ago',
        title: 'Reference white box buoy heave response',
        description: 'White rectangular floating buoy aligned with vertical induction rod tracks sinusoidal tank waves at 1.82 s period with stable pitch.',
        snapshot: '3.50 cm • 0.48 W • 3.20 V',
      },
      {
        id: 102,
        category: 'Testing',
        timeAgo: '4h ago',
        title: 'Submerged induction coil & rectifier check',
        description: 'Verified simulated AC induction before bridge rectifier and INA219 DC measurement against 18 Ω test load.',
        snapshot: null,
      },
      {
        id: 103,
        category: 'Maintenance',
        timeAgo: '22h ago',
        title: 'Ultrasonic transducer lens wiped',
        description: 'Cleared condensation droplets from HC-SR04 housing above tank waterline to prevent echo jitter.',
        snapshot: null,
      },
    ]),
  };

  // Sharp trochoidal (Gerstner-inspired) peaked crest helper: wide flat troughs, crisp peaked crests
  function trochoid(arg, steepness) {
    const s = 0.5 + 0.5 * Math.sin(arg);
    return Math.pow(s, steepness) * 2.0 - 1.0;
  }

  // Top 7 Historical Megatsunamis (simulated visualizations, OTP-protected inside TSUNAMI mode)
  const MEGATSUNAMIS = [
    {
      id: 'lituya_1958',
      rank: 1,
      name: 'Lituya Bay',
      region: 'Alaska, USA',
      year: 1958,
      runUpM: 524.6,
      runUpLabel: '~520–524.6 m (1,720–1,721 ft)',
      trigger: 'M7.8 earthquake rockslide into fjord',
      fatalitiesNote: 'Record fjord run-up',
      simScale: 1.85,
      speedFactor: 1.28,
      themeName: 'Glacial Fjord',
      fogHex: 0x1a3040,
      waterBaseRgb: [0.02, 0.14, 0.24],
      waterCrestRgb: [0.08, 0.48, 0.58],
    },
    {
      id: 'tracy_arm_2025',
      rank: 2,
      name: 'Tracy Arm',
      region: 'Alaska, USA',
      year: 2025,
      runUpM: 481,
      runUpLabel: '~481 m (1,578 ft)',
      trigger: 'Landslide-triggered megatsunami',
      fatalitiesNote: 'Not reported in reference',
      simScale: 1.72,
      speedFactor: 1.22,
      themeName: 'Arctic Granite Fjord',
      fogHex: 0x142c36,
      waterBaseRgb: [0.015, 0.15, 0.22],
      waterCrestRgb: [0.06, 0.50, 0.52],
    },
    {
      id: 'st_helens_1980',
      rank: 3,
      name: 'Mount St. Helens / Spirit Lake',
      region: 'Washington, USA',
      year: 1980,
      runUpM: 260,
      runUpLabel: '~260 m (853–860 ft)',
      trigger: 'Volcanic eruption & slope collapse',
      fatalitiesNote: 'Part of 1980 eruption disaster',
      simScale: 1.42,
      speedFactor: 1.15,
      themeName: 'Volcanic Ash Lake',
      fogHex: 0x26211e,
      waterBaseRgb: [0.05, 0.09, 0.11],
      waterCrestRgb: [0.28, 0.30, 0.28],
    },
    {
      id: 'vajont_1963',
      rank: 4,
      name: 'Vajont Dam',
      region: 'Italy',
      year: 1963,
      runUpM: 250,
      runUpLabel: '~235–250 m (771–820+ ft)',
      trigger: 'Massive reservoir landslide overtopping',
      fatalitiesNote: 'Nearly 2,000 deaths',
      simScale: 1.38,
      speedFactor: 1.18,
      themeName: 'Alpine Reservoir Storm',
      fogHex: 0x162928,
      waterBaseRgb: [0.02, 0.14, 0.16],
      waterCrestRgb: [0.08, 0.44, 0.40],
    },
    {
      id: 'taan_fiord_2015',
      rank: 5,
      name: 'Taan Fiord / Icy Bay',
      region: 'Alaska, USA',
      year: 2015,
      runUpM: 193,
      runUpLabel: '~184–193 m (603–633 ft)',
      trigger: 'Rockslide into glacial fiord',
      fatalitiesNote: 'No reported fatalities',
      simScale: 1.24,
      speedFactor: 1.08,
      themeName: 'Icy Bay Glacier',
      fogHex: 0x182b42,
      waterBaseRgb: [0.02, 0.13, 0.28],
      waterCrestRgb: [0.10, 0.46, 0.62],
    },
    {
      id: 'ambon_1674',
      rank: 6,
      name: 'Ambon Island / Banda Sea',
      region: 'Indonesia',
      year: 1674,
      runUpM: 100,
      runUpLabel: 'Up to ~100 m (328–330 ft)',
      trigger: 'Earthquake-triggered landslide',
      fatalitiesNote: 'Over 2,000 deaths',
      simScale: 1.02,
      speedFactor: 1.0,
      themeName: 'Tropical Banda Sea',
      fogHex: 0x0b2a3e,
      waterBaseRgb: [0.01, 0.14, 0.30],
      waterCrestRgb: [0.04, 0.56, 0.66],
    },
    {
      id: 'storfjorden_1731',
      rank: 7,
      name: 'Storfjorden',
      region: 'Stranda, Norway',
      year: 1731,
      runUpM: 100,
      runUpLabel: 'Up to ~100 m (330 ft)',
      trigger: 'Landslide wave off Stranda',
      fatalitiesNote: '17 deaths',
      simScale: 1.0,
      speedFactor: 0.98,
      themeName: 'Nordic Fjord',
      fogHex: 0x111d30,
      waterBaseRgb: [0.015, 0.09, 0.22],
      waterCrestRgb: [0.08, 0.36, 0.52],
    },
  ];

  function getActiveMegatsunami() {
    return MEGATSUNAMIS.find((e) => e.id === state.activeMegatsunamiId) || MEGATSUNAMIS[0];
  }

  function selectMegatsunami(eventId) {
    const found = MEGATSUNAMIS.find((e) => e.id === eventId);
    if (!found) return false;
    state.activeMegatsunamiId = found.id;
    state.scenarioElapsedSec = 0;
    if (state.tsunamiAuthorized && state.scenario === 'TSUNAMI') {
      pushAlert(
        'High',
        `MEGATSUNAMI #${found.rank}: ${found.name} (${found.year})`,
        `${found.runUpLabel} • ${found.trigger}. (Simulated visualization)`,
        'BUOY',
        800
      );
    }
    return found;
  }

  // Returns exact 3-phase tsunami surface offset (Drawdown -> Massive Solitary Bore -> Soliton Train)
  function sampleTsunamiWave(along, cross, tSec, ampUnits) {
    const ev = getActiveMegatsunami();
    const scale = ev ? ev.simScale : 1.0;
    const spd = ev ? ev.speedFactor : 1.0;
    const cycle = (tSec * spd) % 30.0;
    // Phase 1: Sea visibly recedes / draws down (0–5.5 s)
    if (cycle < 5.5) {
      const p = cycle / 5.5;
      const drawdown = -Math.sin(p * Math.PI * 0.85) * ampUnits * 0.95 * Math.min(1.45, scale * 0.88);
      return drawdown + Math.sin(cross * 0.16 - tSec * 1.1) * 0.14;
    }
    // Phase 2: Giant traveling solitary sech² tsunami bore wall (5.5–17.5 s)
    if (cycle < 17.5) {
      const p = (cycle - 5.5) / 12.0;
      const frontX = -44 + p * 88;
      const dist = along - frontX;
      const sech = 1.0 / Math.cosh(dist * 0.125);
      const wall = sech * sech * ampUnits * 2.65 * scale;
      // Sharp plunging front lip turbulence
      const lip = Math.exp(-Math.pow(dist + 2.8, 2) / 13) * ampUnits * 0.65 * scale * Math.cos(cross * 0.48 - tSec * 2.8);
      const drawdownPre = dist < 0 ? 0 : -Math.exp(-Math.pow(dist - 13, 2) / 62) * ampUnits * 0.72 * scale;
      return wall + lip + drawdownPre;
    }
    // Phase 3: High-energy decaying trailing soliton train (17.5–30 s)
    const decay = Math.exp(-(cycle - 17.5) * 0.105);
    const train = Math.sin(along * 0.24 - tSec * 2.2) * ampUnits * 1.02 * scale * decay;
    const secondary = trochoid(cross * 0.34 - tSec * 1.85, 2.2) * ampUnits * 0.38 * scale * decay;
    return train + secondary;
  }

  function getTsunamiPhaseLabel() {
    if (state.scenario !== 'TSUNAMI') return '';
    const ev = getActiveMegatsunami();
    const cycle = ((state.scenarioElapsedSec || 0) * (ev ? ev.speedFactor : 1.0)) % 30.0;
    if (cycle < 5.5) return 'PHASE 1: SEA DRAWDOWN (RECEDING)';
    if (cycle < 17.5) return 'PHASE 2: SOLITARY BORE WALL IMPACT';
    return 'PHASE 3: TRAILING SOLITON TRAIN';
  }

  // Multi-octave directional Gerstner-inspired trochoidal wave surface (returns Three.js Y units)
  function sampleWaveSurface(x, z, phaseOverride) {
    const ph = phaseOverride !== undefined ? phaseOverride : state.phase;
    const baseAmp = Math.max(0.08, state.env.amplitudeCm * DIMENSIONS.unitScale * 1.18);
    const dirRad = (state.env.directionDeg * Math.PI) / 180;
    const dx = Math.cos(dirRad);
    const dz = Math.sin(dirRad);
    const along = x * dx + z * dz;
    const cross = -x * dz + z * dx;

    const windNorm = state.env.windIntensity / 100;
    const currNorm = state.env.currentIntensity / 100;
    const steep = 1.25 + windNorm * 1.35 + (state.scenario === 'STORM' ? 0.5 : 0);

    // Surge envelope smoothly boosts height during Simulate Wave Surge
    const surgeBoost = state.surgeRemainingSec > 0 ? 1 + Math.sin(Math.min(1, state.surgeRemainingSec / 4) * Math.PI) * 0.72 : 1.0;

    // 6-octave ocean spectrum (long swell -> primary trochoid -> oblique cross-sea -> wind chop -> capillary ripples)
    const longSwell = trochoid(along * 0.14 - ph * 0.44 + currNorm * 1.8, Math.min(2.2, steep * 0.85)) * baseAmp * 0.34;
    const primary = trochoid(along * 0.34 - ph * 0.96, steep) * baseAmp * 0.62;
    const obliqueA = trochoid((along * 0.78 + cross * 0.62) * 0.43 - ph * 1.18 + 1.1, Math.min(2.8, steep)) * baseAmp * 0.25;
    const obliqueB = trochoid((along * 0.62 - cross * 0.78) * 0.52 - ph * 1.36 + 2.4, 1.9) * baseAmp * (0.14 + windNorm * 0.12);
    const windChop = Math.sin(x * 1.05 + z * 0.92 - ph * 2.15) * baseAmp * (0.05 + windNorm * 0.19);
    const capillary = Math.cos(x * 2.1 - z * 1.85 - ph * 3.1) * baseAmp * (0.015 + windNorm * 0.06);

    const sea = (longSwell + primary + obliqueA + obliqueB + windChop + capillary) * surgeBoost;
    if (state.scenario === 'TSUNAMI') {
      const tsunami = sampleTsunamiWave(along, cross, state.scenarioElapsedSec || 0, baseAmp * 1.05);
      return sea * 0.32 + tsunami;
    }
    return sea;
  }

  function pushAlert(severity, title, detail, componentId, cooldownMs = 6000) {
    const key = `${componentId}:${title}`;
    const now = Date.now();
    if (state.lastAlertTimes[key] && now - state.lastAlertTimes[key] < cooldownMs) {
      return false;
    }
    state.lastAlertTimes[key] = now;
    state.alerts.unshift({
      id: now + Math.floor(Math.random() * 1000),
      severity,
      componentId: componentId || 'ESP32',
      time: formatAlertTime(),
      title,
      detail,
      acked: false,
    });
    if (state.alerts.length > 60) state.alerts.pop();
    safeSave(STORAGE_KEYS.alerts, state.alerts);
    if (typeof onAlertCallback === 'function') onAlertCallback();
    return true;
  }

  let onAlertCallback = null;
  function setOnAlert(cb) {
    onAlertCallback = cb;
  }

  // Set to true later to re-enable the MySQL Lab Engineer OTP gate for Tsunami Bore simulations.
  const TSUNAMI_OTP_REQUIRED = false;

  function applyScenario(scenarioId, tsunamiAuthorized) {
    if (scenarioId === 'TSUNAMI' && TSUNAMI_OTP_REQUIRED && !tsunamiAuthorized && !state.tsunamiAuthorized) {
      pushAlert('Warning', 'Tsunami simulation blocked', 'Lab Engineer ID + 6-digit MySQL OTP verification required before running Tsunami Bore.', 'ESP32', 1500);
      return false;
    }
    const preset = SCENARIOS[scenarioId];
    if (!preset) return false;
    state.scenario = scenarioId;
    if (scenarioId === 'TSUNAMI') state.tsunamiAuthorized = true;
    state.env.waveHeightCm = preset.waveHeightCm;
    state.env.amplitudeCm = preset.amplitudeCm;
    state.env.frequencyHz = preset.frequencyHz;
    state.env.periodS = preset.periodS;
    state.env.directionDeg = preset.directionDeg;
    state.env.speedMult = preset.speedMult;
    state.env.windIntensity = preset.windIntensity;
    state.env.currentIntensity = preset.currentIntensity;
    state.scenarioElapsedSec = 0;

    if (scenarioId === 'TSUNAMI') {
      pushAlert(
        'High',
        'AUTHORIZED TSUNAMI BORE SIMULATION ACTIVE',
        'Verified Lab Engineer OTP unlocked 3-phase tsunami solitary wave wall (drawdown → bore impact → soliton train). (Simulated)',
        'BUOY',
        1000
      );
    } else if (scenarioId === 'EXTREME' || scenarioId === 'STORM') {
      pushAlert(
        'High',
        `${preset.label} simulation activated`,
        `Target wave amplitude ${preset.amplitudeCm.toFixed(1)} cm, wind ${preset.windIntensity}%, current ${preset.currentIntensity}%. (Simulated)`,
        'BUOY',
        2000
      );
    } else if (scenarioId === 'ROUGH') {
      pushAlert(
        'Warning',
        'Rough sea scenario activated',
        `Elevated wave swell (${preset.amplitudeCm.toFixed(1)} cm) applied to 3D ocean and induction model.`,
        'BUOY',
        2000
      );
    }
    return true;
  }

  function triggerWaveSurge() {
    state.surgeRemainingSec = 5.0;
    state.isStreaming = true;
    state.emergencyStop = false;
    pushAlert(
      'Warning',
      'Wave surge pulse triggered',
      'Simulated transient swell propagating toward WAVEGUARD white rectangular buoy.',
      'SONAR',
      1500
    );
  }

  function triggerEmergencyStop() {
    state.emergencyStop = true;
    state.cutoffActive = true;
    state.cutoffReason = 'Manual Emergency Stop activated (simulated safe isolation)';
    state.physics.inducedAcV = 0;
    state.physics.rectifiedDcV = 0;
    state.physics.currentA = 0;
    state.physics.powerW = 0;
    state.telemetry.voltage = 0;
    state.telemetry.acVoltage = 0;
    state.telemetry.current = 0;
    state.telemetry.power = 0;
    state.telemetry.protectionState = 'E-STOP';
    state.telemetry.systemStatus = 'E-STOP';
    pushAlert(
      'High',
      'EMERGENCY STOP — Safe State Engaged',
      'Simulated output relay opened immediately. Generation isolated until reset.',
      'ESP32',
      500
    );
  }

  function resetSimulation() {
    state.emergencyStop = false;
    state.cutoffActive = false;
    state.cutoffReason = '';
    state.surgeRemainingSec = 0;
    state.shipApproachTest = false;
    state.vessel.angle = 0.65;
    state.simElapsedSec = 0;
    state.scenarioElapsedSec = 0;
    state.protectionArmed = true;
    state.isStreaming = true;
    applyScenario('NORMAL');
    state.lastAlertTimes = {};
    pushAlert(
      'Info',
      'Simulation reset to nominal baseline',
      'All simulated protection relays restored and wave conditions reset to Normal (3.5 cm).',
      'ESP32',
      500
    );
  }

  function restoreNormalConditions() {
    state.emergencyStop = false;
    state.cutoffActive = false;
    state.cutoffReason = '';
    state.surgeRemainingSec = 0;
    state.shipApproachTest = false;
    applyScenario('NORMAL');
    pushAlert(
      'Info',
      'Normal ocean conditions restored',
      'Wave amplitude returned to 3.5 cm, wind 25%, simulated power path re-armed.',
      'BUOY',
      800
    );
  }

  function saveThresholds(next) {
    state.thresholds = Object.assign({}, state.thresholds, next);
    safeSave(STORAGE_KEYS.thresholds, state.thresholds);
  }

  function resetGpsAnchor() {
    state.gps.driftX = 0;
    state.gps.driftZ = 0;
    state.gps.lat = state.gps.homeLat;
    state.gps.lng = state.gps.homeLng;
    state.gps.distanceM = 0;
    state.gps.breached = false;
    state.gps.trail = [{ x: 0, z: 0 }];
    pushAlert('Info', 'GPS anchor & geofence reset', 'Buoy position returned to home anchor coordinates.', 'BUOY', 1000);
  }

  function setWifiOnline(online) {
    const prev = state.offline.wifiOnline;
    state.offline.wifiOnline = Boolean(online);
    if (!online && prev) {
      state.offline.lastSyncText = 'Disconnected';
      pushAlert('Warning', 'Wi-Fi disconnected — Offline Mode', 'ESP32 switching to local microSD ring-buffer logging.', 'ESP32', 1000);
    } else if (online && !prev) {
      if (state.offline.bufferedCount > 0) {
        state.offline.syncing = true;
        pushAlert('Info', 'Wi-Fi restored — Burst sync started', `Uploading ${state.offline.bufferedCount} buffered records from microSD.`, 'ESP32', 1000);
      } else {
        state.offline.lastSyncText = 'Live';
      }
      // Deliver any queued remote commands upon reconnect
      flushPendingCommands();
    }
  }

  function flushPendingCommands() {
    while (state.remote.pendingCommands.length > 0) {
      const item = state.remote.pendingCommands.shift();
      executeRemoteCommand(item.cmd, item.value);
    }
  }

  function executeRemoteCommand(cmd, value) {
    const t = formatTime();
    if (cmd === 'REMOTE_CUTOFF') {
      triggerEmergencyStop();
    } else if (cmd === 'FORCE_RESET') {
      state.emergencyStop = false;
      state.cutoffActive = false;
      state.cutoffReason = '';
      state.faults.capsized = false;
      state.protectionArmed = true;
      pushAlert('Info', 'Remote reset acknowledged', 'ESP32 re-armed protection & cleared manual cutoff.', 'ESP32', 800);
    } else if (cmd === 'SET_RATE') {
      state.remote.samplingRateHz = Number(value) || 1;
    } else if (cmd === 'LOW_POWER') {
      state.remote.lowPowerMode = Boolean(value);
    } else if (cmd === 'BLE_BEACON') {
      state.remote.bleBeaconOn = Boolean(value);
    }
    state.remote.commandLog.unshift({ time: t, cmd: value !== undefined ? `${cmd} (${value})` : cmd, status: 'ACKED' });
    if (state.remote.commandLog.length > 14) state.remote.commandLog.pop();
  }

  function sendRemoteCommand(cmd, value) {
    if (!state.offline.wifiOnline) {
      state.remote.pendingCommands.push({ cmd, value });
      state.remote.commandLog.unshift({ time: formatTime(), cmd: value !== undefined ? `${cmd} (${value})` : cmd, status: 'QUEUED (OFFLINE)' });
      if (state.remote.commandLog.length > 14) state.remote.commandLog.pop();
      pushAlert('Warning', 'Command queued (Offline)', `${cmd} waiting for Wi-Fi reconnect to reach ESP32.`, 'ESP32', 1200);
      return false;
    }
    executeRemoteCommand(cmd, value);
    return true;
  }

  function clearAllFaults() {
    state.faults.hcSr04Loss = false;
    state.faults.mpuStuckNoise = false;
    state.faults.inaOpenCircuit = false;
    state.faults.cableFault = false;
    state.faults.biofoulingPct = 0;
    state.faults.capsized = false;
    pushAlert('Info', 'All injected faults cleared', 'Sensors, cable integrity, drag factor, and buoy orientation restored.', 'ESP32', 800);
  }

  function setBatteryChemistry(chem) {
    state.battery.chemistry = chem === 'Li-ion' ? 'Li-ion' : 'LiFePO4';
  }

  // Advance physics by delta-time dt (seconds, clamped for stability)
  function step(rawDt) {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!state.isStreaming) return;

    state.simElapsedSec += dt;
    state.scenarioElapsedSec += dt;
    if (state.surgeRemainingSec > 0) {
      state.surgeRemainingSec = Math.max(0, state.surgeRemainingSec - dt);
    }

    // Advance wave phase proportional to frequency & speed multiplier
    const omega = 2 * Math.PI * state.env.frequencyHz * state.env.speedMult;
    state.phase += omega * dt;

    // Sample wave surface at buoy center and neighboring points for pitch/roll slope
    const yC = sampleWaveSurface(0, 0);
    const yXp = sampleWaveSurface(0.9, 0);
    const yXn = sampleWaveSurface(-0.9, 0);
    const yZp = sampleWaveSurface(0, 0.7);
    const yZn = sampleWaveSurface(0, -0.7);

    const prevBuoyY = state.physics.buoyYUnits;
    // Slight hydrodynamic buoyancy smoothing
    const buoyY = prevBuoyY + (yC - prevBuoyY) * Math.min(1, dt * 11.5);
    const buoyVelUnitsS = (buoyY - prevBuoyY) / dt;
    const buoyDispCm = buoyY / DIMENSIONS.unitScale;
    const buoyVelCmS = buoyVelUnitsS / DIMENSIONS.unitScale;

    // Slope-based pitch & roll (degrees), plus wind gust tilt or CAPSIZE fault!
    const slopeX = (yXp - yXn) / 1.8;
    const slopeZ = (yZp - yZn) / 1.4;
    const targetPitchDeg = state.faults.capsized
      ? 168 + Math.sin(state.simElapsedSec * 1.4) * 5
      : Math.max(-32, Math.min(32, (Math.atan(slopeX) * 180) / Math.PI * 1.45));
    const targetRollDeg = state.faults.capsized
      ? 12 + Math.cos(state.simElapsedSec * 1.1) * 4
      : Math.max(-28, Math.min(28, (-Math.atan(slopeZ) * 180) / Math.PI * 1.35));

    const prevPitch = state.physics.pitchDeg;
    state.physics.pitchDeg = prevPitch + (targetPitchDeg - prevPitch) * Math.min(1, dt * 8.0);
    state.physics.rollDeg = state.physics.rollDeg + (targetRollDeg - state.physics.rollDeg) * Math.min(1, dt * 8.0);

    // Biofouling / corrosion drag reduces buoy heave efficiency & slows induction response!
    const foulFactor = Math.max(0.32, 1.0 - (state.faults.biofoulingPct / 100) * 0.62);

    // Submerged induction coil housing has fluid drag damping (phase-lag relative to magnet rod!)
    const coilNeutralUnits = -1.65;
    const coilTargetUnits = coilNeutralUnits + buoyY * (0.22 + (1 - foulFactor) * 0.35);
    const prevCoilY = state.physics.coilYUnits;
    state.physics.coilYUnits = prevCoilY + (coilTargetUnits - prevCoilY) * Math.min(1, dt * 3.1 * foulFactor);
    const coilVelUnitsS = (state.physics.coilYUnits - prevCoilY) / dt;

    // Relative vertical displacement & velocity between magnet assembly and coil stator
    const relDispUnits = (buoyY - (state.physics.coilYUnits - coilNeutralUnits)) * (state.faults.capsized ? 0.15 : 1.0);
    const relVelUnitsS = (buoyVelUnitsS - coilVelUnitsS) * (state.faults.capsized ? 0.1 : foulFactor);
    const relDispCm = relDispUnits / DIMENSIONS.unitScale;
    const relVelCmS = relVelUnitsS / DIMENSIONS.unitScale;

    // Vertical acceleration (m/s^2)
    const prevVelMs = state.physics.buoyVelCmS / 100;
    const currVelMs = buoyVelCmS / 100;
    const rawAccelZ = (currVelMs - prevVelMs) / dt;
    state.physics.accelZ = state.physics.accelZ * 0.8 + Math.max(-12, Math.min(12, rawAccelZ * 2.5)) * 0.2;

    // Save kinematics
    state.physics.buoyYUnits = buoyY;
    state.physics.buoyDispCm = buoyDispCm;
    state.physics.buoyVelCmS = buoyVelCmS;
    state.physics.coilDispCm = (state.physics.coilYUnits - coilNeutralUnits) / DIMENSIONS.unitScale;
    state.physics.relMotionCm = relDispCm;
    state.physics.relVelCmS = relVelCmS;

    // Simplified Faraday electromagnetic induction model (AC output BEFORE rectifier!)
    const resonance = Math.max(0.55, 1.0 - Math.abs(state.env.frequencyHz - 0.55) * 0.72);
    state.physics.resonancePct = resonance * 100;

    // Induced AC voltage proportional to relative velocity (dPhi/dt)
    const fluxNorm = Math.max(-1, Math.min(1, relVelCmS / 14.0));
    state.physics.fluxNormalized = fluxNorm;
    const openCircuitAcV = relVelCmS * DIMENSIONS.coilConstant * (0.75 + 0.35 * resonance);

    // Clamp peak physically for prototype representation
    const clampedAcV = Math.max(-14.5, Math.min(14.5, openCircuitAcV));
    const rectifiedPeakV = Math.max(0, Math.abs(clampedAcV) - DIMENSIONS.diodeDropV);

    // Mechanical load & umbilical cable tension from wave height, wind, current & acceleration
    const surgeFactor = state.surgeRemainingSec > 0 ? 4.5 : 0;
    const wavePeakCm = state.env.amplitudeCm * (state.surgeRemainingSec > 0 ? 1.45 : 1.0);
    const mechLoadN =
      5.5 +
      wavePeakCm * 1.95 +
      Math.abs(state.physics.accelZ) * 2.2 +
      (state.env.currentIntensity / 100) * 4.2 +
      surgeFactor;
    const cableTensionN =
      6.8 +
      wavePeakCm * 1.65 +
      (state.env.currentIntensity / 100) * 6.5 +
      (state.env.windIntensity / 100) * 2.2 +
      Math.abs(state.physics.pitchDeg) * 0.14 +
      surgeFactor * 0.8;

    state.physics.mechLoadN = mechLoadN;
    state.physics.cableTensionN = cableTensionN;

    // Evaluate emergency / protection thresholds
    let hasWarning = false;
    let hasCritical = false;
    let tripReason = '';

    if (wavePeakCm > state.thresholds.maxWaveHeightCm) {
      hasWarning = true;
      pushAlert(
        wavePeakCm > state.thresholds.maxWaveHeightCm * 1.35 ? 'High' : 'Warning',
        `Wave height exceeded ${state.thresholds.maxWaveHeightCm.toFixed(1)} cm`,
        `Simulated surface height ${wavePeakCm.toFixed(2)} cm (HC-SR04 reading).`,
        'SONAR',
        7000
      );
    }

    if (Math.abs(buoyDispCm) > state.thresholds.maxDisplacementCm) {
      hasCritical = true;
      tripReason = `Buoy displacement (${Math.abs(buoyDispCm).toFixed(1)} cm) exceeded limit`;
      pushAlert('High', 'Excessive buoy displacement', tripReason, 'BUOY', 7000);
    }

    if (mechLoadN > state.thresholds.maxMechLoadN) {
      hasCritical = true;
      tripReason = `Mechanical load (${mechLoadN.toFixed(1)} N) exceeded ${state.thresholds.maxMechLoadN.toFixed(1)} N`;
      pushAlert('High', 'Excessive mechanical load', tripReason, 'COIL', 7000);
    }

    if (cableTensionN > state.thresholds.maxCableTensionN) {
      hasCritical = true;
      tripReason = `Umbilical cable tension (${cableTensionN.toFixed(1)} N) overload`;
      pushAlert('High', 'Cable tension overload', tripReason, 'CABLE', 7000);
    }

    if (Math.abs(state.physics.pitchDeg) > state.thresholds.maxTiltDeg) {
      hasWarning = true;
      pushAlert(
        state.faults.capsized ? 'High' : 'Warning',
        state.faults.capsized ? 'CRITICAL: Buoy capsized!' : `Abnormal buoy tilt (${state.physics.pitchDeg.toFixed(1)}°)`,
        state.faults.capsized ? 'MPU6050 detected inverted orientation (~170°). Auto-cutoff engaged.' : `MPU6050 exceeded ±${state.thresholds.maxTiltDeg.toFixed(0)}° safe envelope.`,
        'IMU',
        6000
      );
      if (state.faults.capsized) {
        hasCritical = true;
        tripReason = 'Buoy capsized — automatic safe isolation active';
      }
    }

    if (state.faults.cableFault) {
      hasCritical = true;
      tripReason = 'Umbilical cable snap / high-resistance fault detected';
      pushAlert('High', 'Cable fault / snap injected', 'Abnormal impedance or open umbilical path detected.', 'CABLE', 7000);
    }

    // Electrical output (affected by biofouling drag, capsize, and cable fault!)
    const cableLossMult = state.faults.cableFault ? 0.12 : 1.0;
    const effectiveCoilMult = foulFactor * (state.faults.capsized ? 0.1 : 1.0) * cableLossMult;
    const rawCurrentA = (rectifiedPeakV / DIMENSIONS.loadResistanceOhm) * effectiveCoilMult;
    const rawPowerW = rectifiedPeakV * rawCurrentA;

    // Smooth RMS-style display values for KPIs (consistent with wave amplitude & relative speed)
    const effFactor = 0.707; // RMS equivalent
    const rmsAc = state.emergencyStop
      ? 0
      : Math.min(
          16.5,
          Math.abs(state.env.amplitudeCm * 2 * Math.PI * state.env.frequencyHz * state.env.speedMult * DIMENSIONS.coilConstant * 0.70) *
            resonance *
            effFactor *
            (state.surgeRemainingSec > 0 ? 1.35 : 1.0) *
            foulFactor *
            (state.faults.capsized ? 0.1 : 1.0)
        );
    const displayDcV = state.emergencyStop ? 0 : Math.max(0, rmsAc * cableLossMult - 0.55 + tinyNoise(state.simElapsedSec, 0.04));
    const displayCurrRms = state.faults.inaOpenCircuit ? 0 : Math.max(0, displayDcV / DIMENSIONS.loadResistanceOhm + tinyNoise(state.simElapsedSec + 3, 0.004));
    const rmsPowerW = displayDcV * displayCurrRms;

    if (rmsPowerW > state.thresholds.maxPowerW && !state.emergencyStop) {
      hasCritical = true;
      tripReason = `Generated power (${rmsPowerW.toFixed(2)} W) exceeded ${state.thresholds.maxPowerW.toFixed(2)} W`;
      pushAlert('High', 'Excessive generator output', tripReason, 'INA219', 7000);
    }

    // Automatic simulated power cutoff when critical & protection is armed
    if (state.emergencyStop) {
      state.cutoffActive = true;
    } else if (hasCritical && state.protectionArmed) {
      state.cutoffActive = true;
      state.cutoffReason = tripReason || 'Protection threshold breached';
    } else if (!hasCritical && !state.emergencyStop) {
      // Auto-recover when waves subside below critical limits
      state.cutoffActive = false;
      state.cutoffReason = '';
    }

    // When cutoff is active, load current & delivered power drop to 0 (open relay!)
    state.physics.inducedAcV = state.emergencyStop ? 0 : clampedAcV;
    if (state.cutoffActive || state.emergencyStop) {
      state.physics.rectifiedDcV = state.emergencyStop ? 0 : rectifiedPeakV; // open-circuit sense
      state.physics.currentA = 0;
      state.physics.powerW = 0;
    } else {
      state.physics.rectifiedDcV = rectifiedPeakV;
      state.physics.currentA = rawCurrentA;
      state.physics.powerW = rawPowerW;
      state.physics.energyWh += (rawPowerW * dt) / 3600;
    }

    const displayCurrA = (state.cutoffActive || state.emergencyStop || state.faults.inaOpenCircuit) ? 0 : displayCurrRms;
    const displayPowerW = state.faults.inaOpenCircuit ? 0 : displayDcV * displayCurrA;

    // Self-Rechargeable Battery & BMS Simulation
    const b = state.battery;
    const isSleep = b.socPct <= 12.0 || state.remote.lowPowerMode;
    const espLoadW = (isSleep ? 0.05 : 0.14) + (state.offline.wifiOnline ? 0.08 : 0.02) + (state.remote.bleBeaconOn ? 0.02 : 0.0);
    const overchargeProt = b.socPct >= 99.5;
    const chargeInW = (state.cutoffActive || state.emergencyStop || overchargeProt) ? 0 : Math.min(2.2, displayPowerW * 0.88);
    b.chargeW = Number(chargeInW.toFixed(2));
    b.loadW = Number(espLoadW.toFixed(2));
    b.netW = Number((chargeInW - espLoadW).toFixed(2));
    // Accelerated delta-SoC so users see live charging/discharging clearly
    const dSoc = ((chargeInW - espLoadW) * (dt * b.simSpeedMult)) / 3600 / b.capacityWh * 100;
    b.socPct = Math.max(4.0, Math.min(100.0, b.socPct + dSoc));
    if (b.chemistry === 'LiFePO4') {
      b.voltageV = Number((2.95 + (b.socPct / 100) * 0.65).toFixed(2));
    } else {
      b.voltageV = Number((3.2 + (b.socPct / 100) * 1.0).toFixed(2));
    }
    if (overchargeProt && displayPowerW > 0.05) {
      b.state = 'OVERCHARGE_PROTECT';
    } else if (b.socPct <= 12.0) {
      b.state = 'LOW_BATTERY_SLEEP';
      hasWarning = true;
      pushAlert('Warning', 'Battery low — Sleep mode active', `BMS SoC dropped to ${b.socPct.toFixed(1)}%. Duty cycle reduced.`, 'ESP32', 12000);
    } else if (b.netW > 0.02) {
      b.state = 'CHARGING';
    } else if (b.netW < -0.02) {
      b.state = 'DISCHARGING';
    } else {
      b.state = 'IDLE';
    }

    // Offline Mode & microSD Ring-Buffer Logging
    const off = state.offline;
    off.sampleAccumSec += dt;
    const sampleInterval = 1 / Math.max(0.25, state.remote.samplingRateHz);
    if (!off.wifiOnline) {
      if (off.sampleAccumSec >= sampleInterval) {
        off.sampleAccumSec = 0;
        if (off.bufferedCount < off.sdCapacityRecords) {
          off.bufferedCount++;
        }
        off.lastSyncText = `Offline (${off.bufferedCount} queued)`;
      }
    } else if (off.syncing && off.bufferedCount > 0) {
      const burst = Math.min(off.bufferedCount, Math.max(1, Math.round(28 * dt)));
      off.bufferedCount -= burst;
      off.totalSynced += burst;
      off.lastSyncText = `Syncing (${off.bufferedCount} left)`;
      if (off.bufferedCount === 0) {
        off.syncing = false;
        off.lastSyncText = 'Synced';
        pushAlert('Info', 'microSD offline sync complete', 'All queued records uploaded to dashboard.', 'ESP32', 2000);
      }
    } else {
      if (off.sampleAccumSec >= sampleInterval) {
        off.sampleAccumSec = 0;
        off.totalSynced++;
      }
      off.lastSyncText = 'Live';
    }

    // Simulated GPS Drift & Geofence (driven by current intensity & wave direction!)
    const g = state.gps;
    const rad = (state.env.directionDeg * Math.PI) / 180;
    const driftSpeedMs = (0.12 + (state.env.currentIntensity / 100) * 1.15 + (state.env.windIntensity / 100) * 0.45) * (state.faults.capsized ? 1.5 : 1.0);
    g.driftX += Math.cos(rad) * driftSpeedMs * dt;
    g.driftZ += Math.sin(rad) * driftSpeedMs * dt;
    // Slight realistic mooring restoring pull so it orbits realistically near home unless current is high
    const pull = state.env.currentIntensity > 65 ? 0.008 : 0.024;
    g.driftX *= (1 - pull * dt);
    g.driftZ *= (1 - pull * dt);
    g.distanceM = Math.hypot(g.driftX, g.driftZ);
    g.lat = g.homeLat + g.driftZ / 111320;
    g.lng = g.homeLng + g.driftX / (111320 * Math.cos((g.homeLat * Math.PI) / 180));
    g.trailAccumSec += dt;
    if (g.trailAccumSec >= 0.45) {
      g.trailAccumSec = 0;
      g.trail.push({ x: g.driftX, z: g.driftZ });
      if (g.trail.length > 60) g.trail.shift();
    }
    const wasBreached = g.breached;
    g.breached = g.distanceM > g.geofenceRadiusM;
    if (g.breached && !wasBreached) {
      pushAlert('High', 'GPS Geofence breach!', `Buoy drifted ${g.distanceM.toFixed(1)} m from anchor (limit ${g.geofenceRadiusM} m).`, 'BUOY', 6000);
    }

    // Sensor Fault Injections (alert on active faults)
    if (state.faults.hcSr04Loss) {
      pushAlert('Warning', 'HC-SR04 echo timeout fault', 'Ultrasonic sensor returning lost echo (simulated dropout).', 'SONAR', 10000);
    }
    if (state.faults.mpuStuckNoise) {
      pushAlert('Warning', 'MPU6050 IMU stuck/noise fault', 'IMU readings degraded with injected sensor jitter.', 'IMU', 10000);
    }
    if (state.faults.inaOpenCircuit) {
      pushAlert('High', 'INA219 open-circuit fault', 'Power shunt reading 0.00 A / 0.00 W (simulated fault).', 'INA219', 10000);
    }

    // Marine vessel motion (smooth patrol ellipse or controlled approach test)
    if (state.shipEnabled) {
      const shipSpeed = state.shipApproachTest ? 0.16 : 0.085;
      state.vessel.angle += shipSpeed * dt;
      const rx = state.shipApproachTest ? 11.2 : 25.5;
      const rz = state.shipApproachTest ? 10.4 : 21.0;
      const nextX = Math.cos(state.vessel.angle) * rx;
      const nextZ = Math.sin(state.vessel.angle) * rz;
      state.vessel.headingRad = Math.atan2(nextX - state.vessel.x, nextZ - state.vessel.z);
      state.vessel.x = nextX;
      state.vessel.z = nextZ;
      state.vessel.distanceUnits = Math.hypot(nextX, nextZ);
      state.vessel.distanceMeters = Math.round(state.vessel.distanceUnits * 10);

      if (state.vessel.distanceUnits <= DIMENSIONS.protectedZoneRadiusUnits) {
        state.vessel.proximityLevel = 'CRITICAL';
        hasWarning = true;
        pushAlert(
          'High',
          'Vessel entered protected zone!',
          `Surface vessel at ${state.vessel.distanceMeters} m (safety zone ${DIMENSIONS.protectedZoneRadiusUnits * 10} m).`,
          'BUOY',
          8000
        );
      } else if (state.vessel.distanceUnits <= state.thresholds.vesselWarningRadius) {
        state.vessel.proximityLevel = 'WARNING';
        pushAlert(
          'Warning',
          'Vessel proximity warning',
          `Surface vessel approaching at ${state.vessel.distanceMeters} m.`,
          'BUOY',
          10000
        );
      } else {
        state.vessel.proximityLevel = 'CLEAR';
      }
    } else {
      state.vessel.proximityLevel = 'CLEAR';
    }

    // Update AC / Rectified DC waveform oscilloscope ring buffer
    state.waveform.ac.shift();
    state.waveform.ac.push(Number(state.physics.inducedAcV.toFixed(2)));
    state.waveform.dc.shift();
    state.waveform.dc.push(Number((state.cutoffActive ? 0 : state.physics.rectifiedDcV).toFixed(2)));
    state.waveform.relVel.shift();
    state.waveform.relVel.push(Number(relVelCmS.toFixed(2)));

    // Derive status labels
    let sysStatus = 'NORMAL';
    if (state.emergencyStop) sysStatus = 'E-STOP';
    else if (hasCritical || state.cutoffActive) sysStatus = 'CRITICAL';
    else if (hasWarning) sysStatus = 'WARNING';

    let protState = 'ARMED';
    if (state.emergencyStop) protState = 'E-STOP';
    else if (state.cutoffActive) protState = 'TRIPPED';
    else if (!state.protectionArmed) protState = 'DISARMED';

    const motionLabel =
      Math.abs(state.physics.pitchDeg) > 16 || wavePeakCm > 5.0
        ? 'High Swell'
        : Math.abs(state.physics.pitchDeg) > 8 || wavePeakCm > 3.9
        ? 'Dynamic'
        : 'Stable';

    // Update dynamic component health slightly under extreme stress & faults
    const stressPenalty = Math.max(0, (cableTensionN - 18) * 0.6);
    state.health.CABLE = state.faults.cableFault ? 18.0 : Number(Math.max(72, Math.min(99.5, 97.8 - stressPenalty)).toFixed(1));
    state.health.COIL = Number(Math.max(58, Math.min(99.2, 98.1 - Math.max(0, (mechLoadN - 20) * 0.4) - state.faults.biofoulingPct * 0.25)).toFixed(1));
    state.health.BUOY = state.faults.capsized ? 45.0 : Number(Math.max(62, Math.min(99.5, 99.2 - Math.max(0, (wavePeakCm - 5.5) * 1.1) - state.faults.biofoulingPct * 0.22)).toFixed(1));
    state.health.SONAR = state.faults.hcSr04Loss ? 12.0 : 98.4;
    state.health.IMU = state.faults.mpuStuckNoise ? 34.0 : 99.1;
    state.health.INA219 = state.faults.inaOpenCircuit ? 8.0 : 98.8;
    state.health.ESP32 = state.offline.wifiOnline
      ? Number((99.1 + Math.abs(Math.sin(state.simElapsedSec * 0.4)) * 0.6).toFixed(1))
      : 54.0;

    // Snapshot previous telemetry periodically for KPI deltas
    if (!state.previousTelemetry) {
      state.previousTelemetry = Object.assign({}, state.telemetry);
    }

    const reportedWaveHeight = state.faults.hcSr04Loss
      ? 0.0
      : Number((wavePeakCm + tinyNoise(state.simElapsedSec * 1.7, 0.06)).toFixed(2));
    const reportedTilt = state.faults.mpuStuckNoise
      ? Number((state.faults.frozenTiltDeg + Math.sin(state.simElapsedSec * 37) * 14.5).toFixed(1))
      : Number(state.physics.pitchDeg.toFixed(1));
    const reportedAccelZ = state.faults.mpuStuckNoise
      ? Number((state.faults.frozenAccelZ + Math.cos(state.simElapsedSec * 41) * 3.8).toFixed(2))
      : Number(state.physics.accelZ.toFixed(2));

    state.telemetry = {
      waveHeight: reportedWaveHeight,
      wavePeriod: Number((1 / Math.max(0.2, state.env.frequencyHz)).toFixed(2)),
      voltage: Number(displayDcV.toFixed(2)),
      acVoltage: Number(rmsAc.toFixed(2)),
      current: Number(displayCurrA.toFixed(2)),
      power: Number(displayPowerW.toFixed(2)),
      accelZ: reportedAccelZ,
      tilt: reportedTilt,
      roll: Number(state.physics.rollDeg.toFixed(1)),
      tensionN: Number(cableTensionN.toFixed(1)),
      mechLoadN: Number(mechLoadN.toFixed(1)),
      connQuality: state.health.ESP32,
      buoyMotionLabel: state.faults.capsized ? 'CAPSIZED' : motionLabel,
      protectionState: protState,
      systemStatus: sysStatus,
    };
  }

  function snapshotPreviousTelemetry() {
    state.previousTelemetry = Object.assign({}, state.telemetry);
  }

  function saveNotes() {
    safeSave(STORAGE_KEYS.notes, state.notes);
  }

  function saveAlerts() {
    safeSave(STORAGE_KEYS.alerts, state.alerts);
  }

  global.WaveGuardSim = {
    DIMENSIONS,
    TSUNAMI_OTP_REQUIRED,
    SCENARIOS,
    MEGATSUNAMIS,
    DEFAULT_THRESHOLDS,
    COMPONENT_CATALOG,
    state,
    sampleWaveSurface,
    getTsunamiPhaseLabel,
    getActiveMegatsunami,
    selectMegatsunami,
    step,
    applyScenario,
    triggerWaveSurge,
    triggerEmergencyStop,
    resetSimulation,
    restoreNormalConditions,
    saveThresholds,
    resetGpsAnchor,
    setWifiOnline,
    sendRemoteCommand,
    clearAllFaults,
    setBatteryChemistry,
    saveNotes,
    saveAlerts,
    snapshotPreviousTelemetry,
    setOnAlert,
    formatTime,
    formatAlertTime,
  };
})(window);
