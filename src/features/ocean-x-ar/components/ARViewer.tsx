import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  COMPONENT_CATALOG,
  type ArScalePreset,
  type ComponentKey,
  type InspectionMode,
} from '../data/seabasedS27Specifications';
import {
  buildSeabasedS27Assembly,
  exportSeabasedGlb,
  updateSeabasedS27Frame,
  type SeabasedAssemblyRefs,
} from '../scenes/SeabasedS27Scene';
import {
  buildProposedOceanFarm,
  disposeObjectTree,
  updateProposedOceanFarm,
  type OceanFarmRefs,
} from '../scenes/OceanFarmScene';
import { ModelScaleController } from '../systems/ModelScaleController';
import { WaveMotionController } from '../systems/WaveMotionController';
import { computeSimulatedEnergy, type EnergySimSnapshot } from '../systems/EnergySimulation';
import {
  detectArCapabilities,
  startWebXrArSession,
  type ArCapabilities,
} from '../systems/ARSessionManager';
import { TechnicalPanel } from './TechnicalPanel';
import { ComponentInspector } from './ComponentInspector';
import { Download, Pause, Play, RotateCcw, X } from '../../../components/ui/FlatIcons';

const COMPONENT_ORDER: ComponentKey[] = [
  'buoy',
  'tether',
  'guide_collar',
  'housing',
  'translator',
  'stator',
  'springs',
  'foundation',
  'subsea_cable',
];

const DEFAULT_CAM_POS = new THREE.Vector3(19, 14, 24);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 8.8, 0);
const UNDERWATER_CAM_POS = new THREE.Vector3(7.2, 4.4, 8.6);
const UNDERWATER_CAM_TARGET = new THREE.Vector3(0, 4.6, 0);
const FARM_CAM_POS = new THREE.Vector3(44, 30, 52);
const FARM_CAM_TARGET = new THREE.Vector3(4, 5.5, 2);

interface ArEngineState {
  mode: InspectionMode;
  oceanXray: boolean;
  energyFlowOn: boolean;
  wavePlaying: boolean;
  farmExpanded: boolean;
  waveHeightM: number;
  wavePeriodS: number;
  inArSession: boolean;
  placedInAr: boolean;
  camGoalPos: THREE.Vector3 | null;
  camGoalTarget: THREE.Vector3 | null;
}

export const ARViewer: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  // Live controllers held outside React renders for 60 FPS WebGL smoothness
  const scaleCtrlRef = useRef(new ModelScaleController());
  const waveCtrlRef = useRef(new WaveMotionController());
  const assemblyRef = useRef<SeabasedAssemblyRefs | null>(null);
  const farmRef = useRef<OceanFarmRefs | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const reticleRef = useRef<THREE.Mesh | null>(null);
  const anchorGroupRef = useRef<THREE.Group | null>(null);
  const xrSessionRef = useRef<XRSession | null>(null);
  const xrHitTestSourceRef = useRef<XRHitTestSource | null>(null);
  const hitTestRequestedRef = useRef(false);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const lastHitPoseMatRef = useRef<THREE.Matrix4 | null>(null);

  const engineStateRef = useRef<ArEngineState>({
    mode: 'complete',
    oceanXray: false,
    energyFlowOn: true,
    wavePlaying: true,
    farmExpanded: false,
    waveHeightM: 1.6,
    wavePeriodS: 7.5,
    inArSession: false,
    placedInAr: false,
    camGoalPos: null,
    camGoalTarget: null,
  });

  // UI state
  const [capabilities, setCapabilities] = useState<ArCapabilities | null>(null);
  const [mode, setMode] = useState<InspectionMode>('complete');
  const [oceanXray, setOceanXray] = useState(false);
  const [energyFlowOn, setEnergyFlowOn] = useState(true);
  const [wavePlaying, setWavePlaying] = useState(true);
  const [farmExpanded, setFarmExpanded] = useState(false);
  const [scalePreset, setScalePreset] = useState<ArScalePreset>('1:1');
  const [freeScaleVal, setFreeScaleVal] = useState(1.0);
  const [waveHeightM, setWaveHeightM] = useState(1.6);
  const [wavePeriodS, setWavePeriodS] = useState(7.5);
  const [selectedComponent, setSelectedComponent] = useState<ComponentKey | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [inArSession, setInArSession] = useState(false);
  const [placedInAr, setPlacedInAr] = useState(false);
  const [arStatusMsg, setArStatusMsg] = useState<string | null>(null);
  const [fallbackModalOpen, setFallbackModalOpen] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const [energySnapshot, setEnergySnapshot] = useState<EnergySimSnapshot>({
    simulatedPowerKw: 0,
    activeStep: 1,
    cablePulse: 0,
    generating: true,
  });

  // Sync React controls -> mutable engine ref
  useEffect(() => {
    const s = engineStateRef.current;
    s.mode = mode;
    s.oceanXray = oceanXray;
    s.energyFlowOn = energyFlowOn;
    s.wavePlaying = wavePlaying;
    s.farmExpanded = farmExpanded;
    s.waveHeightM = waveHeightM;
    s.wavePeriodS = wavePeriodS;
    s.inArSession = inArSession;
    s.placedInAr = placedInAr;
    waveCtrlRef.current.waveHeightM = waveHeightM;
    waveCtrlRef.current.wavePeriodS = wavePeriodS;
    waveCtrlRef.current.active = wavePlaying;
  }, [mode, oceanXray, energyFlowOn, wavePlaying, farmExpanded, waveHeightM, wavePeriodS, inArSession, placedInAr]);

  // Detect real WebXR capability once on mount (does NOT open camera)
  useEffect(() => {
    let active = true;
    void detectArCapabilities().then((caps) => {
      if (active) setCapabilities(caps);
    });
    return () => {
      active = false;
    };
  }, []);

  const applyScale = useCallback((nextScale: number) => {
    if (anchorGroupRef.current) {
      anchorGroupRef.current.scale.setScalar(nextScale);
    }
  }, []);

  const handleScalePreset = useCallback(
    (preset: ArScalePreset) => {
      setScalePreset(preset);
      const val = preset === 'free' ? scaleCtrlRef.current.setFreeScale(freeScaleVal) : scaleCtrlRef.current.setPreset(preset);
      setFreeScaleVal(val);
      applyScale(val);
    },
    [applyScale, freeScaleVal]
  );

  const handleFreeScaleChange = useCallback(
    (val: number) => {
      setScalePreset('free');
      const clamped = scaleCtrlRef.current.setFreeScale(val);
      setFreeScaleVal(clamped);
      applyScale(clamped);
    },
    [applyScale]
  );

  const flyCamera = useCallback((pos: THREE.Vector3, target: THREE.Vector3) => {
    engineStateRef.current.camGoalPos = pos.clone();
    engineStateRef.current.camGoalTarget = target.clone();
  }, []);

  const handleResetView = useCallback(() => {
    setMode('complete');
    setOceanXray(false);
    setSelectedComponent(null);
    if (farmExpanded) {
      flyCamera(FARM_CAM_POS, FARM_CAM_TARGET);
    } else {
      flyCamera(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
    }
  }, [farmExpanded, flyCamera]);

  const handleToggleUnderwater = useCallback(() => {
    if (mode === 'underwater') {
      setMode('complete');
      flyCamera(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
    } else {
      setMode('underwater');
      setOceanXray(true);
      flyCamera(UNDERWATER_CAM_POS, UNDERWATER_CAM_TARGET);
    }
  }, [flyCamera, mode]);

  const handleToggleCutaway = useCallback(() => {
    setMode((prev) => (prev === 'cutaway' ? 'complete' : 'cutaway'));
    setOceanXray(true);
  }, []);

  const handleToggleExploded = useCallback(() => {
    setMode((prev) => (prev === 'exploded' ? 'complete' : 'exploded'));
    setOceanXray(true);
    flyCamera(new THREE.Vector3(24, 15, 29), new THREE.Vector3(0, 9.2, 0));
  }, [flyCamera]);

  const handleToggleFarm = useCallback(() => {
    const next = !farmExpanded;
    setFarmExpanded(next);
    if (next && anchorGroupRef.current && !farmRef.current) {
      const farm = buildProposedOceanFarm(16.5);
      farmRef.current = farm;
      anchorGroupRef.current.add(farm.root);
    }
    if (farmRef.current) {
      farmRef.current.root.visible = next;
    }
    if (next) {
      flyCamera(FARM_CAM_POS, FARM_CAM_TARGET);
    } else {
      flyCamera(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
    }
  }, [farmExpanded, flyCamera]);

  const handlePlaceMachine = useCallback(() => {
    const anchor = anchorGroupRef.current;
    const hitMat = lastHitPoseMatRef.current;
    if (!anchor) return;
    if (hitMat) {
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      hitMat.decompose(pos, quat, scl);
      anchor.position.copy(pos);
      anchor.quaternion.copy(quat);
      anchor.scale.setScalar(scaleCtrlRef.current.getScale());
      anchor.visible = true;
      setPlacedInAr(true);
      setArStatusMsg('Machine anchored at detected surface — walk around to inspect at ' + scaleCtrlRef.current.getDisplayLabel() + '.');
    } else {
      setArStatusMsg('Move your camera slowly over a well-lit horizontal floor until the cyan reticle appears.');
    }
  }, []);

  const handleExitAr = useCallback(async () => {
    const session = xrSessionRef.current;
    if (session) {
      try {
        await session.end();
      } catch {
        // Ignore if browser already ended session
      }
    }
  }, []);

  const handleEnterAr = useCallback(async () => {
    setArStatusMsg(null);
    if (!capabilities?.webxrSupported || !capabilities.isHttpsOrLocalhost) {
      setFallbackModalOpen(true);
      return;
    }
    const renderer = rendererRef.current;
    if (!renderer) return;

    try {
      const session = await startWebXrArSession(overlayRef.current);
      xrSessionRef.current = session;
      hitTestRequestedRef.current = false;
      xrHitTestSourceRef.current = null;

      await renderer.xr.setSession(session);
      renderer.setClearColor(0x000000, 0);
      if (sceneRef.current) {
        sceneRef.current.background = null;
        sceneRef.current.fog = null;
      }
      if (assemblyRef.current) {
        assemblyRef.current.oceanSurfaceMesh.visible = true;
        assemblyRef.current.seabedMesh.visible = false;
      }
      if (anchorGroupRef.current) {
        anchorGroupRef.current.visible = false;
      }
      setInArSession(true);
      setPlacedInAr(false);
      setArStatusMsg('Point your smartphone camera at a flat floor to place Seabased S2.7.');

      session.addEventListener('select', () => {
        if (lastHitPoseMatRef.current && anchorGroupRef.current) {
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scl = new THREE.Vector3();
          lastHitPoseMatRef.current.decompose(pos, quat, scl);
          anchorGroupRef.current.position.copy(pos);
          anchorGroupRef.current.quaternion.copy(quat);
          anchorGroupRef.current.scale.setScalar(scaleCtrlRef.current.getScale());
          anchorGroupRef.current.visible = true;
          setPlacedInAr(true);
          setArStatusMsg('Seabased S2.7 placed! Walk around to inspect or tap OCEAN X-RAY.');
        }
      });

      session.addEventListener('end', () => {
        xrSessionRef.current = null;
        xrHitTestSourceRef.current = null;
        hitTestRequestedRef.current = false;
        lastHitPoseMatRef.current = null;
        if (reticleRef.current) reticleRef.current.visible = false;
        if (sceneRef.current) {
          sceneRef.current.background = new THREE.Color(0x031120);
          sceneRef.current.fog = new THREE.FogExp2(0x031120, 0.0095);
        }
        if (assemblyRef.current) {
          assemblyRef.current.seabedMesh.visible = true;
        }
        if (anchorGroupRef.current) {
          anchorGroupRef.current.position.set(0, 0, 0);
          anchorGroupRef.current.quaternion.identity();
          anchorGroupRef.current.scale.setScalar(scaleCtrlRef.current.getScale());
          anchorGroupRef.current.visible = true;
        }
        setInArSession(false);
        setPlacedInAr(false);
        setArStatusMsg('AR session ended — camera released.');
      });
    } catch (err) {
      setArStatusMsg(
        err instanceof Error
          ? `Unable to start AR session: ${err.message}`
          : 'Unable to start WebXR AR session on this device.'
      );
      setFallbackModalOpen(true);
    }
  }, [capabilities]);

  const handleExportGlb = useCallback(async () => {
    const refs = assemblyRef.current;
    if (!refs || exportingGlb) return;
    setExportingGlb(true);
    try {
      const blob = await exportSeabasedGlb(refs);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'waveguard-seabased-s27.glb';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setArStatusMsg('Exported waveguard-seabased-s27.glb (1:1 metric scale).');
    } catch (err) {
      setArStatusMsg(err instanceof Error ? `Export failed: ${err.message}` : 'GLB export failed.');
    } finally {
      setExportingGlb(false);
    }
  }, [exportingGlb]);

  const handleCycleNextComponent = useCallback(() => {
    setSelectedComponent((prev) => {
      if (!prev) return COMPONENT_ORDER[0];
      const idx = COMPONENT_ORDER.indexOf(prev);
      return COMPONENT_ORDER[(idx + 1) % COMPONENT_ORDER.length];
    });
  }, []);

  // Main Three.js + WebXR initialization
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x031120);
    scene.fog = new THREE.FogExp2(0x031120, 0.0095);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      260
    );
    camera.position.copy(DEFAULT_CAM_POS);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.5;
    controls.maxDistance = 120;
    controls.maxPolarAngle = Math.PI * 0.94;
    controls.target.copy(DEFAULT_CAM_TARGET);
    controls.update();

    // Cancel smooth camera fly whenever user grabs the screen
    const cancelCamGoal = () => {
      engineStateRef.current.camGoalPos = null;
      engineStateRef.current.camGoalTarget = null;
    };
    controls.addEventListener('start', cancelCamGoal);

    // Balanced marine daylight + deep underwater bounce
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0b3a53, 1.35);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
    sunLight.position.set(18, 34, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 28;
    sunLight.shadow.camera.bottom = -10;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-16, 12, -18);
    scene.add(rimLight);

    const underwaterFill = new THREE.PointLight(0x00e5ff, 18, 28, 1.6);
    underwaterFill.position.set(3.5, 5.2, 4.5);
    scene.add(underwaterFill);

    // Subtle polar reference grid on seabed for spatial scale cues
    const grid = new THREE.GridHelper(64, 32, 0x0ea5e9, 0x0f2942);
    grid.position.y = -0.01;
    scene.add(grid);

    // Anchor root holding S2.7 (and optional ocean farm)
    const anchorGroup = new THREE.Group();
    anchorGroup.name = 'AR_Anchor_Root';
    scene.add(anchorGroup);
    anchorGroupRef.current = anchorGroup;

    const assembly = buildSeabasedS27Assembly(16.5);
    assemblyRef.current = assembly;
    anchorGroup.add(assembly.root);

    // Subtle cyan selection ring that highlights whichever component is inspected
    const selRingGeo = new THREE.TorusGeometry(1.5, 0.06, 10, 40);
    selRingGeo.rotateX(Math.PI / 2);
    const selRing = new THREE.Mesh(
      selRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.9 })
    );
    selRing.visible = false;
    anchorGroup.add(selRing);
    selectionRingRef.current = selRing;

    // WebXR horizontal surface placement reticle ring
    const reticleGeo = new THREE.RingGeometry(0.45, 0.62, 36).rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const reticle = new THREE.Mesh(reticleGeo, reticleMat);
    reticle.matrixAutoUpdate = false;
    reticle.visible = false;
    scene.add(reticle);
    reticleRef.current = reticle;

    // Pointer raycast for tapping/clicking any of the 9 S2.7 components
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 7) return; // Ignore drags
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(assembly.inspectableObjects, true);
      if (hits.length > 0) {
        const key = hits[0].object.userData.componentKey as ComponentKey | undefined;
        if (key && COMPONENT_CATALOG[key]) {
          setSelectedComponent(key);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Main animation + WebXR hit-test loop
    const clock = new THREE.Clock();
    let lastHudPush = 0;

    renderer.setAnimationLoop((_time: number, frame?: XRFrame) => {
      const dtS = Math.min(0.05, clock.getDelta());
      const elapsedS = clock.elapsedTime;
      const st = engineStateRef.current;

      // WebXR surface hit-testing when inside an active mobile camera session
      if (frame && st.inArSession) {
        const session = renderer.xr.getSession();
        const refSpace = renderer.xr.getReferenceSpace();
        if (session && !hitTestRequestedRef.current) {
          hitTestRequestedRef.current = true;
          session
            .requestReferenceSpace('viewer')
            .then((viewerSpace) => session.requestHitTestSource?.({ space: viewerSpace }))
            .then((src) => {
              xrHitTestSourceRef.current = src ?? null;
            })
            .catch(() => {
              xrHitTestSourceRef.current = null;
            });
        }

        const hitSource = xrHitTestSourceRef.current;
        if (hitSource && refSpace) {
          const results = frame.getHitTestResults(hitSource);
          if (results.length > 0) {
            const pose = results[0].getPose(refSpace);
            if (pose) {
              reticle.visible = !st.placedInAr;
              reticle.matrix.fromArray(pose.transform.matrix);
              if (!lastHitPoseMatRef.current) {
                lastHitPoseMatRef.current = new THREE.Matrix4();
              }
              lastHitPoseMatRef.current.fromArray(pose.transform.matrix);
            }
          } else {
            reticle.visible = false;
          }
        }
      }

      // Synchronized wave motion & electrical simulation
      const waveSample = waveCtrlRef.current.step(dtS);
      const energy = computeSimulatedEnergy(st.waveHeightM, waveSample, elapsedS);

      updateSeabasedS27Frame(assembly, waveSample, {
        mode: st.mode,
        oceanXray: st.oceanXray,
        energyFlowOn: st.energyFlowOn,
        cablePulse: energy.cablePulse,
        elapsedS,
        dtS,
      });

      if (farmRef.current && st.farmExpanded) {
        updateProposedOceanFarm(farmRef.current, waveCtrlRef.current, {
          oceanXray: st.oceanXray,
          energyFlowOn: st.energyFlowOn,
          cablePulse: energy.cablePulse,
          elapsedS,
          dtS,
        });
      }

      // Smooth non-blocking camera preset transitions
      if (!st.inArSession && st.camGoalPos && st.camGoalTarget) {
        const lerpF = Math.min(1, dtS * 4.5);
        camera.position.lerp(st.camGoalPos, lerpF);
        controls.target.lerp(st.camGoalTarget, lerpF);
        if (
          camera.position.distanceTo(st.camGoalPos) < 0.08 &&
          controls.target.distanceTo(st.camGoalTarget) < 0.08
        ) {
          st.camGoalPos = null;
          st.camGoalTarget = null;
        }
      }

      if (!st.inArSession) {
        grid.visible = !st.farmExpanded;
        controls.update();
      } else {
        grid.visible = false;
      }

      // Keep subtle pulse ring centered & scaled on selected component
      if (selRing.visible) {
        const base = Number(selRing.userData.baseScale ?? 1);
        const pulse = base * (1 + 0.05 * Math.sin(elapsedS * 5.0));
        selRing.scale.set(pulse, 1, pulse);
        if (selRing.userData.trackBuoy) {
          selRing.position.y = assembly.buoyGroup.position.y + 0.9;
        } else if (selRing.userData.trackTether) {
          selRing.position.y = (assembly.buoyGroup.position.y + assembly.baseGeneratorTopY) * 0.5;
        }
      }

      renderer.render(scene, camera);

      // Push live telemetry snapshot to React at ~5 Hz
      if (elapsedS - lastHudPush > 0.2) {
        lastHudPush = elapsedS;
        setEnergySnapshot(energy);
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', cancelCamGoal);
      controls.dispose();

      if (xrSessionRef.current) {
        void xrSessionRef.current.end().catch(() => {});
        xrSessionRef.current = null;
      }
      if (farmRef.current) {
        disposeObjectTree(farmRef.current.root);
        farmRef.current = null;
      }
      disposeObjectTree(assembly.root);
      grid.geometry.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      selRingGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      assemblyRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  // Update visual selection highlight ring when user taps/selects a component
  useEffect(() => {
    const ring = selectionRingRef.current;
    const assembly = assemblyRef.current;
    if (!ring || !assembly) return;
    if (!selectedComponent) {
      ring.visible = false;
      return;
    }

    const posMap: Record<ComponentKey, { y: number; r: number }> = {
      buoy: { y: assembly.buoyGroup.position.y + 0.9, r: 3.45 },
      tether: { y: (assembly.buoyGroup.position.y + assembly.baseGeneratorTopY) * 0.5, r: 0.7 },
      guide_collar: { y: assembly.baseGeneratorTopY + 0.45, r: 0.65 },
      housing: { y: 4.8, r: 1.55 },
      translator: { y: 4.2, r: 1.05 },
      stator: { y: 4.2, r: 1.15 },
      springs: { y: 7.6, r: 0.65 },
      foundation: { y: 0.4, r: 3.4 },
      subsea_cable: { y: 0.35, r: 1.1 },
    };
    const cfg = posMap[selectedComponent];
    ring.position.set(0, cfg.y, 0);
    ring.userData.baseScale = cfg.r / 1.5;
    ring.userData.trackBuoy = selectedComponent === 'buoy';
    ring.userData.trackTether = selectedComponent === 'tether';
    ring.scale.setScalar(cfg.r / 1.5);
    ring.visible = true;
  }, [selectedComponent]);

  const btnCls = (active: boolean, accent: 'cyan' | 'amber' | 'emerald' | 'rose' = 'cyan') => {
    const activeMap = {
      cyan: 'border-cyan-300 bg-cyan-400 text-[#02101d] shadow-[0_0_16px_rgba(0,229,255,0.45)]',
      amber: 'border-amber-300 bg-amber-400 text-[#1b1200] shadow-[0_0_14px_rgba(251,191,36,0.4)]',
      emerald: 'border-emerald-300 bg-emerald-400 text-[#021810]',
      rose: 'border-rose-300 bg-rose-500 text-white',
    };
    return `inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold tracking-wide transition-all active:scale-95 ${
      active
        ? activeMap[accent]
        : 'border-cyan-400/25 bg-[#051526]/85 text-slate-100 hover:border-cyan-300/60 hover:bg-[#09243f]'
    }`;
  };

  const scaleDisplayLabel =
    scalePreset === '1:1'
      ? '1:1 FULL SCALE'
      : scalePreset === 'free'
      ? freeScaleVal >= 0.99
        ? `${freeScaleVal.toFixed(2)}×`
        : `1:${Math.round(1 / Math.max(0.01, freeScaleVal))}`
      : `${scalePreset} MODEL`;

  return (
    <div
      ref={overlayRef}
      className={`relative h-[100dvh] w-screen overflow-hidden select-none text-slate-100 ${
        inArSession ? 'bg-transparent' : 'bg-[#031120]'
      }`}
    >
      {/* Full-screen Three.js / WebXR Canvas */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-[#04111F]/88 px-3 py-1.5 text-xs font-bold text-slate-100 backdrop-blur-md hover:border-cyan-300 hover:text-cyan-200"
          >
            ← Dashboard
          </Link>
          <div className="hidden sm:block rounded-xl border border-white/10 bg-[#04111F]/85 px-3 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="text-xs font-bold tracking-wide text-white">
                WAVEGUARD OCEAN-X
              </span>
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                Seabased S2.7 • {scaleDisplayLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {/* Honest AR / Mode Status Pill */}
          <span
            className={`hidden md:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-bold backdrop-blur-md ${
              inArSession
                ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-300'
                : capabilities?.webxrSupported
                ? 'border-cyan-400/40 bg-[#04111F]/85 text-cyan-300'
                : 'border-amber-400/40 bg-amber-950/60 text-amber-200'
            }`}
          >
            {inArSession
              ? 'LIVE WEBXR AR'
              : capabilities?.webxrSupported
              ? 'WEBXR AR READY'
              : '3D INSPECTOR (AR FALLBACK)'}
          </span>

          <button
            type="button"
            onClick={() => setHudHidden((h) => !h)}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-white/15 bg-[#04111F]/85 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md hover:bg-[#09243f]"
          >
            {hudHidden ? 'Show UI' : 'Max View'}
          </button>

          {!hudHidden && (
            <TechnicalPanel
              open={panelOpen}
              onToggle={() => setPanelOpen((o) => !o)}
              waveHeightM={waveHeightM}
              onWaveHeightChange={setWaveHeightM}
              wavePeriodS={wavePeriodS}
              onWavePeriodChange={setWavePeriodS}
              energySnapshot={energySnapshot}
              energyFlowOn={energyFlowOn}
              farmExpanded={farmExpanded}
              scaleLabel={scaleDisplayLabel}
            />
          )}
        </div>
      </header>

      {/* Subtle status banner (AR placement prompts, GLB export confirm, non-HTTPS notice) */}
      {!hudHidden && (arStatusMsg || (capabilities && !capabilities.webxrSupported && !inArSession)) && (
        <div className="pointer-events-none fixed inset-x-0 top-[60px] z-10 flex justify-center px-3">
          <div className="pointer-events-auto flex max-w-xl items-center gap-2 rounded-xl border border-cyan-400/30 bg-[#04111F]/88 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
            <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400" />
            <span className="leading-snug">{arStatusMsg ?? capabilities?.reason}</span>
            {arStatusMsg && (
              <button
                type="button"
                onClick={() => setArStatusMsg(null)}
                className="ml-1 shrink-0 text-slate-400 hover:text-white"
                aria-label="Dismiss status message"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Selected Component Inspector (left side on desktop, above controls on mobile) */}
      {!hudHidden && selectedComponent && (
        <div className="pointer-events-none fixed bottom-[106px] left-3 right-3 z-20 flex justify-start sm:bottom-[104px] sm:right-auto">
          <ComponentInspector
            selectedKey={selectedComponent}
            onClose={() => setSelectedComponent(null)}
            onCycleNext={handleCycleNextComponent}
          />
        </div>
      )}

      {/* Bottom Touch-Friendly Control Deck */}
      {!hudHidden && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 p-2.5 sm:p-3.5">
          <div className="pointer-events-auto mx-auto max-w-6xl space-y-2 rounded-2xl border border-cyan-400/25 bg-[#04111F]/90 p-2.5 shadow-2xl backdrop-blur-md">
            {/* Row 1: Primary AR + Scale Controls + Live kW Readout */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
              <div className="flex items-center gap-1.5">
                {!inArSession ? (
                  <button
                    type="button"
                    onClick={() => void handleEnterAr()}
                    className={btnCls(true, 'cyan')}
                  >
                    ENTER AR
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePlaceMachine}
                      className={btnCls(!placedInAr, 'emerald')}
                    >
                      PLACE MACHINE
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExitAr()}
                      className={btnCls(true, 'rose')}
                    >
                      EXIT AR
                    </button>
                  </>
                )}

                <span className="mx-0.5 h-6 w-px bg-white/15 shrink-0" />

                {(['1:1', '1:5', '1:10'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleScalePreset(preset)}
                    className={btnCls(scalePreset === preset, 'amber')}
                  >
                    {preset === '1:1' ? 'FULL SCALE' : preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleScalePreset('free')}
                  className={btnCls(scalePreset === 'free', 'amber')}
                >
                  FREE
                </button>
                {scalePreset === 'free' && (
                  <input
                    type="range"
                    min={0.05}
                    max={1.25}
                    step={0.05}
                    value={freeScaleVal}
                    onChange={(e) => handleFreeScaleChange(Number(e.target.value))}
                    aria-label="Free scale factor"
                    className="h-2 w-24 shrink-0 cursor-pointer accent-amber-400"
                  />
                )}
              </div>

              <div className="hidden lg:flex shrink-0 items-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-950/40 px-2.5 py-1.5 font-mono text-[11px]">
                <span className="text-slate-400">SIM:</span>
                <span className="font-bold text-cyan-300 tabular-nums">
                  {energyFlowOn ? energySnapshot.simulatedPowerKw.toFixed(1) : '0.0'} kW
                </span>
                <span className="text-slate-500">|</span>
                <span className="text-slate-300">Rated 100 kW</span>
              </div>
            </div>

            {/* Row 2: Inspection Modes, X-Ray, Conversion Flow, Proposed Farm & Reset */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setOceanXray((x) => !x)}
                className={btnCls(oceanXray, 'cyan')}
              >
                OCEAN X-RAY
              </button>
              <button
                type="button"
                onClick={handleToggleCutaway}
                className={btnCls(mode === 'cutaway', 'cyan')}
              >
                CUTAWAY
              </button>
              <button
                type="button"
                onClick={handleToggleUnderwater}
                className={btnCls(mode === 'underwater', 'cyan')}
              >
                UNDERWATER VIEW
              </button>
              <button
                type="button"
                onClick={handleToggleExploded}
                className={btnCls(mode === 'exploded', 'cyan')}
              >
                EXPLODED VIEW
              </button>
              <button
                type="button"
                onClick={() => setEnergyFlowOn((e) => !e)}
                className={btnCls(energyFlowOn, 'emerald')}
              >
                ENERGY CONVERSION
              </button>
              <button
                type="button"
                onClick={() => setSelectedComponent((prev) => prev ?? 'buoy')}
                className={btnCls(selectedComponent !== null, 'amber')}
              >
                COMPONENT INSPECTION
              </button>
              <button
                type="button"
                onClick={handleToggleFarm}
                className={btnCls(farmExpanded, 'cyan')}
              >
                {farmExpanded ? 'SINGLE UNIT' : 'EXPAND ENERGY FARM'}
              </button>
              <button
                type="button"
                onClick={() => setWavePlaying((p) => !p)}
                className={btnCls(false)}
                title={wavePlaying ? 'Pause wave motion' : 'Resume wave motion'}
              >
                {wavePlaying ? <Pause size={14} /> : <Play size={14} />}
                <span className="hidden sm:inline">{wavePlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className={btnCls(false)}
              >
                <RotateCcw size={14} />
                RESET VIEW
              </button>
              <button
                type="button"
                onClick={() => void handleExportGlb()}
                disabled={exportingGlb}
                className={btnCls(false)}
              >
                <Download size={14} />
                {exportingGlb ? 'Exporting…' : '.GLB'}
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Honest Fallback Modal for Desktop / HTTP / iOS Safari without inline WebXR */}
      {fallbackModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-cyan-400/40 bg-[#051424] p-5 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">
                  HONEST AR CAPABILITY CHECK
                </span>
                <h2 className="mt-1 text-base font-bold text-white">
                  Native Mobile WebXR Unavailable Here
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFallbackModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
              {capabilities?.reason ??
                'This browser does not currently expose WebXR immersive-ar hit-testing.'}
            </p>

            <ul className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-slate-200">
              <li>
                <strong className="text-cyan-300">Android Chrome (HTTPS):</strong> Open this route
                over HTTPS (e.g., deployed Vercel URL) and tap <strong>ENTER AR</strong> for native
                1:1 floor placement.
              </li>
              <li>
                <strong className="text-amber-300">iOS Safari:</strong> Export the true 1:1{' '}
                <code>.GLB</code> model below and open/convert it for Quick Look AR on iPhone/iPad.
              </li>
              <li>
                <strong className="text-emerald-300">Desktop / HTTP:</strong> Continue using the
                full-scale interactive 3D X-Ray & Cutaway inspector behind this modal.
              </li>
            </ul>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleExportGlb()}
                disabled={exportingGlb}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
              >
                <Download size={14} />
                {exportingGlb ? 'Exporting…' : 'Export 1:1 .GLB'}
              </button>
              <button
                type="button"
                onClick={() => setFallbackModalOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-[#02101d] hover:bg-cyan-300"
              >
                Continue in 3D Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ARViewer;
