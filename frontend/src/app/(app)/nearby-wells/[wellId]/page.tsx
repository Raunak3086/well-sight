'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { StatCard } from '@/components/ui/StatCard';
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
  Compass,
  Lightbulb,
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
  const [selectedDrillMetric, setSelectedDrillMetric] = useState<
    'rop_m_hr' | 'wob_kn' | 'rpm' | 'torque_kn_m' | 'mud_weight_ppg' | 'standpipe_pressure_bar'
  >('rop_m_hr');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    if (!decodedWellId) return;
    setIsLoading(true);
    setError(null);

    try {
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
        if (err?.status === 404) {
          setError(`Well "${decodedWellId}" was not found in the knowledge graph.`);
        } else {
          setError(err?.message || 'Failed to load well details. Please try again.');
        }
        setWell(null);
        return;
      }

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

  // Loading State
  if (isLoading) {
    return (
      <ContentLayout maxWidth="7xl" className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-96" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>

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

  // Error State
  if (error || !well) {
    return (
      <ContentLayout maxWidth="7xl" className="space-y-6">
        <PageHeader
          title="Well Dossier"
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
          <div className="flex items-center gap-2.5">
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

      {/* KPI StatCards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Measured Depth"
          value={well.total_depth_m ? `${well.total_depth_m.toLocaleString()} m` : 'N/A'}
          icon={<Ruler className="w-5 h-5 text-primary" />}
          subtitle="Target horizon penetration"
        />
        <StatCard
          title="Recorded Events"
          value={eventCount.toString()}
          icon={<Activity className="w-5 h-5 text-amber-500" />}
          subtitle="Downhole incidents logged"
        />
        <StatCard
          title="Total NPT Incurred"
          value={`${totalNptHours} hrs`}
          icon={<Clock className="w-5 h-5 text-rose-500" />}
          trend={{
            value: totalNptHours > 0 ? `${totalNptHours}h lost` : '0h (Optimal)',
            direction: totalNptHours > 0 ? 'up' : 'neutral',
            positiveIsGood: false,
          }}
        />
        <StatCard
          title="Formations Penetrated"
          value={formationCount.toString()}
          icon={<Layers className="w-5 h-5 text-sky-500" />}
          subtitle="Stratigraphic intervals"
        />
      </div>

      {/* Detail Tabs with Pills Variant */}
      <Tabs defaultValue="overview" variant="pills" className="w-full space-y-6">
        <TabsList className="p-1.5 rounded-2xl bg-surface border border-default shadow-xs flex-wrap gap-1">
          <TabsTrigger value="overview">Overview &amp; Casing</TabsTrigger>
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
            <Card>
              <CardHeader title="General Well Properties" />
              <CardBody className="p-0">
                <div className="divide-y divide-default">
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Well Name</span>
                    <span className="text-heading font-semibold">{well.name}</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Well Identifier (ID)</span>
                    <span className="font-mono text-xs text-heading font-medium bg-surface-subtle px-2 py-1 rounded-md border border-default">
                      {well.well_id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Latitude</span>
                    <span className="text-heading font-mono">{well.lat.toFixed(6)}°</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Longitude</span>
                    <span className="text-heading font-mono">{well.lon.toFixed(6)}°</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <span className="text-muted font-medium">Total Measured Depth</span>
                    <span className="text-heading font-mono font-semibold">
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
            <Card>
              <CardHeader
                title="Casing Program &amp; Shoe Depths"
                action={
                  <span className="text-xs text-muted font-mono font-medium">
                    {well.casings?.length || 0} strings installed
                  </span>
                }
              />
              <CardBody className="p-0">
                {well.casings && well.casings.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-[11px] text-muted uppercase bg-surface-subtle border-b border-default font-semibold">
                        <tr>
                          <th className="px-5 py-3">Casing String</th>
                          <th className="px-5 py-3">Size (in)</th>
                          <th className="px-5 py-3">Shoe Depth (m)</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-default">
                        {well.casings.map((casing, idx) => (
                          <tr key={idx} className="hover:bg-surface-subtle/50 transition-colors">
                            <td className="px-5 py-3.5 font-semibold text-heading capitalize">
                              {casing.type || `Casing String #${idx + 1}`}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs text-heading">
                              {casing.size_in}&quot;
                            </td>
                            <td className="px-5 py-3.5 font-mono text-heading">
                              {casing.depth_m?.toLocaleString()} m
                            </td>
                            <td className="px-5 py-3.5">
                              <Badge variant="low">Cemented</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-6">
                    <EmptyState
                      title="No Casing Records"
                      description="No casing program or shoe depth intervals recorded for this well entry."
                    />
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </TabsContent>

        {/* ── TAB 2: FORMATIONS & STRATIGRAPHY ── */}
        <TabsContent value="formations" className="space-y-6">
          {well.formations && well.formations.length > 0 ? (
            <>
              <FormationColumn
                formations={well.formations}
                maxDepth={well.total_depth_m || 3000}
                height={450}
              />

              <Card>
                <CardHeader title="Geological Formation Intervals" />
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-[11px] text-muted uppercase bg-surface-subtle border-b border-default font-semibold">
                        <tr>
                          <th className="px-5 py-3">Formation Name</th>
                          <th className="px-5 py-3">Lithology</th>
                          <th className="px-5 py-3">Top Depth</th>
                          <th className="px-5 py-3">Base Depth</th>
                          <th className="px-5 py-3">Gross Thickness</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-default">
                        {[...well.formations]
                          .sort((a, b) => a.top_depth_m - b.top_depth_m)
                          .map((form, idx) => {
                            const thickness = (form.base_depth_m || 0) - (form.top_depth_m || 0);
                            return (
                              <tr key={idx} className="hover:bg-surface-subtle/50 transition-colors">
                                <td className="px-5 py-3.5 font-semibold text-heading">
                                  {form.name}
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="w-3 h-3 rounded-sm border border-slate-300 dark:border-slate-700 shrink-0"
                                      style={{ backgroundColor: lithologyColor(form.lithology) }}
                                    />
                                    <span className="capitalize font-medium text-heading">
                                      {form.lithology || 'Undefined'}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-5 py-3.5 text-heading font-mono">
                                  {form.top_depth_m?.toLocaleString()} m
                                </td>
                                <td className="px-5 py-3.5 text-heading font-mono">
                                  {form.base_depth_m?.toLocaleString()} m
                                </td>
                                <td className="px-5 py-3.5 text-primary font-mono font-semibold">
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
              icon={<Layers className="w-10 h-10 text-muted" />}
            />
          )}
        </TabsContent>

        {/* ── TAB 3: WELL LOGS & AI LITHOLOGY ── */}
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
              icon={<Activity className="w-10 h-10 text-muted" />}
            />
          )}
        </TabsContent>

        {/* ── TAB 4: DRILLING PARAMETERS ── */}
        <TabsContent value="drilling" className="space-y-6">
          {drillingData && drillingData.parameters && drillingData.parameters.length > 0 ? (
            <Card>
              <CardHeader
                title="Historical Drilling Mechanics"
                subtitle="High-resolution sensor logs recorded during original drilling campaign"
                action={
                  <div className="flex gap-1.5 flex-wrap">
                    {(
                      [
                        { key: 'rop_m_hr', label: 'ROP' },
                        { key: 'wob_kn', label: 'WOB' },
                        { key: 'rpm', label: 'RPM' },
                        { key: 'torque_kn_m', label: 'Torque' },
                        { key: 'mud_weight_ppg', label: 'Mud Weight' },
                        { key: 'standpipe_pressure_bar', label: 'Pressure' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSelectedDrillMetric(m.key)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                          selectedDrillMetric === m.key
                            ? 'bg-primary text-primary-foreground shadow-xs'
                            : 'bg-surface-subtle text-muted hover:text-heading border border-default'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                }
              />
              <CardBody className="p-4 sm:p-5">
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={drillingData.parameters} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="depth_m" tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                      <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          borderRadius: '8px',
                          color: 'var(--foreground)',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey={selectedDrillMetric}
                        stroke="#2563EB"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          ) : (
            <EmptyState
              title="No Drilling Parameters Logged"
              description="No continuous mechanical drilling parameters available for this offset well."
            />
          )}
        </TabsContent>

        {/* ── TAB 5: EVENTS TIMELINE ── */}
        <TabsContent value="events" className="space-y-6">
          <EventTimeline events={well.events || []} />
        </TabsContent>

        {/* ── TAB 6: LESSONS LEARNED & KNOWLEDGE BASE ── */}
        <TabsContent value="lessons" className="space-y-6">
          {knowledgeRecords && knowledgeRecords.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-primary" />
                  <h3 className="text-base font-semibold text-heading">
                    Historical Lessons &amp; Mitigation Records
                  </h3>
                </div>
                <span className="text-xs text-muted font-mono bg-surface-subtle px-3 py-1 rounded-md border border-default">
                  {knowledgeRecords.length} Lessons Available
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {knowledgeRecords.map((record, idx) => (
                  <Card key={idx} className="p-5 space-y-3.5 hover:shadow-card-hover transition-shadow">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-default pb-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Badge variant={getEventBadgeVariant(record.event_type)}>
                          {record.event_type.replace(/_/g, ' ')}
                        </Badge>
                        <span className="text-sm font-semibold font-mono text-heading">
                          Depth: {record.depth_m?.toLocaleString() ?? 0} m
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {record.npt_hours > 0 && (
                          <Badge variant="critical">
                            {record.npt_hours} hrs NPT
                          </Badge>
                        )}
                        {record.mud_weight_ppg > 0 && (
                          <Badge variant="info">
                            {record.mud_weight_ppg} ppg mud
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                        Incident Description
                      </h4>
                      <p className="text-sm text-heading leading-relaxed">
                        {record.description}
                      </p>
                    </div>

                    {record.mitigation && (
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Action Taken &amp; Mitigation Strategy</span>
                        </div>
                        <p className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-200 leading-relaxed pl-5">
                          {record.mitigation}
                        </p>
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
              icon={<BookOpen className="w-10 h-10 text-muted" />}
            />
          )}
        </TabsContent>
      </Tabs>
    </ContentLayout>
  );
}
