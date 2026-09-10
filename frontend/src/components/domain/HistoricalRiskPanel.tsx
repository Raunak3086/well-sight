'use client';

import React, { useState, useEffect } from 'react';
import { RAGSearchRequest, RAGSearchResponse, EvidenceItem } from '@/lib/types';
import { searchGraphRAG } from '@/lib/api';
import { EvidenceCard } from './EvidenceCard';
import { HistoricalEventTimeline } from './HistoricalEventTimeline';
import { GraphContextCard } from './GraphContextCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Search, Filter, Layers, Compass, AlertOctagon, Network, RefreshCw, Sparkles, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HistoricalRiskPanelProps {
  initialQuery?: string;
  initialWellId?: string;
  initialFormation?: string;
  className?: string;
}

export function HistoricalRiskPanel({
  initialQuery = 'lost circulation in limestone',
  initialWellId,
  initialFormation,
  className,
}: HistoricalRiskPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [wellId, setWellId] = useState(initialWellId || '');
  const [formation, setFormation] = useState(initialFormation || '');
  const [eventType, setEventType] = useState('');
  const [depthFrom, setDepthFrom] = useState('');
  const [depthTo, setDepthTo] = useState('');
  const [activeTab, setActiveTab] = useState<'evidence' | 'timeline' | 'graph'>('evidence');

  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<RAGSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const req: RAGSearchRequest = {
        query: query.trim(),
        well_id: wellId.trim() || undefined,
        formation: formation.trim() || undefined,
        event_type: eventType || undefined,
        depth_from_m: depthFrom ? parseFloat(depthFrom) : undefined,
        depth_to_m: depthTo ? parseFloat(depthTo) : undefined,
        top_k: 10,
        include_graph_expansion: true,
      };
      const res = await searchGraphRAG(req);
      setResponse(res);
    } catch (err: any) {
      setError(err.message || 'GraphRAG search failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const eventTypeOptions = [
    { value: '', label: 'All Event Types' },
    { value: 'kick', label: 'Kick / Influx' },
    { value: 'loss_circulation', label: 'Lost Circulation' },
    { value: 'stuck_pipe', label: 'Stuck Pipe' },
    { value: 'high_torque', label: 'High Torque' },
    { value: 'wellbore_instability', label: 'Wellbore Instability' },
    { value: 'cement_failure', label: 'Cement / Shoe Failure' },
    { value: 'casing_problem', label: 'Casing Problem' },
  ];

  return (
    <div className={cn('bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-5', className)}>
      {/* Search Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
              placeholder="Search historical DDR evidence, lessons learned, or hazard mitigations..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <Button
            type="button"
            onClick={handleSearch}
            isLoading={loading}
            className="w-full md:w-auto px-5"
          >
            <Sparkles className="w-4 h-4 mr-1.5" />
            Search Evidence
          </Button>
        </div>

        {/* Strict Metadata Filter Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2.5 text-xs">
          <span className="text-slate-400 font-medium flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </span>

          <input
            type="text"
            placeholder="Formation (e.g. Tipam)"
            value={formation}
            onChange={e => setFormation(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 w-36 focus:outline-none focus:border-blue-500"
          />

          <select
            value={eventType}
            onChange={e => setEventType(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 focus:outline-none focus:border-blue-500"
          >
            {eventTypeOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <input
              type="number"
              placeholder="Min Depth (m)"
              value={depthFrom}
              onChange={e => setDepthFrom(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 w-24 focus:outline-none focus:border-blue-500"
            />
            <span className="text-slate-400">-</span>
            <input
              type="number"
              placeholder="Max Depth (m)"
              value={depthTo}
              onChange={e => setDepthTo(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 w-24 focus:outline-none focus:border-blue-500"
            />
          </div>

          <input
            type="text"
            placeholder="Well ID (optional)"
            value={wellId}
            onChange={e => setWellId(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 w-32 focus:outline-none focus:border-blue-500"
          />

          {(formation || eventType || depthFrom || depthTo || wellId) && (
            <button
              type="button"
              onClick={() => {
                setFormation('');
                setEventType('');
                setDepthFrom('');
                setDepthTo('');
                setWellId('');
              }}
              className="text-xs text-red-500 hover:text-red-700 underline font-medium ml-auto"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Query Transparency & Metadata Ribbon */}
      {response && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Retrieved <strong className="text-slate-800">{response.results.length}</strong> evidence items from{' '}
              <strong className="text-slate-800">{response.retrieval_metadata.candidates_after_filtering}</strong> matching candidates
            </span>
            <span>•</span>
            <span className="font-mono">Latency: {response.retrieval_metadata.latency_ms} ms</span>
            <span>•</span>
            <Badge variant="info" className="text-[10px] font-mono uppercase">
              {response.retrieval_metadata.mode}
            </Badge>
          </div>

          {/* View Tab Selector */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('evidence')}
              className={cn(
                'px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5',
                activeTab === 'evidence' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Evidence Cards ({response.results.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={cn(
                'px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5',
                activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('graph')}
              className={cn(
                'px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5',
                activeTab === 'graph' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <Network className="w-3.5 h-3.5" />
              Graph Relationships
            </button>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
          {error}
        </div>
      )}

      {/* Content Area Based on Active Tab */}
      {response && (
        <div className="space-y-4">
          {activeTab === 'evidence' && (
            <div className="space-y-3">
              {response.results.length > 0 ? (
                response.results.map((ev, idx) => (
                  <EvidenceCard key={ev.evidence_id || idx} evidence={ev} />
                ))
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                  No historical evidence records found matching the exact metadata constraints.
                </div>
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <HistoricalEventTimeline events={response.results} />
          )}

          {activeTab === 'graph' && (
            <GraphContextCard graphContext={response.graph_context} />
          )}
        </div>
      )}
    </div>
  );
}
