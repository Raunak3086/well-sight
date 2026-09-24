'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Switch } from '@/components/ui/Switch';
import { Alert } from '@/components/ui/Alert';
import { Progress } from '@/components/ui/Progress';
import { ingestDocument, getPipelineStatus, getIngestionHistory, validateIngestion } from '@/lib/api';
import type { PipelineStatus, IngestValidateResponse } from '@/lib/types';
import {
  UploadCloud,
  File,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Clock,
  ShieldCheck,
  FileText,
  FileCheck,
  X,
  ArrowRight
} from 'lucide-react';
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
  const [isDragging, setIsDragging] = useState(false);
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

  const processFile = async (file: File) => {
    setUploading(true);
    setPipelineStatus(null);
    setDocId(null);
    setValidationResult(null);
    setStagedFile(null);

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

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await processFile(file);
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
    { id: 'Parsing Document', label: 'Parsing Document' },
    { id: 'LLM Data Extraction', label: 'Data Extraction' },
    { id: 'Loading to Graph DB', label: 'Knowledge Graph' },
    { id: 'Updating Vector Index', label: 'Vector Index' },
    { id: 'Training Risk Model', label: 'Risk Calibration' },
    { id: 'Pipeline Complete', label: 'Complete' },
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
      <PageHeader
        title="Document Ingestion & Knowledge Extraction"
        description="Upload Daily Drilling Reports (DDR), well files, and completion logs for automated NLP entity parsing and GraphRAG ingestion"
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Document Ingestion' }
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card>
            <CardBody className="p-6 md:p-8 space-y-6">
              {/* Preview Mode Switch Bar */}
              <div className="flex flex-wrap items-center justify-between bg-surface-secondary/60 p-3.5 rounded-xl border border-border gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <Switch
                    checked={previewMode}
                    onChange={setPreviewMode}
                    aria-label="Preview and validation mode"
                  />
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>DDR Pre-Ingestion Verification (Inspect extracted entities before indexing)</span>
                  </div>
                </div>
                <Badge variant={previewMode ? "info" : "neutral"} className="text-[10px]">
                  {previewMode ? "Validation Preview" : "Direct Ingestion"}
                </Badge>
              </div>

              {/* Upload Dropzone */}
              <div
                onClick={handleUploadClick}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!uploading) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                  if (uploading) return;
                  const droppedFile = e.dataTransfer.files?.[0];
                  if (droppedFile) void processFile(droppedFile);
                }}
                className={cn(
                  "border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-10 cursor-pointer transition-all text-center select-none",
                  uploading
                    ? "border-primary/50 bg-primary/5 cursor-not-allowed"
                    : isDragging
                    ? "border-primary bg-primary/10 ring-4 ring-primary/20 scale-[1.01]"
                    : "border-border hover:border-primary/60 hover:bg-surface-secondary/40"
                )}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleFileChange}
                  accept=".pdf,.csv,.json,.txt"
                />
                <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-4">
                  {uploading ? (
                    <Loader2 className="w-8 h-8 animate-spin" />
                  ) : (
                    <UploadCloud className="w-8 h-8" />
                  )}
                </div>
                <h3 className="text-base font-bold text-foreground mb-1">
                  {previewMode ? "Upload DDR for Extraction & Validation" : "Click to select or drop drilling log"}
                </h3>
                <p className="text-xs text-muted max-w-sm mb-4 leading-relaxed">
                  Support for Daily Drilling Reports (PDF), WITSML / CSV sensor dumps, or structured JSON completion records (max 100MB).
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-surface border border-border text-muted">.PDF</span>
                  <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-surface border border-border text-muted">.CSV</span>
                  <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-surface border border-border text-muted">.JSON</span>
                  <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-surface border border-border text-muted">.TXT</span>
                </div>
              </div>

              {/* Validation Preview Card */}
              {validationResult && (
                <div className="bg-surface-secondary/50 border border-border rounded-2xl p-5 space-y-4 text-xs animate-in fade-in-50">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-foreground text-sm">DDR Verification Report</h4>
                        <span className="text-muted text-[11px] font-mono">File: {stagedFile?.name}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={validationResult.is_valid ? "success" : "warning"} className="text-xs">
                        {validationResult.is_valid ? "Ready for Ingestion" : "Validation Warnings"}
                      </Badge>
                      <Badge variant="info" className="text-xs font-mono">
                        Confidence: {Math.round((validationResult.confidence_scores?.overall || 0) * 100)}%
                      </Badge>
                    </div>
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-surface p-3.5 rounded-xl border border-border">
                    <div>
                      <span className="text-[10px] text-muted block uppercase tracking-wider font-semibold">Well Identifier</span>
                      <span className="font-bold text-foreground font-mono">{validationResult.document_metadata.well_id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted block uppercase tracking-wider font-semibold">Document Type</span>
                      <span className="font-semibold text-foreground capitalize">
                        {(validationResult.document_metadata.document_type || 'DDR').replace('_', ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted block uppercase tracking-wider font-semibold">Formations Logged</span>
                      <span className="font-semibold text-foreground truncate block">
                        {validationResult.detected_formations.join(', ') || 'None identified'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted block uppercase tracking-wider font-semibold">Depth Range</span>
                      <span className="font-semibold text-foreground font-mono">
                        {validationResult.detected_depths.depth_from_m ?? '0'}m - {validationResult.detected_depths.depth_to_m ?? 'TD'}m
                      </span>
                    </div>
                  </div>

                  {/* Validation Warnings */}
                  {validationResult.validation_warnings.length > 0 && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 space-y-1">
                      <div className="font-semibold text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Extraction Warnings ({validationResult.validation_warnings.length})</span>
                      </div>
                      <ul className="list-disc list-inside text-[11px] space-y-0.5 text-foreground/80">
                        {validationResult.validation_warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Extracted Events Table */}
                  <div className="space-y-2">
                    <span className="font-bold text-foreground block text-xs">
                      Extracted Geomechanical & Drilling Incidents ({validationResult.extracted_events.length})
                    </span>
                    <div className="border border-border rounded-xl overflow-hidden bg-surface">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-surface-secondary/60 border-b border-border text-muted text-[11px] font-semibold uppercase tracking-wider">
                          <tr>
                            <th className="p-2.5">Event Type</th>
                            <th className="p-2.5">Depth</th>
                            <th className="p-2.5">Formation</th>
                            <th className="p-2.5">Remedial Action</th>
                            <th className="p-2.5 text-right">Confidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {validationResult.extracted_events.map((ev, idx) => (
                            <tr key={idx} className="hover:bg-surface-secondary/40 transition-colors">
                              <td className="p-2.5 font-semibold capitalize text-foreground">
                                {ev.event_type.replace(/_/g, ' ')}
                              </td>
                              <td className="p-2.5 font-mono text-muted">{ev.depth_m} m</td>
                              <td className="p-2.5 text-muted">{ev.formation || '—'}</td>
                              <td className="p-2.5 text-muted truncate max-w-[200px]">{ev.remedial_action || '—'}</td>
                              <td className="p-2.5 text-right font-mono text-foreground font-medium">
                                {Math.round((ev.confidence || 0.8) * 100)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Confirm or Discard Actions */}
                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setValidationResult(null);
                        setStagedFile(null);
                      }}
                      className="font-medium"
                    >
                      <X className="w-3.5 h-3.5 mr-1" />
                      Discard
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleConfirmIngest}
                      isLoading={uploading}
                      className="font-semibold"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      Confirm & Ingest Document
                    </Button>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Pipeline Stepper & Progress Card */}
          {pipelineStatus && (
            <Card>
              <CardHeader
                title="Knowledge Pipeline Execution"
                subtitle="Live status of automated document parsing, LLM entity extraction, graph mapping, and index calibration"
              />
              <CardBody className="p-6">
                <div className="relative flex justify-between items-center mb-8 overflow-x-auto pb-2">
                  <div className="absolute left-6 right-6 top-4 h-0.5 bg-border -z-0" />
                  {stages.map((stage) => {
                    const state = getStageState(stage.id, pipelineStatus.status, pipelineStatus.stage || 'Queued');
                    return (
                      <div key={stage.id} className="flex flex-col items-center gap-2 bg-surface px-2 z-10 min-w-[70px]">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center text-white text-xs shadow-sm transition-all",
                          state === 'done' ? "bg-emerald-500" :
                          state === 'active' ? "bg-primary ring-4 ring-primary/20 animate-pulse" :
                          state === 'error' ? "bg-danger-500" : "bg-surface-secondary text-muted border border-border"
                        )}>
                          {state === 'done' ? <CheckCircle2 className="w-4 h-4" /> :
                           state === 'error' ? <AlertCircle className="w-4 h-4" /> :
                           state === 'active' ? <Loader2 className="w-4 h-4 animate-spin text-white" /> :
                           <Clock className="w-3.5 h-3.5" />}
                        </div>
                        <span className={cn(
                          "text-[11px] font-medium text-center",
                          state === 'pending' ? "text-muted" : "text-foreground font-semibold"
                        )}>
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {!['done', 'error'].includes(pipelineStatus.status) && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-muted font-medium">
                      <span>Pipeline Progress</span>
                      <span className="font-mono">{Math.round((pipelineStatus.progress || 0) * 100)}%</span>
                    </div>
                    <Progress value={Math.min((pipelineStatus.progress || 0) * 100, 100)} />
                  </div>
                )}

                {pipelineStatus.error && (
                  <Alert variant="danger" title="Pipeline Error" className="mt-4">
                    {pipelineStatus.error}
                  </Alert>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        {/* Sidebar: Ingestion History */}
        <div className="lg:col-span-1">
          <Card className="h-full">
            <CardHeader
              title="Recent Ingestions"
              subtitle="Recently processed DDR logs"
            />
            <CardBody className="p-0">
              <div className="divide-y divide-border">
                {history.length === 0 ? (
                  <div key="empty-history" className="p-8 text-center text-xs text-muted">
                    No uploads in current session. Upload a drilling document to begin.
                  </div>
                ) : (
                  history.map((item, idx) => (
                    <div
                      key={item.doc_id ? `${item.doc_id}-${idx}` : `history-item-${idx}`}
                      className="p-4 flex items-center gap-3 hover:bg-surface-secondary/40 transition-colors"
                    >
                      <div className="p-2 bg-surface-secondary text-primary rounded-xl shrink-0 border border-border">
                        <File className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-foreground truncate font-mono">
                          {item.filename || item.doc_id}
                        </h4>
                        <div className="text-[11px] text-muted mt-0.5">
                          <span>{item.stage || item.status}</span>
                          {item.updated_at ? ` · ${formatDate(item.updated_at)}` : ''}
                        </div>
                      </div>
                      {item.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : item.status === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-danger-500 shrink-0" />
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
