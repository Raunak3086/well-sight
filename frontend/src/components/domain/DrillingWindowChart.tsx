'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { PressureProfile, PressurePredictionResult } from '@/lib/types';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Gauge, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DrillingWindowChartProps {
  profile: PressureProfile | null;
  currentPrediction?: PressurePredictionResult | null;
  loading?: boolean;
  className?: string;
}

export function DrillingWindowChart({
  profile,
  currentPrediction,
  loading,
  className,
}: DrillingWindowChartProps) {
  if (loading) {
    return (
      <Card className={cn('nwis-theme-panel bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[300px]">
          <span className="text-sm text-slate-400">Loading pressure profile & drilling window...</span>
        </CardBody>
      </Card>
    );
  }

  if (!profile || profile.points.length === 0) {
    return (
      <Card className={cn('nwis-theme-panel bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[300px]">
          <span className="text-sm text-slate-500">No formation pressure profile loaded</span>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className={cn('nwis-theme-panel bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Gauge className="w-5 h-5 text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-200">Operational Drilling Window</h3>
          <span className="text-xs text-slate-400">({profile.well_id})</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info" className="text-[10px] text-indigo-400 border-indigo-500/30">
            EATON / XG-REGRESSOR
          </Badge>
          <span className="text-[11px] font-mono text-slate-400">{profile.model_version}</span>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-4">
        {/* Real-time Margins Ribbon */}
        {currentPrediction && (
          <div className="grid grid-cols-3 gap-2 p-2 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
            <div className="flex flex-col">
              <span className="text-slate-400 text-[11px]">Kick Margin (MW - PP)</span>
              <span
                className={cn(
                  'font-mono font-bold text-sm',
                  currentPrediction.kick_margin_ppg >= 0.5 ? 'text-emerald-400' : 'text-rose-400'
                )}
              >
                {currentPrediction.kick_margin_ppg > 0 ? `+${currentPrediction.kick_margin_ppg}` : currentPrediction.kick_margin_ppg} ppg
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-slate-400 text-[11px]">Trip Margin</span>
              <span
                className={cn(
                  'font-mono font-bold text-sm',
                  currentPrediction.trip_margin_ppg >= 0.0 ? 'text-emerald-400' : 'text-amber-400'
                )}
              >
                {currentPrediction.trip_margin_ppg > 0 ? `+${currentPrediction.trip_margin_ppg}` : currentPrediction.trip_margin_ppg} ppg
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-slate-400 text-[11px]">Fracture Margin (FG - ECD)</span>
              <span
                className={cn(
                  'font-mono font-bold text-sm',
                  currentPrediction.fracture_margin_ppg >= 1.0 ? 'text-emerald-400' : 'text-amber-400'
                )}
              >
                +{currentPrediction.fracture_margin_ppg} ppg
              </span>
            </div>
          </div>
        )}

        {/* Depth vs PPG Plot */}
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={profile.points}
              margin={{ top: 10, right: 30, left: 10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
              <XAxis
                dataKey="depth_m"
                stroke="#94a3b8"
                fontSize={11}
                label={{ value: 'Depth (m)', position: 'insideBottom', offset: -10, fill: '#94a3b8', fontSize: 11 }}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={11}
                domain={['auto', 'auto']}
                label={{ value: 'Equivalent Mud Weight (ppg)', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                }}
                formatter={(val: any) => [`${Number(val).toFixed(2)} ppg`, '']}
                labelFormatter={(label) => `Depth: ${label}m`}
              />
              <Legend verticalAlign="top" height={36} iconSize={8} wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="pore_pressure_ppg"
                name="Pore Pressure (PP)"
                stroke="#f43f5e"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="mud_weight_ppg"
                name="Planned MW"
                stroke="#3b82f6"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="ecd_ppg"
                name="ECD"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="fracture_gradient_ppg"
                name="Fracture Gradient (FG)"
                stroke="#a855f7"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>Computed software indicators calibrated on standard Eaton compaction model. Not official OIL operational limits.</span>
        </div>
      </CardBody>
    </Card>
  );
}
