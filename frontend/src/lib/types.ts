/* ─── NWIS TypeScript Type Definitions ─── */

// ── Well & Location Types ──
export interface Well {
  well_id: string;
  name: string;
  lat: number;
  lon: number;
  distance_km?: number;
  total_depth_m?: number;
  events: string[];
}

export interface NearbyWell extends Well {
  distance_km: number;
}

// ── Risk & Prediction Types ──
export interface RiskPrediction {
  high_risk_probability: number | null;
  predicted_npt_hours: number | null;
  risk_category: 'Low' | 'Medium' | 'High';
  heuristic_score?: number;
  heuristic_max_score?: number;
  heuristic_confidence?: number;
  note?: string;
}

export interface RiskFactor {
  factor: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  detail: string;
}

export interface OffsetStats {
  num_offset_wells: number;
  num_offset_kicks: number;
  num_offset_losses: number;
  avg_offset_npt: number;
  num_offset_stuck_pipe: number;
  num_offset_blowouts: number;
  max_offset_mud_weight: number;
  min_offset_mud_weight: number;
  mud_weight_range: number;
  num_formations_avg: number;
  has_reactive_shale: boolean;
  max_offset_event_depth: number;
  total_offset_npt_hours: number;
  num_offset_events_total: number;
  nearest_offset_distance_km: number;
  offset_distance_weighted_risk: number;
}

export interface LocationAssessment {
  nearby_wells: NearbyWell[];
  map_html: string;
  offset_stats: OffsetStats;
  features_used: Record<string, number>;
  risk_prediction: RiskPrediction;
  risk_factors: RiskFactor[];
}

// ── Real-Time Types ──
export interface DrillingDataPoint {
  timestamp: number;
  well_id: string;
  depth_m: number;
  rop_m_hr: number;
  wob_klb: number;
  rpm: number;
  torque_kft_lb: number;
  standpipe_pressure_psi: number;
  mud_weight_in_ppg: number;
  mud_weight_out_ppg: number;
  flow_rate_gpm: number;
  hook_load_klb: number;
  gas_units: number;
  formation: string;
  status: 'drilling' | 'tripping' | 'circulating' | 'connection';
  anomalies: string[];
}

export interface Alert {
  alert_id: string;
  timestamp: number;
  well_id: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: string;
  title: string;
  message: string;
  current_depth_m: number;
  recommended_action: string;
  related_offset_wells: string[];
  auto_dismissed: boolean;
}

export interface RealtimeMessage {
  type: 'drilling_data';
  data: DrillingDataPoint;
  alerts: Alert[];
  active_alert_count: number;
}

// ── Correlation Types ──
export interface Formation {
  name: string;
  lithology: string;
  top_depth_m: number;
  base_depth_m: number;
}

export interface WellEvent {
  type: string;
  depth_m: number;
  npt_hours: number;
  description: string;
  mud_weight_ppg: number;
}

export interface Casing {
  type: string;
  depth_m: number;
  size_in: number;
}

export interface CorrelationWell {
  well_id: string;
  name: string;
  lat: number;
  lon: number;
  total_depth_m: number;
  events: WellEvent[];
  formations: Formation[];
  casings: Casing[];
}

export interface CorrelationResponse {
  wells: CorrelationWell[];
  max_depth_m: number;
  well_count: number;
}

// ── Knowledge Types ──
export interface KnowledgeRecord {
  well_id: string;
  well_name: string;
  event_type: string;
  depth_m: number;
  description: string;
  npt_hours: number;
  mud_weight_ppg: number;
  mitigation: string;
  formations: string[];
}

export interface EventTypeCount {
  event_type: string;
  count: number;
}

// ── Chat Types ──
export interface SourceExcerpt {
  well_id?: string;
  source_type?: string;
  source_file?: string;
  source_pages?: number[];
  source_label?: string;
  text: string;
  similarity_distance?: number;
}

export interface ChatResponse {
  answer: string;
  excerpts?: SourceExcerpt[];
  sources: string[];
  scope: string;
  mode?: 'faiss_exact_retrieval' | 'llm_plain_language';
  llm_explained?: boolean;
}

// ── Feature Importance ──
export interface FeatureImportance {
  feature: string;
  importance: number;
}

// ── Pipeline Status ──
export interface PipelineStatus {
  status: string;
  stage?: string;
  message?: string;
  error?: string;
  progress?: number;
}
