'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'default'
  | 'neutral'
  | 'secondary'
  | 'outline';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
  size?: 'sm' | 'md';
}

const variantStyles: Record<BadgeVariant, string> = {
  critical:  'bg-danger-light text-danger-text border border-danger-border',
  high:      'bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/20',
  medium:    'bg-warning-light text-warning-text border border-warning-border',
  low:       'bg-success-light text-success-text border border-success-border',
  info:      'bg-info-light text-info-text border border-info-border',
  success:   'bg-success-light text-success-text border border-success-border',
  warning:   'bg-warning-light text-warning-text border border-warning-border',
  danger:    'bg-danger-light text-danger-text border border-danger-border',
  default:   'bg-surface-secondary text-muted border border-border',
  neutral:   'bg-surface-secondary text-muted border border-border',
  secondary: 'bg-surface-secondary text-foreground border border-border',
  outline:   'bg-transparent text-foreground border border-border',
};

const dotColors: Record<BadgeVariant, string> = {
  critical:  'bg-danger-500',
  high:      'bg-orange-500',
  medium:    'bg-amber-500',
  low:       'bg-emerald-500',
  info:      'bg-info-500',
  success:   'bg-emerald-500',
  warning:   'bg-amber-500',
  danger:    'bg-danger-500',
  default:   'bg-muted',
  neutral:   'bg-muted',
  secondary: 'bg-muted',
  outline:   'bg-muted',
};

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'info', dot, size = 'sm', children, ...props }, ref) => {
    const activeVariant = variant && variant in variantStyles ? variant : 'info';
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center font-medium rounded-full tracking-tight shrink-0 select-none',
          size === 'sm' ? 'px-2 py-0.5 text-[11px] gap-1.5' : 'px-2.5 py-1 text-xs gap-2',
          variantStyles[activeVariant],
          className
        )}
        {...props}
      >
        {dot && (
          <span
            className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColors[activeVariant])}
          />
        )}
        {children}
      </span>
    );
  }
);
Badge.displayName = 'Badge';
