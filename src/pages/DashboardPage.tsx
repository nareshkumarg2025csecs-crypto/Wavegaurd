import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  Bell,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  Gauge,
  MapPin,
  Minus,
  NotebookPen,
  Plus,
  ShieldCheck,
  Waves,
  Wifi,
  Zap,
} from '../components/ui/FlatIcons';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../components/ui/Card';
import { MetricCard } from '../components/ui/MetricCard';
import { DeviceStatusBadge, SeverityBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { WavePowerChart } from '../components/charts/WavePowerChart';
import { BuoyMotionChart } from '../components/charts/BuoyMotionChart';
import { ParticleMorphCanvas, type MorphShape } from '../components/fx/ParticleMorphCanvas';
import { LiveWaveCanvas } from '../components/fx/LiveWaveCanvas';
import { EnergyFlowCanvas } from '../components/fx/EnergyFlowCanvas';
import { useGlassInteraction } from '../components/fx/useGlassInteraction';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatDateTime, formatRelativeTime, formatTime, formatUptime } from '../lib/utils';
import type { NoteCategory, TimeRange } from '../types/waveguard';

const TIME_RANGES: TimeRange[] = ['1h', '6h', '12h', '24h'];
const MORPH_SHAPES: MorphShape[] = ['WAVE', 'BUOY', 'COIL', 'RADAR', 'SPHERE'];

// Circular SVG Radial Gauge (inspired by aerospace mission-control UI)
const RadialGauge: React.FC<{
  percent: number;
  centerTop: string;
  centerSub: string;
  color: string;
  size?: number;
}> = ({ percent, centerTop, centerSub, color, size = 78 }) => {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={6}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{
            filter: `drop-shadow(0 0 6px ${color})`,
            transition: 'stroke-dashoffset 0.5s ease',
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-base font-bold text-heading tabular-nums">{centerTop}</span>
        <span className="text-[9px] text-muted uppercase mt-0.5">{centerSub}</span>
      </div>
    </div>
  );
};

// Segmented LED Pill Progress Bar
const SegmentedBar: React.FC<{
  percent: number;
  segments?: number;
  colorClass?: string;
}> = ({ percent, segments = 22, colorClass = 'bg-success' }) => {
  const lit = Math.round((Math.max(0, Math.min(100, percent)) / 100) * segments);
  return (
    <div className="flex items-center gap-[3px] w-full">
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className={cn(
            'h-3 flex-1 rounded-[2px] transition-all duration-300',
            i < lit ? `${colorClass} shadow-[0_0_6px_rgba(34,197,94,0.45)]` : 'bg-white/[0.07]'
          )}
        />
      ))}
    </div>
  );
};

interface MapNode {
  id: string;
  label: string;
  role: string;
  xPct: number;
  yPct: number;
  status: 'optimal' | 'warning' | 'critical';
  metric: string;
}

export const DashboardPage: React.FC = () => {
  const {
    selectedDeviceId,
    telemetry,
    latest,
    previous,
    alerts,
    notes,
    settings,
    loading,
    isOffline,
    deviceStatus,
    lastUpdatedAt,
    uptimeSeconds,
    connectionQualityPct,
    mode,
    acknowledgeAlert,
    addNote,
  } = useWaveGuard();

  const [range, setRange] = useState<TimeRange>('1h');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickCategory, setQuickCategory] = useState<NoteCategory>('Observation');
  const [includeSnapshot, setIncludeSnapshot] = useState(true);
  const [savingNote, setSavingNote] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);

  // Interactive Mission Map & Particle Morphing states
  const [selectedNodeId, setSelectedNodeId] = useState<string>('WAVEGUARD_001');
  const [issuesOpen, setIssuesOpen] = useState(true);
  const [mapZoom, setMapZoom] = useState(1);
  const [morphShape, setMorphShape] = useState<MorphShape>('WAVE');
  const [fxEnabled, setFxEnabled] = useState(true);
  const stripGlass = useGlassInteraction(2.6);

  const sparklines = useMemo(() => {
    const slice = telemetry.slice(-24);
    return {
      waveHeight: slice.map((p) => p.wave_height_cm),
      wavePeriod: slice.map((p) => p.wave_period_s),
      voltage: slice.map((p) => p.voltage_v),
      current: slice.map((p) => p.current_a),
      power: slice.map((p) => p.power_w),
    };
  }, [telemetry]);

  const recentAlerts = useMemo(() => alerts.slice(0, 4), [alerts]);
  const unackedAlerts = useMemo(() => alerts.filter((a) => !a.acknowledged), [alerts]);
  const topIssue = unackedAlerts[0] ?? alerts[0] ?? null;
  const recentNotes = useMemo(() => notes.slice(0, 3), [notes]);

  const ackedCount = alerts.filter((a) => a.acknowledged).length;
  const resolutionPct = alerts.length > 0 ? Math.round((ackedCount / alerts.length) * 100) : 100;
  const maxPowerLimit = settings?.thresholds.maxPowerW ?? 15;
  const maxWaveLimit = settings?.thresholds.maxWaveHeightCm ?? 4.5;
  const powerPct = latest ? Math.min(100, (latest.power_w / maxPowerLimit) * 100) : 0;
  const wavePct = latest ? Math.min(100, (latest.wave_height_cm / (maxWaveLimit * 1.25)) * 100) : 0;

  // Interactive Map Nodes mapped to real WaveGuard telemetry & thresholds
  const mapNodes: MapNode[] = useMemo(() => {
    const waveWarn = (latest?.wave_height_cm ?? 0) > maxWaveLimit;
    const powerCrit = (latest?.power_w ?? 0) > maxPowerLimit;
    const tiltWarn = Math.abs(latest?.tilt_deg ?? 0) > (settings?.thresholds.maxTiltDeg ?? 25);
    return [
      {
        id: selectedDeviceId,
        label: selectedDeviceId,
        role: 'White Box Buoy Asset',
        xPct: 51,
        yPct: 52,
        status: deviceStatus === 'cutoff' ? 'critical' : deviceStatus === 'warning' ? 'warning' : 'optimal',
        metric: latest ? `${latest.wave_height_cm.toFixed(2)} cm • ${latest.power_w.toFixed(2)} W` : 'Standby',
      },
      {
        id: 'HC-SR04',
        label: 'HC-SR04',
        role: 'Ultrasonic Wave Sensor',
        xPct: 40,
        yPct: 33,
        status: waveWarn ? 'warning' : 'optimal',
        metric: latest ? `H: ${latest.wave_height_cm.toFixed(2)} cm` : '—',
      },
      {
        id: 'MPU6050',
        label: 'MPU6050',
        role: '6-Axis Buoy IMU',
        xPct: 62,
        yPct: 36,
        status: tiltWarn ? 'warning' : 'optimal',
        metric: latest ? `Tilt: ${latest.tilt_deg.toFixed(1)}°` : '—',
      },
      {
        id: 'INA219',
        label: 'INA219',
        role: 'Power Shunt Sensor',
        xPct: 68,
        yPct: 64,
        status: powerCrit ? 'critical' : 'optimal',
        metric: latest ? `${latest.voltage_v.toFixed(2)} V • ${latest.current_a.toFixed(2)} A` : '—',
      },
      {
        id: 'ESP32',
        label: 'ESP32 MCU',
        role: 'Edge Telemetry Hub',
        xPct: 33,
        yPct: 66,
        status: isOffline ? 'critical' : 'optimal',
        metric: `${connectionQualityPct.toFixed(1)}% Link`,
      },
      {
        id: 'RECTIFIER',
        label: 'Rectifier',
        role: 'AC→DC Conditioning',
        xPct: 56,
        yPct: 76,
        status: powerCrit ? 'warning' : 'optimal',
        metric: latest ? `${latest.power_w.toFixed(2)} W Out` : '—',
      },
    ];
  }, [latest, deviceStatus, selectedDeviceId, maxWaveLimit, maxPowerLimit, settings, isOffline, connectionQualityPct]);

  const activeNode = mapNodes.find((n) => n.id === selectedNodeId) ?? mapNodes[0];

  // Dual-axis Collection / Event Timeline (positive = power samples, negative = threshold issues)
  const timelineData = useMemo(() => {
    const slice = telemetry.slice(-28);
    return slice.map((p) => {
      const isAlertSample =
        p.wave_height_cm > maxWaveLimit || p.power_w > maxPowerLimit || Math.abs(p.tilt_deg) > (settings?.thresholds.maxTiltDeg ?? 25);
      return {
        label: formatTime(p.created_at),
        power: Number(p.power_w.toFixed(2)),
        issue: isAlertSample ? -Math.max(2, Number((p.wave_height_cm * 1.1).toFixed(1))) : 0,
        wave: p.wave_height_cm,
      };
    });
  }, [telemetry, maxWaveLimit, maxPowerLimit, settings]);

  const handleQuickAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !quickBody.trim()) return;
    setSavingNote(true);
    try {
      await addNote({
        category: quickCategory,
        title: quickTitle.trim(),
        body: quickBody.trim(),
        includeSnapshot,
      });
      setQuickTitle('');
      setQuickBody('');
      setShowNoteForm(false);
    } finally {
      setSavingNote(false);
    }
  };

  const handleAckAll = async () => {
    for (const a of unackedAlerts) {
      await acknowledgeAlert(a.id);
    }
  };

  const statusAccent =
    deviceStatus === 'online'
      ? 'success'
      : deviceStatus === 'warning'
      ? 'warning'
      : 'danger';

  const statusLabel =
    deviceStatus === 'online'
      ? 'Optimal'
      : deviceStatus === 'warning'
      ? 'Warning'
      : deviceStatus === 'cutoff'
      ? 'Cutoff'
      : 'Offline';

  return (
    <div className="space-y-5">
      {/* Compact Mission Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-border text-heading px-2.5 py-0.5 text-[11px] font-semibold tracking-wide">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              {selectedDeviceId}
            </span>
            <DeviceStatusBadge status={deviceStatus} />
            <span className="text-[11px] text-muted">
              Updated {formatRelativeTime(lastUpdatedAt)}
            </span>
          </div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold text-heading tracking-tight mt-1.5">
            Wave Energy Converter Telemetry
          </h1>
          <p className="text-xs text-body mt-0.5 max-w-2xl">
            Real-time monitoring and over-limit protection for the floating buoy, DC motor
            generator, ultrasonic wave sensor, and MPU6050 IMU.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNoteForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover transition-all shadow-glow active:scale-95"
          >
            <Plus size={15} strokeWidth={2.2} />
            Add Note
          </button>
          <a
            href="/digital-twin.html"
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/35 bg-primary-light px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/20 transition-all active:scale-95"
          >
            <Box size={15} strokeWidth={1.8} />
            3D Digital Twin
          </a>
          <a
            href="/explorer.html"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan/35 bg-cyan-light px-3.5 py-2 text-xs font-semibold text-cyan hover:bg-cyan/20 transition-all active:scale-95"
          >
            <Compass size={15} strokeWidth={1.8} />
            3D Explorer
          </a>
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-xs font-semibold text-heading hover:border-white/25 transition-all"
          >
            Analytics
            <ArrowRight size={14} strokeWidth={1.8} />
          </Link>
        </div>
      </div>

      {/* HERO: Interactive Ocean Operations Map + Particle Morphing Field */}
      <div className="relative rounded-2xl bg-[#05080D] border border-white/10 shadow-card overflow-hidden h-[340px] sm:h-[370px]">
        {/* Interactive Ocean / Bathymetry Vector Layer + Custom Deep-Abyss Satellite Map */}
        <div
          className="absolute inset-0 mc-grid transition-transform duration-300 ease-out"
          style={{ transform: `scale(${mapZoom})` }}
        >
          <img
            src="/images/ocean-map-bg.jpg"
            alt=""
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55 mix-blend-screen"
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_62%_at_50%_52%,rgba(0,229,255,0.14),rgba(3,8,18,0.45)_55%,rgba(3,8,18,0.88)_95%)]" />

          {/* Interactive Particle Morphing Engine */}
          <ParticleMorphCanvas
            shape={morphShape}
            waveHeightCm={latest?.wave_height_cm ?? 3.5}
            powerW={latest?.power_w ?? 0.5}
            isAlert={deviceStatus === 'cutoff' || deviceStatus === 'warning'}
            active={fxEnabled}
            className="absolute inset-0 opacity-95"
          />

          {/* Radar rings + sweeping beam centered at EXACT center of WAVEGUARD_001 (51%, 52%) */}
          <div className="pointer-events-none absolute left-[51%] top-[52%] -translate-x-1/2 -translate-y-1/2">
            <div className="h-[250px] w-[250px] rounded-full border border-primary/20" />
            <div className="absolute inset-7 rounded-full border border-primary/25 border-dashed" />
            <div className="absolute inset-14 rounded-full border border-cyan/25" />
            <div className="absolute inset-0 rounded-full mc-radar-sweep bg-[conic-gradient(from_0deg,rgba(34,197,94,0.22),transparent_55deg)]" />
          </div>

          {/* Pixel-accurate dashed SVG links (viewBox 0..100 matches left%/top% EXACTLY!) */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {mapNodes.slice(1).map((node) => (
              <line
                key={node.id}
                x1={mapNodes[0].xPct}
                y1={mapNodes[0].yPct}
                x2={node.xPct}
                y2={node.yPct}
                stroke={
                  node.status === 'critical'
                    ? 'rgba(239,68,68,0.68)'
                    : node.status === 'warning'
                    ? 'rgba(245,158,11,0.62)'
                    : 'rgba(34,197,94,0.52)'
                }
                strokeWidth="0.32"
                strokeDasharray="1.1 1.1"
              />
            ))}
          </svg>

          {/* Interactive Clickable Glowing Nodes (center of circle locked EXACTLY at xPct%, yPct%!) */}
          {mapNodes.map((node) => {
            const isSelected = node.id === activeNode.id;
            const ringColor =
              node.status === 'critical'
                ? 'border-danger bg-danger/25 shadow-[0_0_16px_rgba(239,68,68,0.75)]'
                : node.status === 'warning'
                ? 'border-warning bg-warning/25 shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                : 'border-primary bg-primary/25 shadow-[0_0_16px_rgba(34,197,94,0.65)]';
            const dotColor =
              node.status === 'critical' ? 'bg-danger' : node.status === 'warning' ? 'bg-warning' : 'bg-primary';
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNodeId(node.id)}
                className="group absolute -translate-x-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center focus:outline-none z-10"
                style={{ left: `${node.xPct}%`, top: `${node.yPct}%` }}
                title={`Inspect ${node.label}`}
              >
                <span className={cn('absolute inset-0 rounded-full mc-pulse-ring border', ringColor)} />
                <span
                  className={cn(
                    'relative h-6 w-6 rounded-full border-2 flex items-center justify-center transition-transform',
                    ringColor,
                    isSelected ? 'scale-125' : 'group-hover:scale-110'
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', dotColor)} />
                </span>
                <span
                  className={cn(
                    'hidden sm:inline-block absolute left-8 top-1/2 -translate-y-1/2 whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide border backdrop-blur-md transition-colors',
                    isSelected
                      ? 'bg-[#090D14]/95 text-white border-primary/60 shadow-lg'
                      : 'bg-[#090D14]/88 text-slate-200 border-white/15 group-hover:text-white'
                  )}
                >
                  {node.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Top-Left: Coordinates + Collapsible Active Issues Card */}
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-2 w-[250px] max-w-[70vw]">
          <div className="inline-flex items-center gap-2 self-start rounded-lg bg-[#0D131A]/88 backdrop-blur-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-heading tabular-nums">
            <MapPin size={13} className="text-primary" />
            <span>13.0827° N, 80.2707° E</span>
          </div>

          <div className="rounded-xl bg-[#0D131A]/90 backdrop-blur-md border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setIssuesOpen((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-heading hover:bg-white/5 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle size={13} className={unackedAlerts.length > 0 ? 'text-danger' : 'text-success'} />
                Issues ({unackedAlerts.length})
              </span>
              {issuesOpen ? <ChevronUp size={14} className="text-muted" /> : <ChevronDown size={14} className="text-muted" />}
            </button>

            {issuesOpen && (
              <div className="px-3 pb-3 pt-1 border-t border-border/70">
                {topIssue ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <SeverityBadge severity={topIssue.severity} />
                      <span className="text-[10px] text-muted">{formatRelativeTime(topIssue.created_at)}</span>
                    </div>
                    <p className="text-xs font-semibold text-heading leading-snug">{topIssue.message}</p>
                    <p className="text-[10px] text-body line-clamp-2">{topIssue.details}</p>
                    {!topIssue.acknowledged && (
                      <button
                        type="button"
                        onClick={() => acknowledgeAlert(topIssue.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-white/5 hover:bg-primary/20 border border-border hover:border-primary/40 px-2 py-1 text-[10px] font-semibold text-heading transition-colors"
                      >
                        <Check size={11} />
                        Acknowledge
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-success">All sensors nominal.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Floating Top-Right: Legend + 3D/2D Mode Switcher */}
        <div className="absolute top-3 right-3 z-20 flex items-start gap-2">
          <div className="hidden md:block rounded-xl bg-[#0D131A]/90 backdrop-blur-md border border-border p-2.5 text-[10px] space-y-1.5 min-w-[125px]">
            <p className="font-semibold text-heading uppercase tracking-wider text-[9px]">Operational Health</p>
            <div className="flex items-center gap-2 text-body"><span className="h-2 w-2 rounded-full bg-success" />Optimal</div>
            <div className="flex items-center gap-2 text-body"><span className="h-2 w-2 rounded-full bg-warning" />Warning</div>
            <div className="flex items-center gap-2 text-body"><span className="h-2 w-2 rounded-full bg-danger" />Critical</div>
            <div className="pt-1 border-t border-border/70 flex items-center gap-2 text-body"><span className="h-2 w-2 rounded-full border border-cyan bg-cyan/20" />Sensor Node</div>
          </div>

          <div className="flex flex-col gap-1.5">
            <a
              href="/digital-twin.html"
              className="rounded-lg bg-[#0D131A]/92 hover:bg-primary hover:text-[#05110A] border border-border hover:border-primary px-2.5 py-1.5 text-[10px] font-bold text-heading text-center transition-all"
              title="Open 3D Digital Twin"
            >
              3D
            </a>
            <span className="rounded-lg bg-primary/20 border border-primary/50 px-2.5 py-1.5 text-[10px] font-bold text-primary text-center">
              2D
            </span>
          </div>
        </div>

        {/* Floating Bottom-Left: Selected Node Live Readout */}
        <div className="absolute bottom-3 left-3 z-20 rounded-xl bg-[#0D131A]/92 backdrop-blur-md border border-border px-3.5 py-2 flex items-center gap-3">
          <div className={cn(
            'h-2.5 w-2.5 rounded-full',
            activeNode.status === 'critical' ? 'bg-danger shadow-[0_0_8px_#EF4444]' : activeNode.status === 'warning' ? 'bg-warning shadow-[0_0_8px_#F59E0B]' : 'bg-success shadow-[0_0_8px_#22C55E]'
          )} />
          <div>
            <p className="text-[11px] font-bold text-heading leading-none">
              {activeNode.label} <span className="font-normal text-muted">• {activeNode.role}</span>
            </p>
            <p className="text-[11px] text-primary font-semibold tabular-nums mt-0.5">{activeNode.metric}</p>
          </div>
        </div>

        {/* Floating Bottom-Center: Interactive Particle Morph Shape Selector */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center gap-1 rounded-xl bg-[#0D131A]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg">
          {MORPH_SHAPES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setMorphShape(s)}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider transition-all',
                morphShape === s
                  ? 'bg-primary text-[#05110A] shadow-[0_0_12px_rgba(34,197,94,0.5)]'
                  : 'text-body hover:text-heading hover:bg-white/5'
              )}
            >
              {s}
            </button>
          ))}
          <span className="mx-0.5 h-4 w-px bg-white/10" />
          <button
            type="button"
            onClick={() => setFxEnabled((v) => !v)}
            className={cn(
              'px-2 py-1 rounded-lg text-[10px] font-bold tracking-wider transition-all',
              fxEnabled ? 'text-cyan bg-cyan-light' : 'text-muted hover:text-heading'
            )}
            title="Toggle particle morphing FX"
          >
            {fxEnabled ? 'FX ON' : 'FX OFF'}
          </button>
        </div>

        {/* Floating Bottom-Right: Map Zoom Controls */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setMapZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
            className="h-7 w-7 rounded-lg bg-[#0D131A]/92 hover:bg-white/10 border border-border text-heading flex items-center justify-center transition-colors"
            title="Zoom in map"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={() => setMapZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
            className="h-7 w-7 rounded-lg bg-[#0D131A]/92 hover:bg-white/10 border border-border text-heading flex items-center justify-center transition-colors"
            title="Zoom out map"
          >
            <Minus size={14} />
          </button>
        </div>
      </div>

      {/* SIGNATURE 5-CARD ACTIVITY OVERVIEW STRIP (Liquid Glass + Tilt + Radial Rings + Segmented Bars) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {/* 1. Wave Height Segmented Bar */}
        <div
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="liquid-glass liquid-glass-tilt rounded-2xl p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-heading">
            <span className="inline-flex items-center gap-1.5"><Waves size={14} className="text-cyan" />Wave Height</span>
            <span className="text-[10px] text-muted">Lim {maxWaveLimit} cm</span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <span className="text-2xl font-bold text-heading tabular-nums">{latest ? latest.wave_height_cm.toFixed(2) : '—'}</span>
              <span className="text-xs text-muted ml-1">cm</span>
            </div>
            <span className="text-[10px] font-semibold text-cyan tabular-nums">
              {latest ? `T ${latest.wave_period_s.toFixed(2)}s` : '—'}
            </span>
          </div>
          <LiveWaveCanvas
            amplitude={latest?.wave_height_cm ?? 3.5}
            color="#00E5FF"
            secondaryColor={wavePct > 80 ? '#F59E0B' : '#2DD4BF'}
            height={28}
          />
          <SegmentedBar percent={wavePct} colorClass={wavePct > 80 ? 'bg-warning' : 'bg-success'} />
        </div>

        {/* 2. Power Output Radial Ring Gauge */}
        <div
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="liquid-glass liquid-glass-tilt rounded-2xl p-4 flex items-center justify-between gap-3"
        >
          <RadialGauge
            percent={powerPct}
            centerTop={latest ? latest.power_w.toFixed(1) : '0.0'}
            centerSub="watts"
            color={powerPct > 85 ? '#EF4444' : powerPct > 65 ? '#F59E0B' : '#00E5FF'}
          />
          <div className="space-y-1.5 text-[11px] flex-1 min-w-0">
            <p className="font-semibold text-heading flex items-center gap-1"><Zap size={13} className="text-warning" />Power Load</p>
            <div className="flex justify-between text-muted"><span>Volt</span><span className="text-heading font-semibold tabular-nums">{latest ? `${latest.voltage_v.toFixed(2)} V` : '—'}</span></div>
            <div className="flex justify-between text-muted"><span>Curr</span><span className="text-heading font-semibold tabular-nums">{latest ? `${latest.current_a.toFixed(2)} A` : '—'}</span></div>
          </div>
        </div>

        {/* 3. Issue Resolution Segmented Bar */}
        <div
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="liquid-glass liquid-glass-tilt rounded-2xl p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-heading">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-success" />Alert Resolution</span>
            <span className="text-[10px] text-muted">{ackedCount}/{alerts.length}</span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-bold text-heading tabular-nums">{resolutionPct}<span className="text-xs text-muted ml-0.5">%</span></span>
            <span className={cn('text-[10px] font-semibold tabular-nums', unackedAlerts.length > 0 ? 'text-danger' : 'text-success')}>
              {unackedAlerts.length} open
            </span>
          </div>
          <SegmentedBar percent={resolutionPct} colorClass={resolutionPct < 50 ? 'bg-danger' : 'bg-success'} />
        </div>

        {/* 4. Connection Quality Radial Ring Gauge */}
        <div
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="liquid-glass liquid-glass-tilt rounded-2xl p-4 flex items-center justify-between gap-3"
        >
          <RadialGauge
            percent={connectionQualityPct}
            centerTop={`${Math.round(connectionQualityPct)}%`}
            centerSub="link"
            color={isOffline ? '#EF4444' : '#2DD4BF'}
          />
          <div className="space-y-1.5 text-[11px] flex-1 min-w-0">
            <p className="font-semibold text-heading flex items-center gap-1"><Wifi size={13} className="text-primary" />Telemetry</p>
            <div className="flex justify-between text-muted"><span>Up</span><span className="text-heading font-semibold tabular-nums">{formatUptime(uptimeSeconds)}</span></div>
            <div className="flex justify-between text-muted"><span>Mode</span><span className="text-primary font-semibold uppercase">{mode}</span></div>
          </div>
        </div>

        {/* 5. Live 3D Digital Twin Visual Preview Tile */}
        <a
          href="/digital-twin.html"
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="group liquid-glass liquid-glass-tilt rounded-2xl border-primary/40 p-4 flex flex-col justify-between relative overflow-hidden min-h-[126px]"
        >
          <img
            src="/images/digital-twin-preview.jpg"
            alt="WaveGuard 3D Digital Twin preview"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55 group-hover:opacity-75 group-hover:scale-110 transition-all duration-500"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030812]/95 via-[#030812]/55 to-[#030812]/35" />
          <div className="relative z-[1] flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/25 border border-primary/45 text-primary px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Interactive 3D
            </span>
            <ArrowRight size={14} className="text-primary transition-transform group-hover:translate-x-1" />
          </div>
          <div className="relative z-[1] mt-3">
            <p className="font-heading text-sm font-bold text-white drop-shadow">Launch Digital Twin</p>
            <p className="text-[11px] text-slate-200 mt-0.5">Island ocean, fish &amp; emergency sim</p>
          </div>
        </a>
      </div>

      {/* ALL 6 ORIGINAL METRIC CARDS (Preserved content + dark glowing sparklines) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-3.5">
        <MetricCard
          label="Wave Height"
          value={latest ? latest.wave_height_cm.toFixed(2) : '—'}
          unit="cm"
          delta={latest && previous ? latest.wave_height_cm - previous.wave_height_cm : null}
          deltaUnit="cm"
          icon={Waves}
          accent="primary"
          sparkline={sparklines.waveHeight}
          loading={loading}
        />
        <MetricCard
          label="Wave Period"
          value={latest ? latest.wave_period_s.toFixed(2) : '—'}
          unit="s"
          delta={latest && previous ? latest.wave_period_s - previous.wave_period_s : null}
          deltaUnit="s"
          icon={Activity}
          accent="primary"
          sparkline={sparklines.wavePeriod}
          loading={loading}
        />
        <MetricCard
          label="Voltage"
          value={latest ? latest.voltage_v.toFixed(2) : '—'}
          unit="V"
          delta={latest && previous ? latest.voltage_v - previous.voltage_v : null}
          deltaUnit="V"
          icon={Zap}
          accent="success"
          sparkline={sparklines.voltage}
          loading={loading}
        />
        <MetricCard
          label="Current"
          value={latest ? latest.current_a.toFixed(2) : '—'}
          unit="A"
          delta={latest && previous ? latest.current_a - previous.current_a : null}
          deltaUnit="A"
          icon={Gauge}
          accent="warning"
          sparkline={sparklines.current}
          loading={loading}
        />
        <MetricCard
          label="Power"
          value={latest ? latest.power_w.toFixed(2) : '—'}
          unit="W"
          delta={latest && previous ? latest.power_w - previous.power_w : null}
          deltaUnit="W"
          icon={BatteryCharging}
          accent="success"
          sparkline={sparklines.power}
          loading={loading}
        />
        <MetricCard
          label="Device Status"
          value={statusLabel}
          statusText={isOffline ? 'No signal >10s' : 'Protection Armed'}
          icon={ShieldCheck}
          accent={statusAccent}
          loading={loading}
        />
      </div>

      {/* Interactive 3D Ocean Showroom & Explorer Visual Portal Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <a
          href="/digital-twin.html"
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="group liquid-glass liquid-glass-tilt rounded-2xl h-[168px] p-5 flex flex-col justify-between relative overflow-hidden border-primary/30"
        >
          <img
            src="/images/digital-twin-preview.jpg"
            alt="WaveGuard white buoy & submerged induction coil"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-65 group-hover:opacity-85 group-hover:scale-105 transition-all duration-700"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#030812]/95 via-[#030812]/60 to-transparent" />
          <div className="relative z-[1] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/20 border border-primary/45 text-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
              <Waves size={12} /> 3D Digital Twin
            </span>
            <span className="text-[10px] font-semibold text-warning bg-warning-light border border-warning/30 rounded-full px-2 py-0.5">
              Island • Reef • Ship
            </span>
          </div>
          <div className="relative z-[1] max-w-sm">
            <p className="font-heading text-lg font-bold text-white leading-tight">
              Ocean Simulation &amp; Emergency Lab
            </p>
            <p className="text-xs text-slate-200 mt-1">
              Lighthouse island, clownfish &amp; cyan fish schools, BMS, GPS drift, faults &amp; cutoff relay.
            </p>
          </div>
        </a>

        <a
          href="/explorer.html"
          onMouseMove={stripGlass.onMouseMove}
          onMouseLeave={stripGlass.onMouseLeave}
          className="group liquid-glass liquid-glass-tilt rounded-2xl h-[168px] p-5 flex flex-col justify-between relative overflow-hidden border-ocean-royal/35"
        >
          <img
            src="/images/sensor-cutaway-preview.jpg"
            alt="WaveGuard futuristic cross-section sensor architecture cutaway"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 group-hover:scale-105 transition-all duration-700"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#030812]/95 via-[#030812]/60 to-transparent" />
          <div className="relative z-[1] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-indigo/20 border border-ocean-indigo/45 text-ocean-indigo px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
              <Compass size={12} /> 360° Explorer
            </span>
            <span className="text-[10px] font-semibold text-success bg-success-light border border-success/30 rounded-full px-2 py-0.5">
              14 Clickable Parts
            </span>
          </div>
          <div className="relative z-[1] max-w-sm">
            <p className="font-heading text-lg font-bold text-white leading-tight">
              Interactive Engineering Showroom
            </p>
            <p className="text-xs text-slate-200 mt-1">
              Click any sensor, coil, magnet, ESP32 or cable to inspect animated paths &amp; principles.
            </p>
          </div>
        </a>
      </div>

      {/* Main Analytics Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          className="xl:col-span-7"
          title="Wave & Power Analytics"
          subtitle="Ultrasonic wave height (cm) vs. DC generator power output (W)"
          action={
            <div className="inline-flex rounded-xl bg-surface-2 p-1 border border-border">
              {TIME_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all',
                    range === r
                      ? 'bg-primary text-[#05110A] shadow-sm'
                      : 'text-body hover:text-heading'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          }
        >
          <div className="flex items-center gap-5 mb-2 text-[11px] text-body">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan" />
              Wave Height (cm)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-success" />
              Power Output (W)
            </span>
          </div>
          <WavePowerChart data={telemetry} range={range} height={275} />
        </Card>

        <Card
          className="xl:col-span-5"
          title="Buoy Motion"
          subtitle="MPU6050 vertical acceleration (m/s²) and tilt angle (°)"
        >
          <div className="flex items-center gap-5 mb-2 text-[11px] text-body">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan" />
              Accel Z (m/s²)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-warning" />
              Tilt (°)
            </span>
          </div>
          <BuoyMotionChart data={telemetry} height={275} />
        </Card>
      </div>

      {/* SIGNATURE DUAL-DIRECTION EVENT TIMELINE BAR CHART */}
      <Card
        title="Collection & Threshold Timeline"
        subtitle="Generated power samples above baseline vs. over-limit wave/power events below"
        action={
          <div className="flex items-center gap-3 text-[10px] font-medium text-muted">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[2px] bg-slate-400" />Collected</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[2px] bg-success" />Optimal</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[2px] bg-danger" />Issue</span>
          </div>
        }
      >
        <div style={{ width: '100%', height: 185 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timelineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} stackOffset="sign">
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2936" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={{ stroke: '#1E2936' }}
                minTickGap={24}
              />
              <YAxis tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke="#334155" strokeWidth={1.2} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0D131A',
                  borderColor: '#2A3747',
                  borderRadius: '10px',
                  fontSize: '11px',
                  color: '#F1F5F9',
                }}
              />
              <Bar dataKey="power" name="Power (W)" stackId="s" radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false}>
                {timelineData.map((entry, idx) => (
                  <Cell
                    key={`p-${idx}`}
                    fill={entry.issue < 0 ? '#64748B' : entry.power > 6 ? '#00E5FF' : '#0EA5E9'}
                  />
                ))}
              </Bar>
              <Bar dataKey="issue" name="Alert Event" stackId="s" radius={[0, 0, 3, 3]} fill="#EF4444" maxBarSize={14} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Bottom Grid: Recent Alerts, Device Overview, Quick Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Alerts */}
        <Card
          className="lg:col-span-5"
          title="Recent Alerts"
          subtitle="Threshold & protection events"
          action={
            <div className="flex items-center gap-2.5">
              {unackedAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={handleAckAll}
                  className="text-[11px] font-semibold text-body hover:text-heading transition-colors"
                >
                  Ack all
                </button>
              )}
              <Link to="/alerts" className="text-[11px] font-semibold text-primary hover:underline">
                View all
              </Link>
            </div>
          }
        >
          {recentAlerts.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No alerts recorded"
              description="All sensor channels are operating within configured safety limits."
            />
          ) : (
            <div className="space-y-2.5">
              {recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={cn(
                    'rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors',
                    alert.acknowledged
                      ? 'border-border/70 bg-surface-2/40 opacity-65'
                      : 'border-border bg-surface-2 hover:border-white/20'
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-[10px] text-muted">
                        {formatDateTime(alert.created_at)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-heading mt-1.5 truncate">
                      {alert.message}
                    </p>
                    {alert.details && (
                      <p className="text-xs text-body mt-0.5 line-clamp-2">{alert.details}</p>
                    )}
                  </div>
                  {!alert.acknowledged ? (
                    <button
                      type="button"
                      onClick={() => acknowledgeAlert(alert.id)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-primary-light hover:text-primary hover:border-primary/40 transition-colors"
                    >
                      <Check size={13} strokeWidth={2} />
                      Ack
                    </button>
                  ) : (
                    <span className="shrink-0 text-[11px] font-medium text-muted">Acked</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Device Overview */}
        <Card
          className="lg:col-span-3"
          title="Device Overview"
          subtitle="Hardware link diagnostics"
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Wifi size={15} strokeWidth={1.8} className="text-primary" />
                Connection Quality
              </span>
              <span className="text-sm font-semibold text-heading tabular-nums">
                {connectionQualityPct.toFixed(1)}%
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Activity size={15} strokeWidth={1.8} className="text-success" />
                Session Uptime
              </span>
              <span className="text-sm font-semibold text-heading tabular-nums">
                {formatUptime(uptimeSeconds)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <ShieldCheck size={15} strokeWidth={1.8} className="text-cyan" />
                Last Telemetry
              </span>
              <span className="text-xs font-semibold text-heading">
                {formatRelativeTime(lastUpdatedAt)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Database size={15} strokeWidth={1.8} className="text-primary" />
                Data Source
              </span>
              <span className="inline-flex items-center rounded-full bg-primary-light border border-primary/25 text-primary px-2.5 py-0.5 text-[10px] font-semibold">
                {mode === 'live' ? 'Supabase Realtime' : 'Mock Simulator'}
              </span>
            </div>

            <div className="rounded-xl bg-surface-2 border border-border p-3 text-xs text-body leading-relaxed space-y-2">
              <span className="font-semibold text-heading block">Live Signal &amp; Power Bus</span>
              <EnergyFlowCanvas powerW={latest?.power_w ?? 0} active={!isOffline} />
              <p className="text-[11px] text-muted">
                ESP32 • HC-SR04 Ultrasonic • MPU6050 IMU • INA219 Power Monitor
              </p>
            </div>
          </div>
        </Card>

        {/* Quick Notes Panel */}
        <Card
          className="lg:col-span-4"
          title="Quick Report"
          subtitle="Lab observations & sensor snapshots"
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-[#05110A] hover:bg-primary-hover transition-colors"
              >
                <Plus size={13} strokeWidth={2.2} />
                Add Note
              </button>
              <Link to="/notes" className="text-[11px] font-semibold text-primary hover:underline">
                All
              </Link>
            </div>
          }
        >
          {showNoteForm && (
            <form
              onSubmit={handleQuickAddNote}
              className="mb-4 rounded-xl border border-primary/30 bg-primary-light p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <select
                  value={quickCategory}
                  onChange={(e) => setQuickCategory(e.target.value as NoteCategory)}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-heading focus:outline-none focus:border-primary"
                >
                  <option value="Observation">Observation</option>
                  <option value="Testing">Testing</option>
                  <option value="Issue">Issue</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-body cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSnapshot}
                    onChange={(e) => setIncludeSnapshot(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  Attach live snapshot
                </label>
              </div>
              <input
                type="text"
                required
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-heading placeholder:text-muted focus:outline-none focus:border-primary"
              />
              <textarea
                required
                rows={2}
                value={quickBody}
                onChange={(e) => setQuickBody(e.target.value)}
                placeholder="Record experiment observation..."
                className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-heading placeholder:text-muted focus:outline-none focus:border-primary resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoteForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-body hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-[#05110A] hover:bg-primary-hover disabled:opacity-60"
                >
                  {savingNote ? 'Saving...' : 'Save Note'}
                </button>
              </div>
            </form>
          )}

          {recentNotes.length === 0 ? (
            <EmptyState
              icon={NotebookPen}
              title="No report entries yet"
              description="Capture observations and sensor snapshots during tank testing."
            />
          ) : (
            <div className="space-y-2.5">
              {recentNotes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl border border-border bg-surface-2 hover:border-white/20 p-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-surface border border-border px-2 py-0.5 text-[10px] font-medium text-heading">
                      {note.category}
                    </span>
                    <span className="text-[10px] text-muted">
                      {formatRelativeTime(note.created_at)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-heading mt-1.5">{note.title}</p>
                  <p className="text-xs text-body mt-0.5 line-clamp-2">{note.body}</p>
                  {note.sensor_snapshot && (
                    <p className="text-[10px] font-semibold text-primary mt-2 tabular-nums">
                      Snapshot: {note.sensor_snapshot.wave_height_cm} cm •{' '}
                      {note.sensor_snapshot.power_w} W • {note.sensor_snapshot.voltage_v} V
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
