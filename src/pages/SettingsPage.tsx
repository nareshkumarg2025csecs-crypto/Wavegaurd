import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Save, ShieldCheck, Wifi } from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import type { DeviceSettings } from '../types/waveguard';

export const SettingsPage: React.FC = () => {
  const { settings, selectedDeviceId, updateSettings, mode } = useWaveGuard();
  const [form, setForm] = useState<DeviceSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        ...settings,
        thresholds: { ...settings.thresholds },
        notifications: { ...settings.notifications },
      });
    }
  }, [settings]);

  if (!form) {
    return (
      <div className="rounded-2xl bg-surface border border-border p-8 text-sm text-muted">
        Loading device configuration...
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await updateSettings(form);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            System Settings
          </h1>
          <p className="text-sm text-body mt-1">
            Configure protection thresholds, auto-cutoff relay logic, and alert preferences.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 transition-colors shadow-sm self-start"
        >
          <Save size={16} strokeWidth={1.8} />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {savedBanner && (
        <div className="rounded-2xl border border-success/30 bg-success-light px-4 py-3 flex items-center gap-2 text-sm font-medium text-success">
          <CheckCircle2 size={18} strokeWidth={1.8} />
          Settings saved and applied to {selectedDeviceId}.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Protection Thresholds */}
        <Card
          className="lg:col-span-7"
          title="Protection Thresholds"
          subtitle="Exceeding any limit generates an alert and triggers auto-cutoff if armed"
          action={<ShieldCheck size={18} strokeWidth={1.8} className="text-primary" />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-heading mb-1.5">
                Max Wave Height (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={form.thresholds.maxWaveHeightCm}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, maxWaveHeightCm: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-heading mb-1.5">
                Max Generator Voltage (V)
              </label>
              <input
                type="number"
                step="0.5"
                value={form.thresholds.maxVoltageV}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, maxVoltageV: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-heading mb-1.5">
                Max Generator Current (A)
              </label>
              <input
                type="number"
                step="0.1"
                value={form.thresholds.maxCurrentA}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, maxCurrentA: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-heading mb-1.5">
                Max Output Power (W)
              </label>
              <input
                type="number"
                step="0.5"
                value={form.thresholds.maxPowerW}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, maxPowerW: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-heading mb-1.5">
                Buoy Tilt Limit (°)
              </label>
              <input
                type="number"
                step="1"
                value={form.thresholds.maxTiltDeg}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, maxTiltDeg: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-heading">Auto-Cutoff Protection</p>
                <p className="text-[11px] text-muted">
                  Isolate DC motor load on over-voltage/power
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.thresholds.autoCutoff}
                onChange={(e) =>
                  setForm({
                    ...form,
                    thresholds: { ...form.thresholds, autoCutoff: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
              />
            </div>
          </div>
        </Card>

        {/* Device & Notification Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <Card
            title="Device Configuration"
            subtitle="Active telemetry endpoint"
            action={<Wifi size={18} strokeWidth={1.8} className="text-primary" />}
          >
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-border/70">
                <span className="text-body">Device ID</span>
                <span className="font-semibold text-heading">{selectedDeviceId}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/70">
                <span className="text-body">Data Mode</span>
                <span className="font-semibold text-primary uppercase">{mode}</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">
                  Offline Watchdog Timeout (seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={form.notifications.offlineTimeoutSec}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      notifications: {
                        ...form.notifications,
                        offlineTimeoutSec: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm font-semibold text-heading tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>
            </div>
          </Card>

          <Card
            title="Notification Preferences"
            subtitle="Alert routing behavior"
            action={<Bell size={18} strokeWidth={1.8} className="text-primary" />}
          >
            <div className="space-y-3">
              <label className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-heading block">Email Alerts</span>
                  <span className="text-[11px] text-muted">Send critical alert summaries</span>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifications.emailAlerts}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      notifications: { ...form.notifications, emailAlerts: e.target.checked },
                    })
                  }
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-heading block">
                    High Severity Only
                  </span>
                  <span className="text-[11px] text-muted">
                    Suppress Info &amp; Warning notifications
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifications.highSeverityOnly}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      notifications: {
                        ...form.notifications,
                        highSeverityOnly: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-heading block">
                    Audible Chime
                  </span>
                  <span className="text-[11px] text-muted">Play alert tone in browser</span>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifications.soundAlerts}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      notifications: { ...form.notifications, soundAlerts: e.target.checked },
                    })
                  }
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
              </label>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
};
