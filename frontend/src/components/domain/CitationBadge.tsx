'use client';

import React, { useState } from 'react';
import { SourceCitation } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { FileText, ExternalLink, ChevronDown, ChevronUp, Quote, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CitationBadgeProps {
  citation: SourceCitation;
  className?: string;
  showPreview?: boolean;
}

export function CitationBadge({ citation, className, showPreview = false }: CitationBadgeProps) {
  const [expanded, setExpanded] = useState(showPreview);

  if (!citation) return null;

  return (
    <div className={cn('inline-flex flex-col text-xs', className)}>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors border border-slate-200 group"
      >
        <FileText className="w-3.5 h-3.5 text-blue-600 group-hover:text-blue-700" />
        <span className="truncate max-w-[140px] font-mono text-[11px]">{citation.document_name}</span>
        {citation.page_number && (
          <Badge variant="info" className="py-0 px-1 text-[10px] leading-tight">
            p. {citation.page_number}
          </Badge>
        )}
        {expanded ? (
          <ChevronUp className="w-3 h-3 text-slate-400" />
        ) : (
          <ChevronDown className="w-3 h-3 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="mt-2 p-3 bg-white rounded-lg border border-slate-200 shadow-sm text-xs text-slate-700 space-y-2 max-w-md animate-in fade-in-50 duration-150">
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              <CheckCircle className="w-3 h-3 text-emerald-500" />
              Verified DDR Evidence Citation
            </div>
            {citation.section && (
              <span className="text-[10px] text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">
                {citation.section}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <div className="font-medium text-slate-800 text-[11px] flex items-center justify-between">
              <span>Source: {citation.document_name}</span>
              {citation.page_number && <span>Page: {citation.page_number}</span>}
            </div>

            {citation.source_excerpt && (
              <div className="relative pl-3 border-l-2 border-blue-400 text-slate-600 bg-blue-50/40 p-2 rounded-r text-[11px] leading-relaxed italic">
                <Quote className="w-3 h-3 text-blue-300 absolute -top-1 left-0.5" />
                "{citation.source_excerpt}"
              </div>
            )}
          </div>

          {citation.bbox && (
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1 pt-1 border-t border-slate-100">
              <span>Doc Bounding Box:</span>
              <span>[x0: {citation.bbox.x0}, y0: {citation.bbox.y0}, x1: {citation.bbox.x1}, y1: {citation.bbox.y1}]</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
