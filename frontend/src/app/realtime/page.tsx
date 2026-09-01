"use client";

import React, { useState, useEffect, useRef } from 'react';
import { startSimulator, stopSimulator, getRealtimeSnapshot } from '@/lib/api';
import type { DrillingDataPoint, Alert } from '@/lib/types';
import { formatTimestamp, severityColor } from '@/lib/utils';
import { Play, Square, Activity, AlertTriangle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface DepthData {
  time: string;
  depth: number;
}

export default function RealtimePage() {
  const [isRunning, setIsRunning] = useState(false);
  const [wellId, setWellId] = useState('demo-well-01');
  const [targetDepth, setTargetDepth] = useState(3000);
  const [intervalSec, setIntervalSec] = useState(2);
  
  const [currentData, setCurrentData] = useState<DrillingDataPoint | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [depthHistory, setDepthHistory] = useState<DepthData[]>([]);
  
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchSnapshot = async () => {
    try {
      const { data, alerts: activeAlerts } = await getRealtimeSnapshot();
      if (data) {
        setCurrentData(data);
        const timeStr = new Date(data.timestamp * 1000).toLocaleTimeString([], { hour12: false });
        setDepthHistory(prev => {
          const next = [...prev, { time: timeStr, depth: data.depth_m }];
          if (next.length > 100) next.shift();
          return next;
        });
      }
      if (activeAlerts) {
        setAlerts(activeAlerts);
      }
    } catch (err) {
      console.error('Error fetching snapshot:', err);
    }
  };

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(fetchSnapshot, 2000); // Poll every 2 seconds
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning]);

  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    setError(null);
    try {
      await startSimulator({
        well_id: wellId,
        target_depth: targetDepth,
        interval_sec: intervalSec,
      });
      setIsRunning(true);
      setDepthHistory([]);
    } catch (err: any) {
      setError(err.message || 'Failed to start simulator');
      console.error('Failed to start simulator:', err);
    }
  };

  const handleStop = async () => {
    setError(null);
    try {
      await stopSimulator();
      setIsRunning(false);
    } catch (err: any) {
      setError(err.message || 'Failed to stop simulator');
      console.error('Failed to stop simulator:', err);
    }
  };

  const GaugeCard = ({ title, value, unit, min, max, warnLevel, criticalLevel }: any) => {
    const val = value || 0;
    const percentage = Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
    
    let color = 'bg-drill-cyan';
    if (val >= criticalLevel) color = 'bg-drill-red';
    else if (val >= warnLevel) color = 'bg-drill-orange';

    return (
      <div className="card flex flex-col justify-between p-4 h-32">
        <div className="text-gray-400 text-sm font-medium">{title}</div>
        <div className="flex items-end gap-2">
          <div className="text-3xl font-bold text-gray-100">{val.toFixed(1)}</div>
          <div className="text-sm text-gray-500 mb-1">{unit}</div>
        </div>
        <div className="w-full bg-navy-800 h-2 mt-2 rounded-full overflow-hidden">
          <div className={`h-full ${color} transition-all duration-500 ease-in-out`} style={{ width: `${percentage}%` }} />
        </div>
      </div>
    );
  };

  const getAlertIcon = (severity: string) => {
    return <AlertTriangle className="h-5 w-5 flex-shrink-0" />;
  };

  return (
    <div className="p-6 max-w-7xl mx-auto text-gray-100 space-y-6">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Activity className="h-8 w-8 text-drill-cyan" />
            Real-Time Monitoring
          </h1>
          <p className="text-gray-400 mt-1">Live telemetry and operations feed</p>
        </div>

        {/* Control Bar */}
        <div className="bg-navy-900 border border-navy-800 p-3 rounded-lg flex flex-wrap gap-4 items-end">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block">Well ID</label>
            <input 
              className="input-field py-1 px-2 text-sm w-32" 
              value={wellId} onChange={e => setWellId(e.target.value)} disabled={isRunning}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block">Target Depth</label>
            <input 
              className="input-field py-1 px-2 text-sm w-24" type="number" 
              value={targetDepth} onChange={e => setTargetDepth(Number(e.target.value))} disabled={isRunning}
            />
          </div>
          <div className="flex gap-2">
            {!isRunning ? (
              <button className="btn-primary flex items-center gap-2 py-1.5" onClick={handleStart}>
                <Play className="h-4 w-4" fill="currentColor" /> Start
              </button>
            ) : (
              <button className="bg-red-500/20 text-red-500 border border-red-500/50 hover:bg-red-500/30 px-4 py-1.5 rounded flex items-center gap-2 transition-colors" onClick={handleStop}>
                <Square className="h-4 w-4" fill="currentColor" /> Stop
              </button>
            )}
          </div>
        </div>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500 text-red-500 p-3 rounded-lg flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          {error}
        </div>
      )}

      {/* Gauges Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <GaugeCard title="ROP" value={currentData?.rop_m_hr} unit="m/hr" min={0} max={60} warnLevel={45} criticalLevel={55} />
        <GaugeCard title="WOB" value={currentData?.wob_klb} unit="klb" min={0} max={100} warnLevel={80} criticalLevel={90} />
        <GaugeCard title="RPM" value={currentData?.rpm} unit="rev/min" min={0} max={200} warnLevel={150} criticalLevel={180} />
        <GaugeCard title="Torque" value={currentData?.torque_kft_lb} unit="kft-lb" min={0} max={40} warnLevel={30} criticalLevel={35} />
        <GaugeCard title="Mud Weight" value={currentData?.mud_weight_in_ppg} unit="ppg" min={8} max={18} warnLevel={15} criticalLevel={17} />
        <GaugeCard title="Flow Rate" value={currentData?.flow_rate_gpm} unit="GPM" min={0} max={1200} warnLevel={900} criticalLevel={1050} />
      </div>

      {/* Middle Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card h-[400px] flex flex-col">
          <div className="card-header border-b border-navy-800 pb-3 mb-4">
            <h2 className="text-xl font-semibold">Drilling Progress</h2>
          </div>
          <div className="flex-1 w-full relative">
            {depthHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={depthHistory} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 12 }} />
                  <YAxis reversed stroke="#94a3b8" tick={{ fontSize: 12 }} label={{ value: 'Depth (m)', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                  />
                  <Line type="monotone" dataKey="depth" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-gray-500">
                {isRunning ? 'Gathering telemetry...' : 'Simulator is stopped'}
              </div>
            )}
          </div>
        </div>

        <div className="card h-[400px] flex flex-col">
          <div className="card-header border-b border-navy-800 pb-3">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-semibold">Alert Feed</h2>
              <span className="bg-navy-800 text-xs px-2 py-1 rounded-full text-gray-400">
                {alerts.length} Active
              </span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {alerts.length > 0 ? alerts.map((alert) => (
              <div key={alert.alert_id} className={`p-3 rounded border border-navy-700 bg-navy-800/50 flex gap-3 ${severityColor(alert.severity)}`}>
                <div className="mt-0.5">{getAlertIcon(alert.severity)}</div>
                <div className="flex-1">
                  <div className="flex justify-between">
                    <h4 className="font-semibold text-sm">{alert.title}</h4>
                    <span className="text-xs opacity-75">{formatTimestamp(alert.timestamp)}</span>
                  </div>
                  <p className="text-sm mt-1 opacity-90">{alert.message}</p>
                  {alert.recommended_action && (
                    <div className="mt-2 text-xs bg-navy-900/50 p-2 rounded border border-navy-800/50">
                      <strong>Action:</strong> {alert.recommended_action}
                    </div>
                  )}
                </div>
              </div>
            )) : (
              <div className="h-full flex items-center justify-center text-gray-500">
                No active alerts
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Status */}
      <div className="card p-6 flex flex-col md:flex-row gap-6 items-center justify-between">
        <div>
          <div className="text-sm text-gray-400 mb-1">Current Formation</div>
          <div className="text-2xl font-bold text-drill-cyan">
            {currentData?.formation ? currentData.formation.charAt(0).toUpperCase() + currentData.formation.slice(1) : 'Unknown'}
          </div>
        </div>
        
        <div className="hidden md:block w-px h-12 bg-navy-800"></div>
        
        <div>
          <div className="text-sm text-gray-400 mb-1">Current Depth</div>
          <div className="text-2xl font-bold">
            {currentData?.depth_m ? `${currentData.depth_m.toFixed(1)} m` : '—'}
          </div>
        </div>

        <div className="hidden md:block w-px h-12 bg-navy-800"></div>
        
        <div>
          <div className="text-sm text-gray-400 mb-1">Operation Status</div>
          <div className="text-2xl font-bold capitalize">
            {currentData?.status || 'Standby'}
          </div>
        </div>

        <div className="hidden md:block w-px h-12 bg-navy-800"></div>

        <div>
          <div className="text-sm text-gray-400 mb-1">Anomalies Detected</div>
          <div className="flex gap-2">
            {currentData?.anomalies && currentData.anomalies.length > 0 ? (
              currentData.anomalies.map(a => (
                <span key={a} className="bg-drill-orange/20 text-drill-orange px-2 py-1 rounded text-sm">
                  {a.replace('_', ' ')}
                </span>
              ))
            ) : (
              <span className="text-gray-500 text-lg">None</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
