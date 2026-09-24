'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  'aria-label'?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  onChange,
  label,
  description,
  disabled,
  size = 'md',
  className,
  'aria-label': ariaLabel,
}: SwitchProps) {
  const isSm = size === 'sm';

  const handleToggle = () => {
    if (disabled) return;
    const next = !checked;
    if (onCheckedChange) onCheckedChange(next);
    if (onChange) onChange(next);
  };

  return (
    <label
      className={cn(
        'inline-flex items-center gap-3 cursor-pointer select-none',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
    >
      <button
        type="button"
        role="switch"
        aria-label={ariaLabel || label || 'Toggle switch'}
        aria-checked={checked}
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          'relative inline-flex shrink-0 transition-colors duration-200 ease-in-out rounded-full border-2 border-transparent',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
          isSm ? 'h-4 w-7' : 'h-5 w-9',
          checked ? 'bg-primary' : 'bg-border-strong dark:bg-slate-700'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block rounded-full bg-white shadow-xs transform transition duration-200 ease-in-out',
            isSm ? 'h-3 w-3' : 'h-4 w-4',
            checked
              ? isSm ? 'translate-x-3' : 'translate-x-4'
              : 'translate-x-0'
          )}
        />
      </button>

      {(label || description) && (
        <div className="flex flex-col text-left">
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
  );
}
