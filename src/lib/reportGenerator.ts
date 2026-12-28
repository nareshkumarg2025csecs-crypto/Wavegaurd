/**
 * WAVEGUARD Lab Technician Report Generator
 * Exports filtered telemetry, alerts, and experiment notes for a user-selected
 * time duration stamped with:
 * - Operator Account Name, Account ID, Device ID, and unique Report ID
 * - Real Port Symbol crest watermark on the back side of EVERY page
 * - Verified Digital Signature seal (GREEN TICK appears ONLY when approved by an
 *   authorized Lab Engineer ID / Account ID and cryptographically signed in MySQL!)
 */
import type { AlertItem, DataMode, NoteItem, TelemetryPoint, UserProfile } from '../types/waveguard';
import { buildPortSymbolSvg, getPortByCode } from './portSymbols';

export interface ReportVerificationRecord {
  report_id: string;
  device_id?: string;
  port_code?: string;
  port_name?: string;
  prepared_by_id?: string | null;
  prepared_by_name?: string | null;
  payload_sha256?: string | null;
  signature_hmac?: string | null;
  approval_status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  approved_by_engineer_id?: string | null;
  approved_by_name?: string | null;
  approved_by_role?: string | null;
  approval_note?: string | null;
  created_at?: string | null;
  verified_at?: string | null;
}

export interface LabReportInput {
  reportId?: string;
  portCode?: string;
  verification?: ReportVerificationRecord | null;
  emergencyMode?: boolean;
  emergencyReason?: string;
  user: UserProfile | null;
  deviceId: string;
  mode: DataMode;
  fromIso: string;
  toIso: string;
  telemetry: TelemetryPoint[];
  alerts: AlertItem[];
  notes: NoteItem[];
  includeTelemetryRows: boolean;
  includeAlerts: boolean;
  includeNotes: boolean;
}

export interface StatSummary {
  count: number;
  min: number | null;
  avg: number | null;
  max: number | null;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function computeStat(values: number[]): StatSummary {
  const valid = values.filter((v) => Number.isFinite(v));
  if (!valid.length) return { count: 0, min: null, avg: null, max: null };
  const sum = valid.reduce((a, b) => a + b, 0);
  return {
    count: valid.length,
    min: Number(Math.min(...valid).toFixed(3)),
    avg: Number((sum / valid.length).toFixed(3)),
    max: Number(Math.max(...valid).toFixed(3)),
  };
}

export function buildReportId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `WG-RPT-${y}${m}${d}-${hh}${mm}${ss}`;
}

export function computeSummarySnapshot(telemetry: TelemetryPoint[]) {
  return {
    wave_height_cm: computeStat(telemetry.map((t) => t.wave_height_cm)),
    wave_period_s: computeStat(telemetry.map((t) => t.wave_period_s)),
    voltage_v: computeStat(telemetry.map((t) => t.voltage_v)),
    current_a: computeStat(telemetry.map((t) => t.current_a)),
    power_w: computeStat(telemetry.map((t) => t.power_w)),
    tilt_abs_deg: computeStat(telemetry.map((t) => Math.abs(t.tilt_deg))),
  };
}

function fmtNum(v: number | null, unit: string, dp = 2): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(dp)} ${unit}`;
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const GREEN_TICK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" style="flex-shrink:0">
  <circle cx="14" cy="14" r="13" fill="#16a34a" stroke="#14532d" stroke-width="1.5"/>
  <path d="M8 14.4 L12.2 18.6 L20.4 9.8" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export function buildLabReportHtml(input: LabReportInput): { html: string; reportId: string } {
  const reportId = input.reportId || input.verification?.report_id || buildReportId();
  const generatedAt = new Date().toLocaleString();
  const accountName = input.user?.name || 'Unknown Account';
  const accountId = input.user?.id || 'N/A';
  const accountEmail = input.user?.email || 'N/A';
  const accountRole = input.user?.role || 'Lab Technician';
  const sourceLabel = input.mode === 'live' ? 'LIVE HARDWARE (MySQL/ESP32)' : 'SIMULATED (Mock Generator)';

  const port = getPortByCode(input.portCode || input.verification?.port_code || 'INMAA');
  const watermarkSvg = buildPortSymbolSvg(port, '#0369a1');
  const headerCrestSvg = buildPortSymbolSvg(port, '#0369a1');

  const isVerified = Boolean(
    input.verification?.approval_status === 'VERIFIED' &&
      input.verification?.signature_hmac &&
      input.verification?.approved_by_engineer_id
  );

  const summary = computeSummarySnapshot(input.telemetry);

  const notesRows = input.includeNotes
    ? input.notes
        .map(
          (n) => `
      <tr>
        <td>${escapeHtml(new Date(n.created_at).toLocaleString())}</td>
        <td><span class="badge">${escapeHtml(n.category)}</span></td>
        <td><strong>${escapeHtml(n.title)}</strong><div class="note-body">${escapeHtml(n.body)}</div></td>
        <td>${
          n.sensor_snapshot
            ? `Wave ${n.sensor_snapshot.wave_height_cm} cm • ${n.sensor_snapshot.voltage_v} V • ${n.sensor_snapshot.current_a} A • ${n.sensor_snapshot.power_w} W • Tilt ${n.sensor_snapshot.tilt_deg}°`
            : '—'
        }</td>
      </tr>`
        )
        .join('')
    : '';

  const alertRows = input.includeAlerts
    ? input.alerts
        .slice(0, 120)
        .map(
          (a) => `
      <tr>
        <td>${escapeHtml(new Date(a.created_at).toLocaleString())}</td>
        <td><span class="badge sev-${escapeHtml(a.severity)}">${escapeHtml(a.severity)}</span></td>
        <td>${escapeHtml(a.message)}</td>
        <td>${escapeHtml(a.details)}</td>
        <td>${a.acknowledged ? 'Acknowledged' : 'Open'}</td>
      </tr>`
        )
        .join('')
    : '';

  const telRows = input.includeTelemetryRows
    ? input.telemetry
        .slice(0, 250)
        .map(
          (t) => `
      <tr>
        <td>${escapeHtml(new Date(t.created_at).toLocaleString())}</td>
        <td>${t.wave_height_cm.toFixed(2)}</td>
        <td>${t.wave_period_s.toFixed(2)}</td>
        <td>${t.voltage_v.toFixed(2)}</td>
        <td>${t.current_a.toFixed(3)}</td>
        <td>${t.power_w.toFixed(3)}</td>
        <td>${t.tilt_deg.toFixed(1)}</td>
        <td>${t.energy_wh.toFixed(3)}</td>
      </tr>`
        )
        .join('')
    : '';

  const verificationBlockHtml = input.emergencyMode
    ? `<div class="verify-box emergency">
        <div class="verify-title-emergency">EMERGENCY AUTO-DISPATCH — NO GREEN TICK VERIFICATION REQUIRED</div>
        <div class="verify-sub">Reason: <strong>${escapeHtml(input.emergencyReason || 'Extreme / Rough Wave Surge Alert')}</strong>. Because this report was triggered under an active sea-state emergency, standard Lab Engineer pre-approval (green tick) is logically bypassed for immediate safety dispatch. The ${escapeHtml(port.code)} port crest watermark remains stamped on every page.</div>
        ${input.verification?.payload_sha256 ? `<div style="margin-top:6px;font-size:10px"><span>Integrity SHA-256 Digest:</span> <code>${escapeHtml(input.verification.payload_sha256)}</code></div>` : ''}
      </div>`
    : isVerified
    ? `<div class="verify-box verified">
        <div class="verify-head">
          ${GREEN_TICK_SVG}
          <div>
            <div class="verify-title">DIGITALLY VERIFIED &amp; APPROVED</div>
            <div class="verify-sub">Recorded in WAVEGUARD MySQL Audit Ledger • Cryptographic HMAC-SHA256 Signed</div>
          </div>
        </div>
        <div class="verify-grid">
          <div><span>Approved By:</span> <strong>${escapeHtml(input.verification?.approved_by_name)} (${escapeHtml(input.verification?.approved_by_role || 'Lab Engineer')})</strong></div>
          <div><span>Engineer / Account ID:</span> <code>${escapeHtml(input.verification?.approved_by_engineer_id)}</code></div>
          <div><span>Verified At:</span> <strong>${escapeHtml(input.verification?.verified_at ? new Date(input.verification.verified_at).toLocaleString() : '—')}</strong> <small>(${escapeHtml(input.verification?.verified_at || '')})</small></div>
          <div><span>SHA-256 Digest:</span> <code>${escapeHtml((input.verification?.payload_sha256 || '').slice(0, 32))}…</code></div>
          <div style="grid-column:1 / -1"><span>HMAC-SHA256 Signature:</span> <code style="word-break:break-all">${escapeHtml(input.verification?.signature_hmac)}</code></div>
          ${input.verification?.approval_note ? `<div style="grid-column:1 / -1"><span>Engineer Note:</span> ${escapeHtml(input.verification.approval_note)}</div>` : ''}
        </div>
      </div>`
    : `<div class="verify-box pending">
        <div class="verify-title-pending">PENDING LAB ENGINEER APPROVAL — NOT YET VERIFIED</div>
        <div class="verify-sub">No verified digital signature is attached. An authorized Lab Engineer must approve this report (${escapeHtml(reportId)}) using their registered Engineer ID or Account ID in WAVEGUARD MySQL to stamp the green verification seal.</div>
        ${input.verification?.payload_sha256 ? `<div style="margin-top:6px;font-size:10px"><span>Draft SHA-256 Digest:</span> <code>${escapeHtml(input.verification.payload_sha256)}</code></div>` : ''}
      </div>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>WAVEGUARD Lab Report — ${escapeHtml(reportId)} (${escapeHtml(port.code)})</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 28px; background: #ffffff; position: relative; }
    /* Full-page centered Port Symbol Watermark on the back side of EVERY printed page */
    .port-watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 0;
      opacity: 0.085;
    }
    .port-watermark svg { width: 470px; height: 470px; }
    .doc-content { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0284c7; padding-bottom: 14px; margin-bottom: 16px; gap: 14px; }
    .header-left { display: flex; align-items: center; gap: 12px; }
    .header-crest svg { width: 58px; height: 58px; display: block; }
    .brand h1 { margin: 0; font-size: 20px; color: #0369a1; letter-spacing: 0.3px; }
    .brand p { margin: 3px 0 0; font-size: 11.5px; color: #475569; }
    .rpt-meta { text-align: right; font-size: 10.5px; color: #334155; }
    .rpt-meta strong { font-size: 12.5px; color: #0f172a; font-family: Consolas, monospace; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin-bottom: 16px; }
    .info-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 11px; background: rgba(248, 250, 252, 0.88); }
    .info-box .lbl { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; font-weight: 700; }
    .info-box .val { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 2px; word-break: break-all; }
    h2 { font-size: 13.5px; color: #0369a1; margin: 16px 0 7px; border-left: 4px solid #06b6d4; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 12px; background: rgba(255, 255, 255, 0.84); }
    th, td { border: 1px solid #cbd5e1; padding: 5.5px 7.5px; text-align: left; vertical-align: top; }
    th { background: rgba(224, 242, 254, 0.92); color: #0c4a6e; font-weight: 700; font-size: 9.5px; text-transform: uppercase; }
    .note-body { color: #334155; margin-top: 2px; white-space: pre-line; }
    .badge { display: inline-block; padding: 1.5px 6px; border-radius: 999px; font-size: 9px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .sev-High, .sev-critical, .sev-Critical { background: #fee2e2; color: #991b1b; }
    .sev-Warning, .sev-warning { background: #fef3c7; color: #92400e; }
    .verify-box { border-radius: 10px; padding: 12px 14px; margin: 18px 0 12px; }
    .verify-box.verified { border: 2px solid #16a34a; background: rgba(240, 253, 244, 0.94); }
    .verify-box.pending { border: 2px dashed #d97706; background: rgba(255, 251, 235, 0.94); }
    .verify-box.emergency { border: 2.5px solid #dc2626; background: rgba(254, 242, 242, 0.95); }
    .verify-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .verify-title { font-size: 13.5px; font-weight: 800; color: #166534; letter-spacing: 0.4px; }
    .verify-title-pending { font-size: 12.5px; font-weight: 800; color: #92400e; letter-spacing: 0.3px; }
    .verify-title-emergency { font-size: 12.5px; font-weight: 800; color: #991b1b; letter-spacing: 0.3px; }
    .verify-sub { font-size: 10px; color: #475569; margin-top: 2px; }
    .verify-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px 14px; font-size: 10.5px; color: #1e293b; border-top: 1px solid #bbf7d0; padding-top: 7px; }
    .verify-grid code { font-family: Consolas, monospace; font-size: 9.8px; color: #0f172a; background: #dcfce7; padding: 1px 4px; border-radius: 3px; }
    .footer { margin-top: 20px; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 10.5px; color: #475569; }
    .sig-line { margin-top: 24px; border-top: 1px solid #334155; width: 220px; padding-top: 4px; font-size: 9.5px; color: #334155; }
    @media print {
      body { padding: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .port-watermark { opacity: 0.095; }
    }
  </style>
</head>
<body>
  <div class="port-watermark" aria-hidden="true">${watermarkSvg}</div>
  <div class="doc-content">
    <div class="header">
      <div class="header-left">
        <div class="header-crest">${headerCrestSvg}</div>
        <div class="brand">
          <h1>WAVEGUARD — Laboratory Telemetry &amp; Verification Report</h1>
          <p>Port Station: <strong>${escapeHtml(port.name)} (${escapeHtml(port.code)})</strong> • ${escapeHtml(port.basin)} • ${port.lat.toFixed(4)}°N, ${port.lon.toFixed(4)}°E</p>
        </div>
      </div>
      <div class="rpt-meta">
        <div><strong>${escapeHtml(reportId)}</strong></div>
        <div>Generated: ${escapeHtml(generatedAt)}</div>
        <div>Source: ${escapeHtml(sourceLabel)}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-box"><div class="lbl">Account Name</div><div class="val">${escapeHtml(accountName)}</div></div>
      <div class="info-box"><div class="lbl">Account / Technician ID</div><div class="val">${escapeHtml(accountId)}</div></div>
      <div class="info-box"><div class="lbl">Role &amp; Email</div><div class="val">${escapeHtml(accountRole)} • ${escapeHtml(accountEmail)}</div></div>
      <div class="info-box"><div class="lbl">Device ID</div><div class="val">${escapeHtml(input.deviceId)}</div></div>
      <div class="info-box"><div class="lbl">Report Time From</div><div class="val">${escapeHtml(new Date(input.fromIso).toLocaleString())}</div></div>
      <div class="info-box"><div class="lbl">Report Time To</div><div class="val">${escapeHtml(new Date(input.toIso).toLocaleString())}</div></div>
    </div>

    <h2>1. Telemetry Summary (${input.telemetry.length} samples in selected period)</h2>
    <table>
      <thead>
        <tr><th>Metric</th><th>Minimum</th><th>Average</th><th>Maximum</th><th>Samples</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>Wave Height</strong></td><td>${fmtNum(summary.wave_height_cm.min, 'cm')}</td><td>${fmtNum(summary.wave_height_cm.avg, 'cm')}</td><td>${fmtNum(summary.wave_height_cm.max, 'cm')}</td><td>${summary.wave_height_cm.count}</td></tr>
        <tr><td><strong>Wave Period</strong></td><td>${fmtNum(summary.wave_period_s.min, 's')}</td><td>${fmtNum(summary.wave_period_s.avg, 's')}</td><td>${fmtNum(summary.wave_period_s.max, 's')}</td><td>${summary.wave_period_s.count}</td></tr>
        <tr><td><strong>Voltage</strong></td><td>${fmtNum(summary.voltage_v.min, 'V')}</td><td>${fmtNum(summary.voltage_v.avg, 'V')}</td><td>${fmtNum(summary.voltage_v.max, 'V')}</td><td>${summary.voltage_v.count}</td></tr>
        <tr><td><strong>Current</strong></td><td>${fmtNum(summary.current_a.min, 'A', 3)}</td><td>${fmtNum(summary.current_a.avg, 'A', 3)}</td><td>${fmtNum(summary.current_a.max, 'A', 3)}</td><td>${summary.current_a.count}</td></tr>
        <tr><td><strong>Power Output</strong></td><td>${fmtNum(summary.power_w.min, 'W', 3)}</td><td>${fmtNum(summary.power_w.avg, 'W', 3)}</td><td>${fmtNum(summary.power_w.max, 'W', 3)}</td><td>${summary.power_w.count}</td></tr>
        <tr><td><strong>|Buoy Tilt|</strong></td><td>${fmtNum(summary.tilt_abs_deg.min, '°', 1)}</td><td>${fmtNum(summary.tilt_abs_deg.avg, '°', 1)}</td><td>${fmtNum(summary.tilt_abs_deg.max, '°', 1)}</td><td>${summary.tilt_abs_deg.count}</td></tr>
      </tbody>
    </table>

    ${
      input.includeNotes
        ? `<h2>2. Experiment Notes (${input.notes.length})</h2>
    <table>
      <thead><tr><th>Timestamp</th><th>Category</th><th>Title &amp; Observation</th><th>Sensor Snapshot</th></tr></thead>
      <tbody>${notesRows || '<tr><td colspan="4">No experiment notes recorded in this time duration.</td></tr>'}</tbody>
    </table>`
        : ''
    }

    ${
      input.includeAlerts
        ? `<h2>3. System Alerts (${input.alerts.length}${input.alerts.length > 120 ? ', showing latest 120' : ''})</h2>
    <table>
      <thead><tr><th>Timestamp</th><th>Severity</th><th>Message</th><th>Details</th><th>Status</th></tr></thead>
      <tbody>${alertRows || '<tr><td colspan="5">No alerts recorded in this time duration.</td></tr>'}</tbody>
    </table>`
        : ''
    }

    ${
      input.includeTelemetryRows
        ? `<h2>4. Telemetry Readings Log (${input.telemetry.length}${input.telemetry.length > 250 ? ', showing latest 250' : ''})</h2>
    <table>
      <thead><tr><th>Timestamp</th><th>Wave (cm)</th><th>Period (s)</th><th>Voltage (V)</th><th>Current (A)</th><th>Power (W)</th><th>Tilt (°)</th><th>Energy (Wh)</th></tr></thead>
      <tbody>${telRows || '<tr><td colspan="8">No telemetry samples recorded in this time duration.</td></tr>'}</tbody>
    </table>`
        : ''
    }

    ${verificationBlockHtml}

    <div class="footer">
      <div>
        <strong>Prepared By:</strong> ${escapeHtml(accountName)} (ID: ${escapeHtml(accountId)})<br />
        Port Watermark: ${escapeHtml(port.code)} — ${escapeHtml(port.name)}<br />
        Report Reference: ${escapeHtml(reportId)}
        <div class="sig-line">Lab Technician Signature &amp; Date</div>
      </div>
      <div style="text-align:right">
        <strong>Lab Engineer Verification</strong><br />
        Status: ${input.emergencyMode ? `<span style="color:#b91c1c;font-weight:800">EMERGENCY DISPATCH (UNVERIFIED BY DESIGN)</span>` : isVerified ? `<span style="color:#15803d;font-weight:800">&#10003; VERIFIED (${escapeHtml(input.verification?.approved_by_engineer_id)})</span>` : `<span style="color:#b45309;font-weight:700">PENDING APPROVAL</span>`}
        <div class="sig-line" style="margin-left:auto">${isVerified ? `Signed ${escapeHtml(input.verification?.verified_at ? new Date(input.verification.verified_at).toLocaleString() : '')}` : 'Authorized Engineer Signature &amp; Date'}</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  return { html, reportId };
}

export function downloadLabReportHtml(input: LabReportInput): string {
  const { html, reportId } = buildLabReportHtml(input);
  const safeName = (input.user?.name || 'technician').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const pCode = input.portCode || input.verification?.port_code || 'INMAA';
  triggerDownload(`${reportId}_${pCode}_${safeName}.html`, html, 'text/html;charset=utf-8');
  return reportId;
}

export function printLabReportPdf(input: LabReportInput): string {
  const { html, reportId } = buildLabReportHtml(input);
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) {
    downloadLabReportHtml(input);
    return reportId;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 350);
  return reportId;
}

export function downloadLabReportCsv(input: LabReportInput): string {
  const reportId = input.reportId || input.verification?.report_id || buildReportId();
  const accountName = input.user?.name || 'Unknown Account';
  const accountId = input.user?.id || 'N/A';
  const port = getPortByCode(input.portCode || input.verification?.port_code || 'INMAA');
  const safeName = accountName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const isVerified = input.verification?.approval_status === 'VERIFIED' && Boolean(input.verification?.signature_hmac);

  const lines: string[] = [
    ['WAVEGUARD LAB REPORT', reportId].map(csvCell).join(','),
    ['Port Station', `${port.name} (${port.code}) — ${port.basin}`].map(csvCell).join(','),
    ['Account Name', accountName].map(csvCell).join(','),
    ['Account / Technician ID', accountId].map(csvCell).join(','),
    ['Role', input.user?.role || 'Lab Technician'].map(csvCell).join(','),
    ['Email', input.user?.email || 'N/A'].map(csvCell).join(','),
    ['Device ID', input.deviceId].map(csvCell).join(','),
    ['Data Source', input.mode === 'live' ? 'LIVE HARDWARE' : 'SIMULATED (Mock)'].map(csvCell).join(','),
    ['From', input.fromIso].map(csvCell).join(','),
    ['To', input.toIso].map(csvCell).join(','),
    ['Approval Status', isVerified ? 'VERIFIED' : 'PENDING'].map(csvCell).join(','),
    ['Approved By Engineer ID', input.verification?.approved_by_engineer_id || ''].map(csvCell).join(','),
    ['Approved By Name', input.verification?.approved_by_name || ''].map(csvCell).join(','),
    ['Verified At (UTC)', input.verification?.verified_at || ''].map(csvCell).join(','),
    ['Payload SHA-256', input.verification?.payload_sha256 || ''].map(csvCell).join(','),
    ['HMAC-SHA256 Signature', input.verification?.signature_hmac || ''].map(csvCell).join(','),
    ['Generated At', new Date().toISOString()].map(csvCell).join(','),
    '',
  ];

  if (input.includeTelemetryRows) {
    lines.push('TELEMETRY READINGS');
    lines.push('timestamp,wave_height_cm,wave_period_s,accel_z,tilt_deg,voltage_v,current_a,power_w,energy_wh');
    for (const t of input.telemetry) {
      lines.push(
        [
          t.created_at,
          t.wave_height_cm,
          t.wave_period_s,
          t.accel_z,
          t.tilt_deg,
          t.voltage_v,
          t.current_a,
          t.power_w,
          t.energy_wh,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    lines.push('');
  }

  if (input.includeNotes) {
    lines.push('EXPERIMENT NOTES');
    lines.push('created_at,category,title,body,snapshot_wave_cm,snapshot_voltage_v,snapshot_current_a,snapshot_power_w');
    for (const n of input.notes) {
      lines.push(
        [
          n.created_at,
          n.category,
          n.title,
          n.body,
          n.sensor_snapshot?.wave_height_cm ?? '',
          n.sensor_snapshot?.voltage_v ?? '',
          n.sensor_snapshot?.current_a ?? '',
          n.sensor_snapshot?.power_w ?? '',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    lines.push('');
  }

  if (input.includeAlerts) {
    lines.push('SYSTEM ALERTS');
    lines.push('created_at,severity,message,details,acknowledged');
    for (const a of input.alerts) {
      lines.push(
        [a.created_at, a.severity, a.message, a.details, a.acknowledged ? 'yes' : 'no']
          .map(csvCell)
          .join(',')
      );
    }
  }

  triggerDownload(`${reportId}_${port.code}_${safeName}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8');
  return reportId;
}
