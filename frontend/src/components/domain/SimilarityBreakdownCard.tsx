'use client';

import React, { useState } from 'react';
import type { SimilarityResult } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronUp, Layers, Compass, BarChart2, ShieldAlert, Activity, FileText } from 'lucide-react';

export interface SimilarityBreakdownCardProps {
  result: SimilarityResult;
  isSelected?: boolean;
  onSelect?: (wellId: string) => void;
  className?: string;
}

const PILLAR_ICONS: Record<string, React.ReactNode> = {
  geo: <Compass className="w-3.5 h-3.5 text-emerald-400" />,
  formation: <Layers className="w-3.5 h-3.5 text-amber-400" />,
  depth: <BarChart2 className="w-3.5 h-3.5 text-blue-400" />,
  trajectory: <Activity className="w-3.5 h-3.5 text-purple-400" />,
  logs: <FileText className="w-3.5 h-3.5 text-teal-400" />,
  risk: <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />,
};

export function SimilarityBreakdownCard({
  result,
  isSelected = false,
  onSelect,
  className,
}: SimilarityBreakdownCardProps) {
  const [expanded, setExpanded] = useState(false);
  const percentage = Math.round(result.composite_score * 100);

  const getScoreColor = (score: number) => {
    if (score >= 0.8) return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    if (score >= 0.6) return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-slate-400 border-slate-600/30 bg-slate-700/10';
  };

  const getBarColor = (score: number) => {
    if (score >= 0.8) return 'bg-emerald-500';
    if (score >= 0.6) return 'bg-amber-500';
    return 'bg-blue-500';
  };

  return (
    <Card
      className={cn(
        'transition-all border cursor-pointer hover:border-slate-600',
        isSelected
          ? 'border-emerald-500/70 shadow-lg shadow-emerald-500/10 bg-slate-800/90'
          : 'border-slate-700/50 bg-slate-800/40',
        className
      )}
      onClick={() => onSelect?.(result.well_id)}
    >
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h4 className="text-base font-semibold text-white truncate">
                {result.well_name || result.well_id}
              </h4>
              <Badge variant="info" className="text-xs">
                {result.distance_km.toFixed(1)} km
              </Badge>
              {result.field_name && (
                <span className="text-xs text-slate-400">
                  {result.field_name}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              ID: {result.well_id} {result.basin ? `• Basin: ${result.basin}` : ''} {result.total_depth_m ? `• TD: ${result.total_depth_m}m` : ''}
            </p>
          </div>

          {/* Composite Score Pill */}
          <div className={cn('flex flex-col items-center px-3 py-1.5 rounded-lg border text-center', getScoreColor(result.composite_score))}>
            <span className="text-lg font-bold leading-tight">{percentage}%</span>
            <span className="text-[10px] uppercase font-medium tracking-wider text-slate-400">Match</span>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-3 mb-2">
          <div className="h-2 w-full bg-slate-700/50 rounded-full overflow-hidden">
            <div
              className={cn('h-full transition-all duration-500 rounded-full', getBarColor(result.composite_score))}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>

        {/* Pillar Mini-Tags Summary */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3 pt-3 border-t border-slate-700/40">
          {result.pillars.map((p) => (
            <div key={p.pillar} className="flex flex-col items-center text-center p-1.5 rounded-md bg-slate-900/50 border border-slate-700/30">
              <div className="flex items-center gap-1 mb-0.5">
                {PILLAR_ICONS[p.pillar]}
                <span className="text-[10px] text-slate-400 capitalize">{p.pillar}</span>
              </div>
              <span className="text-xs font-semibold text-slate-200">
                {Math.round(p.score * 100)}%
              </span>
            </div>
          ))}
        </div>

        {/* Expand Details Toggle */}
        <div className="mt-3 pt-2 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="flex items-center gap-1 hover:text-white transition-colors"
          >
            <span>{expanded ? 'Hide pillar details' : 'View 6-pillar breakdown'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <span className="text-[11px] text-slate-500">6 Weighted Pillars</span>
        </div>

        {/* Expanded Breakdown Table */}
        {expanded && (
          <div className="mt-3 pt-3 border-t border-slate-700/50 space-y-2">
            {result.pillars.map((p) => {
              const pScorePct = Math.round(p.score * 100);
              return (
                <div key={p.pillar} className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="flex items-center gap-1.5 font-medium text-slate-200">
                      {PILLAR_ICONS[p.pillar]}
                      <span>{p.label}</span>
                      <span className="text-[10px] text-slate-500">({Math.round(p.weight * 100)}% weight)</span>
                    </div>
                    <span className="font-semibold text-emerald-400">{pScorePct}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-700/40 rounded-full overflow-hidden mb-1">
                    <div
                      className="h-full bg-emerald-500/80 rounded-full"
                      style={{ width: `${pScorePct}%` }}
                    />
                  </div>
                  {p.detail && (
                    <p className="text-[11px] text-slate-400 mt-0.5">{p.detail}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
