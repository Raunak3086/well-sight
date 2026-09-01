import React from 'react';
import { cn } from '@/lib/utils';

export interface FilterBarProps {
  filters: { label: string; value: string }[];
  activeFilters: string[];
  onToggle: (value: string) => void;
}

export function FilterBar({ filters, activeFilters, onToggle }: FilterBarProps) {
  return (
    <div className="flex overflow-x-auto md:flex-wrap gap-2 pb-2 md:pb-0 scrollbar-hide">
      {filters.map((filter) => {
        const isActive = activeFilters.includes(filter.value);
        return (
          <button
            key={filter.value}
            onClick={() => onToggle(filter.value)}
            className={cn(
              'whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition-colors',
              isActive 
                ? 'bg-primary text-white border border-primary shadow-sm' 
                : 'bg-white border border-default text-muted hover:border-primary/50 hover:text-heading'
            )}
          >
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}
