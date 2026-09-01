'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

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
  const getSeverityColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical': return 'border-l-[#EF4444]';
      case 'high': return 'border-l-[#F97316]';
      case 'medium': return 'border-l-[#F59E0B]';
      case 'low': return 'border-l-[#22C55E]';
      default: return 'border-l-[#64748B]';
    }
  };

  const formattedTime = new Date(alert.timestamp).toLocaleString();

  return (
    <Card className={cn("p-5 relative bg-white shadow-sm border border-default rounded-xl border-l-[3px]", getSeverityColor(alert.severity))}>
      {onDismiss && (
        <button 
          onClick={() => onDismiss(alert.alert_id)}
          className="absolute top-3 right-3 text-muted hover:text-heading transition-colors"
          aria-label="Dismiss alert"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      
      <div className="flex items-center gap-3 mb-2 pr-6">
        <Badge className="rounded-md capitalize">{alert.severity}</Badge>
        <h4 className="text-[16px] font-semibold text-heading m-0">{alert.title}</h4>
        <span className="text-[12px] text-muted ml-auto">{formattedTime}</span>
      </div>
      
      <p className="text-[14px] text-heading mb-3">{alert.message}</p>
      
      <div className="text-[12px] text-muted font-medium mb-3">
        Well ID: {alert.well_id}
      </div>

      {alert.recommended_action && (
        <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-[14px] text-heading">
          <strong>Tip:</strong> {alert.recommended_action}
        </div>
      )}
    </Card>
  );
}
