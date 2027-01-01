import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Crosshair,
  Globe,
  History,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
  Usb,
  Wifi,
  WifiOff,
} from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { CesiumGodEyeMap, type GlobalDevicePin } from '../components/CesiumGodEyeMap';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatDateTime, formatRelativeTime } from '../lib/utils';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8008';

export interface DeviceLocationRecord {
  id: number;
  device_id: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  source: 'WIFI_GEOLOCATION' | 'IP_GEOLOCATION' | 'MANUAL_REFERENCE' | 'SIMULATED';
  ap_count: number;
  confidence: 'HIGH_CONFIDENCE' | 'MEDIUM_CONFIDENCE' | 'LOW_CONFIDENCE' | 'UNAVAILABLE';
  status: string;
  diagnostic_message: string;
  jump_flagged: boolean;
  timestamp: string;
  age_seconds: number | null;
  is_stale: boolean;
  distance_from_prev_m?: number | null;
}

const CONFIDENCE_STYLE: Record<DeviceLocationRecord['confidence'], string> = {
  HIGH_CONFIDENCE: 'bg-success-light text-success border-success/35',
  MEDIUM_CONFIDENCE: 'bg-cyan-light text-primary border-primary/35',
  LOW_CONFIDENCE: 'bg-warning-light text-warning border-warning/35',
  UNAVAILABLE: 'bg-danger-light text-danger border-danger/35',
};

const SOURCE_STYLE: Record<DeviceLocationRecord['source'], string> = {
  WIFI_GEOLOCATION: 'bg-primary-light text-primary border-primary/35',
  IP_GEOLOCATION: 'bg-warning-light text-warning border-warning/35',
  MANUAL_REFERENCE: 'bg-ocean-indigo/20 text-ocean-indigo border-ocean-indigo/35',
  SIMULATED: 'bg-danger-light text-danger border-danger/35',
};

export const LocationPage: React.FC = () => {
  const { selectedDeviceId } = useWaveGuard();

  const [latestLoc, setLatestLoc] = useState<DeviceLocationRecord | null>(null);
  const [lastAttempt, setLastAttempt] = useState<DeviceLocationRecord | null>(null);
  const [history, setHistory] = useState<DeviceLocationRecord[]>([]);
  const [allDevices, setAllDevices] = useState<GlobalDevicePin[]>([]);
  const [mapEngine, setMapEngine] = useState<'cesium3d' | 'cesium2d' | 'fallback2d'>('cesium3d');
  const [showHistory, setShowHistory] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [loading, setLoading] = useState(false);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState('LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // USB Serial ESP32 connection + Device Location / Manual Reference pin state
  const [usbStatus, setUsbStatus] = useState<'idle' | 'connected' | 'unsupported' | 'error'>('idle');
  const [usbLog, setUsbLog] = useState<string>('');
  const [detectedEspId, setDetectedEspId] = useState<string>(selectedDeviceId);
  const [manualLat, setManualLat] = useState<string>('');
  const [manualLng, setManualLng] = useState<string>('');
  const [deviceAccuracyM, setDeviceAccuracyM] = useState<number | null>(null);
  const [deviceGeoStatus, setDeviceGeoStatus] = useState<
    'idle' | 'locating' | 'locked' | 'denied' | 'unsupported' | 'error'
  >('idle');
  const [geoSourceLabel, setGeoSourceLabel] = useState<string>('');
  const [liveTrackDevice, setLiveTrackDevice] = useState<boolean>(false);
  const [savingManual, setSavingManual] = useState(false);

  const handleConnectUsb = async () => {
    const nav = navigator as Navigator & {
      serial?: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          readable: ReadableStream<Uint8Array> | null;
        }>;
      };
    };
    if (!nav.serial) {
      setUsbStatus('unsupported');
      setActionFeedback('Web Serial API requires Chrome or Edge over localhost/HTTPS.');
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 115200 });
      setUsbStatus('connected');
      setActionFeedback('USB ESP32 connected at 115200 baud. Waiting for Chip ID...');
      if (!port.readable) return;
      const reader = port.readable.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      // Read asynchronously without blocking UI
      (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split(/\r?\n/);
            buf = lines.pop() ?? '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              setUsbLog(trimmed.slice(0, 140));
              if (trimmed.startsWith('{') && trimmed.includes('esp32_id')) {
                try {
                  const parsed = JSON.parse(trimmed);
                  if (parsed.esp32_id) {
                    setDetectedEspId(String(parsed.esp32_id));
                    setActionFeedback(`Detected ESP32 Hardware ID: ${parsed.esp32_id}`);
                  }
                } catch {
                  // Ignore partial JSON line
                }
              }
            }
          }
        } catch {
          setUsbStatus('idle');
        }
      })();
    } catch {
      setUsbStatus('error');
      setActionFeedback('USB port selection canceled or failed to open.');
    }
  };

  const fetchLocationData = useCallback(async () => {
    setLoading(true);
    try {
      const [latestResp, histResp, allResp] = await Promise.all([
        fetch(`${API_BASE}/api/v1/device/${encodeURIComponent(selectedDeviceId)}/location/latest`),
        fetch(`${API_BASE}/api/v1/device/${encodeURIComponent(selectedDeviceId)}/location/history?limit=40`),
        fetch(`${API_BASE}/api/v1/devices/locations`).catch(() => null),
      ]);
      if (!latestResp.ok || !histResp.ok) {
        throw new Error(`Backend HTTP ${latestResp.status}`);
      }
      const latestJson = await latestResp.json();
      const histJson = await histResp.json();
      if (allResp && allResp.ok) {
        const allJson = await allResp.json();
        setAllDevices(Array.isArray(allJson.devices) ? allJson.devices : []);
      }

      setBackendReachable(true);
      setLatestLoc(latestJson.location ?? null);
      setLastAttempt(latestJson.last_attempt ?? null);
      setStatusMessage(
        latestJson.message || 'LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA'
      );
      setHistory(Array.isArray(histJson.history) ? histJson.history : []);
    } catch {
      setBackendReachable(false);
      setLatestLoc(null);
      setHistory([]);
      setStatusMessage('LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA');
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId]);

  const savePinToMySQL = useCallback(
    async (opts: {
      deviceId: string;
      latitude: number;
      longitude: number;
      accuracyM: number;
      note: string;
    }) => {
      setSavingManual(true);
      try {
        const clampedAcc = Math.max(1, Math.min(50000, Number(opts.accuracyM.toFixed(1))));
        const resp = await fetch(`${API_BASE}/api/v1/device/location/manual`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            device_id: opts.deviceId,
            latitude: opts.latitude,
            longitude: opts.longitude,
            accuracy_m: clampedAcc,
            note: opts.note,
          }),
        });
        const json = await resp.json();
        if (resp.ok && json.ok) {
          setActionFeedback(
            `Saved ${opts.deviceId} (${opts.latitude.toFixed(6)}, ${opts.longitude.toFixed(6)}, ±${clampedAcc} m) to MySQL!`
          );
          await fetchLocationData();
        } else {
          setActionFeedback(json.detail || 'Could not save coordinate to MySQL.');
        }
      } catch {
        setActionFeedback(`Cannot reach MySQL API at ${API_BASE}.`);
      } finally {
        setSavingManual(false);
      }
    },
    [fetchLocationData]
  );

  const handleUseBrowserGeo = useCallback(
    (autoSave = false, silentOnDeny = false) => {
      if (!navigator.geolocation) {
        setDeviceGeoStatus('unsupported');
        if (!silentOnDeny) {
          setActionFeedback('Device geolocation is not supported in this browser.');
        }
        return;
      }
      setDeviceGeoStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 15;
          setManualLat(lat.toFixed(6));
          setManualLng(lng.toFixed(6));
          setDeviceAccuracyM(acc);
          setDeviceGeoStatus('locked');
          setGeoSourceLabel(`Device Location (±${Math.round(acc)} m)`);

          const targetId = detectedEspId.trim() || selectedDeviceId;
          if (autoSave) {
            void savePinToMySQL({
              deviceId: targetId,
              latitude: lat,
              longitude: lng,
              accuracyM: acc,
              note: `Captured from connected device browser geolocation (MANUAL_REFERENCE, ±${Math.round(acc)} m).`,
            });
          } else {
            setActionFeedback(
              `Locked device location: ${lat.toFixed(6)}, ${lng.toFixed(6)} (±${Math.round(acc)} m). Click "Save to MySQL" to pin it on the 3D Earth.`
            );
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setDeviceGeoStatus('denied');
            if (!silentOnDeny) {
              setActionFeedback(
                'Location permission denied. Allow location access in your browser bar (or enter latitude/longitude manually).'
              );
            }
          } else {
            setDeviceGeoStatus('error');
            if (!silentOnDeny) {
              setActionFeedback(
                `Could not get device location (${err.message || 'timeout'}). Check OS Location Services and try again.`
              );
            }
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    },
    [detectedEspId, savePinToMySQL, selectedDeviceId]
  );

  // Auto-request device location once when opening /location so lat & lng fill from the device automatically
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 15;
        setManualLat((prev) => prev || lat.toFixed(6));
        setManualLng((prev) => prev || lng.toFixed(6));
        setDeviceAccuracyM((prev) => prev ?? acc);
        setDeviceGeoStatus('locked');
        setGeoSourceLabel(`Device Location (±${Math.round(acc)} m)`);
      },
      (err) => {
        setDeviceGeoStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, []);

  // Optional live tracking via watchPosition when user toggles Live Track ON
  useEffect(() => {
    if (!liveTrackDevice || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 15;
        setManualLat(lat.toFixed(6));
        setManualLng(lng.toFixed(6));
        setDeviceAccuracyM(acc);
        setDeviceGeoStatus('locked');
        setGeoSourceLabel(`Live Device Track (±${Math.round(acc)} m)`);
      },
      () => {
        setDeviceGeoStatus('error');
        setLiveTrackDevice(false);
        setActionFeedback('Live device location tracking stopped (permission denied or unavailable).');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 2000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [liveTrackDevice]);

  const handleSaveManualPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setActionFeedback('Enter valid latitude (-90..90) and longitude (-180..180), or click "Get Device Location".');
      return;
    }
    const targetId = detectedEspId.trim() || selectedDeviceId;
    const acc = deviceAccuracyM ?? 15;
    await savePinToMySQL({
      deviceId: targetId,
      latitude: lat,
      longitude: lng,
      accuracyM: acc,
      note:
        deviceGeoStatus === 'locked'
          ? `Saved from connected device geolocation via USB ESP32 registration (MANUAL_REFERENCE, ±${Math.round(acc)} m).`
          : 'Saved manually from Device Location page via USB ESP32 registration (MANUAL_REFERENCE).',
    });
  };

  useEffect(() => {
    fetchLocationData();
  }, [fetchLocationData]);

  useEffect(() => {
    if (!autoUpdate) return;
    const id = window.setInterval(fetchLocationData, 15000);
    return () => window.clearInterval(id);
  }, [autoUpdate, fetchLocationData]);

  const handleLocateDevice = async () => {
    setActionFeedback(null);
    try {
      const resp = await fetch(
        `${API_BASE}/api/v1/device/${encodeURIComponent(selectedDeviceId)}/location/locate-request`,
        { method: 'POST' }
      );
      const data = await resp.json();
      setActionFeedback(
        resp.ok
          ? data.message || 'Locate request queued for ESP32 next scan.'
          : data.detail || 'Could not queue locate request.'
      );
      fetchLocationData();
    } catch {
      setActionFeedback(`Positioning backend unreachable at ${API_BASE}. Start FastAPI server first.`);
    }
  };

  // Compute local SVG projection strictly from actual backend coordinates (never fake defaults!)
  const plotGeometry = useMemo(() => {
    if (!latestLoc || latestLoc.latitude === null || latestLoc.longitude === null) return null;
    const validPts = history.filter((h) => h.latitude !== null && h.longitude !== null);
    const centerLat = latestLoc.latitude;
    const centerLng = latestLoc.longitude;
    const accM = Math.max(15, latestLoc.accuracy_m ?? 50);

    // Scale meters so the accuracy circle fills cleanly inside the viewport
    const metersPerDegLat = 111320;
    const metersPerDegLng = 111320 * Math.cos((centerLat * Math.PI) / 180);

    const offsets = validPts.map((pt) => ({
      id: pt.id,
      dx: ((pt.longitude as number) - centerLng) * metersPerDegLng,
      dy: ((pt.latitude as number) - centerLat) * metersPerDegLat,
    }));

    const maxOffset = Math.max(accM * 1.45, ...offsets.map((o) => Math.hypot(o.dx, o.dy) * 1.25), 60);
    const toSvg = (dx: number, dy: number) => ({
      x: 200 + (dx / maxOffset) * 145,
      y: 160 - (dy / maxOffset) * 120,
    });

    const radiusPx = Math.max(18, Math.min(125, (accM / maxOffset) * 145));
    const polyline = offsets
      .slice()
      .reverse()
      .map((o) => {
        const p = toSvg(o.dx, o.dy);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');

    return { radiusPx, polyline, count: validPts.length };
  }, [latestLoc, history]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-border px-2.5 py-0.5 text-[11px] font-semibold text-heading">
              <MapPin size={12} className="text-primary" />
              {selectedDeviceId}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                backendReachable === true
                  ? 'bg-success-light text-success border-success/30'
                  : backendReachable === false
                  ? 'bg-danger-light text-danger border-danger/35'
                  : 'bg-white/5 text-muted border-border'
              )}
            >
              {backendReachable ? <Wifi size={12} /> : <WifiOff size={12} />}
              {backendReachable === true
                ? 'Positioning API Online'
                : backendReachable === false
                ? 'Backend Offline'
                : 'Connecting...'}
            </span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight mt-1.5">
            Device Location (Wi-Fi Positioning)
          </h1>
          <p className="text-xs text-body mt-0.5 max-w-2xl">
            Estimates floating buoy position from ESP32 nearby Wi-Fi BSSID scans via the
            FastAPI backend and Google Geolocation API. No GPS hardware used.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleConnectUsb}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all',
              usbStatus === 'connected'
                ? 'bg-success-light text-success border-success/45'
                : 'bg-ocean-indigo/20 text-ocean-indigo border-ocean-indigo/40 hover:bg-ocean-indigo/30'
            )}
          >
            <Usb size={14} />
            {usbStatus === 'connected' ? 'USB Connected' : 'Connect ESP32 (USB)'}
          </button>
          <a
            href={`/globe.html?device=${encodeURIComponent(detectedEspId || selectedDeviceId)}&api=${encodeURIComponent(API_BASE)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-success/40 bg-success-light px-3.5 py-2 text-xs font-bold text-success hover:bg-success/25 transition-all"
          >
            <Globe size={14} />
            Open in 3D World
          </a>
          <button
            type="button"
            onClick={handleLocateDevice}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover transition-all shadow-glow"
          >
            <Crosshair size={14} />
            Locate Device
          </button>
          <button
            type="button"
            onClick={fetchLocationData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-heading hover:border-primary/40 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
              showHistory
                ? 'bg-cyan-light text-primary border-primary/40'
                : 'bg-surface-2 text-heading border-border hover:border-primary/40'
            )}
          >
            <History size={14} />
            History ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setAutoUpdate((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
              autoUpdate
                ? 'bg-success-light text-success border-success/35'
                : 'bg-surface-2 text-muted border-border'
            )}
          >
            <Radio size={13} />
            Auto: {autoUpdate ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div className="rounded-xl border border-primary/35 bg-primary-light px-4 py-2.5 text-xs font-medium text-heading">
          {actionFeedback}
        </div>
      )}

      {/* USB ESP32 Hardware ID Registration & Save to MySQL */}
      <Card
        title="USB ESP32 Registration & 3D World Pin"
        subtitle="Connect your ESP32 via USB cable (Chrome/Edge Web Serial) to read its Chip ID. Latitude and longitude auto-fill from this device's Location Services (since ESP32 has no GPS chip) and save to MySQL as MANUAL_REFERENCE."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleUseBrowserGeo(false, false)}
              className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors"
            >
              <Crosshair size={12} />
              {deviceGeoStatus === 'locating' ? 'Locating...' : 'Get Device Location'}
            </button>
            <button
              type="button"
              onClick={() => handleUseBrowserGeo(true, false)}
              disabled={savingManual}
              className="inline-flex items-center gap-1 rounded-lg border border-success/40 bg-success-light px-2.5 py-1 text-[11px] font-semibold text-success hover:bg-success/20 transition-colors disabled:opacity-50"
            >
              <MapPin size={12} />
              Locate &amp; Save
            </button>
            <button
              type="button"
              onClick={() => setLiveTrackDevice((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                liveTrackDevice
                  ? 'border-primary bg-primary text-[#030A14]'
                  : 'border-border bg-surface-2 text-muted hover:text-heading'
              )}
            >
              <Radio size={11} />
              Live Track: {liveTrackDevice ? 'ON' : 'OFF'}
            </button>
          </div>
        }
      >
        <form onSubmit={handleSaveManualPin} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
              ESP32 Hardware / Device ID
            </label>
            <input
              type="text"
              required
              value={detectedEspId}
              onChange={(e) => setDetectedEspId(e.target.value)}
              placeholder="e.g. ESP32_A1B2C3D4"
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-heading focus:border-primary focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
              Latitude (Device)
            </label>
            <input
              type="number"
              step="any"
              required
              value={manualLat}
              onChange={(e) => {
                setManualLat(e.target.value);
                setGeoSourceLabel('Manual entry');
                setDeviceAccuracyM(null);
              }}
              placeholder="Auto-detected latitude"
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-heading tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">
              Longitude (Device)
            </label>
            <input
              type="number"
              step="any"
              required
              value={manualLng}
              onChange={(e) => {
                setManualLng(e.target.value);
                setGeoSourceLabel('Manual entry');
                setDeviceAccuracyM(null);
              }}
              placeholder="Auto-detected longitude"
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-heading tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingManual}
              className="w-full rounded-xl bg-primary py-2 text-xs font-bold text-[#030A14] hover:bg-primary-hover disabled:opacity-50"
            >
              {savingManual ? 'Saving...' : 'Save to MySQL'}
            </button>
          </div>
        </form>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-mono',
              deviceGeoStatus === 'locked'
                ? 'text-success'
                : deviceGeoStatus === 'locating'
                ? 'text-primary'
                : deviceGeoStatus === 'denied' || deviceGeoStatus === 'error'
                ? 'text-warning'
                : 'text-muted'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                deviceGeoStatus === 'locked'
                  ? 'bg-success'
                  : deviceGeoStatus === 'locating'
                  ? 'bg-primary animate-pulse'
                  : deviceGeoStatus === 'denied' || deviceGeoStatus === 'error'
                  ? 'bg-warning'
                  : 'bg-slate-500'
              )}
            />
            {deviceGeoStatus === 'locked'
              ? `${geoSourceLabel} • ${manualLat}, ${manualLng}`
              : deviceGeoStatus === 'locating'
              ? 'Requesting latitude & longitude from device location services...'
              : deviceGeoStatus === 'denied'
              ? 'Browser location permission denied — enable it to auto-fill coordinates.'
              : deviceGeoStatus === 'unsupported'
              ? 'Device geolocation unavailable in this browser.'
              : deviceGeoStatus === 'error'
              ? 'Could not acquire device coordinates — retry or check Windows/device Location Services.'
              : 'Waiting for device location...'}
          </span>
          {latestLoc && latestLoc.latitude !== null && latestLoc.longitude !== null && (
            <button
              type="button"
              onClick={() => {
                setManualLat((latestLoc.latitude as number).toFixed(6));
                setManualLng((latestLoc.longitude as number).toFixed(6));
                setDeviceAccuracyM(latestLoc.accuracy_m ?? 15);
                setGeoSourceLabel('Loaded from MySQL');
                setDeviceGeoStatus('idle');
              }}
              className="text-[11px] font-semibold text-primary hover:underline"
            >
              Use saved DB coordinate ({latestLoc.latitude.toFixed(4)}, {latestLoc.longitude.toFixed(4)})
            </button>
          )}
        </div>
        {usbLog && (
          <p className="mt-2.5 text-[11px] font-mono text-primary bg-surface-2 border border-border rounded-lg px-3 py-1.5 truncate">
            USB Serial: {usbLog}
          </p>
        )}
      </Card>

      {/* Full-Width Live Cesium Map */}
      <Card
        title={mapEngine === 'cesium2d' ? 'Live Uncertainty Map — 2D Earth (Cesium)' : 'Live Uncertainty Map — 3D Earth (Cesium)'}
        subtitle="Interactive CesiumJS Earth locked to your real MySQL coordinate (no fabricated default location)"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {latestLoc && (
              <div className="inline-flex rounded-lg bg-surface-2 border border-border p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setMapEngine('cesium3d')}
                  className={cn(
                    'px-2.5 py-0.5 rounded-md transition-colors',
                    mapEngine === 'cesium3d'
                      ? 'bg-primary text-[#030A14]'
                      : 'text-muted hover:text-heading'
                  )}
                >
                  3D Earth
                </button>
                <button
                  type="button"
                  onClick={() => setMapEngine('cesium2d')}
                  className={cn(
                    'px-2.5 py-0.5 rounded-md transition-colors',
                    mapEngine === 'cesium2d'
                      ? 'bg-primary text-[#030A14]'
                      : 'text-muted hover:text-heading'
                  )}
                >
                  2D Earth
                </button>
              </div>
            )}
            {latestLoc && (
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase',
                  SOURCE_STYLE[latestLoc.source]
                )}
              >
                {latestLoc.source}
              </span>
            )}
          </div>
        }
      >
        {!latestLoc || latestLoc.latitude === null || latestLoc.longitude === null ? (
          <div className="h-[540px] sm:h-[620px] rounded-xl bg-[#040914] border border-dashed border-border flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-warning-light border border-warning/35 flex items-center justify-center text-warning">
              <ShieldAlert size={24} />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="font-heading text-base font-bold text-heading">
                {statusMessage}
              </p>
              <p className="text-xs text-body leading-relaxed">
                {backendReachable === false
                  ? `Cannot reach FastAPI positioning backend at ${API_BASE}. Start the backend server to query real Wi-Fi positioning estimates.`
                  : lastAttempt?.diagnostic_message ||
                    'No valid Wi-Fi geolocation fix has been confirmed yet. Wi-Fi positioning requires ≥2 stationary nearby access points and a configured GOOGLE_GEOLOCATION_API_KEY.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {mapEngine !== 'fallback2d' ? (
              <CesiumGodEyeMap
                deviceId={selectedDeviceId}
                latestLoc={latestLoc}
                history={history}
                allDevices={allDevices}
                viewMode={mapEngine === 'cesium2d' ? '2d' : '3d'}
                onViewModeChange={(m) => setMapEngine(m === '2d' ? 'cesium2d' : 'cesium3d')}
                onFallbackTo2D={() => setMapEngine('fallback2d')}
                isStale={latestLoc.is_stale}
                showOceanControls={false}
              />
            ) : (
              <div className="relative h-[540px] sm:h-[620px] rounded-xl bg-[#040914] border border-border overflow-hidden mc-grid">
                <svg viewBox="0 0 400 320" className="w-full h-full">
                  {plotGeometry && (
                    <>
                      <circle
                        cx={200}
                        cy={160}
                        r={plotGeometry.radiusPx}
                        fill="rgba(0, 229, 255, 0.10)"
                        stroke="#00E5FF"
                        strokeWidth={1.6}
                        strokeDasharray="5 4"
                      />
                      {plotGeometry.count >= 2 && (
                        <polyline
                          points={plotGeometry.polyline}
                          fill="none"
                          stroke="#2DD4BF"
                          strokeWidth={1.8}
                          strokeOpacity={0.75}
                        />
                      )}
                    </>
                  )}
                  <line x1={200} y1={18} x2={200} y2={302} stroke="rgba(56,189,248,0.16)" strokeWidth={1} />
                  <line x1={18} y1={160} x2={382} y2={160} stroke="rgba(56,189,248,0.16)" strokeWidth={1} />
                  <circle cx={200} cy={160} r={10} fill="rgba(0,229,255,0.28)" />
                  <circle cx={200} cy={160} r={5} fill="#00E5FF" stroke="#FFFFFF" strokeWidth={1.5} />
                  <text x={200} y={298} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="Inter, sans-serif">
                    Uncertainty Radius: ±{latestLoc.accuracy_m?.toFixed(0) ?? '—'} m
                    {latestLoc.jump_flagged ? ' • Position jump flagged' : ''}
                  </text>
                </svg>

                {latestLoc.is_stale && (
                  <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-light border border-warning/40 px-2.5 py-1 text-[11px] font-semibold text-warning">
                    <Clock size={12} />
                    Last known estimate (stale)
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-muted">
              Powered by CesiumJS Earth in both 3D and 2D modes (Esri Satellite / CARTO Dark / OpenStreetMap) with real-time uncertainty
              rings scaled to the backend accuracy radius. Estimate fluctuation does not mean a stationary buoy is physically drifting.
            </p>
          </div>
        )}
      </Card>

      {/* Positioning Status & Open-Ocean Limitation below the Live Map */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card title="Positioning Status" subtitle="Wi-Fi scan & reliability metadata">
          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-border/70">
              <span className="text-muted">Device ID</span>
              <span className="font-semibold text-heading">{selectedDeviceId}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/70">
              <span className="text-muted">Latitude</span>
              <span className="font-semibold text-heading tabular-nums">
                {latestLoc?.latitude != null ? latestLoc.latitude.toFixed(6) : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/70">
              <span className="text-muted">Longitude</span>
              <span className="font-semibold text-heading tabular-nums">
                {latestLoc?.longitude != null ? latestLoc.longitude.toFixed(6) : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/70">
              <span className="text-muted">Accuracy Radius</span>
              <span className="font-semibold text-primary tabular-nums">
                {latestLoc?.accuracy_m != null ? `±${latestLoc.accuracy_m.toFixed(1)} m` : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/70">
              <span className="text-muted">Usable Wi-Fi APs</span>
              <span className="font-semibold text-heading tabular-nums">
                {latestLoc?.ap_count ?? lastAttempt?.ap_count ?? 0}
              </span>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-border/70">
              <span className="text-muted">Location Quality</span>
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-bold',
                  CONFIDENCE_STYLE[latestLoc?.confidence ?? 'UNAVAILABLE']
                )}
              >
                {(latestLoc?.confidence ?? 'UNAVAILABLE').replace(/_/g, ' ')}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-muted">Last Updated</span>
              <span className="font-semibold text-heading">
                {latestLoc ? formatRelativeTime(latestLoc.timestamp) : 'Never'}
              </span>
            </div>
          </div>
        </Card>

        <Card title="Open-Ocean Limitation" subtitle="Honest hardware constraint">
          <div className="flex items-start gap-2.5 text-xs text-body leading-relaxed">
            <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
            <p>
              Wi-Fi positioning depends on known nearby stationary routers. In open ocean with
              no Wi-Fi access points, the system reports <strong className="text-heading">LOCATION UNAVAILABLE</strong>,
              continues sensor monitoring &amp; protection normally, and never invents coordinates.
            </p>
          </div>
        </Card>
      </div>

      {/* Location History Table */}
      {showHistory && (
        <Card title="Location History" subtitle="Previous valid backend estimates (raw BSSIDs hidden)">
          {history.length === 0 ? (
            <p className="text-xs text-muted">No valid positioning estimates recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-muted border-b border-border">
                  <tr>
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Lat / Lng</th>
                    <th className="py-2 pr-3">Accuracy</th>
                    <th className="py-2 pr-3">Delta Move</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2">Quality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 tabular-nums">
                  {history.map((h) => (
                    <tr key={h.id} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3 text-body whitespace-nowrap">{formatDateTime(h.timestamp)}</td>
                      <td className="py-2 pr-3 font-semibold text-heading whitespace-nowrap">
                        {h.latitude?.toFixed(5)}, {h.longitude?.toFixed(5)}
                      </td>
                      <td className="py-2 pr-3 text-primary">±{h.accuracy_m?.toFixed(1) ?? '—'} m</td>
                      <td className="py-2 pr-3 text-body">
                        {h.distance_from_prev_m != null ? `${h.distance_from_prev_m.toFixed(1)} m` : '—'}
                      </td>
                      <td className="py-2 pr-3">
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold', SOURCE_STYLE[h.source])}>
                          {h.source}
                        </span>
                      </td>
                      <td className="py-2">
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold', CONFIDENCE_STYLE[h.confidence])}>
                          {h.confidence.replace('_CONFIDENCE', '')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
