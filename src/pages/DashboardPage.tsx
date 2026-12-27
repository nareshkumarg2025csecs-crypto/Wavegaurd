import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BatteryCharging,
  Bell,
  Box,
  Check,
  Compass,
  Database,
  Gauge,
  NotebookPen,
  Plus,
  ShieldCheck,
  Waves,
  Wifi,
  Zap,
  ArrowRight,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { MetricCard } from '../components/ui/MetricCard';
import { DeviceStatusBadge, SeverityBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { WavePowerChart } from '../components/charts/WavePowerChart';
import { BuoyMotionChart } from '../components/charts/BuoyMotionChart';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatDateTime, formatRelativeTime, formatUptime } from '../lib/utils';
import type { NoteCategory, TimeRange } from '../types/waveguard';

const TIME_RANGES: TimeRange[] = ['1h', '6h', '12h', '24h'];

export const DashboardPage: React.FC = () => {
  const {
    selectedDeviceId,
    telemetry,
    latest,
    previous,
    alerts,
    notes,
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
  const recentNotes = useMemo(() => notes.slice(0, 3), [notes]);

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
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <div className="rounded-2xl bg-surface border border-border shadow-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-primary-light text-primary px-2.5 py-0.5 text-xs font-semibold">
              {selectedDeviceId}
            </span>
            <DeviceStatusBadge status={deviceStatus} />
            <span className="text-xs text-muted">
              Updated {formatRelativeTime(lastUpdatedAt)}
            </span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight mt-2">
            Wave Energy Converter Telemetry
          </h1>
          <p className="text-sm text-body mt-1 max-w-2xl">
            Real-time monitoring and over-limit protection for the floating buoy, DC motor
            generator, ultrasonic wave sensor, and MPU6050 IMU.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowNoteForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors shadow-sm"
          >
            <Plus size={17} strokeWidth={1.8} />
            Add Note
          </button>
          <a
            href="/digital-twin.html"
            className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary-light px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/15 transition-colors"
          >
            <Box size={16} strokeWidth={1.8} />
            3D Digital Twin
          </a>
          <a
            href="/explorer.html"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-bg px-4 py-2.5 text-sm font-semibold text-heading hover:bg-primary-light/60 hover:text-primary transition-colors"
          >
            <Compass size={16} strokeWidth={1.8} />
            3D Explorer
          </a>
          <Link
            to="/analytics"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-bg px-4 py-2.5 text-sm font-semibold text-heading hover:bg-slate-100 transition-colors"
          >
            Analytics
            <ArrowRight size={16} strokeWidth={1.8} />
          </Link>
        </div>
      </div>

      {/* 6 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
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

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card
          className="xl:col-span-7"
          title="Wave & Power Analytics"
          subtitle="Ultrasonic wave height (cm) vs. DC generator power output (W)"
          action={
            <div className="inline-flex rounded-xl bg-bg p-1 border border-border">
              {TIME_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors',
                    range === r
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-body hover:text-heading'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          }
        >
          <div className="flex items-center gap-5 mb-2 text-xs text-body">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
              Wave Height (cm)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-success" />
              Power Output (W)
            </span>
          </div>
          <WavePowerChart data={telemetry} range={range} height={290} />
        </Card>

        <Card
          className="xl:col-span-5"
          title="Buoy Motion"
          subtitle="MPU6050 vertical acceleration (m/s²) and tilt angle (°)"
        >
          <div className="flex items-center gap-5 mb-2 text-xs text-body">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
              Accel Z (m/s²)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-warning" />
              Tilt (°)
            </span>
          </div>
          <BuoyMotionChart data={telemetry} height={290} />
        </Card>
      </div>

      {/* Bottom Grid: Recent Alerts, Device Overview, Quick Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Alerts */}
        <Card
          className="lg:col-span-5"
          title="Recent Alerts"
          subtitle="Threshold & protection events"
          action={
            <Link to="/alerts" className="text-xs font-semibold text-primary hover:underline">
              View all
            </Link>
          }
        >
          {recentAlerts.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No alerts recorded"
              description="All sensor channels are operating within configured safety limits."
            />
          ) : (
            <div className="space-y-3">
              {recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-border bg-bg/60 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-[11px] text-muted">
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
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-primary-light hover:text-primary transition-colors"
                    >
                      <Check size={14} strokeWidth={1.8} />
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
          <div className="space-y-4">
            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Wifi size={16} strokeWidth={1.8} className="text-primary" />
                Connection Quality
              </span>
              <span className="text-sm font-semibold text-heading tabular-nums">
                {connectionQualityPct.toFixed(1)}%
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Activity size={16} strokeWidth={1.8} className="text-success" />
                Session Uptime
              </span>
              <span className="text-sm font-semibold text-heading tabular-nums">
                {formatUptime(uptimeSeconds)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/70">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <ShieldCheck size={16} strokeWidth={1.8} className="text-primary" />
                Last Telemetry
              </span>
              <span className="text-xs font-semibold text-heading">
                {formatRelativeTime(lastUpdatedAt)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2 text-xs font-medium text-body">
                <Database size={16} strokeWidth={1.8} className="text-primary" />
                Data Source
              </span>
              <span className="inline-flex items-center rounded-full bg-primary-light text-primary px-2.5 py-0.5 text-xs font-semibold">
                {mode === 'live' ? 'Supabase Realtime' : 'Mock Simulator'}
              </span>
            </div>

            <div className="rounded-xl bg-bg border border-border p-3 text-xs text-body leading-relaxed">
              <span className="font-semibold text-heading block mb-0.5">Sensor Suite</span>
              ESP32 • HC-SR04 Ultrasonic • MPU6050 IMU • INA219 Power Monitor
            </div>
          </div>
        </Card>

        {/* Quick Notes Panel */}
        <Card
          className="lg:col-span-4"
          title="Quick Notes"
          subtitle="Lab observations & sensor snapshots"
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover transition-colors"
              >
                <Plus size={14} strokeWidth={1.8} />
                Add Note
              </button>
              <Link to="/notes" className="text-xs font-semibold text-primary hover:underline">
                All
              </Link>
            </div>
          }
        >
          {showNoteForm && (
            <form
              onSubmit={handleQuickAddNote}
              className="mb-4 rounded-xl border border-primary/25 bg-primary-light/30 p-3.5 space-y-2.5"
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
                    className="rounded border-border text-primary focus:ring-primary"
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
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-body hover:bg-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {savingNote ? 'Saving...' : 'Save Note'}
                </button>
              </div>
            </form>
          )}

          {recentNotes.length === 0 ? (
            <EmptyState
              icon={NotebookPen}
              title="No notes yet"
              description="Capture observations and sensor snapshots during tank testing."
            />
          ) : (
            <div className="space-y-3">
              {recentNotes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl border border-border bg-bg/60 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-surface border border-border px-2 py-0.5 text-[11px] font-medium text-heading">
                      {note.category}
                    </span>
                    <span className="text-[11px] text-muted">
                      {formatRelativeTime(note.created_at)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-heading mt-1.5">{note.title}</p>
                  <p className="text-xs text-body mt-0.5 line-clamp-2">{note.body}</p>
                  {note.sensor_snapshot && (
                    <p className="text-[11px] font-medium text-primary mt-2 tabular-nums">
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
