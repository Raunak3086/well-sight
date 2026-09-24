'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Switch } from '@/components/ui/Switch';
import { chatQuery } from '@/lib/api';
import { ChatResponse, SourceExcerpt } from '@/lib/types';
import {
  MessageSquare,
  Send,
  MapPin,
  Settings2,
  Sparkles,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Database,
  ArrowRight
} from 'lucide-react';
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
        content: 'Error communicating with NWIS intelligence backend. Please verify your connection.'
      }]);
    } finally {
      setLoading(false);
    }
  };

  // Auto-send query from URL search param
  useEffect(() => {
    const q = searchParams.get('query');
    if (q && q.trim()) {
      handleSend(q.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggestions = [
    "What are the common hazards in the Tipam formation?",
    "Summarize stuck pipe incidents near well WL-442",
    "Optimal mud weight for deeper limestone sections",
    "Compare ROP between bits used in recent offset wells"
  ];

  const [mode, setMode] = useState<'graphrag' | 'assistant'>('graphrag');

  return (
    <ContentLayout className="min-h-[calc(100vh-4rem)] flex flex-col p-4 md:p-6 space-y-4">
      {/* Top Mode Navigation Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border rounded-2xl p-3 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('graphrag')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2',
              mode === 'graphrag'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
            )}
          >
            <Database className="w-3.5 h-3.5" />
            <span>GraphRAG Evidence Search</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('assistant')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2',
              mode === 'assistant'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Conversational Assistant</span>
          </button>
        </div>

        <div className="text-xs font-medium">
          {mode === 'graphrag' ? (
            <span className="flex items-center gap-1.5 text-primary">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Audit-Ready Evidence & Strict Metadata Filtering</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-muted">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Location-Scoped Conversational Retrieval</span>
            </span>
          )}
        </div>
      </div>

      {mode === 'graphrag' ? (
        <HistoricalRiskPanel />
      ) : (
        <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto bg-surface rounded-2xl shadow-sm border border-border overflow-hidden relative">
          {/* Top Header Bar with Filter & LLM Toggle */}
          <div className="bg-surface-secondary/50 border-b border-border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-foreground">
                <MapPin className="w-4 h-4 text-primary" />
                <span className="font-semibold text-muted">Spatial Scope:</span>
                {showFilter ? (
                  <span className="text-primary font-mono font-medium">{radius}km around ({lat}, {lon})</span>
                ) : (
                  <span className="text-muted">Global (All Offset Wells)</span>
                )}
              </div>

              {/* Explain with LLM Switch */}
              <div className="flex items-center gap-2 bg-surface px-3 py-1 rounded-xl border border-border">
                <Switch
                  checked={explainWithLlm}
                  onChange={setExplainWithLlm}
                  aria-label="Explain in plain language"
                />
                <span className="flex items-center gap-1 font-medium text-foreground text-xs">
                  <Sparkles className={cn("w-3.5 h-3.5", explainWithLlm ? "text-amber-500 fill-amber-500" : "text-muted")} />
                  Plain-Language Synthesis
                </span>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowFilter(!showFilter)}
              className="h-8 text-xs font-semibold gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{showFilter ? 'Close Spatial Filter' : 'Set Coordinates'}</span>
            </Button>
          </div>

          {showFilter && (
            <div className="bg-surface border-b border-border p-4 flex flex-wrap gap-4 items-end animate-in fade-in duration-200">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">Target Latitude</label>
                <Input className="h-8 text-xs w-32 font-mono" value={lat} onChange={e => setLat(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">Target Longitude</label>
                <Input className="h-8 text-xs w-32 font-mono" value={lon} onChange={e => setLon(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">Search Radius (km)</label>
                <Input className="h-8 text-xs w-32 font-mono" value={radius} onChange={e => setRadius(e.target.value)} />
              </div>
            </div>
          )}

          {/* Message History Area */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-6 bg-surface min-h-[420px]">
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center my-auto py-12">
                <div className="w-16 h-16 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-center mb-4 text-primary">
                  <MessageSquare className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-bold text-foreground mb-2">NWIS Verifiable Knowledge Search</h2>
                <p className="text-muted max-w-md text-xs leading-relaxed mb-5">
                  Retrieve exact verbatim excerpts from historical Daily Drilling Reports (DDR) and Well Completion Reports with FAISS semantic indexing.
                </p>
                <div className="flex items-center gap-2 text-xs bg-surface-secondary text-foreground px-4 py-2 rounded-full border border-border">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span className="font-medium">Direct FAISS citation proof for 100% auditable engineering decisions</span>
                </div>
              </div>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={cn("flex flex-col max-w-[85%]", msg.role === 'user' ? "self-end" : "self-start")}>
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2 mb-1.5 ml-1">
                      {msg.llm_explained ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-0.5 rounded-lg">
                          <Sparkles className="w-3 h-3 text-purple-500" /> Plain-Language Synthesis + Audit Trail
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-lg">
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" /> FAISS Verifiable Excerpt Proof
                        </span>
                      )}
                    </div>
                  )}

                  <div className={cn(
                    "px-4 py-3.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap rounded-2xl shadow-sm",
                    msg.role === 'user'
                      ? "bg-primary text-white rounded-tr-sm"
                      : "bg-surface-secondary/70 border border-border text-foreground rounded-tl-sm"
                  )}>
                    {msg.content}
                  </div>

                  {/* Direct Verifiable Source Proof Cards */}
                  {msg.excerpts && msg.excerpts.length > 0 && (
                    <div className="mt-3 flex flex-col gap-2.5 ml-1">
                      <div className="text-[11px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-primary" />
                        <span>Verified Source Report Excerpts ({msg.excerpts.length})</span>
                      </div>
                      {msg.excerpts.map((exc, i) => (
                        <div key={i} className="bg-surface border border-border rounded-xl p-3.5 shadow-sm text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                            <span className="font-semibold text-foreground flex items-center gap-1.5">
                              <span className="w-4 h-4 rounded-full bg-primary/10 text-primary text-[10px] flex items-center justify-center font-bold">
                                {i + 1}
                              </span>
                              {exc.source_label || exc.well_id || 'Report Excerpt'}
                            </span>
                            {exc.similarity_distance !== undefined && (
                              <span className="text-[10px] text-muted font-mono bg-surface-secondary px-2 py-0.5 rounded border border-border">
                                Distance: {exc.similarity_distance}
                              </span>
                            )}
                          </div>
                          <blockquote className="text-foreground/90 italic bg-surface-secondary/40 p-3 rounded-lg border-l-4 border-primary leading-relaxed text-xs">
                            "{exc.text}"
                          </blockquote>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Fallback sources badges */}
                  {(!msg.excerpts || msg.excerpts.length === 0) && msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2 ml-1">
                      {msg.sources.map((src, i) => (
                        <Badge key={i} variant="success" className="text-[10px]">
                          {src}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="self-start px-4 py-3 bg-surface-secondary rounded-2xl rounded-tl-sm flex items-center gap-1.5 h-11 border border-border">
                <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input & Prompt Suggestions Bar */}
          <div className="p-4 bg-surface-secondary/40 border-t border-border flex flex-col gap-3">
            {messages.length === 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(s)}
                    className="whitespace-nowrap px-3.5 py-1.5 bg-surface hover:bg-surface-secondary text-foreground text-xs rounded-full transition-colors border border-border font-medium shadow-2xs flex items-center gap-1"
                  >
                    <span>{s}</span>
                    <ArrowRight className="w-3 h-3 text-muted" />
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2 relative">
              <Input
                placeholder={explainWithLlm ? "Ask a question (plain language synthesis enabled)..." : "Search exact report excerpts (FAISS verifiable retrieval)..."}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSend()}
                className="flex-1 pr-12 rounded-xl text-xs sm:text-sm bg-surface"
              />
              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                className="absolute right-1 top-1 bottom-1 h-auto rounded-lg px-3.5"
                size="sm"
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
