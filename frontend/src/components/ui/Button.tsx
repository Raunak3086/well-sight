'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'link';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-br from-primary to-[#6b62f6] text-white hover:brightness-105 shadow-lg shadow-primary/15 border border-white/10',
  secondary:
    'bg-surface text-heading border border-default hover:bg-surface-hover shadow-xs',
  outline:
    'bg-transparent text-heading border border-default hover:bg-surface-subtle',
  ghost:
    'bg-transparent text-muted hover:text-heading hover:bg-surface-subtle',
  danger:
    'bg-danger text-white hover:bg-red-600 shadow-xs active:translate-y-[0.5px] border border-red-600/20',
  link:
    'bg-transparent text-primary hover:underline p-0 h-auto font-normal',
};

const sizeStyles: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1 text-xs rounded-lg gap-1.5 min-h-8',
  sm: 'px-3 py-1.5 text-xs rounded-[10px] gap-1.5 font-semibold min-h-9',
  md: 'px-4 py-2 text-sm rounded-[11px] gap-2 font-semibold min-h-10',
  lg: 'px-5 py-2.5 text-base rounded-xl gap-2.5 font-extrabold min-h-11',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'btn inline-flex items-center justify-center font-semibold',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none select-none',
          variantStyles[variant],
          variant !== 'link' && sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children}
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);
Button.displayName = 'Button';
