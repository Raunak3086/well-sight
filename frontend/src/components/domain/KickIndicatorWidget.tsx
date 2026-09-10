'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { KickPredictionResult } from '@/lib/types';
import { AlertCircle, Flame, Activity, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KickIndicatorWidgetProps {
  result: KickPredictionResult | null;
  loading?: boolean;
  className?: string;
}

const INDICATOR_LABELS: Record<string, { label: string; desc: string }> = {
  flow_out_gain: { label: 'Flow-Out Gain', desc: 'Return flow exceeds pump input' },
  pit_volume_gain: { label: 'Pit Gain', desc: 'Active pit volume expanding' },
  spp_change: { label: 'SPP Drop', desc: 'Standpipe pressure drop observed' },
  gas_increase: { label: 'Gas Spike', desc: 'Formation gas percentage elevated' },
};

export function KickIndicatorWidget({ result, loading, className }: KickIndicatorWidgetProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-400">Evaluating wellbore kick telemetry...</span>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[140px]">
          <span className="text-sm text-slate-500">No kick telemetry available</span>
        </CardBody>
      </Card>
    );
  }

  const { kick_probability, is_kick_risk, indicators, model_version, is_demo } = result;
  const pct = Math.round(kick_probability * 100);

  const getStatus = () => {
    if (pct >= 60 || is_kick_risk) return { text: 'HIGH KICK RISK', color: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/40' };
    if (pct >= 30) return { text: 'INFLUX WATCH', color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/40' };
    return { text: 'NORMAL WELLBORE', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/40' };
  };

  const status = getStatus();

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Flame className={cn('w-5 h-5', status.color)} />
          <h3 className="text-sm font-semibold text-slate-200">Well Kick & Influx Risk</h3>
          {is_demo && (
            <Badge variant="warning" className="text-[10px] text-amber-400 border-amber-500/30">
              DEMO
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400">{model_version}</span>
          <Badge className={cn('font-mono font-semibold text-xs', status.bg, status.color, 'border', status.border)}>
            {status.text}
          </Badge>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-4">
        {/* Main probability meter */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-400 font-medium">Kick Influx Probability</span>
              <span className={cn('font-mono font-bold text-sm', status.color)}>{pct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all duration-500 rounded-full',
                  pct >= 60 ? 'bg-rose-500' : pct >= 30 ? 'bg-amber-500' : 'bg-emerald-500'
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Measurable Telemetry Indicators */}
        <div className="space-y-1.5">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
            Active Deviation Indicators
          </span>
          <div className="grid grid-cols-2 gap-2">
            {['flow_out_gain', 'pit_volume_gain', 'spp_change', 'gas_increase'].map((indKey) => {
              const active = indicators.includes(indKey);
              const info = INDICATOR_LABELS[indKey] || { label: indKey, desc: '' };
              return (
                <div
                  key={indKey}
                  className={cn(
                    'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all',
                    active
                      ? 'bg-rose-500/10 border-rose-500/40 text-rose-300 font-medium'
                      : 'bg-slate-950/40 border-slate-800/80 text-slate-500'
                  )}
                  title={info.desc}
                >
                  <Activity className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-rose-400' : 'text-slate-600')} />
                  <span className="truncate">{info.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {is_kick_risk && (
          <div className="flex items-start gap-2 p-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <p className="font-semibold">Kick risk condition active</p>
              <p className="text-slate-400 text-[11px]">
                Verify flow status with pump-off flow check. Prepare shut-in protocol if influx confirms.
              </p>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
