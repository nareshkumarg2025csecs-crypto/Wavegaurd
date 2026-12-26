import React from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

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
    iconBg: 'bg-primary-light text-primary',
    stroke: '#1769D2',
    fill: '#1769D2',
  },
  success: {
    iconBg: 'bg-success-light text-success',
    stroke: '#159B72',
    fill: '#159B72',
  },
  warning: {
    iconBg: 'bg-warning-light text-warning',
    stroke: '#E6A23C',
    fill: '#E6A23C',
  },
  danger: {
    iconBg: 'bg-danger-light text-danger',
    stroke: '#E05252',
    fill: '#E05252',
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
  const chartData = sparkline.map((v, idx) => ({ idx, v }));
  const gradientId = `spark-${label.replace(/[^a-zA-Z0-9]/g, '')}`;

  if (loading) {
    return (
      <div className="rounded-2xl bg-surface border border-border p-5 shadow-card animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-4 w-24 rounded bg-slate-200" />
          <div className="h-10 w-10 rounded-xl bg-slate-100" />
        </div>
        <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-full rounded bg-slate-100" />
      </div>
    );
  }

  const hasDelta = delta !== undefined && delta !== null && !Number.isNaN(delta);
  const deltaPositive = (delta ?? 0) > 0.005;
  const deltaNegative = (delta ?? 0) < -0.005;

  return (
    <div className="rounded-2xl bg-surface border border-border p-5 shadow-card hover:shadow-soft transition-shadow duration-200 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted uppercase tracking-wider">{label}</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-heading tabular-nums tracking-tight">
              {value}
            </span>
            {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
          </div>
        </div>
        <div className={cn('h-11 w-11 rounded-xl flex items-center justify-center shrink-0', palette.iconBg)}>
          <Icon size={23} strokeWidth={1.8} />
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="flex items-center gap-1 text-xs font-medium">
          {statusText ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                accent === 'success' && 'bg-success-light text-success',
                accent === 'warning' && 'bg-warning-light text-warning',
                accent === 'danger' && 'bg-danger-light text-danger',
                accent === 'primary' && 'bg-primary-light text-primary'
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
                <TrendingUp size={14} strokeWidth={1.8} />
              ) : deltaNegative ? (
                <TrendingDown size={14} strokeWidth={1.8} />
              ) : (
                <Minus size={14} strokeWidth={1.8} />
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
          <div className="h-9 w-24 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.fill} stopOpacity={0.25} />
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
