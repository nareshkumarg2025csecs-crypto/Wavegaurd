import React from 'react';
import { cn } from '../../lib/utils';

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-slate-200/70', className)} />
);
