import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Lock, ShieldAlert, Waves } from '../components/ui/FlatIcons';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  `${window.location.protocol}//${window.location.hostname}:8008`;

const OCEANX_APK_URL =
  (import.meta.env.VITE_OCEANX_APK_URL as string | undefined)?.trim() || '';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface VerifiedInstall {
  install_token: string;
  account_id: string;
  account_name: string;
  bundle_url: string;
}

export const MobileDownloadPage: React.FC = () => {
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installInfo, setInstallInfo] = useState<VerifiedInstall | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = otp.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Please enter the exact 6-digit OTP shown on your WAVEGUARD desktop.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch(`${API_BASE}/api/v1/mobile/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp_code: clean }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.detail || `Verification failed (HTTP ${resp.status})`);
      }

      const info: VerifiedInstall = {
        install_token: data.install_token,
        account_id: data.account_id,
        account_name: data.account_name,
        bundle_url: `${API_BASE}${data.bundle_url}`,
      };
      localStorage.setItem('wg_mobile_install_token', info.install_token);
      localStorage.setItem('wg_mobile_account_id', info.account_id);
      setInstallInfo(info);

      // Register Service Worker so phone can install the full standalone PWA
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }

      // Immediately start downloading the standalone launcher bundle
      const a = document.createElement('a');
      a.href = info.bundle_url;
      a.download = 'WAVEGUARD-Mobile.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handlePwaInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
    } else {
      window.location.href = `/?wg_install=${installInfo?.install_token || ''}`;
    }
  };

  return (
    <div className="min-h-screen bg-[#030A14] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-primary/45 bg-[#061224] p-6 shadow-[0_0_40px_-10px_rgba(0,229,255,0.4)] space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-primary/15 border border-primary/45 flex items-center justify-center text-primary">
            <Waves size={24} />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-white">WAVEGUARD Mobile</h1>
            <p className="text-xs text-slate-400">OTP-Protected App Download &amp; Install</p>
          </div>
        </div>

        {!installInfo ? (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="rounded-xl border border-border bg-[#030A14] p-3.5 text-xs text-slate-300 leading-relaxed">
              <div className="flex items-center gap-1.5 font-bold text-primary mb-1">
                <Lock size={14} />
                6-Digit Security Code Required
              </div>
              Open <strong>WAVEGUARD → Report &amp; Lab Notes</strong> on your desktop and enter the live 6-digit OTP to unlock &amp; start downloading the mobile app.
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Enter 6-Digit OTP
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoFocus
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                className="w-full rounded-xl border border-primary/50 bg-[#030A14] px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.55em] text-primary placeholder:text-slate-600 focus:border-primary focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-danger/50 bg-danger-light px-3 py-2 text-xs text-danger flex items-center gap-2">
                <ShieldAlert size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-[#030A14] hover:bg-primary-hover disabled:opacity-45 transition-colors"
            >
              <Download size={16} />
              {busy ? 'Verifying OTP…' : 'Verify & Download Mobile App'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-400/55 bg-emerald-500/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <CheckCircle2 size={18} className="text-emerald-400" />
                Verified — Download Started!
              </div>
              <p className="text-xs text-slate-300">
                Authorized for <strong>{installInfo.account_name}</strong> (ID: <code className="text-primary">{installInfo.account_id}</code>).
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handlePwaInstall()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-[#030A14] hover:bg-primary-hover"
            >
              <Download size={16} />
              {deferredPrompt ? 'Install to Home Screen (App Icon)' : 'Launch Full WAVEGUARD Mobile App'}
            </button>

            <a
              href={installInfo.bundle_url}
              download="WAVEGUARD-Mobile.html"
              className="block w-full text-center rounded-xl border border-primary/40 bg-[#030A14] px-4 py-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
            >
              Download Launcher Again (WAVEGUARD-Mobile.html)
            </a>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              On iPhone Safari: tap <strong>Share → Add to Home Screen</strong>. On Android Chrome: tap <strong>Install / Add to Home Screen</strong>. Everything on the website works inside this mobile app, including live <strong>Rough / Extreme / Storm Surge wave alarms</strong> and automatic watermarked emergency lab reports. If the desktop account is deleted, all local app data wipes automatically.
            </p>
          </div>
        )}
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300">Native Android AR App (Seabased S2.7)</span>
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-[#1b1200]">
              APK
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Install the standalone ARCore Android app for 1:1 full-scale floor placement, underwater X-Ray, Cutaway &amp; offline bundled GLBs.
          </p>
          <div className="flex flex-wrap gap-2">
            {OCEANX_APK_URL ? (
              <a
                href={OCEANX_APK_URL}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-[#1b1200] hover:bg-amber-300"
              >
                <Download size={13} />
                Download Android AR APK
              </a>
            ) : (
              <a
                href="/ocean-x-ar"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-[#030A14] px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/15"
              >
                Open WebXR AR Viewer →
              </a>
            )}
            <button
              type="button"
              onClick={() => void handlePwaInstall()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-[#030A14] px-3 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10"
            >
              Install Web App (PWA)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
