'use client';

import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';

export interface RiskDonutChartProps {
  data: { name: string; value: number }[];
  height?: number;
  width?: number;
}

const COLORS: Record<string, string> = {
  Critical: '#e45d74',
  High: '#e9a331',
  Medium: '#8879f4',
  Low: '#18bfa8',
};

export function RiskDonutChart({ data, width, height }: RiskDonutChartProps) {
  const normalizedData = useMemo(
    () =>
      data
        .map((item) => ({
          ...item,
          value: Number.isFinite(Number(item.value)) ? Math.max(0, Number(item.value)) : 0,
        }))
        .filter((item) => item.value > 0),
    [data]
  );
  const total = useMemo(
    () => normalizedData.reduce((acc, curr) => acc + curr.value, 0),
    [normalizedData]
  );
  const chartData =
    normalizedData.length > 0 ? normalizedData : [{ name: 'No classified risk', value: 1 }];

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-surface border border-default p-2.5 shadow-elevated rounded-xl">
          <p className="text-heading text-xs font-semibold m-0">{`${payload[0].name}: ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <PieChart width={width ?? 240} height={height ?? 240}>
      <Pie
        data={chartData}
        cx="50%"
        cy="50%"
        innerRadius="58%"
        outerRadius="80%"
        paddingAngle={4}
        dataKey="value"
        stroke="none"
      >
        {chartData.map((entry, index) => (
          <Cell key={`cell-${index}`} fill={COLORS[entry.name] || '#94A3B8'} />
        ))}
      </Pie>
      <Tooltip content={<CustomTooltip />} />
      <Legend
        verticalAlign="bottom"
        height={36}
        iconType="circle"
        wrapperStyle={{ fontSize: '11px', color: 'var(--muted)' }}
      />
      <text
        x="50%"
        y="47%"
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-current text-heading font-mono text-2xl font-bold"
      >
        {total}
      </text>
      <text
        x="50%"
        y="56%"
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-current text-muted text-[11px]"
      >
        {normalizedData.length > 0 ? 'Risk factors' : 'Awaiting data'}
      </text>
    </PieChart>
  );
}
