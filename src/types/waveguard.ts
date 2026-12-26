export type DataMode = 'mock' | 'live';

export type DeviceStatus = 'online' | 'warning' | 'cutoff' | 'offline';

export interface Device {
  id: string;
  name: string;
  status: DeviceStatus;
  last_seen: string | null;
}

export interface TelemetryPoint {
  id: number | string;
  device_id: string;
  created_at: string;
  wave_height_cm: number;
  wave_period_s: number;
  accel_z: number;
  tilt_deg: number;
  voltage_v: number;
  current_a: number;
  power_w: number;
  energy_wh: number;
}

export type AlertSeverity = 'Info' | 'Warning' | 'High';

export interface AlertItem {
  id: string;
  device_id: string;
  severity: AlertSeverity;
  message: string;
  details: string;
  acknowledged: boolean;
  created_at: string;
}

export type NoteCategory = 'Observation' | 'Testing' | 'Issue' | 'Maintenance';

export interface SensorSnapshot {
  wave_height_cm: number;
  wave_period_s: number;
  accel_z: number;
  tilt_deg: number;
  voltage_v: number;
  current_a: number;
  power_w: number;
  captured_at: string;
}

export interface NoteItem {
  id: string;
  user_id: string;
  device_id: string;
  category: NoteCategory;
  title: string;
  body: string;
  sensor_snapshot: SensorSnapshot | null;
  created_at: string;
  updated_at: string;
}

export interface ProtectionThresholds {
  maxWaveHeightCm: number;
  maxVoltageV: number;
  maxCurrentA: number;
  maxPowerW: number;
  maxTiltDeg: number;
  autoCutoff: boolean;
}

export interface NotificationPrefs {
  emailAlerts: boolean;
  highSeverityOnly: boolean;
  soundAlerts: boolean;
  offlineTimeoutSec: number;
}

export interface DeviceSettings {
  device_id: string;
  thresholds: ProtectionThresholds;
  notifications: NotificationPrefs;
}

export type TimeRange = '1h' | '6h' | '12h' | '24h';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: string;
}
