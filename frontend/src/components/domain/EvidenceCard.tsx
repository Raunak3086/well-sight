'use client';

import React from 'react';
import { EvidenceItem } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { CitationBadge } from './CitationBadge';
import { AlertTriangle, ShieldAlert, CheckCircle2, Layers, Compass, BarChart2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EvidenceCardProps {
  evidence: EvidenceItem;
  className?: string;
}

export function EvidenceCard({ evidence, className }: EvidenceCardProps) {
  const getEventTypeVariant = (type: string): 'critical' | 'high' | 'medium' | 'info' => {
    switch (type.toLowerCase()) {
      case 'kick':
        return 'critical';
      case 'loss_circulation':
        return 'high';
      case 'stuck_pipe':
        return 'high';
      case 'wellbore_instability':
      case 'high_torque':
        return 'medium';
      default:
        return 'info';
    }
  };

  const getSeverityVariant = (sev: string): 'critical' | 'high' | 'medium' | 'low' => {
    switch (sev.toLowerCase()) {
      case 'severe':
      case 'high':
        return 'high';
      case 'moderate':
      case 'medium':
        return 'medium';
      case 'minor':
      case 'low':
        return 'low';
      default:
        return 'medium';
    }
  };

  const formatParamKey = (k: string) => {
    return k.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  return (
    <div className={cn('bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow transition-shadow space-y-3', className)}>
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800 text-sm">{evidence.well_name}</span>
          <span className="text-xs text-slate-400 font-mono">({evidence.well_id})</span>
          <Badge variant={getEventTypeVariant(evidence.event_type)} className="capitalize font-semibold text-xs">
            {evidence.event_type.replace('_', ' ')}
          </Badge>
          {evidence.depth_m !== undefined && evidence.depth_m !== null && (
            <Badge variant="info" className="text-xs">
              <Compass className="w-3 h-3 mr-1 inline" />
              {evidence.depth_m} m
            </Badge>
          )}
          {evidence.formation && (
            <Badge variant="low" className="text-xs">
              <Layers className="w-3 h-3 mr-1 inline" />
              {evidence.formation}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={getSeverityVariant(evidence.remedial_action ? 'medium' : 'low')} className="text-xs uppercase">
            Confidence: {Math.round(evidence.confidence * 100)}%
          </Badge>
        </div>
      </div>

      {/* Event Summary */}
      <p className="text-xs text-slate-700 leading-relaxed">
        {evidence.event_summary}
      </p>

      {/* Operational Parameters Badges */}
      {evidence.parameters && Object.keys(evidence.parameters).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {Object.entries(evidence.parameters).map(([key, val]) => (
            <span
              key={key}
              className="inline-flex items-center text-[11px] bg-slate-50 border border-slate-200 text-slate-600 px-2 py-0.5 rounded font-mono"
            >
              <span className="text-slate-400 mr-1">{formatParamKey(key)}:</span>
              <span className="font-medium text-slate-800">{String(val)}</span>
            </span>
          ))}
        </div>
      )}

      {/* Remedial Action & Lessons Learned */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
        {evidence.remedial_action && (
          <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-lg p-2.5 text-xs text-emerald-900">
            <div className="font-semibold text-emerald-800 flex items-center gap-1 mb-1 text-[11px] uppercase tracking-wide">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Remedial Action Executed
            </div>
            <p className="text-[11px] leading-relaxed text-emerald-900/90">{evidence.remedial_action}</p>
          </div>
        )}

        {evidence.lessons_learned && (
          <div className="bg-amber-50/60 border border-amber-200/70 rounded-lg p-2.5 text-xs text-amber-900">
            <div className="font-semibold text-amber-800 flex items-center gap-1 mb-1 text-[11px] uppercase tracking-wide">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              Lesson Learned & Best Practice
            </div>
            <p className="text-[11px] leading-relaxed text-amber-900/90">{evidence.lessons_learned}</p>
          </div>
        )}
      </div>

      {/* Footer: Scores & Citation */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <BarChart2 className="w-3.5 h-3.5 text-slate-400" />
          <span>Dense: <strong className="text-slate-700 font-mono">{Math.round(evidence.similarity_score * 100)}%</strong></span>
          <span>•</span>
          <span>BM25: <strong className="text-slate-700 font-mono">{Math.round(evidence.bm25_score * 100)}%</strong></span>
          <span>•</span>
          <span>Rerank: <strong className="text-blue-700 font-mono">{evidence.rerank_score.toFixed(3)}</strong></span>
        </div>

        {evidence.citation && (
          <CitationBadge citation={evidence.citation} />
        )}
      </div>
    </div>
  );
}
