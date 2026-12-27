import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Calendar, ChevronLeft, ChevronRight, Download, History } from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { exportToCsv, formatDateTime } from '../lib/utils';
import type { TelemetryPoint } from '../types/waveguard';

type SortKey = keyof Pick<
  TelemetryPoint,
  | 'created_at'
  | 'wave_height_cm'
  | 'wave_period_s'
  | 'accel_z'
  | 'tilt_deg'
  | 'voltage_v'
  | 'current_a'
  | 'power_w'
>;

const PAGE_SIZE = 15;

export const HistoryPage: React.FC = () => {
  const { telemetry, searchQuery, selectedDeviceId } = useWaveGuard();
  const [dateFilter, setDateFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = telemetry.filter((row) => {
      if (dateFilter) {
        const rowDate = new Date(row.created_at).toISOString().slice(0, 10);
        if (rowDate !== dateFilter) return false;
      }
      if (q) {
        const hay = `${row.created_at} ${row.wave_height_cm} ${row.voltage_v} ${row.power_w} ${row.tilt_deg}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (sortKey === 'created_at') {
        const diff = new Date(String(av)).getTime() - new Date(String(bv)).getTime();
        return sortAsc ? diff : -diff;
      }
      const diff = Number(av) - Number(bv);
      return sortAsc ? diff : -diff;
    });
  }, [telemetry, dateFilter, searchQuery, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
    setPage(1);
  };

  const handleExport = () => {
    const rows = filteredAndSorted.map((r) => ({
      timestamp: r.created_at,
      device_id: r.device_id,
      wave_height_cm: r.wave_height_cm,
      wave_period_s: r.wave_period_s,
      accel_z_ms2: r.accel_z,
      tilt_deg: r.tilt_deg,
      voltage_v: r.voltage_v,
      current_a: r.current_a,
      power_w: r.power_w,
      energy_wh: r.energy_wh,
    }));
    exportToCsv(`${selectedDeviceId}_telemetry_${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const columns: Array<{ key: SortKey; label: string }> = [
    { key: 'created_at', label: 'Timestamp' },
    { key: 'wave_height_cm', label: 'Wave (cm)' },
    { key: 'wave_period_s', label: 'Period (s)' },
    { key: 'accel_z', label: 'Accel Z (m/s²)' },
    { key: 'tilt_deg', label: 'Tilt (°)' },
    { key: 'voltage_v', label: 'Voltage (V)' },
    { key: 'current_a', label: 'Current (A)' },
    { key: 'power_w', label: 'Power (W)' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            Telemetry History
          </h1>
          <p className="text-sm text-body mt-1">
            Searchable, sortable archive of sensor readings with CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 shadow-card">
            <Calendar size={15} strokeWidth={1.8} className="text-muted" />
            <input
              type="date"
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs text-heading bg-transparent focus:outline-none"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 transition-colors shadow-sm"
          >
            <Download size={16} strokeWidth={1.8} />
            Export CSV
          </button>
        </div>
      </div>

      <Card noPadding>
        {pageRows.length === 0 ? (
          <EmptyState
            icon={History}
            title="No telemetry records found"
            description="Try clearing the date filter or search query."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-bg/70">
                    {columns.map((col) => (
                      <th key={col.key} className="px-4 py-3 text-xs font-semibold text-muted whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-heading transition-colors"
                        >
                          {col.label}
                          <ArrowDownUp size={12} strokeWidth={1.8} />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {pageRows.map((row) => (
                    <tr key={row.id} className="hover:bg-bg/50 transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-heading whitespace-nowrap tabular-nums">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-heading tabular-nums">
                        {row.wave_height_cm.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-body tabular-nums">
                        {row.wave_period_s.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-body tabular-nums">
                        {row.accel_z.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-body tabular-nums">
                        {row.tilt_deg.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-primary tabular-nums">
                        {row.voltage_v.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-body tabular-nums">
                        {row.current_a.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-success tabular-nums">
                        {row.power_w.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-border bg-bg/40">
              <p className="text-xs text-muted tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)} of{' '}
                {filteredAndSorted.length} records
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-bg disabled:opacity-40"
                >
                  <ChevronLeft size={14} strokeWidth={1.8} />
                  Prev
                </button>
                <span className="text-xs font-semibold text-heading tabular-nums px-1">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-bg disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={14} strokeWidth={1.8} />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
};
