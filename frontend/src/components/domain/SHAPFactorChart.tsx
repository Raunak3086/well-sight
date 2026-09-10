'use client';

import React from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { FeatureExplanation } from '@/lib/types';
import { BarChart3, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SHAPFactorChartProps {
  factors: FeatureExplanation[] | null;
  title?: string;
  modelName?: string;
  loading?: boolean;
  className?: string;
}

export function SHAPFactorChart({
  factors,
  title = 'SHAP Explainability Attribution',
  modelName = 'TreeExplainer',
  loading,
  className,
}: SHAPFactorChartProps) {
  if (loading) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800 animate-pulse', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[200px]">
          <span className="text-sm text-slate-400">Computing SHAP tree contributions...</span>
        </CardBody>
      </Card>
    );
  }

  if (!factors || factors.length === 0) {
    return (
      <Card className={cn('bg-slate-900/60 border-slate-800', className)}>
        <CardBody className="p-4 flex items-center justify-center min-h-[160px]">
          <span className="text-sm text-slate-500">No SHAP explanation factors available for this condition</span>
        </CardBody>
      </Card>
    );
  }

  const maxImp = Math.max(...factors.map((f) => Math.abs(f.shap_value)), 0.01);

  return (
    <Card className={cn('bg-slate-900/80 border-slate-800', className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info" className="text-[10px] text-sky-400 border-sky-500/30">
            {modelName}
          </Badge>
        </div>
      </CardHeader>

      <CardBody className="p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/60 pb-1.5 font-medium">
          <span>Feature & Measured Value</span>
          <span>SHAP Impact Direction</span>
        </div>

        <div className="space-y-2">
          {factors.map((factor) => {
            const isRiskIncrease = factor.direction === 'increases_risk' || factor.shap_value > 0;
            const barWidth = Math.min(100, Math.round((Math.abs(factor.shap_value) / maxImp) * 100));

            return (
              <div key={factor.feature_name} className="space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-slate-300 font-medium">{factor.feature_name}</span>
                    <span className="text-slate-500 text-[11px]">({factor.feature_value})</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={cn(
                        'font-mono text-[11px] font-semibold',
                        isRiskIncrease ? 'text-rose-400' : 'text-emerald-400'
                      )}
                    >
                      {factor.shap_value > 0 ? `+${factor.shap_value.toFixed(3)}` : factor.shap_value.toFixed(3)}
                    </span>
                    <span
                      className={cn(
                        'text-[10px] px-1 rounded uppercase font-bold',
                        isRiskIncrease ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                      )}
                    >
                      {isRiskIncrease ? 'Risk +' : 'Risk -'}
                    </span>
                  </div>
                </div>

                {/* Impact Bar */}
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      isRiskIncrease ? 'bg-rose-500' : 'bg-emerald-500'
                    )}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-2 border-t border-slate-800/60">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span>SHAP values describe the model&apos;s decision attribution structure, not proven physical causation.</span>
        </div>
      </CardBody>
    </Card>
  );
}
