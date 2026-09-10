"""Pydantic data models for grounded recommendation and mitigation engine."""

from typing import Dict, List, Optional, Any, Literal
from pydantic import BaseModel, Field, model_validator

from search.models import SourceCitation


class ScoreBreakdown(BaseModel):
    """Transparent component scores for recommendation ranking."""
    formation_similarity: float = Field(..., description="Weight: 0.25 - Lithology & stratigraphic match")
    depth_similarity: float = Field(..., description="Weight: 0.20 - Measured depth proximity")
    well_similarity: float = Field(..., description="Weight: 0.15 - Offset well spatial/field proximity")
    hazard_similarity: float = Field(..., description="Weight: 0.15 - Subtype and severity match")
    historical_success: float = Field(..., description="Weight: 0.15 - Documented resolution outcome")
    evidence_confidence: float = Field(..., description="Weight: 0.10 - Extraction & verification confidence")
    composite_score: float = Field(..., description="Normalized weighted sum [0.0, 1.0]")


class EvidenceReference(BaseModel):
    """Historical case evidence supporting a recommendation."""
    well_id: str
    well_name: str
    event_type: str
    depth_m: Optional[float] = None
    formation: Optional[str] = None
    historical_action: str
    historical_outcome: str
    source_document: str
    source_page: Optional[int] = None
    citation: SourceCitation
    similarity_score: float
    score_breakdown: Optional[ScoreBreakdown] = None
    # Aliases for Phase 9 contract compliance
    source_well_id: Optional[str] = None
    event_depth: Optional[float] = None
    exact_excerpt: Optional[str] = None

    @model_validator(mode="after")
    def populate_aliases(self) -> "EvidenceReference":
        if self.source_well_id is None:
            self.source_well_id = self.well_id
        if self.event_depth is None:
            self.event_depth = self.depth_m
        if self.exact_excerpt is None and self.citation:
            self.exact_excerpt = self.citation.source_excerpt
        return self


class RecommendationItem(BaseModel):
    """Specific mitigation recommendation with transparent provenance."""
    recommendation_id: str
    hazard_type: str
    priority: Literal["critical", "high", "medium", "advisory"]
    action: str
    rationale: str
    evidence: List[EvidenceReference] = Field(default_factory=list)
    confidence: float = 1.0
    ranking_score: float = 0.0
    score_breakdown: Optional[ScoreBreakdown] = None
    source_type: Literal["HISTORICAL_DDR", "ENGINEERING_RULE", "ML_MODEL"]
    applicable_depth_from_m: Optional[float] = None
    applicable_depth_to_m: Optional[float] = None
    formation: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)
    requires_well_control_approval: bool = False
    requires_superintendent_escalation: bool = False

    # Phase 9 Multi-Tier & Output Contract Additions
    id: Optional[str] = None
    provenance: Optional[Literal["HISTORICAL_DDR_EVIDENCE", "ENGINEERING_SOP", "ML_PREDICTIVE_GUIDANCE"]] = None
    title: Optional[str] = None
    recommendation: Optional[str] = None
    risk_score: Optional[float] = None
    current_depth_m: Optional[float] = None
    relevant_depth_start_m: Optional[float] = None
    relevant_depth_end_m: Optional[float] = None
    supporting_wells: List[str] = Field(default_factory=list)
    source: Optional[str] = None
    source_reference: Optional[str] = None
    rule_id: Optional[str] = None
    confidence_basis: List[str] = Field(default_factory=list)
    supporting_evidence: Optional[Dict[str, Any]] = None

    @model_validator(mode="after")
    def sync_provenance_and_aliases(self) -> "RecommendationItem":
        if self.id is None:
            self.id = self.recommendation_id
        if self.recommendation is None:
            self.recommendation = self.action
        if self.risk_score is None:
            self.risk_score = self.ranking_score
        if self.relevant_depth_start_m is None:
            self.relevant_depth_start_m = self.applicable_depth_from_m
        if self.relevant_depth_end_m is None:
            self.relevant_depth_end_m = self.applicable_depth_to_m
        if self.provenance is None:
            if self.source_type == "HISTORICAL_DDR":
                self.provenance = "HISTORICAL_DDR_EVIDENCE"
            elif self.source_type == "ENGINEERING_RULE":
                self.provenance = "ENGINEERING_SOP"
            elif self.source_type == "ML_MODEL":
                self.provenance = "ML_PREDICTIVE_GUIDANCE"
        if not self.supporting_wells and self.evidence:
            wells = []
            for ev in self.evidence:
                wid = ev.well_id or ev.source_well_id
                if wid and wid not in wells:
                    wells.append(wid)
            self.supporting_wells = wells
        return self


class RecommendationRequest(BaseModel):
    """Input payload for generating grounded drilling mitigation recommendations."""
    active_well_id: Optional[str] = None
    current_depth_m: Optional[float] = None
    formation: Optional[str] = None
    basin: Optional[str] = None
    hazard_type: Optional[str] = "all"  # "loss_circulation", "kick", "stuck_pipe", "wellbore_instability", etc.
    hazard_probability: Optional[float] = None
    severity: Optional[str] = "moderate"
    current_telemetry: Optional[Dict[str, Any]] = None
    historical_risk: Optional[float] = None
    loss_probability: Optional[float] = None
    kick_probability: Optional[float] = None
    stuck_pipe_risk: Optional[float] = None
    anomaly_score: Optional[float] = None
    pressure_margin: Optional[float] = None
    top_k: int = 5
    include_llm_advisory: bool = False

    # Contract aliases
    well_id: Optional[str] = None
    depth_m: Optional[float] = None
    corridor_alerts: Optional[List[Any]] = None
    historical_events: Optional[List[Any]] = None
    similarity_results: Optional[List[Any]] = None
    ml_predictions: Optional[Dict[str, Any]] = None
    anomaly_scores: Optional[Dict[str, Any]] = None
    sop_rules: Optional[List[Any]] = None

    @model_validator(mode="after")
    def resolve_well_and_depth(self) -> "RecommendationRequest":
        if not self.active_well_id:
            self.active_well_id = self.well_id or "OIL-ASSAM-0012"
        if self.current_depth_m is None:
            self.current_depth_m = self.depth_m if self.depth_m is not None else 2850.0
        return self


# Ergonomic alias for Phase 9 specification
RecommendationContext = RecommendationRequest


class SafetyEscalation(BaseModel):
    """Safety escalation notice and operational limits."""
    escalation_level: Literal["NONE", "OPERATIONAL_ESCALATION", "CRITICAL_WELL_CONTROL"]
    title: str
    message: str
    action_required: str
    mandatory_stop_work: bool = False
    prohibited_autonomous_actions: List[str] = Field(
        default_factory=lambda: [
            "Autonomous pump rate manipulation",
            "Autonomous mud weight alteration",
            "Autonomous drawworks / hoisting movement",
            "Autonomous BOP closure or choke adjustment",
        ]
    )


class RecommendationResponse(BaseModel):
    """Grounded operational guidance with separate evidence classes."""
    active_well_id: str
    hazard_type: str
    current_depth_m: float
    formation: Optional[str] = None
    risk_context: Dict[str, Any]
    recommendations: List[RecommendationItem]
    historical_evidence: List[EvidenceReference]
    engineering_guidance: List[RecommendationItem]
    evidence_tier: Literal["HIGH", "MEDIUM", "LOW", "INSUFFICIENT"]
    warnings: List[str]
    citations: List[SourceCitation]
    safety_escalation: Optional[SafetyEscalation] = None
    llm_advisory: Optional[str] = None
    confidence: Optional[float] = None
    supporting_wells: List[str] = Field(default_factory=list)
    model_version: str = "recommendation-v1"
    is_demo: bool = True
