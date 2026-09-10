'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { GaugeCard } from '@/components/domain/GaugeCard';
import { AlertCard } from '@/components/domain/AlertCard';
import { AnomalyScoreGauge } from '@/components/domain/AnomalyScoreGauge';
import { PlaybackControlBar } from '@/components/domain/PlaybackControlBar';
import { LossSeverityProbabilityBar } from '@/components/domain/LossSeverityProbabilityBar';
import { KickIndicatorWidget } from '@/components/domain/KickIndicatorWidget';
import { StuckPipeRiskCard } from '@/components/domain/StuckPipeRiskCard';
import { DrillingWindowChart } from '@/components/domain/DrillingWindowChart';
import { SHAPFactorChart } from '@/components/domain/SHAPFactorChart';
import { RiskSummaryCard } from '@/components/domain/RiskSummaryCard';
import { EarlyWarningCorridorCard } from '@/components/domain/EarlyWarningCorridorCard';
import { RecommendationPanel } from '@/components/domain/RecommendationPanel';
import { ChartContainer } from '@/components/charts/ChartContainer';
import {
  startSimulator,
  stopSimulator,
  startReplay,
  createRealtimeWebSocket,
  dismissAlert,
  predictLostCirculation,
  predictKick,
  getStuckPipeRisk,
  predictPressure,
  getWellPressureProfile,
  evaluateRisk,
  evaluateDepthCorridor,
} from '@/lib/api';
import {
  DrillingDataPoint,
  Alert,
  LossPredictionResult,
  KickPredictionResult,
  StuckPipeRiskResult,
  PressurePredictionResult,
  PressureProfile,
  CentralRiskResult,
  DepthCorridorResult,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Activity, ShieldAlert, Compass, Gauge, RefreshCw, Wrench } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function RealTimePage() {
  const [running, setRunning] = useState(false);
  const [wellId, setWellId] = useState('WL-442');
  const [targetDepth, setTargetDepth] = useState('3500');
  const [datasetMode, setDatasetMode] = useState<'synthetic' | 'volve'>('synthetic');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isFixtureData, setIsFixtureData] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<DrillingDataPoint | null>(null);
  const [history, setHistory] = useState<DrillingDataPoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  // Tab navigation: 'telemetry' | 'hazards' | 'corridor' | 'recommendations'
  const [activeTab, setActiveTab] = useState<'telemetry' | 'hazards' | 'corridor' | 'recommendations'>('telemetry');

  // Phase 4B Hazard and Risk states
  const [lossResult, setLossResult] = useState<LossPredictionResult | null>(null);
  const [kickResult, setKickResult] = useState<KickPredictionResult | null>(null);
  const [stuckResult, setStuckResult] = useState<StuckPipeRiskResult | null>(null);
  const [pressureResult, setPressureResult] = useState<PressurePredictionResult | null>(null);
  const [pressureProfile, setPressureProfile] = useState<PressureProfile | null>(null);
  const [centralRisk, setCentralRisk] = useState<CentralRiskResult | null>(null);
  const [corridorResult, setCorridorResult] = useState<DepthCorridorResult | null>(null);
  const [riskEvaluating, setRiskEvaluating] = useState<boolean>(false);

  // Teardown WebSocket cleanly
  const closeWs = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => () => closeWs(), [closeWs]);

  // Load pressure profile and initial corridor when wellId changes
  useEffect(() => {
    const loadWellContext = async () => {
      try {
        const [prof, corr] = await Promise.all([
          getWellPressureProfile(wellId, 3500, 100).catch(() => null),
          evaluateDepthCorridor({ active_well_id: wellId, current_depth_m: snapshot?.depth_m || 2500, lookahead_m: 100 }).catch(() => null),
        ]);
        if (prof) setPressureProfile(prof);
        if (corr) setCorridorResult(corr);
      } catch (err) {
        console.error('Error loading well context:', err);
      }
    };
    loadWellContext();
  }, [wellId]);

  // Trigger evaluation on new telemetry frames
  const runHazardEvaluations = useCallback(async (pt: DrillingDataPoint) => {
    setRiskEvaluating(true);
    try {
      const telemetryPayload = {
        depth_m: pt.depth_m,
        rop_m_hr: pt.rop_m_hr,
        wob_klb: pt.wob_klb,
        rpm: pt.rpm,
        torque_kft_lb: pt.torque_kft_lb,
        spp_psi: pt.spp_psi || pt.standpipe_pressure_psi || 2500.0,
        flow_rate_gpm: pt.flow_rate_gpm,
        flow_out_pct: 98.0,
        mud_weight_in_ppg: pt.mud_weight_in_ppg || 10.5,
        mud_weight_out_ppg: (pt.mud_weight_in_ppg || 10.5) - 0.1,
        ecd_ppg: pt.ecd || ((pt.mud_weight_in_ppg || 10.5) + 0.4),
        pit_volume_bbl: 400.0,
        hook_load_klb: pt.hook_load_klb || 180.0,
        nominal_string_weight_klb: 175.0,
        formation: pt.formation || 'Tipam Sandstone',
      };

      const [loss, kick, stuck, pres] = await Promise.all([
        predictLostCirculation(telemetryPayload, true).catch(() => null),
        predictKick(telemetryPayload, true).catch(() => null),
        getStuckPipeRisk(telemetryPayload).catch(() => null),
        predictPressure(telemetryPayload).catch(() => null),
      ]);

      if (loss) setLossResult(loss);
      if (kick) setKickResult(kick);
      if (stuck) setStuckResult(stuck);
      if (pres) setPressureResult(pres);

      // Central Risk Engine aggregation
      const lossProb = loss ? (loss.probabilities['severe'] || 0) + (loss.probabilities['total'] || 0) + 0.5 * (loss.probabilities['partial'] || 0) : 0.2;
      const kickProb = kick?.kick_probability || 0.15;
      const stuckScore = stuck?.overall_risk || 0.2;
      const anomScore = pt.anomaly_score || 0.1;

      // Combine SHAP factors
      const combinedFactors = [
        ...(loss?.top_factors || []),
        ...(kick?.top_factors || []),
      ].slice(0, 8);

      const central = await evaluateRisk({
        stuck_pipe_risk: stuckScore,
        loss_probability: lossProb,
        kick_probability: kickProb,
        anomaly_score: anomScore,
        historical_risk: 0.35,
        top_factors: combinedFactors,
      });
      if (central) setCentralRisk(central);
    } catch (e) {
      console.error('Hazard evaluation error:', e);
    } finally {
      setRiskEvaluating(false);
    }
  }, []);

  const handleStart = async () => {
    if (datasetMode === 'volve') {
      const res = await startReplay({
        well_id: wellId,
        source_dataset: 'volve',
        playback_speed: playbackSpeed,
      });
      setIsFixtureData(res.is_fixture_data);
    } else {
      await startSimulator({ well_id: wellId, target_depth: parseFloat(targetDepth) });
      setIsFixtureData(false);
    }
    setRunning(true);
    setHistory([]);

    closeWs();
    let counter = 0;
    wsRef.current = createRealtimeWebSocket(
      (msg) => {
        if (msg.data) {
          setSnapshot(msg.data);
          setHistory((prev) => [...prev.slice(-49), msg.data]);

          // Run hazard models on every 5th frame to throttle API load
          counter++;
          if (counter % 5 === 0) {
            runHazardEvaluations(msg.data);
          }
        }
        if (msg.alerts) {
          setAlerts(msg.alerts);
        }
      },
      (err) => console.error('WS error:', err),
      () => setRunning(false)
    );
  };

  const handleStop = async () => {
    closeWs();
    await stopSimulator();
    setRunning(false);
  };

  const handleDismiss = async (alertId: string) => {
    try {
      await dismissAlert(alertId);
      setAlerts((prev) => prev.filter((a) => a.alert_id !== alertId));
    } catch (e) {
      console.error('Failed to dismiss alert:', e);
    }
  };

  return (
    <ContentLayout>
      <PageHeader
        title="Real-Time Drilling Intelligence"
        description="Streaming telemetry, predictive hazards, explainable risk, and ahead-of-bit forecasting"
      />

      <div className="flex flex-col gap-6">
        <PlaybackControlBar
          running={running}
          wellId={wellId}
          onWellIdChange={setWellId}
          targetDepth={targetDepth}
          onTargetDepthChange={setTargetDepth}
          datasetMode={datasetMode}
          onDatasetModeChange={setDatasetMode}
          playbackSpeed={playbackSpeed}
          onPlaybackSpeedChange={setPlaybackSpeed}
          onStart={handleStart}
          onStop={handleStop}
          isFixtureData={isFixtureData}
        />

        {/* Tab Selection Navigation */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('telemetry')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all',
                activeTab === 'telemetry'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              )}
            >
              <Activity className="w-4 h-4" />
              Telemetry & Rig Dynamics
            </button>
            <button
              onClick={() => setActiveTab('hazards')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all',
                activeTab === 'hazards'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              )}
            >
              <ShieldAlert className="w-4 h-4" />
              Specialized Hazards & Risk
            </button>
            <button
              onClick={() => setActiveTab('corridor')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all',
                activeTab === 'corridor'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              )}
            >
              <Compass className="w-4 h-4" />
              Ahead-of-Bit & Pressure Window
            </button>
            <button
              onClick={() => setActiveTab('recommendations')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all',
                activeTab === 'recommendations'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              )}
            >
              <Wrench className="w-4 h-4" />
              Mitigation & Advisory
            </button>
          </div>

          <Button
            size="sm"
            variant="secondary"
            className="text-xs gap-1.5 border-slate-800 text-slate-300"
            onClick={() => snapshot && runHazardEvaluations(snapshot)}
            disabled={riskEvaluating || !snapshot}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', riskEvaluating && 'animate-spin')} />
            Evaluate Hazards Now
          </Button>
        </div>

        {/* TAB 1: Live Telemetry & Rig Dynamics */}
        {activeTab === 'telemetry' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 flex flex-col gap-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <GaugeCard title="ROP" value={snapshot?.rop_m_hr ?? 0} unit="m/hr" min={0} max={50} warnLevel={40} criticalLevel={45} />
                <GaugeCard title="WOB" value={snapshot?.wob_klb ?? 0} unit="klbs" min={0} max={100} warnLevel={80} criticalLevel={90} />
                <GaugeCard title="RPM" value={snapshot?.rpm ?? 0} unit="rev/min" min={0} max={200} warnLevel={160} criticalLevel={180} />
                <GaugeCard title="Torque" value={snapshot?.torque_kft_lb ?? 0} unit="kft-lb" min={0} max={30} warnLevel={22} criticalLevel={26} />
                <GaugeCard title="Mud Wt" value={snapshot?.mud_weight_in_ppg ?? 0} unit="ppg" min={8} max={18} warnLevel={15} criticalLevel={17} />
                <GaugeCard title="Flow" value={snapshot?.flow_rate_gpm ?? 0} unit="gpm" min={0} max={1000} warnLevel={800} criticalLevel={900} />
              </div>

              <ChartContainer title="Drilling Progress (Depth vs Time)">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                      <XAxis dataKey="timestamp" stroke="#64748B" fontSize={11} tickFormatter={(t) => new Date(t * 1000).toLocaleTimeString()} />
                      <YAxis reversed stroke="#64748B" fontSize={11} domain={['auto', 'auto']} label={{ value: 'Depth (m)', angle: -90, position: 'insideLeft', fill: '#64748B' }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px' }}
                        labelFormatter={(t) => new Date(t * 1000).toLocaleTimeString()}
                      />
                      <Line type="monotone" dataKey="depth_m" stroke="#2563EB" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </ChartContainer>
            </div>

            <div className="flex flex-col gap-4">
              <AnomalyScoreGauge
                score={snapshot?.anomaly_score ?? 0.0}
                severity={snapshot?.anomaly_severity ?? 'normal'}
                flags={snapshot?.anomaly_flags ?? []}
                modelVersion={snapshot?.model_version ?? 'isolation-forest-v1'}
              />

              <h3 className="font-semibold text-heading text-lg">Live Alerts</h3>
              <Card className="flex-1 overflow-hidden flex flex-col min-h-[300px]">
                <CardBody className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                  {alerts.length === 0 ? (
                    <div className="text-center text-muted mt-10">No active alerts. System nominal.</div>
                  ) : (
                    alerts.map((alert) => <AlertCard key={alert.alert_id} alert={alert} onDismiss={handleDismiss} />)
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 2: Specialized Hazards, SHAP & Central Risk */}
        {activeTab === 'hazards' && (
          <div className="flex flex-col gap-6">
            <RiskSummaryCard result={centralRisk} loading={riskEvaluating} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <LossSeverityProbabilityBar result={lossResult} loading={riskEvaluating} />
              <KickIndicatorWidget result={kickResult} loading={riskEvaluating} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <StuckPipeRiskCard result={stuckResult} loading={riskEvaluating} />
              <SHAPFactorChart
                factors={centralRisk?.top_factors || lossResult?.top_factors || kickResult?.top_factors || []}
                title="Top Predictive Risk Factors (SHAP)"
                modelName="TreeExplainer"
                loading={riskEvaluating}
              />
            </div>
          </div>
        )}

        {/* TAB 3: Ahead-of-Bit & Pressure Window */}
        {activeTab === 'corridor' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <EarlyWarningCorridorCard result={corridorResult} />
            <DrillingWindowChart
              profile={pressureProfile}
              currentPrediction={pressureResult}
            />
          </div>
        )}

        {/* TAB 4: Mitigation & Advisory */}
        {activeTab === 'recommendations' && (
          <RecommendationPanel
            initialWellId={wellId}
            initialDepthM={snapshot?.depth_m ? Math.round(snapshot.depth_m) : 3120}
            initialFormation="Sylhet Limestone"
            initialHazardType={
              kickResult?.is_kick_risk
                ? 'kick'
                : lossResult?.predicted_severity && lossResult.predicted_severity !== 'none'
                ? 'loss_circulation'
                : stuckResult?.risk_level === 'high'
                ? 'stuck_pipe'
                : 'loss_circulation'
            }
            initialSeverity={
              lossResult?.predicted_severity === 'total' || lossResult?.predicted_severity === 'severe'
                ? 'severe'
                : 'moderate'
            }
          />
        )}

        {/* Operational Status Ribbon */}
        <Card>
          <CardBody className="p-4 flex flex-wrap items-center justify-between gap-4 bg-slate-50 border-t border-default-border">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Current Depth:</span>
              <span className="text-lg font-bold text-heading">{snapshot ? snapshot.depth_m.toFixed(1) : '--'} m</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">ECD:</span>
              <span className="text-sm font-bold text-slate-800">{snapshot?.ecd ? `${snapshot.ecd.toFixed(2)} ppg` : '--'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Return Temp:</span>
              <span className="text-sm font-bold text-slate-800">{snapshot?.temperature_c ? `${snapshot.temperature_c.toFixed(1)} °C` : '--'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Formation:</span>
              <span className="text-sm font-semibold text-heading">{snapshot?.formation || '--'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">System Status:</span>
              <span
                className={cn(
                  'text-sm font-semibold flex items-center gap-1',
                  snapshot?.anomaly_severity === 'high'
                    ? 'text-red-600'
                    : snapshot?.anomaly_severity === 'warning'
                    ? 'text-amber-600'
                    : 'text-green-600'
                )}
              >
                <span
                  className={cn(
                    'w-2 h-2 rounded-full',
                    snapshot?.anomaly_severity === 'high'
                      ? 'bg-red-500 animate-ping'
                      : snapshot?.anomaly_severity === 'warning'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-green-500 animate-pulse'
                  )}
                ></span>
                {snapshot?.anomaly_severity === 'high' ? 'High Risk' : snapshot?.anomaly_severity === 'warning' ? 'Warning' : 'Nominal'}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>
    </ContentLayout>
  );
}
