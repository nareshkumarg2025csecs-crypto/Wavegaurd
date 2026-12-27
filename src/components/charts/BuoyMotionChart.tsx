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
import type { TelemetryPoint } from '../../types/waveguard';

interface BuoyMotionChartProps {
  data: TelemetryPoint[];
  height?: number;
}

export const BuoyMotionChart: React.FC<BuoyMotionChartProps> = ({ data, height = 270 }) => {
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
          <CartesianGrid strokeDasharray="3 3" stroke="#173049" vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fontSize: 10, fill: '#94A3B8' }}
            tickLine={false}
            axisLine={{ stroke: '#173049' }}
            minTickGap={26}
          />
          <YAxis
            yAxisId="accel"
            tick={{ fontSize: 10, fill: '#38BDF8' }}
            tickLine={false}
            axisLine={false}
            unit=" m/s²"
          />
          <YAxis
            yAxisId="tilt"
            orientation="right"
            tick={{ fontSize: 10, fill: '#F59E0B' }}
            tickLine={false}
            axisLine={false}
            unit="°"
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
          <Line
            yAxisId="accel"
            type="monotone"
            dataKey="accel_z"
            name="Accel Z (m/s²)"
            stroke="#38BDF8"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            yAxisId="tilt"
            type="monotone"
            dataKey="tilt_deg"
            name="Tilt (°)"
            stroke="#F59E0B"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
