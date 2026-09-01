'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant = 'critical' | 'high' | 'medium' | 'low' | 'info' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const variantStyles: Record<BadgeVariant, string> = {
  critical: 'badge-critical bg-red-100 text-red-700',
  high: 'badge-high bg-orange-100 text-orange-700',
  medium: 'badge-medium bg-yellow-100 text-yellow-700',
  low: 'badge-low bg-green-100 text-green-700',
  info: 'badge-info bg-blue-100 text-blue-700',
  success: 'bg-green-100 text-green-700',
  warning: 'bg-yellow-100 text-yellow-700',
  danger: 'bg-red-100 text-red-700',
};

const dotColors: Record<BadgeVariant, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-green-500',
  info: 'bg-blue-500',
  success: 'bg-green-500',
  warning: 'bg-yellow-500',
  danger: 'bg-red-500',
};

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'info', dot, children, ...props }, ref) => {
    const activeVariant = variant in variantStyles ? variant : 'info';
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center px-2 py-1 rounded-md text-xs font-medium',
          variantStyles[activeVariant],
          className
        )}
        {...props}
      >
        {dot && (
          <span
            className={cn('w-1.5 h-1.5 rounded-full mr-1.5', dotColors[activeVariant])}
          />
        )}
        {children}
      </span>
    );
  }
);
Badge.displayName = 'Badge';

