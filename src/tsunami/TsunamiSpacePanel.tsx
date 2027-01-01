/**
 * Independent WAVEGUARD 3D Tsunami Space Simulation Panel
 * Connects Okada (1985) fault source + 1:10m coastal bathymetry + Shallow-Water Equation
 * Web Worker + CesiumTsunamiSpaceRenderer onto the EXISTING Cesium.Viewer instance.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MARITIME_PORTS } from '../components/portsCatalog';
import { buildRegionalBathymetry, type RegionalBathymetryGrid } from './bathymetryAdapter';
import { CesiumTsunamiSpaceRenderer } from './CesiumTsunamiSpaceRenderer';
import {
  DEFAULT_VIZ_FLAGS,
  formatSimDuration,
  TSUNAMI_SPACE_PRESETS,
  type EarthquakeSourceParams,
  type TsunamiMetrics,
  type TsunamiPreset,
  type TsunamiVizFlags,
} from './tsunamiModels';
import { cn } from '../lib/utils';
import { FlatTsunamiIcon } from '../components/ui/FlatIcons';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface TsunamiSpacePanelProps {
  getCesium: () => any;
  getViewer: () => any;
  onClose: () => void;
  onToggleBathymetryLayer?: (enabled: boolean) => void;
}

const GRID_NX = 160;
const GRID_NY = 128;

export const TsunamiSpacePanel: React.FC<TsunamiSpacePanelProps> = ({
  getCesium,
  getViewer,
  onClose,
  onToggleBathymetryLayer,
}) => {
  const [presetId, setPresetId] = useState<string>(TSUNAMI_SPACE_PRESETS[0].id);
  const [source, setSource] = useState<EarthquakeSourceParams>({ ...TSUNAMI_SPACE_PRESETS[0].source });
  const [speedMult, setSpeedMult] = useState<number>(8);
  const [viz, setViz] = useState<TsunamiVizFlags>(DEFAULT_VIZ_FLAGS);
  const [metrics, setMetrics] = useState<TsunamiMetrics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showSourceForm, setShowSourceForm] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const rendererRef = useRef<CesiumTsunamiSpaceRenderer | null>(null);
  const bathyRef = useRef<RegionalBathymetryGrid | null>(null);
  const lastEtaRef = useRef<Float32Array | null>(null);
  const vizRef = useRef<TsunamiVizFlags>(DEFAULT_VIZ_FLAGS);
  const sourceRef = useRef<EarthquakeSourceParams>(source);

  const activePreset: TsunamiPreset =
    TSUNAMI_SPACE_PRESETS.find((p) => p.id === presetId) ?? TSUNAMI_SPACE_PRESETS[0];

  useEffect(() => {
    vizRef.current = viz;
    if (bathyRef.current && lastEtaRef.current && rendererRef.current) {
      rendererRef.current.updateWaveField(
        bathyRef.current.bounds,
        bathyRef.current.nx,
        bathyRef.current.ny,
        lastEtaRef.current,
        bathyRef.current.landMask,
        viz
      );
      if (metrics) {
        rendererRef.current.updateVectors(sourceRef.current, metrics.ports, viz);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viz]);

  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const initSimulation = useCallback(
    async (preset: TsunamiPreset, src: EarthquakeSourceParams, autoFly = false) => {
      const worker = workerRef.current;
      if (!worker) return;
      setLoading(true);
      setErrorMsg('');
      try {
        const bathy = await buildRegionalBathymetry(preset.domain, GRID_NX, GRID_NY);
        bathyRef.current = bathy;

        // Transfer copies to the worker while keeping local `landMask` for rendering
        const landCopy = new Uint8Array(bathy.landMask);
        const depthCopy = new Float32Array(bathy.depthM);
        worker.postMessage(
          {
            type: 'init',
            nx: bathy.nx,
            ny: bathy.ny,
            bounds: bathy.bounds,
            landMask: landCopy,
            depthM: depthCopy,
            maxDepthM: bathy.maxDepthM,
            bathymetrySource: bathy.sourceLabel,
            source: src,
            ports: MARITIME_PORTS.map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              lat: p.lat,
              lon: p.lon,
            })),
          },
          [landCopy.buffer, depthCopy.buffer]
        );
        if (autoFly && rendererRef.current) {
          rendererRef.current.flyToView('space', src, undefined, preset.domain);
        }
        setLoading(false);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    },
    []
  );

  // Lifecycle: create single Web Worker + CesiumTsunamiSpaceRenderer bound to existing Viewer
  useEffect(() => {
    const Cesium = getCesium();
    const viewer = getViewer();
    if (!Cesium || !viewer || viewer.isDestroyed()) return;

    const renderer = new CesiumTsunamiSpaceRenderer(Cesium, viewer);
    rendererRef.current = renderer;

    const worker = new Worker(new URL('./tsunamiWorker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent<{ type: 'frame'; eta: Float32Array; metrics: TsunamiMetrics }>) => {
      if (ev.data?.type !== 'frame') return;
      lastEtaRef.current = ev.data.eta;
      setMetrics(ev.data.metrics);
      const b = bathyRef.current;
      if (b && rendererRef.current) {
        rendererRef.current.updateWaveField(b.bounds, b.nx, b.ny, ev.data.eta, b.landMask, vizRef.current);
        rendererRef.current.updateVectors(sourceRef.current, ev.data.metrics.ports, vizRef.current);
      }
    };

    const initialPreset = TSUNAMI_SPACE_PRESETS[0];
    void initSimulation(initialPreset, initialPreset.source, true);

    return () => {
      worker.postMessage({ type: 'dispose' });
      worker.terminate();
      workerRef.current = null;
      renderer.dispose();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPreset = (p: TsunamiPreset) => {
    setPresetId(p.id);
    setSource({ ...p.source });
    sourceRef.current = { ...p.source };
    void initSimulation(p, p.source, true);
  };

  const handleStart = () => {
    workerRef.current?.postMessage({ type: 'start', speedMultiplier: speedMult });
  };
  const handlePause = () => {
    workerRef.current?.postMessage({ type: 'pause', speedMultiplier: speedMult });
  };
  const handleReset = () => {
    void initSimulation(activePreset, source, false);
  };
  const handleApplySource = () => {
    void initSimulation(activePreset, source, false);
    setShowSourceForm(false);
  };

  const fly = (mode: 'space' | 'regional' | 'ocean' | 'source' | 'follow') => {
    rendererRef.current?.flyToView(
      mode,
      source,
      metrics ? { lat: metrics.frontLat, lon: metrics.frontLon } : undefined,
      activePreset.domain
    );
  };

  const toggleBathymetry = () => {
    setViz((prev) => {
      const next = !prev.bathymetryHint;
      onToggleBathymetryLayer?.(next);
      return { ...prev, bathymetryHint: next };
    });
  };

  return (
    <div className="pointer-events-auto absolute top-14 left-2.5 sm:left-auto right-2.5 sm:right-3 z-30 w-auto sm:w-[332px] max-h-[56%] sm:max-h-[calc(100%-78px)] flex flex-col rounded-xl bg-[#040B18] border border-red-400/65 shadow-2xl text-[10px] font-mono overflow-hidden">
      {/* Header */}
      <div className="p-2.5 bg-[#0A0814] border-b border-red-500/35 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <FlatTsunamiIcon size={18} />
          <div>
            <div className="text-[9px] font-bold tracking-wider uppercase text-red-300">
              Tsunami Space Sim • 2D SWE + Okada
            </div>
            <div className="text-[8.5px] text-slate-400">
              {activePreset.provenance} • SIMULATED OUTPUT
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-slate-700 bg-[#091529] px-1.5 py-0.5 text-[8.5px] text-slate-300 hover:border-red-400"
        >
          CLOSE
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
        {errorMsg && (
          <div className="rounded bg-red-950/90 border border-red-500/60 p-1.5 text-[9px] text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Earthquake Scenario Presets */}
        <div className="space-y-1">
          <div className="text-[8.5px] uppercase text-slate-400 font-bold">Earthquake Source Preset</div>
          <div className="grid grid-cols-2 gap-1">
            {TSUNAMI_SPACE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className={cn(
                  'rounded border px-1.5 py-1 text-left transition-colors',
                  presetId === p.id
                    ? 'bg-red-500/25 border-red-400 text-white'
                    : 'bg-[#091529] border-slate-700 text-slate-300 hover:border-red-400/50'
                )}
              >
                <div className="text-[9px] font-bold truncate">{p.shortLabel}</div>
                <div className="text-[7.5px] text-slate-400 truncate">{p.region}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Simulation Playback Controls */}
        <div className="space-y-1.5 pt-1.5 border-t border-slate-800">
          <div className="flex items-center gap-1.5">
            {metrics?.running ? (
              <button
                type="button"
                onClick={handlePause}
                className="flex-1 rounded bg-amber-500 hover:bg-amber-400 py-1.5 text-[9.5px] font-bold text-[#030A14]"
              >
                PAUSE
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handleStart}
                className="flex-1 rounded bg-red-600 hover:bg-red-500 disabled:opacity-50 py-1.5 text-[9.5px] font-bold text-white"
              >
                {loading ? 'INIT GRID…' : metrics && metrics.simTimeS > 0 && !metrics.completed ? 'RESUME' : 'START SIM'}
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="rounded border border-slate-700 bg-[#091529] px-2.5 py-1.5 text-[9.5px] font-bold text-slate-200 hover:border-cyan-400"
            >
              RESET
            </button>
            <button
              type="button"
              onClick={() => setShowSourceForm((v) => !v)}
              className="rounded border border-cyan-400/45 bg-[#091529] px-2 py-1.5 text-[8.5px] font-bold text-cyan-200 hover:border-cyan-300"
            >
              {showSourceForm ? 'HIDE' : 'FAULT'}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[8.5px] text-slate-300">
            <span className="shrink-0 text-slate-400">SPEED</span>
            <input
              type="range"
              min={1}
              max={24}
              step={1}
              value={speedMult}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSpeedMult(v);
                if (metrics?.running) {
                  workerRef.current?.postMessage({ type: 'start', speedMultiplier: v });
                }
              }}
              className="flex-1 accent-red-500 h-1.5 cursor-pointer"
            />
            <span className="w-8 text-right font-bold text-red-300">{speedMult}×</span>
          </label>
        </div>

        {/* Configurable Okada Fault Source Parameters */}
        {showSourceForm && (
          <div className="rounded-lg bg-[#071122] border border-cyan-400/35 p-2 space-y-1.5 text-[8.5px]">
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ['lat', 'Lat (°)', -80, 80, 0.1],
                ['lon', 'Lon (°)', -180, 180, 0.1],
                ['depthKm', 'Depth (km)', 5, 100, 1],
                ['faultLengthKm', 'Length (km)', 30, 1500, 10],
                ['faultWidthKm', 'Width (km)', 15, 300, 5],
                ['slipM', 'Slip (m)', 0.5, 40, 0.5],
                ['strikeDeg', 'Strike (°)', 0, 360, 1],
                ['dipDeg', 'Dip (°)', 5, 85, 1],
              ] as const).map(([key, label, min, max, step]) => (
                <label key={key} className="flex flex-col gap-0.5 text-slate-300">
                  <span className="text-[7.5px] text-slate-400">{label}</span>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    value={source[key]}
                    onChange={(e) => setSource((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                    className="rounded bg-[#030914] border border-slate-700 px-1.5 py-0.5 text-[9px] text-white focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleApplySource}
              className="w-full rounded bg-primary py-1 text-[9px] font-bold text-[#030A14]"
            >
              APPLY FAULT &amp; RE-RUN OKADA
            </button>
          </div>
        )}

        {/* Space-to-Ocean Camera Shortcuts */}
        <div className="space-y-1 pt-1.5 border-t border-slate-800">
          <div className="text-[8.5px] uppercase text-slate-400 font-bold">Space-to-Ocean Camera</div>
          <div className="grid grid-cols-3 gap-1">
            {([
              ['space', 'SPACE'],
              ['regional', 'REGIONAL'],
              ['source', 'SOURCE'],
              ['follow', 'FOLLOW'],
              ['ocean', 'OCEAN'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => fly(mode)}
                className="rounded border border-slate-700 bg-[#091529] py-1 text-[8.5px] font-bold text-cyan-200 hover:border-cyan-400"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => fly('space')}
              className="rounded border border-slate-700 bg-[#091529] py-1 text-[8.5px] font-bold text-amber-200 hover:border-amber-400"
            >
              RESET
            </button>
          </div>
        </div>

        {/* Visualization Layer Toggles */}
        <div className="space-y-1 pt-1.5 border-t border-slate-800">
          <div className="text-[8.5px] uppercase text-slate-400 font-bold">Visualization Layers</div>
          <div className="flex flex-wrap gap-1">
            {([
              ['amplitudeField', 'AMPLITUDE'],
              ['wavefront', 'WAVEFRONT'],
              ['epicentreFault', 'FAULT'],
              ['affectedPorts', 'PORT ETA'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setViz((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={cn(
                  'rounded border px-1.5 py-0.5 text-[8.5px] font-bold',
                  viz[key]
                    ? 'bg-primary/25 border-primary text-cyan-100'
                    : 'bg-[#091529] border-slate-700 text-slate-400'
                )}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleBathymetry}
              className={cn(
                'rounded border px-1.5 py-0.5 text-[8.5px] font-bold',
                viz.bathymetryHint
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#091529] border-slate-700 text-slate-400'
              )}
            >
              GEBCO DEPTH
            </button>
          </div>
          {/* Scientific Amplitude Legend */}
          <div className="pt-1 space-y-0.5">
            <div
              className="h-2 rounded-full border border-slate-700"
              style={{
                background: 'linear-gradient(90deg, #00E5FF 0%, #2DD4BF 28%, #FBBF24 55%, #F97316 78%, #F43F5E 100%)',
              }}
            />
            <div className="flex justify-between text-[7.5px] text-slate-400">
              <span>0.05m Low</span>
              <span>0.5m</span>
              <span>1.5m</span>
              <span>3m+ Extreme</span>
            </div>
          </div>
        </div>

        {/* Live Numerical Solver Metrics (Zero Random Numbers) */}
        {metrics && (
          <div className="space-y-1.5 pt-1.5 border-t border-slate-800">
            <div className="flex items-center justify-between text-[8.5px]">
              <span className="uppercase text-slate-400 font-bold">Live SWE Telemetry</span>
              <span className="text-primary font-bold">
                T+{formatSimDuration(metrics.simTimeS)} / {formatSimDuration(metrics.durationS)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 text-center text-[8px]">
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">DERIVED Mw</div>
                <div className="text-red-300 font-bold">{metrics.derivedMw.toFixed(2)}</div>
              </div>
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">MAX |η|</div>
                <div className="text-amber-300 font-bold">{metrics.maxAmpM.toFixed(2)} m</div>
              </div>
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">WAVE SPD</div>
                <div className="text-cyan-300 font-bold">{Math.round(metrics.maxSpeedKmh)} km/h</div>
              </div>
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">DIST</div>
                <div className="text-teal-300 font-bold">{Math.round(metrics.propagationDistKm)} km</div>
              </div>
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">CFL dt</div>
                <div className="text-slate-200 font-bold">{metrics.cflDtS.toFixed(1)} s</div>
              </div>
              <div className="rounded bg-[#091529] py-1">
                <div className="text-slate-400">MAX DEPTH</div>
                <div className="text-sky-300 font-bold">{Math.round(metrics.maxDepthM)} m</div>
              </div>
            </div>

            {/* Real-Time Port ETA Table */}
            {metrics.ports.length > 0 && (
              <div className="space-y-1">
                <div className="text-[8px] uppercase text-slate-400 font-bold">
                  Affected Ports • Model ETA ({metrics.ports.length})
                </div>
                <div className="max-h-[120px] overflow-y-auto space-y-0.5 pr-0.5">
                  {metrics.ports.slice(0, 10).map((p) => (
                    <div
                      key={p.portId}
                      className="flex items-center justify-between rounded bg-[#091529] px-1.5 py-0.5 text-[8px]"
                    >
                      <span className="text-slate-200 font-semibold truncate max-w-[115px]">
                        {p.code} • {p.name.split(' ')[0]}
                      </span>
                      <span className="text-slate-400">{Math.round(p.distanceKm)}km</span>
                      <span className={p.arrivalTimeS !== null ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                        {p.arrivalTimeS !== null ? `${formatSimDuration(p.arrivalTimeS)} (${p.peakAmpM.toFixed(2)}m)` : 'pending'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[7.5px] text-slate-400 leading-snug">
              {metrics.bathymetrySource}. Reduced-resolution ({metrics.gridNx}×{metrics.gridNy}) linear SWE — illustrative only, not an operational tsunami warning.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
