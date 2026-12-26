import type { AlertSeverity, ProtectionThresholds, TelemetryPoint } from '../types/waveguard';

export interface ThresholdBreach {
  key: string;
  severity: AlertSeverity;
  message: string;
  details: string;
}

const COOLDOWN_MS = 20_000;
const lastTriggeredByKey = new Map<string, number>();

export function evaluateTelemetryThresholds(
  point: TelemetryPoint,
  thresholds: ProtectionThresholds
): ThresholdBreach[] {
  const breaches: ThresholdBreach[] = [];
  const now = Date.now();

  const maybePush = (
    key: string,
    severity: AlertSeverity,
    message: string,
    details: string
  ) => {
    const last = lastTriggeredByKey.get(key) ?? 0;
    if (now - last >= COOLDOWN_MS) {
      lastTriggeredByKey.set(key, now);
      breaches.push({ key, severity, message, details });
    }
  };

  if (point.wave_height_cm > thresholds.maxWaveHeightCm) {
    const severe = point.wave_height_cm > thresholds.maxWaveHeightCm * 1.15;
    maybePush(
      'wave_height',
      severe ? 'High' : 'Warning',
      `Wave height exceeded ${thresholds.maxWaveHeightCm.toFixed(1)} cm`,
      `Measured ${point.wave_height_cm.toFixed(2)} cm on ultrasonic sensor (limit ${thresholds.maxWaveHeightCm.toFixed(1)} cm).`
    );
  }

  if (point.voltage_v > thresholds.maxVoltageV) {
    maybePush(
      'voltage',
      'High',
      `Generator voltage exceeded ${thresholds.maxVoltageV.toFixed(1)} V`,
      `INA219 recorded ${point.voltage_v.toFixed(2)} V${thresholds.autoCutoff ? ' — auto-cutoff protection armed.' : '.'}`
    );
  }

  if (point.current_a > thresholds.maxCurrentA) {
    maybePush(
      'current',
      'High',
      `Generator current exceeded ${thresholds.maxCurrentA.toFixed(2)} A`,
      `INA219 recorded ${point.current_a.toFixed(2)} A (limit ${thresholds.maxCurrentA.toFixed(2)} A).`
    );
  }

  if (point.power_w > thresholds.maxPowerW) {
    maybePush(
      'power',
      'High',
      `Output power exceeded ${thresholds.maxPowerW.toFixed(1)} W`,
      `Measured ${point.power_w.toFixed(2)} W${thresholds.autoCutoff ? ' — load protection triggered.' : '.'}`
    );
  }

  if (Math.abs(point.tilt_deg) > thresholds.maxTiltDeg) {
    maybePush(
      'tilt',
      'Warning',
      `Buoy tilt exceeded ${thresholds.maxTiltDeg.toFixed(0)}°`,
      `MPU6050 reported ${point.tilt_deg.toFixed(1)}° pitch/roll angle (limit ±${thresholds.maxTiltDeg.toFixed(0)}°).`
    );
  }

  return breaches;
}
