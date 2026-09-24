'use client';

import React, { ReactNode } from 'react';
import { Breadcrumb, BreadcrumbItem } from '@/components/ui/Breadcrumb';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  action?: ReactNode;
  breadcrumb?: BreadcrumbItem[];
  breadcrumbs?: BreadcrumbItem[];
  kicker?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
  action,
  breadcrumb,
  breadcrumbs,
  kicker = 'NWIS / Intelligence workspace',
  className,
}: PageHeaderProps) {
  const activeBreadcrumbs = breadcrumb || breadcrumbs;
  const activeActions = actions || action;

  return (
    <div
      className={cn(
        'page-intro flex flex-col md:flex-row md:items-end justify-between gap-5 w-full',
        className
      )}
    >
        <div className="page-intro__copy relative z-1 flex flex-col space-y-2 min-w-0">
        {activeBreadcrumbs && activeBreadcrumbs.length > 0 && (
          <div className="mb-1 opacity-80">
            <Breadcrumb items={activeBreadcrumbs} showHome />
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <span className="eyebrow">{kicker}</span>
          {badge && <div>{badge}</div>}
        </div>

        <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.65rem] leading-[1.05] font-extrabold text-foreground tracking-[-0.045em]">
          {title}
        </h1>

        {description && (
          <p className="text-sm text-muted max-w-3xl leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {activeActions && (
        <div className="page-intro__actions relative z-1 flex items-center gap-2 shrink-0 flex-wrap md:justify-end">
          {activeActions}
        </div>
      )}
    </div>
  );
}
