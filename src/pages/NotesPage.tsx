import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Edit2,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../contexts/AuthContext';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import {
  downloadLabReportCsv,
  downloadLabReportHtml,
  printLabReportPdf,
} from '../lib/reportGenerator';
import { cn, formatDateTime } from '../lib/utils';
import type { NoteCategory, NoteItem } from '../types/waveguard';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

const CATEGORIES: NoteCategory[] = ['Observation', 'Testing', 'Issue', 'Maintenance'];

const CATEGORY_BADGE: Record<NoteCategory, string> = {
  Observation: 'bg-primary-light text-primary border-primary/20',
  Testing: 'bg-success-light text-success border-success/20',
  Issue: 'bg-danger-light text-danger border-danger/20',
  Maintenance: 'bg-warning-light text-warning border-warning/25',
};

export const NotesPage: React.FC = () => {
  const { user } = useAuth();
  const {
    notes,
    telemetry,
    alerts,
    selectedDeviceId,
    mode,
    latest,
    addNote,
    editNote,
    removeNote,
    searchQuery,
  } = useWaveGuard();
  const [categoryFilter, setCategoryFilter] = useState<'All' | NoteCategory>('All');
  const [localSearch, setLocalSearch] = useState('');

  // Lab Technician Report Download state (time duration picker + operator stamp)
  const [reportPreset, setReportPreset] = useState<'15m' | '1h' | '6h' | '24h' | 'all' | 'custom'>('1h');
  const [reportFrom, setReportFrom] = useState(() =>
    toLocalInputValue(new Date(Date.now() - 3600 * 1000))
  );
  const [reportTo, setReportTo] = useState(() => toLocalInputValue(new Date()));
  const [incTelemetry, setIncTelemetry] = useState(true);
  const [incNotes, setIncNotes] = useState(true);
  const [incAlerts, setIncAlerts] = useState(true);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const applyPreset = (preset: '15m' | '1h' | '6h' | '24h' | 'all') => {
    setReportPreset(preset);
    const now = new Date();
    setReportTo(toLocalInputValue(now));
    if (preset === 'all') {
      const oldest = telemetry.length
        ? new Date(Math.min(...telemetry.map((t) => new Date(t.created_at).getTime())))
        : new Date(now.getTime() - 24 * 3600 * 1000);
      setReportFrom(toLocalInputValue(oldest));
      return;
    }
    const ms =
      preset === '15m'
        ? 15 * 60 * 1000
        : preset === '1h'
        ? 3600 * 1000
        : preset === '6h'
        ? 6 * 3600 * 1000
        : 24 * 3600 * 1000;
    setReportFrom(toLocalInputValue(new Date(now.getTime() - ms)));
  };

  const reportFiltered = useMemo(() => {
    const fromMs = reportFrom ? new Date(reportFrom).getTime() : 0;
    const toMs = reportTo ? new Date(reportTo).getTime() : Number.MAX_SAFE_INTEGER;
    const inRange = (iso: string) => {
      const ts = new Date(iso).getTime();
      if (!Number.isFinite(ts)) return false;
      return ts >= fromMs && ts <= toMs;
    };
    return {
      fromIso: new Date(fromMs || Date.now() - 3600 * 1000).toISOString(),
      toIso: new Date(Number.isFinite(toMs) && toMs < Number.MAX_SAFE_INTEGER ? toMs : Date.now()).toISOString(),
      telemetry: reportPreset === 'all' ? telemetry : telemetry.filter((t) => inRange(t.created_at)),
      alerts: reportPreset === 'all' ? alerts : alerts.filter((a) => inRange(a.created_at)),
      notes: reportPreset === 'all' ? notes : notes.filter((n) => inRange(n.created_at)),
    };
  }, [alerts, notes, reportFrom, reportPreset, reportTo, telemetry]);

  const handleDownloadReport = (format: 'pdf' | 'html' | 'csv') => {
    const payload = {
      user,
      deviceId: selectedDeviceId,
      mode,
      fromIso: reportFiltered.fromIso,
      toIso: reportFiltered.toIso,
      telemetry: reportFiltered.telemetry,
      alerts: reportFiltered.alerts,
      notes: reportFiltered.notes,
      includeTelemetryRows: incTelemetry,
      includeAlerts: incAlerts,
      includeNotes: incNotes,
    };
    const rptId =
      format === 'pdf'
        ? printLabReportPdf(payload)
        : format === 'html'
        ? downloadLabReportHtml(payload)
        : downloadLabReportCsv(payload);
    setReportFeedback(
      `Generated ${rptId} for ${user?.name || 'Lab Technician'} (ID: ${user?.id || 'N/A'}) — ${reportFiltered.telemetry.length} samples, ${reportFiltered.notes.length} notes, ${reportFiltered.alerts.length} alerts.`
    );
  };

  // Modal / Form state
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoteCategory>('Observation');
  const [includeSnapshot, setIncludeSnapshot] = useState(true);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingNote(null);
    setTitle('');
    setBody('');
    setCategory('Observation');
    setIncludeSnapshot(true);
    setShowModal(true);
  };

  const openEdit = (note: NoteItem) => {
    setEditingNote(note);
    setTitle(note.title);
    setBody(note.body);
    setCategory(note.category);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      if (editingNote) {
        await editNote(editingNote.id, {
          title: title.trim(),
          body: body.trim(),
          category,
        });
      } else {
        await addNote({
          title: title.trim(),
          body: body.trim(),
          category,
          includeSnapshot,
        });
      }
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return notes.filter((n) => {
      if (categoryFilter !== 'All' && n.category !== categoryFilter) return false;
      if (q) {
        const match =
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [notes, categoryFilter, localSearch, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            Report &amp; Lab Notes
          </h1>
          <p className="text-sm text-body mt-1">
            Document tank tests, calibration runs, issues, and maintenance with optional sensor
            snapshots.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors shadow-sm self-start"
        >
          <Plus size={17} strokeWidth={1.8} />
          New Note
        </button>
      </div>

      {/* Lab Technician Report Generator (Account Name, ID & Time Duration) */}
      <Card
        title="Lab Technician Report Download"
        subtitle="Export filtered telemetry, alerts, and experiment notes for any chosen time duration — stamped with your Account Name, Account ID, Device ID, and Report ID."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light border border-primary/35 px-2.5 py-1 text-[11px] font-semibold text-primary">
            <User size={14} />
            {user?.name || 'Lab Technician'}
          </span>
        }
      >
        <div className="space-y-4">
          {/* Operator Identity Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-surface-2 border border-border px-3 py-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                Account Name
              </span>
              <span className="font-bold text-heading">{user?.name || 'Unknown Account'}</span>
            </div>
            <div className="rounded-xl bg-surface-2 border border-border px-3 py-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                Account / Technician ID
              </span>
              <span className="font-mono font-bold text-primary break-all">{user?.id || 'N/A'}</span>
            </div>
            <div className="rounded-xl bg-surface-2 border border-border px-3 py-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                Device ID &amp; Mode
              </span>
              <span className="font-mono font-bold text-heading">
                {selectedDeviceId} • {mode === 'live' ? 'LIVE' : 'SIMULATED'}
              </span>
            </div>
          </div>

          {/* Time Duration Presets & Custom From/To */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted mr-1">
              <Calendar size={14} />
              Time Duration:
            </span>
            {(
              [
                ['15m', 'Last 15m'],
                ['1h', 'Last 1h'],
                ['6h', 'Last 6h'],
                ['24h', 'Last 24h'],
                ['all', 'All Data'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  reportPreset === k
                    ? 'bg-primary text-[#030A14] border-primary'
                    : 'bg-bg text-body border-border hover:border-primary/40 hover:text-heading'
                )}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
                From (Date &amp; Time)
              </label>
              <input
                type="datetime-local"
                value={reportFrom}
                onChange={(e) => {
                  setReportFrom(e.target.value);
                  setReportPreset('custom');
                }}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-heading focus:border-primary focus:outline-none"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
                To (Date &amp; Time)
              </label>
              <input
                type="datetime-local"
                value={reportTo}
                onChange={(e) => {
                  setReportTo(e.target.value);
                  setReportPreset('custom');
                }}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-heading focus:border-primary focus:outline-none"
              />
            </div>
            <div className="md:col-span-4 flex flex-wrap items-center gap-3 text-xs text-body pb-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incTelemetry}
                  onChange={(e) => setIncTelemetry(e.target.checked)}
                  className="accent-primary"
                />
                <span>Telemetry ({reportFiltered.telemetry.length})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incNotes}
                  onChange={(e) => setIncNotes(e.target.checked)}
                  className="accent-primary"
                />
                <span>Notes ({reportFiltered.notes.length})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incAlerts}
                  onChange={(e) => setIncAlerts(e.target.checked)}
                  className="accent-primary"
                />
                <span>Alerts ({reportFiltered.alerts.length})</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleDownloadReport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover transition-colors"
            >
              <Download size={15} />
              Print / Save PDF Report
            </button>
            <button
              type="button"
              onClick={() => handleDownloadReport('html')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-surface-2 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
            >
              <Download size={15} />
              Download HTML Report
            </button>
            <button
              type="button"
              onClick={() => handleDownloadReport('csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-success/40 bg-success-light px-3.5 py-2 text-xs font-semibold text-success hover:bg-success/20 transition-colors"
            >
              <Download size={15} />
              Download CSV Data
            </button>
          </div>

          {reportFeedback && (
            <p className="rounded-xl border border-primary/35 bg-primary-light px-3 py-2 text-[11px] font-medium text-heading">
              {reportFeedback}
            </p>
          )}
        </div>
      </Card>

      {/* Filter & Search Bar */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors',
                  categoryFilter === cat
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg text-body border-border hover:text-heading'
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              size={16}
              strokeWidth={1.8}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter report notes..."
              className="w-full rounded-xl border border-border bg-bg pl-9 pr-3 py-2 text-xs text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <Card>
          <EmptyState
            icon={NotebookPen}
            title="No experiment notes found"
            description="Create a note to record observations or capture a live sensor snapshot."
            action={
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
              >
                <Plus size={15} strokeWidth={1.8} />
                Add First Note
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredNotes.map((note) => (
            <Card key={note.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                      CATEGORY_BADGE[note.category]
                    )}
                  >
                    {note.category}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(note)}
                      aria-label="Edit note"
                      className="rounded-lg p-1.5 text-muted hover:text-primary hover:bg-primary-light transition-colors"
                    >
                      <Edit2 size={15} strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeNote(note.id)}
                      aria-label="Delete note"
                      className="rounded-lg p-1.5 text-muted hover:text-danger hover:bg-danger-light transition-colors"
                    >
                      <Trash2 size={15} strokeWidth={1.8} />
                    </button>
                  </div>
                </div>

                <h3 className="font-heading text-base font-semibold text-heading mt-3">
                  {note.title}
                </h3>
                <p className="text-sm text-body mt-1.5 leading-relaxed whitespace-pre-line">
                  {note.body}
                </p>

                {note.sensor_snapshot && (
                  <div className="mt-4 rounded-xl bg-bg border border-border p-3">
                    <p className="text-[11px] font-semibold text-heading uppercase tracking-wider mb-1.5">
                      Sensor Snapshot
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-muted block text-[11px]">Wave</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.wave_height_cm} cm
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Power</span>
                        <span className="font-semibold text-success">
                          {note.sensor_snapshot.power_w} W
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Voltage</span>
                        <span className="font-semibold text-primary">
                          {note.sensor_snapshot.voltage_v} V
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Current</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.current_a} A
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Tilt</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.tilt_deg}°
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Period</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.wave_period_s} s
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-border/70 flex items-center justify-between text-[11px] text-muted">
                <span>Created {formatDateTime(note.created_at)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-heading/35 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl bg-surface border border-border shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-heading">
                {editingNote ? 'Edit Note' : 'New Experiment Note'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-muted hover:text-heading"
              >
                <X size={18} strokeWidth={1.8} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NoteCategory)}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading focus:border-primary focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., High-swell generator efficiency run"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">
                  Observations
                </label>
                <textarea
                  required
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Describe test conditions, buoy behavior, or hardware adjustments..."
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none resize-none"
                />
              </div>

              {!editingNote && (
                <label className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-heading block">
                      Attach live sensor snapshot
                    </span>
                    <span className="text-[11px] text-muted">
                      {latest
                        ? `Current: ${latest.wave_height_cm} cm, ${latest.voltage_v} V, ${latest.power_w} W`
                        : 'No live reading available'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeSnapshot}
                    onChange={(e) => setIncludeSnapshot(e.target.checked)}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  />
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-body hover:bg-bg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingNote ? 'Save Changes' : 'Create Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
