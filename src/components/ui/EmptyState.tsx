import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-4">
    <div className="h-12 w-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center mb-3">
      <Icon size={22} strokeWidth={1.8} />
    </div>
    <h3 className="font-heading text-sm font-semibold text-heading">{title}</h3>
    <p className="text-xs text-muted mt-1 max-w-sm">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
