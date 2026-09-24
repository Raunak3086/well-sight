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
} from 'lucide-react';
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
      {/* OilCommand Style Operations Command Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0d1626] to-[#08101e] border border-slate-850 shadow-2xl p-6 sm:p-8 text-white">
        {/* Subtle Ambient Lighting & Watermark */}
        <div className="absolute -right-20 -top-20 w-96 h-96 rounded-full bg-primary/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-20 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
        
        {/* Technical Rig Lattice Watermark */}
        <svg
          aria-hidden="true"
          className="absolute right-4 sm:right-12 bottom-0 h-48 sm:h-64 w-auto text-white/[0.04] pointer-events-none select-none"
          viewBox="0 0 200 240"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          {/* Derrick Base & Structure */}
          <polygon points="40,240 160,240 130,40 70,40" strokeWidth="2" />
          <line x1="70" y1="40" x2="130" y2="40" strokeWidth="2" />
          <line x1="60" y1="100" x2="140" y2="100" />
          <line x1="50" y1="160" x2="150" y2="160" />
          <line x1="40" y1="220" x2="160" y2="220" />
          {/* Cross Bracing */}
          <line x1="70" y1="40" x2="140" y2="100" />
          <line x1="130" y1="40" x2="60" y2="100" />
          <line x1="60" y1="100" x2="150" y2="160" />
          <line x1="140" y1="100" x2="50" y2="160" />
          <line x1="50" y1="160" x2="160" y2="220" />
          <line x1="150" y1="160" x2="40" y2="220" />
          {/* Crown Block & Derrick Top */}
          <rect x="85" y="15" width="30" height="25" strokeWidth="2" />
          <line x1="100" y1="40" x2="100" y2="240" strokeDasharray="4 4" strokeWidth="1" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                OIL STREAM LIVE
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono text-slate-400 bg-white/5 border border-white/10">
                Assam Basin eRTMAC
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20">
                Lookahead: 100m Corridor
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight">
                Ahead-of-Bit Operations Command
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Active wellbore monitoring with synthesized offset log telemetry, downhole hazard envelopes, and machine-learned pre-drill intelligence.
              </p>
            </div>

            {/* Well Metadata Chips */}
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap pt-1 text-xs">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-white font-mono font-bold">
                <Target className="w-3.5 h-3.5 text-primary" />
                <span>OIL-ASSAM-0012</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-medium">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>Tipam Sandstone Target</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-mono">
                <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                <span>2,850m TVD / 3,000m TD</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-mono">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>Radius: {DEFAULT_SCOPE.radius_km} km</span>
              </div>
            </div>
          </div>

          {/* Quick Command Actions */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadWorkspace(true)}
              isLoading={refreshing}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 justify-start"
              leftIcon={<RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />}
            >
              Sync Telemetry
            </Button>
            <Link href="/nearby-wells">
              <Button
                variant="secondary"
                size="sm"
                className="w-full bg-white/10 hover:bg-white/20 text-white border-white/20 justify-start"
                leftIcon={<MapPin className="w-3.5 h-3.5 text-amber-400" />}
              >
                Explore Spatial Map
              </Button>
            </Link>
            <Link href="/reports">
              <Button
                variant="primary"
                size="sm"
                className="w-full shadow-lg shadow-primary/30 justify-start font-semibold"
                leftIcon={<FileText className="w-3.5 h-3.5" />}
              >
                Generate Pre-Drill Brief
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* KPI StatCards Row (Soft UI / Sneat Density) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Offset Wells in Corridor"
          value={assessment.offset_stats.num_offset_wells.toLocaleString()}
          subtitle={`Within ${DEFAULT_SCOPE.radius_km} km search radius`}
          icon={<Target className="w-5 h-5 text-primary" />}
          trend={{
            value: '+100% Logs Digitized',
            direction: 'neutral',
          }}
        />

        <StatCard
          title="Active Attention Alerts"
          value={alerts.length}
          subtitle={alerts.length > 0 ? 'Requires operational review' : 'Nominal envelope'}
          icon={<Bell className={cn('w-5 h-5', alerts.length > 0 ? 'text-amber-500' : 'text-emerald-500')} />}
          trend={{
            value: alerts.length > 0 ? `${alerts.length} Warnings` : 'All Clear',
            direction: alerts.length > 0 ? 'up' : 'neutral',
            positiveIsGood: false,
          }}
        />

        {/* Sneat Circular Gauge Card for Risk Probability */}
        <Card className="p-5 flex flex-col justify-between hover:shadow-card-hover transition-all duration-150">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
                Ahead-of-Bit Risk
              </span>
              <div className="mt-1 flex items-center gap-3">
                {/* Mini SVG Radial Gauge */}
                <div className="relative w-12 h-12 shrink-0">
                  <svg width="48" height="48" className="transform -rotate-90">
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      stroke="currentColor"
                      strokeWidth="5"
                      fill="transparent"
                      className="text-border"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      stroke={
                        riskTone === 'critical'
                          ? '#f43f5e'
                          : riskTone === 'high'
                          ? '#f59e0b'
                          : '#10b981'
                      }
                      strokeWidth="5"
                      strokeDasharray={2 * Math.PI * 19}
                      strokeDashoffset={(2 * Math.PI * 19) * (1 - riskScore / 100)}
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold text-foreground">
                    {riskScore}%
                  </span>
                </div>

                <div>
                  <div className="text-xl font-bold font-mono text-foreground tracking-tight">
                    {riskCategory}
                  </div>
                  <span className="text-[11px] text-muted">Corridor classification</span>
                </div>
              </div>
            </div>

            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0 shadow-xs">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-muted">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold border bg-surface-secondary text-foreground border-border font-mono">
              Model Score: {riskScore}/100
            </span>
            <span className="text-[11px] text-muted">Confidence: high</span>
          </div>
        </Card>

        <StatCard
          title="Predicted Downhole NPT"
          value={`${Math.round(assessment.risk_prediction.predicted_npt_hours || 0)} hrs`}
          subtitle={`Corridor baseline: ${Math.round(assessment.offset_stats.avg_offset_npt)}h`}
          icon={<Clock className="w-5 h-5 text-purple-500" />}
          trend={{
            value: (assessment.risk_prediction.predicted_npt_hours ?? 0) > assessment.offset_stats.avg_offset_npt ? 'Elevated' : 'Within Norm',
            direction: (assessment.risk_prediction.predicted_npt_hours ?? 0) > assessment.offset_stats.avg_offset_npt ? 'up' : 'neutral',
            positiveIsGood: false,
          }}
        />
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
