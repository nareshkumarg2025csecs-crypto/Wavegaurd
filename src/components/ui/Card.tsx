import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  action,
  children,
  className,
  contentClassName,
  noPadding = false,
}) => {
  return (
    <section
      className={cn(
        'rounded-2xl bg-surface border border-border shadow-card transition-shadow duration-200',
        className
      )}
    >
      {(title || subtitle || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3 border-b border-border/70">
          <div>
            {title && (
              <h2 className="font-heading text-base font-semibold text-heading tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={cn(noPadding ? '' : 'p-5', contentClassName)}>{children}</div>
    </section>
  );
};
