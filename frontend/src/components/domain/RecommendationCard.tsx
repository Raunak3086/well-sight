'use client';

import React, { useState } from 'react';
import { RecommendationItem } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { HistoricalMitigationCard } from './HistoricalMitigationCard';
import {
  Wrench,
  BookOpen,
  Cpu,
  AlertTriangle,
  Layers,
  MapPin,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Award,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface RecommendationCardProps {
  item: RecommendationItem;
  className?: string;
}

export function RecommendationCard({ item, className }: RecommendationCardProps) {
  const [showEvidence, setShowEvidence] = useState(false);

  const isRule = item.provenance === 'ENGINEERING_SOP' || item.source_type === 'ENGINEERING_RULE';
  const isHistorical = item.provenance === 'HISTORICAL_DDR_EVIDENCE' || item.source_type === 'HISTORICAL_DDR';
  const isML = item.provenance === 'ML_PREDICTIVE_GUIDANCE' || item.source_type === 'ML_MODEL';

  const priorityStyles = {
    critical: 'border-red-400 bg-red-50/30 hover:border-red-500',
    high: 'border-amber-300 bg-amber-50/20 hover:border-amber-400',
    medium: 'border-blue-200 bg-blue-50/20 hover:border-blue-300',
    advisory: 'border-slate-200 bg-slate-50/30 hover:border-slate-300',
  };

  const priorityBadges = {
    critical: 'bg-red-600 text-white',
    high: 'bg-amber-600 text-white',
    medium: 'bg-blue-600 text-white',
    advisory: 'bg-slate-600 text-white',
  };

  return (
    <div
      className={cn(
        'p-4 rounded-xl border transition-all shadow-sm space-y-3',
        priorityStyles[item.priority] || priorityStyles.advisory,
        className
      )}
    >
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider',
              priorityBadges[item.priority]
            )}
          >
            {item.priority}
          </span>

          {isHistorical && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded border border-purple-200">
              <BookOpen className="w-3 h-3 text-purple-600" />
              [HISTORICAL DDR EVIDENCE]
            </span>
          )}

          {isRule && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 bg-cyan-100 px-2 py-0.5 rounded border border-cyan-200">
              <ShieldCheck className="w-3 h-3 text-cyan-600" />
              [ENGINEERING SOP]
            </span>
          )}

          {isML && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
              <Cpu className="w-3 h-3 text-emerald-600" />
              [ML PREDICTIVE GUIDANCE]
            </span>
          )}

          {item.formation && (
            <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" />
              {item.formation}
            </span>
          )}

          {item.applicable_depth_from_m !== undefined && item.applicable_depth_to_m !== undefined && (
            <span className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400" />
              {item.applicable_depth_from_m.toFixed(0)}–{item.applicable_depth_to_m.toFixed(0)} m
            </span>
          )}
        </div>

        {item.ranking_score > 0 && (
          <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
            <Award className="w-3.5 h-3.5 text-blue-600" />
            <span>Score {Math.round(item.ranking_score * 100)}%</span>
          </div>
        )}
      </div>

      {/* Main Action Directive */}
      <div className="space-y-1">
        {item.title && item.title !== item.action && (
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide pl-6">
            {item.title}
          </p>
        )}
        <h4 className="font-bold text-slate-900 text-sm leading-snug flex items-center gap-2">
          <Wrench className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{item.action || item.recommendation}</span>
        </h4>
        <p className="text-xs text-slate-600 leading-relaxed pl-6">{item.rationale}</p>
        {item.source_reference && (
          <p className="text-[11px] text-slate-500 font-mono pl-6 flex items-center gap-1">
            <span className="font-semibold text-slate-700">Source:</span> {item.source_reference}
          </p>
        )}
      </div>

      {/* Confidence Basis Bullets */}
      {item.confidence_basis && item.confidence_basis.length > 0 && (
        <div className="pl-6 pt-1 bg-slate-50/60 p-2.5 rounded-lg border border-slate-100">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
            Engineering Confidence Basis
          </p>
          <ul className="space-y-0.5 text-xs text-slate-700 list-disc list-inside">
            {item.confidence_basis.map((basis, idx) => (
              <li key={idx} className="leading-relaxed">{basis}</li>
            ))}
          </ul>
        </div>
      )}


      {/* Operational Approvals & Warnings */}
      {(item.requires_well_control_approval || item.requires_superintendent_escalation || item.warnings.length > 0) && (
        <div className="space-y-1.5 pt-1 pl-6">
          {item.requires_well_control_approval && (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-red-800 bg-red-100/90 px-2.5 py-1 rounded border border-red-300">
              <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
              Certified Well Control Approval Required Before Resuming Operations
            </div>
          )}
          {item.requires_superintendent_escalation && (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-800 bg-amber-100/90 px-2.5 py-1 rounded border border-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              Escalation to Drilling Superintendent & Mud Engineer Required
            </div>
          )}
          {item.warnings.map((w, idx) => (
            <p key={idx} className="text-[11px] text-amber-700 italic flex items-center gap-1">
              <span>⚠️</span>
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {/* Supporting Offset Wells Badges */}
      {item.supporting_wells && item.supporting_wells.length > 0 && (
        <div className="pl-6 pt-1 flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Offset Wells:</span>
          {item.supporting_wells.map((w, idx) => (
            <span key={idx} className="text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
              {w}
            </span>
          ))}
        </div>
      )}

      {/* Supporting Evidence Drilldown */}
      {item.evidence && item.evidence.length > 0 && (
        <div className="pt-2 border-t border-slate-100 pl-6">
          <button
            type="button"
            onClick={() => setShowEvidence(!showEvidence)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 transition-colors"
          >
            <span>
              {showEvidence ? 'Hide Supporting Offset Cases' : `View ${item.evidence.length} Supporting Historical Case(s)`}
            </span>
            {showEvidence ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showEvidence && (
            <div className="mt-2 space-y-2 animate-in fade-in-50 duration-150">
              {item.evidence.map((ev, i) => (
                <HistoricalMitigationCard key={i} evidence={ev} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
