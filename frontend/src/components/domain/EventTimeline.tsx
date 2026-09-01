'use client';

import React, { useState } from 'react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import {
  Zap,
  Droplets,
  Wrench,
  Flame,
  Activity,
  Clock,
  ChevronDown,
  ChevronUp,
  Gauge,
  ArrowDownCircle,
  AlertTriangle,
} from 'lucide-react';

export interface WellTimelineEvent {
  type: string;
  depth_m: number;
  npt_hours: number;
  description: string;
  mud_weight_ppg: number;
}

export interface EventTimelineProps {
  /**
   * Array of well events encountered during drilling operations.
   */
  events: WellTimelineEvent[];
  /**
   * Optional custom CSS class name.
   */
  className?: string;
}

interface EventConfig {
  label: string;
  badgeVariant: BadgeVariant;
  nodeColor: string;
  ringColor: string;
  icon: React.ReactNode;
}

function getEventConfig(type: string): EventConfig {
  const t = (type || '').toLowerCase();
  if (t.includes('kick')) {
    return {
      label: 'Gas / Kick',
      badgeVariant: 'critical',
      nodeColor: 'bg-red-500',
      ringColor: 'ring-red-100',
      icon: <Zap className="w-4 h-4 text-red-600" />,
    };
  }
  if (t.includes('blowout')) {
    return {
      label: 'Blowout Risk',
      badgeVariant: 'critical',
      nodeColor: 'bg-red-600',
      ringColor: 'ring-red-100',
      icon: <Flame className="w-4 h-4 text-red-600" />,
    };
  }
  if (t.includes('loss') || t.includes('circulation')) {
    return {
      label: 'Loss Circulation',
      badgeVariant: 'high',
      nodeColor: 'bg-orange-500',
      ringColor: 'ring-orange-100',
      icon: <Droplets className="w-4 h-4 text-orange-600" />,
    };
  }
  if (t.includes('stuck') || t.includes('pipe')) {
    return {
      label: 'Stuck Pipe',
      badgeVariant: 'warning',
      nodeColor: 'bg-amber-500',
      ringColor: 'ring-amber-100',
      icon: <Wrench className="w-4 h-4 text-amber-600" />,
    };
  }
  if (t.includes('torque') || t.includes('drag')) {
    return {
      label: 'Torque / Drag Spike',
      badgeVariant: 'medium',
      nodeColor: 'bg-yellow-500',
      ringColor: 'ring-yellow-100',
      icon: <Activity className="w-4 h-4 text-yellow-600" />,
    };
  }
  return {
    label: type.replace(/_/g, ' ') || 'Well Event',
    badgeVariant: 'info',
    nodeColor: 'bg-blue-500',
    ringColor: 'ring-blue-100',
    icon: <Activity className="w-4 h-4 text-blue-600" />,
  };
}

/**
 * EventTimeline renders an interactive vertical timeline of well events
 * highlighting operational risks, depth correlation, NPT hours, and mud weight.
 */
export function EventTimeline({ events = [], className }: EventTimelineProps) {
  // Store expanded state per event index
  const [expandedIndices, setExpandedIndices] = useState<Record<number, boolean>>({
    0: true, // Expand first item by default
  });

  const toggleExpand = (index: number) => {
    setExpandedIndices((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const expandAll = () => {
    const all: Record<number, boolean> = {};
    events.forEach((_, idx) => {
      all[idx] = true;
    });
    setExpandedIndices(all);
  };

  const collapseAll = () => {
    setExpandedIndices({});
  };

  if (!events || events.length === 0) {
    return (
      <div className={cn('bg-white border border-default rounded-xl p-8 text-center flex flex-col items-center justify-center', className)}>
        <Activity className="w-8 h-8 text-muted mb-2" />
        <p className="text-sm text-heading font-medium">No Historical Events</p>
        <p className="text-xs text-muted">No drilling anomalies or NPT events reported for this well.</p>
      </div>
    );
  }

  // Sort events by depth ascending
  const sortedEvents = [...events].sort((a, b) => (a.depth_m || 0) - (b.depth_m || 0));

  return (
    <div className={cn('bg-white border border-default rounded-xl p-5 shadow-sm space-y-5', className)}>
      {/* Header with quick controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-default pb-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-warning" />
          <h3 className="text-card-title font-semibold text-heading">Drilling Events Timeline</h3>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-muted">
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="text-xs font-medium text-primary hover:underline"
          >
            Expand All
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={collapseAll}
            className="text-xs font-medium text-muted hover:text-heading"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Timeline Container */}
      <div className="relative pl-6 sm:pl-8 space-y-6">
        {/* Continuous vertical timeline line */}
        <div className="absolute left-[11px] sm:left-[15px] top-3 bottom-3 w-0.5 bg-slate-200" />

        {sortedEvents.map((event, idx) => {
          const config = getEventConfig(event.type);
          const isExpanded = !!expandedIndices[idx];

          return (
            <div key={`${event.type}-${event.depth_m}-${idx}`} className="relative">
              {/* Timeline Node Icon */}
              <div
                className={cn(
                  'absolute -left-[23px] sm:-left-[27px] top-4 w-6 h-6 rounded-full border-2 border-white shadow-sm ring-4 flex items-center justify-center transition-transform',
                  config.nodeColor,
                  config.ringColor
                )}
              >
                <div className="w-2 h-2 rounded-full bg-white" />
              </div>

              {/* Event Card */}
              <div
                className={cn(
                  'border rounded-xl transition-all duration-200 bg-white overflow-hidden',
                  isExpanded ? 'border-primary/40 shadow-md' : 'border-default hover:border-slate-300 shadow-sm'
                )}
              >
                {/* Header (Clickable toggle) */}
                <div
                  onClick={() => toggleExpand(idx)}
                  className="p-4 cursor-pointer select-none flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="p-1.5 rounded-md bg-slate-100 flex items-center justify-center shrink-0">
                      {config.icon}
                    </div>
                    <Badge variant={config.badgeVariant} className="font-semibold capitalize">
                      {config.label}
                    </Badge>
                    <span className="text-xs font-medium text-muted flex items-center gap-1">
                      <ArrowDownCircle className="w-3.5 h-3.5 text-slate-400" />
                      {event.depth_m?.toLocaleString() ?? 0} m
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {event.npt_hours > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-100">
                        <Clock className="w-3 h-3 text-red-500" />
                        {event.npt_hours} hrs NPT
                      </span>
                    )}
                    {event.mud_weight_ppg > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100">
                        <Gauge className="w-3 h-3 text-blue-500" />
                        {event.mud_weight_ppg} ppg
                      </span>
                    )}
                    <button
                      type="button"
                      className="p-1 rounded text-muted hover:text-heading"
                      aria-label={isExpanded ? 'Collapse' : 'Expand'}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Collapsible Content */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-3 bg-surface/40">
                    {event.description ? (
                      <p className="text-sm text-heading leading-relaxed">
                        {event.description}
                      </p>
                    ) : (
                      <p className="text-xs text-muted italic">No additional event description logged.</p>
                    )}

                    {/* Operational Metrics Sub-Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className="bg-white border border-default rounded-lg p-2.5">
                        <span className="text-[11px] font-medium text-muted uppercase tracking-wider block">
                          Event Depth
                        </span>
                        <span className="text-sm font-bold text-heading">
                          {event.depth_m?.toLocaleString() ?? '—'} m
                        </span>
                      </div>
                      <div className="bg-white border border-default rounded-lg p-2.5">
                        <span className="text-[11px] font-medium text-muted uppercase tracking-wider block">
                          Non-Productive Time
                        </span>
                        <span className="text-sm font-bold text-red-600">
                          {event.npt_hours ?? 0} hrs
                        </span>
                      </div>
                      <div className="bg-white border border-default rounded-lg p-2.5">
                        <span className="text-[11px] font-medium text-muted uppercase tracking-wider block">
                          Mud Weight Active
                        </span>
                        <span className="text-sm font-bold text-heading">
                          {event.mud_weight_ppg ? `${event.mud_weight_ppg} ppg` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
