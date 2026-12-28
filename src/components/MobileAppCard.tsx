import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Lock,
  RefreshCw,
  Trash2,
} from './ui/FlatIcons';
import { Card } from './ui/Card';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  `${window.location.protocol}//${window.location.hostname}:8008`;

interface MobileInfo {
  lan_ip: string;
  download_url: string;
  otp_code: string;
  created_at: string;
  expires_at: string;
  active_installs: number;
}

interface MobileAppCardProps {
  portCode: string;
}

export const MobileAppCard: React.FC<MobileAppCardProps> = ({ portCode }) => {
  const { user, signOut } = useAuth();
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const accountId = user?.id || '00000000-0000-0000-0000-000000000001';
  const accountName = user?.name || 'Lab Engineer';

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(
        `${API_BASE}/api/v1/mobile/info?account_id=${encodeURIComponent(accountId)}&account_name=${encodeURIComponent(accountName)}`
      );
      const data = await resp.json();
      if (!resp.ok || !data?.ok) throw new Error(data?.detail || `HTTP ${resp.status}`);
      setInfo(data as MobileInfo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch mobile OTP from backend.');
    } finally {
      setLoading(false);
    }
  }, [accountId, accountName]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => void loadInfo());
    return () => window.cancelAnimationFrame(raf);
  }, [loadInfo]);

  const handleRefreshOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`${API_BASE}/api/v1/mobile/otp/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account_id: accountId, account_name: accountName }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) throw new Error(data?.detail || `HTTP ${resp.status}`);
      setInfo((prev) => ({
        ...(prev || { active_installs: 0 }),
        ...data,
      }));
      setFeedback('New 6-digit OTP issued in MySQL. Old code is now invalid.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    const url = info?.download_url || `${window.location.origin}/mobile-download`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback(`Copy this link: ${url}`);
    }
  };

  const triggerTestAlarm = (level: 'ROUGH' | 'EXTREME' | 'SURGE') => {
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    const waveValue = level === 'SURGE' ? '6.2 m (Storm Surge Test)' : level === 'EXTREME' ? '4.5 m (Extreme Wave Test)' : '2.8 m (Rough Sea Test)';
    window.dispatchEvent(
      new CustomEvent('waveguard-emergency-alarm', {
        detail: {
          level,
          label: level === 'SURGE' ? 'STORM SURGE ALARM' : level === 'EXTREME' ? 'EXTREME WAVE ALARM' : 'ROUGH WAVE ALARM',
          waveValue,
          portCode,
        },
      })
    );
  };

  const handleDeleteAccountWipe = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(
        `${API_BASE}/api/v1/mobile/account/${encodeURIComponent(accountId)}`,
        { method: 'DELETE' }
      );
      const data = await resp.json();
      if (!resp.ok || !data?.ok) throw new Error(data?.detail || `HTTP ${resp.status}`);
      setFeedback(
        `Account revoked (${data.installs_revoked} mobile app session(s) marked for auto-wipe, ${data.otps_cleared} OTP(s) invalidated).`
      );
      setConfirmDelete(false);
      await loadInfo();
      if (data.users_deleted > 0) {
        window.setTimeout(() => void signOut(), 1400);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account revocation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title="Mobile App Download (6-Digit OTP Protected PWA)"
      subtitle="Open the download link on your phone (same Wi-Fi), enter the live 6-digit OTP shown below, and install the full WAVEGUARD mobile app with rough/extreme/storm-surge siren alarms & automatic watermarked emergency lab reports (no green tick needed)."
      action={
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/40 px-2.5 py-1 text-[11px] font-mono font-bold text-primary">
          <Lock size={12} />
          {info?.active_installs ?? 0} Active Mobile
        </span>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Live 6-Digit OTP Display */}
          <div className="lg:col-span-5 rounded-2xl border-2 border-primary/50 bg-[#040B18] p-4 flex flex-col justify-between gap-3 shadow-[0_0_24px_-8px_rgba(0,229,255,0.45)]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-300">
                One-Time Download OTP
              </span>
              <button
                type="button"
                onClick={() => void handleRefreshOtp()}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/45 bg-surface-2 px-2.5 py-1 text-[10.5px] font-bold text-primary hover:bg-primary/15 disabled:opacity-50"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                Refresh OTP
              </button>
            </div>

            <div className="text-center py-1">
              <div className="font-mono text-4xl font-extrabold tracking-[0.28em] text-[#00E5FF] tabular-nums select-all">
                {info?.otp_code || '------'}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-1">
                {info?.expires_at
                  ? `Expires: ${new Date(info.expires_at).toLocaleTimeString()} (single-use)`
                  : 'Loading from MySQL…'}
              </div>
            </div>
          </div>

          {/* Shareable Phone Download Link + Alarm Tests */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3">
            <div className="rounded-xl border border-border bg-surface-2 p-3.5 space-y-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                Phone Download Link (Same Wi-Fi Network)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[200px] rounded-lg bg-[#040B18] border border-border px-3 py-2 text-xs font-mono text-primary truncate">
                  {info?.download_url || `${window.location.origin}/mobile-download`}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover"
                >
                  {copied ? <Check size={13} /> : null}
                  {copied ? 'Copied!' : 'Copy Link'}
                </button>
                <a
                  href="/mobile-download"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-[#040B18] px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10"
                >
                  Open <ExternalLink size={12} />
                </a>
              </div>
              <p className="text-[10.5px] text-slate-400 leading-snug">
                Note: This installs the full responsive <strong>WAVEGUARD Mobile PWA</strong> (every dashboard, ocean map, ship tracker &amp; report feature).
              </p>
            </div>

            {/* Mobile Emergency Wave Alarm Triggers */}
            <div className="rounded-xl border border-amber-400/35 bg-[#040B18] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-300">
                <strong className="text-amber-300 inline-flex items-center gap-1">
                  <AlertTriangle size={13} /> Mobile Wave Alarm Test:
                </strong>{' '}
                Siren + vibrate + auto watermarked report (no green tick)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['ROUGH', 'EXTREME', 'SURGE'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => triggerTestAlarm(lvl)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-colors',
                      lvl === 'SURGE'
                        ? 'bg-red-500/20 border-red-400/60 text-red-200 hover:bg-red-500/35'
                        : lvl === 'EXTREME'
                        ? 'bg-orange-500/20 border-orange-400/60 text-orange-200 hover:bg-orange-500/35'
                        : 'bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/35'
                    )}
                  >
                    Test {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Account Deletion -> Auto-Wipe Linked Mobile App */}
        <div className="rounded-xl border border-danger/35 bg-danger-light/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-200 leading-snug max-w-2xl">
            <strong className="text-danger">Remote Mobile Auto-Wipe:</strong> Deleting/revoking this account clears all OTPs and signals every linked mobile app to wipe its local data, offline cache &amp; service worker automatically. <em>(Browsers cannot forcibly remove OS home-screen icons without MDM.)</em>
          </div>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-danger/50 bg-[#1B070A] px-3 py-1.5 text-[11px] font-bold text-danger hover:bg-danger hover:text-white transition-colors"
            >
              <Trash2 size={13} />
              Delete Account &amp; Wipe App
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDeleteAccountWipe()}
                disabled={loading}
                className="rounded-lg bg-danger px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                Confirm Wipe
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-600 px-2.5 py-1.5 text-[11px] text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-lg border border-danger/50 bg-danger-light px-3 py-1.5 text-[11px] text-danger">
            {error}
          </p>
        )}
        {feedback && (
          <p className="rounded-lg border border-primary/40 bg-primary-light px-3 py-1.5 text-[11px] text-heading">
            {feedback}
          </p>
        )}
      </div>
    </Card>
  );
};
