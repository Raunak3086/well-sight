'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { LossPredictionResult } from '@/lib/types';
import { Droplets, AlertTriangle, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LossSeverityProbabilityBarProps {
  result: LossPredictionResult | null;
  loading?: boolean;
  className?: string;
}

const SEVERITY_COLORS: Record<string, { bg: string; text: string; bar: string }> = {
  none: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', bar: 'bg-emerald-500' },
  seepage: { bg: 'bg-teal-500/10', text: 'text-teal-400', bar: 'bg-teal-500' },
  partial: { bg: 'bg-amber-500/10', text: 'text-amber-400', bar: 'bg-amber-500' },
  severe: { bg: 'bg-orange-500/10', text: 'text-orange-400', bar: 'bg-orange-500' },
  total: { bg: 'bg-rose-500/10', text: 'text-rose-400', bar: 'bg-rose-500' },
};

export function LossSeverityProbabilityBar({ result, loading, className }: LossSeverityProbabilityBarProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-400">Evaluating lost circulation severity...</span>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-500">No loss telemetry available</span>
        </CardBody>
      </Card>
    );
  }

  const { probabilities, predicted_severity, confidence, model_version, is_demo } = result;
  const activeColor = SEVERITY_COLORS[predicted_severity] || SEVERITY_COLORS.none;
  const isHighRisk = predicted_severity === 'severe' || predicted_severity === 'total';

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Droplets className={cn('w-5 h-5', activeColor.text)} />
          <h3 className="text-sm font-semibold text-slate-200">Lost Circulation Severity</h3>
          {is_demo && (
            <Badge variant="warning" className="text-[10px] text-amber-400 border-amber-500/30">
              DEMO
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400">{model_version}</span>
          <Badge
            className={cn(
              'capitalize font-mono font-semibold text-xs',
              activeColor.bg,
              activeColor.text,
              'border border-current/20'
            )}
          >
            {predicted_severity} ({(confidence * 100).toFixed(1)}%)
          </Badge>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-3">
        {/* Segmented multi-class probability bar */}
        <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden flex shadow-inner">
          {Object.entries(probabilities).map(([sevKey, prob]) => {
            const widthPct = Math.max(0, Math.min(100, prob * 100));
            if (widthPct <= 0) return null;
            return (
              <div
                key={sevKey}
                style={{ width: `${widthPct}%` }}
                className={cn('h-full transition-all duration-500', SEVERITY_COLORS[sevKey]?.bar || 'bg-slate-600')}
                title={`${sevKey.toUpperCase()}: ${(prob * 100).toFixed(1)}%`}
              />
            );
          })}
        </div>

        {/* Breakdown badges */}
        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {Object.entries(probabilities).map(([sevKey, prob]) => {
            const isPredicted = sevKey === predicted_severity;
            const colors = SEVERITY_COLORS[sevKey] || SEVERITY_COLORS.none;
            return (
              <div
                key={sevKey}
                className={cn(
                  'flex flex-col items-center justify-center p-1.5 rounded-lg border text-center transition-all',
                  isPredicted
                    ? `${colors.bg} border-current/40 shadow-sm`
                    : 'bg-slate-950/40 border-slate-800/80 text-slate-400'
                )}
              >
                <span className={cn('text-[10px] uppercase font-bold tracking-wider', isPredicted ? colors.text : 'text-slate-400')}>
                  {sevKey}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-200">
                  {(prob * 100).toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>

        {isHighRisk && (
          <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs mt-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>Significant circulation loss predicted. Monitor pit volume and return flow closely.</span>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
