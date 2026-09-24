'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface TimelineItem {
  id: string | number;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  timestamp?: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  status?: 'default' | 'success' | 'warning' | 'danger' | 'info';
}

export interface TimelineProps {
  items: TimelineItem[];
  className?: string;
}

const statusDotStyles = {
  default: 'bg-slate-400 border-surface',
  success: 'bg-emerald-500 border-surface ring-2 ring-emerald-500/20',
  warning: 'bg-amber-500 border-surface ring-2 ring-amber-500/20',
  danger:  'bg-red-500 border-surface ring-2 ring-red-500/20',
  info:    'bg-blue-500 border-surface ring-2 ring-blue-500/20',
};

export function Timeline({ items, className }: TimelineProps) {
  if (items.length === 0) return null;

  return (
    <div className={cn('relative pl-6 space-y-6', className)}>
      {/* Vertical line connecting nodes */}
      <div className="absolute top-2 bottom-2 left-2.5 w-0.5 bg-default -translate-x-1/2" />

      {items.map((item) => {
        const status = item.status || 'default';

        return (
          <div key={item.id} className="relative group">
            {/* Node marker */}
            <div
              className={cn(
                'absolute -left-6 top-1.5 w-3 h-3 rounded-full border-2 transition-transform duration-150 group-hover:scale-125',
                statusDotStyles[status]
              )}
            >
              {item.icon && (
                <div className="absolute inset-0 flex items-center justify-center">
                  {item.icon}
                </div>
              )}
            </div>

            {/* Event content */}
            <div className="bg-surface border border-default rounded-xl p-3.5 shadow-xs transition-shadow hover:shadow-card-hover">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold text-heading leading-tight">
                    {item.title}
                  </h4>
                  {item.badge && <div>{item.badge}</div>}
                </div>
                {item.timestamp && (
                  <span className="text-[11px] font-mono text-muted shrink-0">
                    {item.timestamp}
                  </span>
                )}
              </div>

              {item.subtitle && (
                <p className="text-xs text-muted mb-1 font-medium">{item.subtitle}</p>
              )}

              {item.description && (
                <div className="text-xs text-muted leading-relaxed mt-1">
                  {item.description}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
