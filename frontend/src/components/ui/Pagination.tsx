'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  className?: string;
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  className,
}: PaginationProps) {
  if (totalPages <= 1 && !totalItems) return null;

  const renderPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');

      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);

      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i);
      }

      if (currentPage < totalPages - 2) pages.push('...');
      if (!pages.includes(totalPages)) pages.push(totalPages);
    }

    return pages.map((page, index) => {
      if (page === '...') {
        return (
          <span key={`dots-${index}`} className="px-2 py-1 text-xs text-muted select-none">
            ...
          </span>
        );
      }

      const isCurrent = page === currentPage;
      return (
        <button
          key={page}
          type="button"
          onClick={() => onPageChange(page as number)}
          aria-current={isCurrent ? 'page' : undefined}
          className={cn(
            'min-w-[32px] h-8 px-2 text-xs font-medium rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
            isCurrent
              ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
              : 'text-muted hover:text-heading hover:bg-surface-subtle'
          )}
        >
          {page}
        </button>
      );
    });
  };

  const startItem = pageSize ? (currentPage - 1) * pageSize + 1 : undefined;
  const endItem = pageSize && totalItems ? Math.min(currentPage * pageSize, totalItems) : undefined;

  return (
    <div
      role="navigation"
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-4 py-3 text-xs text-muted', className)}
    >
      {totalItems !== undefined && startItem !== undefined && endItem !== undefined ? (
        <span className="text-muted">
          Showing <strong className="text-heading font-medium">{startItem}</strong> to{' '}
          <strong className="text-heading font-medium">{endItem}</strong> of{' '}
          <strong className="text-heading font-medium">{totalItems}</strong> items
        </span>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage <= 1}
          aria-label="First page"
          className="p-1.5 rounded-lg text-muted hover:text-heading hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="p-1.5 rounded-lg text-muted hover:text-heading hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-0.5 mx-1">{renderPageNumbers()}</div>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="p-1.5 rounded-lg text-muted hover:text-heading hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage >= totalPages}
          aria-label="Last page"
          className="p-1.5 rounded-lg text-muted hover:text-heading hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
