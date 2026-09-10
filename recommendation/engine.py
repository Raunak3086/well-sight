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
from .ranking import generate_confidence_basis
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

        # 4. Synthesize Tier 1: Historical DDR Recommendations
        historical_recommendations: List[RecommendationItem] = []
        for idx, ev in enumerate(historical_evidence):
            raw_action = ev.historical_action
            if not raw_action or (raw_action.lower().strip() in ["none", "n/a", ""]):
                raw_action = "unknown"

            rec_id = f"HIST-{req.hazard_type.upper()}-{idx+1:03d}"
            # Priority scaled by similarity score
            prio = "high" if ev.similarity_score >= 0.70 else ("medium" if ev.similarity_score >= 0.50 else "advisory")

            rationale = (
                f"Documented in offset well {ev.well_name} at {ev.depth_m or 'unknown'} m "
                f"in formation '{ev.formation or 'unspecified'}'. "
                f"Historical Outcome: {ev.historical_outcome}."
            )

            c_basis = generate_confidence_basis(
                supporting_wells=[ev.well_name],
                formation_similarity=ev.score_breakdown.formation_similarity if ev.score_breakdown else 0.5,
                formation_name=ev.formation or req.formation,
                historical_success=ev.score_breakdown.historical_success if ev.score_breakdown else None
            )

            item = RecommendationItem(
                recommendation_id=rec_id,
                id=rec_id,
                title=f"Historical DDR Mitigation: {ev.well_name} ({ev.depth_m or req.current_depth_m:.0f}m)",
                hazard_type=req.hazard_type,
                priority=prio,
                action=raw_action,
                recommendation=raw_action,
                rationale=rationale,
                evidence=[ev],
                confidence=ev.score_breakdown.evidence_confidence if ev.score_breakdown else 0.85,
                ranking_score=ev.similarity_score,
                risk_score=ev.similarity_score,
                score_breakdown=ev.score_breakdown,
                source_type="HISTORICAL_DDR",
                provenance="HISTORICAL_DDR_EVIDENCE",
                source=ev.source_document,
                source_reference=f"DDR Page {ev.source_page or 1}",
                confidence_basis=c_basis,
                applicable_depth_from_m=max(0.0, req.current_depth_m - 100.0),
                applicable_depth_to_m=req.current_depth_m + 100.0,
                relevant_depth_start_m=max(0.0, req.current_depth_m - 100.0),
                relevant_depth_end_m=req.current_depth_m + 100.0,
                formation=ev.formation or req.formation,
                supporting_wells=[ev.well_name] if ev.well_name else [],
                warnings=[
                    "Historical offset observation. Verify fluid compatibility and pressure window before replication."
                ]
            )
            historical_recommendations.append(item)

        # 5. Synthesize Tier 3: ML Predictive Guidance
        ml_guidance: List[RecommendationItem] = self._synthesize_ml_guidance(req, risk_ctx)

        # 6. Deduplication & Cross-Tier Supporting Evidence Linking
        # Group recommendations by hazard type to link multi-source corroboration
        combined_recommendations: List[RecommendationItem] = []
        for r in engineering_guidance:
            combined_recommendations.append(r)
        for h in historical_recommendations:
            combined_recommendations.append(h)
        for m in ml_guidance:
            combined_recommendations.append(m)

        # Attach cross-tier corroboration dictionary to each item
        for item in combined_recommendations:
            ht = item.hazard_type.lower()
            matching_hist = [h for h in historical_recommendations if h.hazard_type.lower() == ht]
            matching_sops = [s for s in engineering_guidance if s.hazard_type.lower() == ht]
            matching_ml = [m for m in ml_guidance if m.hazard_type.lower() == ht]

            item.supporting_evidence = {
                "historical_ddr_count": len(matching_hist),
                "engineering_sop_count": len(matching_sops),
                "ml_guidance_count": len(matching_ml),
                "has_multi_source_corroboration": bool(matching_hist and matching_sops)
            }

        # Deterministic Sorting:
        # Priority: critical (4000) > high (3000) > medium (2000) > advisory (1000)
        # Provenance: Historical DDR (+300) > Engineering SOP (+200) > ML Predictive (+100)
        # Ranking score: up to +100
        priority_weights = {"critical": 4000, "high": 3000, "medium": 2000, "advisory": 1000}
        provenance_weights = {
            "HISTORICAL_DDR_EVIDENCE": 300,
            "ENGINEERING_SOP": 200,
            "ML_PREDICTIVE_GUIDANCE": 100
        }

        combined_recommendations.sort(
            key=lambda x: (
                priority_weights.get(x.priority.lower(), 1000)
                + provenance_weights.get(x.provenance or "ENGINEERING_SOP", 100)
                + int((x.ranking_score or 0.0) * 100)
            ),
            reverse=True
        )

        # 7. Collect unique citations
        seen_docs = set()
        citations: List[SourceCitation] = []
        for ev in historical_evidence:
            doc_key = f"{ev.citation.document_name}-{ev.citation.page_number}"
            if doc_key not in seen_docs:
                seen_docs.add(doc_key)
                citations.append(ev.citation)

        # 8. Collect all supporting wells
        supporting_wells: List[str] = []
        for ev in historical_evidence:
            wid = ev.well_name or ev.well_id
            if wid and wid not in supporting_wells:
                supporting_wells.append(wid)

        # 9. Optional Grounded LLM Advisory
        llm_advisory_text = None
        if req.include_llm_advisory:
            llm_advisory_text = self._generate_grounded_advisory(
                req=req,
                risk_ctx=risk_ctx,
                evidence=historical_evidence,
                guidance=engineering_guidance,
                evidence_tier=evidence_tier
            )

        top_confidence = combined_recommendations[0].confidence if combined_recommendations else 0.85

        return RecommendationResponse(
            active_well_id=req.active_well_id,
            hazard_type=req.hazard_type,
            current_depth_m=req.current_depth_m,
            formation=req.formation,
            risk_context=risk_ctx,
            recommendations=combined_recommendations[:req.top_k + len(engineering_guidance) + len(ml_guidance)],
            historical_evidence=historical_evidence,
            engineering_guidance=engineering_guidance,
            evidence_tier=evidence_tier,
            warnings=warnings,
            citations=citations,
            safety_escalation=safety_notice,
            llm_advisory=llm_advisory_text,
            confidence=round(float(top_confidence), 2),
            supporting_wells=supporting_wells,
            model_version="recommendation-v1",
            is_demo=True
        )

    def _synthesize_ml_guidance(
        self,
        req: RecommendationRequest,
        risk_ctx: Dict[str, Any]
    ) -> List[RecommendationItem]:
        """Synthesizes Tier 3 ML predictive guidance from existing Phase 5/6 models."""
        ml_items: List[RecommendationItem] = []
        ht = (req.hazard_type or "all").lower()
        check_all = ht in ["all", "any", "multiple", ""]

        # 1. Kick Probability Evaluation
        kick_prob = req.kick_probability or risk_ctx.get("kick_probability")
        if kick_prob is None and req.current_telemetry:
            try:
                from ml.kick import get_kick_detector
                k_res = get_kick_detector().predict(req.current_telemetry)
                kick_prob = k_res.kick_probability
            except Exception:
                pass

        if (check_all or "kick" in ht) and kick_prob is not None and kick_prob >= 0.40:
            prio = "critical" if kick_prob >= 0.70 else "high"
            ml_items.append(
                RecommendationItem(
                    recommendation_id="ML-KICK-001",
                    rule_id="ML-KICK-001",
                    title="Elevated Influx Risk Detected — Verify Flow Line and Stage Choke Manifold",
                    hazard_type="kick",
                    priority=prio,
                    action="Verify flow line return delta and pit volume alarms; stage remote choke controls for well shut-in.",
                    recommendation="Verify flow line return delta and pit volume alarms; stage remote choke controls for well shut-in.",
                    rationale=(
                        f"Kick detection model indicates elevated influx risk ({kick_prob:.1%}) "
                        "based on multivariate telemetry indicators (pit gain / flow out deviation)."
                    ),
                    confidence=round(float(kick_prob), 2),
                    ranking_score=round(float(kick_prob), 2),
                    risk_score=round(float(kick_prob), 2),
                    source_type="ML_MODEL",
                    provenance="ML_PREDICTIVE_GUIDANCE",
                    source="Drilling Kick Detection Model",
                    source_reference="Phase 5 ML Kick Classifier",
                    confidence_basis=[f"ML Kick Classifier prediction: {kick_prob:.1%}"],
                    applicable_depth_from_m=req.current_depth_m,
                    applicable_depth_to_m=req.current_depth_m + 50.0,
                    formation=req.formation,
                    warnings=["Decision support advisory only. Verify surface sensor calibration before shut-in."]
                )
            )

        # 2. Lost Circulation Evaluation
        loss_prob = req.loss_probability or risk_ctx.get("loss_probability")
        if loss_prob is None and req.current_telemetry:
            try:
                from ml.lost_circulation import get_loss_classifier
                l_res = get_loss_classifier().predict(req.current_telemetry)
                loss_prob = l_res.loss_probability
            except Exception:
                pass

        if (check_all or "loss" in ht) and loss_prob is not None and loss_prob >= 0.40:
            ml_items.append(
                RecommendationItem(
                    recommendation_id="ML-LOSS-001",
                    rule_id="ML-LOSS-001",
                    title="Elevated Loss Risk Ahead — Monitor Active Pit Volume and Stage LCM Inventory",
                    hazard_type="loss_circulation",
                    priority="high",
                    action="Increase pit volume telemetry sampling rate and verify LCM pill additives in active pit staging.",
                    recommendation="Increase pit volume telemetry sampling rate and verify LCM pill additives in active pit staging.",
                    rationale=(
                        f"Lost circulation classifier indicates elevated formation fluid loss probability ({loss_prob:.1%}) "
                        "in current lithological zone."
                    ),
                    confidence=round(float(loss_prob), 2),
                    ranking_score=round(float(loss_prob), 2),
                    risk_score=round(float(loss_prob), 2),
                    source_type="ML_MODEL",
                    provenance="ML_PREDICTIVE_GUIDANCE",
                    source="Lost Circulation Classifier",
                    source_reference="Phase 5 ML Lost Circulation Model",
                    confidence_basis=[f"ML Loss Classifier probability: {loss_prob:.1%}"],
                    applicable_depth_from_m=req.current_depth_m,
                    applicable_depth_to_m=req.current_depth_m + 100.0,
                    formation=req.formation,
                    warnings=["Monitor active pit level and flow-out continuously."]
                )
            )

        # 3. Stuck Pipe Evaluation
        stuck_risk = req.stuck_pipe_risk or risk_ctx.get("stuck_pipe_risk")
        if stuck_risk is None and req.current_telemetry:
            try:
                from ml.stuck_pipe import get_stuck_pipe_engine
                s_res = get_stuck_pipe_engine().evaluate(req.current_telemetry)
                stuck_risk = s_res.overall_risk
            except Exception:
                pass

        if (check_all or "stuck" in ht) and stuck_risk is not None and stuck_risk >= 0.40:
            ml_items.append(
                RecommendationItem(
                    recommendation_id="ML-STUCK-001",
                    rule_id="ML-STUCK-001",
                    title="Elevated Stuck Pipe Risk — Monitor Hook Load Overpull & Minimize Static Time",
                    hazard_type="stuck_pipe",
                    priority="high",
                    action="Keep drillstring rotating and circulating; do not leave pipe stationary during connection.",
                    recommendation="Keep drillstring rotating and circulating; do not leave pipe stationary during connection.",
                    rationale=(
                        f"Stuck pipe risk index ({stuck_risk:.1%}) exceeds warning threshold based on torque and drag signatures."
                    ),
                    confidence=round(float(stuck_risk), 2),
                    ranking_score=round(float(stuck_risk), 2),
                    risk_score=round(float(stuck_risk), 2),
                    source_type="ML_MODEL",
                    provenance="ML_PREDICTIVE_GUIDANCE",
                    source="Stuck Pipe Risk Engine",
                    source_reference="Phase 5 Stuck Pipe Risk Engine",
                    confidence_basis=[f"Stuck Pipe Risk Model score: {stuck_risk:.1%}"],
                    applicable_depth_from_m=req.current_depth_m,
                    applicable_depth_to_m=req.current_depth_m + 50.0,
                    formation=req.formation,
                    warnings=["Maintain string rotation and circulation while reciprocating."]
                )
            )

        # 4. Anomaly Score Evaluation
        anom_score = req.anomaly_score or risk_ctx.get("anomaly_score")
        if anom_score is not None and anom_score >= 0.50:
            ml_items.append(
                RecommendationItem(
                    recommendation_id="ML-ANOMALY-001",
                    rule_id="ML-ANOMALY-001",
                    title="Multi-Sensor Telemetry Anomaly Detected — Cross-Verify Surface Rig Sensors",
                    hazard_type="telemetry_anomaly",
                    priority="medium",
                    action="Perform sensor calibration cross-check on standpipe pressure and pit volume sensors.",
                    recommendation="Perform sensor calibration cross-check on standpipe pressure and pit volume sensors.",
                    rationale=(
                        f"Isolation Forest anomaly score ({anom_score:.2f}) indicates abnormal multivariate sensor correlation."
                    ),
                    confidence=round(float(anom_score), 2),
                    ranking_score=round(float(anom_score), 2),
                    risk_score=round(float(anom_score), 2),
                    source_type="ML_MODEL",
                    provenance="ML_PREDICTIVE_GUIDANCE",
                    source="Isolation Forest Anomaly Detector",
                    source_reference="Phase 5 Drilling Anomaly Detector",
                    confidence_basis=[f"Isolation Forest Anomaly score: {anom_score:.2f}"],
                    applicable_depth_from_m=req.current_depth_m,
                    applicable_depth_to_m=req.current_depth_m + 50.0,
                    formation=req.formation,
                    warnings=["Cross-verify surface sensor readings against backup MWD channels."]
                )
            )

        return ml_items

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
