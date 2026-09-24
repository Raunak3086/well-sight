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
  geo: <Compass className="w-3.5 h-3.5 text-emerald-500" />,
  formation: <Layers className="w-3.5 h-3.5 text-amber-500" />,
  depth: <BarChart2 className="w-3.5 h-3.5 text-blue-500" />,
  trajectory: <Activity className="w-3.5 h-3.5 text-purple-500" />,
  logs: <FileText className="w-3.5 h-3.5 text-teal-500" />,
  risk: <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />,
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
    if (score >= 0.8) return 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    if (score >= 0.6) return 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-muted border-border bg-surface-secondary';
  };

  const getBarColor = (score: number) => {
    if (score >= 0.8) return 'bg-emerald-500';
    if (score >= 0.6) return 'bg-amber-500';
    return 'bg-blue-500';
  };

  return (
    <Card
      className={cn(
        'transition-all border cursor-pointer rounded-2xl select-none',
        isSelected
          ? 'border-primary shadow-xs ring-1 ring-primary/30 bg-primary/5'
          : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-secondary/50',
        className
      )}
      onClick={() => onSelect?.(result.well_id)}
    >
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h4 className="text-sm font-bold text-foreground truncate">
                {result.well_name || result.well_id}
              </h4>
              <Badge variant="info" size="sm" className="font-mono">
                {result.distance_km.toFixed(1)} km
              </Badge>
              {result.field_name && (
                <span className="text-xs text-muted">
                  {result.field_name}
                </span>
              )}
            </div>
            <p className="text-xs text-muted font-mono">
              ID: {result.well_id} {result.basin ? `• ${result.basin}` : ''} {result.total_depth_m ? `• ${result.total_depth_m.toLocaleString()}m TD` : ''}
            </p>
          </div>

          {/* Composite Score Pill */}
          <div className={cn('flex flex-col items-center px-3 py-1.5 rounded-xl border text-center font-mono', getScoreColor(result.composite_score))}>
            <span className="text-base font-bold leading-tight">{percentage}%</span>
            <span className="text-[9px] uppercase font-semibold tracking-wider opacity-80">Match</span>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-3 mb-2">
          <div className="h-2 w-full bg-surface-secondary rounded-full overflow-hidden border border-border/40">
            <div
              className={cn('h-full transition-all duration-500 rounded-full', getBarColor(result.composite_score))}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>

        {/* Pillar Mini-Tags Summary */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3 pt-3 border-t border-border">
          {result.pillars.map((p) => (
            <div key={p.pillar} className="flex flex-col items-center text-center p-1.5 rounded-lg bg-surface-secondary border border-border">
              <div className="flex items-center gap-1 mb-0.5">
                {PILLAR_ICONS[p.pillar]}
                <span className="text-[10px] text-muted capitalize truncate">{p.pillar}</span>
              </div>
              <span className="text-xs font-bold font-mono text-foreground">
                {Math.round(p.score * 100)}%
              </span>
            </div>
          ))}
        </div>

        {/* Expand Details Toggle */}
        <div className="mt-3 pt-2 flex items-center justify-between text-xs text-muted">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="flex items-center gap-1 font-semibold text-primary hover:underline transition-colors"
          >
            <span>{expanded ? 'Hide pillar metrics' : 'Inspect 6-pillar metrics'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <span className="text-[11px] text-muted font-mono">6 Multi-Pillar Model</span>
        </div>

        {/* Expanded Breakdown Table */}
        {expanded && (
          <div className="mt-3 pt-3 border-t border-border space-y-2">
            {result.pillars.map((p) => {
              const pScorePct = Math.round(p.score * 100);
              return (
                <div key={p.pillar} className="p-2.5 rounded-xl bg-surface-secondary border border-border">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      {PILLAR_ICONS[p.pillar]}
                      <span className="font-semibold">{p.label}</span>
                      <span className="text-[10px] text-muted font-mono">({Math.round(p.weight * 100)}% weight)</span>
                    </div>
                    <span className="font-bold font-mono text-primary">{pScorePct}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-border rounded-full overflow-hidden mb-1">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${pScorePct}%` }}
                    />
                  </div>
                  {p.detail && (
                    <p className="text-[11px] text-muted mt-0.5">{p.detail}</p>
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
