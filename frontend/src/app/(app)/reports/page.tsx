'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  FileDown,
  FileText,
  History,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
  ArrowRight,
  Info,
} from 'lucide-react';
import { ContentLayout, PageHeader } from '@/components/layout';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Progress } from '@/components/ui/Progress';
import { useToast } from '@/components/ui/Toast';
import { assessLocation, generateReport } from '@/lib/api';
import type { LocationAssessment } from '@/lib/types';
import { cn } from '@/lib/utils';

interface ReportHistoryItem {
  id: string;
  title: string;
  date: string;
  lat: number;
  lon: number;
  radius: number;
  depth: number;
}

const REPORT_SECTIONS = [
  { label: 'Executive Summary', detail: 'Corridor risk posture, geological confidence score, and operational summary.' },
  { label: 'Offset Evidence & Similarity', detail: 'Offset wells within radius, event density, and 6-pillar similarity metrics.' },
  { label: 'Formation Outlook', detail: 'Predicted formation tops, lithology columns, and depth-aligned horizons.' },
  { label: 'Downhole Hazard Register', detail: 'Historical kick, loss, stuck pipe, and pressure anomaly breakdown.' },
  { label: 'Operational Pressure Window', detail: 'Safe mud weight margin, pore pressure, and fracture gradient envelope.' },
  { label: 'Casing & Well Control Review', detail: 'Casing shoe setting depths, blowout preventer ratings, and contingency plans.' },
  { label: 'Engineering Mitigation Playbook', detail: 'Evidence-backed drilling practices, trip speed limits, and remedial protocols.' },
];

export default function ReportsPage() {
  const [lat, setLat] = useState('27.4728');
  const [lon, setLon] = useState('94.912');
  const [radius, setRadius] = useState('15');
  const [depth, setDepth] = useState('3500');
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [reports, setReports] = useState<ReportHistoryItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'near' | 'deep'>('all');
  const { toast } = useToast();

  useEffect(() => {
    try {
      const stored = localStorage.getItem('nwis_recent_reports');
      if (stored) setReports(JSON.parse(stored));
    } catch {
      setReports([]);
    }
  }, []);

  const filteredReports = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return reports.filter((item) => {
      const text = `${item.title} ${item.lat} ${item.lon}`.toLowerCase();
      const matchesQuery = !normalized || text.includes(normalized);
      const matchesScope =
        scope === 'all' || (scope === 'near' ? item.radius <= 15 : item.depth > 3000);
      return matchesQuery && matchesScope;
    });
  }, [query, reports, scope]);

  function persistReport(params: { lat: number; lon: number; radius_km: number; total_depth: number }) {
    const report: ReportHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `Pre-Drill Brief (${params.lat.toFixed(2)}°N, ${params.lon.toFixed(2)}°E)`,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      lat: params.lat,
      lon: params.lon,
      radius: params.radius_km,
      depth: params.total_depth,
    };
    const next = [report, ...reports].slice(0, 12);
    setReports(next);
    try {
      localStorage.setItem('nwis_recent_reports', JSON.stringify(next));
    } catch {
      // Ignore
    }
  }

  async function buildReport() {
    setGenerating(true);
    setError(null);
    const params = { lat: Number(lat), lon: Number(lon), radius_km: Number(radius), total_depth: Number(depth) };
    if (![params.lat, params.lon, params.radius_km, params.total_depth].every(Number.isFinite)) {
      setError('Please enter valid numeric values for latitude, longitude, radius, and target depth.');
      setGenerating(false);
      return;
    }
    if (
      params.lat < -90 ||
      params.lat > 90 ||
      params.lon < -180 ||
      params.lon > 180 ||
      params.radius_km <= 0 ||
      params.total_depth <= 0
    ) {
      setError('Check parameter bounds: latitude [-90, 90], longitude [-180, 180], radius and depth must be positive.');
      setGenerating(false);
      return;
    }

    try {
      const [location] = await Promise.all([assessLocation(params), generateReport(params)]);
      setAssessment(location);
      persistReport(params);
      toast.success('Pre-drill brief compiled', 'PDF generation complete. Download initiated in your browser.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The pre-drill report engine could not complete this brief.');
      toast.error('Brief generation failed', err instanceof Error ? err.message : 'Check inputs.');
    } finally {
      setGenerating(false);
    }
  }

  async function regenerate(report: ReportHistoryItem) {
    setGenerating(true);
    setError(null);
    try {
      const params = { lat: report.lat, lon: report.lon, radius_km: report.radius, total_depth: report.depth };
      const [location] = await Promise.all([assessLocation(params), generateReport(params)]);
      setAssessment(location);
      setLat(String(report.lat));
      setLon(String(report.lon));
      setRadius(String(report.radius));
      setDepth(String(report.depth));
      toast.success('Brief regenerated', `Pre-drill brief for ${report.title} updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate this brief.');
    } finally {
      setGenerating(false);
    }
  }

  const riskScore = Math.round((assessment?.risk_prediction?.high_risk_probability || 0) * 100);
  const confidence = assessment
    ? Math.min(98, 45 + (assessment.offset_stats?.num_offset_wells || 0) * 4)
    : 0;

  return (
    <ContentLayout maxWidth="full" className="space-y-6">
      {/* Top Header */}
      <PageHeader
        title="Pre-Drill Risk Report Studio"
        description="Transform offset well data, geological top predictions, downhole hazards, and pore pressure windows into a field-ready technical brief."
        kicker="eRTMAC Intelligence / Brief Generator"
        badge={
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
            <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
            <span>PDF Engineering Brief v2.6</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              onClick={buildReport}
              isLoading={generating}
              leftIcon={<FileDown className="w-4 h-4" />}
            >
              Generate Pre-Drill Brief
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="danger" title="Report Generation Error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* KPI StatCards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Offset Wells in Scope"
          value={assessment ? assessment.offset_stats?.num_offset_wells?.toString() || '0' : '—'}
          subtitle={assessment ? `Within ${radius} km radius` : 'Awaiting scope analysis'}
          icon={<Target className="w-5 h-5 text-primary" />}
        />

        <StatCard
          title="Corridor Risk Posture"
          value={assessment ? `${riskScore}%` : '—'}
          subtitle={assessment ? `${assessment.risk_prediction?.risk_category} risk category` : 'Awaiting execution'}
          icon={<ShieldAlert className={cn('w-5 h-5', riskScore > 60 ? 'text-rose-500' : 'text-amber-500')} />}
          trend={
            assessment
              ? {
                  value: assessment.risk_prediction?.risk_category,
                  direction: riskScore > 50 ? 'up' : 'down',
                  positiveIsGood: false,
                }
              : undefined
          }
        />

        <StatCard
          title="Geological Confidence"
          value={assessment ? `${confidence}%` : '—'}
          subtitle="Derived from spatial well density"
          icon={<Compass className="w-5 h-5 text-emerald-500" />}
        />

        <StatCard
          title="Brief Structure"
          value={`${REPORT_SECTIONS.length} Sections`}
          subtitle="Full well-control sequence"
          icon={<FileText className="w-5 h-5 text-purple-500" />}
        />
      </div>

      {/* Scope Configuration & Report Blueprint */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Scope Definition (6 cols) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader
            title="01 / Define Assessment Envelope"
            subtitle="The spatial coordinate and target depth drive offset selection, formation tops, and PDF contents."
            action={
              <Badge variant="info">Target Scope</Badge>
            }
          />
          <CardBody className="p-6 pt-2 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Latitude (°N)"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="27.4728"
              />
              <Input
                label="Longitude (°E)"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                placeholder="94.912"
              />
              <Input
                label="Search Radius (km)"
                type="number"
                min="1"
                max="100"
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                placeholder="15"
              />
              <Input
                label="Target True Depth (m)"
                type="number"
                step="100"
                value={depth}
                onChange={(e) => setDepth(e.target.value)}
                placeholder="3500"
              />
            </div>

            {/* Quick Regional Preset Bar */}
            <div className="p-4 rounded-xl bg-surface-secondary border border-border flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-foreground block">
                  Recommended Regional Preset
                </span>
                <span className="text-[11px] text-muted block">
                  Assam Basin • 15 km Radius • 3,500 m TD • Tipam Sandstone
                </span>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setLat('27.4728');
                  setLon('94.912');
                  setRadius('15');
                  setDepth('3500');
                }}
              >
                Apply Preset
              </Button>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-border">
              <span className="text-xs text-muted">
                Generates a comprehensive PDF document for drilling review.
              </span>
              <Button
                variant="primary"
                onClick={buildReport}
                isLoading={generating}
                leftIcon={<Download className="w-4 h-4" />}
              >
                {generating ? 'Building Brief...' : 'Compile Brief'}
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Right: Report Architecture (6 cols) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader
            title="02 / Engineering Brief Architecture"
            subtitle="Every generated pre-drill document follows a standard engineering sequence."
            action={
              <Badge variant="success">7 Standard Sections</Badge>
            }
          />
          <CardBody className="p-6 pt-2 space-y-3">
            <div className="space-y-2">
              {REPORT_SECTIONS.map((sec, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-surface-secondary/50 border border-border/60 flex items-start gap-3"
                >
                  <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold">
                    {idx + 1}
                  </div>
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <span className="text-xs font-bold text-foreground block">{sec.label}</span>
                    <span className="text-[11px] text-muted block leading-snug">{sec.detail}</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Assessment Readout if generated */}
      {assessment && (
        <Card>
          <CardHeader
            title="Pre-Drill Assessment Synthesis"
            subtitle="Corridor parameters synthesized into this brief."
            action={
              <Badge variant={riskScore > 60 ? 'critical' : 'warning'}>
                {assessment.risk_prediction?.risk_category} Posture
              </Badge>
            }
          />
          <CardBody className="p-6 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-surface-secondary border border-border">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
                  Dominant Hazard Driver
                </span>
                <div className="mt-1 text-sm font-bold text-foreground truncate">
                  {assessment.risk_factors?.[0]?.factor || 'Normal Corridor'}
                </div>
                <span className="text-[11px] text-muted mt-0.5 block truncate">
                  {assessment.risk_factors?.[0]?.detail || 'No high severity offset incident'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface-secondary border border-border">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
                  Offset Incident Density
                </span>
                <div className="mt-1 text-xl font-bold font-mono text-foreground">
                  {(assessment.offset_stats?.num_offset_kicks || 0) +
                    (assessment.offset_stats?.num_offset_losses || 0) +
                    (assessment.offset_stats?.num_offset_stuck_pipe || 0)}{' '}
                  events
                </div>
                <span className="text-[11px] text-muted mt-0.5 block">
                  Across {assessment.offset_stats?.num_offset_wells || 0} offset wells
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface-secondary border border-border">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
                  Corridor Average NPT
                </span>
                <div className="mt-1 text-xl font-bold font-mono text-purple-500">
                  {Math.round(assessment.offset_stats?.avg_offset_npt || 0)} hrs
                </div>
                <span className="text-[11px] text-muted mt-0.5 block">
                  Historical non-productive time
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface-secondary border border-border">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
                  Nearest Offset Reference
                </span>
                <div className="mt-1 text-sm font-bold text-foreground truncate">
                  {assessment.nearby_wells?.[0]?.name || 'OIL Offset'}
                </div>
                <span className="text-[11px] text-muted mt-0.5 block font-mono">
                  {assessment.nearby_wells?.[0]?.distance_km.toFixed(1)} km from wellhead
                </span>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Recent Briefs History */}
      <Card>
        <CardHeader
          title="Generated Pre-Drill Briefs Archive"
          subtitle="Recent briefs stored locally for fast re-evaluation and review."
          action={
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-muted">{filteredReports.length} briefs in library</span>
            </div>
          }
        />
        <CardBody className="p-6 pt-2 space-y-4">
          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search coordinates or title..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-surface border border-border text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                  scope === 'all'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-surface-secondary text-muted hover:text-foreground'
                )}
              >
                All Briefs
              </button>
              <button
                type="button"
                onClick={() => setScope('near')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                  scope === 'near'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-surface-secondary text-muted hover:text-foreground'
                )}
              >
                Near Scope (≤15 km)
              </button>
              <button
                type="button"
                onClick={() => setScope('deep')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                  scope === 'deep'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-surface-secondary text-muted hover:text-foreground'
                )}
              >
                Deep Targets (&gt;3,000 m)
              </button>
            </div>
          </div>

          {/* Reports Table / List */}
          {filteredReports.length === 0 ? (
            <EmptyState
              title="No Saved Pre-Drill Briefs"
              description="Compile a new brief using the scope panel above to generate and archive your first engineering dossier."
              icon={<FileText className="w-8 h-8 text-muted" />}
              action={
                <Button variant="secondary" size="sm" onClick={buildReport}>
                  Compile New Brief
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-surface">
              {filteredReports.map((report) => (
                <div
                  key={report.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-secondary/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-foreground truncate">
                        {report.title}
                      </div>
                      <div className="text-[11px] text-muted font-mono flex items-center gap-2 flex-wrap">
                        <span>{report.date}</span>
                        <span>•</span>
                        <span>{report.radius} km radius</span>
                        <span>•</span>
                        <span>{report.depth.toLocaleString()} m TD</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => regenerate(report)}
                      isLoading={generating}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                    >
                      Regenerate
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </ContentLayout>
  );
}
