"use client";

import React, { useEffect, useState } from 'react';
import { assessLocation, getActiveAlerts, getAlertHistory } from '@/lib/api';
import type { LocationAssessment, Alert } from '@/lib/types';
import { severityColor, formatTimestamp } from '@/lib/utils';
import { 
  PieChart, Pie, Cell, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';
import { AlertCircle, Target, FileText, AlertTriangle } from 'lucide-react';

const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e']; // Critical, High, Medium, Low

export default function Dashboard() {
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<Alert[]>([]);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        setIsLoading(true);
        const [locationData, active, history] = await Promise.all([
          assessLocation({ lat: 27.4728, lon: 94.912, radius_km: 10, total_depth: 3000 }),
          getActiveAlerts(),
          getAlertHistory(10),
        ]);
        setAssessment(locationData);
        setActiveAlerts(active);
        setAlertHistory(history);
      } catch (err) {
        console.error('Failed to load dashboard', err);
        setError('Failed to load dashboard data.');
      } finally {
        setIsLoading(false);
      }
    }
    loadDashboardData();
  }, []);

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-500/10 border border-red-500 text-red-500 p-4 rounded-lg">
          {error}
        </div>
      </div>
    );
  }

  const riskFactorsCount = [
    { name: 'Critical', value: assessment?.risk_factors.filter(f => f.severity === 'critical').length || 0 },
    { name: 'High', value: assessment?.risk_factors.filter(f => f.severity === 'high').length || 0 },
    { name: 'Medium', value: assessment?.risk_factors.filter(f => f.severity === 'medium').length || 0 },
    { name: 'Low', value: assessment?.risk_factors.filter(f => f.severity === 'low').length || 0 },
  ].filter(item => item.value > 0);

  const offsetChartData = assessment ? [
    { name: 'Kicks', value: assessment.offset_stats.num_offset_kicks },
    { name: 'Losses', value: assessment.offset_stats.num_offset_losses },
    { name: 'Stuck Pipe', value: assessment.offset_stats.num_offset_stuck_pipe },
    { name: 'Blowouts', value: assessment.offset_stats.num_offset_blowouts },
    { name: 'Avg NPT (hrs)', value: Math.round(assessment.offset_stats.avg_offset_npt) },
  ] : [];

  const getBadgeClass = (severity: string) => {
    switch (severity) {
      case 'critical': return 'badge-critical';
      case 'high': return 'badge-high';
      case 'medium': return 'badge-medium';
      case 'low': return 'badge-low';
      default: return 'badge-low';
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-gray-100">
      <header>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-gray-400">Real-time overview of drilling operations</p>
      </header>

      {/* KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card">
          <div className="flex items-center justify-between pb-2">
            <h3 className="kpi-label">Total Offset Wells</h3>
            <Target className="h-5 w-5 text-drill-cyan" />
          </div>
          <div className="kpi-value">
            {isLoading ? <div className="h-8 w-16 bg-navy-800 animate-pulse rounded" /> : assessment?.offset_stats.num_offset_wells ?? 0}
          </div>
        </div>

        <div className="kpi-card">
          <div className="flex items-center justify-between pb-2">
            <h3 className="kpi-label">Active Alerts</h3>
            <AlertCircle className="h-5 w-5 text-drill-orange" />
          </div>
          <div className="kpi-value">
            {isLoading ? <div className="h-8 w-16 bg-navy-800 animate-pulse rounded" /> : activeAlerts.length}
          </div>
        </div>

        <div className="kpi-card">
          <div className="flex items-center justify-between pb-2">
            <h3 className="kpi-label">Risk Score</h3>
            <AlertTriangle className="h-5 w-5 text-drill-red" />
          </div>
          <div className="kpi-value">
            {isLoading ? (
              <div className="h-8 w-16 bg-navy-800 animate-pulse rounded" />
            ) : (
              `${Math.round((assessment?.risk_prediction.high_risk_probability ?? assessment?.risk_prediction.heuristic_confidence ?? 0) * 100)}%`
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="flex items-center justify-between pb-2">
            <h3 className="kpi-label">Documents</h3>
            <FileText className="h-5 w-5 text-gray-400" />
          </div>
          <div className="kpi-value">—</div>
        </div>
      </div>

      {/* Middle Row */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="card lg:col-span-3">
          <div className="card-header">
            <h2 className="text-xl font-semibold">Risk Distribution</h2>
          </div>
          <div className="card-body h-[300px]">
            {isLoading ? (
              <div className="h-full w-full bg-navy-800 animate-pulse rounded" />
            ) : riskFactorsCount.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskFactorsCount}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {riskFactorsCount.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                    itemStyle={{ color: '#f3f4f6' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">No risk factors identified</div>
            )}
          </div>
        </div>

        <div className="card lg:col-span-2">
          <div className="card-header">
            <h2 className="text-xl font-semibold">Recent Alerts</h2>
          </div>
          <div className="card-body h-[300px] overflow-y-auto space-y-3">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 bg-navy-800 animate-pulse rounded" />
              ))
            ) : alertHistory.length > 0 ? (
              alertHistory.map((alert) => (
                <div key={alert.alert_id} className="p-3 bg-navy-800 rounded flex flex-col space-y-2 border border-navy-700">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs px-2 py-1 rounded-full uppercase tracking-wider font-semibold ${getBadgeClass(alert.severity)}`}>
                      {alert.severity}
                    </span>
                    <span className="text-xs text-gray-400">{formatTimestamp(alert.timestamp)}</span>
                  </div>
                  <h4 className="font-medium text-sm text-gray-200">{alert.title}</h4>
                  <p className="text-xs text-gray-400">Well: {alert.well_id}</p>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">No recent alerts</div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="card">
        <div className="card-header">
          <h2 className="text-xl font-semibold">Offset Statistics</h2>
        </div>
        <div className="card-body h-[300px]">
          {isLoading ? (
            <div className="h-full w-full bg-navy-800 animate-pulse rounded" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={offsetChartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip
                  cursor={{ fill: '#1e293b' }}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }}
                />
                <Bar dataKey="value" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
