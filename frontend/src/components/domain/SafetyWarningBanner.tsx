'use client';

import React from 'react';
import { SafetyEscalation } from '@/lib/types';
import { AlertTriangle, ShieldAlert, AlertOctagon, CheckCircle2, Ban } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SafetyWarningBannerProps {
  safety?: SafetyEscalation | null;
  className?: string;
}

export function SafetyWarningBanner({ safety, className }: SafetyWarningBannerProps) {
  if (!safety || safety.escalation_level === 'NONE') {
    return (
      <div className={cn('p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between', className)}>
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-medium text-slate-700">Operational Decision Support Mode:</span>
          <span>Advisory only. Rig crew retains operational control. Autonomous rig manipulation disabled.</span>
        </div>
        <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">IADC / API RP 59 Compliant</span>
      </div>
    );
  }

  const isWellControl = safety.escalation_level === 'CRITICAL_WELL_CONTROL';

  return (
    <div
      className={cn(
        'p-4 rounded-xl border-2 shadow-md transition-all',
        isWellControl
          ? 'bg-red-50/90 border-red-500 text-red-950'
          : 'bg-amber-50/90 border-amber-500 text-amber-950',
        className
      )}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            'p-2 rounded-lg shrink-0',
            isWellControl ? 'bg-red-500 text-white' : 'bg-amber-500 text-white'
          )}
        >
          {isWellControl ? (
            <AlertOctagon className="w-6 h-6 animate-pulse" />
          ) : (
            <AlertTriangle className="w-6 h-6" />
          )}
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sm tracking-tight flex items-center gap-2">
              <span>{safety.title}</span>
              {safety.mandatory_stop_work && (
                <span className="bg-red-700 text-white text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-full">
                  Stop Work Required
                </span>
              )}
            </h4>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/70 border border-current">
              {safety.escalation_level.replace('_', ' ')}
            </span>
          </div>

          <p className="text-xs leading-relaxed opacity-90">{safety.message}</p>

          <div
            className={cn(
              'p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2',
              isWellControl ? 'bg-red-100/80 text-red-900' : 'bg-amber-100/80 text-amber-900'
            )}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Required Action: {safety.action_required}</span>
          </div>

          {safety.prohibited_autonomous_actions && safety.prohibited_autonomous_actions.length > 0 && (
            <div className="pt-2 border-t border-current/10">
              <div className="text-[11px] font-bold flex items-center gap-1.5 opacity-90 mb-1">
                <Ban className="w-3.5 h-3.5 text-red-600" />
                <span>Strictly Prohibited Autonomous Rig Actions:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] opacity-80 pl-5 list-disc">
                {safety.prohibited_autonomous_actions.map((act, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                    <span>{act}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
