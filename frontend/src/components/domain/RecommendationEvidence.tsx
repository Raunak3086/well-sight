'use client';

import React from 'react';
import { EvidenceReference } from '@/lib/types';
import { HistoricalMitigationCard } from './HistoricalMitigationCard';
import { History, ShieldAlert } from 'lucide-react';

interface RecommendationEvidenceProps {
  evidence: EvidenceReference[];
  className?: string;
}

export function RecommendationEvidence({ evidence, className }: RecommendationEvidenceProps) {
  if (!evidence || evidence.length === 0) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-slate-500 text-xs">
        <ShieldAlert className="w-6 h-6 mx-auto mb-2 text-slate-400" />
        <p className="font-semibold">No supporting historical cases found in active formation / depth corridor.</p>
        <p className="text-[11px] text-slate-400 mt-1">Consult deterministic engineering rules and standard operating procedures.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
        <span className="flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-blue-600" />
          Empirical Offset Well Evidence ({evidence.length} {evidence.length === 1 ? 'case' : 'cases'})
        </span>
        <span className="text-[11px] text-slate-400">Ranked by Stratigraphic & Spatial Proximity</span>
      </div>

      <div className="space-y-3">
        {evidence.map((ev, idx) => (
          <HistoricalMitigationCard key={`${ev.well_id}-${ev.event_type}-${idx}`} evidence={ev} />
        ))}
      </div>
    </div>
  );
}
