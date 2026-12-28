import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw, Waves } from './ui/FlatIcons';
import { Card } from './ui/Card';
import { MARITIME_PORTS, type MaritimePort } from './portsCatalog';
import { cn } from '../lib/utils';

const API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8008';

const PORT_COLORS = [
  '#00E5FF',
  '#2DD4BF',
  '#F59E0B',
  '#A78BFA',
  '#38BDF8',
  '#34D399',
  '#F43F5E',
  '#60A5FA',
  '#FBBF24',
  '#C084FC',
  '#4ADE80',
  '#FB923C',
  '#22D3EE',
  '#F87171',
  '#818CF8',
];

interface PortWaveSeriesPoint {
  timestamp: string;
  significant_wave_height_m: number | null;
  wave_period_s: number | null;
  wave_direction_deg: number | null;
  swell_wave_height_m: number | null;
  current_speed_ms: number | null;
  current_direction_deg: number | null;
}

interface PortTelemetryCache {
  port: MaritimePort;
  loading: boolean;
  error: boolean;
  currentWave: PortWaveSeriesPoint | null;
  series: PortWaveSeriesPoint[];
  windSpeedMs: number | null;
  windGustMs: number | null;
  windDirDeg: number | null;
}

type CompareMetric = 'hs' | 'tp' | 'current' | 'wind';

interface MultiPortComparisonProps {
  activePortIds: string[];
  onTogglePort: (portId: string) => void;
  onSetPorts: (portIds: string[]) => void;
  onFocusPort?: (port: MaritimePort) => void;
}

export const MultiPortComparison: React.FC<MultiPortComparisonProps> = ({
  activePortIds,
  onTogglePort,
  onSetPorts,
  onFocusPort,
}) => {
  const [cache, setCache] = useState<Record<string, PortTelemetryCache>>({});
  const [metric, setMetric] = useState<CompareMetric>('hs');
  const [refreshTick, setRefreshTick] = useState(0);
  const lastRefreshTickRef = useRef(0);
  const cacheRef = useRef<Record<string, PortTelemetryCache>>({});

  useEffect(() => {
    cacheRef.current = cache;
  }, [cache]);

  // Fetch real live wave/current & wind data only for turned-ON ports missing from cache (or all on manual Refresh)
  useEffect(() => {
    let aborted = false;
    const isManualRefresh = refreshTick !== lastRefreshTickRef.current;
    lastRefreshTickRef.current = refreshTick;

    activePortIds.forEach((id) => {
      const existing = cacheRef.current[id];
      if (!isManualRefresh && existing && (existing.loading || (!existing.error && existing.currentWave))) {
        return;
      }
      const port = MARITIME_PORTS.find((p) => p.id === id);
      if (!port) return;

      setCache((prev) => ({
        ...prev,
        [id]: {
          port,
          loading: true,
          error: false,
          currentWave: prev[id]?.currentWave ?? null,
          series: prev[id]?.series ?? [],
          windSpeedMs: prev[id]?.windSpeedMs ?? null,
          windGustMs: prev[id]?.windGustMs ?? null,
          windDirDeg: prev[id]?.windDirDeg ?? null,
        },
      }));

      Promise.all([
        fetch(`${API_BASE}/api/ocean/waves?lat=${port.lat}&lon=${port.lon}&forecast_days=2`).then((r) => r.json()),
        fetch(`${API_BASE}/api/ocean/wind?lat=${port.lat}&lon=${port.lon}&forecast_days=1`).then((r) => r.json()).catch(() => null),
      ])
        .then(([wJson, windJson]) => {
          if (aborted) return;
          setCache((prev) => ({
            ...prev,
            [id]: {
              port,
              loading: false,
              error: !wJson?.ok,
              currentWave: wJson?.current ?? null,
              series: Array.isArray(wJson?.series) ? wJson.series : [],
              windSpeedMs: windJson?.current?.wind_speed_ms ?? null,
              windGustMs: windJson?.current?.wind_gusts_ms ?? null,
              windDirDeg: windJson?.current?.wind_direction_deg ?? null,
            },
          }));
        })
        .catch(() => {
          if (aborted) return;
          setCache((prev) => ({
            ...prev,
            [id]: {
              port,
              loading: false,
              error: true,
              currentWave: null,
              series: [],
              windSpeedMs: null,
              windGustMs: null,
              windDirDeg: null,
            },
          }));
        });
    });

    return () => {
      aborted = true;
    };
  }, [activePortIds, refreshTick]);

  // Sort turned-ON ports in the same order as the switch grid for clean visual alignment
  const activePorts = useMemo(
    () => MARITIME_PORTS.filter((p) => activePortIds.includes(p.id)),
    [activePortIds]
  );

  const colorForPort = (id: string) => {
    const idx = MARITIME_PORTS.findIndex((p) => p.id === id);
    return PORT_COLORS[(idx >= 0 ? idx : 0) % PORT_COLORS.length];
  };

  const barData = useMemo(
    () =>
      activePorts.map((p) => {
        const entry = cache[p.id];
        const val =
          metric === 'hs'
            ? entry?.currentWave?.significant_wave_height_m
            : metric === 'tp'
            ? entry?.currentWave?.wave_period_s
            : metric === 'current'
            ? entry?.currentWave?.current_speed_ms
            : entry?.windSpeedMs;
        return {
          code: p.code,
          name: p.name,
          value: val != null ? Number(val.toFixed(2)) : null,
          missing: val == null,
          color: colorForPort(p.id),
        };
      }),
    [activePorts, cache, metric]
  );

  // Merge 48-hour forecast across all turned-ON ports (switches with selected metric, fallback to Hs for wind)
  const lineMetric: 'hs' | 'tp' | 'current' = metric === 'wind' ? 'hs' : metric;
  const lineData = useMemo(() => {
    const byTime = new Map<string, Record<string, string | number | null>>();
    for (const p of activePorts) {
      const series = cache[p.id]?.series ?? [];
      for (const pt of series.slice(0, 48)) {
        const key = pt.timestamp.slice(5, 16).replace('T', ' ');
        if (!byTime.has(key)) byTime.set(key, { time: key });
        const v =
          lineMetric === 'tp'
            ? pt.wave_period_s
            : lineMetric === 'current'
            ? pt.current_speed_ms
            : pt.significant_wave_height_m;
        byTime.get(key)![p.code] = v;
      }
    }
    return Array.from(byTime.values());
  }, [activePorts, cache, lineMetric]);

  const metricMeta: Record<CompareMetric, { label: string; unit: string }> = {
    hs: { label: 'Sig. Wave Height', unit: 'm' },
    tp: { label: 'Wave Period', unit: 's' },
    current: { label: 'Current Speed', unit: 'm/s' },
    wind: { label: 'Wind Speed (10m)', unit: 'm/s' },
  };

  const anyLoading = activePorts.some((p) => cache[p.id]?.loading);

  return (
    <Card
      title={`Multi-Port Live Comparison (${activePorts.length} ON / ${MARITIME_PORTS.length})`}
      subtitle="Flip any ports ON or OFF to compare live wave height, period, ocean current & wind speed side-by-side in graphs (live Open-Meteo data — zero fabricated values)."
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onSetPorts(['INMAA', 'INENR', 'INPNY', 'INVTZ', 'INPRT'])
            }
            className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:border-primary/45"
          >
            Bay of Bengal (5)
          </button>
          <button
            type="button"
            onClick={() => onSetPorts(MARITIME_PORTS.map((p) => p.id))}
            className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-[10px] font-semibold text-teal-300 hover:border-primary/45"
          >
            All ON
          </button>
          <button
            type="button"
            onClick={() => onSetPorts([])}
            className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:border-amber-400/50"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={anyLoading || activePorts.length === 0}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[10px] font-bold text-[#030A14] hover:bg-primary-hover disabled:opacity-50"
          >
            <RefreshCw size={12} className={anyLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      }
    >
      {/* Animated ON / OFF Switch Grid for all 15 real maritime ports */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-5">
        {MARITIME_PORTS.map((port) => {
          const isOn = activePortIds.includes(port.id);
          const col = colorForPort(port.id);
          const entry = cache[port.id];
          const hs = entry?.currentWave?.significant_wave_height_m;
          return (
            <button
              key={port.id}
              type="button"
              onClick={() => onTogglePort(port.id)}
              aria-pressed={isOn}
              style={
                isOn
                  ? {
                      borderColor: `${col}99`,
                      background: `linear-gradient(135deg, ${col}22 0%, rgba(4,15,28,0.92) 72%)`,
                      boxShadow: `0 8px 22px -10px ${col}99, inset 0 1px 0 ${col}55`,
                    }
                  : undefined
              }
              className={cn(
                'wg-port-card group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left',
                isOn
                  ? 'wg-port-card-active -translate-y-0.5'
                  : 'bg-surface-2/60 border-border hover:border-primary/40 hover:-translate-y-0.5 opacity-80 hover:opacity-100'
              )}
              title={`${port.name} (${port.basin}) — click to turn ${isOn ? 'OFF' : 'ON'}`}
            >
              {/* Animated colored top accent bar */}
              <span
                className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] origin-left transition-transform duration-300 ease-out"
                style={{
                  backgroundColor: col,
                  transform: isOn ? 'scaleX(1)' : 'scaleX(0)',
                  boxShadow: isOn ? `0 0 8px ${col}` : 'none',
                }}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                    {isOn && !entry?.loading && (
                      <span
                        className="wg-radar-ping absolute inline-flex h-full w-full rounded-full"
                        style={{ backgroundColor: col }}
                      />
                    )}
                    <span
                      className="relative inline-flex h-2 w-2 rounded-full transition-colors duration-300"
                      style={{ backgroundColor: isOn ? col : '#475569' }}
                    />
                  </span>
                  <span
                    className={cn(
                      'text-[11px] font-mono font-bold truncate transition-colors duration-200',
                      isOn ? 'text-white' : 'text-heading group-hover:text-white'
                    )}
                  >
                    {port.code}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 truncate mt-0.5">{port.name}</div>

                {/* Smooth expanding live wave-height drawer */}
                <div
                  className={cn(
                    'wg-drawer',
                    isOn ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0'
                  )}
                >
                  <div>
                    <div
                      className="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[9px] font-mono font-semibold"
                      style={{
                        borderColor: `${col}44`,
                        backgroundColor: 'rgba(2, 10, 22, 0.72)',
                        color: col,
                      }}
                    >
                      {entry?.loading ? (
                        <span className="animate-pulse">SYNC…</span>
                      ) : hs != null ? (
                        <>
                          <span>Hs {hs.toFixed(2)}m</span>
                          {entry?.currentWave?.wave_period_s != null && (
                            <span className="text-slate-300">• {entry.currentWave.wave_period_s.toFixed(1)}s</span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tactile spring ON/OFF toggle pill with sliding label */}
              <div
                style={
                  isOn
                    ? {
                        backgroundColor: col,
                        borderColor: col,
                        boxShadow: `0 0 14px ${col}99`,
                      }
                    : undefined
                }
                className={cn(
                  'wg-switch-track relative flex h-5 w-11 shrink-0 items-center rounded-full border p-0.5',
                  !isOn && 'bg-slate-900 border-slate-600/80 group-hover:border-slate-500'
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none select-none text-[7px] font-mono font-extrabold tracking-tight transition-all duration-200',
                    isOn
                      ? 'ml-1 text-[#02101E] opacity-100 translate-x-0'
                      : 'ml-auto mr-1 text-slate-400 opacity-90 translate-x-0'
                  )}
                >
                  {isOn ? 'ON' : 'OFF'}
                </span>
                <span
                  className={cn(
                    'wg-switch-thumb absolute left-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full shadow-md',
                    isOn ? 'translate-x-[22px] bg-[#02101E]' : 'translate-x-0 bg-slate-300'
                  )}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full transition-colors duration-200"
                    style={{ backgroundColor: isOn ? col : '#475569' }}
                  />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {activePorts.length === 0 ? (
        <div className="wg-fade-up rounded-xl border border-dashed border-border bg-[#040914] p-8 text-center text-xs text-muted flex flex-col items-center gap-2">
          <Waves size={26} />
          <p>Turn ON one or more ports above to load live comparison graphs.</p>
        </div>
      ) : (
        <div className="wg-fade-up space-y-5">
          {/* Metric Selector + Live Bar Comparison */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-xl bg-[#040914] border border-border p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white">
                    Live Snapshot — {metricMeta[metric].label} ({metricMeta[metric].unit})
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Side-by-side current reading for all turned-ON ports
                  </p>
                </div>
                <div className="relative inline-grid grid-cols-4 rounded-lg bg-surface-2 border border-border p-0.5 text-[10px] font-bold">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-0.5 bottom-0.5 w-[calc(25%-2px)] rounded-md bg-primary shadow-[0_0_12px_rgba(0,229,255,0.55)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                    style={{
                      left: '2px',
                      transform: `translateX(${(['hs', 'tp', 'current', 'wind'] as const).indexOf(metric) * 100}%)`,
                    }}
                  />
                  {(
                    [
                      ['hs', 'Wave'],
                      ['tp', 'Period'],
                      ['current', 'Current'],
                      ['wind', 'Wind'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMetric(k)}
                      className={cn(
                        'relative z-10 px-2.5 py-0.5 rounded-md transition-colors duration-200',
                        metric === k
                          ? 'text-[#030A14]'
                          : 'text-slate-300 hover:text-white'
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[275px] w-full outline-none [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={barData}
                    accessibilityLayer={false}
                    barCategoryGap={activePorts.length > 8 ? '16%' : '24%'}
                    margin={{ top: 12, right: 14, left: 2, bottom: activePorts.length > 6 ? 26 : 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.12)" vertical={false} />
                    <XAxis
                      dataKey="code"
                      interval={0}
                      angle={activePorts.length > 6 ? -38 : 0}
                      textAnchor={activePorts.length > 6 ? 'end' : 'middle'}
                      height={activePorts.length > 6 ? 50 : 28}
                      tickMargin={6}
                      tick={{ fill: '#E2E8F0', fontSize: activePorts.length > 10 ? 9.5 : 10.5, fontFamily: 'JetBrains Mono, monospace' }}
                      axisLine={{ stroke: 'rgba(148,163,184,0.35)' }}
                      tickLine={{ stroke: 'rgba(148,163,184,0.35)' }}
                    />
                    <YAxis
                      width={52}
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      unit={` ${metricMeta[metric].unit}`}
                      axisLine={{ stroke: 'rgba(148,163,184,0.35)' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(0,229,255,0.08)' }}
                      contentStyle={{
                        backgroundColor: '#07111F',
                        border: '1px solid rgba(56,189,248,0.45)',
                        borderRadius: 10,
                        fontSize: 11,
                      }}
                      formatter={(val: unknown, _name: unknown, item: { payload?: { name?: string; missing?: boolean } }) =>
                        item?.payload?.missing || val == null
                          ? ['No marine data (inland/estuary cell)', item?.payload?.name || 'Port']
                          : [`${val} ${metricMeta[metric].unit}`, item?.payload?.name || metricMeta[metric].label]
                      }
                    />
                    <Bar
                      dataKey="value"
                      name={`${metricMeta[metric].label} (${metricMeta[metric].unit})`}
                      maxBarSize={44}
                      radius={[6, 6, 0, 0]}
                      isAnimationActive
                      animationDuration={460}
                      animationEasing="ease-out"
                    >
                      {barData.map((entry) => (
                        <Cell key={entry.code} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {barData.some((d) => d.missing) && (
                <p className="text-[10px] text-amber-300/90 font-mono">
                  Note: {barData.filter((d) => d.missing).map((d) => d.code).join(', ')} returned no open-sea wave cell from Open-Meteo Marine (empty bar = missing data, never fake zero).
                </p>
              )}
            </div>

            {/* 48-Hour Multi-Port Wave Height Overlay Line Chart */}
            <div className="rounded-xl bg-[#040914] border border-border p-3.5 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-white">
                  48-Hour Forecast Overlay — {metricMeta[lineMetric].label} ({metricMeta[lineMetric].unit})
                </h3>
                <p className="text-[10px] text-slate-400">
                  {metric === 'wind'
                    ? 'Showing 48h wave height overlay (wind uses current 10m snapshot)'
                    : 'Compare 48-hour trends across every turned-ON port'}
                </p>
              </div>
              <div className="h-[275px] w-full outline-none [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={lineData}
                    accessibilityLayer={false}
                    margin={{ top: 12, right: 14, left: 2, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.12)" />
                    <XAxis dataKey="time" tick={{ fill: '#94A3B8', fontSize: 10 }} minTickGap={26} />
                    <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} unit={` ${metricMeta[lineMetric].unit}`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#07111F',
                        border: '1px solid rgba(56,189,248,0.35)',
                        borderRadius: 10,
                        fontSize: 11,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    {activePorts.map((p) => (
                      <Line
                        key={p.id}
                        type="monotone"
                        dataKey={p.code}
                        name={p.code}
                        stroke={colorForPort(p.id)}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                        isAnimationActive
                        animationDuration={520}
                        animationEasing="ease-out"
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Live Comparison Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-muted border-b border-border">
                <tr>
                  <th className="py-2 pr-3">Port</th>
                  <th className="py-2 pr-3">Wave Hs</th>
                  <th className="py-2 pr-3">Period Tp</th>
                  <th className="py-2 pr-3">Wave Dir</th>
                  <th className="py-2 pr-3">Swell</th>
                  <th className="py-2 pr-3">Current</th>
                  <th className="py-2 pr-3">Wind (10m)</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular-nums">
                {activePorts.map((p) => {
                  const e = cache[p.id];
                  const hs = e?.currentWave?.significant_wave_height_m;
                  const status =
                    hs == null ? '—' : hs >= 2.5 ? 'High Seas' : hs >= 1.2 ? 'Elevated' : 'Optimal';
                  const stClass =
                    status === 'High Seas'
                      ? 'bg-danger-light text-danger border-danger/35'
                      : status === 'Elevated'
                      ? 'bg-warning-light text-warning border-warning/35'
                      : 'bg-success-light text-success border-success/35';
                  return (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3 font-semibold text-heading whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onFocusPort?.(p)}
                          className="inline-flex items-center gap-1.5 hover:text-primary"
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorForPort(p.id) }} />
                          <span>{p.code}</span>
                          <span className="text-slate-400 font-normal">• {p.name}</span>
                        </button>
                      </td>
                      <td className="py-2 pr-3 font-bold text-primary">
                        {hs != null ? `${hs.toFixed(2)} m` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-sky-300">
                        {e?.currentWave?.wave_period_s != null ? `${e.currentWave.wave_period_s.toFixed(1)} s` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-slate-300">
                        {e?.currentWave?.wave_direction_deg != null ? `${e.currentWave.wave_direction_deg}°` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-teal-300">
                        {e?.currentWave?.swell_wave_height_m != null ? `${e.currentWave.swell_wave_height_m.toFixed(2)} m` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-teal-200">
                        {e?.currentWave?.current_speed_ms != null ? `${e.currentWave.current_speed_ms.toFixed(2)} m/s` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-ocean-indigo">
                        {e?.windSpeedMs != null ? `${e.windSpeedMs.toFixed(1)} m/s` : '—'}
                      </td>
                      <td className="py-2">
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold', status === '—' ? 'bg-white/5 text-muted border-border' : stClass)}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
};
