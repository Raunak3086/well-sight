'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: string;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, description, error, disabled, checked, onChange, id, ...props }, ref) => {
    const inputId = id || (typeof label === 'string' ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="flex flex-col gap-1">
        <label
          htmlFor={inputId}
          className={cn(
            'inline-flex items-start gap-2.5 cursor-pointer select-none',
            disabled && 'opacity-50 cursor-not-allowed',
            className
          )}
        >
          <div className="relative flex items-center justify-center mt-0.5">
            <input
              id={inputId}
              ref={ref}
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={onChange}
              className="peer sr-only"
              {...props}
            />
            <div
              className={cn(
                'w-4 h-4 rounded-md border transition-all duration-150 flex items-center justify-center',
                'peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-focus-visible:ring-offset-2',
                checked
                  ? 'bg-primary border-primary text-white'
                  : 'bg-surface border-default-border hover:border-slate-400 dark:hover:border-slate-600',
                error && 'border-danger'
              )}
            >
              {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
            </div>
          </div>

          {(label || description) && (
            <div className="flex flex-col">
              {label && (
                <span className="text-sm font-medium text-heading leading-tight">
                  {label}
                </span>
              )}
              {description && (
                <span className="text-xs text-muted mt-0.5 leading-snug">
                  {description}
                </span>
              )}
            </div>
          )}
        </label>
        {error && <span role="alert" className="text-xs text-danger font-medium ml-6">{error}</span>}
      </div>
    );
  }
);
Checkbox.displayName = 'Checkbox';
