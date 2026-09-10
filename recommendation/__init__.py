"""Recommendation & Mitigation Engine package for eRTMAC-NWIS."""

from .models import (
    RecommendationRequest,
    RecommendationContext,
    RecommendationResponse,
    RecommendationItem,
    EvidenceReference,
    ScoreBreakdown,
    SafetyEscalation,
)
from .engine import RecommendationEngine
from .ranking import compute_recommendation_score, determine_evidence_tier, generate_confidence_basis
from .rules import get_engineering_rules_for_hazard
from .safety import evaluate_safety_escalation, sanitize_untrusted_text, validate_no_autonomous_commands

_ENGINE_INSTANCE = None

def get_recommendation_engine() -> RecommendationEngine:
    """Singleton getter for the central recommendation engine."""
    global _ENGINE_INSTANCE
    if _ENGINE_INSTANCE is None:
        _ENGINE_INSTANCE = RecommendationEngine()
    return _ENGINE_INSTANCE

__all__ = [
    "RecommendationEngine",
    "RecommendationRequest",
    "RecommendationContext",
    "RecommendationResponse",
    "RecommendationItem",
    "EvidenceReference",
    "ScoreBreakdown",
    "SafetyEscalation",
    "get_recommendation_engine",
    "compute_recommendation_score",
    "determine_evidence_tier",
    "generate_confidence_basis",
    "get_engineering_rules_for_hazard",
    "evaluate_safety_escalation",
    "sanitize_untrusted_text",
    "validate_no_autonomous_commands",
]
