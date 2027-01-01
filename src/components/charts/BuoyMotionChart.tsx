import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTime } from '../../lib/utils';
import { useTheme } from '../../contexts/ThemeContext';
import type { TelemetryPoint } from '../../types/waveguard';

interface BuoyMotionChartProps {
  data: TelemetryPoint[];
  height?: number;
}

export const BuoyMotionChart: React.FC<BuoyMotionChartProps> = ({ data, height = 270 }) => {
  const { isLight } = useTheme();
  const gridCol = isLight ? '#C2DDF2' : '#173049';
  const timeCol = isLight ? '#234263' : '#94A3B8';
  const accelCol = isLight ? '#0284C7' : '#38BDF8';
  const tiltCol = isLight ? '#C2410C' : '#F59E0B';
  const chartData = useMemo(() => {
    const recent = data.slice(-60);
    return recent.map((p) => ({
      ...p,
      timeLabel: formatTime(p.created_at),
    }));
  }, [data]);

  if (chartData.length === 0) {
    return (
      <div className="flex items-center justify-center text-sm text-muted" style={{ height }}>
        Waiting for MPU6050 motion samples...
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridCol} vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fontSize: 10.5, fill: timeCol, fontWeight: isLight ? 600 : 400 }}
            tickLine={false}
            axisLine={{ stroke: gridCol }}
            minTickGap={26}
          />
          <YAxis
            yAxisId="accel"
            tick={{ fontSize: 10.5, fill: accelCol, fontWeight: isLight ? 700 : 500 }}
            tickLine={false}
            axisLine={false}
            unit=" m/s²"
          />
          <YAxis
            yAxisId="tilt"
            orientation="right"
            tick={{ fontSize: 10.5, fill: tiltCol, fontWeight: isLight ? 700 : 500 }}
            tickLine={false}
            axisLine={false}
            unit="°"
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
          <Line
            yAxisId="accel"
            type="monotone"
            dataKey="accel_z"
            name="Accel Z (m/s²)"
            stroke={accelCol}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            yAxisId="tilt"
            type="monotone"
            dataKey="tilt_deg"
            name="Tilt (°)"
            stroke={tiltCol}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
