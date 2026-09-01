'use client';

import React, { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  className?: string;
}

export function MetricCard({ title, value, subtitle, icon, trend, className }: MetricCardProps) {
  return (
    <Card className={cn('p-5 flex flex-col gap-2 relative shadow-sm hover:shadow-md transition-shadow bg-white border-default rounded-xl', className)}>
      <div className="flex justify-between items-start">
        <span className="text-[12px] font-medium text-muted uppercase tracking-wider">{title}</span>
        {icon && <div className="text-muted">{icon}</div>}
      </div>
      <div className="text-[28px] font-bold text-heading mt-1">{value}</div>
      {subtitle && <div className="text-sm text-muted">{subtitle}</div>}
      {trend && (
        <div className={cn("flex items-center text-[14px] font-medium mt-1", trend.isPositive ? "text-success" : "text-danger")}>
          {trend.isPositive ? <TrendingUp className="w-4 h-4 mr-1" /> : <TrendingDown className="w-4 h-4 mr-1" />}
          <span>{trend.value}%</span>
        </div>
      )}
    </Card>
  );
}
