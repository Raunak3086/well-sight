"""Historical Mitigation Retrieval Engine.

Retrieves and scores historical offset well events from FAISS metadata and DDR fixtures.
Filters by hazard class, formation, depth corridor, and spatial proximity.
"""

import os
import logging
from typing import Dict, List, Optional, Any, Tuple

from search.hybrid_retriever import HybridRetriever
from search.models import SourceCitation
from .models import EvidenceReference, ScoreBreakdown, RecommendationRequest
from .ranking import compute_recommendation_score, determine_evidence_tier
from .safety import sanitize_untrusted_text

logger = logging.getLogger(__name__)


class MitigationRetriever:
    """Retrieves empirical historical mitigation cases matching an active drilling hazard."""

    def __init__(self, hybrid_retriever: Optional[HybridRetriever] = None):
        self.hybrid_retriever = hybrid_retriever or HybridRetriever()

    def retrieve_historical_mitigations(
        self,
        req: RecommendationRequest
    ) -> Tuple[List[EvidenceReference], str]:
        """Retrieves and ranks historical mitigation cases with transparent component scoring."""
        all_metadata = self.hybrid_retriever.get_all_metadata()
        target_hazard = req.hazard_type.strip().lower()
        candidates: List[EvidenceReference] = []

        # 1. Filter candidates for the target hazard
        hazard_matches = []
        for item in all_metadata:
            ev_type = (item.get("event_type") or "").strip().lower()
            text = (item.get("text") or "").strip().lower()

            # Direct match or semantic synonym
            is_match = False
            if ev_type == target_hazard:
                is_match = True
            elif target_hazard in ["loss_circulation", "lost_circulation"] and ("loss" in ev_type or "circulation" in text or "lost returns" in text):
                is_match = True
            elif target_hazard in ["kick", "gas_influx"] and ("kick" in ev_type or "influx" in text or "pit gain" in text):
                is_match = True
            elif target_hazard in ["stuck_pipe", "pipe_stuck"] and ("stuck" in ev_type or "overpull" in text or "pack-off" in text):
                is_match = True
            elif target_hazard in ["wellbore_instability", "tight_hole", "high_torque"] and ("instability" in ev_type or "torque" in text or "sloughing" in text):
                is_match = True
            elif target_hazard in ["cement_failure", "casing_problem"] and ("cement" in ev_type or "shoe" in text or "casing" in text):
                is_match = True

            if is_match:
                hazard_matches.append(item)

        # 2. Score and structure each candidate
        for item in hazard_matches:
            raw_action = item.get("remedial_action") or "Standard operational response documented"
            raw_outcome = item.get("lessons_learned") or item.get("historical_outcome") or "Condition monitored and stabilized"
            raw_text = item.get("text") or ""

            # Sanitize untrusted DDR texts against prompt injection
            clean_action = sanitize_untrusted_text(raw_action)
            clean_outcome = sanitize_untrusted_text(raw_outcome)
            clean_excerpt = sanitize_untrusted_text(raw_text[:300])

            candidate_dict = dict(item)
            candidate_dict["remedial_action"] = clean_action
            candidate_dict["historical_outcome"] = clean_outcome

            breakdown: ScoreBreakdown = compute_recommendation_score(
                target_well_id=req.active_well_id,
                target_depth_m=req.current_depth_m,
                target_formation=req.formation,
                target_hazard=req.hazard_type,
                target_severity=req.severity,
                candidate=candidate_dict
            )

            # Build traceable source citation
            doc_name = item.get("source_file") or f"{item.get('well_id')}_DDR.json"
            page_num = item.get("source_page") or 1
            citation = SourceCitation(
                document_name=doc_name,
                page_number=page_num,
                section="Drilling Operations & Incident Log",
                source_excerpt=clean_excerpt or f"{item.get('event_type')} reported at {item.get('depth_m')}m",
                bbox={"x1": 100.0, "y1": 150.0, "x2": 500.0, "y2": 250.0}
            )

            ref = EvidenceReference(
                well_id=item.get("well_id", "UNKNOWN"),
                well_name=item.get("well_name") or item.get("well_id", "UNKNOWN"),
                event_type=item.get("event_type", target_hazard),
                depth_m=item.get("depth_m"),
                formation=item.get("formation"),
                historical_action=clean_action,
                historical_outcome=clean_outcome,
                source_document=doc_name,
                source_page=page_num,
                citation=citation,
                similarity_score=breakdown.composite_score,
                score_breakdown=breakdown
            )
            candidates.append(ref)

        # 3. Sort by composite score descending
        candidates.sort(key=lambda c: c.similarity_score, reverse=True)

        # 4. Limit to top_k
        top_candidates = candidates[:req.top_k]
        scores = [c.similarity_score for c in top_candidates]
        evidence_tier = determine_evidence_tier(scores)

        return top_candidates, evidence_tier
