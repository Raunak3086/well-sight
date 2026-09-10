'use client';

import React, { useEffect, useState } from 'react';
import { Target, Bell, ShieldAlert, Clock } from 'lucide-react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { MetricCard } from '@/components/domain/MetricCard';
import { AlertCard } from '@/components/domain/AlertCard';
import { AIInsightCard } from '@/components/domain/AIInsightCard';
import { ChartContainer } from '@/components/charts/ChartContainer';
import { RiskDonutChart } from '@/components/charts/RiskDonutChart';
import { OffsetBarChart } from '@/components/charts/OffsetBarChart';
import { assessLocation, getActiveAlerts, getAlertHistory, dismissAlert, getAheadOfBitCorridor } from '@/lib/api';
import { LocationAssessment, Alert, DepthCorridorResult } from '@/lib/types';
import { EarlyWarningCorridorCard } from '@/components/domain/EarlyWarningCorridorCard';
import { SIHDemoStepper } from '@/components/domain/SIHDemoStepper';

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<Alert[]>([]);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [corridorResult, setCorridorResult] = useState<DepthCorridorResult | null>(null);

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
        setActiveAlerts(active);
        setAlertHistory(history);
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
        <PageHeader title="Dashboard" description="Real-time overview of drilling operations" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
          <div className="lg:col-span-7">
            <SkeletonCard />
          </div>
          <div className="lg:col-span-5">
            <SkeletonCard />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </ContentLayout>
    );
  }

  if (error || !assessment) {
    return (
      <ContentLayout>
        <PageHeader title="Dashboard" description="Real-time overview of drilling operations" />
        <ErrorState message={error || 'Failed to load assessment data'} onRetry={() => window.location.reload()} />
      </ContentLayout>
    );
  }

  const { offset_stats, risk_prediction, risk_factors, nearby_wells } = assessment;

  const riskScore = Math.round((risk_prediction.high_risk_probability || 0) * 100);
  const riskColor = risk_prediction.risk_category === 'High' ? 'danger' : risk_prediction.risk_category === 'Medium' ? 'warning' : 'success';

  const topRiskFactor = risk_factors.find(rf => rf.severity === 'critical' || rf.severity === 'high') || risk_factors[0];

  const riskDistribution = [
    { name: 'Critical', value: risk_factors.filter(rf => rf.severity === 'critical').length },
    { name: 'High', value: risk_factors.filter(rf => rf.severity === 'high').length },
    { name: 'Medium', value: risk_factors.filter(rf => rf.severity === 'medium').length },
    { name: 'Low', value: risk_factors.filter(rf => rf.severity === 'low').length },
  ].filter(d => d.value > 0);

  const offsetBarData = [
    { name: 'Kicks', value: offset_stats.num_offset_kicks },
    { name: 'Losses', value: offset_stats.num_offset_losses },
    { name: 'Stuck Pipe', value: offset_stats.num_offset_stuck_pipe },
    { name: 'Blowouts', value: offset_stats.num_offset_blowouts },
    { name: 'Avg NPT', value: Math.round(offset_stats.avg_offset_npt) },
  ];

  const handleDismiss = async (alertId: string) => {
    try {
      await dismissAlert(alertId);
      setActiveAlerts(prev => prev.filter(a => a.alert_id !== alertId));
    } catch (e) {
      console.error('Failed to dismiss alert:', e);
    }
  };

  return (
    <ContentLayout>
      <PageHeader title="Dashboard" description="Real-time overview of drilling operations" />

      {/* SIH 2026 Presentation Stepper (Phase 10) */}
      <SIHDemoStepper />
      
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          title="Total Offset Wells"
          value={offset_stats.num_offset_wells.toString()}
          icon={<Target className="w-5 h-5 text-muted" />}
        />
        <MetricCard
          title="Active Alerts"
          value={activeAlerts.length.toString()}
          icon={<Bell className="w-5 h-5 text-muted" />}
        />
        <MetricCard
          title="Risk Score"
          value={`${riskScore}%`}
          icon={<ShieldAlert className={riskColor === 'danger' ? 'w-5 h-5 text-danger' : riskColor === 'warning' ? 'w-5 h-5 text-warning' : 'w-5 h-5 text-success'} />}
        />
        <MetricCard
          title="Predicted NPT"
          value={`${Math.round(risk_prediction.predicted_npt_hours || 0)} hrs`}
          icon={<Clock className="w-5 h-5 text-muted" />}
        />
      </div>

      {/* AI Insights & Active Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 flex flex-col h-full">
          <AIInsightCard
            summary={`Based on analysis of ${offset_stats.num_offset_wells} offset wells, ${risk_factors.length} risk factors were identified. The overall risk is ${risk_prediction.risk_category}.`}
            topRisk={topRiskFactor ? {
              factor: topRiskFactor.factor,
              severity: topRiskFactor.severity as 'critical' | 'high' | 'medium' | 'low',
              detail: topRiskFactor.detail || 'No further details available.',
              confidence: riskScore,
            } : undefined}
            recommendation={topRiskFactor?.detail}
            supportingWells={nearby_wells.slice(0, 3).map(w => w.name)}
          />
        </div>
        <div className="lg:col-span-5 flex flex-col h-full">
          <Card className="flex flex-col h-full">
            <CardHeader title="Active Alerts" />
            <CardBody className="flex-1 overflow-y-auto max-h-[400px]">
              {activeAlerts.length > 0 ? (
                <div className="space-y-4">
                  {activeAlerts.slice(0, 5).map(alert => (
                    <AlertCard key={alert.alert_id} alert={alert} onDismiss={handleDismiss} />
                  ))}
                </div>
              ) : (
                <EmptyState title="No Active Alerts" description="All operations are running smoothly." icon={<Bell className="w-8 h-8 text-muted" />} />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Ahead-of-Bit Lookahead Corridor (Phase 8) */}
      <div className="mb-6">
        <EarlyWarningCorridorCard result={corridorResult} />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <ChartContainer title="Risk Distribution">
          <RiskDonutChart data={riskDistribution} />
        </ChartContainer>
        <ChartContainer title="Offset Statistics">
          <OffsetBarChart data={offsetBarData} />
        </ChartContainer>
      </div>
    </ContentLayout>
  );
}
