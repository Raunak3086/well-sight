'use client';

import React from 'react';
import type { ActiveWell } from '@/lib/types';
import { Crosshair, MapPin, Database } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

export interface ActiveWellSelectorProps {
  wells: ActiveWell[];
  selectedWellId: string | null;
  onSelect: (well: ActiveWell | null) => void;
  isLoading?: boolean;
  className?: string;
}

export function ActiveWellSelector({
  wells,
  selectedWellId,
  onSelect,
  isLoading = false,
  className,
}: ActiveWellSelectorProps) {
  const selectedWell = wells.find((w) => w.well_id === selectedWellId) || null;

  return (
    <div className={cn('p-4 rounded-xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-md shadow-lg', className)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
            <Crosshair className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white tracking-wide">Active Reference Well</h3>
            <p className="text-xs text-slate-400">Select an existing well to seed location parameters and calculate multi-dimensional offset similarity</p>
          </div>
        </div>
        {selectedWell && (
          <Badge variant="success" className="self-start sm:self-auto text-xs px-2 py-0.5">
            Active: {selectedWell.name || selectedWell.well_id}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2">
          <select
            value={selectedWellId || ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onSelect(null);
              } else {
                const found = wells.find((w) => w.well_id === val);
                onSelect(found || null);
              }
            }}
            disabled={isLoading}
            className="w-full px-3 py-2 bg-slate-800/90 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all cursor-pointer"
          >
            <option value="">-- Or enter custom coordinates below --</option>
            {wells.map((well) => (
              <option key={well.well_id} value={well.well_id}>
                {well.name || well.well_id} {well.basin ? `[${well.basin}]` : ''} {well.field ? `— ${well.field}` : ''} ({well.lat.toFixed(4)}, {well.lon.toFixed(4)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-300">
          {selectedWell ? (
            <div className="flex items-center gap-4 flex-wrap">
              <span className="flex items-center gap-1 text-slate-400">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {selectedWell.lat.toFixed(4)}°N, {selectedWell.lon.toFixed(4)}°E
              </span>
              {selectedWell.total_depth_m && (
                <span className="flex items-center gap-1 text-slate-400">
                  <Database className="w-3.5 h-3.5 text-blue-400" />
                  TD: {selectedWell.total_depth_m}m
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-500 italic">No reference well selected</span>
          )}
        </div>
      </div>
    </div>
  );
}
