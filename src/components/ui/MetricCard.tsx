import React from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { TrendingDown, TrendingUp, Minus } from './FlatIcons';
import type { LucideIcon } from './FlatIcons';
import { cn } from '../../lib/utils';
import { useGlassInteraction } from '../fx/useGlassInteraction';

interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  delta?: number | null;
  deltaUnit?: string;
  statusText?: string;
  icon: LucideIcon;
  accent?: 'primary' | 'success' | 'warning' | 'danger';
  sparkline?: number[];
  loading?: boolean;
}

const ACCENT_MAP = {
  primary: {
    iconBg: 'bg-cyan-light text-primary border border-primary/30',
    stroke: '#00E5FF',
    fill: '#0EA5E9',
    bar: 'bg-primary',
  },
  success: {
    iconBg: 'bg-success-light text-success border border-success/30',
    stroke: '#2DD4BF',
    fill: '#2DD4BF',
    bar: 'bg-success',
  },
  warning: {
    iconBg: 'bg-warning-light text-warning border border-warning/30',
    stroke: '#F59E0B',
    fill: '#F59E0B',
    bar: 'bg-warning',
  },
  danger: {
    iconBg: 'bg-danger-light text-danger border border-danger/35',
    stroke: '#EF4444',
    fill: '#EF4444',
    bar: 'bg-danger',
  },
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  delta,
  deltaUnit = '',
  statusText,
  icon: Icon,
  accent = 'primary',
  sparkline = [],
  loading = false,
}) => {
  const palette = ACCENT_MAP[accent];
  const glass = useGlassInteraction(3.4);
  const chartData = sparkline.map((v, idx) => ({ idx, v }));
  const gradientId = `spark-${label.replace(/[^a-zA-Z0-9]/g, '')}`;

  if (loading) {
    return (
      <div className="rounded-2xl bg-surface border border-border p-4 shadow-card animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-3.5 w-20 rounded bg-surface-2" />
          <div className="h-9 w-9 rounded-xl bg-surface-2" />
        </div>
        <div className="mt-4 h-7 w-24 rounded bg-surface-2" />
        <div className="mt-3 h-7 w-full rounded bg-surface-2" />
      </div>
    );
  }

  const hasDelta = delta !== undefined && delta !== null && !Number.isNaN(delta);
  const deltaPositive = (delta ?? 0) > 0.005;
  const deltaNegative = (delta ?? 0) < -0.005;

  return (
    <div
      onMouseMove={glass.onMouseMove}
      onMouseLeave={glass.onMouseLeave}
      className="group liquid-glass liquid-glass-tilt rounded-2xl p-4 flex flex-col justify-between"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25"
        style={{ backgroundColor: palette.stroke }}
      />

      <div className="flex items-start justify-between gap-2 relative">
        <div>
          <p className="text-[11px] font-medium text-muted uppercase tracking-wider">{label}</p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-heading tabular-nums tracking-tight">
              {value}
            </span>
            {unit && <span className="text-xs font-medium text-muted">{unit}</span>}
          </div>
        </div>
        <div
          className={cn(
            'h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105',
            palette.iconBg
          )}
        >
          <Icon size={18} strokeWidth={1.8} />
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2 relative">
        <div className="flex items-center gap-1 text-[11px] font-medium">
          {statusText ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide',
                accent === 'success' && 'bg-success-light text-success border-success/25',
                accent === 'warning' && 'bg-warning-light text-warning border-warning/25',
                accent === 'danger' && 'bg-danger-light text-danger border-danger/25',
                accent === 'primary' && 'bg-cyan-light text-cyan border-cyan/25'
              )}
            >
              {statusText}
            </span>
          ) : hasDelta ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 tabular-nums',
                deltaPositive && 'text-success',
                deltaNegative && 'text-danger',
                !deltaPositive && !deltaNegative && 'text-muted'
              )}
            >
              {deltaPositive ? (
                <TrendingUp size={13} strokeWidth={2} />
              ) : deltaNegative ? (
                <TrendingDown size={13} strokeWidth={2} />
              ) : (
                <Minus size={13} strokeWidth={2} />
              )}
              {delta! > 0 ? '+' : ''}
              {delta!.toFixed(2)}
              {deltaUnit ? ` ${deltaUnit}` : ''}
            </span>
          ) : (
            <span className="text-muted">Live stream</span>
          )}
        </div>

        {chartData.length > 1 && (
          <div className="h-8 w-20 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.fill} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={palette.fill} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={palette.stroke}
                  strokeWidth={1.8}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
