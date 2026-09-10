'use client';

import React from 'react';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Cpu,
  Info,
} from 'lucide-react';

export interface AnomalyScoreGaugeProps {
  score?: number;               // 0.0 to 1.0
  severity?: 'normal' | 'warning' | 'high';
  flags?: string[];
  modelVersion?: string;
  className?: string;
}

export function AnomalyScoreGauge({
  score = 0.0,
  severity = 'normal',
  flags = [],
  modelVersion = 'isolation-forest-v1',
  className,
}: AnomalyScoreGaugeProps) {
  const percentage = Math.round(Math.min(1.0, Math.max(0.0, score)) * 100);

  // Styling based on severity
  let strokeColor = '#10b981'; // green
  let bgColor = 'bg-emerald-50';
  let textColor = 'text-emerald-700';
  let badgeVariant: 'low' | 'warning' | 'critical' = 'low';
  let statusText = 'System Nominal';
  let StatusIcon = ShieldCheck;

  if (severity === 'high' || score >= 0.70) {
    strokeColor = '#ef4444'; // red
    bgColor = 'bg-red-50';
    textColor = 'text-red-700';
    badgeVariant = 'critical';
    statusText = 'High Anomaly Alert';
    StatusIcon = ShieldAlert;
  } else if (severity === 'warning' || score >= 0.40) {
    strokeColor = '#f59e0b'; // amber
    bgColor = 'bg-amber-50';
    textColor = 'text-amber-700';
    badgeVariant = 'warning';
    statusText = 'Operational Warning';
    StatusIcon = AlertTriangle;
  }

  // Semi-circle gauge math
  const radius = 60;
  const circumference = Math.PI * radius; // 180 degrees arc
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <Card className={cn('shadow-sm overflow-hidden', className)}>
      <CardHeader
        title="ML Anomaly Detector"
        action={
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-muted" />
            <span className="text-[11px] font-mono text-muted font-medium bg-surface px-2 py-0.5 rounded border border-default">
              {modelVersion}
            </span>
          </div>
        }
      />
      <CardBody className="p-4 space-y-4">
        {/* Gauge & Score Readout */}
        <div className="flex flex-col items-center justify-center pt-2">
          <div className="relative w-40 h-24 flex items-end justify-center">
            <svg className="w-40 h-24 overflow-visible" viewBox="0 0 160 90">
              {/* Background Arc */}
              <path
                d="M 20 85 A 60 60 0 0 1 140 85"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="12"
                strokeLinecap="round"
              />
              {/* Animated Progress Arc */}
              <path
                d="M 20 85 A 60 60 0 0 1 140 85"
                fill="none"
                stroke={strokeColor}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute bottom-0 flex flex-col items-center">
              <span className="text-2xl font-black text-heading font-mono leading-none">
                {score.toFixed(2)}
              </span>
              <span className="text-[10px] text-muted font-medium uppercase tracking-wider mt-0.5">
                Anomaly Index
              </span>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <Badge variant={badgeVariant} dot>
              {statusText}
            </Badge>
          </div>
        </div>

        {/* Feature Deviation Flags */}
        <div className="pt-2 border-t border-default space-y-2">
          <div className="flex items-center justify-between text-xs text-muted font-medium">
            <span className="flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-primary" />
              Sensor Deviations
            </span>
            <span>{flags.length > 0 ? `${flags.length} active` : 'None'}</span>
          </div>

          {flags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {flags.map((flag, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-medium bg-red-100 text-red-800 px-2 py-0.5 rounded border border-red-200 capitalize flex items-center gap-1"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  {flag.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted italic">
              All 25 rolling parameters within normal statistical variance.
            </p>
          )}
        </div>

        {/* Threshold Reference Footnote */}
        <div className="flex items-center justify-between text-[10px] text-muted bg-surface p-2 rounded border border-default">
          <span className="flex items-center gap-1">
            <Info className="w-3 h-3 text-slate-400" />
            Software Contamination: 3%
          </span>
          <span>Normal &lt; 0.40 | High &ge; 0.70</span>
        </div>
      </CardBody>
    </Card>
  );
}
