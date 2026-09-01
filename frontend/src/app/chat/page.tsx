'use client'

import { useState } from 'react'
import { chatQuery } from '@/lib/api'
import { Send, MapPin, Database } from 'lucide-react'

type Message = {
  role: 'user' | 'assistant'
  content: string
  sources?: string[]
  scope?: string
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [useScope, setUseScope] = useState(false)
  const [lat, setLat] = useState('52.1')
  const [lon, setLon] = useState('4.3')
  const [radius, setRadius] = useState('10')

  const suggestions = [
    'What drilling problems occurred in nearby wells?',
    'What mud weights were used in offset wells?',
    'Were there any kick events in this area?',
    'What lessons were learned from stuck pipe incidents?',
    'What formations are problematic in this region?'
  ]

  const handleSend = async (text: string) => {
    if (!text.trim()) return
    const newMsg: Message = { role: 'user', content: text }
    setMessages(prev => [...prev, newMsg])
    setInput('')
    setLoading(true)
    
    try {
      const params: Parameters<typeof chatQuery>[0] = { query: text }
      if (useScope) {
        params.lat = Number(lat)
        params.lon = Number(lon)
        params.radius_km = Number(radius)
      }
      const response = await chatQuery(params)
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
        scope: useScope ? `${radius}km around ${lat}, ${lon}` : 'Global'
      }])
    } catch (err: any) {
      const errMsg = typeof err?.message === 'string' ? err.message : (typeof err === 'string' ? err : 'Something went wrong')
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${errMsg}` }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-64px)] gap-4 p-4">
      {/* Left Panel */}
      <div className="w-72 flex flex-col gap-4">
        <div className="card p-4 flex flex-col gap-3">
          <h3 className="font-bold flex items-center gap-2"><MapPin size={18} /> Location Scope</h3>
          <label className="flex items-center gap-2 cursor-pointer text-sm">
            <input type="checkbox" checked={useScope} onChange={e => setUseScope(e.target.checked)} className="rounded border-navy-700 bg-navy-900 text-drill-cyan focus:ring-drill-cyan" />
            Enable spatial filter
          </label>
          
          {useScope && (
            <div className="flex flex-col gap-2 mt-2">
              <div>
                <label className="label text-xs">Lat</label>
                <input type="number" className="input-field text-sm" value={lat} onChange={e => setLat(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">Lon</label>
                <input type="number" className="input-field text-sm" value={lon} onChange={e => setLon(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">Radius (km)</label>
                <input type="number" className="input-field text-sm" value={radius} onChange={e => setRadius(e.target.value)} />
              </div>
            </div>
          )}
        </div>

        <div className="card p-4 flex-1 overflow-auto">
          <h3 className="font-bold mb-3 text-sm text-gray-300">Suggested Questions</h3>
          <div className="flex flex-col gap-2">
            {suggestions.map((q, i) => (
              <button key={i} onClick={() => setInput(q)} className="text-left text-sm bg-navy-900 hover:bg-navy-800 p-2 rounded border border-navy-800 transition-colors text-drill-cyan">
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 card flex flex-col">
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-500 flex-col gap-2">
              <Database size={48} className="opacity-20" />
              <p>Ask a question to search the NWIS database.</p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={idx} className={`flex flex-col max-w-[80%] ${msg.role === 'user' ? 'self-end' : 'self-start'}`}>
                <div className={`p-3 rounded-lg ${msg.role === 'user' ? 'bg-drill-cyan text-navy-950 rounded-tr-none' : 'bg-navy-900 border border-navy-800 text-gray-100 rounded-tl-none'}`}>
                  {msg.content}
                </div>
                {msg.role === 'assistant' && (msg.sources || msg.scope) && (
                  <div className="flex gap-2 mt-1 flex-wrap items-center">
                    {msg.scope && <span className="text-xs text-gray-500">Scope: {msg.scope}</span>}
                    {msg.sources?.map((src, i) => (
                      <span key={i} className="badge-low text-xs cursor-pointer hover:opacity-80 transition-opacity">
                        Well: {src}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {loading && (
            <div className="self-start bg-navy-900 border border-navy-800 p-3 rounded-lg rounded-tl-none flex gap-1">
              <div className="w-2 h-2 rounded-full bg-drill-cyan animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 rounded-full bg-drill-cyan animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 rounded-full bg-drill-cyan animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          )}
        </div>
        
        <div className="p-4 border-t border-navy-800">
          <div className="flex gap-2">
            <input 
              type="text" 
              className="input-field flex-1" 
              placeholder="Ask about drilling events, formations, best practices..." 
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend(input)}
              disabled={loading}
            />
            <button 
              className="btn-primary flex items-center justify-center w-12 h-10 p-0"
              onClick={() => handleSend(input)}
              disabled={loading || !input.trim()}
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
