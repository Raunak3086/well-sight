import React from 'react';
import { MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';

export interface WellCardProps {
  well: {
    well_id: string;
    name: string;
    distance_km: number;
    events: string[];
    total_depth_m?: number;
  };
  isSelected?: boolean;
  onClick?: () => void;
}

export function WellCard({ well, isSelected, onClick }: WellCardProps) {
  const getEventColor = (event: string) => {
    const e = event.toLowerCase();
    if (e.includes('kick') || e.includes('blowout')) return 'bg-rose-500';
    if (e.includes('loss')) return 'bg-amber-500';
    if (e.includes('stuck')) return 'bg-purple-500';
    return 'bg-emerald-500';
  };

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={cn(
        'flex items-center p-3.5 rounded-2xl border cursor-pointer transition-all duration-150 select-none text-left',
        isSelected
          ? 'bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30'
          : 'bg-surface border-border hover:border-primary/40 hover:bg-surface-secondary/70'
      )}
    >
      <div className={cn(
        'shrink-0 w-10 h-10 flex items-center justify-center rounded-xl mr-3.5 transition-colors',
        isSelected ? 'bg-primary text-primary-foreground' : 'bg-surface-secondary text-primary border border-border'
      )}>
        <MapPin className="w-5 h-5" />
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="text-foreground font-bold text-sm truncate leading-tight">{well.name}</h4>
        <div className="flex items-center text-xs text-muted mt-1 space-x-2 font-mono">
          <span>{well.distance_km.toFixed(1)} km</span>
          {well.total_depth_m && (
            <>
              <span className="w-1 h-1 rounded-full bg-border" />
              <span>{well.total_depth_m.toLocaleString()} m TD</span>
            </>
          )}
        </div>
      </div>

      <div className="shrink-0 ml-3 flex flex-col items-end space-y-1">
        {well.events.length > 0 ? (
          <div className="flex -space-x-1">
            {well.events.slice(0, 3).map((event, idx) => (
              <div
                key={idx}
                title={event}
                className={cn('w-3 h-3 rounded-full border-2 border-surface ring-1 ring-border shadow-xs', getEventColor(event))}
              />
            ))}
            {well.events.length > 3 && (
              <div className="w-3 h-3 rounded-full bg-surface-secondary border-2 border-surface ring-1 ring-border shadow-xs flex items-center justify-center text-[7px] font-bold text-muted">
                +
              </div>
            )}
          </div>
        ) : (
          <Badge variant="success" size="sm" className="text-[10px] px-1.5 py-0">Nominal</Badge>
        )}
        <span className="text-[11px] text-muted font-medium font-mono">{well.events.length} event{well.events.length !== 1 ? 's' : ''}</span>
      </div>
    </div>
  );
}
