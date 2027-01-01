import React from 'react';
import {
  ENERGY_CONVERSION_STEPS,
  SEABASED_S27_SPECS,
} from '../data/seabasedS27Specifications';
import type { EnergySimSnapshot } from '../systems/EnergySimulation';
import { ExternalLink, X } from '../../../components/ui/FlatIcons';

interface TechnicalPanelProps {
  open: boolean;
  onToggle: () => void;
  waveHeightM: number;
  onWaveHeightChange: (v: number) => void;
  wavePeriodS: number;
  onWavePeriodChange: (v: number) => void;
  energySnapshot: EnergySimSnapshot;
  energyFlowOn: boolean;
  farmExpanded: boolean;
  scaleLabel: string;
}

export const TechnicalPanel: React.FC<TechnicalPanelProps> = ({
  open,
  onToggle,
  waveHeightM,
  onWaveHeightChange,
  wavePeriodS,
  onWavePeriodChange,
  energySnapshot,
  energyFlowOn,
  farmExpanded,
  scaleLabel,
}) => {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="pointer-events-auto inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#04111F]/85 px-3 py-2 text-xs font-bold tracking-wide text-cyan-200 shadow-lg backdrop-blur-md hover:bg-[#082038]"
      >
        <span className="h-2 w-2 rounded-full bg-cyan-400" />
        SPECS & POWER
      </button>
    );
  }

  const belowMinWave = waveHeightM < SEABASED_S27_SPECS.minWaveHeightM;

  return (
    <aside
      className="pointer-events-auto flex max-h-[calc(100dvh-160px)] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#04111F]/92 text-slate-100 shadow-2xl backdrop-blur-md"
      aria-label="Seabased S2.7 technical specifications and power calculator"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="rounded border border-emerald-400/40 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-emerald-300">
              PUBLISHED SPECS
            </span>
            <span className="font-mono text-[10px] text-cyan-300">{scaleLabel}</span>
          </div>
          <h2 className="mt-0.5 text-sm font-bold text-white">
            {SEABASED_S27_SPECS.machine} • {SEABASED_S27_SPECS.ratedPowerKw} kW
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
          aria-label="Minimize technical panel"
        >
          <X size={16} />
        </button>
      </div>

      <div className="space-y-3 overflow-y-auto px-3.5 py-3 text-xs">
        {/* Core Verified Dimensions */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Engineering Dimensions
            </h3>
            <a
              href={SEABASED_S27_SPECS.referenceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300 underline-offset-2 hover:underline"
            >
              Seabased ref <ExternalLink size={11} />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9px] uppercase text-slate-400">Surface Buoy</div>
              <div className="font-semibold text-amber-300">6.1 m × 2.0 m</div>
              <div className="text-[10px] text-slate-300">4.4 tonnes</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9px] uppercase text-slate-400">Linear Generator</div>
              <div className="font-semibold text-white">8.3 m tall</div>
              <div className="text-[10px] text-slate-300">1.3 / 2.3 m Ø • 20 t</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9px] uppercase text-slate-400">Foundation Plate</div>
              <div className="font-semibold text-slate-100">5.1 × 4.1 × 0.65 m</div>
              <div className="text-[10px] text-slate-300">Seabed concrete</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9px] uppercase text-slate-400">Site Window</div>
              <div className="font-semibold text-cyan-300">20–35 m depth</div>
              <div className="text-[10px] text-slate-300">Min Hs: 0.3 m</div>
            </div>
          </div>
          <p className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-200">
            Internal magnets, coils, springs & tether length are{' '}
            <strong className="font-semibold">ILLUSTRATIVE CUTAWAY</strong> visuals — exact
            internal dimensions and efficiency are not publicly published by Seabased.
          </p>
        </section>

        {/* Continuous Theoretical Rated Power Calculator */}
        <section className="space-y-1.5 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
              Rated-Power Calculator
            </h3>
            <span className="rounded border border-sky-400/40 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
              THEORETICAL
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400">
            Continuous 100 kW rated output only — NOT actual annual energy production (AEP):
          </p>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
            <div className="flex justify-between rounded border border-white/10 bg-white/[0.03] px-2 py-1">
              <span className="text-slate-400">1 hr</span>
              <span className="font-bold text-white">100 kWh</span>
            </div>
            <div className="flex justify-between rounded border border-white/10 bg-white/[0.03] px-2 py-1">
              <span className="text-slate-400">24 hr</span>
              <span className="font-bold text-white">2,400 kWh</span>
            </div>
            <div className="flex justify-between rounded border border-white/10 bg-white/[0.03] px-2 py-1">
              <span className="text-slate-400">30 d</span>
              <span className="font-bold text-white">72,000 kWh</span>
            </div>
            <div className="flex justify-between rounded border border-white/10 bg-white/[0.03] px-2 py-1">
              <span className="text-slate-400">365 d</span>
              <span className="font-bold text-cyan-300">876,000 kWh</span>
            </div>
          </div>
        </section>

        {/* Simulated Variable Wave Controls */}
        <section className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Simulated Wave Output
            </h3>
            <span className="rounded border border-cyan-400/40 bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
              SIMULATED
            </span>
          </div>

          <div className="flex items-baseline justify-between rounded-xl border border-cyan-500/30 bg-cyan-950/35 px-3 py-2">
            <span className="text-[11px] text-slate-300">Instantaneous (illustrative)</span>
            <span className="font-mono text-base font-bold text-cyan-300 tabular-nums">
              {energyFlowOn ? energySnapshot.simulatedPowerKw.toFixed(1) : '0.0'} kW
            </span>
          </div>

          {belowMinWave && (
            <div className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[10px] text-amber-200">
              Below S2.7 minimum operating wave height (0.3 m) — standby.
            </div>
          )}

          <label className="block space-y-1">
            <div className="flex justify-between font-mono text-[10px]">
              <span className="text-slate-300">Wave Height (Hs)</span>
              <span className="text-cyan-300">{waveHeightM.toFixed(1)} m</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={3.2}
              step={0.1}
              value={waveHeightM}
              onChange={(e) => onWaveHeightChange(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-cyan-400"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between font-mono text-[10px]">
              <span className="text-slate-300">Wave Period (Tp)</span>
              <span className="text-cyan-300">{wavePeriodS.toFixed(1)} s</span>
            </div>
            <input
              type="range"
              min={4.0}
              max={12.0}
              step={0.5}
              value={wavePeriodS}
              onChange={(e) => onWavePeriodChange(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-cyan-400"
            />
          </label>
        </section>

        {/* 6-Step Live Energy Conversion Sequence */}
        <section className="space-y-1.5 border-t border-white/10 pt-2.5">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-teal-300">
            Conversion Sequence (Steps 1–6)
          </h3>
          <ol className="space-y-1">
            {ENERGY_CONVERSION_STEPS.map((item) => {
              const active = energyFlowOn && energySnapshot.generating && energySnapshot.activeStep === item.step;
              return (
                <li
                  key={item.step}
                  className={`rounded-lg border px-2 py-1 text-[10px] transition-colors ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                      : 'border-white/5 bg-white/[0.02] text-slate-400'
                  }`}
                >
                  <span className="font-mono font-bold text-cyan-300">{item.step}. </span>
                  <strong className={active ? 'text-white' : 'text-slate-200'}>{item.title}:</strong>{' '}
                  {item.text}
                </li>
              );
            })}
          </ol>
        </section>

        {farmExpanded && (
          <div className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-2 text-[10px] leading-relaxed text-sky-100">
            <strong>Proposed Offshore Array:</strong> Showing 7 S2.7-inspired units (1 primary + 6
            proposed array units) wired to a subsea collection hub. Illustrative layout only — not
            an existing Seabased installation.
          </div>
        )}
      </div>
    </aside>
  );
};
