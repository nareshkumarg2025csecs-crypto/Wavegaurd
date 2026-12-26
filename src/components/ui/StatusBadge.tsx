import React from 'react';
import { cn } from '../../lib/utils';
import type { AlertSeverity, DeviceStatus } from '../../types/waveguard';

const DEVICE_STATUS_STYLES: Record<DeviceStatus, { label: string; badge: string; dot: string }> = {
  online: {
    label: 'Optimal',
    badge: 'bg-success-light text-success border-success/20',
    dot: 'bg-success',
  },
  warning: {
    label: 'Warning',
    badge: 'bg-warning-light text-warning border-warning/25',
    dot: 'bg-warning',
  },
  cutoff: {
    label: 'Auto-Cutoff',
    badge: 'bg-danger-light text-danger border-danger/25',
    dot: 'bg-danger',
  },
  offline: {
    label: 'Offline',
    badge: 'bg-slate-100 text-muted border-border',
    dot: 'bg-slate-400',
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
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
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
  Info: 'bg-primary-light text-primary border-primary/20',
  Warning: 'bg-warning-light text-warning border-warning/25',
  High: 'bg-danger-light text-danger border-danger/25',
};

export const SeverityBadge: React.FC<{ severity: AlertSeverity; className?: string }> = ({
  severity,
  className,
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        SEVERITY_STYLES[severity],
        className
      )}
    >
      {severity}
    </span>
  );
};
