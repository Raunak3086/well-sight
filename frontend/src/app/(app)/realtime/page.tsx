'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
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
  createRealtimeWebSocketWithReconnect,
  replaySeek,
  replayPause,
  replayResume,
  replaySpeed,
  getReplayStatus,
  dismissAlert,
  predictLostCirculation,
  predictKick,
  getStuckPipeRisk,
  predictPressure,
  getWellPressureProfile,
  evaluateRisk,
  evaluateDepthCorridor,
  type ConnectionStatus,
  type RealtimeConnection,
} from '@/lib/api';
import {
  DrillingDataPoint,
  Alert as AlertType,
  LossPredictionResult,
  KickPredictionResult,
  StuckPipeRiskResult,
  PressurePredictionResult,
  PressureProfile,
  CentralRiskResult,
  DepthCorridorResult,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  Activity,
  ShieldAlert,
  Compass,
  Gauge,
  RefreshCw,
  Wrench,
  Pause,
  Play,
  Clock,
  Radio,
  Sparkles
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function RealTimePage() {
  const [running, setRunning] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('IDLE');
  const [wellId, setWellId] = useState('WL-442');
  const [targetDepth, setTargetDepth] = useState('3500');
  const [datasetMode, setDatasetMode] = useState<'synthetic' | 'volve'>('synthetic');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isFixtureData, setIsFixtureData] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<DrillingDataPoint | null>(null);
  const [history, setHistory] = useState<DrillingDataPoint[]>([]);
  const [alerts, setAlerts] = useState<AlertType[]>([]);
  const [startError, setStartError] = useState<string | null>(null);
  const [replayPaused, setReplayPaused] = useState<boolean>(false);
  const [replayPosition, setReplayPosition] = useState<number>(0);
  const [replayTotal, setReplayTotal] = useState<number>(0);
  const connectionRef = useRef<RealtimeConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const lastCorridorDepthRef = useRef<number>(0);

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
    if (connectionRef.current) {
      connectionRef.current.disconnect();
      connectionRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => () => closeWs(), [closeWs]);

  // Poll replay status when in replay mode
  useEffect(() => {
    if (!running || datasetMode !== 'volve') return;
    const interval = setInterval(async () => {
      try {
        const status = await getReplayStatus();
        if (status.current_position !== undefined) setReplayPosition(status.current_position);
        if (status.total_records !== undefined) setReplayTotal(status.total_records);
        if (status.is_paused !== undefined) setReplayPaused(status.is_paused);
      } catch { /* silent */ }
    }, 2000);
    return () => clearInterval(interval);
  }, [running, datasetMode]);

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

      // Ahead-of-bit corridor update on depth movement >= 5m
      if (Math.abs(pt.depth_m - lastCorridorDepthRef.current) >= 5.0) {
        lastCorridorDepthRef.current = pt.depth_m;
        evaluateDepthCorridor({
          active_well_id: wellId,
          current_depth_m: pt.depth_m,
          lookahead_m: 100,
          formation: pt.formation || 'Tipam Sandstone',
        }).then((corr) => {
          if (corr) setCorridorResult(corr);
        }).catch(() => {});
      }
    } catch (e) {
      console.error('Hazard evaluation error:', e);
    } finally {
      setRiskEvaluating(false);
    }
  }, [wellId]);

  const handleStart = async () => {
    setStartError(null);
    try {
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
    } catch (err: any) {
      const msg = err?.message || 'Failed to start session. Please ensure the backend is running.';
      setStartError(msg);
      return;
    }

    setRunning(true);
    setHistory([]);
    setConnectionStatus('CONNECTING');

    closeWs();
    let counter = 0;
    connectionRef.current = createRealtimeWebSocketWithReconnect(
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
      (status) => {
        setConnectionStatus(status);
        if (status === 'DISCONNECTED') setRunning(false);
      },
      { isReplay: datasetMode === 'volve' }
    );
  };

  const handleStop = async () => {
    closeWs();
    try { await stopSimulator(); } catch { /* ignore */ }
    setRunning(false);
    setConnectionStatus('IDLE');
    setReplayPaused(false);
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
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Real-Time Monitoring' }
        ]}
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

        {/* Connection Status Badge Strip */}
        <div className="flex items-center gap-3">
          {connectionStatus === 'LIVE' && (
            <Badge variant="success" dot className="px-3 py-1 text-xs font-bold tracking-wider">
              LIVE TELEMETRY
            </Badge>
          )}
          {connectionStatus === 'REPLAY' && (
            <Badge variant="info" dot className="px-3 py-1 text-xs font-bold tracking-wider">
              REPLAY ACTIVE {replayTotal > 0 && `(${replayPosition}/${replayTotal})`}
            </Badge>
          )}
          {connectionStatus === 'DISCONNECTED' && (
            <Badge variant="danger" dot className="px-3 py-1 text-xs font-bold tracking-wider">
              STREAM DISCONNECTED
            </Badge>
          )}
          {connectionStatus === 'RECONNECTING' && (
            <Badge variant="warning" dot className="px-3 py-1 text-xs font-bold tracking-wider animate-pulse">
              RECONNECTING SENSORS...
            </Badge>
          )}
          {connectionStatus === 'CONNECTING' && (
            <Badge variant="neutral" dot className="px-3 py-1 text-xs font-bold tracking-wider animate-pulse">
              CONNECTING RIG STREAM...
            </Badge>
          )}
          {connectionStatus === 'IDLE' && (
            <div className="flex items-center gap-2 text-xs text-muted font-medium">
              <span className="w-2 h-2 rounded-full bg-muted/40" />
              <span>Standby — Ready to initiate rig feed or historical replay</span>
            </div>
          )}
        </div>

        {/* Start Error Banner */}
        {startError && (
          <Alert variant="danger" title="Rig Connection Error" onDismiss={() => setStartError(null)}>
            {startError}
          </Alert>
        )}

        {/* Replay Scrubber Controls (Volve mode only) */}
        {running && datasetMode === 'volve' && (
          <Card className="border-info-500/30 bg-info-500/5">
            <CardBody className="p-3.5 flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2 text-info-500 font-bold uppercase tracking-wider">
                <Radio className="w-4 h-4 animate-pulse" />
                <span>Volve Stream Control</span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    if (replayPaused) {
                      await replayResume();
                      setReplayPaused(false);
                    } else {
                      await replayPause();
                      setReplayPaused(true);
                    }
                  } catch { /* ignore */ }
                }}
                className="h-8 px-3 gap-1.5 font-semibold"
              >
                {replayPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
                {replayPaused ? 'Resume' : 'Pause'}
              </Button>

              {/* Speed selector */}
              <div className="flex items-center gap-1.5 text-muted">
                <span>Speed:</span>
                <select
                  aria-label="Playback speed"
                  value={playbackSpeed}
                  onChange={async (e) => {
                    const s = parseFloat(e.target.value);
                    setPlaybackSpeed(s);
                    try { await replaySpeed(s); } catch { /* ignore */ }
                  }}
                  className="px-2 py-1 rounded-md text-xs bg-surface text-foreground border border-border focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                >
                  {[0.25, 0.5, 1, 2, 5, 10].map((s) => (
                    <option key={s} value={s}>{s}x</option>
                  ))}
                </select>
              </div>

              {/* Progress bar */}
              {replayTotal > 0 && (
                <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
                  <span className="font-mono text-muted text-[11px]">{replayPosition}</span>
                  <div className="flex-1 h-2 bg-surface-secondary rounded-full overflow-hidden border border-border">
                    <div
                      className="h-full bg-info-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, (replayPosition / Math.max(replayTotal, 1)) * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-muted text-[11px]">{replayTotal}</span>
                </div>
              )}

              {/* Seek to depth input */}
              <div className="flex items-center gap-1.5 text-muted">
                <span>Seek:</span>
                <input
                  type="number"
                  aria-label="Seek to depth"
                  className="w-20 px-2 py-1 text-xs rounded-md bg-surface border border-border text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="meters"
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      const depth = parseFloat((e.target as HTMLInputElement).value);
                      if (!isNaN(depth)) {
                        try { await replaySeek({ depth_m: depth }); } catch { /* ignore */ }
                      }
                    }
                  }}
                />
              </div>

              {/* Historical Log Time display */}
              {snapshot?.historical_datetime && (
                <div className="flex items-center gap-1.5 text-muted border-l border-border pl-4">
                  <Clock className="w-3.5 h-3.5 text-muted" />
                  <span className="font-mono text-info-500 font-semibold">{snapshot.historical_datetime}</span>
                </div>
              )}
            </CardBody>
          </Card>
        )}

        {/* Tab Selection Navigation */}
        <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab('telemetry')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                activeTab === 'telemetry'
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              )}
            >
              <Activity className="w-4 h-4" />
              <span>Telemetry & Rig Dynamics</span>
            </button>
            <button
              onClick={() => setActiveTab('hazards')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                activeTab === 'hazards'
                  ? 'bg-danger-600 text-white shadow-sm'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              )}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Specialized Hazards & Risk</span>
            </button>
            <button
              onClick={() => setActiveTab('corridor')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                activeTab === 'corridor'
                  ? 'bg-info-600 text-white shadow-sm'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              )}
            >
              <Compass className="w-4 h-4" />
              <span>Ahead-of-Bit & Pressure Window</span>
            </button>
            <button
              onClick={() => setActiveTab('recommendations')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                activeTab === 'recommendations'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              )}
            >
              <Wrench className="w-4 h-4" />
              <span>Mitigation & Advisory</span>
            </button>
          </div>

          <Button
            size="sm"
            variant="secondary"
            className="text-xs gap-1.5 h-9"
            onClick={() => snapshot && runHazardEvaluations(snapshot)}
            disabled={riskEvaluating || !snapshot}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', riskEvaluating && 'animate-spin')} />
            <span>Evaluate Hazards Now</span>
          </Button>
        </div>

        {/* TAB 1: Live Telemetry & Rig Dynamics */}
        {activeTab === 'telemetry' && (
          <div className="flex flex-col gap-6">
            {!snapshot && connectionStatus === 'IDLE' && (
              <div className="flex flex-col items-center justify-center py-14 px-4 rounded-2xl bg-surface-secondary/40 border border-dashed border-border text-center">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-3">
                  <Gauge className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-foreground mb-1">No Active Telemetry Stream</h3>
                <p className="text-muted text-xs max-w-md leading-relaxed mb-4">
                  Configure simulation parameters or Volve replay above, then click Start to initiate live sensor streaming.
                </p>
                <Button onClick={handleStart} size="sm" className="font-semibold">
                  <Play className="w-3.5 h-3.5 mr-1.5 fill-current" />
                  Launch Live Rig Stream
                </Button>
              </div>
            )}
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

                <ChartContainer title="Drilling Progress (Measured Depth vs Time)">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" opacity={0.6} />
                        <XAxis
                          dataKey="timestamp"
                          stroke="currentColor"
                          className="text-muted"
                          fontSize={11}
                          tickFormatter={(t) => new Date(t * 1000).toLocaleTimeString()}
                        />
                        <YAxis
                          reversed
                          stroke="currentColor"
                          className="text-muted"
                          fontSize={11}
                          domain={['auto', 'auto']}
                          label={{ value: 'Depth (m)', angle: -90, position: 'insideLeft', fill: 'currentColor' }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--surface)',
                            color: 'var(--foreground)',
                            borderRadius: '12px',
                            border: '1px solid var(--border)',
                            fontSize: '12px'
                          }}
                          labelFormatter={(t) => new Date(Number(t) * 1000).toLocaleTimeString()}
                        />
                        <Line
                          type="monotone"
                          dataKey="depth_m"
                          stroke="#0284c7"
                          strokeWidth={2.5}
                          dot={false}
                          isAnimationActive={false}
                        />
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

                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-foreground text-sm uppercase tracking-wider">Active Alerts</h3>
                  <Badge variant={alerts.length > 0 ? 'danger' : 'success'} className="text-[10px]">
                    {alerts.length} active
                  </Badge>
                </div>
                <Card className="flex-1 overflow-hidden flex flex-col min-h-[300px]">
                  <CardBody className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                    {alerts.length === 0 ? (
                      <div className="text-center text-muted text-xs my-auto py-8">
                        No active alerts. Rig telemetry nominal.
                      </div>
                    ) : (
                      alerts.map((alert) => <AlertCard key={alert.alert_id} alert={alert} onDismiss={handleDismiss} />)
                    )}
                  </CardBody>
                </Card>
              </div>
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

        {/* Operational Status Ribbon Footer */}
        <Card className="border border-border bg-surface-secondary/50 backdrop-blur-sm shadow-sm">
          <CardBody className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Current Depth:</span>
              <span className="text-base font-black text-foreground font-mono">
                {snapshot ? `${snapshot.depth_m.toFixed(1)}m` : '--'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">ECD:</span>
              <span className="text-sm font-bold text-foreground font-mono">
                {snapshot?.ecd ? `${snapshot.ecd.toFixed(2)} ppg` : '--'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Return Temp:</span>
              <span className="text-sm font-bold text-foreground font-mono">
                {snapshot?.temperature_c ? `${snapshot.temperature_c.toFixed(1)} °C` : '--'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Formation:</span>
              <span className="text-sm font-semibold text-foreground">
                {snapshot?.formation || '--'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">System Status:</span>
              <span
                className={cn(
                  'text-xs font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-full border',
                  snapshot?.anomaly_severity === 'high'
                    ? 'text-danger-500 bg-danger-500/10 border-danger-500/20'
                    : snapshot?.anomaly_severity === 'warning'
                    ? 'text-warning-500 bg-warning-500/10 border-warning-500/20'
                    : 'text-success-500 bg-success-500/10 border-success-500/20'
                )}
              >
                <span
                  className={cn(
                    'w-2 h-2 rounded-full',
                    snapshot?.anomaly_severity === 'high'
                      ? 'bg-danger-500 animate-ping'
                      : snapshot?.anomaly_severity === 'warning'
                      ? 'bg-warning-500 animate-pulse'
                      : 'bg-success-500 animate-pulse'
                  )}
                />
                {snapshot?.anomaly_severity === 'high' ? 'High Risk' : snapshot?.anomaly_severity === 'warning' ? 'Warning' : 'Nominal'}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>
    </ContentLayout>
  );
}
