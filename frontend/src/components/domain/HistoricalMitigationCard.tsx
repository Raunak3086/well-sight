'use client';

import React, { useState } from 'react';
import { EvidenceReference } from '@/lib/types';
import { CitationBadge } from './CitationBadge';
import { Badge } from '@/components/ui/Badge';
import { CheckCircle, Clock, MapPin, Layers, Award, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HistoricalMitigationCardProps {
  evidence: EvidenceReference;
  className?: string;
}

export function HistoricalMitigationCard({ evidence, className }: HistoricalMitigationCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const bd = evidence.score_breakdown;

  const scorePct = Math.round((evidence.similarity_score ?? 0.85) * 100);

  return (
    <div className={cn('p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:border-blue-200 transition-all space-y-3', className)}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800 text-sm">{evidence.well_name}</span>
          <Badge variant="info" className="text-[11px] font-mono">
            {evidence.event_type.replace('_', ' ')}
          </Badge>
          {evidence.formation && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
              <Layers className="w-3 h-3 text-blue-500" />
              {evidence.formation}
            </span>
          )}
          {evidence.depth_m && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-mono">
              <MapPin className="w-3 h-3 text-rose-500" />
              {evidence.depth_m.toFixed(0)} m
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-emerald-50 text-emerald-700 font-bold px-2 py-1 rounded text-xs border border-emerald-200">
            <Award className="w-3.5 h-3.5 text-emerald-600" />
            <span>Similarity {scorePct}%</span>
          </div>
        </div>
      </div>

      {/* Action & Outcome */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Documented Remedial Action:</span>
          <p className="text-slate-800 font-medium leading-relaxed">{evidence.historical_action}</p>
        </div>

        <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 space-y-1">
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
            <CheckCircle className="w-3 h-3 text-emerald-600" />
            Historical Outcome / Resolution:
          </span>
          <p className="text-slate-700 leading-relaxed">{evidence.historical_outcome}</p>
        </div>
      </div>

      {/* Citations & Breakdown Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {evidence.citation ? <CitationBadge citation={evidence.citation} /> : <span />}

        {bd && (
          <button
            type="button"
            onClick={() => setShowBreakdown(!showBreakdown)}
            className="text-[11px] text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
          >
            <span>Audit Score Factors</span>
            {showBreakdown ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {/* Expandable Score Breakdown */}
      {showBreakdown && bd && (
        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-[11px] space-y-2 animate-in fade-in-50 duration-150">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Multi-Pillar Relevance Score Decomposition:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Formation (25%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.formation_similarity * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Depth (20%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.depth_similarity * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Well Proximity (15%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.well_similarity * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Hazard Subtype (15%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.hazard_similarity * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Success Outcome (15%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.historical_success * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white p-1.5 rounded border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Confidence (10%)</span>
              <span className="font-mono font-bold text-slate-800">{(bd.evidence_confidence * 100).toFixed(0)}%</span>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 italic">
            *Composite ranking score {scorePct}% is an uncalibrated relevance index, not a mathematical probability of future success.
          </p>
        </div>
      )}
    </div>
  );
}
