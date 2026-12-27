import React, { useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, Filter } from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { SeverityBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatDateTime } from '../lib/utils';
import type { AlertSeverity } from '../types/waveguard';

type StatusFilter = 'all' | 'unacknowledged' | 'acknowledged';

export const AlertsPage: React.FC = () => {
  const { alerts, acknowledgeAlert, searchQuery } = useWaveGuard();
  const [severityFilter, setSeverityFilter] = useState<'All' | AlertSeverity>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      if (severityFilter !== 'All' && a.severity !== severityFilter) return false;
      if (statusFilter === 'unacknowledged' && a.acknowledged) return false;
      if (statusFilter === 'acknowledged' && !a.acknowledged) return false;
      if (q) {
        const match =
          a.message.toLowerCase().includes(q) ||
          a.details.toLowerCase().includes(q) ||
          a.severity.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [alerts, severityFilter, statusFilter, searchQuery]);

  const unackCount = alerts.filter((a) => !a.acknowledged).length;

  const handleAcknowledgeAll = async () => {
    const pending = alerts.filter((a) => !a.acknowledged);
    await Promise.all(pending.map((a) => acknowledgeAlert(a.id)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            Protection Alerts
          </h1>
          <p className="text-sm text-body mt-1">
            Threshold breaches, auto-cutoff events, and device connectivity notifications.
          </p>
        </div>

        {unackCount > 0 && (
          <button
            type="button"
            onClick={handleAcknowledgeAll}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-heading hover:bg-bg shadow-card transition-colors self-start"
          >
            <CheckCheck size={16} strokeWidth={1.8} className="text-success" />
            Acknowledge all ({unackCount})
          </button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted mr-1">
              <Filter size={14} strokeWidth={1.8} />
              Severity:
            </span>
            {(['All', 'High', 'Warning', 'Info'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors border',
                  severityFilter === sev
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg text-body border-border hover:text-heading'
                )}
              >
                {sev}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-bg p-1 border border-border self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unacknowledged', label: 'Unacknowledged' },
                { id: 'acknowledged', label: 'Acknowledged' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-colors',
                  statusFilter === s.id
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-body hover:text-heading'
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Alerts List */}
      <Card noPadding>
        {filtered.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No matching alerts"
            description="Adjust your severity or acknowledgement filters, or wait for new threshold events."
          />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((alert) => (
              <div
                key={alert.id}
                className={cn(
                  'p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors',
                  !alert.acknowledged ? 'bg-primary-light/20' : 'bg-surface'
                )}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <SeverityBadge severity={alert.severity} />
                    <span className="text-xs font-medium text-muted tabular-nums">
                      {formatDateTime(alert.created_at)}
                    </span>
                    <span className="text-xs text-muted">• {alert.device_id}</span>
                  </div>
                  <h3 className="font-heading text-sm font-semibold text-heading">
                    {alert.message}
                  </h3>
                  {alert.details && <p className="text-xs text-body">{alert.details}</p>}
                </div>

                <div className="shrink-0">
                  {alert.acknowledged ? (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-bg border border-border px-3 py-1.5 text-xs font-medium text-muted">
                      <Check size={14} strokeWidth={1.8} className="text-success" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => acknowledgeAlert(alert.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover transition-colors"
                    >
                      <Check size={14} strokeWidth={1.8} />
                      Acknowledge
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
