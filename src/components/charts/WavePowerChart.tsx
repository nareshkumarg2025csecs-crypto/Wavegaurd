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
import { useTheme } from '../../contexts/ThemeContext';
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
  const { isLight } = useTheme();
  const gridCol = isLight ? '#C2DDF2' : '#173049';
  const timeCol = isLight ? '#234263' : '#94A3B8';
  const leftTickCol = isLight ? '#0369A1' : '#00E5FF';
  const rightTickCol = isLight ? '#0F766E' : '#2DD4BF';
  const waveStroke = isLight ? '#0284C7' : '#00E5FF';
  const powerStroke = isLight ? '#0D9488' : '#2DD4BF';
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
              <stop offset="5%" stopColor={waveStroke} stopOpacity={isLight ? 0.28 : 0.32} />
              <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={gridCol} vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fontSize: 10.5, fill: timeCol, fontWeight: isLight ? 600 : 400 }}
            tickLine={false}
            axisLine={{ stroke: gridCol }}
            minTickGap={28}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10.5, fill: leftTickCol, fontWeight: isLight ? 700 : 500 }}
            tickLine={false}
            axisLine={false}
            unit=" cm"
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 10.5, fill: rightTickCol, fontWeight: isLight ? 700 : 500 }}
            tickLine={false}
            axisLine={false}
            unit=" W"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: isLight ? '#FFFFFF' : '#07111F',
              borderColor: isLight ? '#93C5FD' : '#1E4668',
              borderRadius: '12px',
              fontSize: '12px',
              color: isLight ? '#082442' : '#FFFFFF',
              boxShadow: isLight
                ? '0 10px 24px -8px rgba(15, 45, 78, 0.2)'
                : '0 12px 32px -8px rgba(0, 4, 14, 0.9)',
            }}
            labelStyle={{ color: isLight ? '#082442' : '#FFFFFF', fontWeight: 700, marginBottom: 4 }}
          />
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="wave_height_cm"
            name="Wave Height (cm)"
            stroke={waveStroke}
            strokeWidth={2.2}
            fill="url(#waveAreaGrad)"
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="power_w"
            name="Power (W)"
            stroke={powerStroke}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
