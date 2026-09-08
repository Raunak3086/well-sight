'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { GaugeCard } from '@/components/domain/GaugeCard';
import { AlertCard } from '@/components/domain/AlertCard';
import { ChartContainer } from '@/components/charts/ChartContainer';
import { startSimulator, stopSimulator, createRealtimeWebSocket, dismissAlert } from '@/lib/api';
import { DrillingDataPoint, Alert } from '@/lib/types';
import { Play, Square } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function RealTimePage() {
  const [running, setRunning] = useState(false);
  const [wellId, setWellId] = useState('WL-442');
  const [targetDepth, setTargetDepth] = useState('3500');
  const [snapshot, setSnapshot] = useState<DrillingDataPoint | null>(null);
  const [history, setHistory] = useState<DrillingDataPoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  // Teardown WebSocket cleanly
  const closeWs = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => () => closeWs(), [closeWs]);

  const handleStart = async () => {
    await startSimulator({ well_id: wellId, target_depth: parseFloat(targetDepth) });
    setRunning(true);
    setHistory([]);

    // Open WebSocket — receives { type, data, alerts, active_alert_count } frames
    closeWs();
    wsRef.current = createRealtimeWebSocket(
      (msg) => {
        if (msg.data) {
          setSnapshot(msg.data);
          setHistory(prev => [...prev.slice(-49), msg.data]);
        }
        if (msg.alerts) {
          setAlerts(msg.alerts);
        }
      },
      (err) => console.error('WS error:', err),
      () => setRunning(false), // server closed the connection (sim finished)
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
      setAlerts(prev => prev.filter(a => a.alert_id !== alertId));
    } catch (e) {
      console.error('Failed to dismiss alert:', e);
    }
  };

  return (
    <ContentLayout>
      <PageHeader title="Real-Time Monitoring" description="Live telemetry and operations feed" />

      <div className="flex flex-col gap-6">
        <Card>
          <CardBody className="p-5 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-heading mb-1">Well ID</label>
              <Input value={wellId} onChange={e => setWellId(e.target.value)} disabled={running} />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-heading mb-1">Target Depth (m)</label>
              <Input type="number" value={targetDepth} onChange={e => setTargetDepth(e.target.value)} disabled={running} />
            </div>
            <div className="flex items-end gap-2 mt-auto h-[42px]">
              {!running ? (
                <Button onClick={handleStart} className="bg-green-600 hover:bg-green-700 text-white border-transparent">
                  <Play className="w-4 h-4 mr-2" /> Start Sim
                </Button>
              ) : (
                <Button onClick={handleStop} className="bg-red-600 hover:bg-red-700 text-white border-transparent">
                  <Square className="w-4 h-4 mr-2" /> Stop Sim
                </Button>
              )}
            </div>
          </CardBody>
        </Card>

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
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="timestamp" stroke="#64748B" fontSize={12} tickFormatter={(t) => new Date(t * 1000).toLocaleTimeString()} />
                    <YAxis reversed stroke="#64748B" fontSize={12} domain={['auto', 'auto']} label={{ value: 'Depth (m)', angle: -90, position: 'insideLeft', style: { fill: '#64748B' } }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', borderRadius: '8px' }}
                      labelFormatter={(t) => new Date(t * 1000).toLocaleTimeString()}
                    />
                    <Line type="monotone" dataKey="depth_m" stroke="#2563EB" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartContainer>
          </div>

          <div className="flex flex-col gap-4 h-[calc(100vh-250px)] min-h-[500px]">
            <h3 className="font-semibold text-heading text-lg">Live Alerts</h3>
            <Card className="flex-1 overflow-hidden flex flex-col">
              <CardBody className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                {alerts.length === 0 ? (
                  <div className="text-center text-muted mt-10">No active alerts. System nominal.</div>
                ) : (
                  alerts.map(alert => <AlertCard key={alert.alert_id} alert={alert} onDismiss={handleDismiss} />)
                )}
              </CardBody>
            </Card>
          </div>
        </div>

        <Card>
          <CardBody className="p-4 flex flex-wrap items-center justify-between gap-4 bg-slate-50 border-t border-default-border">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Current Depth:</span>
              <span className="text-lg font-bold text-heading">{snapshot ? snapshot.depth_m.toFixed(1) : '--'} m</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Formation:</span>
              <span className="text-sm font-semibold text-heading">{snapshot?.formation || '--'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">Operation:</span>
              <span className="text-sm font-semibold text-heading">Rotary Drilling</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted">System Status:</span>
              <span className="text-sm font-semibold text-green-600 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> Nominal
              </span>
            </div>
          </CardBody>
        </Card>
      </div>
    </ContentLayout>
  );
}
