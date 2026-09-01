import React from 'react';

export function MapLegend() {
  return (
    <div className="absolute bottom-4 right-4 z-[400] bg-white/90 backdrop-blur-sm border border-default p-2 rounded-lg shadow-sm flex flex-col md:flex-row gap-3 text-xs text-heading font-medium">
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full bg-primary ring-2 ring-primary/30" />
        <span>Current Well</span>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full bg-success ring-1 ring-white" />
        <span>Low Risk</span>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full bg-warning ring-1 ring-white" />
        <span>Some Events</span>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full bg-danger ring-1 ring-white" />
        <span>High Risk</span>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full border border-dashed border-primary bg-primary/10" />
        <span>Analysis Radius</span>
      </div>
    </div>
  );
}
