import { SEABASED_S27_SPECS } from '../data/seabasedS27Specifications';

export interface WaveMotionSample {
  /** Instantaneous surface buoy vertical offset from mean water level (m) */
  heaveM: number;
  /** Instantaneous vertical velocity (m/s) */
  velocityMs: number;
  /** Buoy pitch/roll tilt (radians) */
  pitchRad: number;
  rollRad: number;
  /** Normalized internal translator stroke inside the 8.3 m generator (-1..+1) */
  translatorNorm: number;
  /** Normalized electromagnetic flux activity (0..1) */
  fluxActivity: number;
  /** Operating flag (wave height >= 0.3 m S2.7 minimum operating wave height) */
  aboveMinOperating: boolean;
}

/**
 * Computes synchronized surface buoy heave, mechanical line pull, and internal
 * linear-generator translator displacement from wave height & period.
 * All outputs are SIMULATED visualizations, not validated hydrodynamic data.
 */
export class WaveMotionController {
  public waveHeightM = 1.6;
  public wavePeriodS = 7.5;
  public active = true;
  private phaseRad = 0;

  public step(dtS: number, phaseOffset = 0): WaveMotionSample {
    const safeDt = Math.min(0.05, Math.max(0, dtS));
    const omega = (2 * Math.PI) / Math.max(2.5, this.wavePeriodS);
    if (this.active) {
      this.phaseRad += omega * safeDt;
    }

    const p = this.phaseRad + phaseOffset;
    const aboveMin = this.waveHeightM >= SEABASED_S27_SPECS.minWaveHeightM;
    const amp = aboveMin ? this.waveHeightM * 0.5 : this.waveHeightM * 0.25;

    // Gentle dual-harmonic ocean heave + slight phase lag for natural inertia
    const heaveM = Math.sin(p) * amp + Math.sin(p * 1.9 + 0.6) * amp * 0.14;
    const velocityMs =
      (Math.cos(p) * amp * omega + Math.cos(p * 1.9 + 0.6) * amp * 0.14 * 1.9 * omega) *
      (this.active ? 1 : 0);

    const maxTiltRad = Math.min(0.22, this.waveHeightM * 0.045);
    const pitchRad = Math.cos(p * 0.92) * maxTiltRad;
    const rollRad = Math.sin(p * 0.78 + 0.5) * maxTiltRad * 0.7;

    // Clamp translator stroke safely inside illustrative internal chamber
    const translatorNorm = Math.max(-1, Math.min(1, heaveM / 1.85));
    const peakExpectedVel = Math.max(0.25, amp * omega * 1.2);
    const fluxActivity = aboveMin && this.active ? Math.min(1, Math.abs(velocityMs) / peakExpectedVel) : 0;

    return {
      heaveM,
      velocityMs,
      pitchRad,
      rollRad,
      translatorNorm,
      fluxActivity,
      aboveMinOperating: aboveMin,
    };
  }
}
