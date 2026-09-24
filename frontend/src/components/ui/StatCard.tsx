'use client';

import React from 'react';
import { Card } from './Card';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  trend?: {
    value?: string | number;
    label?: string;
    direction: 'up' | 'down' | 'neutral';
    positiveIsGood?: boolean;
  };
  badge?: React.ReactNode;
  sparkline?: React.ReactNode;
}

export function StatCard({
  className,
  title,
  value,
  subtitle,
  icon,
  trend,
  badge,
  sparkline,
  ...props
}: StatCardProps) {
  const getTrendColor = () => {
    if (!trend) return '';
    if (trend.direction === 'neutral') return 'text-muted bg-surface-secondary border-border';
    const isGood =
      trend.positiveIsGood !== undefined
        ? trend.direction === 'up'
          ? trend.positiveIsGood
          : !trend.positiveIsGood
        : trend.direction === 'up';

    return isGood
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
      : 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/20';
  };

  return (
    <Card
      className={cn(
        'p-5 flex flex-col justify-between hover:shadow-card-hover transition-all duration-150',
        className
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
            {title}
          </span>
          <div className="mt-2 text-2xl font-bold font-mono text-foreground tracking-tight">
            {value}
          </div>
        </div>

        {icon && (
          <div className="w-10 h-10 rounded-xl bg-surface-secondary border border-border flex items-center justify-center text-primary shrink-0 shadow-xs">
            {icon}
          </div>
        )}
      </div>

      {(trend || subtitle || badge || sparkline) && (
        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-muted">
          {trend ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold border',
                  getTrendColor()
                )}
              >
                {trend.direction === 'up' && <TrendingUp className="w-3 h-3" />}
                {trend.direction === 'down' && <TrendingDown className="w-3 h-3" />}
                {trend.direction === 'neutral' && <Minus className="w-3 h-3" />}
                {trend.value || trend.label}
              </span>
              {trend.value && trend.label && <span className="text-muted text-[11px]">{trend.label}</span>}
            </div>
          ) : subtitle ? (
            <span className="truncate">{subtitle}</span>
          ) : (
            <div />
          )}

          {badge && <div>{badge}</div>}
          {sparkline && <div className="ml-auto">{sparkline}</div>}
        </div>
      )}
    </Card>
  );
}
