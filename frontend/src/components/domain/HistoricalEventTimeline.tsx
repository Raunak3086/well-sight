'use client';

import React, { useState } from 'react';
import { EvidenceItem } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { CitationBadge } from './CitationBadge';
import { ArrowDown, AlertOctagon, ShieldCheck, Layers, Calendar, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HistoricalEventTimelineProps {
  events: EvidenceItem[];
  className?: string;
  activeDepth?: number;
}

export function HistoricalEventTimeline({ events, className, activeDepth }: HistoricalEventTimelineProps) {
  const [sortBy, setSortBy] = useState<'depth' | 'score'>('depth');

  if (!events || events.length === 0) {
    return (
      <div className={cn('bg-white border border-slate-200 rounded-xl p-6 text-center text-slate-500 text-sm', className)}>
        No historical events recorded matching the current criteria.
      </div>
    );
  }

  // Filter items with valid depths and sort
  const sortedEvents = [...events].sort((a, b) => {
    if (sortBy === 'depth') {
      const depthA = a.depth_m ?? 0;
      const depthB = b.depth_m ?? 0;
      return depthA - depthB;
    }
    return (b.rerank_score ?? 0) - (a.rerank_score ?? 0);
  });

  const getEventTypeBadgeVariant = (type: string): 'critical' | 'high' | 'medium' | 'info' => {
    switch (type.toLowerCase()) {
      case 'kick':
        return 'critical';
      case 'loss_circulation':
      case 'stuck_pipe':
        return 'high';
      default:
        return 'info';
    }
  };

  return (
    <div className={cn('bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4', className)}>
      {/* Timeline Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-1.5">
            <AlertOctagon className="w-4 h-4 text-blue-600" />
            Historical Event Stratigraphic Timeline
          </h3>
          <p className="text-xs text-slate-500">
            Chronological and depth-indexed incident records across offset wells
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Order by:</span>
          <button
            type="button"
            onClick={() => setSortBy('depth')}
            className={cn(
              'px-2.5 py-1 rounded text-xs font-medium transition-colors',
              sortBy === 'depth' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            Depth (Top → Bottom)
          </button>
          <button
            type="button"
            onClick={() => setSortBy('score')}
            className={cn(
              'px-2.5 py-1 rounded text-xs font-medium transition-colors',
              sortBy === 'score' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            Relevance Score
          </button>
        </div>
      </div>

      {/* Timeline List */}
      <div className="relative pl-6 border-l-2 border-slate-200 space-y-6 pt-1">
        {sortedEvents.map((ev, idx) => {
          const isActive = activeDepth !== undefined && ev.depth_m !== undefined && Math.abs(ev.depth_m - activeDepth) <= 50;

          return (
            <div key={ev.evidence_id || idx} className="relative group">
              {/* Timeline Bullet Node */}
              <div
                className={cn(
                  'absolute -left-[31px] top-1 w-4 h-4 rounded-full border-2 bg-white flex items-center justify-center transition-all',
                  isActive
                    ? 'border-red-600 bg-red-100 scale-125'
                    : 'border-blue-600 group-hover:scale-110'
                )}
              >
                <div className={cn('w-1.5 h-1.5 rounded-full', isActive ? 'bg-red-600' : 'bg-blue-600')} />
              </div>

              {/* Event Content Box */}
              <div
                className={cn(
                  'rounded-lg border p-3.5 space-y-2 transition-all',
                  isActive
                    ? 'border-red-300 bg-red-50/30 shadow-sm'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 hover:shadow-sm'
                )}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-xs font-mono">
                      {ev.depth_m !== undefined ? `${ev.depth_m} m` : 'Depth N/A'}
                    </span>
                    <Badge variant={getEventTypeBadgeVariant(ev.event_type)} className="capitalize text-[11px]">
                      {ev.event_type.replace('_', ' ')}
                    </Badge>
                    <span className="text-xs font-medium text-slate-700">{ev.well_name}</span>
                    {ev.formation && (
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Layers className="w-3 h-3 text-slate-400" />
                        {ev.formation}
                      </span>
                    )}
                  </div>

                  <CitationBadge citation={ev.citation} />
                </div>

                {/* Description Excerpt */}
                <p className="text-xs text-slate-700 leading-relaxed">
                  {ev.event_summary}
                </p>

                {/* Action snippet */}
                {ev.remedial_action && (
                  <div className="text-[11px] text-emerald-800 bg-emerald-50/70 rounded px-2.5 py-1.5 border border-emerald-200/60">
                    <span className="font-semibold mr-1">Remedial Action:</span>
                    {ev.remedial_action}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
