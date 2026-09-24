'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: AlertVariant;
  title?: React.ReactNode;
  onClose?: () => void;
  onDismiss?: () => void;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

const variantStyles: Record<AlertVariant, { container: string; icon: string }> = {
  info: {
    container: 'bg-blue-500/10 border-blue-500/20 text-blue-900 dark:text-blue-200',
    icon: 'text-blue-600 dark:text-blue-400',
  },
  success: {
    container: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-900 dark:text-emerald-200',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  warning: {
    container: 'bg-amber-500/10 border-amber-500/20 text-amber-900 dark:text-amber-200',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  danger: {
    container: 'bg-red-500/10 border-red-500/20 text-red-900 dark:text-red-200',
    icon: 'text-red-600 dark:text-red-400',
  },
};

const defaultIcons: Record<AlertVariant, React.ReactNode> = {
  info: <Info className="w-4 h-4 shrink-0 mt-0.5" />,
  success: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />,
  warning: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />,
  danger: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />,
};

export function Alert({
  className,
  variant = 'info',
  title,
  children,
  onClose,
  onDismiss,
  action,
  icon,
  ...props
}: AlertProps) {
  const styles = variantStyles[variant];
  const handleClose = onClose || onDismiss;

  return (
    <div
      role="alert"
      className={cn(
        'relative flex items-start gap-3 p-4 rounded-xl border transition-all text-xs leading-relaxed',
        styles.container,
        className
      )}
      {...props}
    >
      <span className={styles.icon}>{icon || defaultIcons[variant]}</span>

      <div className="flex-1 min-w-0">
        {title && <h5 className="font-semibold text-sm mb-1 leading-snug">{title}</h5>}
        {children && <div>{children}</div>}
      </div>

      {action && <div className="ml-2 shrink-0">{action}</div>}

      {handleClose && (
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-md text-current opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-opacity ml-1"
          aria-label="Dismiss alert"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
