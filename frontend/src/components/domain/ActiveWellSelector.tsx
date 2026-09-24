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
    <div className={cn('p-4 sm:p-5 rounded-2xl border border-border bg-surface shadow-xs transition-colors', className)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-primary/10 border border-primary/20 text-primary">
            <Crosshair className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground tracking-tight">Active Reference Wellbore</h3>
            <p className="text-xs text-muted">Select an existing well to automatically populate coordinates and calculate 6-pillar similarity.</p>
          </div>
        </div>
        {selectedWell && (
          <Badge variant="success" size="sm" className="self-start sm:self-auto font-mono">
            Active: {selectedWell.name || selectedWell.well_id}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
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
            className="w-full px-3.5 py-2.5 bg-surface-secondary border border-border rounded-xl text-xs sm:text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-all cursor-pointer font-medium"
          >
            <option value="">-- Or enter custom coordinates below --</option>
            {wells.map((well) => (
              <option key={well.well_id} value={well.well_id}>
                {well.name || well.well_id} {well.basin ? `[${well.basin}]` : ''} {well.field ? `— ${well.field}` : ''} ({well.lat.toFixed(4)}°N, {well.lon.toFixed(4)}°E)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {selectedWell ? (
            <div className="flex items-center gap-3 flex-wrap font-mono">
              <span className="flex items-center gap-1 text-muted">
                <MapPin className="w-3.5 h-3.5 text-primary" />
                {selectedWell.lat.toFixed(4)}°N, {selectedWell.lon.toFixed(4)}°E
              </span>
              {selectedWell.total_depth_m && (
                <span className="flex items-center gap-1 text-muted">
                  <Database className="w-3.5 h-3.5 text-purple-500" />
                  TD: {selectedWell.total_depth_m.toLocaleString()}m
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted italic">Custom target mode</span>
          )}
        </div>
      </div>
    </div>
  );
}
