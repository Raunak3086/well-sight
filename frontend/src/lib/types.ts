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
  // Phase 4A Extended Telemetry & Anomaly Fields
  spp_psi?: number;
  ecd?: number;
  temperature_c?: number;
  anomaly_score?: number;
  anomaly_severity?: 'normal' | 'warning' | 'high';
  anomaly_flags?: string[];
  model_version?: string;
  // Phase 7 Historical Replay Fields
  historical_timestamp?: number;
  historical_datetime?: string;
  is_replay?: boolean;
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

export interface DrillingParameterPoint {
  depth_m: number;
  rop_m_hr: number;
  wob_kn: number;
  rpm: number;
  torque_kn_m: number;
  flow_rate_lpm: number;
  standpipe_pressure_bar: number;
  mud_weight_ppg: number;
  formation: string;
  lithology: string;
}

export interface WellDrillingParameters {
  well_id: string;
  well_name: string;
  total_depth_m: number;
  parameters: DrillingParameterPoint[];
}

export interface CorrelationDrillingParametersResponse {
  well_count: number;
  wells: WellDrillingParameters[];
}

export interface FormationRiskRecord {
  formation_name: string;
  lithology: string;
  wells_penetrated: number;
  avg_top_depth_m: number;
  avg_base_depth_m: number;
  avg_thickness_m: number;
  kick_count: number;
  loss_count: number;
  stuck_pipe_count: number;
  total_events: number;
  total_npt_hours: number;
  risk_score: number;
  risk_level: 'Critical' | 'High' | 'Medium' | 'Low';
  primary_hazard: string;
  recommended_mitigation: string;
  incident_samples?: Array<{
    well_id: string;
    well_name: string;
    type: string;
    depth_m: number;
    npt_hours: number;
    description: string;
  }>;
}

export interface FormationRisksResponse {
  total_formations: number;
  formations: FormationRiskRecord[];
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

// ── Multi-Dimensional Well Similarity (Phase 2) ──
export interface ActiveWell {
  well_id: string;
  name: string;
  lat: number;
  lon: number;
  basin?: string;
  field?: string;
  status?: string;
  total_depth_m?: number;
  wellbore_trajectory?: string;
}

export interface SimilarityPillar {
  pillar: string;
  label: string;
  score: number;
  weight: number;
  weighted_score: number;
  detail: string;
}

export interface SimilarityResult {
  well_id: string;
  well_name: string;
  composite_score: number;
  distance_km: number;
  field_name?: string;
  basin?: string;
  total_depth_m?: number;
  geo_score?: number;
  formation_score?: number;
  depth_score?: number;
  trajectory_score?: number;
  log_score?: number;
  risk_score?: number;
  pillars: SimilarityPillar[];
}

export interface SimilarityRequest {
  reference_well_id: string;
  radius_km?: number;
  top_k?: number;
  weights?: Record<string, number>;
}

export interface SimilarityResponse {
  reference_well_id: string;
  reference_well_name: string;
  total_candidates: number;
  weights_used: Record<string, number>;
  results: SimilarityResult[];
}

// ── Formation Intelligence & Wireline Logs (Phase 3) ──
export interface WirelineLogEntry {
  depth_m: number;
  gr?: number;
  rhob?: number;
  nphi?: number;
  rdep?: number;
  dtc?: number;
  cali?: number;
  pef?: number;
  predicted_lithology?: string;
}

export interface LithologyPrediction {
  predicted_lithology: string;
  confidence: number;
  probabilities: Record<string, number>;
  model_type: string;
}

export interface WellLogsResponse {
  well_id: string;
  log_count: number;
  depth_range: [number, number];
  logs: WirelineLogEntry[];
}

// ── Realtime Replay & Anomaly Detection (Phase 4A) ──
export interface AnomalyDetectionRequest {
  point: Partial<DrillingDataPoint> & { depth_m: number };
  history?: Array<Partial<DrillingDataPoint>>;
}

export interface AnomalyDetectionResponse {
  anomaly_score: number;
  is_anomaly: boolean;
  severity: 'normal' | 'warning' | 'high';
  flags: string[];
  model_version: string;
}

export interface ReplayConfig {
  well_id: string;
  source_dataset: 'volve' | 'synthetic';
  playback_speed?: number;
  file_path?: string;
  lat?: number;
  lon?: number;
  radius_km?: number;
}

export interface ReplayStartResponse {
  status: string;
  well_id: string;
  source_dataset: string;
  playback_speed: number;
  interval_sec: number;
  is_fixture_data: boolean;
}

// ── Specialized Hazard, Pressure & Explainable Risk (Phase 4B) ──
export interface FeatureExplanation {
  feature_name: string;
  feature_value: number;
  shap_value: number;
  direction: 'increases_risk' | 'reduces_risk';
  importance: number;
}

export interface LossPredictionResult {
  probabilities: Record<string, number>;
  predicted_severity: 'none' | 'seepage' | 'partial' | 'severe' | 'total';
  confidence: number;
  model_version: string;
  dataset_source: string;
  is_demo: boolean;
  feature_availability?: Record<string, boolean>;
  top_factors?: FeatureExplanation[];
}

export interface KickPredictionResult {
  kick_probability: number;
  is_kick_risk: boolean;
  indicators: string[];
  model_version: string;
  dataset_source: string;
  is_demo: boolean;
  feature_contributions?: Record<string, number>;
  top_factors?: FeatureExplanation[];
}

export interface StuckPipeRiskResult {
  overall_risk: number;
  mechanical_risk: number;
  differential_risk: number;
  packoff_risk: number;
  historical_proximity: number;
  risk_level: 'low' | 'medium' | 'high';
  indicators: string[];
  model_version: string;
  is_engineering_index: boolean;
}

export interface PressurePredictionResult {
  depth_m: number;
  pore_pressure_ppg: number;
  fracture_gradient_ppg: number;
  mud_weight_ppg: number;
  ecd_ppg: number;
  kick_margin_ppg: number;
  trip_margin_ppg: number;
  fracture_margin_ppg: number;
  model_version: string;
  is_demo: boolean;
}

export interface PressureProfilePoint {
  depth_m: number;
  pore_pressure_ppg: number;
  fracture_gradient_ppg: number;
  mud_weight_ppg: number;
  ecd_ppg: number;
  kick_margin_ppg: number;
  trip_margin_ppg: number;
  fracture_margin_ppg: number;
}

export interface PressureProfile {
  well_id: string;
  points: PressureProfilePoint[];
  total_depth_m: number;
  model_version: string;
  is_demo: boolean;
}

export interface CentralRiskResult {
  overall_risk_score: number;
  risk_level: 'low' | 'medium' | 'high';
  components: {
    stuck_pipe: number;
    lost_circulation: number;
    kick: number;
    anomaly: number;
    historical: number;
  };
  top_factors: FeatureExplanation[];
  model_versions: Record<string, string>;
  provenance: {
    is_uncalibrated_composite: boolean;
    weights_used: Record<string, number>;
    calculation_method: string;
    disclaimer: string;
  };
}

export interface CorridorHazard {
  type: string;
  severity: string;
  source_well: string;
  source_depth_m: number;
  distance_ahead_m: number;
  description: string;
  formation?: string;
  remedial_action?: string;
}

export interface CorridorEvidence {
  source_well: string;
  source_depth_m: number;
  event_type: string;
  severity: string;
  description: string;
  formation: string;
  formation_match: 'same' | 'equivalent' | 'unrelated' | string;
  distance_ahead_m: number;
  remedial_action?: string | null;
  npt_hours?: number | null;
  mud_weight_ppg?: number | null;
  well_similarity?: number;
}

export interface CorridorCluster {
  cluster_id: string;
  start_depth_m: number;
  end_depth_m: number;
  event_type: string;
  severity: string;
  formation: string;
  formation_match: string;
  supporting_wells: string[];
  support_count: number;
  risk_score: number;
  confidence: 'low' | 'medium' | 'high' | string;
  alert_status: 'UPCOMING' | 'ACTIVE' | 'RESOLVED' | string;
  representative_event: CorridorEvidence;
  evidence: CorridorEvidence[];
}

export interface CorridorAlert {
  alert_id: string;
  cluster_id: string;
  event_type: string;
  severity: string;
  status: 'UPCOMING' | 'ACTIVE' | 'RESOLVED' | string;
  start_depth_m: number;
  end_depth_m: number;
  distance_to_entry_m: number;
  message: string;
  recommended_action: string;
  supporting_wells?: string[];
}

export interface DepthCorridorResult {
  active_well_id: string;
  current_depth_m: number;
  corridor_start_m: number;
  corridor_end_m: number;
  formation: string;
  hazards: CorridorHazard[];
  risk_score: number;
  model_version: string;
  corridors?: CorridorCluster[];
  alert_states?: CorridorAlert[];
}

// ── Phase 5: Historical DDR Extraction, GraphRAG & Evidence Types ──────────

export interface SourceCitation {
  document_name: string;
  page_number?: number;
  section?: string;
  source_excerpt: string;
  bbox?: { page: number; x0: number; y0: number; x1: number; y1: number };
}

export interface GraphContext {
  formation?: { name: string; lithology: string };
  remedial_actions?: string[];
  lessons_learned?: string[];
  offset_wells?: Array<{ well_id: string; well_name: string; field?: string; distance_km?: number }>;
  co_occurring_hazards?: Array<{ well_id: string; event_type: string; depth_m: number; severity: string; remedial_action: string }>;
  source?: string;
}

export interface EvidenceItem {
  evidence_id: string;
  well_id: string;
  well_name: string;
  event_type: string;
  formation?: string;
  depth_m?: number;
  event_summary: string;
  remedial_action?: string;
  lessons_learned?: string;
  source_document: string;
  source_page?: number;
  similarity_score: number;
  bm25_score: number;
  rerank_score: number;
  confidence: number;
  parameters?: Record<string, any>;
  graph_context?: GraphContext;
  citation: SourceCitation;
}

export interface RAGSearchRequest {
  query: string;
  well_id?: string;
  field?: string;
  basin?: string;
  formation?: string;
  event_type?: string;
  depth_from_m?: number;
  depth_to_m?: number;
  severity?: string;
  document_type?: string;
  top_k?: number;
  include_graph_expansion?: boolean;
  alpha?: number;
}

export interface RAGSearchResponse {
  query: string;
  applied_filters: Record<string, any>;
  results: EvidenceItem[];
  graph_context: GraphContext;
  citations: SourceCitation[];
  retrieval_metadata: {
    total_corpus: number;
    candidates_after_filtering: number;
    results_returned: number;
    latency_ms: number;
    mode: string;
  };
}

export interface IngestValidateResponse {
  document_metadata: {
    document_id: string;
    well_id: string;
    well_name?: string;
    document_type?: string;
    document_date?: string;
    field?: string;
    basin?: string;
    formation?: string;
    source_file?: string;
    depth_from_m?: number;
    depth_to_m?: number;
    operator?: string;
  };
  detected_wells: string[];
  detected_formations: string[];
  detected_depths: { depth_from_m?: number; depth_to_m?: number };
  detected_event_types: string[];
  extracted_events: Array<Record<string, any>>;
  confidence_scores: Record<string, number>;
  validation_warnings: string[];
  is_valid: boolean;
}

// ── Phase 5B: Recommendation & Mitigation Types ────────────────────────────

export interface ScoreBreakdown {
  formation_similarity: number;
  depth_similarity: number;
  well_similarity: number;
  hazard_similarity: number;
  historical_success: number;
  evidence_confidence: number;
  composite_score: number;
}

export interface EvidenceReference {
  well_id: string;
  well_name?: string;
  source_well_id?: string;
  event_type: string;
  depth_m?: number;
  event_depth?: number;
  formation?: string;
  historical_action: string;
  historical_outcome: string;
  source_document: string;
  source_page?: number;
  page_number?: number;
  exact_excerpt?: string;
  citation?: SourceCitation;
  similarity_score?: number;
  score_breakdown?: ScoreBreakdown;
}

export interface RecommendationItem {
  id?: string;
  recommendation_id: string;
  hazard_type: string;
  priority: 'critical' | 'high' | 'medium' | 'advisory';
  action: string;
  title?: string;
  recommendation?: string;
  rationale: string;
  evidence: EvidenceReference[];
  confidence: number;
  ranking_score: number;
  risk_score?: number;
  score_breakdown?: ScoreBreakdown;
  source_type: 'HISTORICAL_DDR' | 'ENGINEERING_RULE' | 'ML_MODEL';
  provenance?: 'HISTORICAL_DDR_EVIDENCE' | 'ENGINEERING_SOP' | 'ML_PREDICTIVE_GUIDANCE' | string;
  source?: string;
  source_reference?: string;
  rule_id?: string;
  confidence_basis?: string[];
  supporting_evidence?: Record<string, any>;
  supporting_wells?: string[];
  applicable_depth_from_m?: number;
  applicable_depth_to_m?: number;
  current_depth_m?: number;
  relevant_depth_start_m?: number;
  relevant_depth_end_m?: number;
  formation?: string;
  warnings: string[];
  requires_well_control_approval?: boolean;
  requires_superintendent_escalation?: boolean;
}

export interface RecommendationRequest {
  active_well_id?: string;
  current_depth_m?: number;
  formation?: string;
  basin?: string;
  hazard_type?: string;
  hazard_probability?: number;
  severity?: string;
  current_telemetry?: Record<string, any>;
  historical_risk?: number;
  loss_probability?: number;
  kick_probability?: number;
  stuck_pipe_risk?: number;
  anomaly_score?: number;
  pressure_margin?: number;
  top_k?: number;
  include_llm_advisory?: boolean;
  well_id?: string;
  depth_m?: number;
  corridor_alerts?: any[];
  historical_events?: any[];
  similarity_results?: any[];
  ml_predictions?: Record<string, any>;
  anomaly_scores?: Record<string, any>;
}

export interface SafetyEscalation {
  escalation_level: 'NONE' | 'OPERATIONAL_ESCALATION' | 'CRITICAL_WELL_CONTROL';
  title: string;
  message: string;
  action_required: string;
  mandatory_stop_work: boolean;
  prohibited_autonomous_actions: string[];
}

export interface RecommendationResponse {
  active_well_id: string;
  hazard_type: string;
  current_depth_m: number;
  formation?: string;
  risk_context?: Record<string, any>;
  recommendations: RecommendationItem[];
  historical_evidence: EvidenceReference[];
  engineering_guidance: RecommendationItem[];
  evidence_tier?: 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT';
  warnings: string[];
  citations?: SourceCitation[];
  safety_escalation?: SafetyEscalation;
  llm_advisory?: string;
  model_version?: string;
  is_demo?: boolean;
  confidence?: number;
  supporting_wells?: string[];
  autonomous_action_permitted?: boolean;
}

// ── SIH Presentation & Jury Demo Types ─────────────────────────────────────

export type DemoStateName =
  | 'IDLE'
  | 'WELL_SELECTED'
  | 'SIMILAR_WELLS_LOADED'
  | 'REPLAY_STARTED'
  | 'CORRIDOR_UPCOMING'
  | 'CORRIDOR_ACTIVE'
  | 'RISK_EXPLAINED'
  | 'EVIDENCE_VIEWED'
  | 'RECOMMENDATION_DISPLAYED'
  | 'ACTION_ACKNOWLEDGED'
  | 'COMPLETED';

export interface DemoState {
  current_step: number;
  total_steps: number;
  state: DemoStateName;
  title: string;
  description: string;
  well_id: string;
  depth_m: number;
  formation: string;
  basin: string;
  timestamp: string;
  labels: string[];
  autonomous_action_permitted: boolean;
  payload: Record<string, any>;
  history?: Array<{
    step: number;
    state: string;
    timestamp: string;
    notes?: string;
  }>;
}

export interface DemoStepRequest {
  step?: number;
}

export interface DemoActionRequest {
  action_id: string;
  notes?: string;
  acknowledged_by?: string;
}




