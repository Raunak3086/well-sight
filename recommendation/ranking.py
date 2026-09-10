"""Ranking and Evidence Sufficiency Engine for Drilling Mitigation Recommendations.

Implements a transparent, multi-pillar ranking formula:
  recommendation_score =
      0.25 * formation_similarity
    + 0.20 * depth_similarity
    + 0.15 * well_similarity
    + 0.15 * hazard_similarity
    + 0.15 * historical_success
    + 0.10 * evidence_confidence

All component scores are preserved and exposed to the drilling engineer for auditability.
Scores are normalized to [0.0, 1.0] and represent relevance/similarity, NOT a guaranteed probability.
"""

import math
import logging
from typing import Dict, List, Optional, Any, Tuple

from .models import ScoreBreakdown, EvidenceReference

logger = logging.getLogger(__name__)

# Weight definitions justified by drilling mechanics
WEIGHTS = {
    "formation": 0.25,  # Lithological & pore pressure regime match
    "depth": 0.20,      # Geostatic stress and hydrostatic proximity
    "well": 0.15,       # Structural block & field spatial proximity
    "hazard": 0.15,     # Exact hazard subtype and severity match
    "success": 0.15,    # Documented resolution / outcome verification
    "confidence": 0.10, # Document extraction & provenance confidence
}

# Known stratigraphic formations in Upper Assam / Shelf basin
ASSAM_FORMATIONS = {
    "tipam", "tipam sandstone", "barail", "barail shale", "barail coal-shale",
    "girujan", "girujan clay", "kopili", "kopili shale", "sylhet", "sylhet limestone",
    "bokabil", "surma", "renji", "disang"
}

# Positive resolution outcome indicators
SUCCESS_KEYWORDS = [
    "reduced", "cured", "restored", "circulated out safely", "freed",
    "successful", "held", "stable", "remedied", "controlled", "regained",
    "sealed", "killed", "resumed drilling", "pill spotted successfully"
]

FAILURE_KEYWORDS = [
    "persisted", "failed", "stuck permanently", "side-track", "sidetracked",
    "abandoned", "broke down", "lost returns completely", "unsuccessful",
    "leaked off below"
]

PARTIAL_KEYWORDS = [
    "partial", "slowed", "monitored", "hesitation", "reduced to", "seepage continued"
]


def calculate_formation_similarity(target_formation: Optional[str], candidate_formation: Optional[str]) -> float:
    """Evaluates stratigraphic similarity between active well and historical event."""
    if not target_formation:
        return 0.5  # Neutral if target formation unknown
    if not candidate_formation:
        return 0.2

    t_clean = target_formation.strip().lower()
    c_clean = candidate_formation.strip().lower()

    if t_clean == c_clean:
        return 1.0
    if t_clean in c_clean or c_clean in t_clean:
        return 0.85

    # Check shared basin context
    if t_clean in ASSAM_FORMATIONS and c_clean in ASSAM_FORMATIONS:
        return 0.45

    return 0.10


def calculate_depth_similarity(target_depth: float, candidate_depth: Optional[float]) -> float:
    """Calculates continuous depth proximity using exponential decay (half-life ~277m)."""
    if candidate_depth is None or candidate_depth <= 0:
        return 0.30
    delta = abs(target_depth - candidate_depth)
    # exp(-delta / 400.0) -> at 0m delta: 1.0; at 100m: 0.78; at 300m: 0.47; at 600m: 0.22
    sim = math.exp(-delta / 400.0)
    return round(float(sim), 4)


def calculate_well_similarity(target_well_id: str, candidate_well_id: str) -> float:
    """Evaluates spatial / well proximity based on well identity and field prefixes."""
    t_clean = target_well_id.strip().upper()
    c_clean = candidate_well_id.strip().upper()

    if t_clean == c_clean:
        return 0.90  # Historical event on the active well itself

    # Check prefix / field matching (e.g. "OIL-ASSAM" or "WL-")
    t_prefix = t_clean.split("-")[0] if "-" in t_clean else t_clean[:3]
    c_prefix = c_clean.split("-")[0] if "-" in c_clean else c_clean[:3]

    if t_prefix and t_prefix == c_prefix:
        return 0.80
    return 0.50


def calculate_hazard_similarity(target_hazard: str, candidate_hazard: str, target_severity: Optional[str] = None, candidate_severity: Optional[str] = None) -> float:
    """Calculates hazard type and severity alignment."""
    th = target_hazard.strip().lower()
    ch = candidate_hazard.strip().lower()

    base = 0.10
    if th == ch:
        base = 0.80
    elif (th in ["loss_circulation", "lost_circulation"] and ch in ["loss_circulation", "lost_circulation"]) or \
         (th in ["kick", "gas_influx"] and ch in ["kick", "gas_influx"]) or \
         (th in ["stuck_pipe", "tight_hole"] and ch in ["stuck_pipe", "tight_hole"]):
        base = 0.75
    elif (th in ["stuck_pipe", "high_torque", "wellbore_instability"] and ch in ["stuck_pipe", "high_torque", "wellbore_instability"]):
        base = 0.45

    # Severity bonus
    if target_severity and candidate_severity:
        ts = target_severity.strip().lower()
        cs = candidate_severity.strip().lower()
        if ts == cs:
            base = min(1.0, base + 0.20)
        elif (ts in ["severe", "total"] and cs in ["severe", "total"]) or (ts in ["low", "minor"] and cs in ["low", "minor"]):
            base = min(1.0, base + 0.10)

    return round(base, 4)


def evaluate_historical_success(action_text: str, outcome_text: str) -> float:
    """Analyzes documented remedial outcome text for operational resolution evidence."""
    combined = f" {action_text} {outcome_text} ".lower()

    for kw in FAILURE_KEYWORDS:
        if kw in combined:
            return 0.20
    for kw in SUCCESS_KEYWORDS:
        if f"un{kw}" in combined:
            continue
        if kw in combined:
            return 0.95
    for kw in PARTIAL_KEYWORDS:
        if kw in combined:
            return 0.65

    # Default neutral if not explicitly detailed
    return 0.50


def compute_recommendation_score(
    target_well_id: str,
    target_depth_m: float,
    target_formation: Optional[str],
    target_hazard: str,
    target_severity: Optional[str],
    candidate: Dict[str, Any]
) -> ScoreBreakdown:
    """Computes all 6 component scores and normalizes to composite [0.0, 1.0]."""
    f_sim = calculate_formation_similarity(target_formation, candidate.get("formation"))
    d_sim = calculate_depth_similarity(target_depth_m, candidate.get("depth_m"))
    w_sim = calculate_well_similarity(target_well_id, candidate.get("well_id", ""))
    h_sim = calculate_hazard_similarity(
        target_hazard,
        candidate.get("event_type", ""),
        target_severity,
        candidate.get("severity")
    )
    action_text = candidate.get("remedial_action") or ""
    outcome_text = candidate.get("historical_outcome") or candidate.get("lessons_learned") or ""
    s_sim = evaluate_historical_success(action_text, outcome_text)
    c_sim = max(0.1, min(1.0, float(candidate.get("confidence", 0.85))))

    comp = (
        WEIGHTS["formation"] * f_sim
      + WEIGHTS["depth"] * d_sim
      + WEIGHTS["well"] * w_sim
      + WEIGHTS["hazard"] * h_sim
      + WEIGHTS["success"] * s_sim
      + WEIGHTS["confidence"] * c_sim
    )
    comp = max(0.0, min(1.0, round(comp, 4)))

    return ScoreBreakdown(
        formation_similarity=round(f_sim, 4),
        depth_similarity=round(d_sim, 4),
        well_similarity=round(w_sim, 4),
        hazard_similarity=round(h_sim, 4),
        historical_success=round(s_sim, 4),
        evidence_confidence=round(c_sim, 4),
        composite_score=comp
    )


def determine_evidence_tier(scores: List[float]) -> str:
    """Categorizes overall evidence sufficiency based on candidate score distribution."""
    if not scores:
        return "INSUFFICIENT"

    top_score = max(scores)
    high_count = sum(1 for s in scores if s >= 0.70)
    med_count = sum(1 for s in scores if s >= 0.50)

    if high_count >= 2 or (high_count >= 1 and top_score >= 0.80):
        return "HIGH"
    elif med_count >= 1 or top_score >= 0.50:
        return "MEDIUM"
    elif top_score >= 0.30:
        return "LOW"
    else:
        return "INSUFFICIENT"


def generate_confidence_basis(
    supporting_wells: Optional[List[str]] = None,
    formation_similarity: float = 0.5,
    formation_name: Optional[str] = None,
    corridor_score: Optional[float] = None,
    ml_confidence: Optional[float] = None,
    historical_success: Optional[float] = None,
) -> List[str]:
    """Generates an explainable engineering basis for recommendation confidence."""
    basis: List[str] = []
    if supporting_wells:
        w_count = len(supporting_wells)
        wells_str = ", ".join(supporting_wells[:3])
        if w_count > 3:
            wells_str += f" +{w_count - 3} more"
        basis.append(f"{w_count} corroborating offset well(s) ({wells_str})")
    if formation_similarity >= 0.85:
        basis.append(f"Direct formation match ({formation_name or 'target formation'})")
    elif formation_similarity >= 0.40:
        basis.append(f"Geologically equivalent formation match ({formation_name or 'regional basin'})")
    if corridor_score is not None and corridor_score > 0.4:
        basis.append(f"Active ahead-of-bit corridor risk score ({corridor_score:.2f})")
    if ml_confidence is not None and ml_confidence > 0.5:
        basis.append(f"ML predictive model corroboration ({ml_confidence:.1%})")
    if historical_success is not None and historical_success >= 0.80:
        basis.append("Documented operational success in offset historical record")
    if not basis:
        basis.append("Deterministic engineering procedural standard")
    return basis
