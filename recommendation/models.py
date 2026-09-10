"""Pydantic data models for grounded recommendation and mitigation engine."""

from typing import Dict, List, Optional, Any, Literal
from pydantic import BaseModel, Field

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


class RecommendationRequest(BaseModel):
    """Input payload for generating grounded drilling mitigation recommendations."""
    active_well_id: str
    current_depth_m: float
    formation: Optional[str] = None
    hazard_type: str  # "loss_circulation", "kick", "stuck_pipe", "wellbore_instability", "cement_failure", etc.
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
    model_version: str = "recommendation-v1"
    is_demo: bool = True
