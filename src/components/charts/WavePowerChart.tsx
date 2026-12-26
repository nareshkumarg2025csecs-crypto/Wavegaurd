import React, { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatShortTime, formatTime } from '../../lib/utils';
import type { TelemetryPoint, TimeRange } from '../../types/waveguard';

interface WavePowerChartProps {
  data: TelemetryPoint[];
  range: TimeRange;
  height?: number;
}

export const WavePowerChart: React.FC<WavePowerChartProps> = ({
  data,
  range,
  height = 300,
}) => {
  const chartData = useMemo(() => {
    const hoursMap: Record<TimeRange, number> = {
      '1h': 1,
      '6h': 6,
      '12h': 12,
      '24h': 24,
    };
    const cutoff = Date.now() - hoursMap[range] * 3600 * 1000;
    const filtered = data.filter((p) => new Date(p.created_at).getTime() >= cutoff);
    const sliced = filtered.length > 90 ? filtered.slice(-90) : filtered;
    return sliced.map((p) => ({
      ...p,
      timeLabel: range === '1h' ? formatTime(p.created_at) : formatShortTime(p.created_at),
    }));
  }, [data, range]);

  if (chartData.length === 0) {
    return (
      <div className="flex items-center justify-center text-sm text-muted" style={{ height }}>
        No telemetry points in this window yet.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="waveAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#1769D2" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#1769D2" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5EBF3" vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fontSize: 11, fill: '#7B8CA1' }}
            tickLine={false}
            axisLine={{ stroke: '#E5EBF3' }}
            minTickGap={28}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 11, fill: '#7B8CA1' }}
            tickLine={false}
            axisLine={false}
            unit=" cm"
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 11, fill: '#7B8CA1' }}
            tickLine={false}
            axisLine={false}
            unit=" W"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E5EBF3',
              borderRadius: '12px',
              fontSize: '12px',
              boxShadow: '0 4px 16px -2px rgba(20, 43, 74, 0.08)',
            }}
            labelStyle={{ color: '#142B4A', fontWeight: 600, marginBottom: 4 }}
          />
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="wave_height_cm"
            name="Wave Height (cm)"
            stroke="#1769D2"
            strokeWidth={2}
            fill="url(#waveAreaGrad)"
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="power_w"
            name="Power (W)"
            stroke="#159B72"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
