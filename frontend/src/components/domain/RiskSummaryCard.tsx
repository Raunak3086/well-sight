'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { CentralRiskResult } from '@/lib/types';
import { ShieldAlert, ShieldCheck, AlertTriangle, Layers, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RiskSummaryCardProps {
  result: CentralRiskResult | null;
  loading?: boolean;
  className?: string;
}

const COMPONENT_LABELS: Record<string, { label: string; defaultWeight: string }> = {
  stuck_pipe: { label: 'Stuck Pipe Index', defaultWeight: '25%' },
  lost_circulation: { label: 'Lost Circulation', defaultWeight: '25%' },
  kick: { label: 'Well Kick Influx', defaultWeight: '20%' },
  anomaly: { label: 'Rig Anomaly Score', defaultWeight: '15%' },
  historical: { label: 'Historical Offset Risk', defaultWeight: '15%' },
};

export function RiskSummaryCard({ result, loading, className }: RiskSummaryCardProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[180px]">
          <span className="text-sm text-slate-400">Aggregating centralized operational risk...</span>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[180px]">
          <span className="text-sm text-slate-500">No central risk assessment available</span>
        </CardBody>
      </Card>
    );
  }

  const { overall_risk_score, risk_level, components, provenance } = result;
  const overallPct = Math.round(overall_risk_score * 100);

  const getRiskStyle = (level: string) => {
    switch (level.toLowerCase()) {
      case 'high':
        return {
          icon: AlertTriangle,
          badge: 'HIGH COMPOSITE RISK',
          color: 'text-rose-400',
          bg: 'bg-rose-500/10',
          border: 'border-rose-500/40',
          barColor: 'bg-rose-500',
        };
      case 'medium':
        return {
          icon: ShieldAlert,
          badge: 'MEDIUM RISK',
          color: 'text-amber-400',
          bg: 'bg-amber-500/10',
          border: 'border-amber-500/40',
          barColor: 'bg-amber-500',
        };
      default:
        return {
          icon: ShieldCheck,
          badge: 'LOW RISK',
          color: 'text-emerald-400',
          bg: 'bg-emerald-500/10',
          border: 'border-emerald-500/40',
          barColor: 'bg-emerald-500',
        };
    }
  };

  const style = getRiskStyle(risk_level);
  const StatusIcon = style.icon;

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <StatusIcon className={cn('w-5 h-5', style.color)} />
          <h3 className="text-sm font-semibold text-slate-200">Central Operational Risk</h3>
        </div>
        <Badge className={cn('font-mono font-semibold text-xs', style.bg, style.color, 'border', style.border)}>
          {style.badge} ({overallPct}%)
        </Badge>
      </CardHeader>

      <CardBody className="p-4 space-y-4">
        {/* Main Score Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-400 font-medium">Weighted Composite Risk Index</span>
            <span className={cn('font-mono font-bold text-base', style.color)}>{overall_risk_score.toFixed(2)}</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500', style.barColor)}
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* 5 Component Sub-Pillars */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          {Object.entries(components).map(([compKey, compVal]) => {
            const compPct = Math.round(compVal * 100);
            const isHigh = compVal >= 0.70;
            const isMed = compVal >= 0.40;
            const col = isHigh ? 'text-rose-400' : isMed ? 'text-amber-400' : 'text-emerald-400';
            const bar = isHigh ? 'bg-rose-500' : isMed ? 'bg-amber-500' : 'bg-emerald-500';
            const info = COMPONENT_LABELS[compKey] || { label: compKey, defaultWeight: '' };

            return (
              <div
                key={compKey}
                className="p-2 rounded-lg bg-slate-950/50 border border-slate-800 flex flex-col justify-between space-y-1.5"
              >
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-medium text-slate-300 leading-tight">{info.label}</span>
                  <span className="text-[9px] text-slate-500">{info.defaultWeight}</span>
                </div>
                <div className="space-y-1">
                  <span className={cn('font-mono text-sm font-bold', col)}>{compPct}%</span>
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div className={cn('h-full rounded-full', bar)} style={{ width: `${compPct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-1 border-t border-slate-800/60">
          <Info className="w-3 h-3 shrink-0" />
          <span>{provenance?.disclaimer || 'Software guidance indicator. Not official operational drilling limits.'}</span>
        </div>
      </CardBody>
    </Card>
  );
}
