'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

export interface LoadingStateProps extends React.HTMLAttributes<HTMLDivElement> {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeStyles = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
};

export function LoadingState({
  className,
  message = 'Loading...',
  size = 'md',
  ...props
}: LoadingStateProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center p-8 min-h-[180px] text-muted gap-3 animate-fade-in',
        className
      )}
      {...props}
    >
      <Loader2 className={cn('animate-spin text-primary', sizeStyles[size])} />
      {message && <p className="text-xs font-medium text-muted">{message}</p>}
      <span className="sr-only">Loading content</span>
    </div>
  );
}
