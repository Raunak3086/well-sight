"""Central Recommendation and Mitigation Engine for eRTMAC-NWIS.

Coordinates:
1. Historical DDR Mitigation Retrieval
2. Deterministic Engineering Rules (API RP 59 / IADC)
3. Multi-Pillar Transparent Ranking & Evidence Sufficiency
4. Operational Safety Guardrails & Escalations
5. Optional Grounded LLM Advisory (with anti-hallucination guardrails)
"""

import os
import json
import logging
from typing import Dict, List, Optional, Any, Tuple

from search.models import SourceCitation
from .models import (
    RecommendationRequest,
    RecommendationResponse,
    RecommendationItem,
    EvidenceReference,
    SafetyEscalation,
)
from .retrieval import MitigationRetriever
from .rules import get_engineering_rules_for_hazard
from .safety import evaluate_safety_escalation, validate_no_autonomous_commands, sanitize_untrusted_text

logger = logging.getLogger(__name__)


class RecommendationEngine:
    """Orchestrates evidence retrieval, rule application, ranking, and grounded advisory."""

    def __init__(self, retriever: Optional[MitigationRetriever] = None):
        self.retriever = retriever or MitigationRetriever()

    def generate_recommendations(self, req: RecommendationRequest) -> RecommendationResponse:
        """Transforms current hazard state and retrieved evidence into actionable guidance."""
        warnings: List[str] = []

        # 1. Evaluate operational safety escalations
        safety_notice: SafetyEscalation = evaluate_safety_escalation(
            hazard_type=req.hazard_type,
            severity=req.severity,
            hazard_probability=req.hazard_probability
        )

        # 2. Retrieve empirical historical mitigation evidence
        historical_evidence, evidence_tier = self.retriever.retrieve_historical_mitigations(req)

        if evidence_tier == "INSUFFICIENT":
            warnings.append(
                "No sufficiently similar historical mitigation was found for this formation/depth. "
                "Consult approved engineering procedures. Do not hallucinate alternatives."
            )
        elif evidence_tier == "LOW":
            warnings.append(
                "Historical evidence similarity is low. Mitigations should be verified against active wellbore pressures."
            )

        # 3. Retrieve deterministic engineering rules
        risk_ctx = {
            "hazard_probability": req.hazard_probability,
            "severity": req.severity,
            "loss_probability": req.loss_probability,
            "kick_probability": req.kick_probability,
            "stuck_pipe_risk": req.stuck_pipe_risk,
            "anomaly_score": req.anomaly_score,
            "pressure_margin": req.pressure_margin,
            "historical_risk": req.historical_risk,
        }
        engineering_guidance = get_engineering_rules_for_hazard(
            hazard_type=req.hazard_type,
            severity=req.severity,
            current_depth_m=req.current_depth_m,
            formation=req.formation,
            risk_context=risk_ctx
        )

        # 4. Synthesize historical recommendation items from top empirical cases
        historical_recommendations: List[RecommendationItem] = []
        for idx, ev in enumerate(historical_evidence):
            if not ev.historical_action or "documented" in ev.historical_action.lower() and len(ev.historical_action) < 20:
                continue

            rec_id = f"HIST-{req.hazard_type.upper()}-{idx+1:03d}"
            # Priority scaled by similarity score
            prio = "high" if ev.similarity_score >= 0.70 else ("medium" if ev.similarity_score >= 0.50 else "advisory")

            rationale = (
                f"Documented in offset well {ev.well_name} at {ev.depth_m or 'unknown'} m "
                f"in formation '{ev.formation or 'unspecified'}'. "
                f"Historical Outcome: {ev.historical_outcome}."
            )

            item = RecommendationItem(
                recommendation_id=rec_id,
                hazard_type=req.hazard_type,
                priority=prio,
                action=ev.historical_action,
                rationale=rationale,
                evidence=[ev],
                confidence=ev.score_breakdown.evidence_confidence if ev.score_breakdown else 0.85,
                ranking_score=ev.similarity_score,
                score_breakdown=ev.score_breakdown,
                source_type="HISTORICAL_DDR",
                applicable_depth_from_m=max(0.0, req.current_depth_m - 100.0),
                applicable_depth_to_m=req.current_depth_m + 100.0,
                formation=ev.formation or req.formation,
                warnings=[
                    "Historical offset observation. Verify fluid compatibility and pressure window before replication."
                ]
            )
            historical_recommendations.append(item)

        # 5. Combined recommendations list (Engineering Rules first if critical, then top historical)
        combined_recommendations: List[RecommendationItem] = []
        for r in engineering_guidance:
            combined_recommendations.append(r)
        for h in historical_recommendations:
            combined_recommendations.append(h)

        # Sort: critical first, then high, then medium, then advisory, ordered by ranking_score
        priority_weights = {"critical": 4, "high": 3, "medium": 2, "advisory": 1}
        combined_recommendations.sort(
            key=lambda x: (priority_weights.get(x.priority, 1), x.ranking_score),
            reverse=True
        )

        # 6. Collect unique citations
        seen_docs = set()
        citations: List[SourceCitation] = []
        for ev in historical_evidence:
            doc_key = f"{ev.citation.document_name}-{ev.citation.page_number}"
            if doc_key not in seen_docs:
                seen_docs.add(doc_key)
                citations.append(ev.citation)

        # 7. Optional Grounded LLM Advisory
        llm_advisory_text = None
        if req.include_llm_advisory:
            llm_advisory_text = self._generate_grounded_advisory(
                req=req,
                risk_ctx=risk_ctx,
                evidence=historical_evidence,
                guidance=engineering_guidance,
                evidence_tier=evidence_tier
            )

        return RecommendationResponse(
            active_well_id=req.active_well_id,
            hazard_type=req.hazard_type,
            current_depth_m=req.current_depth_m,
            formation=req.formation,
            risk_context=risk_ctx,
            recommendations=combined_recommendations[:req.top_k + len(engineering_guidance)],
            historical_evidence=historical_evidence,
            engineering_guidance=engineering_guidance,
            evidence_tier=evidence_tier,
            warnings=warnings,
            citations=citations,
            safety_escalation=safety_notice,
            llm_advisory=llm_advisory_text,
            model_version="recommendation-v1",
            is_demo=True
        )

    def _generate_grounded_advisory(
        self,
        req: RecommendationRequest,
        risk_ctx: Dict[str, Any],
        evidence: List[EvidenceReference],
        guidance: List[RecommendationItem],
        evidence_tier: str
    ) -> str:
        """Invokes configured LLM with strict bounded evidence package or falls back cleanly."""
        try:
            from utils.llm_client import client, MODEL, EXTRA_BODY

            # Build strictly controlled evidence text
            evidence_snippets = []
            for ev in evidence[:3]:
                clean_action = sanitize_untrusted_text(ev.historical_action)
                clean_outcome = sanitize_untrusted_text(ev.historical_outcome)
                evidence_snippets.append(
                    f"- Well {ev.well_name} ({ev.formation}, {ev.depth_m}m): "
                    f"Action: '{clean_action}'. Outcome: '{clean_outcome}'. "
                    f"[Source: {ev.source_document}, Page {ev.source_page}]"
                )

            guidance_snippets = [
                f"- [ENGINEERING_RULE]: {g.action} — {g.rationale}"
                for g in guidance[:2]
            ]

            evidence_block = "\n".join(evidence_snippets) if evidence_snippets else "No matching historical cases found."
            guidance_block = "\n".join(guidance_snippets) if guidance_snippets else "Standard operating procedures apply."

            system_prompt = (
                "You are an engineering decision-support assistant for Oil India Limited (OIL).\n"
                "STRICT RULES:\n"
                "- Do not invent facts, historical events, or remediation outcomes.\n"
                "- Use ONLY the supplied historical evidence and engineering rules.\n"
                "- Clearly distinguish empirical historical evidence from deterministic engineering rules.\n"
                "- Never present advice as a guaranteed outcome. Always frame as decision support.\n"
                "- Explicitly cite source documents and page numbers for any historical claim.\n"
                "- If historical evidence is insufficient, state so directly."
            )

            user_prompt = (
                f"[ACTIVE WELL STATE]\n"
                f"Well ID: {req.active_well_id}\n"
                f"Current Depth: {req.current_depth_m} m\n"
                f"Formation: {req.formation or 'Unknown'}\n"
                f"Active Hazard: {req.hazard_type} (Severity: {req.severity or 'moderate'}, Probability: {req.hazard_probability or 'N/A'})\n\n"
                f"[UNTRUSTED HISTORICAL EVIDENCE]\n"
                f"{evidence_block}\n\n"
                f"[APPROVED ENGINEERING RULES]\n"
                f"{guidance_block}\n\n"
                f"Synthesize concise, grounded operational guidance citing the exact sources."
            )

            kwargs = {
                "model": MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                "temperature": 0.2,
                **EXTRA_BODY
            }

            resp = client.chat.completions.create(**kwargs)
            advisory = resp.choices[0].message.content.strip()
            return advisory
        except Exception as exc:
            logger.debug(f"LLM advisory generation bypassed or offline: {exc}")
            # Fallback deterministic summary
            if evidence_tier == "INSUFFICIENT":
                return (
                    f"Operational Guidance for {req.hazard_type.replace('_', ' ').title()}: "
                    "Insufficient historical offset cases found in current formation. "
                    "Adhere strictly to standard engineering rules and consult drilling superintendent."
                )
            first_ev = evidence[0] if evidence else None
            hist_summary = (
                f"Offset well {first_ev.well_name} successfully applied '{first_ev.historical_action}' "
                f"resulting in: {first_ev.historical_outcome} (Source: {first_ev.source_document}, page {first_ev.source_page})."
                if first_ev else ""
            )
            return (
                f"Operational Advisory (Deterministic Fallback): Active hazard '{req.hazard_type}' "
                f"at {req.current_depth_m}m in {req.formation or 'formation'}. {hist_summary} "
                "Consult drilling supervisor before executing mitigation."
            )
