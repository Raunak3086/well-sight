/* ─── NWIS API Client ─── */

import type {
  LocationAssessment, ChatResponse, FeatureImportance,
  PipelineStatus, CorrelationResponse, KnowledgeRecord,
  EventTypeCount, Alert, DrillingDataPoint,
} from './types';

import { getToken, removeToken } from './auth';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...headers, ...options?.headers },
  });
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      removeToken();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.detail || res.statusText, res.status);
  }
  return res.json();
}

// ── Location & Risk ──
export async function assessLocation(params: {
  lat: number; lon: number; radius_km: number; total_depth: number;
  target_formation?: string; planned_mud_weight_ppg?: number;
  well_trajectory?: string; num_casing_strings?: number;
}): Promise<LocationAssessment> {
  return request('/assess_location', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

// ── Chat ──
export async function chatQuery(params: {
  query: string; lat?: number; lon?: number; radius_km?: number; explain_with_llm?: boolean;
}): Promise<ChatResponse> {
  return request('/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

// ── Document Ingestion ──
export async function ingestDocument(file: File): Promise<{ message: string; doc_id: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/ingest`, { 
    method: 'POST', 
    body: formData,
    headers
  });
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      removeToken();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    const body = await res.json().catch(() => ({}));
    const detail = typeof body.detail === 'object' ? JSON.stringify(body.detail) : body.detail;
    throw new ApiError(detail || res.statusText, res.status);
  }
  return res.json();
}

export async function getPipelineStatus(docId: string): Promise<PipelineStatus> {
  return request(`/pipeline_status/${docId}`);
}

// ── Feature Importances ──
export async function getFeatureImportances(): Promise<FeatureImportance[]> {
  return request('/model/feature_importances');
}

// ── Correlation ──
export async function getWellCorrelation(
  lat: number, lon: number, radius_km: number,
): Promise<CorrelationResponse> {
  return request(`/wells/correlation?lat=${lat}&lon=${lon}&radius_km=${radius_km}`);
}

// ── Knowledge Repository ──
export async function browseKnowledge(params?: {
  event_type?: string; formation?: string; well_id?: string; limit?: number;
}): Promise<{ records: KnowledgeRecord[]; total: number }> {
  const qs = new URLSearchParams();
  if (params?.event_type) qs.set('event_type', params.event_type);
  if (params?.formation) qs.set('formation', params.formation);
  if (params?.well_id) qs.set('well_id', params.well_id);
  if (params?.limit) qs.set('limit', String(params.limit));
  return request(`/knowledge/browse?${qs}`);
}

export async function getEventTypes(): Promise<EventTypeCount[]> {
  return request('/knowledge/event_types');
}

export async function getFormations(): Promise<{ name: string; lithology: string; occurrences: number }[]> {
  return request('/knowledge/formations');
}

// ── Real-Time ──
export async function startSimulator(config: {
  well_id?: string; start_depth?: number; target_depth?: number;
  base_rop?: number; interval_sec?: number;
  lat?: number; lon?: number; radius_km?: number;
}): Promise<{ status: string; well_id: string; target_depth: number }> {
  return request('/realtime/start', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export async function stopSimulator(): Promise<{ status: string }> {
  return request('/realtime/stop', { method: 'POST' });
}

export async function getRealtimeSnapshot(): Promise<{
  data: DrillingDataPoint; alerts: Alert[];
}> {
  return request('/realtime/snapshot');
}

export async function getActiveAlerts(): Promise<Alert[]> {
  return request('/alerts/active');
}

export async function getAlertHistory(limit = 50): Promise<Alert[]> {
  return request(`/alerts/history?limit=${limit}`);
}

export async function dismissAlert(alertId: string): Promise<{ status: string }> {
  return request(`/alerts/${alertId}/dismiss`, { method: 'POST' });
}

// ── WebSocket Helper ──
export function createRealtimeWebSocket(
  onMessage: (msg: { data: DrillingDataPoint; alerts: Alert[]; active_alert_count: number }) => void,
  onError?: (err: Event) => void,
  onClose?: () => void,
): WebSocket {
  let wsUrl = API_BASE.replace('http', 'ws') + '/ws/realtime';
  const token = getToken();
  if (token) {
    wsUrl += `?token=${encodeURIComponent(token)}`;
  }
  const ws = new WebSocket(wsUrl);
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      onMessage(msg);
    } catch (e) { console.error('WS parse error:', e); }
  };
  ws.onerror = onError || ((e) => console.error('WS error:', e));
  ws.onclose = onClose || (() => console.log('WS closed'));
  return ws;
}

// ── Report Generation ──
export async function generateReport(params: {
  lat: number; lon: number; radius_km: number; total_depth: number;
}): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}/reports/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      removeToken();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    const body = await res.json().catch(() => ({}));
    const detail = typeof body.detail === 'object' ? JSON.stringify(body.detail) : body.detail;
    throw new ApiError(detail || res.statusText, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nwis_assessment_report.pdf';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Well Details ──
export async function getWellById(wellId: string) {
  return request<any>(`/wells/${encodeURIComponent(wellId)}`);
}

// ── Ingestion History ──
export async function getIngestionHistory(limit = 20): Promise<{
  history: Array<{
    doc_id: string;
    filename?: string;
    status: string;
    stage?: string;
    error?: string;
    created_at?: string;
    updated_at?: string;
  }>;
}> {
  return request(`/ingestion/history?limit=${limit}`);
}

// ── User Management (Stage 5) ──
export interface UserRecord {
  id: number;
  username: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export async function listUsers(): Promise<UserRecord[]> {
  return request<UserRecord[]>('/users');
}

export async function createUser(data: { username: string; password: string; role: string }): Promise<UserRecord> {
  return request<UserRecord>('/users', { method: 'POST', body: JSON.stringify(data) });
}

export async function updateUser(userId: number, data: { role?: string; is_active?: boolean }): Promise<UserRecord> {
  return request<UserRecord>(`/users/${userId}`, { method: 'PATCH', body: JSON.stringify(data) });
}

export async function changeUserPassword(userId: number, data: { current_password?: string; new_password: string }): Promise<{ status: string; user_id: number }> {
  return request<{ status: string; user_id: number }>(`/users/${userId}/password`, { method: 'POST', body: JSON.stringify(data) });
}

export async function deleteUser(userId: number): Promise<{ status: string; user_id: number }> {
  return request<{ status: string; user_id: number }>(`/users/${userId}`, { method: 'DELETE' });
}
