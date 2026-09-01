import React from 'react';
import { Card, CardBody } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

export interface GaugeCardProps {
  title: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  warnLevel: number;
  criticalLevel: number;
}

export function GaugeCard({ title, value, unit, min, max, warnLevel, criticalLevel }: GaugeCardProps) {
  let colorClass = 'bg-primary';
  if (value >= criticalLevel) {
    colorClass = 'bg-red-500';
  } else if (value >= warnLevel) {
    colorClass = 'bg-amber-500';
  }

  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <Card>
      <CardBody className="p-5 flex flex-col gap-2">
        <div className="text-muted text-sm font-medium uppercase tracking-wider">{title}</div>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-bold text-heading">{value.toFixed(1)}</span>
          <span className="text-muted text-sm font-medium">{unit}</span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-2.5 mt-2">
          <div
            className={cn("h-2.5 rounded-full transition-all duration-300", colorClass)}
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-xs text-muted">{min}</span>
          <span className="text-xs text-muted">{max}</span>
        </div>
      </CardBody>
    </Card>
  );
}
