'use client';

import React, { useEffect, useState } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { browseKnowledge, getEventTypes, getFormations } from '@/lib/api';
import type { KnowledgeRecord } from '@/lib/types';
import { Loader2, BookOpen, Filter } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

export default function KnowledgePage() {
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [formations, setFormations] = useState<string[]>([]);
  
  const [selectedEvent, setSelectedEvent] = useState<string>('');
  const [selectedFormation, setSelectedFormation] = useState<string>('');
  const [wellId, setWellId] = useState<string>('');
  
  useEffect(() => {
    Promise.all([getEventTypes(), getFormations()]).then(([events, forms]) => {
      setEventTypes(events.map(e => e.event_type));
      setFormations(forms.map(f => f.name));
    }).catch(console.error);
  }, []);

  useEffect(() => {
    fetchKnowledge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEvent, selectedFormation]);

  const fetchKnowledge = async () => {
    setLoading(true);
    try {
      const res = await browseKnowledge({
        event_type: selectedEvent || undefined,
        formation: selectedFormation || undefined,
        well_id: wellId || undefined,
        limit: 100,
      });
      setRecords(res.records);
      setTotal(res.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchKnowledge();
  };

  return (
    <ContentLayout>
      <PageHeader 
        title="Knowledge Repository" 
        description="Browse historical drilling events, lessons learned, and mitigations" 
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Filters Sidebar */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          <Card>
            <CardHeader title="Filters" action={<Filter className="w-5 h-5 text-muted" />} />
            <CardBody className="p-4 flex flex-col gap-4">
              <form onSubmit={handleSearch} className="flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Well ID</label>
                  <Input 
                    placeholder="e.g. WL-442"
                    value={wellId}
                    onChange={(e) => setWellId(e.target.value)}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Event Type</label>
                  <select 
                    className="w-full bg-slate-50 border border-slate-200 text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                    value={selectedEvent}
                    onChange={(e) => setSelectedEvent(e.target.value)}
                  >
                    <option value="">All Events</option>
                    {eventTypes.map(et => <option key={et} value={et}>{et}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Formation</label>
                  <select 
                    className="w-full bg-slate-50 border border-slate-200 text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                    value={selectedFormation}
                    onChange={(e) => setSelectedFormation(e.target.value)}
                  >
                    <option value="">All Formations</option>
                    {formations.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                
                <Button type="submit" className="w-full mt-2">
                  Search
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-3">
          <Card className="h-full flex flex-col">
            <CardHeader 
              title={`Results (${total})`} 
              action={<BookOpen className="w-5 h-5 text-muted" />} 
            />
            <CardBody className="p-0 flex-1">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-64 text-muted">
                  <Loader2 className="w-8 h-8 animate-spin mb-4" />
                  <p>Searching knowledge base...</p>
                </div>
              ) : records.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-muted">
                  <BookOpen className="w-12 h-12 mb-4 opacity-20" />
                  <p>No records found matching criteria.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-y-auto max-h-[800px]">
                  {records.map((record, i) => (
                    <div key={i} className="p-5 hover:bg-slate-50 transition-colors">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <Badge variant={
                              record.event_type.toLowerCase().includes('kick') ? 'danger' :
                              record.event_type.toLowerCase().includes('loss') ? 'warning' : 'info'
                            }>
                              {record.event_type}
                            </Badge>
                            <span className="text-sm font-medium text-slate-700">
                              {record.well_name || record.well_id} @ {record.depth_m}m
                            </span>
                          </div>
                        </div>
                        {record.npt_hours > 0 && (
                          <div className="text-sm text-red-600 font-semibold bg-red-50 px-2 py-1 rounded">
                            {record.npt_hours} hrs NPT
                          </div>
                        )}
                      </div>
                      
                      <div className="text-sm text-slate-600 mb-4 whitespace-pre-wrap">
                        {record.description}
                      </div>
                      
                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm">
                        <span className="font-semibold text-blue-900 block mb-1">Mitigation & Lessons Learned</span>
                        <p className="text-blue-800">{record.mitigation || 'No specific mitigation recorded.'}</p>
                      </div>
                      
                      {record.formations && record.formations.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {record.formations.map(f => (
                            <span key={f} className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-md">
                              {f}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </ContentLayout>
  );
}
