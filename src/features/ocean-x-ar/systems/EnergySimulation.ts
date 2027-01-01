import { SEABASED_S27_SPECS } from '../data/seabasedS27Specifications';
import type { WaveMotionSample } from './WaveMotionController';

export interface EnergySimSnapshot {
  /** Illustrative simulated power output (kW) — NEVER presented as real telemetry or verified efficiency */
  simulatedPowerKw: number;
  /** Which step (1..6) of the energy conversion sequence is currently dominant */
  activeStep: number;
  /** Normalized energy-flow pulse strength along subsea cable (0..1) */
  cablePulse: number;
  /** True when wave height meets or exceeds S2.7 minimum operating threshold (0.3 m) */
  generating: boolean;
}

/**
 * Tracks the illustrative mechanical-to-electrical conversion sequence for display.
 * Does NOT invent an official manufacturer efficiency curve.
 */
export function computeSimulatedEnergy(
  waveHeightM: number,
  sample: WaveMotionSample,
  elapsedS: number
): EnergySimSnapshot {
  const generating = sample.aboveMinOperating && sample.fluxActivity > 0.02;
  if (!generating) {
    return { simulatedPowerKw: 0, activeStep: 1, cablePulse: 0, generating: false };
  }

  // Smooth conceptual scaling capped cleanly at the published 100 kW rating
  const waveNorm = Math.min(1, Math.max(0, (waveHeightM - 0.3) / 2.9));
  const simulatedPowerKw = Math.min(
    SEABASED_S27_SPECS.ratedPowerKw,
    SEABASED_S27_SPECS.ratedPowerKw * (0.14 + 0.86 * waveNorm) * (0.3 + 0.7 * sample.fluxActivity)
  );

  const activeStep = (Math.floor(elapsedS * 1.45) % 6) + 1;
  return {
    simulatedPowerKw,
    activeStep,
    cablePulse: Math.min(1, 0.25 + sample.fluxActivity * 0.75),
    generating: true,
  };
}
