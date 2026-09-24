'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { MetricCard } from '@/components/domain/MetricCard';
import { FormationColumn } from '@/components/domain/FormationColumn';
import { EventTimeline } from '@/components/domain/EventTimeline';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { getWellById, browseKnowledge, getWellLogs, getWellDrillingParameters } from '@/lib/api';
import type { CorrelationWell, KnowledgeRecord, WellLogsResponse, WellDrillingParameters } from '@/lib/types';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { WellLogTrackView } from '@/components/domain/WellLogTrackView';
import { lithologyColor } from '@/lib/utils';

import {
  ArrowLeft,
  Ruler,
  Activity,
  Clock,
  Layers,
  MapPin,
  ShieldAlert,
  Lightbulb,
  Compass,
  FileText,
  Database,
  Search,
  BookOpen,
} from 'lucide-react';

function getEventBadgeVariant(eventType: string): BadgeVariant {
  const t = (eventType || '').toLowerCase();
  if (t.includes('kick') || t.includes('blowout')) return 'critical';
  if (t.includes('loss')) return 'high';
  if (t.includes('stuck')) return 'warning';
  return 'info';
}

export default function WellDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const rawWellId = params?.wellId as string;
  const decodedWellId = rawWellId ? decodeURIComponent(rawWellId) : '';

  const [well, setWell] = useState<CorrelationWell | null>(null);
  const [knowledgeRecords, setKnowledgeRecords] = useState<KnowledgeRecord[]>([]);
  const [logsData, setLogsData] = useState<WellLogsResponse | null>(null);
  const [drillingData, setDrillingData] = useState<WellDrillingParameters | null>(null);
  const [selectedDrillMetric, setSelectedDrillMetric] = useState<'rop_m_hr' | 'wob_kn' | 'rpm' | 'torque_kn_m' | 'mud_weight_ppg' | 'standpipe_pressure_bar'>('rop_m_hr');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    if (!decodedWellId) return;
    setIsLoading(true);
    setError(null);

    try {
      // Fetch well details directly by ID + knowledge records + wireline logs in parallel
      const [wellRes, knowledgeRes, logsRes, drillRes] = await Promise.allSettled([
        getWellById(decodedWellId),
        browseKnowledge({ well_id: decodedWellId, limit: 50 }),
        getWellLogs(decodedWellId),
        getWellDrillingParameters(decodedWellId),
      ]);

      if (knowledgeRes.status === 'fulfilled' && knowledgeRes.value?.records) {
        setKnowledgeRecords(knowledgeRes.value.records);
      } else {
        setKnowledgeRecords([]);
      }

      if (logsRes.status === 'fulfilled' && logsRes.value) {
        setLogsData(logsRes.value);
      } else {
        setLogsData(null);
      }

      if (drillRes.status === 'fulfilled' && drillRes.value) {
        setDrillingData(drillRes.value);
      } else {
        setDrillingData(null);
      }


      if (wellRes.status === 'rejected') {
        const err = wellRes.reason as any;
        // 404 from backend means well genuinely not found
        if (err?.status === 404) {
          setError(`Well "${decodedWellId}" was not found in the knowledge graph.`);
        } else {
          setError(err?.message || 'Failed to load well details. Please try again.');
        }
        setWell(null);
        return;
      }

      // Map backend response to CorrelationWell shape:
      // Backend returns: { well_id, name, lat, lon, total_depth_m, drilling_events, formations, casing_program, equipment }
      // CorrelationWell expects: { well_id, name, lat, lon, total_depth_m, events, formations, casings }
      const raw = wellRes.value as any;
      const mapped: CorrelationWell = {
        well_id: raw.well_id,
        name: raw.name,
        lat: raw.lat ?? 0,
        lon: raw.lon ?? 0,
        total_depth_m: raw.total_depth_m,
        events: (raw.drilling_events || []).map((e: any) => ({
          type: e.type,
          depth_m: e.depth_m,
          description: e.description,
          npt_hours: e.npt_hours,
          mud_weight_ppg: e.mud_weight_ppg,
        })),
        formations: (raw.formations || []).map((f: any) => ({
          name: f.name,
          lithology: f.lithology,
          top_depth_m: f.top_depth_m,
          base_depth_m: f.base_depth_m,
        })),
        casings: (raw.casing_program || []).map((c: any) => ({
          type: c.casing_type,
          depth_m: c.setting_depth_m,
          size_in: c.size_inches,
        })),
      };

      setWell(mapped);
    } catch (err: any) {
      console.error('Error fetching well details:', err);
      setError(err?.message || 'Failed to load well details. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decodedWellId]);

  // Aggregate Metrics
  const totalNptHours = useMemo(() => {
    if (!well?.events) return 0;
    return well.events.reduce((sum, e) => sum + (Number(e.npt_hours) || 0), 0);
  }, [well]);

  const eventCount = well?.events?.length || 0;
  const formationCount = well?.formations?.length || 0;

  // ── Loading Skeleton State ──
  if (isLoading) {
    return (
      <ContentLayout maxWidth="7xl" className="space-y-6">
        {/* Header Skeleton */}
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-96" />
        </div>

        {/* Metrics Row Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>

        {/* Tabs Content Skeleton */}
        <div className="space-y-4 pt-4">
          <Skeleton className="h-10 w-80 rounded-lg" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        </div>
      </ContentLayout>
    );
  }

  // ── Error / Not Found State ──
  if (error || !well) {
    return (
      <ContentLayout maxWidth="7xl" className="space-y-6">
        <PageHeader
          title="Well Details"
          description="Offset well technical log and stratigraphy intelligence"
          breadcrumb={[
            { label: 'Nearby Wells', href: '/nearby-wells' },
            { label: decodedWellId || 'Details' },
          ]}
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push('/nearby-wells')}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Nearby Wells
            </Button>
          }
        />
        <ErrorState
          title="Well Information Unavailable"
          message={error || `Could not find well record for "${decodedWellId}".`}
          onRetry={fetchData}
        />
      </ContentLayout>
    );
  }

  const wellName = well.name || well.well_id;

  return (
    <ContentLayout maxWidth="7xl" className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title={wellName}
        description={`Well ID: ${well.well_id} • Location: ${well.lat.toFixed(4)}°N, ${well.lon.toFixed(4)}°E`}
        breadcrumb={[
          { label: 'Nearby Wells', href: '/nearby-wells' },
          { label: wellName },
        ]}
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push('/nearby-wells')}
              className="gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Wells
            </Button>
            <Link href={`/correlation?lat=${well.lat}&lon=${well.lon}&radius=25`}>
              <Button variant="primary" size="sm" className="gap-1.5">
                <Compass className="w-4 h-4" />
                Correlate Offsets
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Depth"
          value={well.total_depth_m ? `${well.total_depth_m.toLocaleString()} m` : 'N/A'}
          icon={<Ruler className="w-5 h-5 text-primary" />}
        />
        <MetricCard
          title="Events Logged"
          value={eventCount}
          icon={<Activity className="w-5 h-5 text-warning" />}
        />
        <MetricCard
          title="Total NPT Incurred"
          value={`${totalNptHours} hrs`}
          icon={<Clock className="w-5 h-5 text-danger" />}
        />
        <MetricCard
          title="Formations Logged"
          value={formationCount}
          icon={<Layers className="w-5 h-5 text-accent" />}
        />
      </div>

      {/* Detail Tabs */}
      <Tabs defaultValue="overview" className="w-full space-y-6">
        <TabsList className="bg-white p-1 rounded-xl border border-default shadow-sm inline-flex flex-wrap">
          <TabsTrigger value="overview">Overview & Casing</TabsTrigger>
          <TabsTrigger value="formations">Stratigraphy ({formationCount})</TabsTrigger>
          <TabsTrigger value="logs">Well Logs ({logsData?.log_count || 0})</TabsTrigger>
          <TabsTrigger value="drilling">Drilling Parameters ({drillingData?.parameters?.length || 0})</TabsTrigger>
          <TabsTrigger value="events">Events Timeline ({eventCount})</TabsTrigger>
          <TabsTrigger value="lessons">Lessons Learned ({knowledgeRecords.length})</TabsTrigger>
        </TabsList>


        {/* ── TAB 1: OVERVIEW & CASING PROGRAM ── */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Well Attributes Card */}
            <Card className="shadow-sm">
              <CardHeader title="General Well Properties" />
              <CardBody className="p-0">
                <div className="divide-y divide-default">
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Well Name</span>
                    <span className="text-heading font-semibold">{well.name}</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Well Identifier (ID)</span>
                    <span className="font-mono text-xs text-heading font-medium bg-surface px-2 py-1 rounded border border-default">
                      {well.well_id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Latitude</span>
                    <span className="text-heading font-medium">{well.lat.toFixed(6)}°</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Longitude</span>
                    <span className="text-heading font-medium">{well.lon.toFixed(6)}°</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Total Measured Depth</span>
                    <span className="text-heading font-semibold">
                      {well.total_depth_m ? `${well.total_depth_m.toLocaleString()} m` : 'N/A'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Trajectory Profile</span>
                    <Badge variant="info">Vertical / Conventional</Badge>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Operational Status</span>
                    <Badge variant="low" dot>Completed / Offset Archive</Badge>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Casing Program Card */}
            <Card className="shadow-sm">
              <CardHeader
                title="Casing Program & Shoe Depths"
                action={
                  <span className="text-xs text-muted font-medium">
                    {well.casings?.length || 0} strings installed
                  </span>
                }
              />
              <CardBody>
                {well.casings && well.casings.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-muted uppercase bg-surface border-b border-default">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Casing String</th>
                          <th className="px-4 py-2.5 font-medium">Size (in)</th>
                          <th className="px-4 py-2.5 font-medium">Shoe Depth (m)</th>
                          <th className="px-4 py-2.5 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-default">
                        {well.casings.map((casing, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3 font-semibold text-heading capitalize">
                              {casing.type || `Casing String #${idx + 1}`}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-800">
                              {casing.size_in}&quot;
                            </td>
                            <td className="px-4 py-3 font-medium text-heading">
                              {casing.depth_m?.toLocaleString()} m
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant="low">Cemented</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    title="No Casing Records"
                    description="No casing program or shoe depth intervals recorded for this well entry."
                  />
                )}
              </CardBody>
            </Card>
          </div>
        </TabsContent>

        {/* ── TAB 2: FORMATIONS & STRATIGRAPHY ── */}
        <TabsContent value="formations" className="space-y-6">
          {well.formations && well.formations.length > 0 ? (
            <>
              {/* Visual Strip Chart */}
              <FormationColumn
                formations={well.formations}
                maxDepth={well.total_depth_m || 3000}
                height={450}
              />

              {/* Tabular Formation Breakdown */}
              <Card className="shadow-sm">
                <CardHeader title="Geological Formation Intervals" />
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-muted uppercase bg-surface border-b border-default">
                        <tr>
                          <th className="px-5 py-3 font-medium">Formation Name</th>
                          <th className="px-5 py-3 font-medium">Lithology</th>
                          <th className="px-5 py-3 font-medium">Top Depth</th>
                          <th className="px-5 py-3 font-medium">Base Depth</th>
                          <th className="px-5 py-3 font-medium">Gross Thickness</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-default">
                        {[...well.formations]
                          .sort((a, b) => a.top_depth_m - b.top_depth_m)
                          .map((form, idx) => {
                            const thickness = (form.base_depth_m || 0) - (form.top_depth_m || 0);
                            return (
                              <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                <td className="px-5 py-3.5 font-semibold text-heading">
                                  {form.name}
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="w-3 h-3 rounded-sm border border-slate-300 shrink-0"
                                      style={{ backgroundColor: lithologyColor(form.lithology) }}
                                    />
                                    <span className="capitalize font-medium text-slate-700">
                                      {form.lithology || 'Undefined'}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-5 py-3.5 text-heading font-medium">
                                  {form.top_depth_m?.toLocaleString()} m
                                </td>
                                <td className="px-5 py-3.5 text-heading font-medium">
                                  {form.base_depth_m?.toLocaleString()} m
                                </td>
                                <td className="px-5 py-3.5 text-primary font-semibold">
                                  {thickness > 0 ? `${thickness.toLocaleString()} m` : '—'}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            </>
          ) : (
            <EmptyState
              title="No Formation Data"
              description="No formation tops or lithological logs are registered for this well."
              icon={<Layers className="w-10 h-10 text-slate-400" />}
            />
          )}
        </TabsContent>

        {/* ── TAB: WELL LOGS & AI LITHOLOGY (Phase 3) ── */}
        <TabsContent value="logs" className="space-y-6">
          {logsData && logsData.logs && logsData.logs.length > 0 ? (
            <WellLogTrackView
              logs={logsData.logs}
              wellName={well.name || well.well_id}
              height={650}
            />
          ) : (
            <EmptyState
              title="No Wireline Log Records"
              description="No digital wireline curves or lithology logs are registered for this well."
              icon={<Activity className="w-10 h-10 text-slate-400" />}
            />
          )}
        </TabsContent>

        {/* ── TAB 3: EVENTS TIMELINE ── */}
        <TabsContent value="events" className="space-y-6">

          <EventTimeline events={well.events || []} />
        </TabsContent>

        {/* ── TAB 4: LESSONS LEARNED & KNOWLEDGE BASE ── */}
        <TabsContent value="lessons" className="space-y-6">
          {knowledgeRecords && knowledgeRecords.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-primary" />
                  <h3 className="text-section-title font-semibold text-heading">
                    Historical Lessons &amp; Mitigation Records
                  </h3>
                </div>
                <span className="text-xs text-muted font-medium bg-surface px-3 py-1 rounded-md border border-default">
                  {knowledgeRecords.length} Lessons Available
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {knowledgeRecords.map((record, idx) => (
                  <Card key={idx} className="p-5 shadow-sm border border-default space-y-4 hover:shadow-md transition-shadow">
                    {/* Record Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-default pb-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Badge variant={getEventBadgeVariant(record.event_type)} className="font-semibold uppercase text-[11px]">
                          {record.event_type.replace(/_/g, ' ')}
                        </Badge>
                        <span className="text-sm font-semibold text-heading">
                          Depth: {record.depth_m?.toLocaleString() ?? 0} m
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted">
                        {record.npt_hours > 0 && (
                          <span className="font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">
                            {record.npt_hours} hrs NPT
                          </span>
                        )}
                        {record.mud_weight_ppg > 0 && (
                          <span className="font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                            {record.mud_weight_ppg} ppg mud
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    <div>
                      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-1">
                        Incident Description
                      </h4>
                      <p className="text-sm text-heading leading-relaxed">
                        {record.description}
                      </p>
                    </div>

                    {/* Mitigation Strategy */}
                    {record.mitigation && (
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                          <Lightbulb className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Action Taken &amp; Mitigation Strategy</span>
                        </div>
                        <p className="text-sm text-emerald-900 leading-relaxed pl-5">
                          {record.mitigation}
                        </p>
                      </div>
                    )}

                    {/* Associated Formations */}
                    {record.formations && record.formations.length > 0 && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs text-muted flex-wrap">
                        <span className="font-medium">Formations impacted:</span>
                        {record.formations.map((f, fIdx) => (
                          <span
                            key={fIdx}
                            className="bg-surface px-2 py-0.5 rounded border border-default text-slate-700 font-medium"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              title="No Lessons Learned Logged"
              description="No structured operational mitigations or case study records have been logged for this well yet."
              icon={<BookOpen className="w-10 h-10 text-slate-400" />}
            />
          )}
        </TabsContent>
      </Tabs>
    </ContentLayout>
  );
}
