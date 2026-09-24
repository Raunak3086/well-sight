'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  showHome?: boolean;
  className?: string;
}

export function Breadcrumb({ items, showHome = true, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center text-xs text-muted', className)}>
      <ol className="flex items-center gap-1.5 flex-wrap">
        {showHome && (
          <li className="inline-flex items-center">
            <Link
              href="/dashboard"
              className="hover:text-heading transition-colors inline-flex items-center gap-1 text-muted"
              title="Dashboard"
            >
              <Home className="w-3.5 h-3.5" />
            </Link>
          </li>
        )}

        {showHome && items.length > 0 && (
          <ChevronRight className="w-3 h-3 text-muted/60 shrink-0" />
        )}

        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <React.Fragment key={index}>
              <li className="inline-flex items-center gap-1.5">
                {item.href && !isLast ? (
                  <Link
                    href={item.href}
                    className="hover:text-heading transition-colors inline-flex items-center gap-1"
                  >
                    {item.icon && <span>{item.icon}</span>}
                    <span>{item.label}</span>
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={cn(
                      'inline-flex items-center gap-1 font-medium',
                      isLast ? 'text-heading font-semibold' : 'text-muted'
                    )}
                  >
                    {item.icon && <span>{item.icon}</span>}
                    <span>{item.label}</span>
                  </span>
                )}
              </li>

              {!isLast && (
                <ChevronRight className="w-3 h-3 text-muted/60 shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
