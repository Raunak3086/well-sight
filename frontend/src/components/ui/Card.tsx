'use client';

import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, interactive, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'card',
          interactive && 'card-interactive',
          className
        )}
        {...props}
      />
    );
  }
);
Card.displayName = 'Card';

export interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
}

export const CardHeader = React.forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ className, title, subtitle, action, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'card-header',
          className
        )}
        {...props}
      >
        {title ? (
          <div>
            <h3 className="font-display text-[15px] font-extrabold text-heading tracking-[-0.02em]">{title}</h3>
            {subtitle && <p className="mt-1 text-xs text-muted leading-relaxed">{subtitle}</p>}
          </div>
        ) : (
          children
        )}
        {action && <div className="shrink-0">{action}</div>}
      </div>
    );
  }
);
CardHeader.displayName = 'CardHeader';

export interface CardBodyProps extends React.HTMLAttributes<HTMLDivElement> {}

export const CardBody = React.forwardRef<HTMLDivElement, CardBodyProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn('card-body text-sm text-heading', className)}
        {...props}
      />
    );
  }
);
CardBody.displayName = 'CardBody';

export interface CardFooterProps extends React.HTMLAttributes<HTMLDivElement> {}

export const CardFooter = React.forwardRef<HTMLDivElement, CardFooterProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'card-footer flex items-center justify-between px-5 py-3 border-t border-default bg-surface-subtle/40 rounded-b-card text-xs text-muted',
          className
        )}
        {...props}
      />
    );
  }
);
CardFooter.displayName = 'CardFooter';
