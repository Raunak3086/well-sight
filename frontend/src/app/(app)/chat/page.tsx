'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  Filter,
  Globe2,
  Layers,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { ContentLayout, PageHeader } from '@/components/layout';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Alert } from '@/components/ui/Alert';
import { chatQuery } from '@/lib/api';
import type { ChatResponse, SourceExcerpt } from '@/lib/types';
import { cn } from '@/lib/utils';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  excerpts?: SourceExcerpt[];
  llm_explained?: boolean;
};

const PROMPT_STARTERS = [
  'What hazards are most likely ahead of the bit in Tipam Sandstone?',
  'Compare stuck-pipe incidents and causes across offset wells.',
  'Which geological formations show the highest circulation loss risk?',
  'Recommend safe mud weight and mitigations for a 0.5 ppg gas kick.',
];

function IntelligenceChat() {
  const searchParams = useSearchParams();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showScope, setShowScope] = useState(false);
  const [explain, setExplain] = useState(true);
  const [lat, setLat] = useState('27.4728');
  const [lon, setLon] = useState('94.912');
  const [radius, setRadius] = useState('20');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const initialQuery = searchParams.get('query');
    if (initialQuery && !messages.length) {
      void sendMessage(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function sendMessage(value = input) {
    const query = value.trim();
    if (!query || loading) return;

    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: 'user', content: query },
    ]);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const response: ChatResponse = await chatQuery({
        query,
        explain_with_llm: explain,
        ...(showScope ? { lat: Number(lat), lon: Number(lon), radius_km: Number(radius) } : {}),
      });

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: response.answer,
          sources: response.sources,
          excerpts: response.excerpts,
          llm_explained: response.llm_explained,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The GraphRAG intelligence assistant could not resolve this query.'
      );
    } finally {
      setLoading(false);
    }
  }

  function resetConversation() {
    setMessages([]);
    setError(null);
    setInput('');
  }

  const lastAnswer = [...messages].reverse().find((item) => item.role === 'assistant');

  return (
    <ContentLayout maxWidth="full" className="space-y-6">
      {/* Top Header */}
      <PageHeader
        title="GraphRAG Drilling Intelligence Assistant"
        description="Query historical offset well events, formation geomechanics, and engineering mitigations using natural language backed by verifiable graph evidence."
        kicker="Domain AI & Knowledge Graph"
        badge={
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Graph Knowledge Base Online</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={resetConversation}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              New Query Session
            </Button>
            <Link href="/knowledge">
              <Button variant="secondary" size="sm" leftIcon={<BookOpen className="w-3.5 h-3.5" />}>
                Browse Lessons
              </Button>
            </Link>
          </div>
        }
      />

      {/* Control & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 px-5 rounded-2xl bg-surface border border-border shadow-xs">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <Globe2 className="w-4 h-4 text-primary" />
            <span>Target Corridor: Assam Basin</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => setShowScope((prev) => !prev)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors',
              showScope
                ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                : 'bg-surface-secondary text-muted hover:text-foreground border-border'
            )}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{showScope ? 'Hide Spatial Scope' : 'Add Spatial Scope'}</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <Switch
            checked={explain}
            onChange={setExplain}
            label="Explain with LLM synthesis"
            size="sm"
          />
        </div>
      </div>

      {/* Main Grid: Chat Thread (7 cols) + Evidence & Context (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Thread Panel (7 cols) */}
        <Card className="lg:col-span-7 flex flex-col h-[700px] overflow-hidden">
          <CardHeader
            title="Intelligence Thread"
            subtitle="Citations and evidence nodes are verified against the Assam offset database."
            action={
              messages.length > 0 ? (
                <button
                  type="button"
                  onClick={resetConversation}
                  className="text-xs text-muted hover:text-foreground p-1 rounded-md"
                  title="Clear conversation"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null
            }
          />

          <CardBody className="p-0 flex-1 flex flex-col min-h-0 bg-surface-secondary/20">
            {/* Scrollable Messages Container */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h3 className="text-base font-bold text-foreground">
                      What drilling decisions need evidence?
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Ask about specific formation hazards, historical kicks, casing designs, or recommended mud weights across nearby wells.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg pt-2">
                    {PROMPT_STARTERS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="p-3 text-left rounded-xl border border-border bg-surface hover:bg-surface-secondary hover:border-primary/40 transition-all text-xs text-muted hover:text-foreground flex items-center justify-between group"
                      >
                        <span className="leading-snug pr-2">{prompt}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 text-primary transition-all" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      'flex items-start gap-3',
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    {message.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className={cn(
                        'max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed space-y-2',
                        message.role === 'user'
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'bg-surface border border-border text-foreground shadow-xs'
                      )}
                    >
                      <div className="flex items-center justify-between gap-3 text-[11px] font-semibold opacity-75 mb-1">
                        <span>{message.role === 'user' ? 'You' : 'NWIS Assistant'}</span>
                        {message.llm_explained && (
                          <Badge variant="info" size="sm" className="text-[10px]">
                            Synthesized
                          </Badge>
                        )}
                      </div>

                      <div className="whitespace-pre-wrap">{message.content}</div>

                      {message.sources && message.sources.length > 0 && (
                        <div className="pt-2 border-t border-border/60 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-muted font-mono font-semibold uppercase">
                            Sources:
                          </span>
                          {message.sources.map((src, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono bg-surface-secondary border border-border text-muted"
                            >
                              <FileText className="w-2.5 h-2.5 text-primary" />
                              {src}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {message.role === 'user' && (
                      <div className="w-8 h-8 rounded-xl bg-surface border border-border flex items-center justify-center text-muted shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                    <Sparkles className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="p-4 rounded-2xl bg-surface border border-border text-xs text-muted flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-primary" />
                    <span>Traversing knowledge graph & retrieving offset records...</span>
                  </div>
                </div>
              )}

              {error && (
                <Alert variant="danger" title="Assistant Query Failed" onDismiss={() => setError(null)}>
                  {error}
                </Alert>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Input Composer Bar */}
            <div className="p-4 border-t border-border bg-surface flex flex-col gap-2">
              <div className="relative flex items-end gap-2">
                <textarea
                  id="nwis-chat-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Ask about events, formations, wellbores, or mud weight recommendations... (Enter to send)"
                  rows={2}
                  className="w-full resize-none p-3 pr-12 rounded-xl bg-surface-secondary border border-border text-xs sm:text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
                />

                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void sendMessage()}
                  disabled={!input.trim() || loading}
                  className="absolute right-2 bottom-2 h-9 w-9 p-0 flex items-center justify-center rounded-lg shadow-xs"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted font-mono">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  Verified against indexed offset logs
                </span>
                <span>Press Enter ↵ to send</span>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Evidence & Context Panels (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Spatial Scope Card (if active) */}
          {showScope && (
            <Card>
              <CardHeader
                title="Corridor Scope Constraints"
                subtitle="Filter graph retrieval by coordinates and radius."
                action={
                  <Badge variant="info">Scoped</Badge>
                }
              />
              <CardBody className="p-5 pt-0 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <Input label="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} />
                  <Input label="Longitude" value={lon} onChange={(e) => setLon(e.target.value)} />
                  <Input label="Radius (km)" value={radius} onChange={(e) => setRadius(e.target.value)} />
                </div>
              </CardBody>
            </Card>
          )}

          {/* Evidence Behind the Answer */}
          <Card className="flex-1">
            <CardHeader
              title="Evidence Behind Answer"
              subtitle="Verifiable excerpts retrieved from drilling logs and completion reports."
              action={
                lastAnswer?.excerpts?.length ? (
                  <Badge variant="success">
                    {lastAnswer.excerpts.length} Citation{lastAnswer.excerpts.length > 1 ? 's' : ''}
                  </Badge>
                ) : undefined
              }
            />
            <CardBody className="p-5 pt-0">
              {lastAnswer?.excerpts && lastAnswer.excerpts.length > 0 ? (
                <div className="space-y-3 max-h-[460px] overflow-y-auto">
                  {lastAnswer.excerpts.map((excerpt, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-surface-secondary border border-border space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-foreground font-mono truncate">
                          {excerpt.source_label || excerpt.well_id || excerpt.source_file || 'Offset Log'}
                        </span>
                        {excerpt.similarity_distance !== undefined && (
                          <Badge variant="neutral" size="sm" className="font-mono">
                            Dist: {excerpt.similarity_distance.toFixed(3)}
                          </Badge>
                        )}
                      </div>

                      <p className="text-muted leading-relaxed line-clamp-4">
                        {excerpt.text}
                      </p>

                      <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-border/50">
                        {excerpt.source_pages?.length ? (
                          <span className="font-mono">Pages: {excerpt.source_pages.join(', ')}</span>
                        ) : (
                          <span />
                        )}
                        {excerpt.source_type && (
                          <span className="capitalize">{excerpt.source_type}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No Evidence Excerpts"
                  description="When you submit a query, the supporting citations and geomechanical excerpts will display here."
                  icon={<BookOpen className="w-8 h-8 text-muted" />}
                />
              )}
            </CardBody>
          </Card>

          {/* Knowledge Graph Posture */}
          <Card>
            <CardBody className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Graph Linkage:</span>
                <span className="text-emerald-500 font-mono font-medium">Active (Neo4j)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Vector Store:</span>
                <span className="text-primary font-mono font-medium">FAISS 384-dim</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Model Synthesis:</span>
                <span className="text-purple-500 font-mono font-medium">
                  {explain ? 'Enabled (Full reasoning)' : 'Disabled (Raw passages)'}
                </span>
              </div>
              <div className="pt-2 border-t border-border">
                <Link
                  href="/knowledge"
                  className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                >
                  <span>Explore full incident knowledge repository</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </ContentLayout>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[500px] flex items-center justify-center">
          <RefreshCw className="w-6 h-6 animate-spin text-primary" />
        </div>
      }
    >
      <IntelligenceChat />
    </Suspense>
  );
}
