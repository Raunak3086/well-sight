'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { chatQuery } from '@/lib/api';
import { ChatResponse, SourceExcerpt } from '@/lib/types';
import { MessageSquare, Send, MapPin, Settings2, Sparkles, FileText, CheckCircle2, ShieldCheck, Database, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HistoricalRiskPanel } from '@/components/domain/HistoricalRiskPanel';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  excerpts?: SourceExcerpt[];
  llm_explained?: boolean;
};

function ChatContent() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [explainWithLlm, setExplainWithLlm] = useState(false);
  const [lat, setLat] = useState('27.4728');
  const [lon, setLon] = useState('94.912');
  const [radius, setRadius] = useState('20');

  const bottomRef = useRef<HTMLDivElement>(null);

  const searchParams = useSearchParams();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (text: string = input) => {
    if (!text.trim()) return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const scope = showFilter ? { lat: parseFloat(lat), lon: parseFloat(lon), radius_km: parseFloat(radius) } : undefined;
      const res = await chatQuery({
        query: text,
        explain_with_llm: explainWithLlm,
        ...scope
      });
      const asstMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: res.answer,
        sources: res.sources,
        excerpts: res.excerpts,
        llm_explained: res.llm_explained
      };
      setMessages(prev => [...prev, asstMsg]);
    } catch (e) {
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Error communicating with NWIS intelligence.'
      }]);
    } finally {
      setLoading(false);
    }
  };

  // Auto-send query from URL search param (e.g. from Topbar search)
  useEffect(() => {
    const q = searchParams.get('query');
    if (q && q.trim()) {
      handleSend(q.trim());
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggestions = [
    "What are the common hazards in the Zechstein formation?",
    "Summarize stuck pipe incidents near well WL-442",
    "Optimal mud weight for deeper limestone sections",
    "Compare ROP between bits used in recent offset wells"
  ];

  const [mode, setMode] = useState<'graphrag' | 'assistant'>('graphrag');

  return (
    <ContentLayout className="min-h-[calc(100vh-4rem)] flex flex-col p-4 md:p-6 space-y-4">
      {/* Top Mode Navigation Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('graphrag')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2',
              mode === 'graphrag'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            )}
          >
            <Database className="w-3.5 h-3.5" />
            GraphRAG Evidence Search
          </button>
          <button
            type="button"
            onClick={() => setMode('assistant')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2',
              mode === 'assistant'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Conversational Assistant
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          {mode === 'graphrag' ? (
            <span className="flex items-center gap-1.5 text-blue-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Audit-Ready Evidence & Strict Metadata Filtering
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-slate-500">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Location-Scoped Conversational Retrieval
            </span>
          )}
        </div>
      </div>

      {mode === 'graphrag' ? (
        <HistoricalRiskPanel />
      ) : (
        <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto bg-white rounded-xl shadow-sm border border-default-border overflow-hidden relative">
          {/* Top Header Bar with Filter & LLM Toggle */}
          <div className="bg-slate-50 border-b border-default-border p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-heading">
                <MapPin className="w-4 h-4 text-muted" />
                <span className="font-medium">Spatial Filter:</span>
                {showFilter ? (
                  <span className="text-primary font-medium">{radius}km around ({lat}, {lon})</span>
                ) : (
                  <span className="text-muted">Off (All Wells)</span>
                )}
              </div>

            {/* Explain with LLM Toggle */}
            <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1 rounded-lg border border-slate-200 text-xs font-medium text-heading hover:border-slate-300 transition-colors shadow-2xs">
              <input
                type="checkbox"
                checked={explainWithLlm}
                onChange={e => setExplainWithLlm(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <Sparkles className={cn("w-3.5 h-3.5", explainWithLlm ? "text-amber-500 fill-amber-500" : "text-slate-400")} />
              <span>Explain in plain language (LLM)</span>
            </label>
          </div>

          <Button variant="secondary" size="sm" onClick={() => setShowFilter(!showFilter)} className="h-8">
            <Settings2 className="w-4 h-4 mr-2" /> {showFilter ? 'Edit Filter' : 'Spatial Scope'}
          </Button>
        </div>

        {showFilter && (
          <div className="bg-white border-b border-default-border p-4 flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Latitude</label>
              <Input className="h-8 text-sm w-32" value={lat} onChange={e => setLat(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Longitude</label>
              <Input className="h-8 text-sm w-32" value={lon} onChange={e => setLon(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Radius (km)</label>
              <Input className="h-8 text-sm w-32" value={radius} onChange={e => setRadius(e.target.value)} />
            </div>
          </div>
        )}

        {/* Message Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-6 bg-white">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center opacity-80 my-auto">
              <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4">
                <MessageSquare className="w-8 h-8 text-primary" />
              </div>
              <h2 className="text-xl font-semibold text-heading mb-2">NWIS Verifiable Knowledge Search</h2>
              <p className="text-muted max-w-md text-sm leading-relaxed mb-4">
                Retrieve exact verbatim excerpts from historical Daily Drilling Reports (DDR) and Well Completion Reports with FAISS semantic search.
              </p>
              <div className="flex items-center gap-2 text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full border border-slate-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Default: FAISS-only direct proof for 100% auditable accuracy</span>
              </div>
            </div>
          ) : (
            messages.map(msg => (
              <div key={msg.id} className={cn("flex flex-col max-w-[85%]", msg.role === 'user' ? "self-end" : "self-start")}>
                {msg.role === 'assistant' && (
                  <div className="flex items-center gap-2 mb-1.5 ml-1">
                    {msg.llm_explained ? (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md">
                        <Sparkles className="w-3 h-3 text-purple-600" /> Plain-Language Explanation + Proof
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> FAISS Verifiable Excerpt Proof
                      </span>
                    )}
                  </div>
                )}

                <div className={cn(
                  "px-4 py-3.5 text-sm leading-relaxed whitespace-pre-wrap",
                  msg.role === 'user'
                    ? "bg-primary text-white rounded-2xl rounded-tr-sm"
                    : "bg-slate-50 border border-slate-200 text-heading rounded-2xl rounded-tl-sm shadow-2xs"
                )}>
                  {msg.content}
                </div>

                {/* Render Direct Verifiable Source Proof Cards */}
                {msg.excerpts && msg.excerpts.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2.5 ml-1">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400" />
                      Verified Source Report Excerpts ({msg.excerpts.length})
                    </div>
                    {msg.excerpts.map((exc, i) => (
                      <div key={i} className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 mb-2">
                          <span className="font-semibold text-heading flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 text-[10px] flex items-center justify-center font-bold">
                              {i + 1}
                            </span>
                            {exc.source_label || exc.well_id || 'Report Excerpt'}
                          </span>
                          {exc.similarity_distance !== undefined && (
                            <span className="text-[11px] text-slate-400 font-mono">
                              Distance: {exc.similarity_distance}
                            </span>
                          )}
                        </div>
                        <blockquote className="text-slate-700 italic bg-slate-50 p-2.5 rounded-lg border-l-3 border-primary leading-relaxed">
                          "{exc.text}"
                        </blockquote>
                      </div>
                    ))}
                  </div>
                )}

                {/* Legacy simple sources tags */}
                {(!msg.excerpts || msg.excerpts.length === 0) && msg.sources && msg.sources.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2 ml-2">
                    {msg.sources.map((src, i) => (
                      <Badge key={i} variant="info" className="text-[10px] bg-green-50 text-green-700 border-green-200">
                        {src}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {loading && (
            <div className="self-start px-4 py-3 bg-slate-100 rounded-2xl rounded-tl-sm flex items-center gap-1.5 h-11">
              <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <div className="p-4 bg-white border-t border-default-border flex flex-col gap-3">
          {messages.length === 0 && (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(s)}
                  className="whitespace-nowrap px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-heading text-xs rounded-full transition-colors border border-transparent font-medium"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2 relative">
            <Input
              placeholder={explainWithLlm ? "Ask a question (LLM explanation enabled)..." : "Search exact report excerpts (FAISS verifiable retrieval)..."}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              className="flex-1 pr-12 rounded-xl border-slate-300 focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
            />
            <Button
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              className="absolute right-1 top-1 bottom-1 h-auto rounded-lg px-3 btn-primary"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
      )}
    </ContentLayout>
  );
}

export default function ChatPage() {
  return (
    <React.Suspense fallback={null}>
      <ChatContent />
    </React.Suspense>
  );
}

