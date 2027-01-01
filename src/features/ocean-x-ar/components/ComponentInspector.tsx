import React from 'react';
import {
  COMPONENT_CATALOG,
  type ComponentKey,
  type DataBasis,
} from '../data/seabasedS27Specifications';
import { X } from '../../../components/ui/FlatIcons';

interface ComponentInspectorProps {
  selectedKey: ComponentKey;
  onClose: () => void;
  onCycleNext: () => void;
}

const BASIS_STYLE: Record<DataBasis, { label: string; cls: string }> = {
  MANUFACTURER_SPEC: {
    label: 'PUBLISHED SPEC',
    cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  ILLUSTRATIVE_CUTAWAY: {
    label: 'ILLUSTRATIVE CUTAWAY',
    cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  THEORETICAL_CALC: {
    label: 'THEORETICAL CALC',
    cls: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
  SIMULATED: {
    label: 'SIMULATED',
    cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
  },
};

export const ComponentInspector: React.FC<ComponentInspectorProps> = ({
  selectedKey,
  onClose,
  onCycleNext,
}) => {
  const meta = COMPONENT_CATALOG[selectedKey];
  const badge = BASIS_STYLE[meta.basis];

  return (
    <aside
      className="pointer-events-auto w-full max-w-sm rounded-2xl border border-cyan-400/40 bg-[#04111F]/90 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md"
      aria-label="Component inspection details"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${badge.cls}`}
            >
              {badge.label}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300/80">
              {meta.key.replace('_', ' ')}
            </span>
          </div>
          <h3 className="text-sm font-bold leading-snug text-white">{meta.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
          aria-label="Close component inspector"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mt-2 rounded-lg border border-cyan-500/20 bg-cyan-950/30 px-2.5 py-1.5 font-mono text-[11px] text-cyan-200">
        {meta.dimensions}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-200">
        <span className="font-semibold text-cyan-300">Role: </span>
        {meta.role}
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{meta.detail}</p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        <span className="text-[10px] text-slate-400">Tap any 3D part to inspect</span>
        <button
          type="button"
          onClick={onCycleNext}
          className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          Next Part →
        </button>
      </div>
    </aside>
  );
};
