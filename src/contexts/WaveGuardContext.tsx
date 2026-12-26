import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { dataService } from '../services/dataService';
import type {
  AlertItem,
  DataMode,
  Device,
  DeviceSettings,
  DeviceStatus,
  NoteCategory,
  NoteItem,
  TelemetryPoint,
} from '../types/waveguard';
import { useAuth } from './AuthContext';

interface WaveGuardContextValue {
  mode: DataMode;
  devices: Device[];
  selectedDeviceId: string;
  setSelectedDeviceId: (id: string) => void;
  telemetry: TelemetryPoint[];
  latest: TelemetryPoint | null;
  previous: TelemetryPoint | null;
  alerts: AlertItem[];
  unreadAlertsCount: number;
  notes: NoteItem[];
  settings: DeviceSettings | null;
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  deviceStatus: DeviceStatus;
  lastUpdatedAt: string | null;
  uptimeSeconds: number;
  connectionQualityPct: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  acknowledgeAlert: (id: string) => Promise<void>;
  addNote: (input: {
    category: NoteCategory;
    title: string;
    body: string;
    includeSnapshot: boolean;
  }) => Promise<NoteItem>;
  editNote: (id: string, patch: Partial<Pick<NoteItem, 'category' | 'title' | 'body'>>) => Promise<void>;
  removeNote: (id: string) => Promise<void>;
  updateSettings: (next: DeviceSettings) => Promise<void>;
  refreshAll: () => Promise<void>;
}

const WaveGuardContext = createContext<WaveGuardContextValue | undefined>(undefined);

export const WaveGuardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const mode = dataService.getMode();

  const [devices, setDevices] = useState<Device[]>([
    { id: 'WAVEGUARD_001', name: 'WaveGuard Tank Prototype #1', status: 'online', last_seen: null },
  ]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('WAVEGUARD_001');
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [settings, setSettings] = useState<DeviceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [uptimeSeconds, setUptimeSeconds] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const settingsRef = useRef<DeviceSettings | null>(null);
  settingsRef.current = settings;

  const lastArrivalMsRef = useRef<number>(Date.now());

  const loadInitial = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [devs, hist, alts, nts, cfg] = await Promise.all([
        dataService.fetchDevices(),
        dataService.fetchTelemetry(selectedDeviceId, 24, 600),
        dataService.fetchAlerts(selectedDeviceId),
        dataService.fetchNotes(selectedDeviceId),
        dataService.fetchSettings(selectedDeviceId),
      ]);
      if (devs.length > 0) setDevices(devs);
      setTelemetry(hist);
      setAlerts(alts);
      setNotes(nts);
      setSettings(cfg);
      if (hist.length > 0) {
        const lastTs = hist[hist.length - 1].created_at;
        setLastUpdatedAt(lastTs);
        lastArrivalMsRef.current = new Date(lastTs).getTime();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load telemetry data');
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId, user]);

  useEffect(() => {
    if (!user) return;
    loadInitial();
  }, [loadInitial, user]);

  useEffect(() => {
    if (!user) return;

    const unsubTelemetry = dataService.subscribeTelemetry(
      selectedDeviceId,
      (point) => {
        lastArrivalMsRef.current = Date.now();
        setLastUpdatedAt(point.created_at);
        setIsOffline(false);
        setTelemetry((prev) => {
          const next = [...prev, point];
          return next.length > 1500 ? next.slice(next.length - 1500) : next;
        });
      },
      () => settingsRef.current
    );

    const unsubAlerts = dataService.subscribeAlerts(selectedDeviceId, (alert) => {
      setAlerts((prev) => [alert, ...prev].slice(0, 100));
    });

    return () => {
      unsubTelemetry();
      unsubAlerts();
    };
  }, [selectedDeviceId, user]);

  // Watchdog timer: mark offline if no telemetry arrives for 10+ seconds
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      const timeoutSec = settingsRef.current?.notifications.offlineTimeoutSec ?? 10;
      const elapsedMs = Date.now() - lastArrivalMsRef.current;
      const offlineNow = elapsedMs >= timeoutSec * 1000;
      setIsOffline(offlineNow);
      if (!offlineNow) {
        setUptimeSeconds((s) => s + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [user]);

  const latest = telemetry.length > 0 ? telemetry[telemetry.length - 1] : null;
  const previous = telemetry.length > 1 ? telemetry[telemetry.length - 2] : null;

  const deviceStatus: DeviceStatus = (() => {
    if (isOffline || !latest) return 'offline';
    const t = settings?.thresholds;
    if (!t) return 'online';
    const hasHigh =
      latest.voltage_v > t.maxVoltageV ||
      latest.current_a > t.maxCurrentA ||
      latest.power_w > t.maxPowerW;
    if (hasHigh) return t.autoCutoff ? 'cutoff' : 'warning';
    const hasWarn =
      latest.wave_height_cm > t.maxWaveHeightCm || Math.abs(latest.tilt_deg) > t.maxTiltDeg;
    if (hasWarn) return 'warning';
    return 'online';
  })();

  const unreadAlertsCount = alerts.filter((a) => !a.acknowledged).length;
  const connectionQualityPct = isOffline ? 0 : mode === 'mock' ? 99.4 : 98.8;

  const acknowledgeAlert = async (id: string) => {
    await dataService.acknowledgeAlert(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  };

  const addNote = async (input: {
    category: NoteCategory;
    title: string;
    body: string;
    includeSnapshot: boolean;
  }) => {
    const snapshot =
      input.includeSnapshot && latest
        ? {
            wave_height_cm: latest.wave_height_cm,
            wave_period_s: latest.wave_period_s,
            accel_z: latest.accel_z,
            tilt_deg: latest.tilt_deg,
            voltage_v: latest.voltage_v,
            current_a: latest.current_a,
            power_w: latest.power_w,
            captured_at: latest.created_at,
          }
        : null;

    const created = await dataService.createNote({
      user_id: user?.id ?? 'demo-user',
      device_id: selectedDeviceId,
      category: input.category,
      title: input.title,
      body: input.body,
      sensor_snapshot: snapshot,
    });
    setNotes((prev) => [created, ...prev]);
    return created;
  };

  const editNote = async (
    id: string,
    patch: Partial<Pick<NoteItem, 'category' | 'title' | 'body'>>
  ) => {
    const updated = await dataService.updateNote(id, patch);
    if (updated) {
      setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
    }
  };

  const removeNote = async (id: string) => {
    await dataService.deleteNote(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const updateSettings = async (next: DeviceSettings) => {
    const saved = await dataService.saveSettings(next);
    setSettings(saved);
  };

  return (
    <WaveGuardContext.Provider
      value={{
        mode,
        devices,
        selectedDeviceId,
        setSelectedDeviceId,
        telemetry,
        latest,
        previous,
        alerts,
        unreadAlertsCount,
        notes,
        settings,
        loading,
        error,
        isOffline,
        deviceStatus,
        lastUpdatedAt,
        uptimeSeconds,
        connectionQualityPct,
        searchQuery,
        setSearchQuery,
        acknowledgeAlert,
        addNote,
        editNote,
        removeNote,
        updateSettings,
        refreshAll: loadInitial,
      }}
    >
      {children}
    </WaveGuardContext.Provider>
  );
};

export function useWaveGuard(): WaveGuardContextValue {
  const ctx = useContext(WaveGuardContext);
  if (!ctx) throw new Error('useWaveGuard must be used within WaveGuardProvider');
  return ctx;
}
