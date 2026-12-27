/**
 * WAVEGUARD Lab Technician Report Generator
 * Exports filtered telemetry, alerts, and experiment notes for a user-selected
 * time duration stamped with the operator's Account Name, Account ID, Device ID,
 * and a unique Report ID. Zero external libraries required.
 */
import type { AlertItem, DataMode, NoteItem, TelemetryPoint, UserProfile } from '../types/waveguard';

export interface LabReportInput {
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

function buildReportId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `WG-RPT-${y}${m}${d}-${hh}${mm}${ss}`;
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

export function buildLabReportHtml(input: LabReportInput): { html: string; reportId: string } {
  const reportId = buildReportId();
  const generatedAt = new Date().toLocaleString();
  const accountName = input.user?.name || 'Unknown Account';
  const accountId = input.user?.id || 'N/A';
  const accountEmail = input.user?.email || 'N/A';
  const accountRole = input.user?.role || 'Lab Technician';
  const sourceLabel = input.mode === 'live' ? 'LIVE HARDWARE (Supabase/MySQL)' : 'SIMULATED (Mock Generator)';

  const waveStat = computeStat(input.telemetry.map((t) => t.wave_height_cm));
  const periodStat = computeStat(input.telemetry.map((t) => t.wave_period_s));
  const voltStat = computeStat(input.telemetry.map((t) => t.voltage_v));
  const currStat = computeStat(input.telemetry.map((t) => t.current_a));
  const powStat = computeStat(input.telemetry.map((t) => t.power_w));
  const tiltStat = computeStat(input.telemetry.map((t) => Math.abs(t.tilt_deg)));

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

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>WAVEGUARD Lab Report — ${escapeHtml(reportId)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 28px; background: #ffffff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0284c7; padding-bottom: 14px; margin-bottom: 18px; }
    .brand h1 { margin: 0; font-size: 22px; color: #0369a1; letter-spacing: 0.4px; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    .rpt-meta { text-align: right; font-size: 11px; color: #334155; }
    .rpt-meta strong { font-size: 13px; color: #0f172a; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
    .info-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .info-box .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; font-weight: 700; }
    .info-box .val { font-size: 12.5px; font-weight: 700; color: #0f172a; margin-top: 3px; word-break: break-all; }
    h2 { font-size: 14px; color: #0369a1; margin: 18px 0 8px; border-left: 4px solid #06b6d4; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #e0f2fe; color: #0c4a6e; font-weight: 700; font-size: 10px; text-transform: uppercase; }
    .note-body { color: #334155; margin-top: 3px; white-space: pre-line; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .sev-High, .sev-critical, .sev-Critical { background: #fee2e2; color: #991b1b; }
    .sev-Warning, .sev-warning { background: #fef3c7; color: #92400e; }
    .footer { margin-top: 26px; padding-top: 14px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
    .sig-line { margin-top: 28px; border-top: 1px solid #334155; width: 220px; padding-top: 4px; font-size: 10px; color: #334155; }
    @media print { body { padding: 12px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>WAVEGUARD — Laboratory Telemetry &amp; Notes Report</h1>
      <p>Intelligent IoT Monitoring &amp; Protection System for Wave Energy Converters</p>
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
      <tr><td><strong>Wave Height</strong></td><td>${fmtNum(waveStat.min, 'cm')}</td><td>${fmtNum(waveStat.avg, 'cm')}</td><td>${fmtNum(waveStat.max, 'cm')}</td><td>${waveStat.count}</td></tr>
      <tr><td><strong>Wave Period</strong></td><td>${fmtNum(periodStat.min, 's')}</td><td>${fmtNum(periodStat.avg, 's')}</td><td>${fmtNum(periodStat.max, 's')}</td><td>${periodStat.count}</td></tr>
      <tr><td><strong>Voltage</strong></td><td>${fmtNum(voltStat.min, 'V')}</td><td>${fmtNum(voltStat.avg, 'V')}</td><td>${fmtNum(voltStat.max, 'V')}</td><td>${voltStat.count}</td></tr>
      <tr><td><strong>Current</strong></td><td>${fmtNum(currStat.min, 'A', 3)}</td><td>${fmtNum(currStat.avg, 'A', 3)}</td><td>${fmtNum(currStat.max, 'A', 3)}</td><td>${currStat.count}</td></tr>
      <tr><td><strong>Power Output</strong></td><td>${fmtNum(powStat.min, 'W', 3)}</td><td>${fmtNum(powStat.avg, 'W', 3)}</td><td>${fmtNum(powStat.max, 'W', 3)}</td><td>${powStat.count}</td></tr>
      <tr><td><strong>|Buoy Tilt|</strong></td><td>${fmtNum(tiltStat.min, '°', 1)}</td><td>${fmtNum(tiltStat.avg, '°', 1)}</td><td>${fmtNum(tiltStat.max, '°', 1)}</td><td>${tiltStat.count}</td></tr>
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

  <div class="footer">
    <div>
      <strong>Prepared By:</strong> ${escapeHtml(accountName)} (ID: ${escapeHtml(accountId)})<br />
      Data Classification: ${escapeHtml(sourceLabel)}<br />
      Report Reference: ${escapeHtml(reportId)}
      <div class="sig-line">Lab Technician Signature &amp; Date</div>
    </div>
    <div style="text-align:right">
      <strong>Supervisor Verification</strong>
      <div class="sig-line" style="margin-left:auto">Authorized Signature &amp; Date</div>
    </div>
  </div>
</body>
</html>`;

  return { html, reportId };
}

export function downloadLabReportHtml(input: LabReportInput): string {
  const { html, reportId } = buildLabReportHtml(input);
  const safeName = (input.user?.name || 'technician').replace(/[^a-zA-Z0-9_-]+/g, '_');
  triggerDownload(`${reportId}_${safeName}.html`, html, 'text/html;charset=utf-8');
  return reportId;
}

export function printLabReportPdf(input: LabReportInput): string {
  const { html, reportId } = buildLabReportHtml(input);
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) {
    // Fallback to downloading HTML if popup blocked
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
  const reportId = buildReportId();
  const accountName = input.user?.name || 'Unknown Account';
  const accountId = input.user?.id || 'N/A';
  const safeName = accountName.replace(/[^a-zA-Z0-9_-]+/g, '_');

  const lines: string[] = [
    ['WAVEGUARD LAB REPORT', reportId].map(csvCell).join(','),
    ['Account Name', accountName].map(csvCell).join(','),
    ['Account / Technician ID', accountId].map(csvCell).join(','),
    ['Role', input.user?.role || 'Lab Technician'].map(csvCell).join(','),
    ['Email', input.user?.email || 'N/A'].map(csvCell).join(','),
    ['Device ID', input.deviceId].map(csvCell).join(','),
    ['Data Source', input.mode === 'live' ? 'LIVE HARDWARE' : 'SIMULATED (Mock)'].map(csvCell).join(','),
    ['From', input.fromIso].map(csvCell).join(','),
    ['To', input.toIso].map(csvCell).join(','),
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

  triggerDownload(`${reportId}_${safeName}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8');
  return reportId;
}
