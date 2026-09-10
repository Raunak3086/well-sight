'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StuckPipeRiskResult } from '@/lib/types';
import { Anchor, Wrench, Layers, ShieldAlert, History } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StuckPipeRiskCardProps {
  result: StuckPipeRiskResult | null;
  loading?: boolean;
  className?: string;
}

export function StuckPipeRiskCard({ result, loading, className }: StuckPipeRiskCardProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-400">Computing stuck pipe engineering index...</span>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-500">No stuck pipe telemetry available</span>
        </CardBody>
      </Card>
    );
  }

  const {
    overall_risk,
    mechanical_risk,
    differential_risk,
    packoff_risk,
    historical_proximity,
    risk_level,
    indicators,
    model_version,
  } = result;

  const getLevelStyle = (level: string) => {
    switch (level.toLowerCase()) {
      case 'high':
        return { text: 'HIGH RISK', color: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/40' };
      case 'medium':
        return { text: 'MEDIUM RISK', color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/40' };
      default:
        return { text: 'LOW RISK', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/40' };
    }
  };

  const levelStyle = getLevelStyle(risk_level);

  const pillars = [
    { label: 'Mechanical', score: mechanical_risk, icon: Wrench, desc: 'Overpull & torque' },
    { label: 'Differential', score: differential_risk, icon: Layers, desc: 'Overbalance & static' },
    { label: 'Pack-off', score: packoff_risk, icon: ShieldAlert, desc: 'Flow & SPP anomaly' },
    { label: 'Hist. Proximity', score: historical_proximity, icon: History, desc: 'Offset well incidents' },
  ];

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Anchor className={cn('w-5 h-5', levelStyle.color)} />
          <h3 className="text-sm font-semibold text-slate-200">Stuck Pipe Risk Index</h3>
          <Badge variant="info" className="text-[10px] text-blue-400 border-blue-500/30">
            ENGINEERING INDEX
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400">{model_version}</span>
          <Badge className={cn('font-mono font-semibold text-xs', levelStyle.bg, levelStyle.color, 'border', levelStyle.border)}>
            {levelStyle.text} ({(overall_risk * 100).toFixed(0)}%)
          </Badge>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-4">
        {/* 4 Pillars Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {pillars.map((p) => {
            const Icon = p.icon;
            const scorePct = Math.round(p.score * 100);
            const isHigh = p.score >= 0.70;
            const isMed = p.score >= 0.40;
            const col = isHigh ? 'text-rose-400' : isMed ? 'text-amber-400' : 'text-emerald-400';
            const barCol = isHigh ? 'bg-rose-500' : isMed ? 'bg-amber-500' : 'bg-emerald-500';

            return (
              <div key={p.label} className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Icon className={cn('w-3.5 h-3.5', col)} />
                    <span className="text-xs font-medium text-slate-300">{p.label}</span>
                  </div>
                  <span className={cn('font-mono text-xs font-bold', col)}>{scorePct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className={cn('h-full rounded-full transition-all duration-500', barCol)} style={{ width: `${scorePct}%` }} />
                </div>
                <p className="text-[10px] text-slate-500 truncate">{p.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Indicators list */}
        {indicators.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
              Triggered Contributing Dynamics
            </span>
            <div className="flex flex-wrap gap-1.5">
              {indicators.map((ind) => (
                <span
                  key={ind}
                  className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800/80 text-amber-300 border border-amber-500/20"
                >
                  {ind.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
