'use client';

import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ className, title, description, icon, action, ...props }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200',
        className
      )}
      {...props}
    >
      {icon && <div className="mb-4 text-slate-400">{icon}</div>}
      <h3 className="text-lg font-semibold text-heading mb-1">{title}</h3>
      {description && <p className="text-sm text-muted mb-4 max-w-md">{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}
