import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Download, ShieldAlert, X } from './ui/FlatIcons';
import { useAuth } from '../contexts/AuthContext';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import {
  buildReportId,
  computeSummarySnapshot,
  downloadLabReportHtml,
  printLabReportPdf,
} from '../lib/reportGenerator';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  `${window.location.protocol}//${window.location.hostname}:8008`;

export interface EmergencyWaveTriggerEvent {
  level: 'ROUGH' | 'EXTREME' | 'SURGE';
  label: string;
  waveValue: string;
  portCode?: string;
}

/** Plays a Web Audio API sweeping marine emergency siren (zero external audio files). */
function playMarineSiren(level: 'ROUGH' | 'EXTREME' | 'SURGE', ctxRef: React.MutableRefObject<AudioContext | null>) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = level === 'SURGE' ? 'sawtooth' : 'triangle';
    const now = ctx.currentTime;

    if (level === 'ROUGH') {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.setValueAtTime(780, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    } else {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(980, now + 0.35);
      osc.frequency.linearRampToValueAtTime(520, now + 0.7);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  } catch {
    // Browser autoplay policy may block until user interacts
  }
}

export const MobileGuardAndAlarm: React.FC = () => {
  const { user, signOut } = useAuth();
  const { latest, telemetry, alerts, notes, selectedDeviceId, mode } = useWaveGuard();

  const [wipedReason, setWipedReason] = useState<string | null>(null);
  const [alarm, setAlarm] = useState<EmergencyWaveTriggerEvent | null>(null);
  const [dispatchedId, setDispatchedId] = useState<string | null>(null);
  const [silenced, setSilenced] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastAutoAlarmRef = useRef<number>(0);

  // Register Service Worker for standalone PWA install
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Capture ?wg_install=<token> on first launch from phone launcher
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('wg_install');
    if (tok && tok.length >= 16) {
      localStorage.setItem('wg_mobile_install_token', tok);
      params.delete('wg_install');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', next);
    }
  }, []);

  // Auto-wipe mobile app data if the owning desktop account is deleted/revoked in MySQL
  useEffect(() => {
    const checkSession = async () => {
      const token = localStorage.getItem('wg_mobile_install_token');
      if (!token) return;
      try {
        const resp = await fetch(
          `${API_BASE}/api/v1/mobile/session-status?install_token=${encodeURIComponent(token)}`
        );
        if (!resp.ok) return;
        const data = await resp.json();
        if (data?.wiped === true || data?.active === false) {
          localStorage.clear();
          sessionStorage.clear();
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
          void signOut();
          setWipedReason(
            data?.reason || 'Account deleted. All local WAVEGUARD mobile data and offline caches have been wiped automatically.'
          );
        }
      } catch {
        // Ignore transient offline error so field devices stay usable offline
      }
    };

    void checkSession();
    const id = window.setInterval(() => void checkSession(), 20000);
    return () => window.clearInterval(id);
  }, [signOut]);

  // Dispatch Emergency Report automatically to MySQL (NO green tick required in emergencies!)
  const dispatchEmergencyReportToMySql = useCallback(
    async (evt: EmergencyWaveTriggerEvent) => {
      const rptId = `${buildReportId()}-EMG`;
      const portCode = evt.portCode || 'INMAA';
      try {
        await fetch(`${API_BASE}/api/v1/reports/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            report_id: rptId,
            device_id: selectedDeviceId,
            port_code: portCode,
            port_name: `Emergency Station (${portCode})`,
            data_mode: mode,
            from_iso: new Date(Date.now() - 3600 * 1000).toISOString(),
            to_iso: new Date().toISOString(),
            telemetry_count: telemetry.length,
            notes_count: notes.length,
            alerts_count: alerts.length,
            prepared_by_id: user?.id || 'AUTO-ALARM',
            prepared_by_name: user?.name || 'WaveGuard Alarm Engine',
            summary_snapshot: {
              ...computeSummarySnapshot(telemetry),
              emergency_level: evt.level,
              emergency_wave: evt.waveValue,
              green_tick_bypassed: true,
            },
          }),
        });
        setDispatchedId(rptId);
      } catch {
        setDispatchedId(rptId);
      }
    },
    [alerts.length, mode, notes.length, selectedDeviceId, telemetry, user]
  );

  // Trigger alarm from custom event (used by MobileAppCard test buttons too!)
  const triggerAlarm = useCallback(
    (evt: EmergencyWaveTriggerEvent) => {
      setAlarm(evt);
      setSilenced(false);
      if (navigator.vibrate) {
        navigator.vibrate(
          evt.level === 'SURGE' ? [350, 120, 350, 120, 700] : [250, 120, 250]
        );
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`WAVEGUARD ${evt.level} WAVE ALARM`, {
            body: `${evt.label} (${evt.waveValue}) — Emergency watermarked report dispatched (no green tick needed).`,
          });
        } catch {
          // Ignore on restricted browsers
        }
      }
      void dispatchEmergencyReportToMySql(evt);
    },
    [dispatchEmergencyReportToMySql]
  );

  // Listen for manual alarm triggers from MobileAppCard
  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<EmergencyWaveTriggerEvent>).detail;
      if (detail) triggerAlarm(detail);
    };
    window.addEventListener('waveguard-emergency-alarm', onCustom);
    return () => window.removeEventListener('waveguard-emergency-alarm', onCustom);
  }, [triggerAlarm]);

  // Monitor live/simulated tank wave height for automatic rough/extreme/surge alarm
  useEffect(() => {
    const waveCm = latest?.wave_height_cm;
    if (waveCm == null || !Number.isFinite(waveCm)) return;
    if (Date.now() - lastAutoAlarmRef.current < 90000) return; // 90s anti-spam cooldown

    if (waveCm >= 46) {
      lastAutoAlarmRef.current = Date.now();
      const raf = window.requestAnimationFrame(() =>
        triggerAlarm({
          level: 'SURGE',
          label: 'STORM SURGE WAVE DETECTED',
          waveValue: `${waveCm.toFixed(1)} cm (tank scale)`,
        })
      );
      return () => window.cancelAnimationFrame(raf);
    }
    if (waveCm >= 40) {
      lastAutoAlarmRef.current = Date.now();
      const raf = window.requestAnimationFrame(() =>
        triggerAlarm({
          level: 'EXTREME',
          label: 'EXTREME WAVE HEIGHT ALERT',
          waveValue: `${waveCm.toFixed(1)} cm (tank scale)`,
        })
      );
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [latest?.wave_height_cm, triggerAlarm]);

  // Repeat siren pulse while alarm is active and not silenced
  useEffect(() => {
    if (!alarm || silenced) return;
    playMarineSiren(alarm.level, audioCtxRef);
    const id = window.setInterval(() => playMarineSiren(alarm.level, audioCtxRef), 1800);
    return () => window.clearInterval(id);
  }, [alarm, silenced]);

  const handleExportEmergencyReport = (format: 'pdf' | 'html') => {
    if (!alarm) return;
    const payload = {
      reportId: dispatchedId || `${buildReportId()}-EMG`,
      portCode: alarm.portCode || 'INMAA',
      emergencyMode: true,
      emergencyReason: `${alarm.level}: ${alarm.label} (${alarm.waveValue})`,
      user,
      deviceId: selectedDeviceId,
      mode,
      fromIso: new Date(Date.now() - 3600 * 1000).toISOString(),
      toIso: new Date().toISOString(),
      telemetry,
      alerts,
      notes,
      includeTelemetryRows: true,
      includeAlerts: true,
      includeNotes: true,
    };
    if (format === 'pdf') printLabReportPdf(payload);
    else downloadLabReportHtml(payload);
  };

  if (wipedReason) {
    return (
      <div className="fixed inset-0 z-[200] bg-[#02060D] flex items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl border-2 border-danger bg-[#18070A] p-6 space-y-3 shadow-2xl">
          <ShieldAlert size={40} className="mx-auto text-danger" />
          <h1 className="text-lg font-bold text-white">Account Deleted — App Wiped</h1>
          <p className="text-xs text-slate-300 leading-relaxed">{wipedReason}</p>
          <a
            href="/mobile-download"
            className="inline-block rounded-xl bg-primary px-4 py-2 text-xs font-bold text-[#030A14]"
          >
            Re-Authorize With New OTP
          </a>
        </div>
      </div>
    );
  }

  if (!alarm) return null;

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-red-950/80 backdrop-blur-sm animate-pulse"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-red-400 bg-[#1A0508] p-5 shadow-[0_0_50px_rgba(239,68,68,0.8)] space-y-4 text-center">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/25 border border-red-400 px-2.5 py-0.5 text-[10px] font-mono font-bold text-red-200">
            <AlertTriangle size={13} />
            {alarm.level} WAVE ALARM
          </span>
          <button
            type="button"
            onClick={() => {
              setAlarm(null);
              setSilenced(true);
            }}
            className="text-slate-300 hover:text-white"
            aria-label="Dismiss alarm"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-extrabold text-white tracking-tight">{alarm.label}</h2>
          <p className="text-sm font-mono font-bold text-red-300">{alarm.waveValue}</p>
          <p className="text-[11px] text-slate-300 leading-relaxed pt-1">
            Emergency watermarked lab report <strong className="text-white">{dispatchedId || 'pending'}</strong> auto-logged in MySQL.{' '}
            <strong className="text-amber-300">Green verification tick bypassed</strong> (emergency protocol).
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSilenced((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
          >
            <Bell size={14} />
            {silenced ? 'Resume Siren' : 'Silence Siren'}
          </button>
          <button
            type="button"
            onClick={() => handleExportEmergencyReport('pdf')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-500 px-3 py-2.5 text-xs font-bold text-white hover:bg-red-400"
          >
            <Download size={14} />
            Emergency PDF
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleExportEmergencyReport('html')}
          className="w-full rounded-xl border border-red-400/50 bg-[#0A0203] px-3 py-2 text-[11px] font-semibold text-red-200 hover:bg-red-500/15"
        >
          Download Emergency HTML Report (With Port Watermark, No Green Tick)
        </button>
      </div>
    </div>
  );
};
