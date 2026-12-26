import { evaluateTelemetryThresholds } from './thresholdChecker';
import type {
  AlertItem,
  Device,
  DeviceSettings,
  NoteItem,
  TelemetryPoint,
} from '../types/waveguard';

const STORAGE_KEYS = {
  notes: 'waveguard_mock_notes_v1',
  settings: 'waveguard_mock_settings_v1',
  alerts: 'waveguard_mock_alerts_v1',
};

const DEFAULT_SETTINGS: DeviceSettings = {
  device_id: 'WAVEGUARD_001',
  thresholds: {
    maxWaveHeightCm: 4.5,
    maxVoltageV: 12.0,
    maxCurrentA: 1.5,
    maxPowerW: 15.0,
    maxTiltDeg: 25.0,
    autoCutoff: true,
  },
  notifications: {
    emailAlerts: true,
    highSeverityOnly: false,
    soundAlerts: false,
    offlineTimeoutSec: 10,
  },
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function generatePoint(timestampMs: number, phaseOffset: number, prevEnergyWh: number, dtSec: number): TelemetryPoint {
  const t = timestampMs / 1000 + phaseOffset;
  const period = 1.8 + 0.08 * Math.sin(t * 0.11);
  const omega = (2 * Math.PI) / period;

  // Occasional realistic wave swell every ~28s
  const swellEnvelope = Math.max(0, Math.sin(t * 0.22 - 0.8)) ** 4;
  const baseWave = 3.25 + 1.05 * Math.sin(omega * t) + 0.25 * Math.sin(omega * 0.5 * t + 0.7);
  const waveHeight = Math.max(1.8, Math.min(5.2, baseWave + swellEnvelope * 1.15));

  const accelZ = Number((1.45 * Math.cos(omega * t) + swellEnvelope * 0.7).toFixed(2));
  const tiltDeg = Number((14.5 * Math.sin(omega * t - 0.4) + swellEnvelope * 11.5).toFixed(1));

  // Correlated DC motor generator output
  const motionFactor = (waveHeight - 1.5) / 3.5;
  const voltage = Number(
    Math.max(2.4, Math.min(13.2, 4.2 + motionFactor * 6.8 + 0.6 * Math.abs(Math.cos(omega * t)))).toFixed(2)
  );
  const current = Number(
    Math.max(0.25, Math.min(1.65, 0.35 + motionFactor * 0.92 + 0.12 * Math.abs(Math.sin(omega * t)))).toFixed(2)
  );
  const power = Number((voltage * current).toFixed(2));
  const energyWh = Number((prevEnergyWh + (power * dtSec) / 3600).toFixed(4));

  return {
    id: `mock-${timestampMs}-${Math.floor(Math.random() * 1000)}`,
    device_id: 'WAVEGUARD_001',
    created_at: new Date(timestampMs).toISOString(),
    wave_height_cm: Number(waveHeight.toFixed(2)),
    wave_period_s: Number(period.toFixed(2)),
    accel_z: accelZ,
    tilt_deg: tiltDeg,
    voltage_v: voltage,
    current_a: current,
    power_w: power,
    energy_wh: energyWh,
  };
}

class MockEngine {
  private telemetryHistory: TelemetryPoint[] = [];
  private alerts: AlertItem[] = [];
  private notes: NoteItem[] = [];
  private settings: DeviceSettings;
  private device: Device;
  private intervalId: number | null = null;
  private telemetryListeners = new Set<(point: TelemetryPoint) => void>();
  private alertListeners = new Set<(alert: AlertItem) => void>();
  private cumulativeEnergyWh = 18.42;

  constructor() {
    this.settings = loadJson<DeviceSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
    this.device = {
      id: 'WAVEGUARD_001',
      name: 'WaveGuard Tank Prototype #1',
      status: 'online',
      last_seen: new Date().toISOString(),
    };

    this.seedHistory();
    this.seedAlerts();
    this.seedNotes();
  }

  private seedHistory(): void {
    const now = Date.now();
    const points: TelemetryPoint[] = [];
    let energy = 12.1;

    // 24h back, 1 point every 10 minutes (144 points)
    for (let i = 144; i >= 2; i--) {
      const ts = now - i * 10 * 60 * 1000;
      const p = generatePoint(ts, i * 0.37, energy, 600 * 0.08);
      energy = p.energy_wh;
      points.push(p);
    }

    // Last 90 seconds at 1-second resolution
    for (let s = 90; s >= 1; s--) {
      const ts = now - s * 1000;
      const p = generatePoint(ts, 0, energy, 1);
      energy = p.energy_wh;
      points.push(p);
    }

    this.cumulativeEnergyWh = energy;
    this.telemetryHistory = points;
  }

  private seedAlerts(): void {
    const now = Date.now();
    const defaults: AlertItem[] = [
      {
        id: 'alert-seed-1',
        device_id: 'WAVEGUARD_001',
        severity: 'Warning',
        message: 'Wave height exceeded 4.5 cm',
        details: 'Measured 4.68 cm on ultrasonic sensor during tank swell test (limit 4.5 cm).',
        acknowledged: false,
        created_at: new Date(now - 14 * 60 * 1000).toISOString(),
      },
      {
        id: 'alert-seed-2',
        device_id: 'WAVEGUARD_001',
        severity: 'Info',
        message: 'ESP32 telemetry stream synchronized',
        details: 'WAVEGUARD_001 connected via Wi-Fi RSSI -54 dBm. Sampling interval 1000 ms.',
        acknowledged: true,
        created_at: new Date(now - 48 * 60 * 1000).toISOString(),
      },
      {
        id: 'alert-seed-3',
        device_id: 'WAVEGUARD_001',
        severity: 'High',
        message: 'Buoy tilt exceeded 25°',
        details: 'MPU6050 reported 26.4° pitch angle. Auto-cutoff relay remained armed.',
        acknowledged: true,
        created_at: new Date(now - 3 * 3600 * 1000).toISOString(),
      },
    ];
    this.alerts = loadJson<AlertItem[]>(STORAGE_KEYS.alerts, defaults);
  }

  private seedNotes(): void {
    const now = Date.now();
    const defaults: NoteItem[] = [
      {
        id: 'note-seed-1',
        user_id: 'demo-user',
        device_id: 'WAVEGUARD_001',
        category: 'Observation',
        title: 'Optimal buoy resonance at 1.8 s wave period',
        body: 'Tank paddle frequency tuned to 0.55 Hz produces clean sinusoidal heave with minimal lateral chatter on the guide shaft.',
        sensor_snapshot: {
          wave_height_cm: 3.84,
          wave_period_s: 1.81,
          accel_z: 1.22,
          tilt_deg: 9.4,
          voltage_v: 8.75,
          current_a: 0.94,
          power_w: 8.23,
          captured_at: new Date(now - 35 * 60 * 1000).toISOString(),
        },
        created_at: new Date(now - 35 * 60 * 1000).toISOString(),
        updated_at: new Date(now - 35 * 60 * 1000).toISOString(),
      },
      {
        id: 'note-seed-2',
        user_id: 'demo-user',
        device_id: 'WAVEGUARD_001',
        category: 'Testing',
        title: 'INA219 shunt calibration check',
        body: 'Verified DC motor open-circuit and 10-ohm load readings against bench multimeter. Variance within ±1.2%.',
        sensor_snapshot: null,
        created_at: new Date(now - 4 * 3600 * 1000).toISOString(),
        updated_at: new Date(now - 4 * 3600 * 1000).toISOString(),
      },
      {
        id: 'note-seed-3',
        user_id: 'demo-user',
        device_id: 'WAVEGUARD_001',
        category: 'Maintenance',
        title: 'Ultrasonic transducer lens wiped',
        body: 'Cleared condensation droplets from HC-SR04 housing above tank waterline to prevent echo jitter.',
        sensor_snapshot: null,
        created_at: new Date(now - 22 * 3600 * 1000).toISOString(),
        updated_at: new Date(now - 22 * 3600 * 1000).toISOString(),
      },
    ];
    this.notes = loadJson<NoteItem[]>(STORAGE_KEYS.notes, defaults);
  }

  private ensureRunning(): void {
    if (this.intervalId !== null) return;
    this.intervalId = window.setInterval(() => {
      const point = generatePoint(Date.now(), 0, this.cumulativeEnergyWh, 1);
      this.cumulativeEnergyWh = point.energy_wh;
      this.telemetryHistory.push(point);
      if (this.telemetryHistory.length > 2000) {
        this.telemetryHistory.shift();
      }

      this.device.last_seen = point.created_at;

      const breaches = evaluateTelemetryThresholds(point, this.settings.thresholds);
      if (breaches.length > 0) {
        this.device.status = breaches.some((b) => b.severity === 'High')
          ? this.settings.thresholds.autoCutoff
            ? 'cutoff'
            : 'warning'
          : 'warning';

        breaches.forEach((breach) => {
          const alert: AlertItem = {
            id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            device_id: 'WAVEGUARD_001',
            severity: breach.severity,
            message: breach.message,
            details: breach.details,
            acknowledged: false,
            created_at: point.created_at,
          };
          this.alerts.unshift(alert);
          if (this.alerts.length > 100) this.alerts.pop();
          saveJson(STORAGE_KEYS.alerts, this.alerts);
          this.alertListeners.forEach((cb) => cb(alert));
        });
      } else {
        this.device.status = 'online';
      }

      this.telemetryListeners.forEach((cb) => cb(point));
    }, 1000);
  }

  subscribeTelemetry(cb: (point: TelemetryPoint) => void): () => void {
    this.telemetryListeners.add(cb);
    this.ensureRunning();
    return () => {
      this.telemetryListeners.delete(cb);
    };
  }

  subscribeAlerts(cb: (alert: AlertItem) => void): () => void {
    this.alertListeners.add(cb);
    this.ensureRunning();
    return () => {
      this.alertListeners.delete(cb);
    };
  }

  getTelemetry(hoursBack = 24, limit = 500): TelemetryPoint[] {
    const cutoff = Date.now() - hoursBack * 3600 * 1000;
    const filtered = this.telemetryHistory.filter(
      (p) => new Date(p.created_at).getTime() >= cutoff
    );
    return filtered.slice(-limit);
  }

  getDevices(): Device[] {
    return [{ ...this.device }];
  }

  getAlerts(): AlertItem[] {
    return [...this.alerts];
  }

  acknowledgeAlert(alertId: string): AlertItem[] {
    this.alerts = this.alerts.map((a) =>
      a.id === alertId ? { ...a, acknowledged: true } : a
    );
    saveJson(STORAGE_KEYS.alerts, this.alerts);
    return [...this.alerts];
  }

  getNotes(): NoteItem[] {
    return [...this.notes].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  createNote(
    input: Pick<NoteItem, 'device_id' | 'category' | 'title' | 'body' | 'sensor_snapshot' | 'user_id'>
  ): NoteItem {
    const now = new Date().toISOString();
    const note: NoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...input,
      created_at: now,
      updated_at: now,
    };
    this.notes.unshift(note);
    saveJson(STORAGE_KEYS.notes, this.notes);
    return note;
  }

  updateNote(
    id: string,
    patch: Partial<Pick<NoteItem, 'category' | 'title' | 'body'>>
  ): NoteItem | null {
    let updated: NoteItem | null = null;
    this.notes = this.notes.map((n) => {
      if (n.id === id) {
        updated = { ...n, ...patch, updated_at: new Date().toISOString() };
        return updated;
      }
      return n;
    });
    saveJson(STORAGE_KEYS.notes, this.notes);
    return updated;
  }

  deleteNote(id: string): void {
    this.notes = this.notes.filter((n) => n.id !== id);
    saveJson(STORAGE_KEYS.notes, this.notes);
  }

  getSettings(): DeviceSettings {
    return {
      ...this.settings,
      thresholds: { ...this.settings.thresholds },
      notifications: { ...this.settings.notifications },
    };
  }

  saveSettings(next: DeviceSettings): DeviceSettings {
    this.settings = {
      ...next,
      thresholds: { ...next.thresholds },
      notifications: { ...next.notifications },
    };
    saveJson(STORAGE_KEYS.settings, this.settings);
    return this.getSettings();
  }
}

export const mockEngine = new MockEngine();
