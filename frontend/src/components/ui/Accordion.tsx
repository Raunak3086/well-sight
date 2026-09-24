'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

export interface AccordionItemData {
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  content: React.ReactNode;
  badge?: React.ReactNode;
}

export interface AccordionProps {
  items: AccordionItemData[];
  defaultOpenId?: string;
  allowMultiple?: boolean;
  className?: string;
}

export function Accordion({
  items,
  defaultOpenId,
  allowMultiple = false,
  className,
}: AccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>(
    defaultOpenId ? [defaultOpenId] : []
  );

  const toggle = (id: string) => {
    if (allowMultiple) {
      setOpenIds((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
      );
    } else {
      setOpenIds((prev) => (prev.includes(id) ? [] : [id]));
    }
  };

  return (
    <div className={cn('divide-y divide-default border border-default rounded-xl overflow-hidden bg-surface', className)}>
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);

        return (
          <div key={item.id} className="transition-colors">
            <button
              type="button"
              onClick={() => toggle(item.id)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-subtle/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <div className="flex items-center gap-3 min-w-0 pr-4">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-heading truncate">
                    {item.title}
                  </span>
                  {item.subtitle && (
                    <span className="text-xs text-muted mt-0.5">{item.subtitle}</span>
                  )}
                </div>
                {item.badge && <div className="shrink-0">{item.badge}</div>}
              </div>

              <ChevronDown
                className={cn(
                  'w-4 h-4 text-muted transition-transform duration-200 shrink-0',
                  isOpen && 'transform rotate-180 text-primary'
                )}
              />
            </button>

            {isOpen && (
              <div className="px-4 pb-4 pt-1 text-xs text-muted leading-relaxed border-t border-default/40 bg-surface-subtle/20 animate-fade-in">
                {item.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
