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
    if (e.includes('kick') || e.includes('blowout')) return 'bg-danger';
    if (e.includes('loss')) return 'bg-[#F97316]'; // orange-500
    if (e.includes('stuck')) return 'bg-warning';
    return 'bg-success';
  };

  return (
    <div
      onClick={onClick}
      className={cn(
        'flex items-center p-4 bg-white border rounded-xl cursor-pointer transition-all duration-200 ease-in-out',
        'hover:shadow-md hover:border-primary/30',
        isSelected ? 'border-l-[4px] border-l-primary border-y-primary/30 border-r-primary/30 bg-blue-50' : 'border-default',
        !isSelected && 'border-l-[4px] border-l-transparent'
      )}
    >
      <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-section text-primary mr-4">
        <MapPin className="w-5 h-5" />
      </div>
      
      <div className="flex-1 min-w-0">
        <h4 className="text-heading font-semibold text-base truncate">{well.name}</h4>
        <div className="flex items-center text-sm text-muted mt-1 space-x-2">
          <span>{well.distance_km.toFixed(1)} km</span>
          {well.total_depth_m && (
            <>
              <span className="w-1 h-1 rounded-full bg-muted/50" />
              <span>{well.total_depth_m.toLocaleString()} m</span>
            </>
          )}
        </div>
      </div>
      
      <div className="flex-shrink-0 ml-4 flex flex-col items-end space-y-1.5">
        {well.events.length > 0 ? (
          <div className="flex -space-x-1">
            {well.events.slice(0, 3).map((event, idx) => (
              <div 
                key={idx} 
                title={event}
                className={cn('w-3 h-3 rounded-full border border-white ring-1 ring-border-default shadow-sm', getEventColor(event))} 
              />
            ))}
            {well.events.length > 3 && (
              <div className="w-3 h-3 rounded-full bg-gray-200 border border-white ring-1 ring-border-default shadow-sm flex items-center justify-center text-[8px] font-bold">
                +
              </div>
            )}
          </div>
        ) : (
          <Badge variant="success" className="text-[10px] px-1.5 py-0">Safe</Badge>
        )}
        <span className="text-xs text-muted font-medium">{well.events.length} Events</span>
      </div>
    </div>
  );
}
