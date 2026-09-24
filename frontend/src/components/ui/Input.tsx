'use client';

import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  icon?: ReactNode;
  rightIcon?: ReactNode;
  error?: string;
  size?: 'sm' | 'md' | 'lg';
  onClear?: () => void;
}

const inputSizeStyles = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-3.5 py-2 text-sm rounded-lg',
  lg: 'px-4 py-2.5 text-base rounded-xl',
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      helperText,
      icon,
      rightIcon,
      error,
      size = 'md',
      disabled,
      value,
      onClear,
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const errorId = inputId ? `${inputId}-error` : undefined;
    const helperId = inputId ? `${inputId}-helper` : undefined;

    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="label">
            {label}
          </label>
        )}
        <div className="relative flex items-center w-full">
          {icon && (
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted shrink-0">
              {icon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            value={value}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            className={cn(
              'input-field w-full border bg-surface text-heading placeholder:text-muted/70',
              'transition-all duration-150',
              'focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15',
              'disabled:bg-surface-subtle disabled:text-muted disabled:cursor-not-allowed',
              inputSizeStyles[size],
              icon && 'pl-9',
              (rightIcon || onClear) && 'pr-9',
              error
                ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500/15'
                : 'border-default',
              className
            )}
            {...props}
          />
          {onClear && value && !disabled && (
            <button
              type="button"
              onClick={onClear}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted hover:text-heading"
              aria-label="Clear input"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {!onClear && rightIcon && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-muted">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <span id={errorId} role="alert" className="text-xs text-danger font-medium">
            {error}
          </span>
        )}
        {!error && helperText && (
          <span id={helperId} className="text-xs text-muted">
            {helperText}
          </span>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, helperText, error, children, id, ...props }, ref) => {
    const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <label htmlFor={selectId} className="label">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            id={selectId}
            ref={ref}
            className={cn(
              'flex w-full rounded-lg border bg-surface px-3.5 py-2 text-sm text-heading',
              'transition-all duration-150 appearance-none pr-8',
              'focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15',
              'disabled:bg-surface-subtle disabled:cursor-not-allowed',
              error
                ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500/15'
                : 'border-default',
              className
            )}
            {...props}
          >
            {children}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-muted">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
        {error && <span role="alert" className="text-xs text-danger font-medium">{error}</span>}
        {!error && helperText && <span className="text-xs text-muted">{helperText}</span>}
      </div>
    );
  }
);
Select.displayName = 'Select';
