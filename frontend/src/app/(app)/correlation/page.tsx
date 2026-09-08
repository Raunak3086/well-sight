'use client';

import React, { useState } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getWellCorrelation } from '@/lib/api';
import { CorrelationResponse } from '@/lib/types';
import { cn, lithologyColor, eventIcon } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';

function CorrelationContent() {
  const searchParams = useSearchParams();
  const [lat, setLat] = useState(searchParams.get('lat') || '27.4728');
  const [lon, setLon] = useState(searchParams.get('lon') || '94.912');
  const [radius, setRadius] = useState(searchParams.get('radius') || '15');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CorrelationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLoad = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getWellCorrelation(parseFloat(lat), parseFloat(lon), parseFloat(radius));
      setData(res);
    } catch (err) {
      setError('Failed to load correlation data');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ContentLayout>
      <PageHeader title="Well Correlation" description="Compare formations and events across nearby wells" />
      
      <div className="flex flex-col gap-6">
        <Card>
          <CardBody className="p-5 flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-heading mb-1">Latitude</label>
              <Input type="number" value={lat} onChange={e => setLat(e.target.value)} />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-heading mb-1">Longitude</label>
              <Input type="number" value={lon} onChange={e => setLon(e.target.value)} />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-heading mb-1">Radius (km)</label>
              <Input type="number" value={radius} onChange={e => setRadius(e.target.value)} />
            </div>
            <Button onClick={handleLoad} disabled={loading} className="w-full sm:w-auto">
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Load Wells
            </Button>
          </CardBody>
        </Card>

        {error && <div className="text-red-500 font-medium">{error}</div>}

        {data && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="lg:col-span-3">
              <Card>
                <CardBody className="p-5 overflow-x-auto">
                  <div className="min-w-[600px] flex">
                    {/* Depth Scale */}
                    {(() => {
                      const scaleMax = data.max_depth_m ? Math.ceil(data.max_depth_m / 1000) * 1000 : 5000;
                      const ticks = Array.from({length: (scaleMax / 1000) + 1}, (_, i) => i * 1000);
                      
                      return (
                        <>
                          <div className="w-16 flex flex-col relative shrink-0 border-r border-default-border mr-4">
                             <div className="h-12 flex items-center justify-center font-semibold text-heading text-sm border-b border-default-border mb-4">TVD</div>
                             <div className="h-[600px] relative">
                               {ticks.map(d => (
                                 <div key={d} className="absolute w-full text-right pr-2 text-xs text-muted font-medium" style={{ top: `${(d/scaleMax)*100}%` }}>
                                   {d}m
                                 </div>
                               ))}
                             </div>
                          </div>

                          {/* Wells */}
                          <div className="flex-1 flex gap-4 h-[664px]">
                            {data.wells.map(well => (
                              <div key={well.well_id} className="flex-1 flex flex-col relative min-w-[120px] group/well">
                                <div className="h-12 flex items-center justify-center font-semibold text-heading text-sm border-b border-default-border mb-4 truncate px-2 text-center group-hover/well:text-primary transition-colors cursor-default" title={well.name}>
                                  {well.name}
                                </div>
                                <div className="flex-1 relative bg-slate-50/50 border border-default-border rounded shadow-inner">
                                  {well.formations.map((f, i) => {
                                    const topPct = (f.top_depth_m / scaleMax) * 100;
                                    const hPct = ((f.base_depth_m - f.top_depth_m) / scaleMax) * 100;
                                    return (
                                      <div key={i} className="group absolute w-full border-b border-black/10 flex items-center justify-center cursor-pointer hover:brightness-95 hover:z-40 transition-all"
                                           style={{ top: `${topPct}%`, height: `${hPct}%`, backgroundColor: lithologyColor(f.lithology) }}>
                                        {hPct > 2 && <span className="text-[10px] font-semibold text-black/60 rotate-90 truncate max-w-full px-1 drop-shadow-sm">{f.name}</span>}
                                        
                                        <div className="hidden group-hover:block absolute z-50 left-[105%] top-0 bg-white shadow-xl border border-slate-200 rounded-md p-3 text-xs w-48 text-left text-slate-700 pointer-events-none">
                                           <div className="font-bold text-slate-900 text-sm mb-1">{f.name || 'Unnamed Formation'}</div>
                                           <div className="grid grid-cols-2 gap-1 mb-1">
                                              <span className="text-slate-500">Lithology:</span><span className="font-medium capitalize text-slate-900">{f.lithology}</span>
                                              <span className="text-slate-500">Top:</span><span className="font-medium text-slate-900">{f.top_depth_m}m</span>
                                              <span className="text-slate-500">Base:</span><span className="font-medium text-slate-900">{f.base_depth_m}m</span>
                                           </div>
                                           <div className="mt-1 pt-1 border-t border-slate-100 font-semibold text-primary">
                                              Thickness: {f.base_depth_m - f.top_depth_m}m
                                           </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                  {well.casings?.map((c, i) => {
                                    const topPct = (c.depth_m / scaleMax) * 100;
                                    return (
                                      <div key={`c-${i}`} className="group absolute w-full border-t-[3px] border-slate-700 z-30 cursor-ns-resize" style={{ top: `${topPct}%` }}>
                                         <div className="hidden group-hover:block absolute z-50 left-[105%] -top-4 bg-slate-800 text-white shadow-lg rounded px-2 py-1 text-xs whitespace-nowrap pointer-events-none">
                                            {c.size_in}" Casing Shoe @ {c.depth_m}m
                                         </div>
                                      </div>
                                    );
                                  })}
                                  {well.events?.map((ev, i) => {
                                    const topPct = (ev.depth_m / scaleMax) * 100;
                                    const Icon = eventIcon(ev.type);
                                    return (
                                      <div key={`e-${i}`} className="group absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 bg-white rounded-full p-1.5 shadow-md border-2 border-slate-200 text-red-500 cursor-pointer hover:border-red-400 hover:scale-110 transition-transform" style={{ top: `${topPct}%` }}>
                                        <span className="text-sm">{Icon}</span>
                                        <div className="hidden group-hover:flex flex-col absolute z-50 left-[120%] top-1/2 -translate-y-1/2 bg-white shadow-2xl border border-slate-200 rounded-lg p-3 text-xs w-56 text-left pointer-events-none">
                                           <div className="font-bold text-slate-900 uppercase mb-2 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                                             <span className="text-red-500">{Icon}</span> 
                                             {ev.type.replace(/_/g, ' ')}
                                           </div>
                                           {ev.description && <div className="mb-2 text-slate-600 italic">"{ev.description}"</div>}
                                           <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 bg-slate-50 p-2 rounded">
                                             <span className="text-slate-500">Depth</span><span className="font-semibold text-slate-900">{ev.depth_m}m</span>
                                             <span className="text-slate-500">NPT Loss</span><span className="font-semibold text-red-600">{ev.npt_hours} hrs</span>
                                             <span className="text-slate-500">Mud Wt.</span><span className="font-semibold text-slate-900">{ev.mud_weight_ppg} ppg</span>
                                           </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </CardBody>
              </Card>
            </div>
            
            <div className="lg:col-span-1">
              <Card>
                <CardBody className="p-5">
                  <h3 className="font-semibold text-heading mb-4">Legend</h3>
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-medium text-muted mb-2">Lithologies</h4>
                      <div className="flex flex-col gap-2">
                        {['Sandstone', 'Shale', 'Limestone', 'Chalk'].map(lith => (
                          <div key={lith} className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded-sm border border-default-border" style={{ backgroundColor: lithologyColor(lith) }} />
                            <span className="text-sm text-heading">{lith}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-muted mb-2">Events & Features</h4>
                      <div className="flex flex-col gap-2">
                         <div className="flex items-center gap-2">
                           <div className="w-4 h-4 flex items-center justify-center bg-white rounded-full border border-default-border shadow-sm text-amber-500">
                             {(() => { const I = eventIcon('Losses'); return I ? <span className="text-[10px]">{I}</span> : null; })()}
                           </div>
                           <span className="text-sm text-heading">Event Indicator</span>
                         </div>
                         <div className="flex items-center gap-2">
                           <div className="w-4 h-[3px] bg-slate-400" />
                           <span className="text-sm text-heading">Casing Shoe</span>
                         </div>
                      </div>
                    </div>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        )}
      </div>
    </ContentLayout>
  );
}

export default function CorrelationPage() {
  return (
    <React.Suspense fallback={null}>
      <CorrelationContent />
    </React.Suspense>
  );
}

