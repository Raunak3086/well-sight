'use client';

import React, { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';

export interface ChartContainerProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  height?: number;
  action?: ReactNode;
  className?: string;
}

export function ChartContainer({
  title,
  subtitle = 'Live assessment scope · updates with selected corridor',
  children,
  height = 280,
  action,
  className,
}: ChartContainerProps) {
  return (
    <Card className={cn('chart-surface flex flex-col h-full overflow-hidden hover:shadow-card-hover transition-all duration-200', className)}>
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-default bg-surface-subtle/30">
        <div>
          <h3 className="text-sm font-semibold text-heading tracking-tight">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="w-full p-4 sm:p-5 flex-1 min-h-[200px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
