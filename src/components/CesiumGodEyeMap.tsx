import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Globe,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Orbit,
  Plus,
  RotateCcw,
  Search,
  Target,
  Waves,
  X,
} from './ui/FlatIcons';
import type { DeviceLocationRecord } from '../pages/LocationPage';
import {
  buildOceanGridCanvas,
  type OceanBBox,
  type OceanGridPoint,
  type RasterLayerKey,
} from './CesiumOceanLayers';
import {
  OCEAN_LAYER_CATALOG,
  OCEAN_LAYER_GROUPS,
  type OceanTileLayerDef,
} from './oceanLayerCatalog';
import { MARITIME_PORTS, type MaritimePort } from './portsCatalog';
import { OCEAN_ELEMENTS, type OceanElementDef } from './oceanElementsCatalog';
import {
  AIS_REGION_JUMPS,
  formatAisAge,
  getBlueBoxIcon,
  type AisRegionJump,
  type AisStatsPayload,
  type AisTrackPoint,
  type LiveAisPayload,
  type LiveAisVessel,
} from './GlobalAisVessels';
import {
  createCesiumWaterPrimitive,
  createLocalTsunamiWaterPrimitive,
  pruneGhostWaterPrimitives,
  resolveWaterUniforms,
  updateCesiumWaterSimulation,
} from './CesiumWaterSurface';
import {
  getMegatsunamiById,
  MEGATSUNAMIS,
  type MegatsunamiEvent,
} from './megatsunamisCatalog';
import {
  HOLOGRAM_ANIM_DURATION_S,
  HOLOGRAM_SCATTER_RADIUS,
  HOLOGRAM_VERTICAL_OFFSET,
  loadHologramBuildingsTileset,
  setHologramShaderState,
} from './CesiumHologramBuildings';
import { cn } from '../lib/utils';

const CESIUM_VERSION = '1.124';
const CESIUM_BASE_URL = `https://cesium.com/downloads/cesiumjs/releases/${CESIUM_VERSION}/Build/Cesium/`;
const CESIUM_JS_URL = `${CESIUM_BASE_URL}Cesium.js`;
const CESIUM_CSS_URL = `${CESIUM_BASE_URL}Widgets/widgets.css`;

const OCEAN_API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8008';

// Safe zoom bounds (meters) — keeps Esri/CARTO/OSM satellite tiles crisp and prevents black void clipping
const MIN_ALT_M = 220;
const MAX_ALT_M = 18000000;
const LOG_MIN = Math.log10(MIN_ALT_M);
const LOG_MAX = Math.log10(MAX_ALT_M);

function altToSlider(altM: number): number {
  const clamped = Math.max(MIN_ALT_M, Math.min(MAX_ALT_M, Number.isFinite(altM) ? altM : 500));
  const t = (Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN);
  return Math.round((1 - t) * 100);
}

function sliderToAlt(val: number): number {
  const t = 1 - Math.max(0, Math.min(100, val)) / 100;
  return Math.max(MIN_ALT_M, Math.min(MAX_ALT_M, Math.pow(10, LOG_MIN + t * (LOG_MAX - LOG_MIN))));
}

export interface GlobalDevicePin {
  device_id: string;
  name: string;
  status: string;
  location: DeviceLocationRecord | null;
}

type LayerMode = 'satellite' | 'dark' | 'streets';
type CameraMode = 'tactical' | 'top' | 'global';
type WaveSimPreset = 'live' | 'calm' | 'moderate' | 'rough' | 'extreme' | 'surge';

const WAVE_PRESETS: Record<
  Exclude<WaveSimPreset, 'live'>,
  { label: string; hs: number; tp: number; dir: number }
> = {
  calm: { label: 'CALM', hs: 0.4, tp: 5.5, dir: 95 },
  moderate: { label: 'MOD', hs: 1.5, tp: 8.0, dir: 110 },
  rough: { label: 'ROUGH', hs: 2.8, tp: 10.2, dir: 120 },
  extreme: { label: 'EXTREME', hs: 4.5, tp: 12.5, dir: 130 },
  surge: { label: 'SURGE', hs: 6.2, tp: 14.5, dir: 135 },
};

interface LivePortWave {
  timestamp?: string;
  significant_wave_height_m: number | null;
  wave_direction_deg: number | null;
  wave_period_s: number | null;
  wind_wave_height_m: number | null;
  swell_wave_height_m: number | null;
  current_speed_ms: number | null;
  current_direction_deg: number | null;
}

interface CesiumGodEyeMapProps {
  deviceId: string;
  latestLoc: DeviceLocationRecord;
  history: DeviceLocationRecord[];
  allDevices?: GlobalDevicePin[];
  viewMode?: '3d' | '2d';
  onViewModeChange?: (mode: '3d' | '2d') => void;
  onFallbackTo2D?: () => void;
  isStale?: boolean;
  defaultShowOceanPanel?: boolean;
  defaultShowPorts?: boolean;
  defaultShowWaveSim?: boolean;
  defaultShowFleet?: boolean;
  activePortIds?: string[];
  onTogglePortId?: (portId: string) => void;
  focusPortRequest?: { port: MaritimePort; seq: number } | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    Cesium?: any;
    CESIUM_BASE_URL?: string;
  }
}

let cesiumLoadPromise: Promise<any> | null = null;

function loadCesium(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
  if (window.Cesium) return Promise.resolve(window.Cesium);
  if (cesiumLoadPromise) return cesiumLoadPromise;

  window.CESIUM_BASE_URL = CESIUM_BASE_URL;

  cesiumLoadPromise = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[data-cesium-css="${CESIUM_VERSION}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CESIUM_CSS_URL;
      link.setAttribute('data-cesium-css', CESIUM_VERSION);
      document.head.appendChild(link);
    }

    const existing = document.querySelector(
      `script[data-cesium-js="${CESIUM_VERSION}"]`
    ) as HTMLScriptElement | null;
    if (existing) {
      if (window.Cesium) {
        resolve(window.Cesium);
        return;
      }
      existing.addEventListener('load', () =>
        window.Cesium ? resolve(window.Cesium) : reject(new Error('Cesium global missing.'))
      );
      existing.addEventListener('error', () => {
        cesiumLoadPromise = null;
        reject(new Error('Failed to load CesiumJS from CDN.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = CESIUM_JS_URL;
    script.async = true;
    script.setAttribute('data-cesium-js', CESIUM_VERSION);
    script.onload = () => {
      if (window.Cesium) resolve(window.Cesium);
      else {
        cesiumLoadPromise = null;
        reject(new Error('CesiumJS loaded without exposing window.Cesium.'));
      }
    };
    script.onerror = () => {
      cesiumLoadPromise = null;
      reject(new Error('Could not reach CesiumJS CDN. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return cesiumLoadPromise;
}

function createImageryProvider(Cesium: any, mode: LayerMode) {
  if (mode === 'satellite') {
    return new Cesium.UrlTemplateImageryProvider({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 19,
      credit: 'Imagery © Esri, Maxar, Earthstar Geographics',
    });
  }
  if (mode === 'dark') {
    return new Cesium.UrlTemplateImageryProvider({
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      subdomains: ['a', 'b', 'c', 'd'],
      maximumLevel: 19,
      credit: '© CARTO, © OpenStreetMap contributors',
    });
  }
  return new Cesium.UrlTemplateImageryProvider({
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maximumLevel: 19,
    credit: '© OpenStreetMap contributors',
  });
}

function formatAltitude(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters >= 1000000) return `${(meters / 1000000).toFixed(1)}M m`;
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters >= 100000 ? 0 : 1)} km`;
  return `${meters.toFixed(0)} m`;
}

function waveHeightColor(hs: number): string {
  if (hs >= 3.0) return '#EF4444';
  if (hs >= 2.0) return '#F59E0B';
  if (hs >= 1.0) return '#00E5FF';
  return '#2DD4BF';
}

export const CesiumGodEyeMap: React.FC<CesiumGodEyeMapProps> = ({
  deviceId,
  latestLoc,
  history,
  allDevices = [],
  viewMode = '3d',
  onViewModeChange,
  onFallbackTo2D,
  isStale = false,
  defaultShowOceanPanel = false,
  defaultShowPorts = false,
  defaultShowWaveSim = false,
  defaultShowFleet = false,
  activePortIds,
  onTogglePortId,
  focusPortRequest = null,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const cesiumRef = useRef<any>(null);
  const imageryLayerRef = useRef<any>(null);
  const overlayLayersRef = useRef<Map<string, any>>(new Map());
  const liveVectorDsRef = useRef<any>(null);
  const windDsRef = useRef<any>(null);
  const fleetDsRef = useRef<any>(null);
  const liveShipsDsRef = useRef<any>(null);
  const shipTrackDsRef = useRef<any>(null);
  const liveShipsRef = useRef<LiveAisVessel[]>([]);
  const marineDsRef = useRef<any>(null);
  const portsDsRef = useRef<any>(null);
  const waveSimDsRef = useRef<any>(null);
  const megatsunamiDsRef = useRef<any>(null);
  const localTsunamiWaterRef = useRef<any>(null);
  const waterPrimitiveRef = useRef<any>(null);
  const hologramTilesetRef = useRef<any>(null);
  const hologramShaderRef = useRef<any>(null);
  const hologramPreUpdateRef = useRef<(() => void) | null>(null);
  const hologramProgressRef = useRef<number>(0);
  const hologramAnimStartRef = useRef<number>(0);
  const hologramAnimatingRef = useRef<boolean>(false);
  const hologramTokenRef = useRef<string>('');
  const orbitActiveRef = useRef(false);
  const orbitListenerRef = useRef<(() => void) | null>(null);
  const lastCoordKeyRef = useRef<string>('');
  const opacityRef = useRef<number>(0.72);
  const layerModeRef = useRef<LayerMode>('satellite');
  const viewModeRef = useRef<'3d' | '2d'>(viewMode);
  const selectPortRef = useRef<(port: MaritimePort) => void>(() => {});
  const isDraggingZoomRef = useRef<boolean>(false);
  const isFlyingRef = useRef<boolean>(false);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [layerMode, setLayerMode] = useState<LayerMode>('satellite');
  const [orbiting, setOrbiting] = useState(false);
  const [locZoomMaxIn, setLocZoomMaxIn] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showOceanPanel, setShowOceanPanel] = useState(defaultShowOceanPanel);
  const [showPorts, setShowPorts] = useState(defaultShowPorts);
  const [showFleet, setShowFleet] = useState(defaultShowFleet);
  const [selectedElement, setSelectedElement] = useState<OceanElementDef | null>(null);
  const [showGlobalShips, setShowGlobalShips] = useState(false);
  const [showShipsPanel, setShowShipsPanel] = useState(false);
  const [aisMovingOnly, setAisMovingOnly] = useState(false);
  const [aisTypeFilter, setAisTypeFilter] = useState<string>('ALL');
  const [aisShowBoxes, setAisShowBoxes] = useState(true);
  const [aisShowLabels, setAisShowLabels] = useState(true);
  const [aisShowVectors, setAisShowVectors] = useState(true);
  const [aisAutoRefresh, setAisAutoRefresh] = useState(false);
  const [aisRegion, setAisRegion] = useState<string>('world');
  const [aisData, setAisData] = useState<LiveAisPayload | null>(null);
  const [aisStats, setAisStats] = useState<AisStatsPayload | null>(null);
  const [aisLoading, setAisLoading] = useState(false);
  const [aisError, setAisError] = useState<string>('');
  const [selectedVessel, setSelectedVessel] = useState<LiveAisVessel | null>(null);
  const [vesselTrackPts, setVesselTrackPts] = useState<AisTrackPoint[]>([]);
  const [vesselTrackLoading, setVesselTrackLoading] = useState(false);
  const [showOceanModes, setShowOceanModes] = useState(defaultShowWaveSim);
  const [showBuoySim, setShowBuoySim] = useState(false);
  const [showGlobalWater, setShowGlobalWater] = useState(true);
  const [waterIntensity, setWaterIntensity] = useState(1.25);
  const [oceanMode, setOceanMode] = useState<WaveSimPreset>('live');
  const [oceanPlaying, setOceanPlaying] = useState(true);
  const [oceanCycleActive, setOceanCycleActive] = useState(false);
  const [buoyPreset, setBuoyPreset] = useState<WaveSimPreset>('live');
  const [buoyPlaying, setBuoyPlaying] = useState(true);
  const [showTsunamis, setShowTsunamis] = useState(false);
  const [selectedTsunamiId, setSelectedTsunamiId] = useState<string>(MEGATSUNAMIS[0].id);
  const [showHologram, setShowHologram] = useState(false);
  const [hologramStatus, setHologramStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [hologramProviderLabel, setHologramProviderLabel] = useState<string>('');
  const [hologramError, setHologramError] = useState<string>('');
  const [hologramProgress, setHologramProgress] = useState<number>(0);
  const [hologramTokenInput, setHologramTokenInput] = useState<string>('');
  const [hologramRetrySeq, setHologramRetrySeq] = useState<number>(0);
  const [selectedPort, setSelectedPort] = useState<MaritimePort | null>(
    defaultShowPorts ? MARITIME_PORTS[0] : null
  );
  const [portLiveWave, setPortLiveWave] = useState<LivePortWave | null>(null);
  const [portLoading, setPortLoading] = useState(false);
  const [layerSearch, setLayerSearch] = useState('');
  const [enabledLayerIds, setEnabledLayerIds] = useState<string[]>([]);
  const [oceanOpacity, setOceanOpacity] = useState(0.72);
  const [showMarineLife, setShowMarineLife] = useState(false);
  const [showVessel, setShowVessel] = useState(false);
  const [oceanLayerNote, setOceanLayerNote] = useState<string>('');
  const [oceanLegend, setOceanLegend] = useState<Array<{ label: string; color: string }>>([]);
  const [zoomSlider, setZoomSlider] = useState<number>(altToSlider(450));
  const [camHud, setCamHud] = useState<{ alt: number; lat: number; lng: number }>({
    alt: 450,
    lat: latestLoc.latitude ?? 0,
    lng: latestLoc.longitude ?? 0,
  });
  const [aimCoords, setAimCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    opacityRef.current = oceanOpacity;
    overlayLayersRef.current.forEach((layer) => {
      layer.alpha = oceanOpacity;
    });
  }, [oceanOpacity]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  const targetLat = latestLoc.latitude;
  const targetLng = latestLoc.longitude;
  const accuracyM = Math.max(10, latestLoc.accuracy_m ?? 15);

  const filteredCatalog = useMemo(() => {
    const q = layerSearch.trim().toLowerCase();
    if (!q) return OCEAN_LAYER_CATALOG;
    return OCEAN_LAYER_CATALOG.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.provider.toLowerCase().includes(q) ||
        l.group.toLowerCase().includes(q) ||
        l.note.toLowerCase().includes(q)
    );
  }, [layerSearch]);

  // Safely release any active orbit / flight / lookAtTransform lock
  const releaseCamera = useCallback(() => {
    orbitActiveRef.current = false;
    isFlyingRef.current = false;
    setOrbiting(false);
    const viewer = viewerRef.current;
    if (viewer && orbitListenerRef.current) {
      viewer.scene.preRender.removeEventListener(orbitListenerRef.current);
      orbitListenerRef.current = null;
    }
    if (viewer && !viewer.isDestroyed() && cesiumRef.current) {
      viewer.camera.cancelFlight?.();
      viewer.camera.lookAtTransform(cesiumRef.current.Matrix4.IDENTITY);
    }
  }, []);

  // Universal fixed-center nadir camera flight — guarantees zero drift, zero mid-flight snap,
  // and identical silky zoom behavior for ALL 15 ports and the entire globe.
  const flyToFixed = useCallback(
    (lat: number, lon: number, altM: number, duration = 1.6) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || viewer.isDestroyed() || !Cesium) return;
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altM)) return;
      releaseCamera();
      const clampedAlt = Math.max(MIN_ALT_M, Math.min(MAX_ALT_M, altM));
      isFlyingRef.current = true;
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, clampedAlt),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
        duration,
        easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
        complete: () => {
          isFlyingRef.current = false;
        },
        cancel: () => {
          isFlyingRef.current = false;
        },
      });
    },
    [releaseCamera]
  );

  const flyToMode = useCallback(
    (mode: CameraMode, duration = 1.8) => {
      if (targetLat === null || targetLng === null) return;
      setLocZoomMaxIn(false);
      const baseRange = Math.max(480, accuracyM * 26);
      if (mode === 'global') {
        flyToFixed(targetLat, targetLng, 4800000, duration);
        return;
      }
      flyToFixed(targetLat, targetLng, baseRange, duration);
    },
    [accuracyM, flyToFixed, targetLat, targetLng]
  );

  const toggleOrbit = useCallback(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || targetLat === null || targetLng === null) return;

    if (viewModeRef.current === '2d' || viewer.scene.mode === Cesium.SceneMode.SCENE2D) {
      onViewModeChange?.('3d');
      return;
    }

    if (orbitActiveRef.current) {
      releaseCamera();
      return;
    }

    orbitActiveRef.current = true;
    setOrbiting(true);
    const center = Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 0);
    let heading = Number.isFinite(viewer.camera.heading) ? viewer.camera.heading : 0;
    const pitch = Cesium.Math.toRadians(-38);
    const range = Math.max(400, accuracyM * 22);
    let lastTs = performance.now();

    const onPreRender = () => {
      if (!orbitActiveRef.current || !viewerRef.current || viewerRef.current.isDestroyed()) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      heading += dt * 0.22;
      viewer.camera.lookAt(center, new Cesium.HeadingPitchRange(heading, pitch, range));
    };

    orbitListenerRef.current = onPreRender;
    viewer.scene.preRender.addEventListener(onPreRender);
  }, [accuracyM, onViewModeChange, releaseCamera, targetLat, targetLng]);

  // Clear zoom drag flag even if pointer is released outside the narrow vertical bar
  useEffect(() => {
    const clearDrag = () => {
      isDraggingZoomRef.current = false;
    };
    window.addEventListener('pointerup', clearDrag);
    window.addEventListener('pointercancel', clearDrag);
    window.addEventListener('touchend', clearDrag);
    return () => {
      window.removeEventListener('pointerup', clearDrag);
      window.removeEventListener('pointercancel', clearDrag);
      window.removeEventListener('touchend', clearDrag);
    };
  }, []);

  // Fixed-center radial zoom: ALWAYS stays dead-center nadir (-90°) directly over the exact '+' crosshair
  // at EVERY altitude (220 m to 22,000 km) and for ALL 15 maritime ports — zero snap, zero off-screen fling!
  const applyZoomAltitude = useCallback(
    (sliderVal: number) => {
      setZoomSlider(sliderVal);
      setLocZoomMaxIn(false);
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || viewer.isDestroyed() || !Cesium) return;
      releaseCamera();

      const carto = viewer.camera.positionCartographic;
      if (!carto || !Number.isFinite(carto.longitude) || !Number.isFinite(carto.latitude)) return;
      const desiredH = Math.max(MIN_ALT_M, Math.min(MAX_ALT_M, sliderToAlt(sliderVal)));

      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, desiredH),
        orientation: {
          heading: 0,
          pitch: Cesium.Math.toRadians(-90),
          roll: 0,
        },
      });
    },
    [releaseCamera]
  );

  // One-click MapPin button: silky 5.0 s fixed-center nadir dive to ESP32 target / full Earth
  const toggleLocationMaxZoom = useCallback(() => {
    if (targetLat == null || targetLng == null) return;
    const nextZoomIn = !locZoomMaxIn;
    setLocZoomMaxIn(nextZoomIn);
    flyToFixed(targetLat, targetLng, nextZoomIn ? 550 : 16500000, 5.0);
  }, [flyToFixed, locZoomMaxIn, targetLat, targetLng]);

  // Initialize CesiumJS Viewer once
  useEffect(() => {
    let cancelled = false;
    let viewerInstance: any = null;
    let cleanupListeners: (() => void) | null = null;
    const overlays = overlayLayersRef.current;

    const init = async () => {
      setLoadState('loading');
      setErrorMsg('');
      try {
        const Cesium = await loadCesium();
        if (cancelled || !containerRef.current) return;
        cesiumRef.current = Cesium;

        const ionToken = (import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim();
        if (ionToken) Cesium.Ion.defaultAccessToken = ionToken;

        const viewer = new Cesium.Viewer(containerRef.current, {
          baseLayer: false,
          animation: false,
          timeline: false,
          geocoder: false,
          homeButton: false,
          sceneModePicker: false,
          baseLayerPicker: false,
          navigationHelpButton: false,
          fullscreenButton: false,
          infoBox: false,
          selectionIndicator: false,
          skyBox: false,
          shouldAnimate: true,
          requestRenderMode: false,
          contextOptions: { webgl: { alpha: false, antialias: true } },
        });

        viewerInstance = viewer;
        viewerRef.current = viewer;

        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#020611');
        viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#08203E');
        viewer.scene.globe.enableLighting = false;
        viewer.scene.globe.showGroundAtmosphere = true;
        // Sharper, smoother progressive tile loading during zoom dives (reduces blurry tile flash)
        viewer.scene.globe.preloadAncestors = true;
        viewer.scene.globe.preloadSiblings = true;
        viewer.scene.globe.maximumScreenSpaceError = 1.6;
        viewer.scene.globe.tileCacheSize = 250;

        // Configure intuitive multi-finger / trackpad gestures + keep Earth centered
        const ctrl = viewer.scene.screenSpaceCameraController;
        ctrl.minimumZoomDistance = MIN_ALT_M;
        ctrl.maximumZoomDistance = MAX_ALT_M;
        ctrl.enableZoom = true;
        ctrl.enableRotate = true;
        ctrl.enableTilt = false; // Keep Earth locked dead-center nadir across ALL ports & zoom levels
        ctrl.enableLook = false; // prevents free-looking off Earth into empty black space
        ctrl.enableCollisionDetection = true;
        ctrl.enableTranslate = false; // in 3D, dragging spins the globe in-place at dead center
        // 2-finger pinch + trackpad 2-finger scroll zooms smoothly in/out
        ctrl.zoomEventTypes = [Cesium.CameraEventType.WHEEL, Cesium.CameraEventType.PINCH];
        // Right-drag / middle-drag / Ctrl-drag tilts 3D view cleanly
        ctrl.tiltEventTypes = [
          Cesium.CameraEventType.RIGHT_DRAG,
          Cesium.CameraEventType.MIDDLE_DRAG,
          { eventType: Cesium.CameraEventType.LEFT_DRAG, modifier: Cesium.KeyboardEventModifier.CTRL },
        ];

        // Custom 2-finger pinch zoom & 3-finger Earth rotation for touchscreens / multi-touch pads
        const canvas = viewer.scene.canvas as HTMLCanvasElement;
        canvas.style.touchAction = 'none';
        let lastPinchDist: number | null = null;
        let lastThreeCenter: { x: number; y: number } | null = null;

        const onTouchStart = (ev: TouchEvent) => {
          if (ev.touches.length === 2) {
            const dx = ev.touches[0].clientX - ev.touches[1].clientX;
            const dy = ev.touches[0].clientY - ev.touches[1].clientY;
            lastPinchDist = Math.hypot(dx, dy);
            lastThreeCenter = null;
            releaseCamera();
          } else if (ev.touches.length === 3) {
            lastThreeCenter = {
              x: (ev.touches[0].clientX + ev.touches[1].clientX + ev.touches[2].clientX) / 3,
              y: (ev.touches[0].clientY + ev.touches[1].clientY + ev.touches[2].clientY) / 3,
            };
            lastPinchDist = null;
            releaseCamera();
            ctrl.enableRotate = false;
          }
        };

        const onTouchMove = (ev: TouchEvent) => {
          if (viewer.isDestroyed()) return;
          if (ev.touches.length === 2 && lastPinchDist !== null) {
            ev.preventDefault();
            const dx = ev.touches[0].clientX - ev.touches[1].clientX;
            const dy = ev.touches[0].clientY - ev.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const delta = dist - lastPinchDist;
            lastPinchDist = dist;
            const h = Math.max(MIN_ALT_M, viewer.camera.positionCartographic?.height ?? 1000);
            const step = Math.max(20, h * 0.008) * delta;
            if (delta > 0) viewer.camera.zoomIn(Math.min(step, h - MIN_ALT_M));
            else if (delta < 0) viewer.camera.zoomOut(Math.abs(step));
          } else if (ev.touches.length === 3 && lastThreeCenter !== null) {
            ev.preventDefault();
            const cx = (ev.touches[0].clientX + ev.touches[1].clientX + ev.touches[2].clientX) / 3;
            const cy = (ev.touches[0].clientY + ev.touches[1].clientY + ev.touches[2].clientY) / 3;
            const dx = cx - lastThreeCenter.x;
            const dy = cy - lastThreeCenter.y;
            lastThreeCenter = { x: cx, y: cy };
            const is2D = viewModeRef.current === '2d' || viewer.scene.mode === Cesium.SceneMode.SCENE2D;
            if (is2D) {
              viewer.camera.moveRight(-dx * 80);
              viewer.camera.moveUp(dy * 80);
            } else {
              const rate = 0.0055;
              viewer.camera.rotateLeft(dx * rate);
              viewer.camera.rotateUp(dy * rate);
            }
          }
        };

        const onTouchEnd = (ev: TouchEvent) => {
          if (ev.touches.length < 2) lastPinchDist = null;
          if (ev.touches.length < 3) {
            lastThreeCenter = null;
            ctrl.enableRotate = true;
          }
        };

        canvas.addEventListener('touchstart', onTouchStart, { passive: false });
        canvas.addEventListener('touchmove', onTouchMove, { passive: false });
        canvas.addEventListener('touchend', onTouchEnd);
        canvas.addEventListener('touchcancel', onTouchEnd);

        imageryLayerRef.current = viewer.imageryLayers.addImageryProvider(
          createImageryProvider(Cesium, 'satellite')
        );

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction(() => {
          if (orbitActiveRef.current) releaseCamera();
        }, Cesium.ScreenSpaceEventType.LEFT_DOWN);
        handler.setInputAction(() => {
          if (orbitActiveRef.current) releaseCamera();
        }, Cesium.ScreenSpaceEventType.WHEEL);
        handler.setInputAction((movement: any) => {
          const picked = viewer.scene.pick(movement.position);
          if (!picked || !picked.id) return;
          const pId = picked.id.properties?.portId?.getValue?.(Cesium.JulianDate.now());
          if (pId) {
            const match = MARITIME_PORTS.find((p) => p.id === pId);
            if (match) selectPortRef.current(match);
            return;
          }
          const elId = picked.id.properties?.elementId?.getValue?.(Cesium.JulianDate.now());
          if (elId) {
            const el = OCEAN_ELEMENTS.find((x) => x.id === elId);
            if (el) setSelectedElement(el);
            return;
          }
          const aisMmsi = picked.id.properties?.aisMmsi?.getValue?.(Cesium.JulianDate.now());
          if (aisMmsi !== undefined && aisMmsi !== null) {
            const v = liveShipsRef.current.find((x) => x.mmsi === Number(aisMmsi));
            if (v) {
              setSelectedVessel(v);
              setSelectedElement(null);
              setVesselTrackPts([]);
            }
            return;
          }
          const entId = String(picked.id.id ?? '');
          if (entId.startsWith('waveguard-pin-') || entId.startsWith('waveguard-other-')) {
            const pPos = picked.id.position?.getValue?.(Cesium.JulianDate.now());
            if (pPos && Number.isFinite(pPos.x) && Number.isFinite(pPos.y) && Number.isFinite(pPos.z)) {
              releaseCamera();
              setLocZoomMaxIn(false);
              const carto = Cesium.Cartographic.fromCartesian(pPos);
              if (carto) {
                setLocZoomMaxIn(false);
                flyToFixed(
                  Cesium.Math.toDegrees(carto.latitude),
                  Cesium.Math.toDegrees(carto.longitude),
                  520,
                  1.4
                );
              }
            }
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        const onRenderError = (_scene: any, err: unknown) => {
          console.warn('Cesium render error recovered:', err);
          if (!viewer.isDestroyed()) {
            viewer.camera.cancelFlight?.();
            viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
            viewer.scene.requestRender?.();
          }
        };
        viewer.scene.renderError.addEventListener(onRenderError);

        let lastHudUpdate = 0;
        let recentering = false;
        const updateHud = () => {
          if (recentering || !viewerRef.current || viewerRef.current.isDestroyed()) return;
          const carto = viewer.camera.positionCartographic;
          if (!carto || !Number.isFinite(carto.height)) return;

          // Keep the Earth fixed DEAD-CENTER nadir (-90°) at EVERY altitude in 3D when not orbiting or flying!
          const is2D = viewModeRef.current === '2d' || viewer.scene.mode === Cesium.SceneMode.SCENE2D;
          ctrl.enableTranslate = is2D;
          ctrl.enableTilt = false;
          if (!is2D && !isFlyingRef.current && !orbitActiveRef.current && viewer.camera.pitch > Cesium.Math.toRadians(-88.5)) {
            recentering = true;
            try {
              viewer.camera.setView({
                destination: Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, carto.height),
                orientation: {
                  heading: 0,
                  pitch: Cesium.Math.toRadians(-90),
                  roll: 0,
                },
              });
            } finally {
              recentering = false;
            }
          }

          const now = performance.now();
          if (now - lastHudUpdate < 100) return;
          lastHudUpdate = now;
          setCamHud({
            alt: carto.height,
            lat: Cesium.Math.toDegrees(carto.latitude),
            lng: Cesium.Math.toDegrees(carto.longitude),
          });
          // Never fight the user's finger while dragging the vertical zoom slider!
          if (!isDraggingZoomRef.current) {
            setZoomSlider(altToSlider(carto.height));
          }
          // Update exact lat/lng under the tiny center '+' crosshair
          const cPx = new Cesium.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2);
          const aimHit = viewer.camera.pickEllipsoid(cPx, viewer.scene.globe.ellipsoid);
          if (aimHit) {
            const aimCarto = Cesium.Cartographic.fromCartesian(aimHit);
            if (aimCarto && Number.isFinite(aimCarto.latitude) && Number.isFinite(aimCarto.longitude)) {
              setAimCoords({
                lat: Cesium.Math.toDegrees(aimCarto.latitude),
                lng: Cesium.Math.toDegrees(aimCarto.longitude),
              });
            }
          } else {
            setAimCoords(null);
          }
        };
        viewer.camera.changed.addEventListener(updateHud);
        cleanupListeners = () => {
          viewer.camera.changed.removeEventListener(updateHud);
          viewer.scene.renderError.removeEventListener(onRenderError);
          canvas.removeEventListener('touchstart', onTouchStart);
          canvas.removeEventListener('touchmove', onTouchMove);
          canvas.removeEventListener('touchend', onTouchEnd);
          canvas.removeEventListener('touchcancel', onTouchEnd);
          handler.destroy();
        };

        setLoadState('ready');
      } catch (err) {
        if (!cancelled) {
          setLoadState('error');
          setErrorMsg(err instanceof Error ? err.message : 'Unable to initialize CesiumJS 3D Earth.');
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      orbitActiveRef.current = false;
      overlays.clear();
      if (cleanupListeners) cleanupListeners();
      if (viewerInstance && !viewerInstance.isDestroyed()) viewerInstance.destroy();
      viewerRef.current = null;
      imageryLayerRef.current = null;
      lastCoordKeyRef.current = '';
    };
  }, [flyToFixed, releaseCamera]);

  // Base imagery switcher (SAT / DARK / MAP)
  useEffect(() => {
    layerModeRef.current = layerMode;
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (imageryLayerRef.current) viewer.imageryLayers.remove(imageryLayerRef.current, true);
    imageryLayerRef.current = viewer.imageryLayers.addImageryProvider(
      createImageryProvider(Cesium, layerMode),
      0
    );
  }, [layerMode, loadState]);

  // Primary ESP32 pin, pulsing accuracy ring, 3D beam, trail & other MySQL pins
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready' || targetLat === null || targetLng === null) return;

    viewer.entities.removeAll();
    const startTime = performance.now();
    const pos = Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 0);
    const beamTopHeight = Math.max(120, Math.min(2500, accuracyM * 8));

    viewer.entities.add({
      id: `waveguard-acc-${deviceId}`,
      position: pos,
      ellipse: {
        semiMinorAxis: new Cesium.CallbackProperty(
          () => accuracyM * (1 + 0.08 * Math.sin(((performance.now() - startTime) / 1000) * 3.0)),
          false
        ),
        semiMajorAxis: new Cesium.CallbackProperty(
          () => accuracyM * (1 + 0.08 * Math.sin(((performance.now() - startTime) / 1000) * 3.0)),
          false
        ),
        material: Cesium.Color.fromCssColorString('#00E5FF').withAlpha(0.18),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#00E5FF').withAlpha(0.9),
        outlineWidth: 2,
        height: 1,
      },
    });

    viewer.entities.add({
      id: `waveguard-scan-${deviceId}`,
      position: pos,
      ellipse: {
        semiMinorAxis: accuracyM * 2.1,
        semiMajorAxis: accuracyM * 2.1,
        material: Cesium.Color.fromCssColorString('#2DD4BF').withAlpha(0.05),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#2DD4BF').withAlpha(0.45),
        outlineWidth: 1,
        height: 0.5,
      },
    });

    viewer.entities.add({
      id: `waveguard-beam-${deviceId}`,
      show: viewMode === '3d',
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights([
          targetLng,
          targetLat,
          0,
          targetLng,
          targetLat,
          beamTopHeight,
        ]),
        width: 2.5,
        material: new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.35,
          color: Cesium.Color.fromCssColorString('#00E5FF'),
        }),
      },
    });

    const sourceTag = latestLoc.source === 'MANUAL_REFERENCE' ? 'MANUAL REF' : latestLoc.source;
    viewer.entities.add({
      id: `waveguard-pin-${deviceId}`,
      position: Cesium.Cartesian3.fromDegrees(targetLng, targetLat, beamTopHeight * 0.12),
      point: {
        pixelSize: 13,
        color: Cesium.Color.fromCssColorString('#00E5FF'),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2.5,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: `${deviceId}\n±${accuracyM.toFixed(1)} m • ${sourceTag}`,
        font: '700 11px Inter, sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#030812'),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.88),
        backgroundPadding: new Cesium.Cartesian2(8, 5),
        pixelOffset: new Cesium.Cartesian2(0, -34),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    const validTrail = history
      .filter((h) => h.latitude !== null && h.longitude !== null)
      .slice()
      .reverse();
    if (validTrail.length >= 2) {
      const flat: number[] = [];
      for (const pt of validTrail) flat.push(pt.longitude as number, pt.latitude as number, 3);
      viewer.entities.add({
        id: `waveguard-trail-${deviceId}`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
          width: 3,
          material: Cesium.Color.fromCssColorString('#2DD4BF').withAlpha(0.88),
        },
      });
    }

    for (const dev of allDevices) {
      if (dev.device_id === deviceId) continue;
      const loc = dev.location;
      if (!loc || loc.latitude === null || loc.longitude === null) continue;
      viewer.entities.add({
        id: `waveguard-other-${dev.device_id}`,
        position: Cesium.Cartesian3.fromDegrees(loc.longitude, loc.latitude, 15),
        point: {
          pixelSize: 9,
          color: Cesium.Color.fromCssColorString('#F59E0B'),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: dev.device_id,
          font: '600 10px Inter, sans-serif',
          fillColor: Cesium.Color.fromCssColorString('#FDE68A'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }

    const coordKey = `${deviceId}:${targetLat.toFixed(6)}:${targetLng.toFixed(6)}:${accuracyM.toFixed(1)}`;
    if (lastCoordKeyRef.current !== coordKey) {
      const isInitial = lastCoordKeyRef.current === '';
      lastCoordKeyRef.current = coordKey;
      if (isInitial && viewMode === '3d') {
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 350000),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-75), roll: 0 },
        });
        window.setTimeout(() => flyToMode('tactical', 2.0), 120);
      } else {
        flyToMode(viewMode === '2d' ? 'top' : 'tactical', 1.2);
      }
    }
  }, [accuracyM, allDevices, deviceId, flyToMode, history, latestLoc.source, loadState, targetLat, targetLng, viewMode]);

  // Smooth morph between 3D Cesium Earth and 2D flat Cesium Earth map
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;

    const beam = viewer.entities.getById(`waveguard-beam-${deviceId}`);
    if (beam) beam.show = viewMode === '3d';

    const desiredSceneMode = viewMode === '2d' ? Cesium.SceneMode.SCENE2D : Cesium.SceneMode.SCENE3D;
    if (viewer.scene.mode === desiredSceneMode) return;

    releaseCamera();
    let handled = false;
    const onComplete = () => {
      if (handled) return;
      handled = true;
      viewer.scene.morphComplete.removeEventListener(onComplete);
      flyToMode(viewMode === '2d' ? 'top' : 'tactical', 0.9);
    };
    viewer.scene.morphComplete.addEventListener(onComplete);
    if (viewMode === '2d') viewer.scene.morphTo2D(0.55);
    else viewer.scene.morphTo3D(0.55);

    return () => {
      viewer.scene.morphComplete.removeEventListener(onComplete);
    };
  }, [deviceId, flyToMode, loadState, releaseCamera, viewMode]);

  // Toggle any of the 21 WMS / XYZ / NOAA raster layers
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;

    const desiredTileSet = new Set(
      enabledLayerIds.filter((id) => {
        const def = OCEAN_LAYER_CATALOG.find((l) => l.id === id);
        return def && def.kind !== 'live_vector';
      })
    );

    for (const [id, layerObj] of Array.from(overlayLayersRef.current.entries())) {
      if (!desiredTileSet.has(id)) {
        viewer.imageryLayers.remove(layerObj, true);
        overlayLayersRef.current.delete(id);
      }
    }

    let cancelled = false;
    desiredTileSet.forEach((id) => {
      if (overlayLayersRef.current.has(id)) return;
      const def = OCEAN_LAYER_CATALOG.find((l) => l.id === id);
      if (!def) return;

      if (def.kind === 'wms' && def.url && def.wmsLayers) {
        const added = viewer.imageryLayers.addImageryProvider(
          new Cesium.WebMapServiceImageryProvider({
            url: def.url,
            layers: def.wmsLayers,
            parameters: { transparent: 'true', format: 'image/png' },
            credit: def.credit,
          })
        );
        added.alpha = opacityRef.current;
        overlayLayersRef.current.set(id, added);
      } else if (def.kind === 'xyz' && def.url) {
        const added = viewer.imageryLayers.addImageryProvider(
          new Cesium.UrlTemplateImageryProvider({
            url: def.url,
            maximumLevel: def.maxLevel ?? 12,
            credit: def.credit,
          })
        );
        added.alpha = opacityRef.current;
        overlayLayersRef.current.set(id, added);
      } else if (def.kind === 'backend_raster') {
        const ep = def.id === 'noaa_sst' ? 'temperature' : 'salinity';
        const rKey: RasterLayerKey = def.id === 'noaa_sst' ? 'sst' : 'salinity';
        fetch(`${OCEAN_API_BASE}/api/ocean/${ep}?lat_min=10.0&lat_max=16.0&lon_min=78.5&lon_max=85.5`)
          .then((r) => r.json())
          .then(async (data) => {
            if (cancelled || !viewerRef.current || viewerRef.current.isDestroyed() || !data?.ok || !Array.isArray(data.points)) return;
            const url = buildOceanGridCanvas(data.points as OceanGridPoint[], data.bbox as OceanBBox, rKey);
            if (!url) return;
            const rect = Cesium.Rectangle.fromDegrees(
              data.bbox.lon_min,
              data.bbox.lat_min,
              data.bbox.lon_max,
              data.bbox.lat_max
            );
            const provider = await Cesium.SingleTileImageryProvider.fromUrl(url, { rectangle: rect });
            if (cancelled || !viewerRef.current || viewerRef.current.isDestroyed() || overlayLayersRef.current.has(id)) return;
            const added = viewerRef.current.imageryLayers.addImageryProvider(provider);
            added.alpha = opacityRef.current;
            overlayLayersRef.current.set(id, added);
          })
          .catch(() => {});
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabledLayerIds, loadState]);

  // Live Open-Meteo vector layers (Currents, Wave Height, Direction, Period)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (liveVectorDsRef.current) {
      viewer.dataSources.remove(liveVectorDsRef.current, true);
      liveVectorDsRef.current = null;
    }

    const showCur = enabledLayerIds.includes('live_currents');
    const showHs = enabledLayerIds.includes('live_wave_height');
    const showDir = enabledLayerIds.includes('live_wave_dir');
    const showPer = enabledLayerIds.includes('live_wave_period');
    if (!showCur && !showHs && !showDir && !showPer) return;

    let aborted = false;
    fetch(`${OCEAN_API_BASE}/api/ocean/currents?lat_min=10.5&lat_max=15.5&lon_min=79.5&lon_max=84.5&depth_m=0`)
      .then((r) => r.json())
      .then((data) => {
        if (aborted || !viewerRef.current || viewerRef.current.isDestroyed() || !data?.ok || !Array.isArray(data.vectors)) return;
        const ds = new Cesium.CustomDataSource('waveguard-live-ocean-vectors');
        for (const v of data.vectors) {
          if (showCur && v.u_ms != null && v.v_ms != null) {
            ds.entities.add({
              position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, 80),
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights([v.lon, v.lat, 80, v.lon + v.u_ms * 1.6, v.lat + v.v_ms * 1.6, 80]),
                width: 3,
                material: new Cesium.PolylineArrowMaterialProperty(Cesium.Color.fromCssColorString('#2DD4BF')),
              },
              label: {
                text: `${(v.current_speed_ms ?? 0).toFixed(2)} m/s`,
                font: '600 9px Inter, sans-serif',
                fillColor: Cesium.Color.fromCssColorString('#99F6E4'),
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.78),
                backgroundPadding: new Cesium.Cartesian2(4, 2),
                pixelOffset: new Cesium.Cartesian2(0, -10),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
          }
          if (showDir && v.wave_direction_deg != null) {
            const rad = Cesium.Math.toRadians(v.wave_direction_deg);
            ds.entities.add({
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                  v.lon,
                  v.lat,
                  100,
                  v.lon + Math.sin(rad) * 0.42,
                  v.lat + Math.cos(rad) * 0.42,
                  100,
                ]),
                width: 3,
                material: new Cesium.PolylineArrowMaterialProperty(Cesium.Color.fromCssColorString('#00E5FF')),
              },
            });
          }
          if (showHs && v.wave_height_m != null) {
            const col = waveHeightColor(v.wave_height_m);
            ds.entities.add({
              position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, 120),
              point: {
                pixelSize: Math.max(10, Math.min(24, v.wave_height_m * 16)),
                color: Cesium.Color.fromCssColorString(col).withAlpha(0.55),
                outlineColor: Cesium.Color.fromCssColorString(col),
                outlineWidth: 2,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
              label: {
                text: `${v.wave_height_m.toFixed(2)}m`,
                font: '700 9px Inter, sans-serif',
                fillColor: Cesium.Color.WHITE,
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.8),
                backgroundPadding: new Cesium.Cartesian2(4, 2),
                pixelOffset: new Cesium.Cartesian2(0, -16),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
          }
          if (showPer && v.wave_period_s != null) {
            ds.entities.add({
              position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, 140),
              label: {
                text: `Tp ${v.wave_period_s.toFixed(1)}s`,
                font: '700 9px Inter, sans-serif',
                fillColor: Cesium.Color.fromCssColorString('#FDE68A'),
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82),
                backgroundPadding: new Cesium.Cartesian2(4, 2),
                pixelOffset: new Cesium.Cartesian2(0, 12),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
          }
        }
        viewerRef.current.dataSources.add(ds);
        liveVectorDsRef.current = ds;
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [enabledLayerIds, loadState]);

  // Live Open-Meteo 10m Wind Vectors & Gust Badges (/api/ocean/wind-grid)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (windDsRef.current) {
      viewer.dataSources.remove(windDsRef.current, true);
      windDsRef.current = null;
    }

    const showWind = enabledLayerIds.includes('live_wind_vectors');
    const showGust = enabledLayerIds.includes('live_wind_gusts');
    if (!showWind && !showGust) return;

    let aborted = false;
    fetch(`${OCEAN_API_BASE}/api/ocean/wind-grid?lat_min=10.5&lat_max=15.5&lon_min=79.5&lon_max=84.5`)
      .then((r) => r.json())
      .then((data) => {
        if (aborted || !viewerRef.current || viewerRef.current.isDestroyed() || !data?.ok || !Array.isArray(data.vectors)) return;
        const ds = new Cesium.CustomDataSource('waveguard-live-wind');
        for (const w of data.vectors) {
          if (showWind && w.u_ms != null && w.v_ms != null) {
            ds.entities.add({
              position: Cesium.Cartesian3.fromDegrees(w.lon, w.lat, 200),
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                  w.lon,
                  w.lat,
                  200,
                  w.lon + w.u_ms * 0.14,
                  w.lat + w.v_ms * 0.14,
                  200,
                ]),
                width: 2.8,
                material: new Cesium.PolylineArrowMaterialProperty(Cesium.Color.fromCssColorString('#A78BFA')),
              },
              label: {
                text: `${(w.wind_speed_ms ?? 0).toFixed(1)} m/s (${(w.wind_speed_kt ?? 0).toFixed(0)}kt)`,
                font: '600 9px Inter, sans-serif',
                fillColor: Cesium.Color.fromCssColorString('#DDD6FE'),
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.8),
                backgroundPadding: new Cesium.Cartesian2(4, 2),
                pixelOffset: new Cesium.Cartesian2(0, -10),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
          }
          if (showGust && w.wind_gusts_ms != null) {
            ds.entities.add({
              position: Cesium.Cartesian3.fromDegrees(w.lon, w.lat, 240),
              label: {
                text: `Gust ${w.wind_gusts_ms.toFixed(1)} m/s`,
                font: '700 9px Inter, sans-serif',
                fillColor: Cesium.Color.fromCssColorString('#FDE68A'),
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82),
                backgroundPadding: new Cesium.Cartesian2(4, 2),
                pixelOffset: new Cesium.Cartesian2(0, 12),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
          }
        }
        viewerRef.current.dataSources.add(ds);
        windDsRef.current = ds;
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [enabledLayerIds, loadState]);

  // ─── Global Live AIS Ships ("God's Eye View" BLUE BOX layer) ────────────────
  // Never re-fetches upstream when flipping `Moving Only` — filters in memory in <1ms!
  const fetchLiveShips = useCallback(
    async (regionId?: string) => {
      const targetRegionId = regionId ?? aisRegion;
      const regionDef = AIS_REGION_JUMPS.find((r) => r.id === targetRegionId);
      setAisLoading(true);
      setAisError('');
      try {
        const q = regionDef?.bbox
          ? `bbox=${encodeURIComponent(regionDef.bbox)}&max_age=6h&limit=3500`
          : `mode=world&max_age=6h&limit=3500`;
        const [vResp, sResp] = await Promise.all([
          fetch(`${OCEAN_API_BASE}/api/ocean/vessels/live?${q}`),
          fetch(`${OCEAN_API_BASE}/api/ocean/vessels/stats`).catch(() => null),
        ]);
        if (!vResp.ok) throw new Error(`HTTP ${vResp.status}`);
        const vJson = (await vResp.json()) as LiveAisPayload;
        setAisData(vJson);
        liveShipsRef.current = vJson.vessels ?? [];
        if (sResp && sResp.ok) {
          const sJson = (await sResp.json()) as AisStatsPayload;
          if (sJson?.ok) setAisStats(sJson);
        }
      } catch (err) {
        setAisError(err instanceof Error ? err.message : 'Failed to load live AIS vessels');
      } finally {
        setAisLoading(false);
      }
    },
    [aisRegion]
  );

  // Load ships immediately when toggled ON, and optionally polite auto-refresh every 3 min
  useEffect(() => {
    if (!showGlobalShips) return;
    const raf = window.requestAnimationFrame(() => {
      void fetchLiveShips();
    });
    if (!aisAutoRefresh) return () => window.cancelAnimationFrame(raf);
    const id = window.setInterval(() => {
      void fetchLiveShips();
    }, 180000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [aisAutoRefresh, fetchLiveShips, showGlobalShips]);

  // Helper: matches selected vessel-type filter chip
  const matchesAisFilter = useCallback(
    (v: LiveAisVessel) => {
      if (aisMovingOnly && !v.moving) return false;
      if (aisTypeFilter === 'ALL') return true;
      const lbl = (v.type_label || '').toLowerCase();
      if (aisTypeFilter === 'CARGO') return lbl.includes('cargo');
      if (aisTypeFilter === 'TANKER') return lbl.includes('tanker');
      if (aisTypeFilter === 'PASS') return lbl.includes('passenger') || lbl.includes('high-speed');
      if (aisTypeFilter === 'FISH') return lbl.includes('fishing');
      if (aisTypeFilter === 'TUG') return lbl.includes('tug') || lbl.includes('towing') || lbl.includes('pilot') || lbl.includes('tender') || lbl.includes('dredg');
      if (aisTypeFilter === 'MIL') return lbl.includes('military') || lbl.includes('law') || lbl.includes('search');
      if (aisTypeFilter === 'CRAFT') return lbl.includes('sailing') || lbl.includes('pleasure') || lbl.includes('craft');
      return true;
    },
    [aisMovingOnly, aisTypeFilter]
  );

  const visibleAisVessels = useMemo(
    () => (aisData?.vessels ?? []).filter(matchesAisFilter),
    [aisData, matchesAisFilter]
  );

  // Render crisp God's Eye View BLUE/WHITE corner-bracket reticles, orbital callsigns & COG heading vectors
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (liveShipsDsRef.current) {
      viewer.dataSources.remove(liveShipsDsRef.current, true);
      liveShipsDsRef.current = null;
    }
    if (!showGlobalShips || !visibleAisVessels.length) return;

    const ds = new Cesium.CustomDataSource('waveguard-global-ais');
    const selMmsi = selectedVessel?.mmsi ?? null;
    // Promote top 2 fastest moving vessels per corridor to orbital callsign tags (matching God's Eye View space look)
    const regionCallsignCount = new Map<string, number>();

    for (const v of visibleAisVessels) {
      const isSel = selMmsi === v.mmsi;
      const heading = v.heading ?? v.cog ?? null;
      const iconState = isSel ? 'selected' : v.moving ? 'moving' : 'moored';
      const iconUrl = getBlueBoxIcon(iconState, heading, aisShowBoxes);

      let isOrbitalTag = false;
      if (v.moving && !isSel) {
        const seenInRegion = regionCallsignCount.get(v.region) ?? 0;
        if (seenInRegion < 2) {
          isOrbitalTag = true;
          regionCallsignCount.set(v.region, seenInRegion + 1);
        }
      }

      // Forward heading vector derived strictly from real COG/heading & SOG (realistic short maritime length)
      let vectorPos: any = undefined;
      if (aisShowVectors && v.moving && heading !== null && v.sog !== null && v.sog > 0.5) {
        const rad = (heading * Math.PI) / 180;
        const lenDeg = Math.min(0.65, Math.max(0.12, v.sog * 0.022));
        const cosLat = Math.max(0.25, Math.cos((v.lat * Math.PI) / 180));
        const endLat = Math.max(-85, Math.min(85, v.lat + Math.cos(rad) * lenDeg));
        const endLon = v.lon + (Math.sin(rad) * lenDeg) / cosLat;
        vectorPos = Cesium.Cartesian3.fromDegreesArrayHeights([v.lon, v.lat, 65, endLon, endLat, 65]);
      }

      ds.entities.add({
        id: `ais-${v.mmsi}`,
        position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, isSel ? 95 : v.moving ? 65 : 40),
        properties: { aisMmsi: v.mmsi },
        billboard: {
          image: iconUrl,
          width: isSel ? 36 : v.moving ? 20 : 13,
          height: isSel ? 36 : v.moving ? 20 : 13,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(50000, isSel ? 1.15 : 1.05, 22000000, isSel ? 0.95 : 0.52),
        },
        polyline: vectorPos
          ? {
              positions: vectorPos,
              width: isSel ? 2.4 : 1.35,
              material: Cesium.Color.fromCssColorString(isSel ? '#00E5FF' : '#7DF3FF').withAlpha(isSel ? 0.95 : 0.58),
            }
          : undefined,
        label:
          aisShowLabels || isSel
            ? {
                text: isSel
                  ? `▣ ${v.name}${v.sog != null ? ` • ${v.sog.toFixed(1)}kt` : ''}`
                  : isOrbitalTag
                  ? `${v.name.slice(0, 14)}${v.sog != null ? ` ${v.sog.toFixed(0)}kt` : ''}`
                  : `${v.name}${v.sog != null && v.moving ? ` ${v.sog.toFixed(0)}kt` : ''}`,
                font: isSel
                  ? '700 10.5px "JetBrains Mono", monospace'
                  : isOrbitalTag
                  ? '700 9px "JetBrains Mono", monospace'
                  : '600 8.5px "JetBrains Mono", monospace',
                fillColor: Cesium.Color.fromCssColorString(isSel ? '#FFFFFF' : isOrbitalTag ? '#E0F7FF' : v.moving ? '#7DF3FF' : '#94A3B8'),
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString(isSel ? '#00365A' : '#021226').withAlpha(isOrbitalTag ? 0.78 : 0.88),
                backgroundPadding: new Cesium.Cartesian2(4.5, 2),
                pixelOffset: new Cesium.Cartesian2(isOrbitalTag ? 12 : 0, isSel ? -22 : isOrbitalTag ? -10 : -14),
                horizontalOrigin: isOrbitalTag ? Cesium.HorizontalOrigin.LEFT : Cesium.HorizontalOrigin.CENTER,
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
                distanceDisplayCondition: isSel || isOrbitalTag
                  ? new Cesium.DistanceDisplayCondition(0, 28000000)
                  : new Cesium.DistanceDisplayCondition(0, 1100000),
              }
            : undefined,
      });
    }

    viewer.dataSources.add(ds);
    liveShipsDsRef.current = ds;
  }, [aisShowBoxes, aisShowLabels, aisShowVectors, loadState, selectedVessel, showGlobalShips, visibleAisVessels]);

  // Render real live AIS wake/track polyline (blue) + projected forward course arc (red) for selected ship
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (shipTrackDsRef.current) {
      viewer.dataSources.remove(shipTrackDsRef.current, true);
      shipTrackDsRef.current = null;
    }
    if (!showGlobalShips) return;
    const hasTrack = vesselTrackPts.length >= 2;
    const selHeading = selectedVessel ? selectedVessel.heading ?? selectedVessel.cog ?? null : null;
    const hasProj = Boolean(selectedVessel && selectedVessel.moving && selHeading !== null);
    if (!hasTrack && !hasProj) return;

    const ds = new Cesium.CustomDataSource('waveguard-ais-track');
    if (hasTrack) {
      const flat: number[] = [];
      for (const pt of vesselTrackPts) {
        if (Number.isFinite(pt.lon) && Number.isFinite(pt.lat)) flat.push(pt.lon, pt.lat, 50);
      }
      if (flat.length >= 6) {
        ds.entities.add({
          id: 'ais-selected-track',
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
            width: 2.8,
            material: new Cesium.PolylineGlowMaterialProperty({
              glowPower: 0.35,
              color: Cesium.Color.fromCssColorString('#00B8FF'),
            }),
          },
        });
      }
    }
    // Red projected course arc (clearly derived from real COG/heading — NOT an observed future point)
    if (hasProj && selectedVessel && selHeading !== null) {
      const rad = (selHeading * Math.PI) / 180;
      const cosLat = Math.max(0.25, Math.cos((selectedVessel.lat * Math.PI) / 180));
      const stepCount = 12;
      const totalDeg = Math.min(3.2, Math.max(0.6, (selectedVessel.sog ?? 10) * 0.14));
      const arc: number[] = [];
      for (let i = 0; i <= stepCount; i++) {
        const f = i / stepCount;
        const pLat = Math.max(-85, Math.min(85, selectedVessel.lat + Math.cos(rad) * totalDeg * f));
        const pLon = selectedVessel.lon + ((Math.sin(rad) * totalDeg * f) / cosLat);
        const arcAlt = 80 + Math.sin(f * Math.PI) * 32000;
        arc.push(pLon, pLat, arcAlt);
      }
      ds.entities.add({
        id: 'ais-selected-projected-arc',
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(arc),
          width: 2.2,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.28,
            color: Cesium.Color.fromCssColorString('#EF4444'),
          }),
        },
      });
    }
    viewer.dataSources.add(ds);
    shipTrackDsRef.current = ds;
  }, [loadState, selectedVessel, showGlobalShips, vesselTrackPts]);

  const handleLoadVesselTrack = useCallback(async (vessel: LiveAisVessel) => {
    setVesselTrackLoading(true);
    try {
      const resp = await fetch(`${OCEAN_API_BASE}/api/ocean/vessels/${vessel.mmsi}/track`);
      const json = await resp.json();
      if (json?.ok && Array.isArray(json.points)) {
        setVesselTrackPts(json.points as AisTrackPoint[]);
      } else {
        setVesselTrackPts([]);
      }
    } catch {
      setVesselTrackPts([]);
    } finally {
      setVesselTrackLoading(false);
    }
  }, []);

  const jumpToAisRegion = useCallback(
    (region: AisRegionJump) => {
      setAisRegion(region.id);
      if (!showGlobalShips) setShowGlobalShips(true);
      setLocZoomMaxIn(false);
      flyToFixed(region.lat, region.lon, region.altM, 2.0);
      void fetchLiveShips(region.id);
    },
    [fetchLiveShips, flyToFixed, showGlobalShips]
  );

  // 13 Useful Ocean & Maritime Elements (Cargo, Tanker, Research, Patrol, Fishing, Tug, Sub, ROV, Cable, Zones)
  // Explicitly labeled as Illustrative Demo (NOT live AIS tracking)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (fleetDsRef.current) {
      viewer.dataSources.remove(fleetDsRef.current, true);
      fleetDsRef.current = null;
    }
    if (!showFleet) return;

    const ds = new Cesium.CustomDataSource('waveguard-ocean-fleet');
    const t0 = performance.now();

    for (let idx = 0; idx < OCEAN_ELEMENTS.length; idx++) {
      const el = OCEAN_ELEMENTS[idx];
      const col = Cesium.Color.fromCssColorString(el.color);

      if (el.kind === 'cable' && el.path && el.path.length >= 2) {
        const flat: number[] = [];
        for (const [lo, la] of el.path) flat.push(lo, la, 30);
        ds.entities.add({
          id: `fleet-${el.id}`,
          properties: { elementId: el.id },
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
            width: 3,
            material: new Cesium.PolylineGlowMaterialProperty({ glowPower: 0.35, color: col }),
          },
          position: Cesium.Cartesian3.fromDegrees(el.path[1][0], el.path[1][1], 40),
          label: {
            text: 'Subsea Cable',
            font: '600 9px Inter, sans-serif',
            fillColor: col,
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82),
            backgroundPadding: new Cesium.Cartesian2(4, 2),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3500000),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
        continue;
      }

      if (el.kind === 'sanctuary' || el.kind === 'wave_farm') {
        const rM = el.kind === 'wave_farm' ? 6500 : 12000;
        ds.entities.add({
          id: `fleet-${el.id}`,
          properties: { elementId: el.id },
          position: Cesium.Cartesian3.fromDegrees(el.lon, el.lat, 15),
          ellipse: {
            semiMinorAxis: rM,
            semiMajorAxis: rM,
            material: col.withAlpha(el.kind === 'wave_farm' ? 0.22 : 0.16),
            outline: true,
            outlineColor: col.withAlpha(0.9),
            outlineWidth: 2,
            height: 15,
          },
          label: {
            text: el.kind === 'wave_farm' ? 'Wave-Energy Pilot Zone' : 'Marine Sanctuary',
            font: '700 9px Inter, sans-serif',
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.85),
            backgroundPadding: new Cesium.Cartesian2(5, 2),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1500000),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
        continue;
      }

      const posProp =
        el.orbitRadiusDeg && el.orbitSpeed
          ? new Cesium.CallbackProperty(() => {
              const ang = idx * 0.9 + ((performance.now() - t0) / 1000) * (el.orbitSpeed ?? 0.03);
              return Cesium.Cartesian3.fromDegrees(
                el.lon + Math.cos(ang) * (el.orbitRadiusDeg ?? 0.1),
                el.lat + Math.sin(ang) * (el.orbitRadiusDeg ?? 0.1) * 0.75,
                el.depthM < 0 ? 45 : 65
              );
            }, false)
          : Cesium.Cartesian3.fromDegrees(el.lon, el.lat, 65);

      const isMovingEl = el.speedKt > 0;
      const shortTag =
        el.kind === 'submarine'
          ? 'SUB'
          : el.kind === 'rov'
          ? 'ROV'
          : el.kind === 'buoy'
          ? 'BUOY'
          : el.kind === 'container'
          ? 'CARGO'
          : el.kind === 'tanker'
          ? 'TANKER'
          : el.kind === 'research'
          ? 'RES'
          : el.kind === 'patrol'
          ? 'PATROL'
          : el.kind === 'fishing'
          ? 'FISH'
          : el.kind === 'tug'
          ? 'TUG'
          : 'SHIP';

      // BLUE HIGHLIGHT ONLY FOR MOVING OBJECTS; stationary buoy/infrastructure stay muted grey/white
      if (isMovingEl) {
        ds.entities.add({
          id: `fleet-${el.id}`,
          properties: { elementId: el.id },
          position: posProp,
          billboard: {
            image: getBlueBoxIcon('moving', el.headingDeg, true),
            width: 22,
            height: 22,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: `${shortTag}${el.depthM < 0 ? ` ${el.depthM}m` : ''} • ${el.speedKt.toFixed(0)}kt`,
            font: '700 9px "JetBrains Mono", monospace',
            fillColor: Cesium.Color.fromCssColorString('#7DF3FF'),
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString('#021A33').withAlpha(0.9),
            backgroundPadding: new Cesium.Cartesian2(4.5, 2),
            pixelOffset: new Cesium.Cartesian2(0, -15),
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1800000),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      } else {
        ds.entities.add({
          id: `fleet-${el.id}`,
          properties: { elementId: el.id },
          position: posProp,
          point: {
            pixelSize: 8,
            color: Cesium.Color.fromCssColorString('#94A3B8'),
            outlineColor: Cesium.Color.fromCssColorString('#E2E8F0'),
            outlineWidth: 1.4,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: shortTag,
            font: '600 8.5px "JetBrains Mono", monospace',
            fillColor: Cesium.Color.fromCssColorString('#CBD5E1'),
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82),
            backgroundPadding: new Cesium.Cartesian2(4, 2),
            pixelOffset: new Cesium.Cartesian2(0, -13),
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1500000),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      }
    }

    viewer.dataSources.add(ds);
    fleetDsRef.current = ds;
  }, [loadState, showFleet]);

  // Illustrative Marine Life & Vessel
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready' || targetLat === null || targetLng === null) return;
    if (marineDsRef.current) {
      viewer.dataSources.remove(marineDsRef.current, true);
      marineDsRef.current = null;
    }
    if (!showMarineLife && !showVessel) return;

    const ds = new Cesium.CustomDataSource('waveguard-illustrative-marine');
    const t0 = performance.now();

    if (showMarineLife) {
      for (let i = 0; i < 6; i++) {
        const phase = (i / 6) * Math.PI * 2;
        ds.entities.add({
          position: new Cesium.CallbackProperty(() => {
            const ang = phase + ((performance.now() - t0) / 1000) * 0.28;
            return Cesium.Cartesian3.fromDegrees(targetLng + Math.cos(ang) * 0.00055, targetLat + Math.sin(ang) * 0.00042, 4);
          }, false),
          point: { pixelSize: 6, color: Cesium.Color.fromCssColorString('#34D399'), outlineColor: Cesium.Color.fromCssColorString('#030812'), outlineWidth: 1, disableDepthTestDistance: Number.POSITIVE_INFINITY },
          label: i === 0 ? { text: 'Fish School (Illustrative)', font: '600 9px Inter, sans-serif', fillColor: Cesium.Color.fromCssColorString('#6EE7B7'), showBackground: true, backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.75), backgroundPadding: new Cesium.Cartesian2(5, 2), pixelOffset: new Cesium.Cartesian2(0, -14), disableDepthTestDistance: Number.POSITIVE_INFINITY } : undefined,
        });
      }
    }

    if (showVessel) {
      ds.entities.add({
        position: new Cesium.CallbackProperty(() => {
          const ang = ((performance.now() - t0) / 1000) * 0.09;
          return Cesium.Cartesian3.fromDegrees(targetLng + Math.cos(ang) * 0.0018, targetLat + Math.sin(ang) * 0.0011, 8);
        }, false),
        point: { pixelSize: 10, color: Cesium.Color.fromCssColorString('#F59E0B'), outlineColor: Cesium.Color.WHITE, outlineWidth: 1.5, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: { text: 'Vessel (Illustrative — Not Live AIS)', font: '700 9px Inter, sans-serif', fillColor: Cesium.Color.fromCssColorString('#FDE68A'), showBackground: true, backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.82), backgroundPadding: new Cesium.Cartesian2(6, 3), pixelOffset: new Cesium.Cartesian2(0, -16), disableDepthTestDistance: Number.POSITIVE_INFINITY },
      });
    }

    viewer.dataSources.add(ds);
    marineDsRef.current = ds;
  }, [loadState, showMarineLife, showVessel, targetLat, targetLng]);

  // Select ANY of the 15 ports cleanly — always flies dead-center nadir (-90°) so zooming IN/OUT
  // keeps every port dead-center under the '+' crosshair with zero drift or mid-flight snap!
  const selectPort = useCallback(
    (port: MaritimePort) => {
      setSelectedPort(port);
      setLocZoomMaxIn(false);
      setPortLoading(true);
      flyToFixed(port.lat, port.lon, 32000, 1.8);
      fetch(`${OCEAN_API_BASE}/api/ocean/waves?lat=${port.lat}&lon=${port.lon}&forecast_days=1`)
        .then((r) => r.json())
        .then((d) => setPortLiveWave(d?.ok && d.current ? (d.current as LivePortWave) : null))
        .catch(() => setPortLiveWave(null))
        .finally(() => setPortLoading(false));
    },
    [flyToFixed]
  );

  useEffect(() => {
    selectPortRef.current = selectPort;
  }, [selectPort]);

  const lastFocusSeqRef = useRef<number>(0);

  // Allow external MultiPortComparison table rows to focus & fly to a port on the Cesium globe
  useEffect(() => {
    if (!focusPortRequest || loadState !== 'ready') return;
    if (focusPortRequest.seq === lastFocusSeqRef.current) return;
    lastFocusSeqRef.current = focusPortRequest.seq;
    const raf = window.requestAnimationFrame(() => selectPort(focusPortRequest.port));
    return () => window.cancelAnimationFrame(raf);
  }, [focusPortRequest, loadState, selectPort]);

  useEffect(() => {
    if (!showPorts && !showBuoySim && !showOceanModes) return;
    const lat = selectedPort?.lat ?? targetLat ?? 13.0844;
    const lon = selectedPort?.lon ?? targetLng ?? 80.2966;
    let aborted = false;
    fetch(`${OCEAN_API_BASE}/api/ocean/waves?lat=${lat}&lon=${lon}&forecast_days=1`)
      .then((r) => r.json())
      .then((d) => {
        if (!aborted && d?.ok && d.current) setPortLiveWave(d.current as LivePortWave);
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [selectedPort, showBuoySim, showOceanModes, showPorts, targetLat, targetLng]);

  // Global animated Cesium Water material primitive (worldwide ocean ripples masked to 1:10m coastlines)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;

    pruneGhostWaterPrimitives(viewer);
    const primitive = createCesiumWaterPrimitive(Cesium, layerModeRef.current);
    viewer.scene.primitives.add(primitive);
    waterPrimitiveRef.current = primitive;

    return () => {
      if (waterPrimitiveRef.current && viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.scene.primitives.remove(waterPrimitiveRef.current);
      }
      waterPrimitiveRef.current = null;
    };
  }, [loadState]);

  // Sync global ocean Water material with OCEAN MODES (or active Megatsunami tint so it gels with map!)
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const primitive = waterPrimitiveRef.current;
    if (!Cesium || !primitive || loadState !== 'ready') return;
    const activeTsunami = showTsunamis ? getMegatsunamiById(selectedTsunamiId) : null;
    updateCesiumWaterSimulation(
      Cesium,
      primitive,
      activeTsunami ? 'surge' : oceanMode,
      layerMode,
      oceanPlaying,
      showGlobalWater,
      portLiveWave?.significant_wave_height_m,
      portLiveWave?.wave_period_s,
      activeTsunami ? Math.max(1.4, activeTsunami.simScale * 1.15) : waterIntensity
    );
    if (activeTsunami && primitive?.appearance?.material?.uniforms) {
      const [r, g, b, a] = activeTsunami.waterRgba;
      primitive.appearance.material.uniforms.baseWaterColor = new Cesium.Color(r, g, b, a);
    }
  }, [layerMode, loadState, oceanMode, oceanPlaying, portLiveWave, selectedTsunamiId, showGlobalWater, showTsunamis, waterIntensity]);

  // 7 Historical Megatsunamis: 3D propagating bore wall + seismic shock ring at real coordinates
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (megatsunamiDsRef.current) {
      viewer.dataSources.remove(megatsunamiDsRef.current, true);
      megatsunamiDsRef.current = null;
    }
    if (localTsunamiWaterRef.current) {
      viewer.scene.primitives.remove(localTsunamiWaterRef.current);
      localTsunamiWaterRef.current = null;
    }
    if (!showTsunamis) return;

    const ev: MegatsunamiEvent = getMegatsunamiById(selectedTsunamiId);
    // Add real animated Cesium Water patch over narrow fjords/lakes/dams masked out by the 10 km global land mask
    const localHalfSpan = ev.id === 'vajont_1963' ? 0.045 : ev.id === 'st_helens_1980' ? 0.06 : ev.id === 'ambon_1674' ? 0.28 : 0.14;
    const localWater = createLocalTsunamiWaterPrimitive(Cesium, {
      lat: ev.lat,
      lon: ev.lon,
      halfSpanDeg: localHalfSpan,
      rgba: ev.waterRgba,
      simScale: ev.simScale,
      speedFactor: ev.speedFactor,
    });
    viewer.scene.primitives.add(localWater);
    localTsunamiWaterRef.current = localWater;
    const accent = Cesium.Color.fromCssColorString(ev.accentHex);
    const crestCol = Cesium.Color.fromCssColorString(ev.crestHex);
    const rad = Cesium.Math.toRadians(ev.headingDeg);
    const dirX = Math.sin(rad);
    const dirY = Math.cos(rad);
    const perpX = -dirY;
    const perpY = dirX;
    const ds = new Cesium.CustomDataSource('waveguard-megatsunamis');
    const t0 = performance.now();

    // Scale corridor & wall height to fit each fjord / lake / dam / bay cleanly
    const corridorDeg = ev.id === 'vajont_1963' ? 0.045 : ev.id === 'st_helens_1980' ? 0.07 : ev.id === 'ambon_1674' ? 0.24 : 0.14;
    const halfWidthDeg = ev.id === 'vajont_1963' ? 0.025 : ev.id === 'st_helens_1980' ? 0.04 : ev.id === 'ambon_1674' ? 0.16 : 0.085;
    const wallPeakM = Math.max(400, ev.runUpM * 4.5);

    // 7 animated advancing tsunami crest walls (leading wall tallest + trailing soliton train)
    for (let i = 0; i < 7; i++) {
      const baseFrac = i / 7;
      const isLead = i === 0;
      ds.entities.add({
        polyline: {
          positions: new Cesium.CallbackProperty(() => {
            const elapsedS = (performance.now() - t0) / 1000;
            const frac = (baseFrac + elapsedS * 0.14 * ev.speedFactor) % 1;
            const along = (frac - 0.5) * corridorDeg;
            const cLon = ev.lon + dirX * along;
            const cLat = ev.lat + dirY * along;
            const env = Math.sin(frac * Math.PI);
            const hPeak = 80 + env * wallPeakM * (isLead ? 1.0 : Math.max(0.32, 0.85 - i * 0.09));
            return Cesium.Cartesian3.fromDegreesArrayHeights([
              cLon - perpX * halfWidthDeg, cLat - perpY * halfWidthDeg, hPeak * 0.45,
              cLon - perpX * (halfWidthDeg * 0.45), cLat - perpY * (halfWidthDeg * 0.45), hPeak * 0.88,
              cLon, cLat, hPeak,
              cLon + perpX * (halfWidthDeg * 0.45), cLat + perpY * (halfWidthDeg * 0.45), hPeak * 0.88,
              cLon + perpX * halfWidthDeg, cLat + perpY * halfWidthDeg, hPeak * 0.45,
            ]);
          }, false),
          width: isLead ? 7 : 3.5,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: isLead ? 0.65 : 0.35,
            color: (isLead ? crestCol : accent).withAlpha(isLead ? 0.96 : 0.68),
          }),
        },
      });
    }

    // Impact / landslide origin shock ring + event callout marker
    const originLon = ev.lon - dirX * (corridorDeg * 0.42);
    const originLat = ev.lat - dirY * (corridorDeg * 0.42);
    ds.entities.add({
      position: Cesium.Cartesian3.fromDegrees(originLon, originLat, 60),
      ellipse: {
        semiMinorAxis: new Cesium.CallbackProperty(() => {
          const p = ((performance.now() - t0) / 2600) % 1;
          return 400 + p * (ev.id === 'ambon_1674' ? 14000 : 4200);
        }, false),
        semiMajorAxis: new Cesium.CallbackProperty(() => {
          const p = ((performance.now() - t0) / 2600) % 1;
          return 400 + p * (ev.id === 'ambon_1674' ? 14000 : 4200);
        }, false),
        material: accent.withAlpha(0.14),
        outline: true,
        outlineColor: crestCol.withAlpha(0.85),
        outlineWidth: 2,
        height: 45,
      },
      label: {
        text: `#${ev.rank} ${ev.name.toUpperCase()} (${ev.year})\n${ev.runUpLabel} • SIMULATED`,
        font: '700 10.5px Inter, sans-serif',
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#040B18').withAlpha(0.92),
        backgroundPadding: new Cesium.Cartesian2(7, 4),
        pixelOffset: new Cesium.Cartesian2(0, -18),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    // Subtle overview pins for all 7 sites so the user can also click between them on the globe
    MEGATSUNAMIS.forEach((m) => {
      if (m.id === ev.id) return;
      ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(m.lon, m.lat, 80),
        point: {
          pixelSize: 8,
          color: Cesium.Color.fromCssColorString(m.accentHex),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: `#${m.rank} ${m.name} (${m.runUpM}m)`,
          font: '600 9.5px Inter, sans-serif',
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#040B18').withAlpha(0.85),
          pixelOffset: new Cesium.Cartesian2(0, -12),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(400000, 22000000),
        },
      });
    });

    viewer.dataSources.add(ds);
    megatsunamiDsRef.current = ds;

    return () => {
      if (megatsunamiDsRef.current && viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.dataSources.remove(megatsunamiDsRef.current, true);
      }
      if (localTsunamiWaterRef.current && viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.scene.primitives.remove(localTsunamiWaterRef.current);
      }
      megatsunamiDsRef.current = null;
      localTsunamiWaterRef.current = null;
    };
  }, [loadState, selectedTsunamiId, showTsunamis]);

  // Optional auto-cycle preview across CALM → MOD → ROUGH → EXTREME → SURGE across the entire ocean
  useEffect(() => {
    if (!oceanCycleActive || !showOceanModes) return;
    const order: WaveSimPreset[] = ['calm', 'moderate', 'rough', 'extreme', 'surge'];
    const timer = window.setInterval(() => {
      setOceanMode((curr) => {
        const idx = order.indexOf(curr);
        return order[(idx + 1) % order.length];
      });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [oceanCycleActive, showOceanModes]);

  // Real-world 3D Hologram Buildings (GPU CustomShader particle morphing, ON/OFF toggle)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;

    const detachPreUpdate = () => {
      if (hologramPreUpdateRef.current && viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.scene.preUpdate.removeEventListener(hologramPreUpdateRef.current);
      }
      hologramPreUpdateRef.current = null;
    };

    if (!showHologram) {
      hologramAnimatingRef.current = false;
      detachPreUpdate();
      if (hologramTilesetRef.current) {
        hologramTilesetRef.current.show = false;
      }
      return;
    }

    let cancelled = false;
    const startLoop = () => {
      detachPreUpdate();
      hologramProgressRef.current = 0;
      hologramAnimStartRef.current = performance.now();
      hologramAnimatingRef.current = true;
      setHologramProgress(0);

      let lastUiPush = 0;
      const tick = () => {
        if (!hologramShaderRef.current) return;
        const now = performance.now();
        const elapsedS = (now - hologramAnimStartRef.current) / 1000;
        if (hologramAnimatingRef.current) {
          const p = Math.max(0, Math.min(1, elapsedS / HOLOGRAM_ANIM_DURATION_S));
          hologramProgressRef.current = p;
          if (now - lastUiPush > 60 || p >= 1) {
            lastUiPush = now;
            setHologramProgress(p);
          }
          if (p >= 1) {
            hologramAnimatingRef.current = false;
          }
        }
        setHologramShaderState(hologramShaderRef.current, hologramProgressRef.current, elapsedS);
      };
      viewer.scene.preUpdate.addEventListener(tick);
      hologramPreUpdateRef.current = tick;
    };

    // Reuse cached tileset if already loaded
    if (hologramTilesetRef.current && hologramShaderRef.current) {
      hologramTilesetRef.current.show = true;
      setHologramStatus('ready');
      setHologramError('');
      startLoop();
      return () => {
        cancelled = true;
        detachPreUpdate();
      };
    }

    setHologramStatus('loading');
    setHologramError('');
    loadHologramBuildingsTileset(Cesium, {
      ionTokenOverride: hologramTokenRef.current || undefined,
      initialProgress: 0.0,
    })
      .then(({ tileset, shader, label }) => {
        if (cancelled || !viewerRef.current || viewerRef.current.isDestroyed()) return;
        viewerRef.current.scene.primitives.add(tileset);
        hologramTilesetRef.current = tileset;
        hologramShaderRef.current = shader;
        setHologramProviderLabel(label);
        setHologramStatus('ready');
        startLoop();
      })
      .catch((err) => {
        if (cancelled) return;
        setHologramStatus('error');
        const msg = err?.message || String(err);
        setHologramError(
          msg.includes('401') || msg.toLowerCase().includes('token') || msg.toLowerCase().includes('authorized')
            ? 'Cesium Ion token required for OSM 3D Buildings. Add VITE_CESIUM_ION_TOKEN in .env (free at ion.cesium.com/tokens) or paste below.'
            : `Could not load 3D buildings: ${msg}`
        );
      });

    return () => {
      cancelled = true;
      detachPreUpdate();
    };
  }, [hologramRetrySeq, loadState, showHologram]);

  // Clean up hologram tileset on unmount
  useEffect(() => {
    return () => {
      if (hologramTilesetRef.current && viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.scene.primitives.remove(hologramTilesetRef.current);
      }
      hologramTilesetRef.current = null;
      hologramShaderRef.current = null;
    };
  }, []);

  // 15 real maritime & WAVEGUARD test ports
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (portsDsRef.current) {
      viewer.dataSources.remove(portsDsRef.current, true);
      portsDsRef.current = null;
    }
    if (!showPorts) return;

    const ds = new Cesium.CustomDataSource('waveguard-ports');
    for (const port of MARITIME_PORTS) {
      const isSel = selectedPort?.id === port.id;
      const isOn = Boolean(activePortIds?.includes(port.id));
      const dotColor = isSel ? '#00E5FF' : isOn ? '#2DD4BF' : '#F59E0B';
      const labelColor = isSel ? '#FFFFFF' : isOn ? '#99F6E4' : '#FDE68A';
      const labelBg = isSel ? '#06203A' : isOn ? '#052E2B' : '#030812';
      ds.entities.add({
        id: `port-${port.id}`,
        position: Cesium.Cartesian3.fromDegrees(port.lon, port.lat, 35),
        properties: { portId: port.id },
        point: {
          pixelSize: isSel ? 14 : isOn ? 11 : 8,
          color: Cesium.Color.fromCssColorString(dotColor),
          outlineColor: isOn ? Cesium.Color.fromCssColorString('#00E5FF') : Cesium.Color.WHITE,
          outlineWidth: isSel ? 2.5 : isOn ? 2.0 : 1.2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: isSel ? `⚓ ${port.name} (${port.code})${isOn ? ' • ON' : ''}` : isOn ? `${port.code} • ON` : port.code,
          font: isSel ? '700 11px Inter, sans-serif' : isOn ? '700 9.5px Inter, sans-serif' : '600 9.5px Inter, sans-serif',
          fillColor: Cesium.Color.fromCssColorString(labelColor),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString(labelBg).withAlpha(0.88),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -16),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: isSel || isOn
            ? new Cesium.DistanceDisplayCondition(0, 12000000)
            : new Cesium.DistanceDisplayCondition(0, 4500000),
        },
      });
    }
    viewer.dataSources.add(ds);
    portsDsRef.current = ds;
  }, [activePortIds, loadState, selectedPort, showPorts]);

  // Separate WAVEGUARD Buoy data simulation overlay (crest lines, pulsing buoy ring & callout)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium || loadState !== 'ready') return;
    if (waveSimDsRef.current) {
      viewer.dataSources.remove(waveSimDsRef.current, true);
      waveSimDsRef.current = null;
    }
    if (!showBuoySim) return;

    const centerLat = selectedPort?.lat ?? targetLat ?? 13.0844;
    const centerLon = (selectedPort?.lon ?? targetLng ?? 80.2966) + 0.14;
    const hs = buoyPreset === 'live' ? portLiveWave?.significant_wave_height_m ?? 0.6 : WAVE_PRESETS[buoyPreset].hs;
    const tp = buoyPreset === 'live' ? Math.max(3, portLiveWave?.wave_period_s ?? 7.0) : WAVE_PRESETS[buoyPreset].tp;
    const dirDeg = buoyPreset === 'live' ? portLiveWave?.wave_direction_deg ?? 100 : WAVE_PRESETS[buoyPreset].dir;

    const waveCol = Cesium.Color.fromCssColorString(waveHeightColor(hs));
    const rad = Cesium.Math.toRadians(dirDeg);
    const dirX = Math.sin(rad);
    const dirY = Math.cos(rad);
    const perpX = -dirY;
    const perpY = dirX;
    const t0 = performance.now();
    let pausedPhase = 0;
    let pausedElapsedS = 0;

    const ds = new Cesium.CustomDataSource('waveguard-wave-sim');
    for (let i = 0; i < 9; i++) {
      const baseFrac = i / 9;
      ds.entities.add({
        polyline: {
          positions: new Cesium.CallbackProperty(() => {
            if (buoyPlaying) {
              const s = (performance.now() - t0) / 1000;
              pausedElapsedS = s;
              pausedPhase = s / Math.max(2.5, tp * 0.55);
            }
            const frac = (baseFrac + pausedPhase) % 1;
            const along = (frac - 0.5) * 0.34;
            const cLon = centerLon + dirX * along;
            const cLat = centerLat + dirY * along;
            const h = 40 + Math.sin(frac * Math.PI) * hs * 160;
            return Cesium.Cartesian3.fromDegreesArrayHeights([
              cLon - perpX * 0.24,
              cLat - perpY * 0.24,
              h,
              cLon,
              cLat,
              h * 1.25,
              cLon + perpX * 0.24,
              cLat + perpY * 0.24,
              h,
            ]);
          }, false),
          width: Math.max(2, Math.min(6, 1.8 + hs * 0.85)),
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: Math.min(0.65, 0.2 + hs * 0.08),
            color: waveCol.withAlpha(Math.min(0.92, 0.42 + hs * 0.09)),
          }),
        },
      });
    }

    ds.entities.add({
      position: Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 45),
      ellipse: {
        semiMinorAxis: new Cesium.CallbackProperty(() => {
          if (buoyPlaying) pausedElapsedS = (performance.now() - t0) / 1000;
          return 1200 + hs * 650 + Math.sin((pausedElapsedS * Math.PI * 2) / tp) * hs * 480;
        }, false),
        semiMajorAxis: new Cesium.CallbackProperty(() => {
          if (buoyPlaying) pausedElapsedS = (performance.now() - t0) / 1000;
          return 1200 + hs * 650 + Math.sin((pausedElapsedS * Math.PI * 2) / tp) * hs * 480;
        }, false),
        material: waveCol.withAlpha(0.18),
        outline: true,
        outlineColor: waveCol.withAlpha(0.9),
        outlineWidth: 2,
        height: 30,
      },
      label: {
        text: `WAVEGUARD BUOY\n${buoyPreset === 'live' ? 'LIVE' : 'SIM'} Hs ${hs.toFixed(2)}m • Tp ${tp.toFixed(1)}s • ${dirDeg}°`,
        font: '700 10px Inter, sans-serif',
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#040B18').withAlpha(0.9),
        backgroundPadding: new Cesium.Cartesian2(6, 4),
        pixelOffset: new Cesium.Cartesian2(0, -18),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2200000),
      },
    });

    viewer.dataSources.add(ds);
    waveSimDsRef.current = ds;
  }, [buoyPlaying, buoyPreset, loadState, portLiveWave, selectedPort, showBuoySim, targetLat, targetLng]);

  const toggleOceanLayer = useCallback(
    (def: OceanTileLayerDef) => {
      setEnabledLayerIds((prev) => {
        if (prev.includes(def.id)) {
          const next = prev.filter((x) => x !== def.id);
          if (next.length === 0) {
            setOceanLayerNote('');
            setOceanLegend([]);
          }
          return next;
        }
        setOceanLayerNote(`${def.label} (${def.provider}): ${def.note}`);
        if (def.legend) setOceanLegend(def.legend);
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (viewer && !viewer.isDestroyed() && Cesium && def.zoomHintAltM) {
          const curAlt = viewer.camera.positionCartographic?.height ?? 500;
          if (curAlt < def.zoomHintAltM * 0.25) {
            const lon = def.kind === 'live_vector' || def.kind === 'backend_raster' ? 82.0 : targetLng ?? 82.0;
            const lat = def.kind === 'live_vector' || def.kind === 'backend_raster' ? 13.0 : targetLat ?? 13.0;
            flyToFixed(lat, lon, def.zoomHintAltM, 1.4);
          }
        }
        return [...prev, def.id];
      });
    },
    [flyToFixed, targetLat, targetLng]
  );

  useEffect(() => {
    const onFsChange = () => {
      setFullscreen(document.fullscreenElement === wrapperRef.current);
      window.setTimeout(() => viewerRef.current?.resize(), 80);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      setFullscreen((v) => !v);
    }
    window.setTimeout(() => viewerRef.current?.resize(), 90);
  }, []);

  const handleZoomStep = (direction: 'in' | 'out') => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || viewer.isDestroyed() || !Cesium) return;
    releaseCamera();
    setLocZoomMaxIn(false);
    const carto = viewer.camera.positionCartographic;
    if (!carto || !Number.isFinite(carto.longitude) || !Number.isFinite(carto.latitude)) return;
    const curH = Math.max(MIN_ALT_M, carto.height);
    const nextH =
      direction === 'in'
        ? Math.max(MIN_ALT_M, curH * 0.55)
        : Math.min(MAX_ALT_M, curH * 1.8);
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, nextH),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
    });
  };

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'relative rounded-xl border border-primary/30 bg-[#020611] overflow-hidden select-none',
        fullscreen ? 'w-screen h-screen rounded-none border-none' : 'h-[540px] sm:h-[620px]'
      )}
    >
      <div ref={containerRef} className="w-full h-full cesium-waveguard-host" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_60px_rgba(2,6,17,0.65)]" />
      {/* Tiny razor-sharp center '+' aim crosshair (exact point for zoom & coordinates) */}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        <div
          className="relative h-3.5 w-3.5"
          style={{ filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.95)) drop-shadow(0 0 4px rgba(0,229,255,0.65))' }}
        >
          <div className="absolute left-0 right-0 top-1/2 h-[1.5px] -translate-y-1/2 rounded-full bg-[#00E5FF]" />
          <div className="absolute bottom-0 top-0 left-1/2 w-[1.5px] -translate-x-1/2 rounded-full bg-[#00E5FF]" />
        </div>
      </div>

      {/* Top-left Feed Status & 25-Layer Ocean Panel */}
      <div className="absolute top-3 left-3 z-20 flex flex-col items-start gap-1.5 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#040B18]/95 border border-primary/45 px-2.5 py-1 text-[10px] font-mono font-bold text-primary shadow-lg">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            {viewMode === '2d' ? '2D • CESIUM' : '3D • CESIUM'}
          </span>
          <div className="inline-flex rounded-lg bg-[#040B18]/95 border border-border p-0.5 text-[10px] font-mono shadow-lg">
            {([
              ['satellite', 'SAT'],
              ['dark', 'DARK'],
              ['streets', 'MAP'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayerMode(key)}
                className={cn(
                  'px-2 py-0.5 rounded-md font-bold transition-colors flex items-center gap-1',
                  layerMode === key ? 'bg-primary text-[#030A14]' : 'text-slate-300 hover:text-white'
                )}
              >
                {key === 'satellite' && <Layers size={10} />}
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowOceanPanel((v) => {
                const next = !v;
                if (next) setShowShipsPanel(false);
                return next;
              });
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showOceanPanel ? 'bg-ocean-teal text-[#030A14] border-ocean-teal' : 'bg-[#040B18]/95 text-teal-200 border-primary/40 hover:border-ocean-teal'
            )}
          >
            <Waves size={12} />
            OCEAN LAYERS ({enabledLayerIds.length}/{OCEAN_LAYER_CATALOG.length})
          </button>
          <button
            type="button"
            onClick={() => setShowOceanModes((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showOceanModes ? 'bg-primary text-[#030A14] border-primary' : 'bg-[#040B18]/95 text-sky-200 border-primary/40 hover:border-primary'
            )}
            title="Global animated ocean surface sea-state modes (separate from WAVEGUARD Buoy)"
          >
            OCEAN MODES
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBuoySim((v) => {
                const next = !v;
                if (next) {
                  const lat = selectedPort?.lat ?? targetLat ?? 13.0844;
                  const lon = (selectedPort?.lon ?? targetLng ?? 80.2966) + 0.14;
                  flyToFixed(lat, lon, 48000, 1.5);
                }
                return next;
              });
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showBuoySim ? 'bg-emerald-400 text-[#030A14] border-emerald-400' : 'bg-[#040B18]/95 text-emerald-200 border-emerald-400/40 hover:border-emerald-400'
            )}
            title="Separate WAVEGUARD Buoy crest-line data simulation & 3D Digital Twin"
          >
            BUOY SIM
          </button>
          <button
            type="button"
            onClick={() => {
              setShowTsunamis((v) => {
                const next = !v;
                if (next) {
                  const ev = getMegatsunamiById(selectedTsunamiId);
                  flyToFixed(ev.lat, ev.lon, ev.cameraAltM, 2.0);
                }
                return next;
              });
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showTsunamis
                ? 'bg-red-500 text-white border-red-300 shadow-[0_0_16px_-3px_rgba(239,68,68,0.85)]'
                : 'bg-[#040B18]/95 text-red-200 border-red-400/55 hover:border-red-400'
            )}
            title="Explore Top 7 Historical Megatsunamis on 3D Earth + launch OTP-protected First-Person View"
          >
            TSUNAMIS (7)
          </button>
          <button
            type="button"
            onClick={() => setShowHologram((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showHologram
                ? 'bg-[#00E5FF] text-[#021120] border-[#7DF3FF] shadow-[0_0_16px_-3px_rgba(0,229,255,0.85)]'
                : 'bg-[#040B18]/95 text-cyan-200 border-cyan-400/50 hover:border-cyan-300'
            )}
            title="Toggle real-world 3D Hologram Buildings with GPU particle-morphing assembly"
          >
            HOLOGRAM {showHologram ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPorts((v) => {
                const next = !v;
                if (next) {
                  flyToFixed(13.0, 80.6, 1400000, 1.4);
                }
                return next;
              });
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showPorts ? 'bg-amber-400 text-[#030A14] border-amber-400' : 'bg-[#040B18]/95 text-amber-200 border-amber-400/40 hover:border-amber-400'
            )}
          >
            PORTS ({MARITIME_PORTS.length})
          </button>
          <button
            type="button"
            onClick={() => {
              const turningOn = !showGlobalShips;
              if (turningOn) {
                setShowGlobalShips(true);
                setShowShipsPanel(true);
                setShowOceanPanel(false);
                setLocZoomMaxIn(false);
                flyToFixed(4, 80, 8800000, 2.0);
              } else {
                setShowShipsPanel((p) => !p);
                setShowOceanPanel(false);
              }
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              showGlobalShips
                ? 'bg-[#00A8FF] text-[#021120] border-[#7DF3FF] shadow-[0_0_16px_-3px_rgba(0,184,255,0.75)]'
                : 'bg-[#040B18]/95 text-[#7DF3FF] border-[#00A8FF]/55 hover:border-[#00E5FF]'
            )}
            title="Live Global Ships (Open Waters AIS — Blue Box tracking worldwide)"
          >
            <span className={cn('inline-block h-2 w-2 rounded-[1px] border', showGlobalShips ? 'border-[#021120] bg-[#021120]/25' : 'border-[#00B8FF] bg-[#00B8FF]/30')} />
            {showGlobalShips ? `LIVE SHIPS (${aisData ? visibleAisVessels.length : '…'})` : 'GLOBAL SHIPS'}
          </button>
        </div>

        {isStale && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#040B18]/95 border border-warning/50 px-2.5 py-1 text-[10px] font-semibold text-warning shadow-lg">
            Last known estimate (stale)
          </span>
        )}

        {showOceanPanel && (
          <div className="pointer-events-auto mt-1 w-[290px] max-h-[340px] flex flex-col rounded-xl bg-[#040B18] border border-primary/50 text-[11px] shadow-2xl overflow-hidden">
            <div className="p-2.5 border-b border-slate-800 space-y-2 shrink-0 bg-[#050E1E]">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-primary uppercase tracking-wider text-[10px]">
                  {OCEAN_LAYER_CATALOG.length} Free Sea &amp; Ocean Layers
                </span>
                <div className="flex items-center gap-2">
                  {enabledLayerIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEnabledLayerIds([]);
                        setOceanLayerNote('');
                        setOceanLegend([]);
                      }}
                      className="text-[10px] font-mono text-amber-300 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                  <button type="button" onClick={() => setShowOceanPanel(false)} className="text-slate-400 hover:text-white" aria-label="Close ocean layers">
                    <X size={13} />
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={layerSearch}
                  onChange={(e) => setLayerSearch(e.target.value)}
                  placeholder="Filter waves, bathymetry, temp..."
                  className="w-full rounded-lg bg-[#091529] border border-slate-700 pl-7 pr-2 py-1 text-[10px] text-white placeholder:text-slate-500 focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <div className="flex justify-between text-[9px] font-mono text-slate-300 mb-0.5">
                  <span>OVERLAY OPACITY</span>
                  <span className="text-primary font-bold">{Math.round(oceanOpacity * 100)}%</span>
                </div>
                <input type="range" min={0.15} max={1} step={0.05} value={oceanOpacity} onChange={(e) => setOceanOpacity(Number(e.target.value))} className="w-full accent-primary cursor-pointer" />
              </div>
            </div>

            <div className="overflow-y-auto p-2.5 space-y-3 flex-1">
              {OCEAN_LAYER_GROUPS.map((group) => {
                const items = filteredCatalog.filter((l) => l.group === group);
                if (items.length === 0) return null;
                return (
                  <div key={group} className="space-y-1">
                    <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-sky-300/90 border-b border-slate-800/80 pb-0.5">
                      {group} ({items.length})
                    </div>
                    {items.map((def) => {
                      const active = enabledLayerIds.includes(def.id);
                      return (
                        <label
                          key={def.id}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 cursor-pointer transition-colors border',
                            active ? 'bg-primary/15 border-primary/45 text-white' : 'border-transparent hover:bg-white/5 text-slate-200'
                          )}
                          title={def.note}
                        >
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-semibold leading-tight truncate">{def.label}</div>
                            <div className="text-[9px] font-mono text-slate-400 truncate">{def.provider}</div>
                          </div>
                          <input type="checkbox" checked={active} onChange={() => toggleOceanLayer(def)} className="accent-primary h-3.5 w-3.5 shrink-0 cursor-pointer" />
                        </label>
                      );
                    })}
                  </div>
                );
              })}

              <div className="space-y-1 border-t border-slate-800 pt-2">
                <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-amber-300/90">
                  Environmental (Illustrative)
                </div>
                <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10.5px] text-emerald-300">
                  <span>Marine Life (Fish School)</span>
                  <input type="checkbox" checked={showMarineLife} onChange={(e) => setShowMarineLife(e.target.checked)} className="accent-emerald-400 h-3.5 w-3.5" />
                </label>
                <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10.5px] text-amber-300">
                  <span>Vessel (Not Live AIS)</span>
                  <input type="checkbox" checked={showVessel} onChange={(e) => setShowVessel(e.target.checked)} className="accent-amber-400 h-3.5 w-3.5" />
                </label>
              </div>
            </div>

            {(oceanLegend.length > 0 || oceanLayerNote) && (
              <div className="p-2.5 border-t border-slate-800 bg-[#050E1E] space-y-1.5 shrink-0">
                {oceanLegend.length > 0 && (
                  <div className="space-y-0.5">
                    <div className="flex gap-0.5 h-2 rounded overflow-hidden">
                      {oceanLegend.map((item) => (
                        <div key={item.label} className="flex-1" style={{ backgroundColor: item.color }} />
                      ))}
                    </div>
                    <div className="flex justify-between text-[8px] font-mono text-slate-400">
                      {oceanLegend.map((item) => (
                        <span key={item.label}>{item.label}</span>
                      ))}
                    </div>
                  </div>
                )}
                {oceanLayerNote && <p className="text-[9px] text-slate-300 leading-snug">{oceanLayerNote}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top-right Camera Presets */}
      <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1 pointer-events-auto">
        {viewMode === '3d' && (
          <button type="button" onClick={() => flyToMode('tactical')} className="inline-flex items-center gap-1 rounded-lg bg-[#040B18]/95 border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white shadow-lg">
            <Target size={11} />
            TACTICAL
          </button>
        )}
        <button type="button" onClick={() => flyToMode('top')} className="inline-flex items-center gap-1 rounded-lg bg-[#040B18]/95 border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white shadow-lg">
          <Compass size={11} />
          TOP
        </button>
        <button type="button" onClick={() => flyToMode('global')} className="inline-flex items-center gap-1 rounded-lg bg-[#040B18]/95 border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white shadow-lg">
          <Globe size={11} />
          EARTH
        </button>
        {viewMode === '3d' && (
          <button
            type="button"
            onClick={toggleOrbit}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors shadow-lg',
              orbiting ? 'bg-primary text-[#030A14] border-primary' : 'bg-[#040B18]/95 text-white border-border hover:border-primary/50'
            )}
          >
            <Orbit size={11} />
            {orbiting ? 'ORBIT ON' : 'ORBIT'}
          </button>
        )}
        <button type="button" onClick={toggleFullscreen} className="inline-flex items-center justify-center rounded-lg bg-[#040B18]/95 border border-border hover:border-primary/50 p-1.5 text-white shadow-lg" title={fullscreen ? 'Exit fullscreen (ESC)' : 'Expand fullscreen'}>
          {fullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
      </div>

      {/* Right-edge Free Vertical Zoom Bar + MapPin Max Zoom Toggle (5.0 s) */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 rounded-2xl bg-[#040B18]/95 border border-primary/40 py-2.5 px-1.5 w-[50px] shadow-2xl pointer-events-auto">
        <span className="text-[8px] font-mono font-bold uppercase tracking-wider text-primary">Zoom</span>
        <button type="button" onClick={() => handleZoomStep('in')} className="h-7 w-7 rounded-lg bg-[#091529] border border-primary/40 hover:bg-primary/20 text-primary flex items-center justify-center" title="Zoom in">
          <Plus size={13} />
        </button>
        <div className="h-[140px] w-7 flex items-center justify-center">
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={zoomSlider}
            onPointerDown={() => {
              isDraggingZoomRef.current = true;
            }}
            onTouchStart={() => {
              isDraggingZoomRef.current = true;
            }}
            onChange={(e) => applyZoomAltitude(Number(e.target.value))}
            aria-label="Vertical map zoom slider"
            className="cesium-zoom-slider"
          />
        </div>
        <button type="button" onClick={() => handleZoomStep('out')} className="h-7 w-7 rounded-lg bg-[#091529] border border-primary/40 hover:bg-primary/20 text-primary flex items-center justify-center" title="Zoom out">
          <Minus size={13} />
        </button>
        <span className="text-[8px] font-mono font-bold text-slate-200 tabular-nums text-center whitespace-nowrap">{formatAltitude(camHud.alt)}</span>
        <button
          type="button"
          onClick={toggleLocationMaxZoom}
          className={cn(
            'h-7 w-7 rounded-lg border flex items-center justify-center transition-colors',
            locZoomMaxIn ? 'bg-primary text-[#030A14] border-primary' : 'bg-[#091529] border-cyan-400/50 hover:bg-primary/20 text-primary'
          )}
          title={locZoomMaxIn ? 'Zoom OUT max (full Earth — 5s)' : 'Zoom IN max to ESP32 location (5s)'}
          aria-label={locZoomMaxIn ? 'Zoom out max to full Earth' : 'Zoom in max to ESP32 location'}
        >
          <MapPin size={15} />
        </button>
        <button type="button" onClick={() => flyToMode('tactical')} className="h-7 w-7 rounded-lg bg-[#091529] border border-slate-700 hover:border-primary/50 text-slate-200 hover:text-primary flex items-center justify-center" title="Reset camera on target">
          <RotateCcw size={12} />
        </button>
      </div>

      {/* Right-Side Blue-Box Global Live Ships Panel & Vessel Inspector (clear of zoom bar & left port card) */}
      {(showShipsPanel || selectedVessel) && (
        <div className="absolute top-12 right-14 bottom-14 z-30 w-[292px] flex flex-col justify-between gap-2 pointer-events-none">
          {showShipsPanel ? (
            <div className="pointer-events-auto min-h-0 flex-1 max-h-[460px] flex flex-col rounded-xl bg-[#031020] border-2 border-[#00A8FF]/80 text-[10.5px] shadow-[0_0_28px_-6px_rgba(0,168,255,0.65)] overflow-hidden font-mono">
              <div className="p-2.5 border-b border-[#00A8FF]/30 bg-[#041830] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-block h-3 w-3 rounded-[2px] border-2 border-[#7DF3FF] bg-[#00A8FF]/30 shrink-0" />
                  <span className="font-bold text-[#7DF3FF] uppercase tracking-wider text-[10px] truncate">
                    GLOBAL LIVE SHIPS (BLUE BOX)
                  </span>
                </div>
                <button type="button" onClick={() => setShowShipsPanel(false)} className="text-slate-400 hover:text-white" aria-label="Close ships panel">
                  <X size={13} />
                </button>
              </div>

              <div className="overflow-y-auto p-2.5 space-y-2.5 flex-1">
                {/* Primary ON/OFF Switch */}
                <div className="flex items-center justify-between rounded-lg border border-[#00A8FF]/45 bg-[#051B34] px-2.5 py-2">
                  <div>
                    <div className="text-[10px] font-bold text-white">All Moving Sea Objects</div>
                    <div className="text-[8.5px] text-sky-300">Open Waters AIS • Live Worldwide</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGlobalShips((v) => {
                        const next = !v;
                        if (!next) {
                          setSelectedVessel(null);
                          setVesselTrackPts([]);
                          setShowFleet(false);
                          setSelectedElement(null);
                        }
                        return next;
                      });
                    }}
                    aria-pressed={showGlobalShips}
                    className={cn(
                      'wg-switch-track relative flex h-5 w-11 shrink-0 items-center rounded-full border p-0.5 active:scale-95',
                      showGlobalShips
                        ? 'bg-[#00B8FF] border-[#7DF3FF] shadow-[0_0_14px_rgba(0,184,255,0.75)]'
                        : 'bg-slate-900 border-slate-600'
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none select-none text-[7px] font-mono font-extrabold',
                        showGlobalShips ? 'ml-1 text-[#021120]' : 'ml-auto mr-1 text-slate-400'
                      )}
                    >
                      {showGlobalShips ? 'ON' : 'OFF'}
                    </span>
                    <span
                      className={cn(
                        'wg-switch-thumb absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full shadow-md',
                        showGlobalShips ? 'translate-x-[22px] bg-[#021120]' : 'translate-x-0 bg-slate-300'
                      )}
                    />
                  </button>
                </div>

                {/* Blue Box Live Telemetry Counters */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg border border-[#00A8FF]/40 bg-[#041528] py-1.5 px-1">
                    <div className="text-[8px] text-sky-300">{aisMovingOnly || aisTypeFilter !== 'ALL' ? 'SHOWN' : 'TRACKED'}</div>
                    <div className="text-xs font-bold text-white tabular-nums">
                      {aisLoading ? '…' : visibleAisVessels.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#00E5FF]/50 bg-[#041B2E] py-1.5 px-1">
                    <div className="text-[8px] text-[#7DF3FF]">MOVING</div>
                    <div className="text-xs font-bold text-[#00E5FF] tabular-nums">
                      {aisLoading ? '…' : aisData?.moving_returned ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-sky-500/35 bg-[#041528] py-1.5 px-1">
                    <div className="text-[8px] text-sky-300">OBSERVED</div>
                    <div className="text-xs font-bold text-sky-200 tabular-nums">
                      {aisData?.total_observed != null ? aisData.total_observed.toLocaleString() : '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[8.5px] text-sky-200 px-1 gap-2">
                  <span className="truncate">
                    {aisStats?.events_per_second != null
                      ? <>Feed: <strong className="text-[#00E5FF]">{aisStats.events_per_second} msg/s</strong></>
                      : <span className="text-teal-300">{aisData?.source || 'Digitraffic + Open Waters AIS'}</span>}
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchLiveShips()}
                    disabled={aisLoading || !showGlobalShips}
                    className="rounded border border-[#00A8FF]/50 bg-[#06203E] px-1.5 py-0.5 text-[8.5px] font-bold text-[#7DF3FF] hover:bg-[#00A8FF]/20 disabled:opacity-45 shrink-0"
                  >
                    {aisLoading ? 'SYNC…' : 'REFRESH'}
                  </button>
                </div>

                {aisError && (
                  <div className="rounded-lg border border-danger/50 bg-danger-light px-2 py-1 text-[9px] text-danger">
                    AIS error: {aisError}
                  </div>
                )}

                {/* Vessel Type Filter Chips (Instant in-memory) */}
                <div className="space-y-1 border-t border-[#00A8FF]/25 pt-2">
                  <div className="text-[8.5px] font-bold uppercase tracking-wider text-[#7DF3FF]">
                    Vessel Category Filter
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['ALL', 'ALL'],
                        ['CARGO', 'CARGO'],
                        ['TANKER', 'TANKER'],
                        ['PASS', 'PASSENGER'],
                        ['FISH', 'FISHING'],
                        ['TUG', 'TUG/PILOT'],
                        ['MIL', 'PATROL/SAR'],
                        ['CRAFT', 'SAIL/KART'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setAisTypeFilter(k)}
                        className={cn(
                          'rounded border px-1.5 py-0.5 text-[8px] font-bold transition-colors',
                          aisTypeFilter === k
                            ? 'bg-[#00B8FF] border-[#7DF3FF] text-[#021120]'
                            : 'bg-[#06182C] border-[#00A8FF]/30 text-sky-100 hover:border-[#00E5FF]'
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <p className="text-[7.5px] text-slate-400 leading-snug pt-0.5">
                    Submarines do not broadcast public AIS when submerged. Use <strong className="text-emerald-300">Local Demo Corridor (13)</strong> above for the illustrative AUV submarine &amp; deep-sea ROV.
                  </p>
                </div>

                {/* Moving Objects Filter Switches */}
                <div className="space-y-1 border-t border-[#00A8FF]/25 pt-2">
                  <div className="text-[8.5px] font-bold uppercase tracking-wider text-[#7DF3FF]">Display Controls</div>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-slate-100">
                    <span>Moving Only (SOG &gt; 0.5 kt)</span>
                    <input type="checkbox" checked={aisMovingOnly} onChange={(e) => setAisMovingOnly(e.target.checked)} className="accent-[#00B8FF] h-3.5 w-3.5" />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-slate-100">
                    <span>Blue Box Reticles</span>
                    <input type="checkbox" checked={aisShowBoxes} onChange={(e) => setAisShowBoxes(e.target.checked)} className="accent-[#00B8FF] h-3.5 w-3.5" />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-slate-100">
                    <span>Ship Name &amp; Speed Labels</span>
                    <input type="checkbox" checked={aisShowLabels} onChange={(e) => setAisShowLabels(e.target.checked)} className="accent-[#00B8FF] h-3.5 w-3.5" />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-slate-100">
                    <span>Heading Vectors (COG / SOG)</span>
                    <input type="checkbox" checked={aisShowVectors} onChange={(e) => setAisShowVectors(e.target.checked)} className="accent-[#00B8FF] h-3.5 w-3.5" />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-slate-100">
                    <span>Auto-Refresh (3 min)</span>
                    <input type="checkbox" checked={aisAutoRefresh} onChange={(e) => setAisAutoRefresh(e.target.checked)} className="accent-[#00B8FF] h-3.5 w-3.5" />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-[10px] text-emerald-300 border-t border-slate-800 pt-1.5 mt-1">
                    <span>Local Demo Corridor ({OCEAN_ELEMENTS.length})</span>
                    <input
                      type="checkbox"
                      checked={showFleet}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setShowFleet(next);
                        if (next) {
                          flyToFixed(13.12, 80.62, 160000, 1.5);
                        }
                      }}
                      className="accent-emerald-400 h-3.5 w-3.5"
                    />
                  </label>
                </div>

                {/* Jump to Global Shipping Hotspots */}
                <div className="space-y-1.5 border-t border-[#00A8FF]/25 pt-2">
                  <div className="text-[8.5px] font-bold uppercase tracking-wider text-[#7DF3FF]">
                    Jump Worldwide ({AIS_REGION_JUMPS.length} Regions)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {AIS_REGION_JUMPS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => jumpToAisRegion(r)}
                        className={cn(
                          'rounded border px-1.5 py-1 text-[8.5px] font-bold truncate transition-colors',
                          aisRegion === r.id
                            ? 'bg-[#00A8FF] border-[#7DF3FF] text-[#021120]'
                            : 'bg-[#06182C] border-[#00A8FF]/30 text-sky-100 hover:border-[#00E5FF]'
                        )}
                        title={r.label}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-[8.5px] text-slate-300 leading-snug border-t border-slate-800 pt-1.5">
                  {aisData?.note || 'Real coastal AIS receivers (Open Waters AIS + Digitraffic Finland). Zero fake ships.'}
                </p>
              </div>
            </div>
          ) : (
            <div />
          )}

          {selectedVessel && (
            <div className="pointer-events-auto shrink-0 rounded-xl bg-[#031124] border-2 border-[#00B8FF] p-2.5 text-[10px] font-mono shadow-[0_0_24px_-4px_rgba(0,184,255,0.7)] space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-[1px] border border-[#7DF3FF] bg-[#00A8FF]/35 shrink-0" />
                    <span className="text-[8.5px] font-bold uppercase text-[#7DF3FF]">
                      LIVE AIS • {selectedVessel.moving ? 'MOVING' : 'MOORED'} • {selectedVessel.type_label}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-white leading-tight truncate mt-0.5">{selectedVessel.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVessel(null);
                    setVesselTrackPts([]);
                  }}
                  className="text-slate-400 hover:text-white shrink-0"
                  aria-label="Close vessel inspector"
                >
                  <X size={13} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center border-t border-[#00A8FF]/30 pt-1.5">
                <div className="rounded bg-[#061C36] py-1">
                  <div className="text-[7.5px] text-sky-300">SOG</div>
                  <div className="text-[#00E5FF] font-bold">{selectedVessel.sog != null ? `${selectedVessel.sog.toFixed(1)} kt` : '—'}</div>
                </div>
                <div className="rounded bg-[#061C36] py-1">
                  <div className="text-[7.5px] text-sky-300">COG / HDG</div>
                  <div className="text-white font-bold">
                    {selectedVessel.cog != null ? `${selectedVessel.cog.toFixed(0)}°` : '—'} / {selectedVessel.heading != null ? `${selectedVessel.heading.toFixed(0)}°` : '—'}
                  </div>
                </div>
                <div className="rounded bg-[#061C36] py-1">
                  <div className="text-[7.5px] text-sky-300">FLAG</div>
                  <div className="text-amber-200 font-bold">{selectedVessel.flag ?? '—'}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[8.5px] text-slate-300">
                <span>MMSI: <strong className="text-white">{selectedVessel.mmsi}</strong></span>
                {selectedVessel.callsign && <span>CS: <strong className="text-sky-200">{selectedVessel.callsign}</strong></span>}
                {selectedVessel.length_m && <span>SIZE: <strong className="text-sky-200">{selectedVessel.length_m}×{selectedVessel.beam_m ?? '?'}m</strong></span>}
                {selectedVessel.destination && <span>DEST: <strong className="text-teal-300">{selectedVessel.destination}</strong></span>}
                <span>POS: <strong className="text-slate-200">{selectedVessel.lat.toFixed(4)}, {selectedVessel.lon.toFixed(4)}</strong></span>
                <span>SEEN: <strong className="text-sky-300">{formatAisAge(selectedVessel.position_at)}</strong></span>
              </div>
              <div className="flex items-center gap-1.5 pt-1 border-t border-[#00A8FF]/25">
                <button
                  type="button"
                  onClick={() => void handleLoadVesselTrack(selectedVessel)}
                  disabled={vesselTrackLoading}
                  className="flex-1 rounded bg-[#00A8FF] px-2 py-1 text-[9px] font-bold text-[#021120] hover:bg-[#38BDF8] disabled:opacity-50"
                >
                  {vesselTrackLoading ? 'LOADING TRACK…' : vesselTrackPts.length > 0 ? `TRACK (${vesselTrackPts.length} PTS)` : 'SHOW LIVE TRACK'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocZoomMaxIn(false);
                    flyToFixed(selectedVessel.lat, selectedVessel.lon, 18000, 1.8);
                  }}
                  className="rounded border border-[#00A8FF]/60 bg-[#06203E] px-2 py-1 text-[9px] font-bold text-[#7DF3FF] hover:bg-[#00A8FF]/20"
                >
                  FOCUS
                </button>
                {vesselTrackPts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setVesselTrackPts([])}
                    className="rounded border border-slate-600 bg-slate-900 px-1.5 py-1 text-[9px] text-slate-300 hover:text-white"
                  >
                    CLR
                  </button>
                )}
              </div>
              <div className="text-[8px] text-slate-400">Source: Open Waters AIS ({selectedVessel.source})</div>
            </div>
          )}
        </div>
      )}

      {/* Left-Side Separate Global Ocean Modes, Megatsunamis, Hologram Buildings, WAVEGUARD Buoy Sim, Element Inspector & Selected Port Card */}
      {(showOceanModes || showTsunamis || showHologram || showBuoySim || (showPorts && selectedPort) || selectedElement) && (
        <div className="absolute bottom-14 left-3 z-20 flex flex-col gap-2 max-w-[330px] pointer-events-auto">
          {selectedElement && (
            <div className="rounded-xl bg-[#040B18] border border-emerald-400/50 p-2.5 text-[10px] font-mono shadow-2xl space-y-1">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[9px] uppercase font-bold" style={{ color: selectedElement.color }}>
                    {selectedElement.category} • ILLUSTRATIVE (NOT AIS)
                  </span>
                  <div className="text-xs font-bold text-white leading-tight">{selectedElement.name}</div>
                </div>
                <button type="button" onClick={() => setSelectedElement(null)} className="text-slate-400 hover:text-white">
                  <X size={12} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-[9px] text-slate-300">
                <span>Depth: <strong className="text-primary">{selectedElement.depthM === 0 ? 'Surface' : `${selectedElement.depthM} m`}</strong></span>
                <span>Speed: <strong className="text-teal-300">{selectedElement.speedKt} kt</strong></span>
                <span>Hdg: <strong className="text-sky-300">{selectedElement.headingDeg}°</strong></span>
              </div>
              <p className="text-[9px] text-slate-300 leading-snug">{selectedElement.role}</p>
              <p className="text-[8.5px] text-amber-300/90 leading-snug">{selectedElement.safetyZoneNote}</p>
            </div>
          )}
          {showPorts && selectedPort && (
            <div className="rounded-xl bg-[#040B18] border border-amber-400/50 p-2.5 text-[10px] font-mono shadow-2xl space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[9px] text-amber-300 uppercase font-bold">{selectedPort.code} • {selectedPort.basin}</span>
                  <div className="text-xs font-bold text-white leading-tight">{selectedPort.name}</div>
                </div>
                <select
                  value={selectedPort.id}
                  onChange={(e) => {
                    const p = MARITIME_PORTS.find((x) => x.id === e.target.value);
                    if (p) selectPort(p);
                  }}
                  aria-label="Select maritime port"
                  className="rounded-md bg-[#091529] border border-slate-700 px-1.5 py-0.5 text-[9.5px] text-white max-w-[110px]"
                >
                  {MARITIME_PORTS.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
              </div>
              <p className="text-[9px] text-slate-400 leading-snug">{selectedPort.role}</p>
              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-800 text-center">
                <div className="rounded bg-[#091529] py-1">
                  <div className="text-[8px] text-slate-400">WAVE Hs</div>
                  <div className="text-primary font-bold">{portLoading ? '...' : portLiveWave?.significant_wave_height_m != null ? `${portLiveWave.significant_wave_height_m.toFixed(2)}m` : '—'}</div>
                </div>
                <div className="rounded bg-[#091529] py-1">
                  <div className="text-[8px] text-slate-400">PERIOD Tp</div>
                  <div className="text-sky-300 font-bold">{portLiveWave?.wave_period_s != null ? `${portLiveWave.wave_period_s.toFixed(1)}s` : '—'}</div>
                </div>
                <div className="rounded bg-[#091529] py-1">
                  <div className="text-[8px] text-slate-400">CURRENT</div>
                  <div className="text-teal-300 font-bold">{portLiveWave?.current_speed_ms != null ? `${portLiveWave.current_speed_ms.toFixed(2)}m/s` : '—'}</div>
                </div>
              </div>
              <div className="text-[8.5px] text-slate-400">Live wave/current forecast via Open-Meteo Marine (not AIS vessel traffic)</div>
              {onTogglePortId && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800">
                  <span className="text-[9px] text-slate-300">
                    Graph Compare ({activePortIds?.length ?? 0} ON)
                  </span>
                  <button
                    type="button"
                    onClick={() => onTogglePortId(selectedPort.id)}
                    aria-pressed={Boolean(activePortIds?.includes(selectedPort.id))}
                    className={cn(
                      'wg-switch-track relative flex h-5 w-11 shrink-0 items-center rounded-full border p-0.5 active:scale-95',
                      activePortIds?.includes(selectedPort.id)
                        ? 'bg-primary border-primary shadow-[0_0_14px_rgba(0,229,255,0.7)]'
                        : 'bg-slate-900 border-slate-600 hover:border-primary/50'
                    )}
                    title={`Turn ${selectedPort.code} ${activePortIds?.includes(selectedPort.id) ? 'OFF' : 'ON'} in the comparison graph`}
                  >
                    <span
                      className={cn(
                        'pointer-events-none select-none text-[7px] font-mono font-extrabold',
                        activePortIds?.includes(selectedPort.id) ? 'ml-1 text-[#030A14]' : 'ml-auto mr-1 text-slate-400'
                      )}
                    >
                      {activePortIds?.includes(selectedPort.id) ? 'ON' : 'OFF'}
                    </span>
                    <span
                      className={cn(
                        'wg-switch-thumb absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full shadow-md',
                        activePortIds?.includes(selectedPort.id)
                          ? 'translate-x-[22px] bg-[#030A14]'
                          : 'translate-x-0 bg-slate-300'
                      )}
                    />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Separate Panel: Real-World 3D Hologram Buildings (GPU CustomShader particle morph) */}
          {showHologram && (
            <div className="rounded-xl bg-[#040B18] border border-cyan-400/65 p-2.5 text-[10px] font-mono shadow-2xl space-y-2 max-w-[340px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[8.5px] font-bold uppercase tracking-wider text-cyan-300">
                    3D Hologram Buildings • GPU CustomShader
                  </div>
                  <div className="text-[9px] text-slate-300">
                    {hologramStatus === 'loading' && 'Loading real-world 3D tileset…'}
                    {hologramStatus === 'ready' && (hologramProviderLabel || 'Cesium OSM Buildings')}
                    {hologramStatus === 'error' && 'Access token required'}
                    {hologramStatus === 'idle' && 'Standby'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHologram(false)}
                  className="rounded border border-slate-700 bg-[#091529] px-1.5 py-0.5 text-[8.5px] text-slate-300 hover:border-cyan-400"
                >
                  OFF
                </button>
              </div>

              {hologramStatus === 'error' ? (
                <div className="space-y-1.5 text-[8.5px]">
                  <p className="text-amber-300 leading-snug">{hologramError}</p>
                  <div className="flex gap-1">
                    <input
                      type="password"
                      placeholder="Paste free Cesium Ion token (session only)"
                      value={hologramTokenInput}
                      onChange={(e) => {
                        hologramTokenRef.current = e.target.value;
                        setHologramTokenInput(e.target.value);
                      }}
                      className="flex-1 rounded bg-[#091529] border border-slate-700 px-1.5 py-1 text-[9px] text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setHologramRetrySeq((n) => n + 1)}
                      className="rounded bg-cyan-500 px-2 py-1 text-[9px] font-bold text-[#021120]"
                    >
                      LOAD
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <label className="flex items-center gap-2 text-[8.5px] text-slate-300">
                    <span className="shrink-0 text-slate-400">MORPH</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={hologramProgress}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        hologramAnimatingRef.current = false;
                        hologramProgressRef.current = v;
                        setHologramProgress(v);
                        if (hologramShaderRef.current) {
                          setHologramShaderState(hologramShaderRef.current, v, performance.now() / 1000);
                        }
                      }}
                      className="flex-1 accent-cyan-400 h-1.5 cursor-pointer"
                    />
                    <span className="w-9 text-right font-bold text-primary">
                      {Math.round(hologramProgress * 100)}%
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        hologramProgressRef.current = 0;
                        hologramAnimStartRef.current = performance.now();
                        hologramAnimatingRef.current = true;
                        setHologramProgress(0);
                      }}
                      className="flex-1 rounded bg-primary text-[#030A14] py-1 text-[9px] font-bold hover:opacity-90"
                      title={`Replay 0% → 100% GPU morph over ${HOLOGRAM_ANIM_DURATION_S}s`}
                    >
                      REPLAY ({HOLOGRAM_ANIM_DURATION_S}s)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const lat = targetLat ?? 13.0827;
                        const lon = targetLng ?? 80.2707;
                        flyToFixed(lat, lon, 1650, 2.0);
                      }}
                      className="rounded border border-cyan-400/50 bg-[#091529] px-2 py-1 text-[9px] font-bold text-cyan-200 hover:border-cyan-300"
                      title="Zoom straight down to city skyline level to watch 3D buildings assemble"
                    >
                      CITY VIEW
                    </button>
                  </div>
                  <div className="text-[8px] text-slate-400">
                    Scatter {HOLOGRAM_SCATTER_RADIUS}m • Rise {Math.abs(HOLOGRAM_VERTICAL_OFFSET)}m • GPU CustomShader (no PointPrimitiveCollection)
                  </div>
                </>
              )}
            </div>
          )}

          {/* Separate Panel 0: Top 7 Historical Megatsunamis (real coordinates + map-blended wave wall + FPV link) */}
          {showTsunamis && (() => {
            const ev = getMegatsunamiById(selectedTsunamiId);
            return (
              <div className="rounded-xl bg-[#040B18] border border-red-400/65 p-2.5 text-[10px] font-mono shadow-2xl space-y-2 max-w-[350px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[8.5px] font-bold uppercase tracking-wider text-red-300">
                      Top 7 Megatsunamis • Simulated Visualization
                    </div>
                    <div className="text-xs font-bold text-white leading-tight">
                      #{ev.rank} {ev.name} ({ev.year})
                    </div>
                    <div className="text-[8.5px] text-slate-400">{ev.region} • {ev.themeName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => flyToFixed(ev.lat, ev.lon, ev.cameraAltM, 1.8)}
                    className="rounded border border-slate-600 bg-[#091529] px-1.5 py-0.5 text-[8.5px] text-slate-200 hover:border-red-400 shrink-0"
                    title="Re-center camera on this megatsunami site"
                  >
                    FOCUS
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1 max-h-[145px] overflow-y-auto pr-0.5">
                  {MEGATSUNAMIS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedTsunamiId(m.id);
                        flyToFixed(m.lat, m.lon, m.cameraAltM, 2.0);
                      }}
                      className={cn(
                        'rounded-md border px-1.5 py-1 text-left transition-colors',
                        m.id === ev.id
                          ? 'bg-red-500/25 border-red-400 text-white'
                          : 'bg-[#091529] border-slate-700 text-slate-300 hover:border-red-400/50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1 text-[9px] font-bold">
                        <span className="truncate">#{m.rank} {m.name.split(' / ')[0]}</span>
                        <span style={{ color: m.accentHex }}>{Math.round(m.runUpM)}m</span>
                      </div>
                      <div className="text-[8px] text-slate-400 truncate">{m.year} • {m.region}</div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-center text-[8.5px]">
                  <div className="rounded bg-[#091529] py-1 px-1">
                    <div className="text-[7.5px] text-slate-400">RUN-UP HEIGHT</div>
                    <div className="font-bold text-primary">{ev.runUpLabel}</div>
                    <div className="text-[7.5px] text-slate-400">{ev.runUpFtLabel}</div>
                  </div>
                  <div className="rounded bg-[#091529] py-1 px-1">
                    <div className="text-[7.5px] text-slate-400">IMPACT / RECORD</div>
                    <div className="font-bold text-amber-300 leading-tight">{ev.fatalitiesNote}</div>
                  </div>
                </div>
                <p className="text-[8.5px] text-slate-300 leading-snug">{ev.trigger}</p>
                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                  <a
                    href={`/digital-twin.html?scenario=TSUNAMI&event=${ev.id}&view=fpv`}
                    className="flex-1 rounded-md bg-red-600 hover:bg-red-500 py-1.5 text-center text-[9.5px] font-bold text-white shadow-lg"
                    title="Launches First-Person 3D Megatsunami Bore experience (unlocked for testing)"
                  >
                    1ST-PERSON 3D VIEW
                  </a>
                  <button
                    type="button"
                    onClick={() => flyToFixed(20, -25, 16500000, 2.0)}
                    className="rounded-md border border-slate-700 bg-[#091529] px-2 py-1.5 text-[9px] text-slate-200 hover:border-primary"
                  >
                    GLOBE
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Separate Panel 1: WAVEGUARD Buoy Data Simulation (harbor crest lines + 3D Twin + OTP Tsunami) */}
          {showBuoySim && (() => {
            const bHs = buoyPreset === 'live' ? portLiveWave?.significant_wave_height_m ?? 0.62 : WAVE_PRESETS[buoyPreset].hs;
            const bTp = buoyPreset === 'live' ? Math.max(3, portLiveWave?.wave_period_s ?? 7.0) : WAVE_PRESETS[buoyPreset].tp;
            const bDir = buoyPreset === 'live' ? portLiveWave?.wave_direction_deg ?? 100 : WAVE_PRESETS[buoyPreset].dir;
            return (
              <div className="rounded-xl bg-[#040B18] border border-emerald-400/55 p-2.5 text-[10px] font-mono shadow-2xl space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-300">
                    BUOY SIM • {buoyPreset === 'live' ? 'LIVE DATA' : `SIM (${WAVE_PRESETS[buoyPreset].label})`}
                  </span>
                  <div className="flex items-center gap-1">
                    <a
                      href={`/digital-twin.html?scenario=${buoyPreset === 'extreme' ? 'EXTREME' : buoyPreset === 'surge' ? 'STORM' : buoyPreset === 'rough' ? 'ROUGH' : buoyPreset === 'moderate' ? 'MODERATE' : buoyPreset === 'calm' ? 'CALM' : 'NORMAL'}`}
                      className="rounded bg-amber-500/20 border border-amber-400/55 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-200 hover:bg-amber-500/35"
                      title="Open Gerstner 3D Ocean Buoy Digital Twin with this buoy scenario"
                    >
                      3D TWIN ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => setBuoyPlaying((v) => !v)}
                      className="rounded bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200"
                    >
                      {buoyPlaying ? 'PAUSE' : 'PLAY'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(['live', 'calm', 'moderate', 'rough', 'extreme', 'surge'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBuoyPreset(k)}
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[9px] font-bold border uppercase',
                        buoyPreset === k
                          ? k === 'extreme' || k === 'surge' ? 'bg-danger text-white border-danger' : 'bg-emerald-400 text-[#030A14] border-emerald-400'
                          : 'bg-[#091529] text-slate-300 border-slate-700 hover:border-emerald-400/50'
                      )}
                    >
                      {k === 'live' ? 'LIVE' : WAVE_PRESETS[k].label}
                    </button>
                  ))}
                  <a
                    href="/digital-twin.html?scenario=TSUNAMI&event=lituya_1958&view=fpv"
                    className="rounded px-1.5 py-0.5 text-[9px] font-bold border border-red-400/75 bg-red-950/90 text-red-200 hover:bg-red-900 uppercase"
                    title="Opens First-Person Tsunami Bore simulation in 3D Digital Twin (unlocked for testing)"
                  >
                    TSUNAMI
                  </a>
                </div>
                <div className="text-[8.5px] text-slate-400">
                  Harbor crest lines only: Hs <strong className="text-emerald-300">{bHs.toFixed(2)}m</strong> • Tp <strong className="text-sky-300">{bTp.toFixed(1)}s</strong> • Dir <strong className="text-teal-300">{Math.round(bDir)}°</strong>
                </div>
              </div>
            );
          })()}

          {/* Separate Panel 2: Global Realistic Ocean Modes (drives the ENTIRE world's ocean water) */}
          {showOceanModes && (() => {
            const wu = resolveWaterUniforms(
              oceanMode,
              layerMode,
              portLiveWave?.significant_wave_height_m,
              portLiveWave?.wave_period_s,
              waterIntensity
            );
            return (
              <div className="rounded-xl bg-[#040B18] border border-primary/55 p-2.5 text-[10px] font-mono shadow-2xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-primary">
                    OCEAN MODES • {oceanMode === 'live' ? 'LIVE' : `SIM (${WAVE_PRESETS[oceanMode].label})`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setOceanCycleActive((v) => !v)}
                      className={cn(
                        'rounded border px-1.5 py-0.5 text-[8.5px] font-bold',
                        oceanCycleActive
                          ? 'bg-teal-400 text-[#030A14] border-teal-300'
                          : 'bg-teal-500/15 border-teal-400/45 text-teal-200 hover:bg-teal-500/30'
                      )}
                      title="Auto-preview CALM → MOD → ROUGH → EXTREME → SURGE across the entire global ocean"
                    >
                      {oceanCycleActive ? 'STOP' : 'CYCLE'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOceanPlaying((v) => !v)}
                      className="rounded bg-primary/20 border border-primary/45 px-1.5 py-0.5 text-[9px] font-bold text-primary"
                    >
                      {oceanPlaying ? 'PAUSE' : 'PLAY'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGlobalWater((v) => !v)}
                      className={cn(
                        'rounded border px-1.5 py-0.5 text-[8.5px] font-bold',
                        showGlobalWater
                          ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                          : 'bg-[#091529] border-slate-700 text-slate-400'
                      )}
                    >
                      {showGlobalWater ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(['live', 'calm', 'moderate', 'rough', 'extreme', 'surge'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setOceanCycleActive(false);
                        setOceanMode(k);
                      }}
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[9px] font-bold border uppercase',
                        oceanMode === k
                          ? k === 'extreme' || k === 'surge' ? 'bg-danger text-white border-danger' : 'bg-primary text-[#030A14] border-primary'
                          : 'bg-[#091529] text-slate-300 border-slate-700 hover:border-primary/45'
                      )}
                    >
                      {k === 'live' ? 'LIVE' : WAVE_PRESETS[k].label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-[8.5px] text-slate-300">
                  <span className="shrink-0 text-slate-400">INTENSITY</span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={waterIntensity}
                    onChange={(e) => setWaterIntensity(Number(e.target.value))}
                    className="flex-1 accent-cyan-400 h-1.5 cursor-pointer"
                  />
                  <span className="w-8 text-right font-bold text-primary">{waterIntensity.toFixed(1)}×</span>
                </label>
                <div className="grid grid-cols-4 gap-1 text-center text-[8px]">
                  <div className="rounded bg-[#091529] py-0.5">
                    <div className="text-slate-400">AMP</div>
                    <div className="text-amber-300 font-bold">{wu.amplitude.toFixed(1)}</div>
                  </div>
                  <div className="rounded bg-[#091529] py-0.5">
                    <div className="text-slate-400">SPEED</div>
                    <div className="text-sky-300 font-bold">{(oceanPlaying ? wu.animationSpeed : 0).toFixed(3)}</div>
                  </div>
                  <div className="rounded bg-[#091529] py-0.5">
                    <div className="text-slate-400">SWELL</div>
                    <div className="text-teal-300 font-bold">{(wu.frequency / 1000).toFixed(1)}k</div>
                  </div>
                  <div className="rounded bg-[#091529] py-0.5">
                    <div className="text-slate-400">SPEC</div>
                    <div className="text-primary font-bold">{Math.round(wu.specularIntensity * 100)}%</div>
                  </div>
                </div>
                <div className="text-[8px] text-slate-400">
                  Global {layerMode.toUpperCase()}-matched water surface • Separate from WAVEGUARD Buoy & Ocean Data layers
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Bottom-left Telemetry Readout */}
      <div className="absolute bottom-7 left-3 z-20 rounded-lg bg-[#040B18]/95 border border-border px-2.5 py-1 text-[10px] font-mono text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5 pointer-events-none shadow-lg">
        <span>
          <strong className="text-primary">+ AIM</strong>{' '}
          {aimCoords ? `${aimCoords.lat.toFixed(5)}, ${aimCoords.lng.toFixed(5)}` : '—'}
        </span>
        <span><strong className="text-primary">TGT</strong> {targetLat?.toFixed(5)}, {targetLng?.toFixed(5)}</span>
        <span><strong className="text-primary">ALT</strong> {formatAltitude(camHud.alt)}</span>
        <span><strong className="text-teal-300">ERR</strong> ±{accuracyM.toFixed(1)} m</span>
        <span><strong className="text-sky-300">LAYERS</strong> {enabledLayerIds.length}</span>
        {showGlobalShips && (
          <span><strong className="text-[#00B8FF]">▣ SHIPS</strong> {visibleAisVessels.length}</span>
        )}
        <span className="text-amber-300/90">2F: ZOOM • 3F: ROTATE</span>
      </div>

      {loadState === 'loading' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#020611]/95">
          <Loader2 size={24} className="animate-spin" />
          <p className="text-xs font-mono font-semibold text-white">Initializing CesiumJS Earth...</p>
          <p className="text-[10px] font-mono text-slate-400">Loading Cesium v{CESIUM_VERSION} &amp; Esri World Imagery</p>
        </div>
      )}

      {loadState === 'error' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#020611]/95">
          <Globe size={28} />
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-bold text-white">CesiumJS 3D Earth Unavailable</p>
            <p className="text-xs text-slate-300">{errorMsg}</p>
          </div>
          {onFallbackTo2D && (
            <button type="button" onClick={onFallbackTo2D} className="rounded-xl bg-primary px-4 py-1.5 text-xs font-bold text-[#030A14] hover:bg-primary-hover">
              Switch to 2D Radar
            </button>
          )}
        </div>
      )}
    </div>
  );
};
