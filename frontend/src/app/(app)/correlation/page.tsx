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

export default function CorrelationPage() {
  const [lat, setLat] = useState('52.3');
  const [lon, setLon] = useState('4.8');
  const [radius, setRadius] = useState('15');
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
                    <div className="w-16 flex flex-col relative shrink-0 border-r border-default-border mr-4">
                       <div className="h-12 flex items-center justify-center font-semibold text-heading text-sm border-b border-default-border mb-4">TVD</div>
                       <div className="h-[500px] relative">
                         {[0, 1000, 2000, 3000, 4000].map(d => (
                           <div key={d} className="absolute w-full text-right pr-2 text-xs text-muted" style={{ top: `${(d/5000)*100}%` }}>
                             {d}m
                           </div>
                         ))}
                       </div>
                    </div>

                    {/* Wells */}
                    <div className="flex-1 flex gap-4 h-[564px]">
                      {data.wells.map(well => (
                        <div key={well.well_id} className="flex-1 flex flex-col relative min-w-[120px]">
                          <div className="h-12 flex items-center justify-center font-semibold text-heading text-sm border-b border-default-border mb-4 truncate px-2 text-center" title={well.name}>
                            {well.name}
                          </div>
                          <div className="flex-1 relative bg-slate-50 border border-default-border rounded-sm">
                            {well.formations.map((f, i) => {
                              const topPct = (f.top_depth_m / 5000) * 100;
                              const hPct = ((f.base_depth_m - f.top_depth_m) / 5000) * 100;
                              return (
                                <div key={i} className="absolute w-full border-b border-default-border flex items-center justify-center overflow-hidden transition-colors"
                                     style={{ top: `${topPct}%`, height: `${hPct}%`, backgroundColor: lithologyColor(f.lithology) }}>
                                  <span className="text-[10px] font-medium text-heading/80 rotate-90 truncate max-w-full px-1">{f.name}</span>
                                </div>
                              );
                            })}
                            {well.casings?.map((c, i) => {
                              const topPct = (c.depth_m / 5000) * 100;
                              return (
                                <div key={i} className="absolute w-full border-t-[3px] border-slate-400 z-10" style={{ top: `${topPct}%` }} title={`Casing: ${c.size_in}"`} />
                              );
                            })}
                            {well.events?.map((ev, i) => {
                              const topPct = (ev.depth_m / 5000) * 100;
                              const Icon = eventIcon(ev.type);
                              return (
                                <div key={i} className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-white rounded-full p-0.5 shadow-sm border border-default-border text-amber-500" style={{ top: `${topPct}%` }} title={`${ev.type} - ${ev.description}`}>
                                  <span className="text-xs">{Icon}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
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
