'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { chatQuery } from '@/lib/api';
import { ChatResponse } from '@/lib/types';
import { MessageSquare, Send, MapPin, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Message = { id: string; role: 'user' | 'assistant'; content: string; sources?: ChatResponse['sources'] };

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [lat, setLat] = useState('52.3');
  const [lon, setLon] = useState('4.8');
  const [radius, setRadius] = useState('20');
  
  const bottomRef = useRef<HTMLDivElement>(null);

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
      const res = await chatQuery({ query: text, ...scope });
      const asstMsg: Message = { id: (Date.now()+1).toString(), role: 'assistant', content: res.answer, sources: res.sources };
      setMessages(prev => [...prev, asstMsg]);
    } catch (e) {
      setMessages(prev => [...prev, { id: (Date.now()+1).toString(), role: 'assistant', content: 'Error communicating with NWIS intelligence.' }]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    "What are the common hazards in the Zechstein formation?",
    "Summarize stuck pipe incidents near well WL-442",
    "Optimal mud weight for deeper limestone sections",
    "Compare ROP between bits used in recent offset wells"
  ];

  return (
    <ContentLayout className="h-[calc(100vh-4rem)] flex flex-col p-4 md:p-6 overflow-hidden">
      <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto bg-white rounded-xl shadow-sm border border-default-border overflow-hidden relative">
        
        <div className="bg-slate-50 border-b border-default-border p-3 flex items-center justify-between text-sm">
          <div className="flex items-center gap-2 text-heading">
            <MapPin className="w-4 h-4 text-muted" />
            <span className="font-medium">Spatial Filter:</span>
            {showFilter ? <span className="text-primary">{radius}km around {lat}, {lon}</span> : <span className="text-muted">Off</span>}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setShowFilter(!showFilter)} className="h-8">
            <Settings2 className="w-4 h-4 mr-2" /> {showFilter ? 'Edit Filter' : 'Enable Filter'}
          </Button>
        </div>

        {showFilter && (
          <div className="bg-white border-b border-default-border p-4 flex gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Latitude</label>
              <Input className="h-8 text-sm" value={lat} onChange={e => setLat(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Longitude</label>
              <Input className="h-8 text-sm" value={lon} onChange={e => setLon(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Radius (km)</label>
              <Input className="h-8 text-sm" value={radius} onChange={e => setRadius(e.target.value)} />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-6 bg-white">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center opacity-70">
              <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4">
                <MessageSquare className="w-8 h-8 text-primary" />
              </div>
              <h2 className="text-xl font-semibold text-heading mb-2">NWIS AI Assistant</h2>
              <p className="text-muted max-w-md">Ask a question to search the historical drilling database, analyze logs, or retrieve offset well insights.</p>
            </div>
          ) : (
            messages.map(msg => (
              <div key={msg.id} className={cn("flex flex-col max-w-[80%]", msg.role === 'user' ? "self-end" : "self-start")}>
                <div className={cn("px-4 py-3 text-sm leading-relaxed", 
                  msg.role === 'user' ? "bg-primary text-white rounded-2xl rounded-tr-sm" : "bg-slate-100 text-heading rounded-2xl rounded-tl-sm"
                )}>
                  {msg.content}
                </div>
                {msg.sources && msg.sources.length > 0 && (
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

        <div className="p-4 bg-white border-t border-default-border flex flex-col gap-3">
          {messages.length === 0 && (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {suggestions.map((s, i) => (
                <button key={i} onClick={() => handleSend(s)} className="whitespace-nowrap px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-heading text-sm rounded-full transition-colors border border-transparent">
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2 relative">
            <Input 
              placeholder="Type your message..." 
              value={input} 
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              className="flex-1 pr-12 rounded-xl border-slate-300 focus:border-primary focus:ring-1 focus:ring-primary shadow-sm"
            />
            <Button onClick={() => handleSend()} disabled={!input.trim() || loading} className="absolute right-1 top-1 bottom-1 h-auto rounded-lg px-3 btn-primary">
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </ContentLayout>
  );
}
