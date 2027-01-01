import React from 'react';
import { cn } from '../../lib/utils';
import type { AlertSeverity, DeviceStatus } from '../../types/waveguard';

const DEVICE_STATUS_STYLES: Record<DeviceStatus, { label: string; badge: string; dot: string }> = {
  online: {
    label: 'Optimal',
    badge: 'bg-success-light text-success border-success/30',
    dot: 'bg-success shadow-[0_0_8px_#22C55E]',
  },
  warning: {
    label: 'Warning',
    badge: 'bg-warning-light text-warning border-warning/30',
    dot: 'bg-warning shadow-[0_0_8px_#F59E0B]',
  },
  cutoff: {
    label: 'Auto-Cutoff',
    badge: 'bg-danger-light text-danger border-danger/35',
    dot: 'bg-danger shadow-[0_0_8px_#EF4444]',
  },
  offline: {
    label: 'Offline',
    badge: 'bg-surface-2 text-muted border-border',
    dot: 'bg-slate-500',
  },
};

export const DeviceStatusBadge: React.FC<{ status: DeviceStatus; className?: string }> = ({
  status,
  className,
}) => {
  const cfg = DEVICE_STATUS_STYLES[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        cfg.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  );
};

const SEVERITY_STYLES: Record<AlertSeverity, string> = {
  Info: 'bg-cyan-light text-cyan border-cyan/30',
  Warning: 'bg-warning-light text-warning border-warning/30',
  High: 'bg-danger-light text-danger border-danger/35',
};

export const SeverityBadge: React.FC<{ severity: AlertSeverity; className?: string }> = ({
  severity,
  className,
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
        SEVERITY_STYLES[severity],
        className
      )}
    >
      {severity}
    </span>
  );
};
