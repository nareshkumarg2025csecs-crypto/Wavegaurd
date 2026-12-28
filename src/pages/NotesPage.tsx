import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  X,
} from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { MobileAppCard } from '../components/MobileAppCard';
import { MARITIME_PORTS } from '../components/portsCatalog';
import { useAuth } from '../contexts/AuthContext';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { getPortByCode, getPortSymbolDataUri } from '../lib/portSymbols';
import {
  buildReportId,
  computeSummarySnapshot,
  downloadLabReportCsv,
  downloadLabReportHtml,
  printLabReportPdf,
  type ReportVerificationRecord,
} from '../lib/reportGenerator';
import { cn, formatDateTime } from '../lib/utils';
import type { NoteCategory, NoteItem } from '../types/waveguard';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8008';

interface LabEngineer {
  engineer_id: string;
  name: string;
  role: string;
}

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
  const [reportPortCode, setReportPortCode] = useState('INMAA');
  const [activeReport, setActiveReport] = useState<ReportVerificationRecord | null>(null);
  const [savedReports, setSavedReports] = useState<ReportVerificationRecord[]>([]);
  const [engineers, setEngineers] = useState<LabEngineer[]>([]);
  const [approverId, setApproverId] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [sigBusy, setSigBusy] = useState(false);
  const [sigError, setSigError] = useState<string | null>(null);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const selectedPortObj = useMemo(() => getPortByCode(reportPortCode), [reportPortCode]);
  const selectedPortCrestUri = useMemo(
    () => getPortSymbolDataUri(reportPortCode, '#38BDF8'),
    [reportPortCode]
  );

  const loadReportsAudit = useCallback(async () => {
    try {
      const [rRes, eRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/reports?limit=25`).then((r) => r.json()).catch(() => null),
        fetch(`${API_BASE}/api/v1/reports/engineers`).then((r) => r.json()).catch(() => null),
      ]);
      if (rRes?.ok && Array.isArray(rRes.reports)) setSavedReports(rRes.reports);
      if (eRes?.ok && Array.isArray(eRes.engineers)) setEngineers(eRes.engineers);
    } catch {
      // Backend offline handled gracefully on explicit action
    }
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      void loadReportsAudit();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [loadReportsAudit]);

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

  const handleRegisterReport = async () => {
    setSigBusy(true);
    setSigError(null);
    const newId = buildReportId();
    try {
      const resp = await fetch(`${API_BASE}/api/v1/reports/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          report_id: newId,
          device_id: selectedDeviceId,
          port_code: selectedPortObj.code,
          port_name: selectedPortObj.name,
          data_mode: mode,
          from_iso: reportFiltered.fromIso,
          to_iso: reportFiltered.toIso,
          telemetry_count: reportFiltered.telemetry.length,
          notes_count: reportFiltered.notes.length,
          alerts_count: reportFiltered.alerts.length,
          prepared_by_id: user?.id || 'UNKNOWN',
          prepared_by_name: user?.name || 'Lab Technician',
          summary_snapshot: computeSummarySnapshot(reportFiltered.telemetry),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.detail || `HTTP ${resp.status}`);
      }
      setActiveReport(data.report as ReportVerificationRecord);
      setReportFeedback(
        `Registered ${data.report.report_id} in MySQL as PENDING (${selectedPortObj.code} watermark). Enter an authorized Lab Engineer ID below to approve & apply the green verified seal.`
      );
      void loadReportsAudit();
    } catch (err) {
      setSigError(err instanceof Error ? err.message : 'Could not register report in MySQL.');
    } finally {
      setSigBusy(false);
    }
  };

  const handleApproveReport = async () => {
    if (!activeReport) {
      setSigError('Register a report in MySQL first before approving.');
      return;
    }
    if (!approverId.trim()) {
      setSigError('Enter an authorized Lab Engineer ID (or your registered Account ID).');
      return;
    }
    setSigBusy(true);
    setSigError(null);
    try {
      const resp = await fetch(`${API_BASE}/api/v1/reports/${encodeURIComponent(activeReport.report_id)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approver_id: approverId.trim(),
          approval_note: approvalNote.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.detail || `Approval rejected (HTTP ${resp.status})`);
      }
      setActiveReport(data.report as ReportVerificationRecord);
      setApprovalNote('');
      setReportFeedback(
        `VERIFIED: ${data.report.report_id} digitally signed by ${data.report.approved_by_name} (${data.report.approved_by_engineer_id}) and saved to MySQL.`
      );
      void loadReportsAudit();
    } catch (err) {
      setSigError(err instanceof Error ? err.message : 'Digital verification denied.');
    } finally {
      setSigBusy(false);
    }
  };

  const handleVerifySignatureHash = async (reportId: string) => {
    setSigBusy(true);
    setSigError(null);
    try {
      const resp = await fetch(`${API_BASE}/api/v1/reports/${encodeURIComponent(reportId)}/verify-status`);
      const data = await resp.json();
      if (!resp.ok || !data?.ok) throw new Error(data?.detail || `HTTP ${resp.status}`);
      setActiveReport(data.report as ReportVerificationRecord);
      if (data.report?.port_code) setReportPortCode(data.report.port_code);
      setReportFeedback(
        data.signature_valid
          ? `Cryptographic HMAC-SHA256 signature VALID for ${reportId} (verified by ${data.report.approved_by_engineer_id} at ${data.report.verified_at}).`
          : `Report ${reportId} is ${data.approval_status} — no valid digital signature yet.`
      );
    } catch (err) {
      setSigError(err instanceof Error ? err.message : 'Signature check failed.');
    } finally {
      setSigBusy(false);
    }
  };

  const handleDownloadReport = (format: 'pdf' | 'html' | 'csv') => {
    const useActive = activeReport;
    const payload = {
      reportId: useActive?.report_id,
      portCode: useActive?.port_code || reportPortCode,
      verification: useActive,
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
    const verifiedTag =
      useActive?.approval_status === 'VERIFIED' && useActive?.signature_hmac
        ? '✓ VERIFIED GREEN SEAL'
        : 'PENDING (No green tick)';
    setReportFeedback(
      `Exported ${rptId} [${verifiedTag}] with ${payload.portCode} watermark for ${user?.name || 'Lab Technician'} (${reportFiltered.telemetry.length} samples, ${reportFiltered.notes.length} notes, ${reportFiltered.alerts.length} alerts).`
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

      {/* Lab Technician Report Generator (Port Watermark + Verified Digital Signature in MySQL) */}
      <Card
        title="Lab Technician Report Download & Digital Verification"
        subtitle="Stamp every report with the selected real Port Symbol crest watermark on the back side of each page, record it in MySQL with exact timestamps, and apply the GREEN VERIFIED TICK only after an authorized Lab Engineer approves using their ID."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {activeReport?.approval_status === 'VERIFIED' && activeReport.signature_hmac ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/60 px-2.5 py-1 text-[11px] font-bold text-emerald-300 shadow-[0_0_16px_-4px_rgba(16,185,129,0.65)]">
                <CheckCircle2 size={14} className="text-emerald-400" />
                VERIFIED • {activeReport.approved_by_engineer_id}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/45 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                <Clock size={14} />
                {activeReport ? 'PENDING APPROVAL' : 'UNREGISTERED DRAFT'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light border border-primary/35 px-2.5 py-1 text-[11px] font-semibold text-primary">
              <User size={14} />
              {user?.name || 'Lab Technician'}
            </span>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Operator Identity Strip + Live Port Watermark Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-stretch">
            <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
              <div className="sm:col-span-3 rounded-xl bg-surface-2 border border-border px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                    Port Watermark Seal (Back Side of Every Page)
                  </span>
                  <span className="text-[11px] text-slate-300">
                    {selectedPortObj.name} ({selectedPortObj.code}) — {selectedPortObj.basin}
                  </span>
                </div>
                <select
                  value={reportPortCode}
                  onChange={(e) => setReportPortCode(e.target.value)}
                  className="rounded-lg border border-primary/40 bg-bg px-2.5 py-1.5 text-xs font-semibold text-heading focus:border-primary focus:outline-none"
                  aria-label="Select port emblem watermark"
                >
                  {MARITIME_PORTS.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="md:col-span-3 rounded-xl border border-primary/35 bg-[#040B18] p-2 flex flex-col items-center justify-center gap-1">
              <img
                src={selectedPortCrestUri}
                alt={`${selectedPortObj.name} crest watermark preview`}
                className="h-20 w-20 object-contain opacity-90"
              />
              <span className="text-[9px] font-mono text-primary tracking-wider">
                WATERMARK PREVIEW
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

          {/* Digital Signature & Lab Engineer Approval Panel (MySQL Audit Ledger) */}
          <div className={cn(
            'rounded-2xl border p-4 space-y-3 transition-colors',
            activeReport?.approval_status === 'VERIFIED' && activeReport.signature_hmac
              ? 'border-emerald-500/60 bg-emerald-500/10'
              : 'border-primary/35 bg-[#040B18]'
          )}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {activeReport?.approval_status === 'VERIFIED' && activeReport.signature_hmac ? (
                  <ShieldCheck size={20} className="text-emerald-400" />
                ) : (
                  <ShieldAlert size={20} className="text-amber-400" />
                )}
                <div>
                  <div className="text-xs font-bold text-heading">
                    {activeReport?.approval_status === 'VERIFIED' && activeReport.signature_hmac
                      ? `Digitally Verified & Signed — ${activeReport.report_id}`
                      : activeReport
                      ? `Pending Lab Engineer Approval — ${activeReport.report_id}`
                      : 'Step 1: Register Report in MySQL → Step 2: Lab Engineer Approval'}
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    Green verification tick appears <strong className="text-slate-200">only</strong> after an authorized Lab Engineer ID or registered Account ID approves &amp; signs in MySQL.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRegisterReport()}
                disabled={sigBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 border border-primary/45 px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/15 disabled:opacity-50"
              >
                <RefreshCw size={12} className={sigBusy ? 'animate-spin' : ''} />
                {activeReport ? 'Register New Report' : 'Register Report in MySQL'}
              </button>
            </div>

            {activeReport?.approval_status === 'VERIFIED' && activeReport.signature_hmac ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] border-t border-emerald-500/30 pt-2.5">
                <div>
                  <span className="text-emerald-300/80 block text-[9.5px] uppercase font-bold">Approved By</span>
                  <strong className="text-white">{activeReport.approved_by_name}</strong> ({activeReport.approved_by_role})
                </div>
                <div>
                  <span className="text-emerald-300/80 block text-[9.5px] uppercase font-bold">Engineer / Account ID</span>
                  <code className="text-emerald-300 font-mono font-bold">{activeReport.approved_by_engineer_id}</code>
                </div>
                <div>
                  <span className="text-emerald-300/80 block text-[9.5px] uppercase font-bold">Verified At</span>
                  <strong className="text-white">{activeReport.verified_at ? formatDateTime(activeReport.verified_at) : '—'}</strong>
                </div>
                <div className="md:col-span-3">
                  <span className="text-emerald-300/80 block text-[9.5px] uppercase font-bold">HMAC-SHA256 Signature</span>
                  <code className="text-[10px] font-mono text-emerald-200 break-all">{activeReport.signature_hmac}</code>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end border-t border-slate-800 pt-2.5">
                <div className="md:col-span-4">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
                    Lab Engineer / Authorized ID
                  </label>
                  <input
                    type="text"
                    value={approverId}
                    onChange={(e) => setApproverId(e.target.value)}
                    placeholder="e.g. WG-ENG-001 or Account ID"
                    className="w-full rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-mono text-heading focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-5">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
                    Approval Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Calibration verified against wave tank log"
                    className="w-full rounded-xl border border-border bg-bg px-3 py-1.5 text-xs text-heading focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <button
                    type="button"
                    onClick={() => void handleApproveReport()}
                    disabled={sigBusy || !activeReport}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-[#021208] hover:bg-emerald-400 disabled:opacity-45"
                  >
                    <CheckCircle2 size={14} />
                    Approve &amp; Sign
                  </button>
                </div>
                <div className="md:col-span-12 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                  <span>Registered Lab Engineers:</span>
                  {engineers.map((eng) => (
                    <button
                      key={eng.engineer_id}
                      type="button"
                      onClick={() => setApproverId(eng.engineer_id)}
                      className="rounded-md border border-slate-700 bg-surface-2 px-1.5 py-0.5 font-mono text-sky-300 hover:border-emerald-400/60"
                      title={`${eng.name} (${eng.role})`}
                    >
                      {eng.engineer_id}
                    </button>
                  ))}
                  {user?.id && (
                    <button
                      type="button"
                      onClick={() => setApproverId(user.id)}
                      className="rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-mono text-primary hover:border-primary"
                    >
                      Use My ID
                    </button>
                  )}
                </div>
              </div>
            )}

            {sigError && (
              <p className="rounded-lg border border-danger/50 bg-danger-light px-2.5 py-1.5 text-[11px] font-semibold text-danger">
                {sigError}
              </p>
            )}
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

          {/* MySQL Signed Reports Audit Ledger */}
          {savedReports.length > 0 && (
            <div className="border-t border-border pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  MySQL Signed Reports Audit Trail ({savedReports.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadReportsAudit()}
                  className="text-[10.5px] font-semibold text-primary hover:underline"
                >
                  Refresh Log
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="text-[9.5px] uppercase tracking-wider text-muted border-b border-border">
                    <tr>
                      <th className="py-1.5 pr-2">Report ID</th>
                      <th className="py-1.5 pr-2">Port</th>
                      <th className="py-1.5 pr-2">Prepared By</th>
                      <th className="py-1.5 pr-2">Created</th>
                      <th className="py-1.5 pr-2">Status</th>
                      <th className="py-1.5 pr-2">Approved By &amp; Time</th>
                      <th className="py-1.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {savedReports.slice(0, 8).map((r) => {
                      const ok = r.approval_status === 'VERIFIED' && Boolean(r.signature_hmac);
                      return (
                        <tr key={r.report_id} className="hover:bg-white/[0.03]">
                          <td className="py-1.5 pr-2 font-mono font-bold text-heading whitespace-nowrap">{r.report_id}</td>
                          <td className="py-1.5 pr-2 font-mono text-sky-300">{r.port_code}</td>
                          <td className="py-1.5 pr-2 text-body whitespace-nowrap">{r.prepared_by_name || '—'}</td>
                          <td className="py-1.5 pr-2 text-muted whitespace-nowrap">{r.created_at ? formatDateTime(r.created_at) : '—'}</td>
                          <td className="py-1.5 pr-2">
                            {ok ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/50 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300">
                                <CheckCircle2 size={11} className="text-emerald-400" />
                                VERIFIED
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[9.5px] font-bold text-amber-300">
                                <Clock size={11} />
                                {r.approval_status}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 pr-2 text-slate-300 whitespace-nowrap">
                            {ok
                              ? `${r.approved_by_engineer_id} • ${r.verified_at ? formatDateTime(r.verified_at) : ''}`
                              : '—'}
                          </td>
                          <td className="py-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void handleVerifySignatureHash(r.report_id)}
                              className="rounded border border-primary/40 bg-surface-2 px-2 py-0.5 text-[9.5px] font-bold text-primary hover:bg-primary/15"
                            >
                              {ok ? 'Load & Verify' : 'Select / Sign'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Mobile App Download (6-Digit OTP Protected PWA + Emergency Wave Alarm + Auto-Wipe) */}
      <MobileAppCard portCode={selectedPortObj.code} />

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
