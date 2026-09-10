'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ingestDocument, getPipelineStatus, getIngestionHistory, validateIngestion } from '@/lib/api';
import type { PipelineStatus, IngestValidateResponse } from '@/lib/types';
import { UploadCloud, File, CheckCircle2, Loader2, AlertCircle, Clock, ShieldCheck, Layers, FileText } from 'lucide-react';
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
  const [previewMode, setPreviewMode] = useState(true);
  const [validationResult, setValidationResult] = useState<IngestValidateResponse | null>(null);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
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
    setValidationResult(null);

    if (previewMode) {
      try {
        const valRes = await validateIngestion(file);
        setValidationResult(valRes);
        setStagedFile(file);
      } catch (e: any) {
        setPipelineStatus({ status: 'error', stage: 'Queued', error: e.message || 'Validation failed' });
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
      return;
    }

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

  const handleConfirmIngest = async () => {
    if (!stagedFile) return;
    setUploading(true);
    try {
      const result = await ingestDocument(stagedFile);
      setDocId(result.doc_id);
      setPipelineStatus({ status: 'pending', stage: 'Queued', progress: 0 });
      setValidationResult(null);
      setStagedFile(null);
      fetchHistory();
    } catch (e: any) {
      setPipelineStatus({ status: 'error', stage: 'Queued', error: e.message || 'Ingestion failed' });
    } finally {
      setUploading(false);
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
            <CardBody className="p-8 space-y-6">
              {/* Preview Mode Toggle */}
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={previewMode}
                    onChange={e => setPreviewMode(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                  />
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Enable Preview & Validation Mode (inspect extracted DDR entities before persistence)</span>
                </label>
                <Badge variant={previewMode ? "info" : "low"} className="text-[10px]">
                  {previewMode ? "Validation Preview" : "Direct Ingestion"}
                </Badge>
              </div>

              <div
                onClick={handleUploadClick}
                className={cn(
                  "border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-10 cursor-pointer transition-colors",
                  uploading ? "border-primary/50 bg-blue-50/50 cursor-not-allowed" : "border-slate-300 hover:border-primary hover:bg-slate-50"
                )}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleFileChange}
                  accept=".pdf,.csv,.json,.txt"
                />
                {uploading ? (
                  <Loader2 className="w-10 h-10 text-primary animate-spin mb-3" />
                ) : (
                  <UploadCloud className="w-10 h-10 text-muted mb-3" />
                )}
                <h3 className="text-base font-semibold text-heading mb-1">
                  {previewMode ? "Upload DDR to Preview & Validate" : "Click to upload or drag and drop"}
                </h3>
                <p className="text-xs text-muted">PDF, CSV, or structured JSON drilling logs (max 100MB)</p>
              </div>

              {/* Validation Preview Card */}
              {validationResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 text-xs animate-in fade-in-50">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-600" />
                      <div>
                        <h4 className="font-semibold text-slate-800 text-sm">DDR Extraction Preview</h4>
                        <span className="text-slate-500">File: {stagedFile?.name}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={validationResult.is_valid ? "success" : "warning"} className="text-xs">
                        {validationResult.is_valid ? "Ready for Ingestion" : "Validation Warnings"}
                      </Badge>
                      <Badge variant="info" className="text-xs">
                        Confidence: {Math.round((validationResult.confidence_scores?.overall || 0) * 100)}%
                      </Badge>
                    </div>
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white p-3 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Well ID</span>
                      <span className="font-semibold text-slate-800">{validationResult.document_metadata.well_id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Document Type</span>
                      <span className="font-semibold text-slate-800 capitalize">
                        {(validationResult.document_metadata.document_type || 'DDR').replace('_', ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Detected Formations</span>
                      <span className="font-semibold text-slate-800">
                        {validationResult.detected_formations.join(', ') || 'None'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Depth Interval</span>
                      <span className="font-semibold text-slate-800">
                        {validationResult.detected_depths.depth_from_m ?? '0'} - {validationResult.detected_depths.depth_to_m ?? 'TD'} m
                      </span>
                    </div>
                  </div>

                  {/* Validation Warnings */}
                  {validationResult.validation_warnings.length > 0 && (
                    <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-lg text-amber-900 space-y-1">
                      <div className="font-semibold text-[11px] uppercase flex items-center gap-1 text-amber-800">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Extraction Warnings ({validationResult.validation_warnings.length})
                      </div>
                      <ul className="list-disc list-inside text-[11px] space-y-0.5 text-amber-800/90">
                        {validationResult.validation_warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Extracted Events Table */}
                  <div className="space-y-2">
                    <span className="font-semibold text-slate-700 block text-xs">
                      Extracted Events ({validationResult.extracted_events.length})
                    </span>
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px]">
                          <tr>
                            <th className="p-2">Event</th>
                            <th className="p-2">Depth</th>
                            <th className="p-2">Formation</th>
                            <th className="p-2">Remedial Action</th>
                            <th className="p-2 text-right">Confidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {validationResult.extracted_events.map((ev, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="p-2 font-medium capitalize text-slate-800">
                                {ev.event_type.replace('_', ' ')}
                              </td>
                              <td className="p-2 font-mono text-slate-600">{ev.depth_m} m</td>
                              <td className="p-2 text-slate-600">{ev.formation || '—'}</td>
                              <td className="p-2 text-slate-600 truncate max-w-[200px]">{ev.remedial_action || '—'}</td>
                              <td className="p-2 text-right font-mono text-slate-700">
                                {Math.round((ev.confidence || 0.8) * 100)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Confirm or Discard Buttons */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setValidationResult(null);
                        setStagedFile(null);
                      }}
                    >
                      Discard
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleConfirmIngest}
                      isLoading={uploading}
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      Confirm & Ingest Document
                    </Button>
                  </div>
                </div>
              )}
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
