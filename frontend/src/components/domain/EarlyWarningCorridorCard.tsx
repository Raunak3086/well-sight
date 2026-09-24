'use client';

import React, { useState } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { DepthCorridorResult, CorridorCluster, CorridorEvidence, CorridorHazard } from '@/lib/types';
import {
  Compass,
  AlertOctagon,
  Navigation,
  ArrowDownRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  ShieldAlert,
  Flame,
  Clock,
  Droplets,
  Radio,
} from 'lucide-react';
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

const STATUS_BADGES: Record<string, { bg: string; text: string; border: string; pulse?: boolean }> = {
  ACTIVE: { bg: 'bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/40', pulse: true },
  UPCOMING: { bg: 'bg-amber-500/15', text: 'text-amber-300', border: 'border-amber-500/30' },
  RESOLVED: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30' },
};

export function EarlyWarningCorridorCard({ result, loading, className }: EarlyWarningCorridorCardProps) {
  const [expandedCluster, setExpandedCluster] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'clustered' | 'raw'>('clustered');

  if (loading) {
    return (
      <Card className={cn('nwis-theme-panel bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[240px]">
          <div className="flex flex-col items-center gap-2">
            <Radio className="w-6 h-6 text-cyan-400 animate-spin" />
            <span className="text-sm text-slate-400">Scanning ahead-of-bit 100m corridor in offset wells...</span>
          </div>
        </CardBody>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card className={cn('nwis-theme-panel bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[240px]">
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
    hazards = [],
    corridors = [],
    risk_score,
  } = result;

  const riskPct = Math.round(risk_score * 100);
  const hasClusters = corridors && corridors.length > 0;

  return (
    <Card className={cn('nwis-theme-panel bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Ahead-of-Bit Early Warning Corridor</h3>
            <span className="text-[11px] text-slate-400 font-mono">Well: {active_well_id}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30">
            {corridor_start_m}m → {corridor_end_m}m (+100m)
          </span>
          <Badge
            className={cn(
              'font-mono font-semibold text-xs',
              riskPct >= 60
                ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                : riskPct >= 35
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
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
          <div className="flex items-center gap-3">
            <span className="text-slate-400">
              Bit Depth: <strong className="text-slate-200 font-mono">{current_depth_m}m</strong>
            </span>
            {hasClusters && hazards.length > 0 && (
              <div className="flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[10px]">
                <button
                  onClick={() => setViewMode('clustered')}
                  className={cn(
                    'px-2 py-0.5 rounded transition-colors',
                    viewMode === 'clustered' ? 'bg-cyan-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Corridors ({corridors.length})
                </button>
                <button
                  onClick={() => setViewMode('raw')}
                  className={cn(
                    'px-2 py-0.5 rounded transition-colors',
                    viewMode === 'raw' ? 'bg-cyan-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Raw ({hazards.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clustered View */}
        {hasClusters && viewMode === 'clustered' ? (
          <div className="space-y-3">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 flex items-center justify-between">
              <span>Clustered Hazard Corridors (Ahead of Bit)</span>
              <span className="text-[10px] text-slate-500 font-normal">Adjacent events clustered within 15m</span>
            </span>

            {corridors.map((cluster) => {
              const hType = cluster.event_type.toLowerCase();
              const colors = HAZARD_TYPE_COLORS[hType] || {
                bg: 'bg-slate-800/40',
                text: 'text-slate-300',
                border: 'border-slate-700',
              };
              const statusStyle = STATUS_BADGES[cluster.alert_status] || STATUS_BADGES['UPCOMING'];
              const isExpanded = expandedCluster === cluster.cluster_id;
              const distAhead = Math.max(0, Math.round(cluster.start_depth_m - current_depth_m));

              return (
                <div
                  key={cluster.cluster_id}
                  className="rounded-lg bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition-all overflow-hidden"
                >
                  <div className="p-3 space-y-2">
                    {/* Header line */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        <AlertOctagon className={cn('w-4 h-4', colors.text)} />
                        <Badge className={cn('text-[11px] font-mono capitalize', colors.bg, colors.text, colors.border)}>
                          {cluster.event_type.replace(/_/g, ' ')}
                        </Badge>
                        <Badge
                          className={cn(
                            'text-[10px] font-mono uppercase font-bold border',
                            statusStyle.bg,
                            statusStyle.text,
                            statusStyle.border
                          )}
                        >
                          {cluster.alert_status}
                        </Badge>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {cluster.start_depth_m === cluster.end_depth_m
                            ? `${cluster.start_depth_m}m`
                            : `${cluster.start_depth_m}m–${cluster.end_depth_m}m`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {cluster.alert_status === 'ACTIVE' ? (
                          <span className="text-xs font-mono font-bold text-rose-400 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                            INSIDE CORRIDOR
                          </span>
                        ) : cluster.alert_status === 'UPCOMING' ? (
                          <div className="flex items-center gap-1 text-xs font-mono font-semibold text-cyan-400">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            <span>+{distAhead}m ahead</span>
                          </div>
                        ) : (
                          <span className="text-xs font-mono text-slate-500">Passed</span>
                        )}
                      </div>
                    </div>

                    {/* Description and Action */}
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {cluster.representative_event.description}
                    </p>

                    {cluster.representative_event.remedial_action && (
                      <div className="p-2 rounded bg-slate-900/90 border border-slate-800/80 text-[11px] text-slate-400 flex items-start gap-1.5">
                        <span className="font-semibold text-cyan-300 shrink-0">Remedial Advisory:</span>
                        <span>{cluster.representative_event.remedial_action}</span>
                      </div>
                    )}

                    {/* Metadata & Toggle */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/50 text-[11px] text-slate-400">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Layers className="w-3 h-3 text-cyan-400" />
                          <span>{cluster.support_count} Offset Well(s):</span>
                          <span className="font-mono text-slate-300">{cluster.supporting_wells.slice(0, 2).join(', ')}</span>
                          {cluster.supporting_wells.length > 2 && <span>+{cluster.supporting_wells.length - 2} more</span>}
                        </span>
                        <span className="text-slate-500">|</span>
                        <span>
                          Formation: <strong className="text-slate-300 font-normal">{cluster.formation}</strong>
                          <span className="text-slate-500 text-[10px] ml-1">({cluster.formation_match})</span>
                        </span>
                      </div>

                      <button
                        onClick={() => setExpandedCluster(isExpanded ? null : cluster.cluster_id)}
                        className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
                      >
                        <span>{isExpanded ? 'Hide Traceability' : `View Evidence (${cluster.evidence.length})`}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Evidence Drawer */}
                  {isExpanded && (
                    <div className="bg-slate-950/90 border-t border-slate-800 p-3 space-y-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Offset Well Evidence Records
                      </span>
                      <div className="space-y-2">
                        {cluster.evidence.map((ev, eIdx) => (
                          <div
                            key={`${ev.source_well}-${ev.source_depth_m}-${eIdx}`}
                            className="p-2 rounded bg-slate-900/70 border border-slate-800/60 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono font-bold text-cyan-300">{ev.source_well}</span>
                              <span className="font-mono text-slate-400">Depth: {ev.source_depth_m}m</span>
                              {ev.npt_hours != null && (
                                <span className="flex items-center gap-1 text-amber-400">
                                  <Clock className="w-3 h-3" />
                                  <span>{ev.npt_hours}h NPT</span>
                                </span>
                              )}
                              {ev.mud_weight_ppg != null && (
                                <span className="flex items-center gap-1 text-slate-400">
                                  <Droplets className="w-3 h-3 text-cyan-400" />
                                  <span>{ev.mud_weight_ppg} ppg</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-300">{ev.description}</p>
                            {ev.remedial_action && (
                              <p className="text-[10px] text-slate-400 italic">
                                Action taken: {ev.remedial_action}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* Raw Hazards List */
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
        )}
      </CardBody>
    </Card>
  );
}

