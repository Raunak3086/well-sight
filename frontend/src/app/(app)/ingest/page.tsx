'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ingestDocument, getPipelineStatus, getIngestionHistory } from '@/lib/api';
import type { PipelineStatus } from '@/lib/types';
import { UploadCloud, File, CheckCircle2, Loader2, AlertCircle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HistoryEntry {
  doc_id: string;
  filename?: string;
  status: string;
  stage?: string;
  error?: string;
  updated_at?: string;
}

export default function IngestPage() {
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await getIngestionHistory(10);
      setHistory(res.history || []);
    } catch {
      // Silently fail — history sidebar is non-critical
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (!docId) return;
    const checkStatus = async () => {
      try {
        const res = await getPipelineStatus(docId);
        setPipelineStatus(res);
        if (res.status === 'done' || res.status === 'error') {
          fetchHistory();
        }
      } catch (e: any) {
        setPipelineStatus({
          status: 'error',
          stage: 'Queued',
          error: e.message || 'Could not retrieve the document processing status.',
        });
      }
    };
    checkStatus();
    const int = setInterval(checkStatus, 5000);
    return () => clearInterval(int);
  }, [docId, fetchHistory]);

  const handleUploadClick = () => {
    if (!uploading) fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setPipelineStatus(null);
    setDocId(null);
    try {
      const result = await ingestDocument(file);
      setDocId(result.doc_id);
      setPipelineStatus({ status: 'pending', stage: 'Queued', progress: 0 });
      fetchHistory();
    } catch (e: any) {
      setPipelineStatus({ status: 'error', stage: 'Queued', error: e.message || 'Upload failed' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const stages = [
    { id: 'Queued', label: 'Queued' },
    { id: 'Parsing Document', label: 'Parsing document' },
    { id: 'LLM Data Extraction', label: 'Data extraction' },
    { id: 'Loading to Graph DB', label: 'Loading graph' },
    { id: 'Updating Vector Index', label: 'Updating search index' },
    { id: 'Training Risk Model', label: 'Training risk model' },
    { id: 'Pipeline Complete', label: 'Completed' },
  ];

  const getStageState = (stageId: string, currentStatus: string, currentStage: string) => {
    if (currentStatus === 'done') return 'done';
    if (currentStatus === 'error') return stageId === currentStage ? 'error' : 'pending';
    const stageIndex = stages.findIndex(s => s.id === stageId);
    const currentIndex = stages.findIndex(s => s.id === currentStage);
    if (stageIndex < currentIndex) return 'done';
    if (stageIndex === currentIndex) return 'active';
    return 'pending';
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return dateStr;
    }
  };

  return (
    <ContentLayout>
      <PageHeader title="Document Ingestion" description="Upload drilling reports, daily logs, and post-well reviews for AI processing" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card>
            <CardBody className="p-8">
              <div
                onClick={handleUploadClick}
                className={cn(
                  "border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-12 cursor-pointer transition-colors",
                  uploading ? "border-primary/50 bg-blue-50/50 cursor-not-allowed" : "border-slate-300 hover:border-primary hover:bg-slate-50"
                )}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleFileChange}
                  accept=".pdf,.csv"
                />
                {uploading ? (
                  <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
                ) : (
                  <UploadCloud className="w-12 h-12 text-muted mb-4" />
                )}
                <h3 className="text-lg font-semibold text-heading mb-1">
                  {uploading ? 'Uploading document...' : 'Click or drag files to upload'}
                </h3>
                <p className="text-sm text-muted">Supports PDF and CSV up to 100MB</p>
                <div className="mt-6 flex gap-2">
                  <Button variant="secondary" size="sm" disabled={uploading}>Browse Files</Button>
                </div>
              </div>
            </CardBody>
          </Card>

          {pipelineStatus && (
            <Card>
              <CardHeader title="Processing Pipeline" />
              <CardBody className="p-6">
                <div className="relative flex justify-between items-center mb-8">
                  <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-slate-100 -z-10" />
                  {stages.map((stage) => {
                    const state = getStageState(stage.id, pipelineStatus.status, pipelineStatus.stage || 'Queued');
                    return (
                      <div key={stage.id} className="flex flex-col items-center gap-2 bg-white px-2">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center text-white text-sm shadow-sm",
                          state === 'done' ? "bg-green-500" :
                          state === 'active' ? "bg-primary animate-pulse" :
                          state === 'error' ? "bg-red-500" : "bg-slate-200 text-slate-400"
                        )}>
                          {state === 'done' ? <CheckCircle2 className="w-5 h-5" /> :
                           state === 'error' ? <AlertCircle className="w-5 h-5" /> :
                           state === 'active' ? <Loader2 className="w-4 h-4 animate-spin" /> :
                           <Clock className="w-4 h-4" />}
                        </div>
                        <span className={cn("text-xs font-medium", state === 'pending' ? "text-muted" : "text-heading")}>
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {!['done', 'error'].includes(pipelineStatus.status) && (
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div
                      className="bg-primary h-2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min((pipelineStatus.progress || 0) * 100, 100)}%` }}
                    />
                  </div>
                )}
                {pipelineStatus.error && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {pipelineStatus.error}
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="lg:col-span-1">
          <Card className="h-full">
            <CardHeader title="Recent Uploads" />
            <CardBody className="p-0">
              <div className="divide-y divide-default-border">
                {history.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted">
                    No uploads yet. Upload a document to get started.
                  </div>
                ) : (
                  history.map((item) => (
                    <div key={item.doc_id} className="p-4 flex items-center gap-3">
                      <div className="mt-0.5 p-2 bg-slate-100 text-muted rounded-lg shrink-0">
                        <File className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-heading truncate">
                          {item.filename || item.doc_id}
                        </h4>
                        <div className="text-xs text-muted mt-1">
                          {item.stage || item.status}
                          {item.updated_at ? ` · ${formatDate(item.updated_at)}` : ''}
                        </div>
                      </div>
                      {item.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                      ) : item.status === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                      ) : (
                        <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </ContentLayout>
  );
}
