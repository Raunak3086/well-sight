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
    colorClass = 'bg-danger-500';
  } else if (value >= warnLevel) {
    colorClass = 'bg-amber-500';
  }

  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <Card className="hover:border-primary/30 transition-colors">
      <CardBody className="p-4 flex flex-col gap-1.5">
        <div className="text-muted text-xs font-semibold uppercase tracking-wider">{title}</div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-foreground font-mono">{value.toFixed(1)}</span>
          <span className="text-muted text-xs font-medium">{unit}</span>
        </div>
        <div className="w-full bg-surface-secondary rounded-full h-2 mt-2 overflow-hidden border border-border">
          <div
            className={cn("h-full rounded-full transition-all duration-300", colorClass)}
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div className="flex justify-between mt-1 text-[11px] font-mono text-muted">
          <span>{min}</span>
          <span>{max}</span>
        </div>
      </CardBody>
    </Card>
  );
}
