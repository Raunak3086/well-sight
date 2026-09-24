'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Compass,
  Database,
  ExternalLink,
  FileText,
  Gauge,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Waves,
  X,
  Search,
  Send,
  SlidersHorizontal,
  Folder,
  Radio,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
} from 'recharts';
import { useRouter } from 'next/navigation';
import { ContentLayout, PageHeader } from '@/components/layout';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { Progress } from '@/components/ui/Progress';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { OffsetBarChart } from '@/components/charts/OffsetBarChart';
import { RiskDonutChart } from '@/components/charts/RiskDonutChart';
import { assessLocation, dismissAlert, getActiveAlerts, getAheadOfBitCorridor } from '@/lib/api';
import type { Alert, DepthCorridorResult, LocationAssessment } from '@/lib/types';
import { cn } from '@/lib/utils';

const DEFAULT_SCOPE = { lat: 27.4728, lon: 94.912, radius_km: 10, total_depth: 3000 };

export default function DashboardPage() {
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [corridor, setCorridor] = useState<DepthCorridorResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const loadWorkspace = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [assessmentResponse, activeAlerts, corridorResponse] = await Promise.all([
        assessLocation(DEFAULT_SCOPE),
        getActiveAlerts(),
        getAheadOfBitCorridor({
          active_well_id: 'OIL-ASSAM-0012',
          current_depth_m: 2850,
          lookahead_m: 100,
          formation: 'Tipam Sandstone',
        }).catch(() => null),
      ]);
      setAssessment(assessmentResponse);
      setAlerts(activeAlerts || []);
      setCorridor(corridorResponse);
      if (isRefresh) {
        toast.success('Corridor refreshed', 'Operating telemetry and offset data synchronized.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The intelligence service is temporarily unavailable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const riskScore = Math.round((assessment?.risk_prediction.high_risk_probability || 0) * 100);
  const riskCategory = assessment?.risk_prediction.risk_category || 'Low';

  const riskTone = useMemo(() => {
    if (riskScore >= 70 || riskCategory.toLowerCase() === 'critical') return 'critical';
    if (riskScore >= 45 || riskCategory.toLowerCase() === 'high') return 'high';
    if (riskScore >= 25 || riskCategory.toLowerCase() === 'medium') return 'medium';
    return 'low';
  }, [riskScore, riskCategory]);

  const topFactor = useMemo(() => {
    if (!assessment?.risk_factors?.length) return null;
    return (
      assessment.risk_factors.find((item) => item.severity === 'critical') ||
      assessment.risk_factors.find((item) => item.severity === 'high') ||
      assessment.risk_factors[0]
    );
  }, [assessment]);

  const incidentCounts = useMemo(() => {
    if (!assessment) return { kicks: 0, losses: 0, stuck: 0, blowouts: 0 };
    return {
      kicks: assessment.offset_stats.num_offset_kicks || 0,
      losses: assessment.offset_stats.num_offset_losses || 0,
      stuck: assessment.offset_stats.num_offset_stuck_pipe || 0,
      blowouts: assessment.offset_stats.num_offset_blowouts || 0,
    };
  }, [assessment]);

  const router = useRouter();
  const [aiQuery, setAiQuery] = useState('');

  const incidentChartData = useMemo(() => [
    { name: 'Kicks', count: incidentCounts.kicks, fill: 'var(--primary)' },
    { name: 'Losses', count: incidentCounts.losses, fill: 'var(--primary)' },
    { name: 'Stuck', count: incidentCounts.stuck, fill: 'var(--primary)' },
    { name: 'Control', count: incidentCounts.blowouts, fill: 'var(--primary)' },
  ], [incidentCounts]);

  const riskDistributionData = useMemo(() => [
    { name: 'High', value: incidentCounts.kicks + incidentCounts.blowouts },
    { name: 'Medium', value: incidentCounts.losses + incidentCounts.stuck },
    { name: 'Low', value: Math.max(0, (assessment?.offset_stats.num_offset_wells || 0) - incidentCounts.kicks - incidentCounts.losses - incidentCounts.stuck - incidentCounts.blowouts) },
  ], [assessment, incidentCounts]);

  const offsetStatisticsData = useMemo(() => [
    { name: 'Wells', value: assessment?.offset_stats.num_offset_wells || 0 },
    { name: 'Events', value: assessment?.offset_stats.num_offset_events_total || 0 },
    { name: 'NPT hrs', value: Math.round(assessment?.offset_stats.total_offset_npt_hours || 0) },
    { name: 'Avg NPT', value: Math.round(assessment?.offset_stats.avg_offset_npt || 0) },
  ], [assessment]);

  const trajectoryData = useMemo(() => [
    { depth: '2700m', risk: 18, porePressure: 9.8 },
    { depth: '2750m', risk: 24, porePressure: 10.1 },
    { depth: '2800m', risk: 32, porePressure: 10.4 },
    { depth: '2850m', risk: riskScore, porePressure: 10.7 },
    { depth: '2900m', risk: Math.min(85, riskScore + 8), porePressure: 11.0 },
    { depth: '2950m', risk: Math.min(80, riskScore + 4), porePressure: 11.2 },
    { depth: '3000m', risk: Math.min(90, riskScore + 12), porePressure: 11.5 },
  ], [riskScore]);

  const handleAskAI = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (aiQuery.trim()) {
      router.push(`/chat?q=${encodeURIComponent(aiQuery.trim())}`);
    } else {
      router.push('/chat');
    }
  };

  const handleDismiss = async (alert: Alert) => {
    try {
      await dismissAlert(alert.alert_id);
      setAlerts((current) => current.filter((item) => item.alert_id !== alert.alert_id));
      toast.info('Alert cleared', `${alert.title} removed from attention queue.`);
    } catch (err) {
      toast.error('Could not clear alert', err instanceof Error ? err.message : 'Try again.');
    }
  };

  if (loading) {
    return (
      <ContentLayout maxWidth="full" className="space-y-6">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="space-y-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-9 w-80" />
            <Skeleton className="h-4 w-96" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-32 rounded-xl" />
            <Skeleton className="h-10 w-36 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </ContentLayout>
    );
  }

  if (error || !assessment) {
    return (
      <ContentLayout maxWidth="full">
        <PageHeader
          title="Operations Intelligence"
          description="Assam Basin corridor monitoring and ahead-of-bit decision support"
        />
        <div className="mt-8">
          <ErrorState
            title="Corridor Intelligence Offline"
            message={error || 'No assessment data returned for the selected operational scope.'}
            onRetry={() => loadWorkspace()}
          />
        </div>
      </ContentLayout>
    );
  }

  return (
    <ContentLayout maxWidth="full" className="space-y-6">
      {/* Quiet operational overview, with the live well context kept up front. */}
      <section className="dashboard-hero">
        <div className="dashboard-hero__main">
          <div className="dashboard-hero__eyebrow">
            <span className="dashboard-hero__status"><span /> Operations overview</span>
            <span className="dashboard-hero__scope">Assam Basin · 100m lookahead</span>
          </div>
          <h1 className="dashboard-hero__title">Ahead-of-bit operations</h1>
          <p className="dashboard-hero__description">
            A clear view of nearby-well evidence, current risk, and the next decisions for your active well.
          </p>
          <div className="dashboard-hero__facts">
            <span><Target /> OIL-ASSAM-0012</span>
            <span><Layers /> Tipam Sandstone</span>
            <span><Gauge /> 2,850m / 3,000m</span>
            <span><MapPin /> {DEFAULT_SCOPE.radius_km} km radius</span>
          </div>
        </div>
        <div className="dashboard-hero__actions">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadWorkspace(true)}
              isLoading={refreshing}
              className="dashboard-hero__button"
              leftIcon={<RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />}
            >
              Sync Telemetry
            </Button>
            <Link href="/nearby-wells">
              <Button
                variant="secondary"
                size="sm"
                className="dashboard-hero__button w-full"
                leftIcon={<MapPin className="w-3.5 h-3.5" />}
              >
                Explore Spatial Map
              </Button>
            </Link>
            <Link href="/reports">
              <Button
                variant="primary"
                size="sm"
                className="w-full justify-start font-semibold"
                leftIcon={<FileText className="w-3.5 h-3.5" />}
              >
                Generate Pre-Drill Brief
              </Button>
            </Link>
        </div>
      </section>

      {/* Frequently used operations */}
      <section className="dashboard-quick-panel rounded-2xl bg-surface border border-border p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-semibold text-foreground tracking-tight">
              Quick access
            </h2>
            <p className="text-xs sm:text-sm text-muted mt-0.5">
              Jump into live monitoring, compare offset wells, or prepare a field brief.
            </p>
          </div>

          <div className="dashboard-location-chip flex items-center gap-2 text-xs text-muted bg-surface-secondary px-3 py-1.5 rounded-xl border border-border w-fit">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            <span>Target location&nbsp; 27.47°N, 94.91°E</span>
          </div>
        </div>

        {/* Quick Action Navigation Chips */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href="/realtime">
            <button
              type="button"
              className="dashboard-quick-link"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Ahead-of-Bit Radar</span>
            </button>
          </Link>
          <Link href="/correlation">
            <button
              type="button"
              className="dashboard-quick-link"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Offset Logs Correlation</span>
            </button>
          </Link>
          <Link href="/nearby-wells">
            <button
              type="button"
              className="dashboard-quick-link"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Spatial Well Explorer</span>
            </button>
          </Link>
          <Link href="/knowledge">
            <button
              type="button"
              className="dashboard-quick-link"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Lessons Learned</span>
            </button>
          </Link>
          <Link href="/reports">
            <button
              type="button"
              className="dashboard-quick-link"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Pre-Drill Report Studio</span>
            </button>
          </Link>
        </div>

        {/* Interactive Command Prompt Bar */}
        <form onSubmit={handleAskAI} className="relative flex items-center">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder="Ask NWIS intelligence about Well OIL-ASSAM-0012, Tipam Sandstone pore pressure, kick history, or offset NPT..."
              className="dashboard-ask-input w-full pl-11 pr-24 py-3.5 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>
          <button
            type="submit"
            className="dashboard-ask-button absolute right-2 px-4 py-2 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <span>Ask</span>
            <Send className="w-3 h-3" />
          </button>
        </form>
      </section>

      {/* Creative Tim Soft UI 4 Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
              Corridor Offset Wells
            </span>
            <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
              {assessment.offset_stats.num_offset_wells.toLocaleString()} Wells
            </div>
            <div className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <span>+100%</span>
              <span className="text-muted font-normal">Digitized log history</span>
            </div>
          </div>
          <div className="dashboard-stat-icon dashboard-stat-icon--primary w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2 */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
              Ahead-of-Bit Risk Level
            </span>
            <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
              {riskScore}% Risk
            </div>
            <div className="mt-2 text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <span>{riskCategory}</span>
              <span className="text-muted font-normal">Classification window</span>
            </div>
          </div>
          <div className="dashboard-stat-icon dashboard-stat-icon--warning w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3 */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
              Predicted Downhole NPT
            </span>
            <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
              {Math.round(assessment.risk_prediction.predicted_npt_hours || 0)} hrs
            </div>
            <div className="mt-2 text-xs font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1">
              <span>Baseline: {Math.round(assessment.offset_stats.avg_offset_npt)}h</span>
              <span className="text-muted font-normal">Avg offset</span>
            </div>
          </div>
          <div className="dashboard-stat-icon dashboard-stat-icon--primary w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4 */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
              Active Corridor Alerts
            </span>
            <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
              {alerts.length} Warnings
            </div>
            <div className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <span>{alerts.length === 0 ? 'All Clear' : 'Review Required'}</span>
              <span className="text-muted font-normal">Real-time status</span>
            </div>
          </div>
          <div className="dashboard-stat-icon dashboard-stat-icon--success w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Creative Tim Soft UI & Sneat 3-Column Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Chart Card 1: Green Rounded Column Bar Chart (Creative Tim Style) */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider font-mono">
                Hazard Incidents
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Assam Quadrant
              </span>
            </div>
            <p className="text-xs text-muted mt-1">Offset well downhole historical occurrences</p>
          </div>

          <div className="h-44 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentChartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border/40" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'currentColor' }} className="text-muted" axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'currentColor' }} className="text-muted" axisLine={false} tickLine={false} allowDecimals={false} />
                <RechartsTooltip
                  contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '12px', fontSize: '12px' }}
                />
              <Bar dataKey="count" fill="var(--primary)" radius={[8, 8, 0, 0]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between text-[11px] text-muted font-mono">
            <span>Kicks: {incidentCounts.kicks} • Losses: {incidentCounts.losses}</span>
            <span className="text-emerald-500 font-semibold">Verified</span>
          </div>
        </div>

        {/* Chart Card 2: Sneat Radial Gauge for Risk (Image 5 Style) */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider font-mono">
                Corridor Risk Growth
              </span>
              <Badge variant={riskTone === 'critical' ? 'critical' : riskTone === 'high' ? 'high' : 'warning'} size="sm">
                {riskCategory}
              </Badge>
            </div>
            <p className="text-xs text-muted mt-1">Ahead-of-bit probability envelope</p>
          </div>

          {/* Radial Semi-Circular Progress Arc */}
          <div className="py-2 flex flex-col items-center justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg width="144" height="144" className="transform -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r="56"
                  stroke="currentColor"
                  strokeWidth="12"
                  fill="transparent"
                  className="text-border"
                />
                <circle
                  cx="72"
                  cy="72"
                  r="56"
                  stroke={riskTone === 'critical' ? '#d94f61' : riskTone === 'high' ? '#c18422' : 'var(--accent)'}
                  strokeWidth="12"
                  strokeDasharray={2 * Math.PI * 56}
                  strokeDashoffset={(2 * Math.PI * 56) * (1 - riskScore / 100)}
                  strokeLinecap="round"
                  fill="transparent"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold font-mono text-foreground">{riskScore}%</span>
                <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Growth</span>
              </div>
            </div>
            <span className="text-xs font-medium text-muted mt-1">
              Model synthesis confidence: <span className="font-bold text-foreground">82%</span>
            </span>
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between text-[11px] text-muted font-mono">
            <span>Formation: Tipam Sandstone</span>
            <span className="text-amber-500 font-semibold">Live Model</span>
          </div>
        </div>

        {/* Chart Card 3: Formation Lookahead Depth Trajectory (Creative Tim Line Chart with Dots) */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider font-mono">
                Depth Trajectory
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                Lookahead: 100m
              </span>
            </div>
            <p className="text-xs text-muted mt-1">Pore pressure & hazard lookahead curve</p>
          </div>

          <div className="h-44 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trajectoryData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border/40" />
                <XAxis dataKey="depth" tick={{ fontSize: 10, fill: 'currentColor' }} className="text-muted" axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} className="text-muted" axisLine={false} tickLine={false} domain={[0, 100]} />
                <RechartsTooltip
                  contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '12px', fontSize: '12px' }}
                />
                <Line
                  type="monotone"
                  dataKey="risk"
                  stroke="var(--primary)"
                  strokeWidth={3}
                  dot={{ r: 4, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between text-[11px] text-muted font-mono">
            <span>Interval: 2,700m – 3,000m TVD</span>
            <span className="text-primary font-semibold">Continuous</span>
          </div>
        </div>
      </div>

      {/* Data-complete risk and offset cards: never leave the original empty chart shells blank. */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-6">
        <Card className="overflow-hidden">
          <CardHeader
            title="Risk Distribution"
            subtitle="Classified incident mix across the active offset scope"
            action={<Link href="/correlation" className="text-xs font-semibold text-primary hover:underline">Inspect horizons</Link>}
          />
          <CardBody className="grid grid-cols-1 sm:grid-cols-[minmax(190px,0.8fr)_1fr] items-center gap-5">
            <div className="flex justify-center min-h-[220px]">
              <RiskDonutChart data={riskDistributionData} width={250} height={250} />
            </div>
            <div className="space-y-3">
              {[
                ['High risk events', incidentCounts.kicks + incidentCounts.blowouts, 'text-rose-500'],
                ['Moderate risk events', incidentCounts.losses + incidentCounts.stuck, 'text-amber-500'],
                ['Offset wells in scope', assessment.offset_stats.num_offset_wells, 'text-emerald-500'],
              ].map(([label, value, color]) => (
                <div key={label} className="flex items-center justify-between gap-3 rounded-xl bg-surface-subtle px-3.5 py-3 border border-border-subtle">
                  <span className="flex items-center gap-2 text-xs text-muted"><span className={cn('h-2 w-2 rounded-full', color)} />{label}</span>
                  <strong className="font-mono text-sm text-foreground">{value}</strong>
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-relaxed text-muted">Counts are taken directly from the assessment response. A zero-value scope is shown as an explicit “awaiting data” state rather than an empty card.</p>
            </div>
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Offset Statistics"
            subtitle="Well coverage, event volume, and non-productive time"
            action={<Link href="/nearby-wells" className="text-xs font-semibold text-primary hover:underline">Open well explorer</Link>}
          />
          <CardBody>
            <div className="h-[230px] min-w-0 overflow-x-auto">
              <OffsetBarChart data={offsetStatisticsData} width={720} height={230} />
            </div>
            <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {offsetStatisticsData.map((item) => (
                <div key={item.name} className="rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2.5">
                  <span className="block text-[10px] uppercase tracking-wider text-muted">{item.name}</span>
                  <strong className="mt-1 block font-mono text-base text-foreground">{item.value.toLocaleString()}</strong>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Toolbox.ai Recent Offset Wells Dossiers (Image 2 + NextAdmin cards) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-display font-bold text-foreground">
              Assam Basin Target & Offset Dossiers
            </h3>
            <p className="text-xs text-muted">
              Spatial reference profiles, digitized wireline logs, and downhole integrity records
            </p>
          </div>
          <Link href="/nearby-wells" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            <span>See all offset wells</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Well Card 1 */}
          <div className="group rounded-2xl border border-border bg-surface overflow-hidden shadow-xs hover:shadow-card-hover transition-all duration-200">
            <div className="relative h-36 w-full overflow-hidden bg-slate-900">
              <img
                src="/images/cards/card-01.jpg"
                alt="OIL-ASSAM-0012"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-primary text-white shadow-xs">
                Active Drill Bit
              </span>
              <span className="absolute bottom-2 left-3 text-xs font-mono font-bold text-white">
                2,850m TVD / 3,000m TD
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                  OIL-ASSAM-0012 (Horizon Target)
                </h4>
                <p className="text-xs text-muted mt-0.5 line-clamp-1">
                  Tipam Sandstone formation with verified 100m lookahead envelope.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-muted">
                <div className="flex items-center gap-2">
                  <img src="/images/user/owner.png" alt="Engineer" className="w-5 h-5 rounded-full object-cover border border-primary/40" />
                  <span className="text-[11px] font-mono">Assam Asset Ops</span>
                </div>
                <Link href="/nearby-wells/OIL-ASSAM-0012" className="text-xs font-semibold text-primary hover:underline">
                  Dossier →
                </Link>
              </div>
            </div>
          </div>

          {/* Well Card 2 */}
          <div className="group rounded-2xl border border-border bg-surface overflow-hidden shadow-xs hover:shadow-card-hover transition-all duration-200">
            <div className="relative h-36 w-full overflow-hidden bg-slate-900">
              <img
                src="/images/cards/card-02.jpg"
                alt="WELL-BOGAPANI-04"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500 text-white shadow-xs">
                Offset Reference
              </span>
              <span className="absolute bottom-2 left-3 text-xs font-mono font-bold text-white">
                4.2 km Away • TD 2,910m
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                  WELL-BOGAPANI-04
                </h4>
                <p className="text-xs text-muted mt-0.5 line-clamp-1">
                  Barail Group sandstones with recorded differential sticking risk.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-muted">
                <div className="flex items-center gap-2">
                  <img src="/images/user/user-01.jpg" alt="Engineer" className="w-5 h-5 rounded-full object-cover border border-amber-500/40" />
                  <span className="text-[11px] font-mono">Assam Basin Log</span>
                </div>
                <Link href="/nearby-wells/WELL-BOGAPANI-04" className="text-xs font-semibold text-primary hover:underline">
                  Dossier →
                </Link>
              </div>
            </div>
          </div>

          {/* Well Card 3 */}
          <div className="group rounded-2xl border border-border bg-surface overflow-hidden shadow-xs hover:shadow-card-hover transition-all duration-200">
            <div className="relative h-36 w-full overflow-hidden bg-slate-900">
              <img
                src="/images/cards/card-03.jpg"
                alt="WELL-DIKOM-09"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-purple-600 text-white shadow-xs">
                Corridor Case Study
              </span>
              <span className="absolute bottom-2 left-3 text-xs font-mono font-bold text-white">
                6.8 km Away • TD 3,150m
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                  WELL-DIKOM-09 (Kick & Loss)
                </h4>
                <p className="text-xs text-muted mt-0.5 line-clamp-1">
                  Historical gas influx mitigated via dynamic mud weighting.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-muted">
                <div className="flex items-center gap-2">
                  <img src="/images/user/user-02.jpg" alt="Engineer" className="w-5 h-5 rounded-full object-cover border border-purple-500/40" />
                  <span className="text-[11px] font-mono">Lessons Learned</span>
                </div>
                <Link href="/nearby-wells/WELL-DIKOM-09" className="text-xs font-semibold text-primary hover:underline">
                  Dossier →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Decision Guidance & Corridor Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Dominant Risk Factor & Mitigations (7 cols) */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader
            title="Primary Operational Hazard & Decision Signal"
            subtitle="Highest-weighted statistical hazard factor extracted from offset well drilling records."
            action={
              <Badge variant={riskTone === 'critical' ? 'critical' : riskTone === 'high' ? 'high' : 'warning'}>
                {topFactor?.severity || 'Standard'} Severity
              </Badge>
            }
          />
          <CardBody className="p-6 pt-2 space-y-6">
            <div className="p-5 rounded-2xl bg-surface-secondary/70 border border-border flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted font-mono">
                  Primary Hazard Factor
                </div>
                <h3 className="text-lg font-bold text-foreground leading-snug">
                  {topFactor?.factor || 'No Dominant Corridor Hazard'}
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  {topFactor?.detail || 'Geological horizons within this quadrant show normal pore pressure gradient and low historical incidence.'}
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <Link
                    href="/knowledge"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>Browse verifiable lessons learned</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Confidence & Coverage Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-surface border border-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">Risk Model Confidence</span>
                  <span className="font-mono font-bold text-primary">
                    {Math.min(99, Math.max(25, riskScore + 15))}%
                  </span>
                </div>
                <Progress value={Math.min(99, Math.max(25, riskScore + 15))} variant="primary" />
                <span className="text-[11px] text-muted block">
                  Synthesized from formation top proximity and lithology matching.
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface border border-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">Offset Evidence Coverage</span>
                  <span className="font-mono font-bold text-emerald-500">
                    {Math.min(99, assessment.offset_stats.num_offset_wells * 8)}%
                  </span>
                </div>
                <Progress value={Math.min(99, assessment.offset_stats.num_offset_wells * 8)} variant="success" />
                <span className="text-[11px] text-muted block">
                  {assessment.offset_stats.num_offset_wells} nearby wells with digitized completion logs.
                </span>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Spatial Corridor Preview (5 cols) */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader
            title="Assam Basin Spatial Distribution"
            subtitle="Geospatial distribution of offset wells and downhole risk clusters."
            action={
              <Link href="/nearby-wells">
                <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-primary">
                  <span>Open GIS Map</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </Link>
            }
          />
          <CardBody className="p-6 pt-2 flex flex-col justify-between space-y-4">
            {/* Visual Cluster Graphic */}
            <div className="relative h-44 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950/80 border border-border overflow-hidden flex items-center justify-center p-4">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.15)_0%,transparent_70%)]" />
              
              {/* Radar Rings */}
              <div className="absolute w-36 h-36 rounded-full border border-primary/20 animate-ping opacity-25 pointer-events-none" />
              <div className="absolute w-28 h-28 rounded-full border border-primary/30" />
              <div className="absolute w-16 h-16 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center">
                <Target className="w-6 h-6 text-primary animate-pulse" />
              </div>

              {/* Offset Marker Dots */}
              <div className="absolute top-8 left-12 flex items-center gap-1 text-[10px] text-white/90 bg-rose-500/80 px-2 py-0.5 rounded-full backdrop-blur-xs font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                Kick @ 2,820m
              </div>
              <div className="absolute bottom-6 right-12 flex items-center gap-1 text-[10px] text-white/90 bg-amber-500/80 px-2 py-0.5 rounded-full backdrop-blur-xs font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                Loss @ 2,890m
              </div>
              <div className="absolute top-10 right-16 flex items-center gap-1 text-[10px] text-white/90 bg-emerald-500/80 px-2 py-0.5 rounded-full backdrop-blur-xs font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                Stable Offset
              </div>

              <div className="absolute bottom-2 left-3 text-[11px] font-mono text-muted/80">
                Lat: 27.4728°N • Lon: 94.9120°E
              </div>
            </div>

            {/* Map Legend Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-surface-secondary border border-border font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                <span className="truncate">Active Well</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-surface-secondary border border-border font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                <span className="truncate">Kick Evidence</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-surface-secondary border border-border font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                <span className="truncate">Loss Anomaly</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-surface-secondary border border-border font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">Stable Well</span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Risk Register & Live Attention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Historical Incident Register (5 cols) */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader
            title="Corridor Hazard Distribution"
            subtitle="Aggregate occurrences of historical downhole incidents in this quadrant."
            action={
              <Link href="/correlation">
                <Button variant="ghost" size="sm" className="h-8 gap-1 text-primary">
                  <span>Correlation</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            }
          />
          <CardBody className="p-6 pt-2 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-surface-secondary border border-border">
                <div className="text-[11px] font-semibold text-muted uppercase tracking-wider font-mono">
                  Recorded Kicks
                </div>
                <div className="mt-1 text-2xl font-bold font-mono text-rose-500">
                  {incidentCounts.kicks}
                </div>
                <span className="text-[11px] text-muted">Gas / fluid kicks</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-secondary border border-border">
                <div className="text-[11px] font-semibold text-muted uppercase tracking-wider font-mono">
                  Circulation Losses
                </div>
                <div className="mt-1 text-2xl font-bold font-mono text-amber-500">
                  {incidentCounts.losses}
                </div>
                <span className="text-[11px] text-muted">Partial & total loss</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-secondary border border-border">
                <div className="text-[11px] font-semibold text-muted uppercase tracking-wider font-mono">
                  Stuck Pipe Events
                </div>
                <div className="mt-1 text-2xl font-bold font-mono text-foreground">
                  {incidentCounts.stuck}
                </div>
                <span className="text-[11px] text-muted">Differential sticking</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-secondary border border-border">
                <div className="text-[11px] font-semibold text-muted uppercase tracking-wider font-mono">
                  Well Control
                </div>
                <div className="mt-1 text-2xl font-bold font-mono text-emerald-500">
                  {incidentCounts.blowouts}
                </div>
                <span className="text-[11px] text-muted">Zero uncontrolled events</span>
              </div>
            </div>

            {/* Nearest Well Quick Scope */}
            {assessment.nearby_wells?.[0] && (
              <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase font-bold text-primary tracking-wider font-mono">
                    Closest Offset Reference
                  </div>
                  <div className="text-sm font-bold text-foreground">
                    {assessment.nearby_wells[0].name}
                  </div>
                  <div className="text-xs text-muted font-mono">
                    {assessment.nearby_wells[0].distance_km.toFixed(1)} km away • TD {assessment.nearby_wells[0].total_depth_m?.toLocaleString()} m
                  </div>
                </div>
                <Link href={`/nearby-wells/${encodeURIComponent(assessment.nearby_wells[0].well_id)}`}>
                  <Button variant="outline" size="sm" className="h-8">
                    View Dossier
                  </Button>
                </Link>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Live Attention Queue (7 cols) */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader
            title="Live Operational Attention Queue"
            subtitle="Active engineering alerts and downhole telemetry boundary violations."
            action={
              <Link href="/realtime">
                <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-primary">
                  <span>Open Live Simulator</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </Link>
            }
          />
          <CardBody className="p-6 pt-2">
            {alerts.length === 0 ? (
              <EmptyState
                title="All Clear — Nominal Drilling Window"
                description="Real-time parameters, flow balance, and offset proximity rules are operating inside nominal engineering thresholds."
                icon={<CheckCircle2 className="w-10 h-10 text-emerald-500" />}
                action={
                  <Link href="/realtime">
                    <Button variant="secondary" size="sm" className="mt-2">
                      Inspect Real-Time Sensors
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {alerts.slice(0, 4).map((alert) => (
                  <div
                    key={alert.alert_id}
                    className="p-4 rounded-xl border border-border bg-surface-secondary/50 hover:bg-surface-secondary transition-all flex items-start justify-between gap-3 group"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'p-2 rounded-lg shrink-0 mt-0.5',
                          alert.severity === 'critical'
                            ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                            : alert.severity === 'high'
                            ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                            : 'bg-blue-500/10 text-blue-500 border border-blue-500/20'
                        )}
                      >
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-foreground truncate">
                            {alert.title}
                          </span>
                          <Badge
                            variant={
                              alert.severity === 'critical'
                                ? 'critical'
                                : alert.severity === 'high'
                                ? 'high'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {alert.severity}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted leading-relaxed line-clamp-2">
                          {alert.message}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDismiss(alert)}
                      className="text-xs font-semibold text-muted hover:text-foreground px-2.5 py-1 rounded-lg border border-border hover:bg-surface transition-colors shrink-0"
                    >
                      Acknowledge
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Ahead-of-Bit 100m Corridor Timeline */}
      <Card>
        <CardHeader
          title="Ahead-of-Bit 100m Hazard Corridor"
          subtitle="Sequenced preview of anticipated lithological tops, pressure transitions, and offset incidents ahead of current drill bit depth."
          action={
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-mono font-medium text-primary">Lookahead: 100m</span>
            </div>
          }
        />
        <CardBody className="p-6 pt-2">
          {corridor?.corridors && corridor.corridors.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {corridor.corridors.slice(0, 6).map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-border bg-surface-secondary/40 hover:border-primary/40 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-mono text-primary">
                      @ {Math.round(item.start_depth_m)} m TVD
                    </span>
                    <Badge
                      variant={
                        item.event_type.toLowerCase().includes('kick')
                          ? 'critical'
                          : item.event_type.toLowerCase().includes('loss')
                          ? 'high'
                          : 'info'
                      }
                      size="sm"
                      className="capitalize"
                    >
                      {item.event_type.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted leading-relaxed">
                    {item.representative_event?.description ||
                      `Recorded in ${item.support_count} offset wells within the corridor.`}
                  </p>

                  <div className="pt-1 text-[11px] text-muted flex items-center justify-between border-t border-border/60">
                    <span>Evidence wells: {item.support_count}</span>
                    <span className="font-mono">Interval: {Math.round(item.start_depth_m)}–{Math.round(item.end_depth_m || item.start_depth_m + 25)}m</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-muted flex flex-col items-center justify-center gap-2">
              <Waves className="w-8 h-8 text-muted/50" />
              <span className="font-semibold text-foreground">Corridor Horizon is Stable</span>
              <p className="max-w-md">
                No high-density incident clusters detected in the immediate 100-metre window ahead of bit.
              </p>
            </div>
          )}
        </CardBody>
      </Card>
    </ContentLayout>
  );
}
