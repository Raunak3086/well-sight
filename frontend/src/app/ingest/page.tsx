'use client'

import { useState, useRef, useEffect } from 'react'
import { ingestDocument, getPipelineStatus } from '@/lib/api'
import { UploadCloud, FileText, CheckCircle2, Circle, Loader2, AlertCircle } from 'lucide-react'

type PipelineStage = 'Uploading' | 'Extracting' | 'Loading Graph' | 'Building Index' | 'Training ML' | 'Done' | 'Failed'

type DocStatus = {
  id: string
  name: string
  stage: PipelineStage
  error?: string
}

const STAGES: PipelineStage[] = ['Uploading', 'Extracting', 'Loading Graph', 'Building Index', 'Training ML', 'Done']

export default function IngestPage() {
  const [docs, setDocs] = useState<DocStatus[]>([])
  const [history, setHistory] = useState<{name: string, date: string}[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const saved = localStorage.getItem('nwis_upload_history')
    if (saved) setHistory(JSON.parse(saved))
  }, [])

  const saveHistory = (name: string) => {
    const newHist = [{ name, date: new Date().toLocaleString() }, ...history].slice(0, 10)
    setHistory(newHist)
    localStorage.setItem('nwis_upload_history', JSON.stringify(newHist))
  }

  const handleUpload = async (file: File) => {
    const docId = Math.random().toString(36).substring(7)
    const newDoc: DocStatus = { id: docId, name: file.name, stage: 'Uploading' }
    setDocs(prev => [newDoc, ...prev])

    try {
      const res = await ingestDocument(file)
      
      setDocs(prev => prev.map(d => d.id === docId ? { ...d, id: res.doc_id || docId, stage: 'Extracting' } : d))
      
      pollStatus(res.doc_id || docId)
      saveHistory(file.name)
    } catch (err: any) {
      setDocs(prev => prev.map(d => d.id === docId ? { ...d, stage: 'Failed', error: err.message } : d))
    }
  }

  const pollStatus = (id: string) => {
    let pollCount = 0
    let errorCount = 0
    const MAX_POLLS = 60  // 60 polls × 3s = 3 minutes max
    const MAX_ERRORS = 3

    const interval = setInterval(async () => {
      pollCount++

      if (pollCount > MAX_POLLS) {
        setDocs(prev => prev.map(d => d.id === id ? { ...d, stage: 'Failed', error: 'Pipeline timed out' } : d))
        clearInterval(interval)
        return
      }

      try {
        const res = await getPipelineStatus(id)
        errorCount = 0  // reset on success

        if (res.status === 'done') {
          setDocs(prev => prev.map(d => d.id === id ? { ...d, stage: 'Done' } : d))
          clearInterval(interval)
        } else if (res.status === 'error') {
          setDocs(prev => prev.map(d => d.id === id ? { ...d, stage: 'Failed', error: res.error || 'Pipeline failed' } : d))
          clearInterval(interval)
        } else {
          // Map backend stage string to frontend PipelineStage
          let stage: PipelineStage = 'Extracting'
          const backendStage = (res.stage || '').toLowerCase()
          if (backendStage.includes('training') || backendStage.includes('ml')) stage = 'Training ML'
          else if (backendStage.includes('index') || backendStage.includes('vector')) stage = 'Building Index'
          else if (backendStage.includes('graph') || backendStage.includes('loading')) stage = 'Loading Graph'
          else if (backendStage.includes('extract') || backendStage.includes('llm')) stage = 'Extracting'

          setDocs(prev => prev.map(d => d.id === id ? { ...d, stage } : d))
        }
      } catch (e) {
        errorCount++
        if (errorCount >= MAX_ERRORS) {
          setDocs(prev => prev.map(d => d.id === id ? { ...d, stage: 'Failed', error: 'Lost connection to pipeline' } : d))
          clearInterval(interval)
        }
      }
    }, 3000)
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleUpload(e.dataTransfer.files[0])
    }
  }

  const getStageIcon = (currentStage: PipelineStage, targetStage: PipelineStage) => {
    if (currentStage === 'Failed') return <AlertCircle size={16} className="text-drill-red" />
    
    const currentIndex = STAGES.indexOf(currentStage)
    const targetIndex = STAGES.indexOf(targetStage)

    if (currentStage === 'Done' || currentIndex > targetIndex) return <CheckCircle2 size={16} className="text-drill-green" />
    if (currentIndex === targetIndex) return <Loader2 size={16} className="animate-spin text-drill-cyan" />
    return <Circle size={16} className="text-navy-700" />
  }

  return (
    <div className="flex gap-6 p-4 h-full">
      <div className="flex-1 flex flex-col gap-6">
        <h2 className="text-xl font-bold">Document Ingestion</h2>
        
        <div 
          className="border-2 border-dashed border-navy-700 bg-navy-950 rounded-xl p-12 flex flex-col items-center justify-center text-center cursor-pointer hover:border-drill-cyan hover:bg-navy-900 transition-colors"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={onDrop}
        >
          <UploadCloud size={48} className="text-gray-400 mb-4" />
          <h3 className="text-lg font-semibold mb-2">Drop drilling reports here</h3>
          <p className="text-gray-500 mb-4">or click to browse from your computer (PDF, CSV)</p>
          <button className="btn-secondary pointer-events-none">Select File</button>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept=".pdf,.csv" 
            onChange={e => {
              if (e.target.files?.[0]) handleUpload(e.target.files[0])
              e.target.value = ''
            }} 
          />
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-bold text-lg">Processing Queue</h3>
          {docs.length === 0 && <p className="text-gray-500 text-sm">No documents currently processing.</p>}
          {docs.map(doc => (
            <div key={doc.id} className="card p-4 flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <span className="font-semibold flex items-center gap-2"><FileText size={18} className="text-drill-cyan"/> {doc.name}</span>
                <span className={`badge-${doc.stage === 'Failed' ? 'critical' : doc.stage === 'Done' ? 'low' : 'medium'}`}>
                  {doc.stage}
                </span>
              </div>
              
              {doc.error && <p className="text-drill-red text-sm">{doc.error}</p>}
              
              <div className="flex justify-between mt-2 overflow-x-auto pb-2 gap-4 text-xs text-gray-400">
                {STAGES.map(s => (
                  <div key={s} className={`flex items-center gap-1 whitespace-nowrap ${(doc.stage !== 'Failed' && STAGES.indexOf(s) <= STAGES.indexOf(doc.stage)) || doc.stage === 'Done' ? 'text-gray-100' : ''}`}>
                    {getStageIcon(doc.stage, s)} {s}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="w-80 flex flex-col gap-4">
        <div className="card p-4 h-full">
          <h3 className="font-bold mb-4">Upload History</h3>
          <div className="flex flex-col gap-3 overflow-y-auto h-[calc(100vh-140px)]">
            {history.length === 0 && <p className="text-gray-500 text-sm">No upload history.</p>}
            {history.map((h, i) => (
              <div key={i} className="flex flex-col border-b border-navy-800 pb-2 last:border-0">
                <span className="text-sm font-medium text-gray-200 truncate" title={h.name}>{h.name}</span>
                <span className="text-xs text-gray-500">{h.date}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
