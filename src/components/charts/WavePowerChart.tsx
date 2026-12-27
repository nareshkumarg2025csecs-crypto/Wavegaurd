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
              <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.32} />
              <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#173049" vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fontSize: 10, fill: '#94A3B8' }}
            tickLine={false}
            axisLine={{ stroke: '#173049' }}
            minTickGap={28}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10, fill: '#00E5FF' }}
            tickLine={false}
            axisLine={false}
            unit=" cm"
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 10, fill: '#2DD4BF' }}
            tickLine={false}
            axisLine={false}
            unit=" W"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#07111F',
              borderColor: '#1E4668',
              borderRadius: '12px',
              fontSize: '12px',
              color: '#FFFFFF',
              boxShadow: '0 12px 32px -8px rgba(0, 4, 14, 0.9)',
            }}
            labelStyle={{ color: '#FFFFFF', fontWeight: 600, marginBottom: 4 }}
          />
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="wave_height_cm"
            name="Wave Height (cm)"
            stroke="#00E5FF"
            strokeWidth={2.2}
            fill="url(#waveAreaGrad)"
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="power_w"
            name="Power (W)"
            stroke="#2DD4BF"
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
