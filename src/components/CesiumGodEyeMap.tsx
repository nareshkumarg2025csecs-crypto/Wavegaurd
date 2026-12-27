import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Globe,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Orbit,
  Plus,
  RotateCcw,
  Target,
} from 'lucide-react';
import type { DeviceLocationRecord } from '../pages/LocationPage';
import { cn } from '../lib/utils';

const CESIUM_VERSION = '1.124';
const CESIUM_BASE_URL = `https://cesium.com/downloads/cesiumjs/releases/${CESIUM_VERSION}/Build/Cesium/`;
const CESIUM_JS_URL = `${CESIUM_BASE_URL}Cesium.js`;
const CESIUM_CSS_URL = `${CESIUM_BASE_URL}Widgets/widgets.css`;

export interface GlobalDevicePin {
  device_id: string;
  name: string;
  status: string;
  location: DeviceLocationRecord | null;
}

type LayerMode = 'satellite' | 'dark' | 'streets';
type CameraMode = 'tactical' | 'top' | 'global';

interface CesiumGodEyeMapProps {
  deviceId: string;
  latestLoc: DeviceLocationRecord;
  history: DeviceLocationRecord[];
  allDevices?: GlobalDevicePin[];
  viewMode?: '3d' | '2d';
  onViewModeChange?: (mode: '3d' | '2d') => void;
  onFallbackTo2D?: () => void;
  isStale?: boolean;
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
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.Cesium) {
    return Promise.resolve(window.Cesium);
  }
  if (cesiumLoadPromise) {
    return cesiumLoadPromise;
  }

  window.CESIUM_BASE_URL = CESIUM_BASE_URL;

  cesiumLoadPromise = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[data-cesium-css="${CESIUM_VERSION}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CESIUM_CSS_URL;
      link.setAttribute('data-cesium-css', CESIUM_VERSION);
      document.head.appendChild(link);
    }

    const existing = document.querySelector(`script[data-cesium-js="${CESIUM_VERSION}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (window.Cesium) {
        resolve(window.Cesium);
        return;
      }
      existing.addEventListener('load', () => {
        if (window.Cesium) resolve(window.Cesium);
        else reject(new Error('Cesium global missing after script load.'));
      });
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
      if (window.Cesium) {
        resolve(window.Cesium);
      } else {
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
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters >= 100000 ? 0 : 2)} km`;
  return `${meters.toFixed(0)} m`;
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
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const cesiumRef = useRef<any>(null);
  const imageryLayerRef = useRef<any>(null);
  const orbitActiveRef = useRef(false);
  const orbitListenerRef = useRef<(() => void) | null>(null);
  const lastCoordKeyRef = useRef<string>('');

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [layerMode, setLayerMode] = useState<LayerMode>('satellite');
  const [orbiting, setOrbiting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [camHud, setCamHud] = useState<{ alt: number; lat: number; lng: number }>({
    alt: 0,
    lat: latestLoc.latitude ?? 0,
    lng: latestLoc.longitude ?? 0,
  });

  const targetLat = latestLoc.latitude;
  const targetLng = latestLoc.longitude;
  const accuracyM = Math.max(10, latestLoc.accuracy_m ?? 15);
  const viewModeRef = useRef<'3d' | '2d'>(viewMode);
  viewModeRef.current = viewMode;

  const stopOrbit = useCallback(() => {
    orbitActiveRef.current = false;
    setOrbiting(false);
    const viewer = viewerRef.current;
    if (viewer && orbitListenerRef.current) {
      viewer.scene.preRender.removeEventListener(orbitListenerRef.current);
      orbitListenerRef.current = null;
    }
    if (viewer && cesiumRef.current) {
      viewer.camera.lookAtTransform(cesiumRef.current.Matrix4.IDENTITY);
    }
  }, []);

  const flyToMode = useCallback(
    (mode: CameraMode, duration = 1.6) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || targetLat === null || targetLng === null) return;
      stopOrbit();

      const target = Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 0);
      const baseRange = Math.max(420, accuracyM * 24);
      const is2D = viewModeRef.current === '2d' || viewer.scene.mode === Cesium.SceneMode.SCENE2D;

      if (mode === 'global') {
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 4800000),
          orientation: {
            heading: 0,
            pitch: Cesium.Math.toRadians(-90),
            roll: 0,
          },
          duration,
        });
        return;
      }

      if (mode === 'top' || is2D) {
        viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(target, 1), {
          offset: new Cesium.HeadingPitchRange(
            Cesium.Math.toRadians(0),
            Cesium.Math.toRadians(-90),
            baseRange * 1.15
          ),
          duration,
        });
        return;
      }

      // Tactical angled 3D view
      viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(target, 1), {
        offset: new Cesium.HeadingPitchRange(
          Cesium.Math.toRadians(22),
          Cesium.Math.toRadians(-42),
          baseRange
        ),
        duration,
      });
    },
    [accuracyM, stopOrbit, targetLat, targetLng]
  );

  const toggleOrbit = useCallback(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || targetLat === null || targetLng === null) return;

    if (viewModeRef.current === '2d' || viewer.scene.mode === Cesium.SceneMode.SCENE2D) {
      onViewModeChange?.('3d');
      return;
    }

    if (orbitActiveRef.current) {
      stopOrbit();
      return;
    }

    orbitActiveRef.current = true;
    setOrbiting(true);
    const center = Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 0);
    let heading = viewer.camera.heading;
    const pitch = Cesium.Math.toRadians(-38);
    const range = Math.max(400, accuracyM * 22);
    let lastTs = performance.now();

    const onPreRender = () => {
      if (!orbitActiveRef.current || !viewerRef.current) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      heading += dt * 0.22;
      viewer.camera.lookAt(center, new Cesium.HeadingPitchRange(heading, pitch, range));
    };

    orbitListenerRef.current = onPreRender;
    viewer.scene.preRender.addEventListener(onPreRender);
  }, [accuracyM, onViewModeChange, stopOrbit, targetLat, targetLng]);

  // Initialize CesiumJS Viewer once
  useEffect(() => {
    let cancelled = false;
    let viewerInstance: any = null;
    let moveEndUnsub: (() => void) | null = null;

    const init = async () => {
      setLoadState('loading');
      setErrorMsg('');
      try {
        const Cesium = await loadCesium();
        if (cancelled || !containerRef.current) return;
        cesiumRef.current = Cesium;

        // Disable default Ion token requirement (we supply free Esri/CARTO/OSM imagery directly)
        const ionToken = (import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim();
        if (ionToken) {
          Cesium.Ion.defaultAccessToken = ionToken;
        }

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
          contextOptions: {
            webgl: { alpha: false, antialias: true },
          },
        });

        viewerInstance = viewer;
        viewerRef.current = viewer;

        // Ocean-abyss space atmosphere matching WAVEGUARD palette
        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#020611');
        viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#051226');
        viewer.scene.globe.enableLighting = false;
        viewer.scene.globe.showGroundAtmosphere = true;
        viewer.scene.screenSpaceCameraController.minimumZoomDistance = 40;
        viewer.scene.screenSpaceCameraController.maximumZoomDistance = 24000000;

        // Initial imagery layer (Esri World Imagery satellite)
        const layer = viewer.imageryLayers.addImageryProvider(createImageryProvider(Cesium, 'satellite'));
        imageryLayerRef.current = layer;

        // Stop auto-orbit cleanly if user grabs or scrolls the globe
        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction(() => {
          if (orbitActiveRef.current) stopOrbit();
        }, Cesium.ScreenSpaceEventType.LEFT_DOWN);
        handler.setInputAction(() => {
          if (orbitActiveRef.current) stopOrbit();
        }, Cesium.ScreenSpaceEventType.WHEEL);

        // Also allow clicking another MySQL ESP32 marker on the globe to inspect/focus it
        handler.setInputAction((movement: any) => {
          const picked = viewer.scene.pick(movement.position);
          if (picked && picked.id && picked.id.position) {
            const pPos = picked.id.position.getValue(Cesium.JulianDate.now());
            if (pPos) {
              if (orbitActiveRef.current) stopOrbit();
              viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(pPos, 1), {
                offset: new Cesium.HeadingPitchRange(
                  Cesium.Math.toRadians(20),
                  Cesium.Math.toRadians(-42),
                  420
                ),
                duration: 1.4,
              });
            }
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        let lastHudUpdate = 0;
        const updateHud = () => {
          if (!viewerRef.current) return;
          const now = performance.now();
          if (now - lastHudUpdate < 100) return;
          lastHudUpdate = now;
          const carto = viewer.camera.positionCartographic;
          if (!carto) return;
          setCamHud({
            alt: carto.height,
            lat: Cesium.Math.toDegrees(carto.latitude),
            lng: Cesium.Math.toDegrees(carto.longitude),
          });
        };
        viewer.camera.changed.addEventListener(updateHud);
        moveEndUnsub = () => {
          viewer.camera.changed.removeEventListener(updateHud);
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

    init();

    return () => {
      cancelled = true;
      orbitActiveRef.current = false;
      if (moveEndUnsub) moveEndUnsub();
      if (viewerInstance && !viewerInstance.isDestroyed()) {
        viewerInstance.destroy();
      }
      viewerRef.current = null;
      imageryLayerRef.current = null;
      lastCoordKeyRef.current = '';
    };
  }, [stopOrbit]);

  // Swap imagery layer when user toggles SAT / DARK / MAP
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || loadState !== 'ready') return;
    if (imageryLayerRef.current) {
      viewer.imageryLayers.remove(imageryLayerRef.current, true);
    }
    imageryLayerRef.current = viewer.imageryLayers.addImageryProvider(
      createImageryProvider(Cesium, layerMode),
      0
    );
  }, [layerMode, loadState]);

  // Populate ESP32 beacon, pulsing accuracy ellipse, vertical beam, history trail, and other MySQL pins
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || loadState !== 'ready' || targetLat === null || targetLng === null) return;

    viewer.entities.removeAll();

    const startTime = performance.now();
    const pos = Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 0);
    const beamTopHeight = Math.max(120, Math.min(2500, accuracyM * 8));

    // Pulsing uncertainty ellipse sized strictly to actual backend accuracy_m
    viewer.entities.add({
      id: `waveguard-acc-${deviceId}`,
      position: pos,
      ellipse: {
        semiMinorAxis: new Cesium.CallbackProperty(() => {
          const pulse = 1 + 0.08 * Math.sin(((performance.now() - startTime) / 1000) * 3.0);
          return accuracyM * pulse;
        }, false),
        semiMajorAxis: new Cesium.CallbackProperty(() => {
          const pulse = 1 + 0.08 * Math.sin(((performance.now() - startTime) / 1000) * 3.0);
          return accuracyM * pulse;
        }, false),
        material: Cesium.Color.fromCssColorString('#00E5FF').withAlpha(0.18),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#00E5FF').withAlpha(0.9),
        outlineWidth: 2,
        height: 1,
      },
    });

    // Outer tactical scan ring (2x radius, subtle dashed look via low alpha)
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

    // Vertical telemetry beam (3D mode) so target stands out from orbit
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

    // Primary ESP32 beacon marker + crisp label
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
        backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.86),
        backgroundPadding: new Cesium.Cartesian2(8, 5),
        pixelOffset: new Cesium.Cartesian2(0, -34),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    // History polyline trail only when multiple valid observations exist
    const validTrail = history
      .filter((h) => h.latitude !== null && h.longitude !== null)
      .slice()
      .reverse();
    if (validTrail.length >= 2) {
      const flat: number[] = [];
      for (const pt of validTrail) {
        flat.push(pt.longitude as number, pt.latitude as number, 3);
      }
      viewer.entities.add({
        id: `waveguard-trail-${deviceId}`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
          width: 3,
          material: Cesium.Color.fromCssColorString('#2DD4BF').withAlpha(0.88),
        },
      });
    }

    // Plot other registered ESP32 devices from MySQL (excluding selected device)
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
          backgroundColor: Cesium.Color.fromCssColorString('#030812').withAlpha(0.78),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }

    // Fly smoothly into view when coordinates first load or change
    const coordKey = `${deviceId}:${targetLat.toFixed(6)}:${targetLng.toFixed(6)}:${accuracyM.toFixed(1)}`;
    if (lastCoordKeyRef.current !== coordKey) {
      const isInitial = lastCoordKeyRef.current === '';
      lastCoordKeyRef.current = coordKey;
      // On initial mount start from high altitude and swoop in smoothly
      if (isInitial && viewMode === '3d') {
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(targetLng, targetLat, 350000),
          orientation: {
            heading: 0,
            pitch: Cesium.Math.toRadians(-75),
            roll: 0,
          },
        });
        window.setTimeout(() => flyToMode('tactical', 2.0), 120);
      } else {
        flyToMode(viewMode === '2d' ? 'top' : 'tactical', 1.2);
      }
    }
  }, [accuracyM, allDevices, deviceId, flyToMode, history, latestLoc.source, loadState, targetLat, targetLng, viewMode]);

  // Morph smoothly between 3D Cesium Earth and 2D flat Cesium Earth map (same imagery & pins!)
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || loadState !== 'ready') return;

    const beam = viewer.entities.getById(`waveguard-beam-${deviceId}`);
    if (beam) beam.show = viewMode === '3d';

    const desiredSceneMode = viewMode === '2d' ? Cesium.SceneMode.SCENE2D : Cesium.SceneMode.SCENE3D;
    if (viewer.scene.mode === desiredSceneMode) return;

    stopOrbit();
    let handled = false;
    const onComplete = () => {
      if (handled) return;
      handled = true;
      viewer.scene.morphComplete.removeEventListener(onComplete);
      flyToMode(viewMode === '2d' ? 'top' : 'tactical', 0.9);
    };
    viewer.scene.morphComplete.addEventListener(onComplete);

    if (viewMode === '2d') {
      viewer.scene.morphTo2D(0.55);
    } else {
      viewer.scene.morphTo3D(0.55);
    }

    return () => {
      viewer.scene.morphComplete.removeEventListener(onComplete);
    };
  }, [deviceId, flyToMode, loadState, stopOrbit, viewMode]);

  // Handle native Fullscreen API changes + force Cesium canvas resize
  useEffect(() => {
    const onFsChange = () => {
      setFullscreen(document.fullscreenElement === wrapperRef.current);
      window.setTimeout(() => viewerRef.current?.resize(), 80);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Fallback: resize check only
      setFullscreen((v) => !v);
    }
    window.setTimeout(() => viewerRef.current?.resize(), 90);
  }, []);

  const handleZoom = (direction: 'in' | 'out') => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (orbitActiveRef.current) stopOrbit();
    const height = Math.max(40, viewer.camera.positionCartographic?.height ?? 500);
    const amount = height * 0.42;
    if (direction === 'in') {
      viewer.camera.zoomIn(Math.min(amount, height - 35));
    } else {
      viewer.camera.zoomOut(amount);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'relative rounded-xl border border-primary/30 bg-[#020611] overflow-hidden select-none',
        fullscreen ? 'w-screen h-screen rounded-none border-none' : 'h-[540px] sm:h-[620px]'
      )}
    >
      {/* CesiumJS Mount */}
      <div ref={containerRef} className="w-full h-full cesium-waveguard-host" />

      {/* Subtle Vignette + Center Reticle */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_60px_rgba(2,6,17,0.68)]" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
        <div className="w-12 h-12 border border-primary/60 rounded-full relative">
          <div className="absolute top-1/2 -left-3 w-2.5 h-[1px] bg-primary" />
          <div className="absolute top-1/2 -right-3 w-2.5 h-[1px] bg-primary" />
          <div className="absolute -top-3 left-1/2 h-2.5 w-[1px] bg-primary" />
          <div className="absolute -bottom-3 left-1/2 h-2.5 w-[1px] bg-primary" />
        </div>
      </div>

      {/* Top-left Feed Status & Imagery Switcher */}
      <div className="absolute top-3 left-3 z-20 flex flex-col items-start gap-1.5 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-primary/40 px-2.5 py-1 text-[10px] font-mono font-bold text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            {viewMode === '2d' ? '2D • CESIUM' : '3D • CESIUM'}
          </span>
          <div className="inline-flex rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border p-0.5 text-[10px] font-mono">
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
                  layerMode === key
                    ? 'bg-primary text-[#030A14]'
                    : 'text-slate-300 hover:text-white'
                )}
                title={`Switch to ${label} imagery`}
              >
                {key === 'satellite' && <Layers size={10} />}
                {label}
              </button>
            ))}
          </div>
        </div>
        {isStale && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-warning/45 px-2.5 py-1 text-[10px] font-semibold text-warning">
            Last known estimate (stale)
          </span>
        )}
      </div>

      {/* Top-right Camera Presets */}
      <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1 pointer-events-auto">
        {viewMode === '3d' && (
          <button
            type="button"
            onClick={() => flyToMode('tactical')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white"
            title="Angled tactical view"
          >
            <Target size={11} className="text-primary" />
            TACTICAL
          </button>
        )}
        <button
          type="button"
          onClick={() => flyToMode('top')}
          className="inline-flex items-center gap-1 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white"
          title="Vertical top-down satellite view"
        >
          <Compass size={11} className="text-primary" />
          TOP
        </button>
        <button
          type="button"
          onClick={() => flyToMode('global')}
          className="inline-flex items-center gap-1 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 px-2 py-1 text-[10px] font-mono font-bold text-white"
          title="Global Earth view"
        >
          <Globe size={11} className="text-primary" />
          EARTH
        </button>
        {viewMode === '3d' && (
          <button
            type="button"
            onClick={toggleOrbit}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg backdrop-blur-md border px-2 py-1 text-[10px] font-mono font-bold transition-colors',
              orbiting
                ? 'bg-primary text-[#030A14] border-primary'
                : 'bg-[#030812]/88 text-white border-border hover:border-primary/50'
            )}
            title="Toggle 360° cinematic orbit"
          >
            <Orbit size={11} />
            {orbiting ? 'ORBIT ON' : 'ORBIT'}
          </button>
        )}
        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center justify-center rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 p-1.5 text-white"
          title={fullscreen ? 'Exit fullscreen (ESC)' : 'Expand fullscreen'}
        >
          {fullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
      </div>

      {/* Right-edge Compact Zoom Controls */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1 pointer-events-auto">
        <button
          type="button"
          onClick={() => handleZoom('in')}
          className="h-7 w-7 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 text-primary flex items-center justify-center font-bold"
          title="Zoom in"
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          onClick={() => handleZoom('out')}
          className="h-7 w-7 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 text-primary flex items-center justify-center font-bold"
          title="Zoom out"
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          onClick={() => flyToMode('tactical')}
          className="h-7 w-7 rounded-lg bg-[#030812]/88 backdrop-blur-md border border-border hover:border-primary/50 text-slate-300 hover:text-white flex items-center justify-center"
          title="Re-center on ESP32"
        >
          <RotateCcw size={12} />
        </button>
      </div>

      {/* Bottom-left Telemetry Readout */}
      <div className="absolute bottom-7 left-3 z-20 rounded-lg bg-[#030812]/85 backdrop-blur-md border border-border px-2.5 py-1 text-[10px] font-mono text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5 pointer-events-none">
        <span>
          <strong className="text-primary">TGT</strong> {targetLat?.toFixed(6)}, {targetLng?.toFixed(6)}
        </span>
        <span>
          <strong className="text-primary">CAM ALT</strong> {formatAltitude(camHud.alt)}
        </span>
        <span>
          <strong className="text-teal-300">ERR</strong> ±{accuracyM.toFixed(1)} m
        </span>
      </div>

      {/* Loading Overlay */}
      {loadState === 'loading' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#020611]/95">
          <Loader2 size={24} className="text-primary animate-spin" />
          <p className="text-xs font-mono font-semibold text-white">
            Initializing CesiumJS 3D Earth...
          </p>
          <p className="text-[10px] font-mono text-slate-400">
            Loading Cesium v{CESIUM_VERSION} &amp; Esri World Imagery
          </p>
        </div>
      )}

      {/* Offline / Error Fallback */}
      {loadState === 'error' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#020611]/96">
          <Globe size={28} className="text-warning" />
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-bold text-white">CesiumJS 3D Earth Unavailable</p>
            <p className="text-xs text-slate-300">{errorMsg}</p>
          </div>
          {onFallbackTo2D && (
            <button
              type="button"
              onClick={onFallbackTo2D}
              className="rounded-xl bg-primary px-4 py-1.5 text-xs font-bold text-[#030A14] hover:bg-primary-hover"
            >
              Switch to 2D Radar
            </button>
          )}
        </div>
      )}
    </div>
  );
};
