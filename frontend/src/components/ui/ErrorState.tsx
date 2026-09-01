'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ className, title = 'Something went wrong', message, onRetry, ...props }: ErrorStateProps) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center p-6 bg-red-50 rounded-xl border border-red-100', className)}
      {...props}
    >
      <AlertCircle className="w-10 h-10 text-red-500 mb-3" />
      <h3 className="text-lg font-semibold text-red-800 mb-1">{title}</h3>
      <p className="text-sm text-red-600 text-center max-w-md mb-4">{message}</p>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
