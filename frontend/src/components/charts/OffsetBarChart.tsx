'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

export interface OffsetBarChartProps {
  data: { name: string; value: number }[];
  height?: number;
  width?: number;
}

export function OffsetBarChart({ data, width, height }: OffsetBarChartProps) {
  const chartData = data.map((item) => ({
    ...item,
    value: Number.isFinite(Number(item.value)) ? Number(item.value) : 0,
  }));

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-surface border border-default p-2.5 shadow-elevated rounded-xl">
          <p className="text-heading text-xs font-semibold m-0">{`${label}: ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <BarChart
      width={width ?? 640}
      height={height ?? 260}
      data={chartData}
      margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
      barCategoryGap="24%"
    >
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
      <XAxis
        dataKey="name"
        tick={{ fill: 'var(--muted)', fontSize: 11 }}
        axisLine={false}
        tickLine={false}
        dy={8}
      />
      <YAxis
        tick={{ fill: 'var(--muted)', fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />
      <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0, 0, 0, 0.04)' }} />
      <Bar
        dataKey="value"
        fill="var(--primary)"
        radius={[6, 6, 0, 0]}
        minPointSize={4}
        activeBar={{ fill: 'var(--primary-hover)' }}
      />
    </BarChart>
  );
}
