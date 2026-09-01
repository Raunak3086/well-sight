'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

export interface OffsetBarChartProps {
  data: { name: string; value: number }[];
  height?: number;
}

export function OffsetBarChart({ data, height }: OffsetBarChartProps) {
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-slate-200 p-2 shadow-sm rounded-md">
          <p className="text-heading text-[14px] font-medium m-0">{`${label}: ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
      <XAxis 
        dataKey="name" 
        tick={{ fill: '#64748B', fontSize: 12 }} 
        axisLine={false} 
        tickLine={false} 
        dy={10}
      />
      <YAxis 
        tick={{ fill: '#64748B', fontSize: 12 }} 
        axisLine={false} 
        tickLine={false} 
      />
      <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
      <Bar 
        dataKey="value" 
        fill="#2563EB" 
        radius={[4, 4, 0, 0]} 
        activeBar={{ fill: '#1D4ED8' }}
      />
    </BarChart>
  );
}
