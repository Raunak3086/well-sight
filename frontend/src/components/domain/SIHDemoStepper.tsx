'use client';

import React, { useState, useEffect } from 'react';
import {
  Play,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  ShieldAlert,
  CheckCircle2,
  Layers,
  MapPin,
  FileText,
  Clock,
  Sparkles,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DemoState, RecommendationItem } from '@/lib/types';
import { getDemoState, stepDemo, resetDemo, executeDemoAction } from '@/lib/api';
import { RecommendationCard } from './RecommendationCard';
import { cn } from '@/lib/utils';

const STEP_TITLES = [
  '0. Standby',
  '1. Well Selected',
  '2. 6-Pillar Sim',
  '3. Replay @ 5x',
  '4. Upcoming Corridor',
  '5. Active Corridor',
  '6. SHAP Risk',
  '7. DDR Evidence',
  '8. Multi-Tier Guidance',
  '9. SOP Acknowledged',
  '10. Complete',
];

export function SIHDemoStepper() {
  const [demoState, setDemoState] = useState<DemoState | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);

  // Load initial demo state
  useEffect(() => {
    getDemoState()
      .then(setDemoState)
      .catch((e) => console.warn('Could not load initial demo state:', e));
  }, []);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay) return;
    const interval = setInterval(() => {
      setDemoState((current) => {
        if (!current || current.current_step >= 10) {
          setAutoPlay(false);
          return current;
        }
        stepDemo(current.current_step + 1)
          .then(setDemoState)
          .catch((e) => console.error(e));
        return current;
      });
    }, 4000);
    return () => clearInterval(interval);
  }, [autoPlay]);

  const handleStep = async (targetStep?: number) => {
    setLoading(true);
    try {
      const updated = await stepDemo(targetStep);
      setDemoState(updated);
    } catch (err) {
      console.error('Failed to step demo:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    setAutoPlay(false);
    try {
      const reset = await resetDemo();
      setDemoState(reset);
    } catch (err) {
      console.error('Failed to reset demo:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledgeAction = async () => {
    setLoading(true);
    try {
      const updated = await executeDemoAction(
        'REC-HIST-001',
        'Space out and hard shut-in annular ram per API RP 59 / OIL-ASSAM-0004 SOP. Kill mud weighting prepared.',
        'Rig Superintendent (OIL)'
      );
      setDemoState(updated);
    } catch (err) {
      console.error('Failed to acknowledge demo action:', err);
    } finally {
      setLoading(false);
    }
  };

  const step = demoState?.current_step ?? 0;
  const payload = demoState?.payload ?? {};

  return (
    <Card className="border-blue-200 bg-linear-to-r from-slate-900 via-slate-800 to-blue-950 text-white shadow-xl overflow-hidden mb-6">
      {/* Top Banner & Jury Context */}
      <div className="px-6 py-4 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-blue-600/90 text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              SIH 2026 Jury Presentation
            </span>
            <span className="text-xs text-blue-300 font-mono font-medium">
              PS 26121: eRTMAC-NWIS (Oil India Limited)
            </span>
          </div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Deterministic End-to-End Operational Presentation Stepper
          </h3>
        </div>

        {/* Regulatory & Safety Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-purple-200 bg-purple-900/60 border border-purple-500/40 px-2.5 py-1 rounded">
            [SYNTHETIC DEMO DATA]
          </span>
          <span className="text-[11px] font-bold text-cyan-200 bg-cyan-900/60 border border-cyan-500/40 px-2.5 py-1 rounded">
            [HISTORICAL VOLVE REPLAY]
          </span>
          <span className="text-[11px] font-bold text-red-200 bg-red-900/60 border border-red-500/40 px-2.5 py-1 rounded">
            [DECISION SUPPORT ONLY]
          </span>
          <span className="text-[11px] font-bold text-amber-200 bg-amber-900/60 border border-amber-500/40 px-2.5 py-1 rounded flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Autonomous Control: Prohibited
          </span>
        </div>
      </div>

      <CardBody className="p-6 space-y-6">
        {/* Stepper Navigation Buttons */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {STEP_TITLES.map((title, idx) => {
            const isActive = step === idx;
            const isPassed = step > idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleStep(idx)}
                className={cn(
                  'px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border shrink-0',
                  isActive
                    ? 'bg-blue-600 text-white border-blue-400 shadow-md ring-2 ring-blue-400/50'
                    : isPassed
                    ? 'bg-slate-800/80 text-blue-200 border-slate-700 hover:bg-slate-700'
                    : 'bg-slate-900/50 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                )}
              >
                {isPassed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <span className="w-4 h-4 rounded-full bg-slate-700/60 text-[10px] flex items-center justify-center font-bold">
                    {idx}
                  </span>
                )}
                <span>{title}</span>
              </button>
            );
          })}
        </div>

        {/* Current State Detail Box */}
        <div className="bg-slate-900/90 rounded-xl p-5 border border-slate-700/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold">
                Current Stage ({step} of 10): {demoState?.state || 'STANDBY'}
              </span>
              <h4 className="text-base font-bold text-white mt-0.5">
                {demoState?.title || 'System Standby'}
              </h4>
            </div>

            {/* Step Controls */}
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={loading || step <= 0}
                onClick={() => handleStep(step - 1)}
                className="text-xs bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                Previous
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={loading || step >= 10}
                onClick={() => handleStep(step + 1)}
                className="text-xs bg-blue-600 text-white border border-blue-500 hover:bg-blue-500"
              >
                Next Step
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAutoPlay(!autoPlay)}
                className={cn(
                  'text-xs border border-slate-700',
                  autoPlay
                    ? 'bg-amber-600 text-white border-amber-500'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                )}
              >
                <Play className="w-3 h-3 mr-1" />
                {autoPlay ? 'Pause Auto' : 'Auto Play'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={loading}
                onClick={handleReset}
                className="text-xs bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Reset
              </Button>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {demoState?.description}
          </p>

          {/* Subsurface Context Tags */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1 font-mono text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-blue-400" />
              Well: <strong className="text-white">{demoState?.well_id}</strong>
            </span>
            <span className="flex items-center gap-1 font-mono text-slate-300">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              Formation: <strong className="text-white">{demoState?.formation}</strong> ({demoState?.basin})
            </span>
            <span className="flex items-center gap-1 font-mono text-slate-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              Depth: <strong className="text-white">{demoState?.depth_m?.toFixed(0)} m</strong>
            </span>
          </div>

          {/* Dynamic Payload Views */}
          {/* Step 2: Similar Wells Table */}
          {step === 2 && payload.similar_wells && (
            <div className="space-y-2 pt-2">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Top 5 Spatial & Geological Offset Wells
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(payload.similar_wells as any[]).map((sw) => (
                  <div
                    key={sw.rank}
                    className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>#{sw.rank} {sw.candidate_well_id}</span>
                      <span className="text-blue-400 font-mono">{(sw.composite_score * 100).toFixed(1)}%</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{sw.notable_event}</p>
                    <p className="text-[10px] text-slate-500 font-mono">Distance: {sw.distance_km} km</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 6: SHAP Risk Breakdown */}
          {step === 6 && payload.shap_explanation && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  SHAP Explainability: Key Risk Drivers for Kick / Influx
                </h5>
                <span className="text-xs font-mono font-bold text-red-400 bg-red-950/80 px-2 py-0.5 rounded border border-red-800">
                  Composite Risk: {payload.composite_risk_score} (CRITICAL)
                </span>
              </div>
              <div className="space-y-1.5">
                {(payload.shap_explanation.features as any[]).map((feat, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs p-2 rounded bg-slate-800/60 border border-slate-700/60"
                  >
                    <span className="text-slate-300 font-medium">{feat.feature}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-400 font-mono">{feat.value}</span>
                      <span className="font-mono font-bold text-red-400 bg-red-900/30 px-1.5 py-0.5 rounded">
                        {feat.attribution}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 7: Historical DDR Evidence Excerpt */}
          {step === 7 && payload.source_well_id && (
            <div className="p-4 rounded-lg bg-purple-950/30 border border-purple-800/60 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-purple-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-purple-400" />
                  Exact DDR Report Citation: {payload.source_document} (Page {payload.page_number})
                </span>
                <span className="text-purple-300 font-mono">
                  Offset Well: {payload.source_well_id} @ {payload.event_depth_m}m
                </span>
              </div>
              <p className="text-purple-100 italic bg-purple-900/40 p-3 rounded border border-purple-700/40 leading-relaxed font-serif">
                &ldquo;{payload.exact_excerpt}&rdquo;
              </p>
              <p className="text-slate-300">
                <strong className="text-purple-300">Historical Remedial Action:</strong> {payload.historical_action}
              </p>
            </div>
          )}

          {/* Step 8: Multi-Tier Grounded Recommendations Cards */}
          {step === 8 && payload.recommendations && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-blue-400" />
                  Multi-Tier Evidence-Backed Operational Guidance
                </h5>
                <Button
                  size="sm"
                  onClick={handleAcknowledgeAction}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  Simulate Engineer Acknowledge Action (SOP API RP 59)
                </Button>
              </div>
              <div className="space-y-3">
                {(payload.recommendations as RecommendationItem[]).map((rec, idx) => (
                  <div key={idx} className="bg-white text-slate-900 rounded-xl overflow-hidden">
                    <RecommendationCard item={rec} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 9: Action Acknowledged & Audit Trail */}
          {step === 9 && (
            <div className="p-4 rounded-lg bg-emerald-950/40 border border-emerald-700/60 space-y-2 text-xs">
              <div className="flex items-center justify-between text-emerald-300 font-bold">
                <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Decision-Support Action Verified & Acknowledged
                </span>
                <span className="font-mono">{payload.acknowledged_by}</span>
              </div>
              <p className="text-slate-200">
                <strong className="text-emerald-300">Superintendent Notes:</strong> {payload.notes || payload.operator_notes}
              </p>
              <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400 font-mono border-t border-emerald-900/60">
                <span>Rig Status: {payload.rig_status || 'SHUT_IN_SECURE'}</span>
                <span>{payload.safety_audit_trail || 'Logged to append-only audit log'}</span>
              </div>
            </div>
          )}

          {/* Step 10: Complete Summary */}
          {step === 10 && (
            <div className="p-4 rounded-lg bg-blue-950/40 border border-blue-700/60 space-y-2 text-xs text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <h5 className="text-sm font-bold text-white">
                SIH 2026 Presentation Demonstration Complete
              </h5>
              <p className="text-slate-300 max-w-xl mx-auto">
                Successfully walked through active well selection, 6-pillar similarity, Volve historical telemetry replay,
                ahead-of-bit corridor lookahead, SHAP explainability, empirical DDR retrieval, and multi-tier grounded recommendations.
              </p>
              <p className="text-[11px] font-mono text-emerald-400">
                Zero Autonomous Actuation • 100% Certified Human-in-the-Loop Compliance
              </p>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
