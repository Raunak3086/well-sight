'use client';

import React, { useState, useEffect } from 'react';
import {
  RecommendationRequest,
  RecommendationResponse,
  RecommendationItem,
  EvidenceReference,
} from '@/lib/types';
import { generateRecommendations } from '@/lib/api';
import { SafetyWarningBanner } from './SafetyWarningBanner';
import { RecommendationCard } from './RecommendationCard';
import { RecommendationEvidence } from './RecommendationEvidence';
import { Badge } from '@/components/ui/Badge';
import {
  ShieldAlert,
  Wrench,
  BookOpen,
  Sparkles,
  Layers,
  MapPin,
  Flame,
  Droplet,
  Compass,
  FileCheck2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface RecommendationPanelProps {
  initialWellId?: string;
  initialDepthM?: number;
  initialFormation?: string;
  initialHazardType?: string;
  initialSeverity?: string;
  className?: string;
}

export function RecommendationPanel({
  initialWellId = 'OIL-ASSAM-0012',
  initialDepthM = 3120,
  initialFormation = 'Sylhet Limestone',
  initialHazardType = 'loss_circulation',
  initialSeverity = 'severe',
  className,
}: RecommendationPanelProps) {
  const [wellId, setWellId] = useState(initialWellId);
  const [depthM, setDepthM] = useState(initialDepthM);
  const [formation, setFormation] = useState(initialFormation);
  const [hazardType, setHazardType] = useState(initialHazardType);
  const [severity, setSeverity] = useState(initialSeverity);
  const [includeLLM, setIncludeLLM] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'historical' | 'rules'>('all');

  const hazardOptions = [
    { id: 'loss_circulation', label: 'Lost Circulation', icon: Droplet },
    { id: 'kick', label: 'Kick / Influx', icon: Flame },
    { id: 'stuck_pipe', label: 'Stuck Pipe', icon: Wrench },
    { id: 'wellbore_instability', label: 'Wellbore Instability', icon: Layers },
    { id: 'cement_failure', label: 'Cement / Casing Shoe', icon: FileCheck2 },
  ];

  const handleFetchRecommendations = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload: RecommendationRequest = {
        active_well_id: wellId,
        current_depth_m: Number(depthM),
        formation: formation || undefined,
        hazard_type: hazardType,
        severity: severity,
        hazard_probability: severity === 'total' || severity === 'severe' ? 0.85 : 0.60,
        include_llm_advisory: includeLLM,
        top_k: 5,
      };
      const res = await generateRecommendations(payload);
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to generate recommendations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleFetchRecommendations();
  }, [hazardType, severity]);

  const tierColors = {
    HIGH: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    MEDIUM: 'bg-blue-100 text-blue-800 border-blue-300',
    LOW: 'bg-amber-100 text-amber-800 border-amber-300',
    INSUFFICIENT: 'bg-rose-100 text-rose-800 border-rose-300',
  };

  const filteredRecommendations = result?.recommendations.filter((item) => {
    if (activeSubTab === 'historical') return item.source_type === 'HISTORICAL_DDR';
    if (activeSubTab === 'rules') return item.source_type === 'ENGINEERING_RULE';
    return true;
  }) || [];

  return (
    <div className={cn('space-y-6', className)}>
      {/* Interactive Control Header */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-blue-600" />
              <span>Evidence-Grounded Mitigation & Advisory Engine</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesizes empirical offset well DDR cases with deterministic API RP 59 / IADC engineering rules.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
              <input
                type="checkbox"
                checked={includeLLM}
                onChange={(e) => setIncludeLLM(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="font-medium">Grounded LLM Advisory</span>
            </label>

            <button
              type="button"
              onClick={handleFetchRecommendations}
              disabled={loading}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              <span>{loading ? 'Evaluating...' : 'Refresh Guidance'}</span>
            </button>
          </div>
        </div>

        {/* Hazard Selector Chips */}
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
            Select Active Hazard Type:
          </label>
          <div className="flex flex-wrap gap-2">
            {hazardOptions.map((h) => {
              const Icon = h.icon;
              const isActive = hazardType === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHazardType(h.id)}
                  className={cn(
                    'px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all',
                    isActive
                      ? 'bg-blue-50 border-blue-600 text-blue-700 shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-blue-600' : 'text-slate-400')} />
                  <span>{h.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Operational Context Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Active Well ID</label>
            <input
              type="text"
              value={wellId}
              onChange={(e) => setWellId(e.target.value)}
              className="w-full text-xs font-mono px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Current Depth (m)</label>
            <input
              type="number"
              value={depthM}
              onChange={(e) => setDepthM(Number(e.target.value))}
              className="w-full text-xs font-mono px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Formation</label>
            <input
              type="text"
              value={formation}
              onChange={(e) => setFormation(e.target.value)}
              placeholder="e.g. Sylhet Limestone"
              className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Severity Tier</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="minor">Minor / Seepage</option>
              <option value="moderate">Moderate</option>
              <option value="severe">Severe</option>
              <option value="total">Total / Catastrophic</option>
            </select>
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>Error generating recommendations: {error}</span>
        </div>
      )}

      {/* Results View */}
      {result && (
        <div className="space-y-5">
          {/* Safety Warning Escalation Banner */}
          <SafetyWarningBanner safety={result.safety_escalation} />

          {/* Evidence Tier & Summary Ribbon */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Offset Evidence Sufficiency:</span>
              <span
                className={cn(
                  'px-2.5 py-0.5 rounded-full text-xs font-extrabold border',
                  tierColors[result.evidence_tier || 'MEDIUM']
                )}
              >
                {result.evidence_tier || 'MEDIUM'} EVIDENCE TIER
              </span>
              <span className="text-xs text-slate-400 font-mono">
                ({result.historical_evidence.length} empirical cases, {result.engineering_guidance.length} deterministic rules)
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Model: {result.model_version}</span>
              {result.is_demo && <Badge variant="info" className="text-[10px] py-0">Demo Fixtures</Badge>}
            </div>
          </div>

          {/* Warnings List */}
          {result.warnings.length > 0 && (
            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-800 space-y-1">
              {result.warnings.map((w, idx) => (
                <p key={idx} className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Grounded LLM Advisory Callout */}
          {result.llm_advisory && (
            <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-purple-900">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>Grounded Operational Advisory (Synthesized Decision Support):</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed italic bg-white p-3 rounded-lg border border-purple-100">
                "{result.llm_advisory}"
              </p>
              <p className="text-[10px] text-slate-400">
                *Synthesized strictly from cited DDR documents and approved engineering rules. No ungrounded claims.
              </p>
            </div>
          )}

          {/* Sub-Tab Filters */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSubTab('all')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors',
                  activeSubTab === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                All Actions ({result.recommendations.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('historical')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors',
                  activeSubTab === 'historical'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-purple-700 hover:bg-purple-50'
                )}
              >
                <BookOpen className="w-3 h-3" />
                <span>Historical Cases ({result.historical_evidence.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('rules')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors',
                  activeSubTab === 'rules'
                    ? 'bg-cyan-700 text-white shadow-xs'
                    : 'text-cyan-700 hover:bg-cyan-50'
                )}
              >
                <FileCheck2 className="w-3 h-3" />
                <span>Engineering Rules ({result.engineering_guidance.length})</span>
              </button>
            </div>
          </div>

          {/* Recommendations Feed */}
          {filteredRecommendations.length > 0 ? (
            <div className="space-y-3">
              {filteredRecommendations.map((item) => (
                <RecommendationCard key={item.recommendation_id} item={item} />
              ))}
            </div>
          ) : (
            <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-500 text-xs">
              <p className="font-semibold">No recommendations found for active filter.</p>
            </div>
          )}

          {/* Historical Evidence Grid */}
          <div className="pt-4">
            <RecommendationEvidence evidence={result.historical_evidence} />
          </div>
        </div>
      )}
    </div>
  );
}
