'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  showCount?: boolean;
  maxLength?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, helperText, error, showCount, maxLength, id, value, ...props }, ref) => {
    const textareaId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const count = typeof value === 'string' ? value.length : 0;

    return (
      <div className="w-full flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          {label && (
            <label htmlFor={textareaId} className="label mb-0">
              {label}
            </label>
          )}
          {showCount && maxLength && (
            <span className="text-[11px] text-muted font-mono">
              {count}/{maxLength}
            </span>
          )}
        </div>
        <textarea
          id={textareaId}
          ref={ref}
          value={value}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          className={cn(
            'w-full min-h-[90px] rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-heading placeholder:text-muted/70',
            'transition-all duration-150',
            'focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15',
            'disabled:bg-surface-subtle disabled:cursor-not-allowed resize-y',
            error
              ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500/15'
              : 'border-default',
            className
          )}
          {...props}
        />
        {error && <span role="alert" className="text-xs text-danger font-medium">{error}</span>}
        {!error && helperText && <span className="text-xs text-muted">{helperText}</span>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';
