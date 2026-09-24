'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { X, Lightbulb } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';

export interface AlertCardProps {
  alert: {
    alert_id: string;
    timestamp: number;
    well_id: string;
    severity: string;
    title: string;
    message: string;
    recommended_action?: string;
  };
  onDismiss?: (id: string) => void;
}

export function AlertCard({ alert, onDismiss }: AlertCardProps) {
  const getSeverityBorder = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical': return 'border-l-danger-500';
      case 'high': return 'border-l-amber-500';
      case 'medium': return 'border-l-warning-500';
      case 'low': return 'border-l-success-500';
      default: return 'border-l-border';
    }
  };

  const getBadgeVariant = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical':
      case 'high':
        return 'danger' as const;
      case 'medium':
        return 'warning' as const;
      case 'low':
        return 'success' as const;
      default:
        return 'neutral' as const;
    }
  };

  const formattedTime = formatDateTime(alert.timestamp);

  return (
    <Card className={cn(
      "p-4 relative bg-surface shadow-sm border border-border rounded-xl border-l-4 transition-all",
      getSeverityBorder(alert.severity)
    )}>
      {onDismiss && (
        <button 
          onClick={() => onDismiss(alert.alert_id)}
          className="absolute top-3.5 right-3.5 text-muted hover:text-foreground p-1 rounded-md hover:bg-surface-secondary transition-colors"
          aria-label="Dismiss alert"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      
      <div className="flex items-center gap-2.5 mb-2 pr-6 flex-wrap">
        <Badge variant={getBadgeVariant(alert.severity)} className="capitalize text-[10px]">
          {alert.severity}
        </Badge>
        <h4 className="text-sm font-bold text-foreground m-0">{alert.title}</h4>
        <span className="text-[11px] text-muted font-mono ml-auto">{formattedTime}</span>
      </div>
      
      <p className="text-xs text-muted leading-relaxed mb-3">{alert.message}</p>
      
      <div className="text-[11px] text-muted font-mono mb-2">
        Well ID: <span className="font-semibold text-foreground">{alert.well_id}</span>
      </div>

      {alert.recommended_action && (
        <div className="bg-primary/10 border border-primary/20 rounded-lg p-2.5 text-xs text-foreground flex items-start gap-2">
          <Lightbulb className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
          <div>
            <strong className="text-primary font-semibold">Recommendation: </strong>
            <span className="text-muted">{alert.recommended_action}</span>
          </div>
        </div>
      )}
    </Card>
  );
}
