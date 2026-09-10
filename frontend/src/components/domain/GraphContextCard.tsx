'use client';

import React from 'react';
import { GraphContext } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { Network, Layers, Compass, CheckCircle2, ShieldAlert, GitFork } from 'lucide-react';
import { cn } from '@/lib/utils';

interface GraphContextCardProps {
  graphContext?: GraphContext;
  className?: string;
}

export function GraphContextCard({ graphContext, className }: GraphContextCardProps) {
  if (!graphContext) {
    return null;
  }

  const { formation, remedial_actions = [], lessons_learned = [], offset_wells = [], co_occurring_hazards = [] } = graphContext;

  return (
    <div className={cn('bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600">
            <Network className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">
              Neo4j Graph Expansion Context
            </h3>
            <p className="text-xs text-slate-500">
              Bounded topological neighborhood (Formations, Offset Wells, Remedial Actions)
            </p>
          </div>
        </div>
        <Badge variant="info" className="text-[10px] uppercase font-mono">
          Depth: 2 Hops
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Geological Formation Node */}
        {formation && (
          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Target Formation Node
            </div>
            <div className="flex items-center justify-between text-xs bg-white p-2 rounded border border-slate-200">
              <span className="font-semibold text-slate-800">{formation.name}</span>
              <Badge variant="low" className="text-[10px]">
                {formation.lithology || 'Formation Rock'}
              </Badge>
            </div>
          </div>
        )}

        {/* 2. Connected Offset Wells */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Compass className="w-3.5 h-3.5 text-indigo-600" />
            Connected Offset Wells ([:OFFSET_OF])
          </div>
          {offset_wells.length > 0 ? (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {offset_wells.map((ow, idx) => (
                <div key={ow.well_id || idx} className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border border-slate-200">
                  <span className="font-medium text-slate-800">{ow.well_name}</span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {ow.distance_km ? `${ow.distance_km} km` : 'Near'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No direct offset wells linked within 10 km.</p>
          )}
        </div>

        {/* 3. Co-occurring Hazards in Same Formation */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <GitFork className="w-3.5 h-3.5 text-amber-600" />
            Co-occurring Hazards in Formation
          </div>
          {co_occurring_hazards.length > 0 ? (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {co_occurring_hazards.map((coh, idx) => (
                <div key={idx} className="text-xs bg-white p-2 rounded border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 capitalize">{coh.event_type.replace('_', ' ')}</span>
                    <span className="text-[11px] font-mono text-slate-500">{coh.depth_m} m</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">Well: {coh.well_id}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No co-occurring hazard events in this formation.</p>
          )}
        </div>

        {/* 4. Graph Remedial Actions & Lessons */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Graph Remedial Actions ([:HAS_REMEDIATION])
          </div>
          {remedial_actions.length > 0 ? (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {remedial_actions.map((act, idx) => (
                <div key={idx} className="text-[11px] bg-emerald-50/70 border border-emerald-200/60 text-emerald-900 p-2 rounded">
                  {act}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No specific graph actions linked.</p>
          )}
        </div>
      </div>
    </div>
  );
}
