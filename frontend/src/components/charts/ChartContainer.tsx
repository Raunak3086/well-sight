'use client';

import React, { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { ResponsiveContainer } from 'recharts';

export interface ChartContainerProps {
  title: string;
  children: ReactNode;
  height?: number;
  action?: ReactNode;
}

export function ChartContainer({ title, children, height = 300, action }: ChartContainerProps) {
  return (
    <Card className="rounded-xl shadow-sm bg-white border border-default flex flex-col w-full h-full overflow-hidden">
      <div className="flex flex-row items-center justify-between border-b border-default p-5 pb-4 bg-white">
        <h3 className="text-[16px] font-semibold text-heading m-0">{title}</h3>
        {action && <div>{action}</div>}
      </div>
      <div className="p-5 w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
