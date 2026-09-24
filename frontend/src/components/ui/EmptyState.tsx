'use client';

import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  message?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ className, title, description, message, icon, action, ...props }: EmptyStateProps) {
  const activeDescription = description || message;

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center bg-surface-secondary/40 rounded-2xl border border-dashed border-border',
        className
      )}
      {...props}
    >
      {icon && <div className="mb-4 text-muted">{icon}</div>}
      <h3 className="text-base font-bold text-foreground mb-1">{title}</h3>
      {activeDescription && <p className="text-xs text-muted mb-4 max-w-md leading-relaxed">{activeDescription}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}
