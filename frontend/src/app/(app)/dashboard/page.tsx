'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Target, Bell, ShieldAlert, Clock, ArrowUpRight, Activity, ChevronRight, CheckCircle2 } from 'lucide-react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Skeleton, SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { AlertCard } from '@/components/domain/AlertCard';
import { AIInsightCard } from '@/components/domain/AIInsightCard';
import { ChartContainer } from '@/components/charts/ChartContainer';
import { RiskDonutChart } from '@/components/charts/RiskDonutChart';
import { OffsetBarChart } from '@/components/charts/OffsetBarChart';
import { assessLocation, getActiveAlerts, getAlertHistory, dismissAlert, getAheadOfBitCorridor } from '@/lib/api';
import { LocationAssessment, Alert, DepthCorridorResult } from '@/lib/types';
import { EarlyWarningCorridorCard } from '@/components/domain/EarlyWarningCorridorCard';
import { SIHDemoStepper } from '@/components/domain/SIHDemoStepper';
import { useToast } from '@/components/ui/Toast';

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<Alert[]>([]);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [corridorResult, setCorridorResult] = useState<DepthCorridorResult | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [locationData, active, history, corridor] = await Promise.all([
          assessLocation({ lat: 27.4728, lon: 94.912, radius_km: 10, total_depth: 3000 }),
          getActiveAlerts(),
          getAlertHistory(10),
          getAheadOfBitCorridor({
            active_well_id: 'OIL-ASSAM-0012',
            current_depth_m: 2850,
            lookahead_m: 100,
            formation: 'Tipam Sandstone',
          }).catch(() => null),
        ]);
        setAssessment(locationData);
        setActiveAlerts(active || []);
        setAlertHistory(history || []);
        if (corridor) setCorridorResult(corridor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <ContentLayout>
        <PageHeader
          title="Operations Dashboard"
          description="A live, evidence-backed view of drilling risk across the Assam assessment corridor."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <SkeletonCard className="h-32" />
          <SkeletonCard className="h-32" />
          <SkeletonCard className="h-32" />
          <SkeletonCard className="h-32" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
          <div className="lg:col-span-7">
            <SkeletonCard className="h-80" />
          </div>
          <div className="lg:col-span-5">
            <SkeletonCard className="h-80" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard className="h-72" />
          <SkeletonCard className="h-72" />
        </div>
      </ContentLayout>
    );
  }

  if (error || !assessment) {
    return (
      <ContentLayout>
        <PageHeader
          title="Operations Dashboard"
          description="A live, evidence-backed view of drilling risk across the Assam assessment corridor."
        />
        <ErrorState
          title="Failed to load dashboard data"
          message={error || 'Unable to connect to the NWIS intelligence engine.'}
          onRetry={() => window.location.reload()}
        />
      </ContentLayout>
    );
  }

  const { offset_stats, risk_prediction, risk_factors, nearby_wells } = assessment;

  const riskScore = Math.round((risk_prediction.high_risk_probability || 0) * 100);
  const isHighRisk = risk_prediction.risk_category === 'High';
  const isMedRisk = risk_prediction.risk_category === 'Medium';

  const topRiskFactor =
    risk_factors.find((rf) => rf.severity === 'critical' || rf.severity === 'high') ||
    risk_factors[0];

  const riskDistribution = [
    { name: 'Critical', value: risk_factors.filter((rf) => rf.severity === 'critical').length },
    { name: 'High', value: risk_factors.filter((rf) => rf.severity === 'high').length },
    { name: 'Medium', value: risk_factors.filter((rf) => rf.severity === 'medium').length },
    { name: 'Low', value: risk_factors.filter((rf) => rf.severity === 'low').length },
  ].filter((d) => d.value > 0);

  const offsetBarData = [
    { name: 'Kicks', value: offset_stats.num_offset_kicks },
    { name: 'Losses', value: offset_stats.num_offset_losses },
    { name: 'Stuck Pipe', value: offset_stats.num_offset_stuck_pipe },
    { name: 'Blowouts', value: offset_stats.num_offset_blowouts },
    { name: 'Avg NPT (h)', value: Math.round(offset_stats.avg_offset_npt) },
  ];

  const handleDismiss = async (alertId: string) => {
    try {
      await dismissAlert(alertId);
      setActiveAlerts((prev) => prev.filter((a) => a.alert_id !== alertId));
      toast.info('Alert cleared', `Alert #${alertId} dismissed from active monitor.`);
    } catch (e) {
      console.error('Failed to dismiss alert:', e);
      toast.error('Dismiss failed', 'Could not clear the alert. Please try again.');
    }
  };

  return (
    <ContentLayout>
      <PageHeader
        title="Operations Dashboard"
        description="A live, evidence-backed view of drilling risk across the Assam assessment corridor."
        badge={
          <Badge variant="success" size="sm" dot>
            Live Offset Stream
          </Badge>
        }
      />

      {/* SIH 2026 Presentation Stepper */}
      <SIHDemoStepper />

      {/* Modern KPI Row with StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Total Offset Wells"
          value={offset_stats.num_offset_wells.toLocaleString()}
          icon={<Target className="w-5 h-5" />}
          subtitle="10 km assessment radius"
        />

        <StatCard
          title="Active Alerts"
          value={activeAlerts.length.toString()}
          icon={<Bell className="w-5 h-5 text-amber-500" />}
          trend={{
            value: activeAlerts.length > 0 ? `${activeAlerts.length} Active` : 'All Clear',
            direction: activeAlerts.length > 0 ? 'down' : 'neutral',
            positiveIsGood: false,
          }}
        />

        <StatCard
          title="Corridor Risk Score"
          value={`${riskScore}%`}
          icon={
            <ShieldAlert
              className={
                isHighRisk
                  ? 'w-5 h-5 text-danger'
                  : isMedRisk
                  ? 'w-5 h-5 text-warning'
                  : 'w-5 h-5 text-success'
              }
            />
          }
          trend={{
            value: risk_prediction.risk_category,
            direction: isHighRisk ? 'up' : isMedRisk ? 'neutral' : 'down',
            positiveIsGood: false,
          }}
        />

        <StatCard
          title="Predicted NPT"
          value={`${Math.round(risk_prediction.predicted_npt_hours || 0)} hrs`}
          icon={<Clock className="w-5 h-5 text-blue-500" />}
          subtitle={`Corridor avg: ${Math.round(offset_stats.avg_offset_npt)}h`}
        />
      </div>

      {/* Contextual Assam Corridor Banner */}
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-default bg-surface/80 backdrop-blur-xs p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs transition-colors">
        <div className="flex items-start gap-3.5">
          <div className="rounded-xl bg-primary/10 border border-primary/20 p-2.5 text-primary shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-heading">
                Assam Target Corridor · OIL-ASSAM-0012
              </h2>
              <Badge variant="info" size="sm">
                Active Benchmark
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              10 km spatial window · 3,000 m planned depth · Tipam Sandstone geological target
            </p>
          </div>
        </div>

        <Link
          href="/nearby-wells/OIL-ASSAM-0012"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline shrink-0"
        >
          <span>View target dossier</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* AI Insights & Active Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 flex flex-col h-full">
          <AIInsightCard
            summary={`Based on analysis of ${offset_stats.num_offset_wells} offset wells, ${risk_factors.length} risk factors were identified. The overall risk is ${risk_prediction.risk_category}.`}
            topRisk={
              topRiskFactor
                ? {
                    factor: topRiskFactor.factor,
                    severity: topRiskFactor.severity as 'critical' | 'high' | 'medium' | 'low',
                    detail: topRiskFactor.detail || 'No further details available.',
                    confidence: riskScore,
                  }
                : undefined
            }
            recommendation={topRiskFactor?.detail}
            supportingWells={nearby_wells.slice(0, 3).map((w) => w.name)}
          />
        </div>

        <div className="lg:col-span-5 flex flex-col h-full">
          <Card className="flex flex-col h-full">
            <CardHeader
              title="Active Alerts"
              subtitle={`${activeAlerts.length} items requiring attention`}
              action={
                <Badge variant={activeAlerts.length > 0 ? 'critical' : 'success'} size="sm" dot>
                  {activeAlerts.length > 0 ? 'Live Stream' : 'Optimal'}
                </Badge>
              }
            />
            <CardBody className="flex-1 overflow-y-auto max-h-[380px] p-4">
              {activeAlerts.length > 0 ? (
                <div className="space-y-3">
                  {activeAlerts.slice(0, 5).map((alert) => (
                    <AlertCard key={alert.alert_id} alert={alert} onDismiss={handleDismiss} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No Active Alerts"
                  description="All downhole parameters and surface telemetry are within nominal safety envelopes."
                  icon={<CheckCircle2 className="w-8 h-8 text-emerald-500" />}
                />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Ahead-of-Bit Lookahead Corridor */}
      <div className="mb-6">
        <EarlyWarningCorridorCard result={corridorResult} />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <ChartContainer
          title="Risk Factor Distribution"
          subtitle="Proportional breakdown by factor severity level"
        >
          <RiskDonutChart data={riskDistribution} />
        </ChartContainer>

        <ChartContainer
          title="Offset Historical Incident Frequencies"
          subtitle="Total recorded downhole events and average NPT hours"
        >
          <OffsetBarChart data={offsetBarData} />
        </ChartContainer>
      </div>
    </ContentLayout>
  );
}
