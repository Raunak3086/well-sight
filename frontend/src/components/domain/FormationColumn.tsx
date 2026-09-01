'use client';

import React, { useState } from 'react';
import { lithologyColor, cn } from '@/lib/utils';
import { Layers, Info } from 'lucide-react';

export interface FormationLayer {
  name: string;
  lithology: string;
  top_depth_m: number;
  base_depth_m: number;
}

export interface FormationColumnProps {
  /**
   * Array of formation layers with lithology and depth intervals.
   */
  formations: FormationLayer[];
  /**
   * Maximum depth in meters for calculating the vertical percentage scale.
   */
  maxDepth: number;
  /**
   * Height in pixels for the visual column (default: 400).
   */
  height?: number;
  /**
   * Optional custom CSS class name.
   */
  className?: string;
}

const LITHOLOGY_LEGEND = [
  { name: 'Sandstone', color: '#f59e0b' },
  { name: 'Shale / Clay', color: '#6b7280' },
  { name: 'Limestone / Carbonate', color: '#3b82f6' },
  { name: 'Dolomite', color: '#8b5cf6' },
  { name: 'Other / Undefined', color: '#94a3b8' },
];

/**
 * FormationColumn renders a vertical stratigraphy strip chart representing
 * subsurface geological formation layers colored by lithology.
 */
export function FormationColumn({
  formations = [],
  maxDepth,
  height = 400,
  className,
}: FormationColumnProps) {
  const [hoveredFormation, setHoveredFormation] = useState<FormationLayer | null>(null);

  // Compute effective max depth ensuring non-zero positive range
  const computedMaxDepth = formations.length > 0
    ? Math.max(maxDepth, ...formations.map((f) => f.base_depth_m || 0), 1000)
    : (maxDepth > 0 ? maxDepth : 3000);

  // Determine suitable tick interval based on total depth
  const tickInterval = computedMaxDepth <= 2000 ? 500 : 1000;
  const tickCount = Math.ceil(computedMaxDepth / tickInterval);
  const depthTicks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    const depthVal = i * tickInterval;
    if (depthVal <= computedMaxDepth) {
      depthTicks.push(depthVal);
    }
  }

  // Sort formations by top_depth_m
  const sortedFormations = [...formations].sort((a, b) => a.top_depth_m - b.top_depth_m);

  if (sortedFormations.length === 0) {
    return (
      <div className={cn('bg-white border border-default rounded-xl p-8 text-center flex flex-col items-center justify-center', className)}>
        <Layers className="w-8 h-8 text-muted mb-2" />
        <p className="text-sm text-heading font-medium">No Formation Data</p>
        <p className="text-xs text-muted">No stratigraphy layers recorded for this well.</p>
      </div>
    );
  }

  return (
    <div className={cn('bg-white border border-default rounded-xl p-5 shadow-sm space-y-4', className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-primary" />
          <h3 className="text-card-title font-semibold text-heading">Stratigraphy & Formation Column</h3>
        </div>
        <span className="text-xs text-muted bg-surface px-2.5 py-1 rounded-md border border-default">
          Max Depth: {computedMaxDepth.toLocaleString()} m
        </span>
      </div>

      {/* Main Chart Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column with Depth Scale */}
        <div className="lg:col-span-8 flex items-stretch">
          {/* Depth Scale on the Left */}
          <div
            className="w-16 flex-shrink-0 relative border-r border-slate-200 text-right pr-2 select-none"
            style={{ height: `${height}px` }}
          >
            {depthTicks.map((tick) => {
              const topPct = (tick / computedMaxDepth) * 100;
              return (
                <div
                  key={tick}
                  className="absolute right-0 flex items-center gap-1 -translate-y-1/2"
                  style={{ top: `${topPct}%` }}
                >
                  <span className="text-[11px] font-medium text-muted whitespace-nowrap">
                    {tick.toLocaleString()}m
                  </span>
                  <span className="w-2 h-px bg-slate-400" />
                </div>
              );
            })}
          </div>

          {/* Vertical Stratigraphic Column */}
          <div className="flex-1 ml-3 relative">
            <div
              className="relative w-full rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shadow-inner"
              style={{ height: `${height}px` }}
            >
              {/* Reference Grid lines */}
              {depthTicks.map((tick) => {
                const topPct = (tick / computedMaxDepth) * 100;
                return (
                  <div
                    key={`grid-${tick}`}
                    className="absolute w-full border-t border-slate-200/80 pointer-events-none z-10"
                    style={{ top: `${topPct}%` }}
                  />
                );
              })}

              {/* Formation Layers */}
              {sortedFormations.map((formation, idx) => {
                const topPct = Math.max(0, (formation.top_depth_m / computedMaxDepth) * 100);
                const rawHeightPct = ((formation.base_depth_m - formation.top_depth_m) / computedMaxDepth) * 100;
                const heightPct = Math.max(0.5, rawHeightPct);
                const bgColor = lithologyColor(formation.lithology);
                const isHovered = hoveredFormation?.name === formation.name && hoveredFormation?.top_depth_m === formation.top_depth_m;

                return (
                  <div
                    key={`${formation.name}-${formation.top_depth_m}-${idx}`}
                    onMouseEnter={() => setHoveredFormation(formation)}
                    onMouseLeave={() => setHoveredFormation(null)}
                    className={cn(
                      'absolute w-full border-b border-white/40 transition-all duration-150 cursor-pointer flex items-center justify-between px-3 group overflow-hidden',
                      isHovered ? 'ring-2 ring-primary z-20 brightness-105' : 'hover:brightness-95'
                    )}
                    style={{
                      top: `${topPct}%`,
                      height: `${heightPct}%`,
                      backgroundColor: bgColor,
                    }}
                    title={`${formation.name} (${formation.lithology}): ${formation.top_depth_m}m - ${formation.base_depth_m}m`}
                  >
                    {rawHeightPct > 3 && (
                      <div className="flex items-center justify-between w-full text-xs font-semibold text-slate-900 drop-shadow-sm truncate">
                        <span className="truncate pr-2">{formation.name}</span>
                        <span className="text-[10px] font-normal text-slate-800 shrink-0 bg-white/50 px-1.5 py-0.5 rounded">
                          {formation.top_depth_m}m - {formation.base_depth_m}m
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Info / Inspection Panel */}
        <div className="lg:col-span-4 bg-surface border border-default rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
            <Info className="w-3.5 h-3.5 text-primary" />
            <span>Formation Details</span>
          </div>

          {hoveredFormation ? (
            <div className="space-y-2.5">
              <div>
                <h4 className="text-sm font-bold text-heading">{hoveredFormation.name}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="w-3 h-3 rounded-full border border-slate-300"
                    style={{ backgroundColor: lithologyColor(hoveredFormation.lithology) }}
                  />
                  <span className="text-xs font-medium capitalize text-muted">
                    {hoveredFormation.lithology || 'Undefined'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-default">
                <div>
                  <span className="text-muted block">Top Depth</span>
                  <span className="font-semibold text-heading">{hoveredFormation.top_depth_m.toLocaleString()} m</span>
                </div>
                <div>
                  <span className="text-muted block">Base Depth</span>
                  <span className="font-semibold text-heading">{hoveredFormation.base_depth_m.toLocaleString()} m</span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted block">Gross Thickness</span>
                  <span className="font-semibold text-heading">
                    {(hoveredFormation.base_depth_m - hoveredFormation.top_depth_m).toLocaleString()} m
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-muted py-4 text-center">
              Hover over any formation layer on the chart to inspect depths and lithology details.
            </div>
          )}

          {/* Lithology Legend */}
          <div className="pt-3 border-t border-default space-y-2">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
              Lithology Key
            </span>
            <div className="space-y-1.5">
              {LITHOLOGY_LEGEND.map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-xs text-slate-700">
                  <span
                    className="w-3 h-3 rounded-sm border border-slate-300 shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
