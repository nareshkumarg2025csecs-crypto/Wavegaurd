import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Compass,
  Database,
  Droplets,
  ExternalLink,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Thermometer,
  Waves,
  Wind,
} from '../components/ui/FlatIcons';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../components/ui/Card';
import { CesiumGodEyeMap, type GlobalDevicePin } from '../components/CesiumGodEyeMap';
import { MultiPortComparison } from '../components/MultiPortComparison';
import { OCEAN_ELEMENTS } from '../components/oceanElementsCatalog';
import type { MaritimePort } from '../components/portsCatalog';
import { cn } from '../lib/utils';
import type { DeviceLocationRecord } from './LocationPage';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8008';

interface WaveSample {
  timestamp: string;
  significant_wave_height_m: number | null;
  wave_direction_deg: number | null;
  wave_period_s: number | null;
  wind_wave_height_m: number | null;
  swell_wave_height_m: number | null;
  swell_wave_period_s: number | null;
  swell_wave_direction_deg: number | null;
  current_speed_ms: number | null;
  current_direction_deg: number | null;
  current_u_ms: number | null;
  current_v_ms: number | null;
}

interface DatasetMeta {
  id: string;
  name: string;
  provider: string;
  product_id?: string;
  gee_collection?: string;
  category: string;
  variables: string[];
  units: string;
  spatial_resolution: string;
  temporal_resolution: string;
  data_type: string;
  auth_required: boolean;
  required_env?: string[];
  source_url: string;
  notes?: string;
}

interface GridPayload {
  ok: boolean;
  status: string;
  data_type: string;
  timestamp?: string;
  unit?: string;
  stats?: {
    total_cells: number;
    valid_cells: number;
    missing_cells: number;
    min: number | null;
    max: number | null;
    mean: number | null;
  };
}

const DEPTH_PRESETS = [0, 10, 25, 50, 100, 250, 500, 1000];

const EMERGENCY_SCENARIOS = [
  { key: 'normal', label: 'Normal Sea', hs: 0.6, tp: 7.0, status: 'NORMAL', note: 'Nominal wave generation within safe buoy motion envelope.' },
  { key: 'moderate', label: 'Moderate Waves', hs: 1.5, tp: 8.5, status: 'NORMAL', note: 'Elevated heave increases induction coil relative stroke.' },
  { key: 'rough', label: 'Rough Sea', hs: 2.8, tp: 10.0, status: 'WARNING', note: 'WARNING: High mechanical load — monitoring cable tension & tilt.' },
  { key: 'extreme', label: 'Extreme Waves', hs: 4.5, tp: 12.0, status: 'CRITICAL', note: 'CRITICAL: Protection cutoff demonstration triggered (simulated).' },
  { key: 'surge', label: 'Storm Surge', hs: 6.2, tp: 14.0, status: 'CRITICAL', note: 'CRITICAL: Severe surge & abnormal tilt — emergency safe state (simulated).' },
];

const DATA_TYPE_STYLE: Record<string, string> = {
  LIVE: 'bg-success-light text-success border-success/35',
  FORECAST: 'bg-primary-light text-primary border-primary/35',
  OBSERVED: 'bg-ocean-teal/15 text-ocean-teal border-ocean-teal/35',
  MODEL_ANALYSIS: 'bg-ocean-indigo/20 text-ocean-indigo border-ocean-indigo/35',
  HISTORICAL: 'bg-warning-light text-warning border-warning/35',
  CREDENTIALS_REQUIRED: 'bg-danger-light text-danger border-danger/35',
};

export const OceanDataPage: React.FC = () => {
  const [regionLat, setRegionLat] = useState(13.1285);
  const [regionLon, setRegionLon] = useState(80.35);
  const [depthM, setDepthM] = useState(0);
  const [loading, setLoading] = useState(false);

  const [statusMap, setStatusMap] = useState<Record<string, { status: string; auth_required: boolean }>>({});
  const [datasets, setDatasets] = useState<DatasetMeta[]>([]);
  const [waveSeries, setWaveSeries] = useState<WaveSample[]>([]);
  const [waveSource, setWaveSource] = useState<string>('');
  const [sst, setSst] = useState<GridPayload | null>(null);
  const [salinity, setSalinity] = useState<GridPayload | null>(null);
  const [chlorophyll, setChlorophyll] = useState<GridPayload | null>(null);
  const [liveWind, setLiveWind] = useState<{
    timestamp?: string;
    wind_speed_ms: number | null;
    wind_speed_kt: number | null;
    wind_direction_deg: number | null;
    wind_gusts_ms: number | null;
    u_ms: number | null;
    v_ms: number | null;
  } | null>(null);
  const [depthNote, setDepthNote] = useState<string | null>(null);
  const [mapDevices, setMapDevices] = useState<GlobalDevicePin[]>([]);
  const [mapMode, setMapMode] = useState<'3d' | '2d'>('3d');

  // Timeline playback state synced strictly to returned timestamps
  const [timeIdx, setTimeIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);

  // Separate clearly labeled Emergency Demonstration Scenario
  const [scenario, setScenario] = useState<string | null>(null);

  // Multi-port ON/OFF comparison state synced with CesiumJS map port card & markers
  const [activePortIds, setActivePortIds] = useState<string[]>(['INMAA', 'INVTZ', 'INCOK']);
  const [focusPortRequest, setFocusPortRequest] = useState<{ port: MaritimePort; seq: number } | null>(null);
  const togglePortId = useCallback((portId: string) => {
    setActivePortIds((prev) =>
      prev.includes(portId) ? prev.filter((id) => id !== portId) : [...prev, portId]
    );
  }, []);
  const handleFocusPort = useCallback((port: MaritimePort) => {
    setFocusPortRequest((prev) => ({ port, seq: (prev?.seq ?? 0) + 1 }));
    window.scrollTo({ top: 320, behavior: 'smooth' });
  }, []);

  const loadOceanData = useCallback(async () => {
    setLoading(true);
    const latMin = Math.max(-85, regionLat - 2.5);
    const latMax = Math.min(85, regionLat + 2.5);
    const lonMin = Math.max(-175, regionLon - 2.5);
    const lonMax = Math.min(175, regionLon + 3.0);

    try {
      const [stR, dsR, wR, windR, tR, sR, cR, devR] = await Promise.all([
        fetch(`${API_BASE}/api/ocean/status`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/datasets`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/waves?lat=${regionLat}&lon=${regionLon}&forecast_days=3`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/wind?lat=${regionLat}&lon=${regionLon}&forecast_days=2`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/temperature?lat_min=${latMin}&lat_max=${latMax}&lon_min=${lonMin}&lon_max=${lonMax}`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/salinity?lat_min=${latMin}&lat_max=${latMax}&lon_min=${lonMin}&lon_max=${lonMax}`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/ocean/chlorophyll?lat_min=${latMin}&lat_max=${latMax}&lon_min=${lonMin}&lon_max=${lonMax}`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/v1/devices/locations`).then((r) => r.json()).catch(() => null),
      ]);

      if (stR?.sources) setStatusMap(stR.sources);
      if (Array.isArray(dsR?.datasets)) setDatasets(dsR.datasets);
      if (wR?.ok && Array.isArray(wR.series)) {
        setWaveSeries(wR.series);
        setWaveSource(wR.dataset?.name || 'Open-Meteo Marine');
        const nowHour = new Date().toISOString().slice(0, 13);
        const matchIdx = wR.series.findIndex((s: WaveSample) => s.timestamp.slice(0, 13) === nowHour);
        setTimeIdx(matchIdx >= 0 ? matchIdx : 0);
      }
      if (windR?.ok && windR.current) setLiveWind(windR.current);
      if (tR) setSst(tR);
      if (sR) setSalinity(sR);
      if (cR) setChlorophyll(cR);
      if (Array.isArray(devR?.devices)) setMapDevices(devR.devices);
    } finally {
      setLoading(false);
    }
  }, [regionLat, regionLon]);

  useEffect(() => {
    void loadOceanData();
  }, [loadOceanData]);

  // Query depth status honestly whenever depth changes
  useEffect(() => {
    if (depthM === 0) {
      setDepthNote(null);
      return;
    }
    fetch(`${API_BASE}/api/ocean/currents?depth_m=${depthM}`)
      .then((r) => r.json())
      .then((d) => setDepthNote(d.message || 'Subsurface depth requires Copernicus Marine credentials.'))
      .catch(() => setDepthNote('Could not query subsurface depth availability.'));
  }, [depthM]);

  // Forecast timeline playback timer
  useEffect(() => {
    if (!playing || waveSeries.length < 2) return;
    const ms = Math.max(250, 900 / playSpeed);
    const id = window.setInterval(() => {
      setTimeIdx((prev) => (prev + 1) % waveSeries.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, playSpeed, waveSeries.length]);

  const activeSample = waveSeries[timeIdx] ?? null;
  const activeScenarioObj = EMERGENCY_SCENARIOS.find((s) => s.key === scenario) ?? null;

  const chartData = useMemo(
    () =>
      waveSeries.slice(0, 48).map((s) => ({
        time: s.timestamp.slice(5, 16).replace('T', ' '),
        Hs: s.significant_wave_height_m,
        WindWave: s.wind_wave_height_m,
        Swell: s.swell_wave_height_m,
        Period: s.wave_period_s,
      })),
    [waveSeries]
  );

  // Use real saved MySQL pin if available, otherwise center Cesium cleanly on the selected ocean bbox center
  const mapTargetLoc: DeviceLocationRecord = useMemo(() => {
    const firstWithLoc = mapDevices.find((d) => d.location?.latitude != null && d.location?.longitude != null);
    if (firstWithLoc?.location) return firstWithLoc.location;
    return {
      id: 0,
      device_id: 'BAY_OF_BENGAL_REF',
      latitude: regionLat,
      longitude: regionLon,
      accuracy_m: 12000,
      source: 'MANUAL_REFERENCE',
      ap_count: 0,
      confidence: 'MEDIUM_CONFIDENCE',
      status: 'REGION_CENTER',
      diagnostic_message: 'Regional ocean analysis center (Bay of Bengal — Chennai coastline).',
      jump_flagged: false,
      timestamp: new Date().toISOString(),
      age_seconds: 0,
      is_stale: false,
    };
  }, [mapDevices, regionLat, regionLon]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light border border-primary/40 px-2.5 py-0.5 text-[11px] font-bold text-primary">
              <Waves size={12} />
              Ocean Data Integration
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-light border border-success/35 px-2.5 py-0.5 text-[11px] font-semibold text-success">
              GEBCO 2026 + NOAA ERDDAP + Open-Meteo Live
            </span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight mt-1.5">
            Marine Digital Twin — Ocean Intelligence
          </h1>
          <p className="text-xs text-body mt-0.5 max-w-3xl">
            Live scientific ocean datasets integrated into your existing CesiumJS Earth (Bay of Bengal &amp; Chennai coastline default).
            Datasets requiring external credentials are honestly marked — zero fabricated scientific telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadOceanData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing...' : 'Refresh Ocean Data'}
          </button>
          <a
            href="/digital-twin.html"
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-surface-2 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10"
          >
            Buoy 3D Twin
            <ArrowUpRight size={13} />
          </a>
        </div>
      </div>

      {/* Region & Depth Bar */}
      <Card title="Region & Vertical Ocean Depth" subtitle="Switch ocean analysis center or inspect vertical depth level availability">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">Center Lat</label>
              <input
                type="number"
                step="0.1"
                value={regionLat}
                onChange={(e) => setRegionLat(Number(e.target.value) || 13.1285)}
                className="w-full rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-heading tabular-nums focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">Center Lon</label>
              <input
                type="number"
                step="0.1"
                value={regionLon}
                onChange={(e) => setRegionLon(Number(e.target.value) || 80.35)}
                className="w-full rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-heading tabular-nums focus:border-primary focus:outline-none"
              />
            </div>
            <div className="col-span-2 flex flex-wrap items-end gap-1.5">
              {[
                ['Chennai / Bay of Bengal', 13.1285, 80.35],
                ['Visakhapatnam', 17.68, 83.45],
                ['Kochi / Arabian Sea', 9.93, 76.05],
                ['Andaman Basin', 11.62, 92.95],
              ].map(([name, la, lo]) => (
                <button
                  key={String(name)}
                  type="button"
                  onClick={() => {
                    setRegionLat(Number(la));
                    setRegionLon(Number(lo));
                  }}
                  className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-[10px] font-semibold text-body hover:text-primary hover:border-primary/40"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">Depth Level (m)</span>
            <div className="flex flex-wrap gap-1">
              {DEPTH_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDepthM(d)}
                  className={cn(
                    'rounded-lg border px-2 py-1 text-[10px] font-mono font-bold transition-colors',
                    depthM === d
                      ? 'bg-primary text-[#030A14] border-primary'
                      : 'bg-surface-2 text-body border-border hover:border-primary/40'
                  )}
                >
                  {d === 0 ? 'Surface' : `${d}m`}
                </button>
              ))}
            </div>
          </div>
        </div>
        {depthNote && (
          <div className="mt-3 rounded-xl border border-warning/40 bg-warning-light px-3 py-2 text-[11px] text-warning flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{depthNote}</span>
          </div>
        )}
      </Card>

      {/* Live Ocean Conditions KPI Grid (Waves, Currents, Wind, SST, Salinity, Chl-a) */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          {
            label: 'Sig. Wave Height',
            val: activeSample?.significant_wave_height_m != null ? `${activeSample.significant_wave_height_m.toFixed(2)} m` : '—',
            sub: waveSource ? 'FORECAST' : 'Loading',
            icon: Waves,
            color: 'text-primary',
          },
          {
            label: 'Wave Period / Dir',
            val: activeSample?.wave_period_s != null ? `${activeSample.wave_period_s.toFixed(1)} s` : '—',
            sub: activeSample?.wave_direction_deg != null ? `${activeSample.wave_direction_deg}°` : '—',
            icon: Compass,
            color: 'text-ocean-sky',
          },
          {
            label: 'Current Speed',
            val: activeSample?.current_speed_ms != null ? `${activeSample.current_speed_ms.toFixed(2)} m/s` : '—',
            sub:
              activeSample?.current_u_ms != null && activeSample?.current_v_ms != null
                ? `u:${activeSample.current_u_ms.toFixed(2)} v:${activeSample.current_v_ms.toFixed(2)}`
                : 'Surface (0m)',
            icon: Wind,
            color: 'text-ocean-teal',
          },
          {
            label: 'Live Wind (10m)',
            val: liveWind?.wind_speed_ms != null ? `${liveWind.wind_speed_ms.toFixed(1)} m/s` : '—',
            sub:
              liveWind?.wind_gusts_ms != null
                ? `${liveWind.wind_speed_kt?.toFixed(1) ?? '—'} kt • G ${liveWind.wind_gusts_ms.toFixed(1)}`
                : 'Open-Meteo Wind',
            icon: Wind,
            color: 'text-ocean-indigo',
          },
          {
            label: 'NOAA SST (Mean)',
            val: sst?.stats?.mean != null ? `${sst.stats.mean.toFixed(2)} °C` : '—',
            sub: sst?.timestamp ? `OBS ${sst.timestamp.slice(0, 10)}` : 'Unavailable',
            icon: Thermometer,
            color: 'text-ocean-amber',
          },
          {
            label: 'SMAP Salinity',
            val: salinity?.stats?.mean != null ? `${salinity.stats.mean.toFixed(2)} PSU` : '—',
            sub: salinity?.timestamp ? `OBS ${salinity.timestamp.slice(0, 10)}` : 'Unavailable',
            icon: Droplets,
            color: 'text-ocean-indigo',
          },
          {
            label: 'Ocean Chl-a',
            val: chlorophyll?.stats?.mean != null ? `${chlorophyll.stats.mean.toFixed(3)} mg/m³` : '—',
            sub: chlorophyll?.stats ? `${chlorophyll.stats.valid_cells}/${chlorophyll.stats.total_cells} clear` : 'Cloud-masked',
            icon: Activity,
            color: 'text-success',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="liquid-glass rounded-2xl p-3.5 border border-border">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted font-semibold">
                <span>{kpi.label}</span>
                <Icon size={14} className={kpi.color} />
              </div>
              <div className="font-heading text-xl font-bold text-white mt-1.5 tabular-nums">{kpi.val}</div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Existing CesiumJS Earth Extended with Live Ocean Layers */}
      <Card
        title="CesiumJS 3D Ocean Earth — Scientific Layers"
        subtitle="Open 'Ocean Layers' for 27 free ocean layers, or click 'GLOBAL SHIPS' to turn ON live worldwide vessels (Open Waters AIS — blue box tracking with speed, heading & wake tracks)."
        action={
          <div className="inline-flex rounded-lg bg-surface-2 border border-border p-0.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setMapMode('3d')}
              className={cn(
                'px-2.5 py-0.5 rounded-md',
                mapMode === '3d' ? 'bg-primary text-[#030A14]' : 'text-muted hover:text-heading'
              )}
            >
              3D Earth
            </button>
            <button
              type="button"
              onClick={() => setMapMode('2d')}
              className={cn(
                'px-2.5 py-0.5 rounded-md',
                mapMode === '2d' ? 'bg-primary text-[#030A14]' : 'text-muted hover:text-heading'
              )}
            >
              2D Earth
            </button>
          </div>
        }
      >
        <CesiumGodEyeMap
          deviceId={mapTargetLoc.device_id}
          latestLoc={mapTargetLoc}
          history={[]}
          allDevices={mapDevices}
          viewMode={mapMode}
          onViewModeChange={setMapMode}
          defaultShowOceanPanel={false}
          defaultShowPorts
          defaultShowWaveSim
          defaultShowFleet={false}
          activePortIds={activePortIds}
          onTogglePortId={togglePortId}
          focusPortRequest={focusPortRequest}
        />
      </Card>

      {/* Multi-Port ON/OFF Switch & Live Comparison Graphs */}
      <MultiPortComparison
        activePortIds={activePortIds}
        onTogglePort={togglePortId}
        onSetPorts={setActivePortIds}
        onFocusPort={handleFocusPort}
      />

      {/* Forecast Timeline + Wave Chart */}
      <Card
        title="Ocean Wave & Swell Forecast Timeline"
        subtitle={waveSource ? `Source: ${waveSource} (FORECAST — not in-situ buoy measurements)` : 'Waiting for forecast feed...'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-[#030A14]"
            >
              {playing ? <Pause size={12} /> : <Play size={12} />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <select
              value={playSpeed}
              onChange={(e) => setPlaySpeed(Number(e.target.value))}
              className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-[11px] font-semibold text-heading"
            >
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
            </select>
            <span className="text-[11px] font-mono text-primary">
              {activeSample?.timestamp ? activeSample.timestamp.replace('T', ' ').slice(0, 16) + ' UTC' : '—'}
            </span>
          </div>
        }
      >
        <div className="space-y-3">
          {waveSeries.length > 0 && (
            <input
              type="range"
              min={0}
              max={Math.max(0, waveSeries.length - 1)}
              value={timeIdx}
              onChange={(e) => setTimeIdx(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          )}
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.12)" />
                <XAxis dataKey="time" tick={{ fill: '#94A3B8', fontSize: 10 }} minTickGap={24} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} unit="m" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#07111F',
                    border: '1px solid rgba(56,189,248,0.3)',
                    borderRadius: 12,
                    fontSize: 11,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="Hs" name="Sig. Wave Height (m)" stroke="#00E5FF" fill="rgba(0,229,255,0.18)" strokeWidth={2} />
                <Area type="monotone" dataKey="Swell" name="Swell Height (m)" stroke="#2DD4BF" fill="rgba(45,212,191,0.12)" strokeWidth={1.6} />
                <Area type="monotone" dataKey="WindWave" name="Wind Wave (m)" stroke="#F59E0B" fill="rgba(245,158,11,0.1)" strokeWidth={1.4} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>

      {/* Emergency Wave Demonstration (Clearly Separated & Labeled SIMULATED) */}
      <Card
        title="Extreme-Wave Emergency Demonstration (SIMULATED)"
        subtitle="Demonstration-only scenarios — never mixed with live scientific ocean measurements. Use the 3D Digital Twin to inspect buoy heave, coil induction, and cutoff response."
      >
        <div className="flex flex-wrap gap-2">
          {EMERGENCY_SCENARIOS.map((sc) => (
            <button
              key={sc.key}
              type="button"
              onClick={() => setScenario(scenario === sc.key ? null : sc.key)}
              className={cn(
                'rounded-xl border px-3 py-2 text-xs font-bold transition-all',
                scenario === sc.key
                  ? sc.status === 'CRITICAL'
                    ? 'bg-danger text-white border-danger'
                    : sc.status === 'WARNING'
                    ? 'bg-warning text-[#030A14] border-warning'
                    : 'bg-primary text-[#030A14] border-primary'
                  : 'bg-surface-2 text-heading border-border hover:border-primary/40'
              )}
            >
              {sc.label} ({sc.hs} m)
            </button>
          ))}
        </div>
        {activeScenarioObj && (
          <div
            className={cn(
              'mt-3 rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-3',
              activeScenarioObj.status === 'CRITICAL'
                ? 'bg-danger-light border-danger/45 text-danger'
                : activeScenarioObj.status === 'WARNING'
                ? 'bg-warning-light border-warning/45 text-warning'
                : 'bg-primary-light border-primary/40 text-primary'
            )}
          >
            <div>
              <strong className="font-mono uppercase">SIMULATED • {activeScenarioObj.status}:</strong>{' '}
              {activeScenarioObj.note} (Hs {activeScenarioObj.hs} m, Tp {activeScenarioObj.tp} s)
            </div>
            <a href="/digital-twin.html" className="underline font-bold">
              Simulate on Buoy 3D Twin →
            </a>
          </div>
        )}
      </Card>

      {/* 13 Ocean & Maritime Elements Catalog (Illustrative — NOT Live AIS) */}
      <Card
        title={`Ocean & Maritime Elements (${OCEAN_ELEMENTS.length} Assets)`}
        subtitle="Cargo, container ships, LNG tankers, research vessels, patrol boats, fishing trawlers, tugs, autonomous submarines, ROVs, weather buoys, subsea cable & protected marine zones. Paths are ILLUSTRATIVE (not live AIS tracking)."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-muted border-b border-border">
              <tr>
                <th className="py-2 pr-3">Element</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Depth / Speed</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2">WAVEGUARD Safety Relevance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {OCEAN_ELEMENTS.map((el) => (
                <tr key={el.id} className="hover:bg-white/[0.03] align-top">
                  <td className="py-2 pr-3 font-semibold text-heading whitespace-nowrap">
                    <span className="inline-block h-2 w-2 rounded-full mr-2" style={{ backgroundColor: el.color }} />
                    {el.name}
                  </td>
                  <td className="py-2 pr-3 text-slate-300 whitespace-nowrap">{el.category}</td>
                  <td className="py-2 pr-3 font-mono text-primary whitespace-nowrap">
                    {el.depthM === 0 ? 'Surface' : `${el.depthM} m`} • {el.speedKt} kt
                  </td>
                  <td className="py-2 pr-3 text-body max-w-[260px]">{el.role}</td>
                  <td className="py-2 text-amber-300/90 max-w-[260px]">{el.safetyZoneNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Authoritative Scientific Source Registry */}
      <Card
        title="Scientific Dataset Source Registry & Quality Matrix"
        subtitle="Exact dataset IDs, units, resolution, and live authentication status"
        action={<Database size={16} className="text-primary" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-muted border-b border-border">
              <tr>
                <th className="py-2 pr-3">Dataset</th>
                <th className="py-2 pr-3">Provider / ID</th>
                <th className="py-2 pr-3">Units / Res.</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Official Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {datasets.map((ds) => {
                const stKey = ds.id === 'gebco_2026' ? 'gebco_2026_wms' : ds.id;
                const liveState = statusMap[stKey]?.status || (ds.auth_required ? 'CREDENTIALS_REQUIRED' : 'LIVE');
                return (
                  <tr key={ds.id} className="hover:bg-white/[0.03] align-top">
                    <td className="py-2.5 pr-3 font-semibold text-heading min-w-[200px]">{ds.name}</td>
                    <td className="py-2.5 pr-3 text-body">
                      <div>{ds.provider}</div>
                      {(ds.product_id || ds.gee_collection) && (
                        <code className="text-[10px] text-primary font-mono">{ds.product_id || ds.gee_collection}</code>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      <div>{ds.units}</div>
                      <div className="text-[10px] text-muted">{ds.spatial_resolution}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={cn('rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase whitespace-nowrap', DATA_TYPE_STYLE[ds.data_type] || 'bg-white/5 text-body border-border')}>
                        {ds.data_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={cn('rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase whitespace-nowrap', liveState === 'LIVE' ? DATA_TYPE_STYLE.LIVE : liveState.includes('ARCHIVED') ? DATA_TYPE_STYLE.HISTORICAL : DATA_TYPE_STYLE.CREDENTIALS_REQUIRED)}>
                        {liveState.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <a href={ds.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline whitespace-nowrap">
                        Docs <ExternalLink size={11} />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted">
          <Layers size={13} className="text-primary shrink-0" />
          <span>
            Optional backend credentials (<code className="text-primary">COPERNICUSMARINE_USERNAME</code>, <code className="text-primary">COPERNICUSMARINE_PASSWORD</code>, <code className="text-primary">EARTHDATA_TOKEN</code>, <code className="text-primary">GEE_PROJECT_ID</code>) can be added to <code className="text-primary">backend/.env</code> to unlock subsurface 3D depth levels, Copernicus waves/physics, NASA OB.DAAC, and HYCOM archives.
          </span>
        </div>
      </Card>
    </div>
  );
};
