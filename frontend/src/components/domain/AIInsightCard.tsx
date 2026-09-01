'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { Brain, Lightbulb, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AIInsightCardProps {
  summary: string;
  topRisk?: {
    factor: string;
    severity: string;
    detail: string;
    confidence: number;
  };
  recommendation?: string;
  supportingWells?: string[];
  isLoading?: boolean;
}

export function AIInsightCard({ summary, topRisk, recommendation, supportingWells, isLoading }: AIInsightCardProps) {
  if (isLoading) {
    return (
      <Card className="rounded-xl overflow-hidden shadow-sm bg-white border border-default">
        <div className="bg-blue-50 border-b border-blue-100 p-4 flex items-center gap-2">
          <Brain className="text-primary w-5 h-5" />
          <h3 className="text-[16px] font-semibold text-primary m-0">AI Risk Assessment</h3>
        </div>
        <div className="p-5 flex flex-col gap-4">
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-4 w-5/6 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="rounded-xl overflow-hidden shadow-sm bg-white border border-default">
      <div className="bg-blue-50 border-b border-blue-100 p-4 flex items-center gap-2">
        <Brain className="text-primary w-5 h-5" />
        <h3 className="text-[16px] font-semibold text-primary m-0">AI Risk Assessment</h3>
      </div>
      
      <div className="p-5 flex flex-col gap-5">
        <p className="text-[14px] text-heading leading-relaxed m-0">
          {summary}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {topRisk && (
            <div className="bg-surface border border-default rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="w-4 h-4 text-warning" />
                <h4 className="text-[14px] font-semibold text-heading m-0">Top Risk: {topRisk.factor}</h4>
              </div>
              <Badge className="mb-2 capitalize rounded-md">{topRisk.severity}</Badge>
              <p className="text-[12px] text-muted mb-3">{topRisk.detail}</p>
              
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[12px] text-muted">
                  <span>Confidence</span>
                  <span>{topRisk.confidence}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5">
                  <div 
                    className="bg-primary h-1.5 rounded-full" 
                    style={{ width: `${topRisk.confidence}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {recommendation && (
            <div className="bg-surface border border-default rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Lightbulb className="w-4 h-4 text-accent" />
                <h4 className="text-[14px] font-semibold text-heading m-0">Recommendation</h4>
              </div>
              <p className="text-[14px] text-heading m-0">
                {recommendation}
              </p>
            </div>
          )}
        </div>

        {supportingWells && supportingWells.length > 0 && (
          <div className="text-[12px] text-muted mt-1 border-t border-default pt-4">
            Supporting Evidence: {supportingWells.join(', ')}
          </div>
        )}
      </div>
    </Card>
  );
}
