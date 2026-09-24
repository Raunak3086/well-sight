'use client';

import React, { useEffect, useState } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { browseKnowledge, getEventTypes, getFormations } from '@/lib/api';
import type { KnowledgeRecord } from '@/lib/types';
import {
  Loader2,
  BookOpen,
  Filter,
  Layers,
  ShieldAlert,
  Lightbulb,
  Search,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function KnowledgePage() {
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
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
    setError(null);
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
      setError(err instanceof Error ? err.message : 'Unable to load the knowledge repository.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchKnowledge();
  };

  const handleResetFilters = () => {
    setSelectedEvent('');
    setSelectedFormation('');
    setWellId('');
  };

  // Aggregate NPT across visible records
  const totalNPT = records.reduce((acc, r) => acc + (r.npt_hours || 0), 0);

  return (
    <ContentLayout>
      <PageHeader
        title="Knowledge Repository & Lessons Learned"
        description="Verifiable historical drilling incident catalog, NPT statistics, and field-tested engineering mitigations"
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Knowledge Repository' }
        ]}
      />

      <div className="flex flex-col gap-6">
        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            title="Archived Records"
            value={total}
            subtitle="Indexed drilling incidents"
            icon={<BookOpen className="w-5 h-5 text-primary" />}
          />
          <StatCard
            title="Incident Types"
            value={eventTypes.length}
            subtitle="Distinct hazard classes"
            icon={<ShieldAlert className="w-5 h-5 text-rose-500" />}
          />
          <StatCard
            title="Mapped Formations"
            value={formations.length}
            subtitle="Regional stratigraphy"
            icon={<Layers className="w-5 h-5 text-cyan-500" />}
          />
          <StatCard
            title="Total NPT Loss"
            value={`${totalNPT.toFixed(1)}h`}
            subtitle="Across current query"
            trend={totalNPT > 0 ? { direction: 'down', label: 'NPT Recorded' } : undefined}
            icon={<Sparkles className="w-5 h-5 text-amber-500" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Filters Sidebar */}
          <div className="lg:col-span-1 flex flex-col gap-4">
            <Card>
              <CardHeader
                title="Faceted Filters"
                action={<Filter className="w-4 h-4 text-muted" />}
              />
              <CardBody className="p-4 flex flex-col gap-4">
                <form onSubmit={handleSearch} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                      Well Identifier
                    </label>
                    <Input
                      placeholder="e.g. WL-442"
                      value={wellId}
                      onChange={(e) => setWellId(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                      Incident Type
                    </label>
                    <select
                      aria-label="Filter by incident type"
                      className="w-full bg-surface border border-border text-xs rounded-xl px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      value={selectedEvent}
                      onChange={(e) => setSelectedEvent(e.target.value)}
                    >
                      <option value="">All Incident Types</option>
                      {eventTypes.map(et => <option key={et} value={et}>{et.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                      Geological Formation
                    </label>
                    <select
                      aria-label="Filter by formation"
                      className="w-full bg-surface border border-border text-xs rounded-xl px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      value={selectedFormation}
                      onChange={(e) => setSelectedFormation(e.target.value)}
                    >
                      <option value="">All Formations</option>
                      {formations.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button type="submit" className="flex-1 font-semibold" size="sm">
                      <Search className="w-3.5 h-3.5 mr-1.5" />
                      Apply
                    </Button>
                    {(selectedEvent || selectedFormation || wellId) && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleResetFilters}
                        size="sm"
                        aria-label="Reset filters"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </form>
              </CardBody>
            </Card>
          </div>

          {/* Results List */}
          <div className="lg:col-span-3">
            <Card className="h-full flex flex-col">
              <CardHeader
                title={`Historical Records (${total})`}
                subtitle="Field experiences, DDR logs, and geomechanical actions"
                action={<BookOpen className="w-4 h-4 text-muted" />}
              />
              <CardBody className="p-0 flex-1">
                {loading ? (
                  <div className="flex flex-col items-center justify-center h-64 text-muted">
                    <Loader2 className="w-8 h-8 animate-spin mb-4 text-primary" />
                    <p className="text-xs">Querying knowledge repository...</p>
                  </div>
                ) : error ? (
                  <ErrorState
                    title="Knowledge repository unavailable"
                    message={error}
                    onRetry={fetchKnowledge}
                  />
                ) : records.length === 0 ? (
                  <EmptyState
                    title="No historical records found"
                    message="Try widening your search filters or clearing the well identifier constraint."
                    action={
                      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                        Reset Filters
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-border overflow-y-auto max-h-[850px]">
                    {records.map((record, i) => (
                      <div key={i} className="p-5 hover:bg-surface-secondary/40 transition-colors space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={
                              record.event_type.toLowerCase().includes('kick') ? 'danger' :
                              record.event_type.toLowerCase().includes('loss') ? 'warning' : 'info'
                            } className="capitalize text-xs">
                              {record.event_type.replace(/_/g, ' ')}
                            </Badge>
                            <span className="text-xs font-bold text-foreground">
                              {record.well_name || record.well_id}
                            </span>
                            <span className="text-xs font-mono text-muted">
                              @ {record.depth_m}m TVD
                            </span>
                          </div>

                          {record.npt_hours > 0 && (
                            <div className="text-xs text-danger-500 font-mono font-bold bg-danger-500/10 border border-danger-500/20 px-2.5 py-0.5 rounded-lg">
                              +{record.npt_hours} hrs NPT
                            </div>
                          )}
                        </div>

                        <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap">
                          {record.description}
                        </p>

                        {/* Mitigation Box */}
                        <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 text-xs flex items-start gap-2.5">
                          <Lightbulb className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-primary block mb-0.5">Mitigation & Operational Lessons:</span>
                            <p className="text-foreground leading-relaxed">
                              {record.mitigation || 'No specific mitigation recorded in DDR.'}
                            </p>
                          </div>
                        </div>

                        {/* Formations and Tags */}
                        {record.formations && record.formations.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] text-muted uppercase font-semibold">Formations:</span>
                            {record.formations.map(f => (
                              <span
                                key={f}
                                className="text-[11px] font-medium bg-surface-secondary border border-border text-foreground px-2 py-0.5 rounded-md"
                              >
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
      </div>
    </ContentLayout>
  );
}
