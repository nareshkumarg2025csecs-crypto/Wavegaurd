import React, { useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Calendar,
  TrendingUp,
  Waves,
  Zap,
} from '../components/ui/FlatIcons';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../components/ui/Card';
import { MetricCard } from '../components/ui/MetricCard';
import { BuoyMotionChart } from '../components/charts/BuoyMotionChart';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatShortTime, formatTime } from '../lib/utils';

type PresetRange = '1h' | '6h' | '12h' | '24h' | 'custom';

export const AnalyticsPage: React.FC = () => {
  const { telemetry, loading } = useWaveGuard();
  const [preset, setPreset] = useState<PresetRange>('6h');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filteredData = useMemo(() => {
    if (preset !== 'custom') {
      const hours = preset === '1h' ? 1 : preset === '6h' ? 6 : preset === '12h' ? 12 : 24;
      const cutoff = Date.now() - hours * 3600 * 1000;
      return telemetry.filter((p) => new Date(p.created_at).getTime() >= cutoff);
    }

    return telemetry.filter((p) => {
      const ts = new Date(p.created_at).getTime();
      const afterStart = startDate ? ts >= new Date(startDate).getTime() : true;
      const beforeEnd = endDate
        ? ts <= new Date(endDate).getTime() + 24 * 3600 * 1000 - 1
        : true;
      return afterStart && beforeEnd;
    });
  }, [telemetry, preset, startDate, endDate]);

  const stats = useMemo(() => {
    if (filteredData.length === 0) {
      return {
        energyWh: 0,
        avgPowerW: 0,
        peakPowerW: 0,
        avgWaveCm: 0,
        maxTiltDeg: 0,
      };
    }
    let powerSum = 0;
    let peakPower = 0;
    let waveSum = 0;
    let maxTilt = 0;

    for (const p of filteredData) {
      powerSum += p.power_w;
      if (p.power_w > peakPower) peakPower = p.power_w;
      waveSum += p.wave_height_cm;
      if (Math.abs(p.tilt_deg) > maxTilt) maxTilt = Math.abs(p.tilt_deg);
    }

    const firstEnergy = filteredData[0].energy_wh;
    const lastEnergy = filteredData[filteredData.length - 1].energy_wh;
    const deltaEnergy = Math.max(0, lastEnergy - firstEnergy);

    return {
      energyWh: deltaEnergy > 0 ? deltaEnergy : lastEnergy,
      avgPowerW: powerSum / filteredData.length,
      peakPowerW: peakPower,
      avgWaveCm: waveSum / filteredData.length,
      maxTiltDeg: maxTilt,
    };
  }, [filteredData]);

  const chartSeries = useMemo(() => {
    const step = Math.max(1, Math.floor(filteredData.length / 100));
    return filteredData
      .filter((_, idx) => idx % step === 0 || idx === filteredData.length - 1)
      .map((p) => ({
        ...p,
        timeLabel: preset === '1h' ? formatTime(p.created_at) : formatShortTime(p.created_at),
      }));
  }, [filteredData, preset]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            Wave &amp; Power Analytics
          </h1>
          <p className="text-sm text-body mt-1">
            Energy yield, electrical output correlation, and buoy hydrodynamic performance.
          </p>
        </div>

        {/* Date-range filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-surface p-1 border border-border shadow-card">
            {(['1h', '6h', '12h', '24h', 'custom'] as PresetRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setPreset(r)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors',
                  preset === r
                    ? 'bg-primary text-white'
                    : 'text-body hover:text-heading'
                )}
              >
                {r}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 bg-surface border border-border rounded-xl px-3 py-1.5 shadow-card">
              <Calendar size={15} strokeWidth={1.8} className="text-muted" />
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="text-xs text-heading bg-transparent focus:outline-none"
              />
              <span className="text-xs text-muted">to</span>
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="text-xs text-heading bg-transparent focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Accumulated Energy"
          value={stats.energyWh.toFixed(3)}
          unit="Wh"
          statusText={`${filteredData.length} samples`}
          icon={BatteryCharging}
          accent="success"
          loading={loading}
        />
        <MetricCard
          label="Average Power"
          value={stats.avgPowerW.toFixed(2)}
          unit="W"
          statusText="Mean output"
          icon={Zap}
          accent="primary"
          loading={loading}
        />
        <MetricCard
          label="Peak Power"
          value={stats.peakPowerW.toFixed(2)}
          unit="W"
          statusText="Max recorded"
          icon={TrendingUp}
          accent="warning"
          loading={loading}
        />
        <MetricCard
          label="Avg Wave / Max Tilt"
          value={stats.avgWaveCm.toFixed(2)}
          unit="cm"
          statusText={`Max tilt ${stats.maxTiltDeg.toFixed(1)}°`}
          icon={Waves}
          accent="primary"
          loading={loading}
        />
      </div>

      {/* Power & Energy Chart */}
      <Card
        title="Generator Power & Wave Height Trend"
        subtitle="Correlated DC generator output and ultrasonic surface displacement"
      >
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartSeries} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="analyticsPowerGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#159B72" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#159B72" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="analyticsWaveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1769D2" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#1769D2" stopOpacity={0} />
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
                yAxisId="power"
                tick={{ fontSize: 11, fill: '#7B8CA1' }}
                tickLine={false}
                axisLine={false}
                unit=" W"
              />
              <YAxis
                yAxisId="wave"
                orientation="right"
                tick={{ fontSize: 11, fill: '#7B8CA1' }}
                tickLine={false}
                axisLine={false}
                unit=" cm"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E5EBF3',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Area
                yAxisId="power"
                type="monotone"
                dataKey="power_w"
                name="Power (W)"
                stroke="#159B72"
                strokeWidth={2}
                fill="url(#analyticsPowerGrad)"
                isAnimationActive={false}
              />
              <Area
                yAxisId="wave"
                type="monotone"
                dataKey="wave_height_cm"
                name="Wave Height (cm)"
                stroke="#1769D2"
                strokeWidth={2}
                fill="url(#analyticsWaveGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Motion & Electrical Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card
          title="Electrical Characteristics"
          subtitle="INA219 bus voltage (V) and load current (A)"
        >
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBF3" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 11, fill: '#7B8CA1' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E5EBF3' }}
                  minTickGap={26}
                />
                <YAxis
                  yAxisId="v"
                  tick={{ fontSize: 11, fill: '#7B8CA1' }}
                  tickLine={false}
                  axisLine={false}
                  unit=" V"
                />
                <YAxis
                  yAxisId="a"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#7B8CA1' }}
                  tickLine={false}
                  axisLine={false}
                  unit=" A"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E5EBF3',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  yAxisId="v"
                  type="monotone"
                  dataKey="voltage_v"
                  name="Voltage (V)"
                  stroke="#1769D2"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="a"
                  type="monotone"
                  dataKey="current_a"
                  name="Current (A)"
                  stroke="#E6A23C"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="Buoy Motion & Stability"
          subtitle="MPU6050 Z-axis acceleration and pitch/roll tilt"
          action={<Activity size={18} strokeWidth={1.8} className="text-primary" />}
        >
          <BuoyMotionChart data={filteredData} height={270} />
        </Card>
      </div>
    </div>
  );
};
