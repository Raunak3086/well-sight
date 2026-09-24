'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  FileDown,
  FileText,
  Filter,
  Info,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  Compass
} from 'lucide-react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { assessLocation, generateReport } from '@/lib/api';
import type { LocationAssessment } from '@/lib/types';

interface ReportHistoryItem {
  id: string;
  title: string;
  date: string;
  lat: number;
  lon: number;
  radius: number;
  depth: number;
}

const reportSections = [
  ['Executive Summary', 'Risk posture, confidence, and key actions'],
  ['Offset Well Analysis', 'Nearby well coverage and event history'],
  ['Formation Tops Prediction', 'Depth-aligned formation context'],
  ['Hazard Register', 'Prioritized kick, loss, and stuck-pipe hazards'],
  ['Pore Pressure Profile', 'Pressure window and drilling envelope'],
  ['Recommended Mud Weight', 'Offset-informed operating range'],
  ['Casing Design Review', 'Depth and well-control considerations'],
  ['Mitigation Strategies', 'Evidence-backed response playbooks'],
];

export default function ReportsPage() {
  const [lat, setLat] = useState('27.4728');
  const [lon, setLon] = useState('94.912');
  const [radius, setRadius] = useState('15');
  const [depth, setDepth] = useState('3500');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [recentReports, setRecentReports] = useState<ReportHistoryItem[]>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [historySort, setHistorySort] = useState<'newest' | 'depth'>('newest');
  const [historyRadius, setHistoryRadius] = useState<'all' | 'near' | 'wide'>('all');
  const [historyDepth, setHistoryDepth] = useState<'all' | 'shallow' | 'deep'>('all');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('nwis_recent_reports');
      if (stored) setRecentReports(JSON.parse(stored));
    } catch (error) {
      console.error('Failed to load recent reports', error);
    }
  }, []);

  const filteredReports = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    return [...recentReports]
      .filter(item => !query || item.title.toLowerCase().includes(query) || `${item.lat.toFixed(2)}, ${item.lon.toFixed(2)}`.includes(query))
      .filter(item => historyRadius === 'all' || (historyRadius === 'near' ? item.radius <= 15 : item.radius > 15))
      .filter(item => historyDepth === 'all' || (historyDepth === 'shallow' ? item.depth <= 3000 : item.depth > 3000))
      .sort((a, b) => historySort === 'depth' ? b.depth - a.depth : recentReports.indexOf(a) - recentReports.indexOf(b));
  }, [historyDepth, historyQuery, historyRadius, historySort, recentReports]);

  const saveToHistory = (params: { lat: number; lon: number; radius_km: number; total_depth: number }) => {
    const newItem: ReportHistoryItem = {
      id: Math.random().toString(36).substring(2, 9),
      title: `Pre-Drill Report (${params.lat.toFixed(2)}, ${params.lon.toFixed(2)})`,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      lat: params.lat,
      lon: params.lon,
      radius: params.radius_km,
      depth: params.total_depth,
    };
    const updated = [newItem, ...recentReports].slice(0, 10);
    setRecentReports(updated);
    localStorage.setItem('nwis_recent_reports', JSON.stringify(updated));
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const params = {
        lat: parseFloat(lat),
        lon: parseFloat(lon),
        radius_km: parseFloat(radius),
        total_depth: parseFloat(depth),
      };
      if (![params.lat, params.lon, params.radius_km, params.total_depth].every(Number.isFinite)) {
        throw new Error('Enter valid numeric coordinates, radius, and target depth.');
      }
      if (params.lat < -90 || params.lat > 90 || params.lon < -180 || params.lon > 180 || params.radius_km <= 0 || params.total_depth <= 0) {
        throw new Error('Check the input ranges: latitude -90 to 90, longitude -180 to 180, and positive radius/depth.');
      }
      const [assessData] = await Promise.all([assessLocation(params), generateReport(params)]);
      setAssessment(assessData);
      saveToHistory(params);
    } catch (error: any) {
      setGenerateError(error?.message || 'Failed to generate report. Please verify connection and parameters.');
      console.error('Report generation error:', error);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadHistorical = async (item: ReportHistoryItem) => {
    try {
      await generateReport({ lat: item.lat, lon: item.lon, radius_km: item.radius, total_depth: item.depth });
    } catch (error) {
      setGenerateError(error instanceof Error ? error.message : 'Failed to regenerate report.');
    }
  };

  return (
    <ContentLayout>
      <PageHeader
        title="Engineering Reports & Pre-Drill Briefs"
        description="Generate evidence-backed pre-drill risk assessments with downloadable multi-page PDF technical briefs"
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Engineering Reports' }
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Pre-Drill Report Builder"
              subtitle="Define target wellbore coordinates, offset corridor search radius, and target TD"
              action={
                <Badge variant="success" dot className="hidden sm:inline-flex text-[11px]">
                  Corridor Ready
                </Badge>
              }
            />
            <CardBody className="flex flex-col gap-6 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
                    Latitude
                  </label>
                  <Input value={lat} onChange={event => setLat(event.target.value)} className="font-mono text-xs" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
                    Longitude
                  </label>
                  <Input value={lon} onChange={event => setLon(event.target.value)} className="font-mono text-xs" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
                    Radius (km)
                  </label>
                  <Input value={radius} onChange={event => setRadius(event.target.value)} className="font-mono text-xs" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
                    Target Depth (m)
                  </label>
                  <Input value={depth} onChange={event => setDepth(event.target.value)} className="font-mono text-xs" />
                </div>
              </div>

              {/* Preset Ribbon */}
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-foreground">
                <MapPin className="h-4 w-4 text-primary shrink-0" />
                <span className="font-semibold">Assam Basin Regional Preset</span>
                <button
                  type="button"
                  onClick={() => { setLat('27.4728'); setLon('94.912'); setRadius('15'); setDepth('3500'); }}
                  className="ml-auto rounded-lg bg-surface border border-border px-3 py-1 font-semibold text-primary shadow-xs transition hover:bg-surface-secondary"
                >
                  Load Recommended Scope
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(value => !value)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-muted hover:text-foreground transition"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{showAdvanced ? 'Hide Guidance' : 'Scope Guidance'}</span>
                </button>
              </div>

              {showAdvanced && (
                <div className="grid gap-3 rounded-xl border border-border bg-surface-secondary/50 p-4 text-xs text-muted sm:grid-cols-3 animate-in fade-in-50">
                  <div>
                    <span className="font-bold text-foreground">Radius (15 km)</span>
                    <p className="mt-1 leading-relaxed">Captures the closest offset context without over-weighting distant stratigraphic variations.</p>
                  </div>
                  <div>
                    <span className="font-bold text-foreground">Target Depth</span>
                    <p className="mt-1 leading-relaxed">Use planned TD so formation horizons and pore pressure windows are evaluated ahead of bit.</p>
                  </div>
                  <div>
                    <span className="font-bold text-foreground">Verifiable Evidence</span>
                    <p className="mt-1 leading-relaxed">Generated PDF technical brief aggregates offset events, casing programs, and mitigations.</p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-border pt-4">
                {generateError && (
                  <Alert variant="danger" title="Report Generation Error" onDismiss={() => setGenerateError(null)}>
                    {generateError}
                  </Alert>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <Info className="h-3.5 w-3.5 text-primary" />
                    <span>PDF compilation executes automated geomechanical risk analysis.</span>
                  </p>
                  <Button
                    onClick={handleGenerate}
                    disabled={generating}
                    className="w-full sm:w-auto font-semibold"
                  >
                    {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                    {generating ? 'Compiling AI Engineering Report...' : 'Generate Pre-Drill Report'}
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard
              title="Corridor Wells"
              value={assessment ? assessment.offset_stats.num_offset_wells : '—'}
              subtitle={`Within ${radius} km radius`}
              icon={<Compass className="w-5 h-5" />}
            />
            <StatCard
              title="Identified Hazards"
              value={assessment ? assessment.risk_factors.length : '—'}
              subtitle="Requires active mitigation"
              trend={assessment && assessment.risk_factors.length > 0 ? { direction: 'down', label: 'Hazards Present' } : undefined}
            />
            <StatCard
              title="Confidence Score"
              value={assessment ? `${Math.round((assessment.risk_prediction.high_risk_probability ?? assessment.risk_prediction.heuristic_confidence ?? 0) * 100)}%` : '—'}
              subtitle="Data density index"
              trend={assessment ? { direction: 'up', label: 'High Density' } : undefined}
            />
          </div>

          {/* Assessment Snapshot Card */}
          {assessment && (
            <Card className="border border-primary/20 bg-gradient-to-br from-primary/5 via-surface to-surface">
              <CardHeader
                title="Corridor Assessment Snapshot"
                subtitle="The latest multi-well synthesis output for this target location"
                action={
                  <Badge
                    variant={
                      assessment.risk_prediction.risk_category === 'High' ? 'danger' :
                      assessment.risk_prediction.risk_category === 'Medium' ? 'warning' : 'success'
                    }
                  >
                    {assessment.risk_prediction.risk_category} Risk Category
                  </Badge>
                }
              />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 p-6 pt-0">
                <div className="bg-surface-secondary/40 p-3.5 rounded-xl border border-border">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Risk Probability</p>
                  <p className="mt-1 text-2xl font-black text-foreground font-mono">
                    {Math.round((assessment.risk_prediction.high_risk_probability ?? 0) * 100)}%
                  </p>
                </div>
                <div className="bg-surface-secondary/40 p-3.5 rounded-xl border border-border">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Offset Incidents</p>
                  <p className="mt-1 text-2xl font-black text-foreground font-mono">
                    {assessment.offset_stats.num_offset_events_total}
                  </p>
                </div>
                <div className="bg-surface-secondary/40 p-3.5 rounded-xl border border-border">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">NPT Exposure</p>
                  <p className="mt-1 text-2xl font-black text-danger-500 font-mono">
                    {Math.round(assessment.offset_stats.total_offset_npt_hours)}h
                  </p>
                </div>
                <div className="bg-surface-secondary/40 p-3.5 rounded-xl border border-border">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Mud Envelope</p>
                  <p className="mt-1 text-2xl font-black text-foreground font-mono">
                    {assessment.offset_stats.min_offset_mud_weight}–{assessment.offset_stats.max_offset_mud_weight} ppg
                  </p>
                </div>
              </CardBody>
            </Card>
          )}

          {/* Standard Report Sections Checklist */}
          <Card>
            <CardHeader
              title="Standard Technical Report Contents"
              subtitle="Every generated pre-drill document includes these decision-support modules"
            />
            <CardBody className="p-6 pt-0">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {reportSections.map(([title, detail]) => (
                  <div
                    key={title}
                    className="flex items-start gap-3 rounded-xl border border-border bg-surface-secondary/40 p-3 transition hover:border-primary/40 hover:bg-surface-secondary/70"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div>
                      <p className="text-xs font-bold text-foreground">{title}</p>
                      <p className="mt-0.5 text-[11px] text-muted leading-relaxed">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Sidebar: Report Library */}
        <Card className="h-fit lg:col-span-1">
          <CardHeader
            title="Report Library"
            subtitle="Previously compiled technical assessments"
          />
          <div className="border-b border-border p-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={historyQuery}
                onChange={event => setHistoryQuery(event.target.value)}
                placeholder="Search coordinates or name"
                className="w-full rounded-xl border border-border bg-surface-secondary/60 py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted outline-none transition focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Filter className="h-3.5 w-3.5" />
                <span>{filteredReports.length} reports</span>
              </span>
              <select
                aria-label="Sort reports"
                value={historySort}
                onChange={event => setHistorySort(event.target.value as 'newest' | 'depth')}
                className="rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground outline-none"
              >
                <option value="newest">Newest first</option>
                <option value="depth">Deepest target</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter report radius"
                value={historyRadius}
                onChange={event => setHistoryRadius(event.target.value as 'all' | 'near' | 'wide')}
                className="rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-muted outline-none"
              >
                <option value="all">All radii</option>
                <option value="near">≤ 15 km</option>
                <option value="wide">&gt; 15 km</option>
              </select>
              <select
                aria-label="Filter report target depth"
                value={historyDepth}
                onChange={event => setHistoryDepth(event.target.value as 'all' | 'shallow' | 'deep')}
                className="rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-muted outline-none"
              >
                <option value="all">All depths</option>
                <option value="shallow">≤ 3,000 m</option>
                <option value="deep">&gt; 3,000 m</option>
              </select>
            </div>
          </div>
          <CardBody className="p-0">
            {filteredReports.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                <FileText className="mx-auto mb-2 h-8 w-8 text-muted/40" />
                No matching reports in local history.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredReports.map(item => (
                  <button
                    type="button"
                    key={item.id}
                    className="group flex w-full items-start justify-between p-4 text-left transition hover:bg-surface-secondary/50"
                    onClick={() => handleDownloadHistorical(item)}
                  >
                    <span className="flex gap-3">
                      <span className="mt-0.5 rounded-xl bg-primary/10 border border-primary/20 p-2 text-primary shrink-0">
                        <FileText className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block text-xs font-bold text-foreground transition group-hover:text-primary">
                          {item.title}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                          <Calendar className="h-3 w-3" />
                          <span>{item.date}</span>
                        </span>
                        <span className="mt-1.5 block text-[10px] text-muted font-mono">
                          {item.radius}km corridor &bull; {item.depth}m TD
                        </span>
                      </span>
                    </span>
                    <FileDown className="mt-1 h-4 w-4 text-muted transition group-hover:text-primary group-hover:scale-110" />
                  </button>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </ContentLayout>
  );
}
