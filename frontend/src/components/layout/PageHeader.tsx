import React, { ReactNode } from 'react';
import Link from 'next/link';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: BreadcrumbItem[];
}

export function PageHeader({ title, description, actions, breadcrumb }: PageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 w-full">
      <div className="flex flex-col space-y-1.5">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav className="flex items-center space-x-2 text-sm text-slate-500 mb-1">
            {breadcrumb.map((item, index) => {
              const isLast = index === breadcrumb.length - 1;
              return (
                <div key={index} className="flex items-center space-x-2">
                  {item.href && !isLast ? (
                    <Link href={item.href} className="hover:text-slate-900 transition-colors">
                      {item.label}
                    </Link>
                  ) : (
                    <span className={isLast ? "text-slate-900 font-medium" : ""}>
                      {item.label}
                    </span>
                  )}
                  {!isLast && <span className="text-slate-300">/</span>}
                </div>
              );
            })}
          </nav>
        )}
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-slate-500">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center space-x-3 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
