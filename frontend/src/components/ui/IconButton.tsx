'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import { ButtonVariant } from './Button';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  variant?: ButtonVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs border border-primary/20',
  secondary: 'bg-surface text-heading border border-default hover:bg-surface-subtle shadow-xs',
  outline: 'bg-transparent text-heading border border-default hover:bg-surface-subtle',
  ghost: 'bg-transparent text-muted hover:text-heading hover:bg-surface-subtle',
  danger: 'bg-danger text-white hover:bg-red-600 shadow-xs border border-red-600/20',
  link: 'bg-transparent text-primary hover:underline',
};

const sizeStyles = {
  xs: 'p-1 rounded-md text-xs',
  sm: 'p-1.5 rounded-lg text-sm',
  md: 'p-2 rounded-lg text-sm',
  lg: 'p-2.5 rounded-xl text-base',
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      className,
      variant = 'ghost',
      size = 'md',
      isLoading,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center transition-all duration-150',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none select-none active:scale-95',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : children}
      </button>
    );
  }
);
IconButton.displayName = 'IconButton';
