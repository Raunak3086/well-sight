'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { DepthCorridorResult, CorridorHazard } from '@/lib/types';
import { Compass, AlertOctagon, Navigation, ArrowDownRight, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EarlyWarningCorridorCardProps {
  result: DepthCorridorResult | null;
  loading?: boolean;
  className?: string;
}

const HAZARD_TYPE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  loss_circulation: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
  kick: { bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30' },
  stuck_pipe: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30' },
};

export function EarlyWarningCorridorCard({ result, loading, className }: EarlyWarningCorridorCardProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[220px]">
          <span className="text-sm text-slate-400">Scanning ahead-of-bit 100m corridor in offset wells...</span>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[220px]">
          <span className="text-sm text-slate-500">No ahead-of-bit corridor query active</span>
        </CardBody>
      </Card>
    );
  }

  const {
    active_well_id,
    current_depth_m,
    corridor_start_m,
    corridor_end_m,
    formation,
    hazards,
    risk_score,
  } = result;

  const riskPct = Math.round(risk_score * 100);

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-200">Ahead-of-Bit Early Warning Corridor</h3>
          <span className="text-xs text-slate-400">({active_well_id})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30">
            {corridor_start_m}m → {corridor_end_m}m (+100m)
          </span>
          <Badge
            className={cn(
              'font-mono font-semibold text-xs',
              riskPct >= 60 ? 'bg-rose-500/10 text-rose-400 border-rose-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            )}
          >
            Corridor Risk: {riskPct}%
          </Badge>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-4">
        {/* Formation Context Banner */}
        <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-cyan-400" />
            <span className="text-slate-400">Target Formation:</span>
            <span className="font-semibold text-slate-200">{formation}</span>
          </div>
          <span className="text-slate-400">
            Current Bit Depth: <strong className="text-slate-200 font-mono">{current_depth_m}m</strong>
          </span>
        </div>

        {/* Offset Hazards List */}
        <div className="space-y-2.5">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
            Historical Hazards Encountered in Offset Wells
          </span>

          {hazards.length === 0 ? (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>No historical drilling incidents recorded in offset wells across this 100m corridor.</span>
            </div>
          ) : (
            hazards.map((hazard, idx) => {
              const hType = hazard.type.toLowerCase();
              const colors = HAZARD_TYPE_COLORS[hType] || {
                bg: 'bg-slate-800/40',
                text: 'text-slate-300',
                border: 'border-slate-700',
              };

              return (
                <div
                  key={`${hazard.source_well}-${hazard.source_depth_m}-${idx}`}
                  className="p-3 rounded-lg bg-slate-950/50 border border-slate-800 hover:border-slate-700 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertOctagon className={cn('w-4 h-4', colors.text)} />
                      <Badge className={cn('text-[11px] font-mono capitalize', colors.bg, colors.text, colors.border)}>
                        {hazard.type.replace(/_/g, ' ')}
                      </Badge>
                      <Badge variant="info" className="text-[10px] text-slate-400 border-slate-700">
                        {hazard.severity.toUpperCase()}
                      </Badge>
                      <span className="text-xs text-slate-400 font-mono">from {hazard.source_well}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-mono font-semibold text-cyan-400">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      <span>+{hazard.distance_ahead_m}m ahead ({hazard.source_depth_m}m)</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{hazard.description}</p>

                  {hazard.remedial_action && (
                    <div className="p-2 rounded bg-slate-900/80 border border-slate-800/80 text-[11px] text-slate-400 flex items-start gap-1.5">
                      <span className="font-semibold text-slate-300 shrink-0">Historical Action:</span>
                      <span>{hazard.remedial_action}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </CardBody>
    </Card>
  );
}
