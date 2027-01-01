import React from 'react';
import { cn } from '../../lib/utils';
import { useGlassInteraction } from '../fx/useGlassInteraction';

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
  const glass = useGlassInteraction(0);

  return (
    <section
      onMouseMove={glass.onMouseMove}
      onMouseLeave={glass.onMouseLeave}
      className={cn('liquid-glass rounded-2xl', className)}
    >
      {(title || subtitle || action) && (
        <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-3.5 sm:pt-4 pb-3 border-b border-border/80">
          <div>
            {title && (
              <h2 className="font-heading text-sm font-semibold text-heading tracking-wide flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-primary shadow-[0_0_8px_rgb(var(--wg-primary)/0.75)]" />
                {title}
              </h2>
            )}
            {subtitle && <p className="text-[11px] text-muted mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2 flex-wrap">{action}</div>}
        </div>
      )}
      <div className={cn('relative z-[1]', noPadding ? '' : 'p-4 sm:p-5', contentClassName)}>{children}</div>
    </section>
  );
};
