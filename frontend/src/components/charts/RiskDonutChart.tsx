'use client';

import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';

export interface RiskDonutChartProps {
  data: { name: string; value: number }[];
  height?: number;
}

const COLORS: Record<string, string> = {
  Critical: '#EF4444',
  High: '#F97316',
  Medium: '#F59E0B',
  Low: '#22C55E'
};

export function RiskDonutChart({ data, height }: RiskDonutChartProps) {
  const total = useMemo(() => data.reduce((acc, curr) => acc + curr.value, 0), [data]);

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-slate-200 p-2 shadow-sm rounded-md">
          <p className="text-heading text-[14px] font-medium m-0">{`${payload[0].name}: ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <PieChart width={0} height={0}>
      <Pie
        data={data}
        cx="50%"
        cy="50%"
        innerRadius={60}
        outerRadius={100}
        paddingAngle={5}
        dataKey="value"
        stroke="none"
      >
        {data.map((entry, index) => (
          <Cell 
            key={`cell-${index}`} 
            fill={COLORS[entry.name] || '#64748B'} 
          />
        ))}
      </Pie>
      <Tooltip content={<CustomTooltip />} />
      <Legend 
        verticalAlign="bottom" 
        height={36} 
        iconType="circle"
        wrapperStyle={{ fontSize: '12px', color: '#64748B' }}
      />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="text-heading font-bold text-2xl fill-[#0F172A]">
        {total}
      </text>
      <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="text-muted text-xs fill-[#64748B]">
        Total
      </text>
    </PieChart>
  );
}
