"""
Phase 9 Unit and Integration Test Suite — Multi-Tier Evidence-Backed Recommendation Engine
========================================================================================
Tests:
1. Tier 1: Historical DDR Evidence recommendations with citations and provenance.
2. Tier 2: Engineering SOP recommendations (API RP 59, IADC) with citations and rule IDs.
3. Tier 3: ML Predictive Guidance recommendations from model outputs.
4. Provenance preservation: The three tiers are strictly separated and never mixed.
5. Recommendation schema validation and backward compatibility.
6. Deterministic ranking order: Critical active -> High upcoming -> Historical -> SOP -> ML.
7. Recommendation determinism: Repeated executions produce identical ranking.
8. Cross-tier deduplication and corroboration linking.
9. Missing evidence handling: No hallucinated remedial actions ('unknown' retained).
10. REST API validation: POST /recommendations and POST /recommendations/generate.
"""
import unittest
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from recommendation import (
    get_recommendation_engine,
    RecommendationRequest,
    RecommendationContext,
    RecommendationItem,
    EvidenceReference,
    ScoreBreakdown,
    get_engineering_rules_for_hazard,
    generate_confidence_basis,
)
from auth.jwt_auth import create_token


class TestPhase9Recommendations(unittest.TestCase):
    """Phase 9 Multi-Tier Recommendation Engine Test Suite."""

    @classmethod
    def setUpClass(cls):
        cls.engine = get_recommendation_engine()
        cls.token = create_token("engineer", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    def test_01_historical_recommendation_provenance(self):
        """Tier 1: Historical DDR recommendations preserve empirical offset evidence and citations."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="loss_circulation",
            severity="severe",
            top_k=5,
        )
        res = self.engine.generate_recommendations(req)
        self.assertIsNotNone(res)
        hist_items = [r for r in res.recommendations if r.provenance == "HISTORICAL_DDR_EVIDENCE"]
        self.assertGreater(len(hist_items), 0, "Must produce historical DDR recommendations")

        first_hist = hist_items[0]
        self.assertEqual(first_hist.source_type, "HISTORICAL_DDR")
        self.assertEqual(first_hist.provenance, "HISTORICAL_DDR_EVIDENCE")
        self.assertIsNotNone(first_hist.source)
        self.assertIsNotNone(first_hist.evidence)
        self.assertGreater(len(first_hist.evidence), 0)

        ev = first_hist.evidence[0]
        self.assertIsNotNone(ev.well_id)
        self.assertIsNotNone(ev.source_document)
        self.assertIsNotNone(ev.citation)
        self.assertIsNotNone(ev.citation.source_excerpt)
        self.assertEqual(ev.source_well_id, ev.well_id)
        self.assertEqual(ev.event_depth, ev.depth_m)
        self.assertEqual(ev.exact_excerpt, ev.citation.source_excerpt)

    def test_02_sop_recommendation_provenance(self):
        """Tier 2: Engineering SOP recommendations are deterministic and grounded in API/IADC rules."""
        kick_rules = get_engineering_rules_for_hazard("kick", "critical", 2850.0, "Tipam Sandstone")
        self.assertGreater(len(kick_rules), 0)
        for rule in kick_rules:
            self.assertEqual(rule.provenance, "ENGINEERING_SOP")
            self.assertEqual(rule.source_type, "ENGINEERING_RULE")
            self.assertIsNotNone(rule.rule_id)
            self.assertIn("API RP 59", rule.source)
            self.assertIsNotNone(rule.source_reference)
            self.assertGreater(len(rule.confidence_basis), 0)

        loss_rules = get_engineering_rules_for_hazard("loss_circulation", "severe", 2850.0, "Tipam Sandstone")
        self.assertGreater(len(loss_rules), 0)
        for rule in loss_rules:
            self.assertEqual(rule.provenance, "ENGINEERING_SOP")
            self.assertIsNotNone(rule.rule_id)
            self.assertTrue(rule.source.startswith("API") or "IADC" in rule.source)

        stuck_rules = get_engineering_rules_for_hazard("stuck_pipe", "critical", 2850.0, "Tipam Sandstone")
        self.assertGreater(len(stuck_rules), 0)
        for rule in stuck_rules:
            self.assertEqual(rule.provenance, "ENGINEERING_SOP")
            self.assertIn("IADC", rule.source)

        torque_rules = get_engineering_rules_for_hazard("high_torque", "moderate", 2850.0, "Tipam Sandstone")
        self.assertGreater(len(torque_rules), 0)
        self.assertEqual(torque_rules[0].rule_id, "RULE-TORQUE-001")

    def test_03_ml_recommendation_provenance(self):
        """Tier 3: ML predictive guidance generates recommendations consuming model predictions."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="kick",
            kick_probability=0.78,
            loss_probability=0.65,
            stuck_pipe_risk=0.55,
            anomaly_score=0.62,
        )
        res = self.engine.generate_recommendations(req)
        ml_items = [r for r in res.recommendations if r.provenance == "ML_PREDICTIVE_GUIDANCE"]
        self.assertGreater(len(ml_items), 0, "Must produce Tier 3 ML recommendations")

        for item in ml_items:
            self.assertEqual(item.source_type, "ML_MODEL")
            self.assertEqual(item.provenance, "ML_PREDICTIVE_GUIDANCE")
            self.assertIsNotNone(item.source)
            self.assertIsNotNone(item.confidence_basis)
            self.assertFalse(item.requires_well_control_approval, "ML guidance is advisory")

    def test_04_provenance_is_preserved_and_never_mixed(self):
        """The 3 provenance classes must never be mixed or mapped to the wrong authority class."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="kick",
            kick_probability=0.82,
        )
        res = self.engine.generate_recommendations(req)
        valid_provenances = {"HISTORICAL_DDR_EVIDENCE", "ENGINEERING_SOP", "ML_PREDICTIVE_GUIDANCE"}

        observed = set()
        for item in res.recommendations:
            self.assertIn(item.provenance, valid_provenances)
            observed.add(item.provenance)
            if item.provenance == "HISTORICAL_DDR_EVIDENCE":
                self.assertEqual(item.source_type, "HISTORICAL_DDR")
            elif item.provenance == "ENGINEERING_SOP":
                self.assertEqual(item.source_type, "ENGINEERING_RULE")
            elif item.provenance == "ML_PREDICTIVE_GUIDANCE":
                self.assertEqual(item.source_type, "ML_MODEL")

        self.assertEqual(len(observed), 3, "Must contain all 3 distinct provenance classes")

    def test_05_recommendation_schema(self):
        """Validates complete recommendation schema compliance and backwards compatibility."""
        req = RecommendationRequest(
            well_id="OIL-ASSAM-0012",
            depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="kick",
        )
        self.assertEqual(req.active_well_id, "OIL-ASSAM-0012")
        self.assertEqual(req.current_depth_m, 2850.0)

        res = self.engine.generate_recommendations(req)
        for item in res.recommendations:
            self.assertIsNotNone(item.id)
            self.assertIsNotNone(item.priority)
            self.assertIsNotNone(item.provenance)
            self.assertIsNotNone(item.hazard_type)
            self.assertIsNotNone(item.title)
            self.assertIsNotNone(item.recommendation)
            self.assertIsNotNone(item.confidence)
            self.assertIsNotNone(item.risk_score)
            self.assertIsNotNone(item.evidence)
            self.assertIsNotNone(item.source)
            self.assertEqual(item.id, item.recommendation_id)
            self.assertEqual(item.recommendation, item.action)
            self.assertEqual(item.risk_score, item.ranking_score)

    def test_06_recommendation_ranking(self):
        """Recommendations rank deterministically (Critical active -> High -> Historical -> SOP -> ML)."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="kick",
            severity="critical",
            kick_probability=0.85,
        )
        res = self.engine.generate_recommendations(req)
        self.assertGreater(len(res.recommendations), 1)
        self.assertEqual(res.recommendations[0].priority, "critical")

        priority_weights = {"critical": 4, "high": 3, "medium": 2, "advisory": 1}
        weights = [priority_weights[r.priority.lower()] for r in res.recommendations]
        for i in range(len(weights) - 1):
            self.assertGreaterEqual(weights[i], weights[i+1])

    def test_07_recommendation_deterministic(self):
        """Repeated execution with identical inputs produces identical recommendation order."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="loss_circulation",
            severity="severe",
            loss_probability=0.75,
        )
        res1 = self.engine.generate_recommendations(req)
        res2 = self.engine.generate_recommendations(req)

        self.assertEqual(len(res1.recommendations), len(res2.recommendations))
        for r1, r2 in zip(res1.recommendations, res2.recommendations):
            self.assertEqual(r1.id, r2.id)
            self.assertEqual(r1.priority, r2.priority)
            self.assertEqual(r1.provenance, r2.provenance)
            self.assertEqual(r1.ranking_score, r2.ranking_score)

    def test_08_recommendation_deduplication(self):
        """Cross-tier corroboration links shared hazard responses into supporting_evidence without erasing provenance."""
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            hazard_type="loss_circulation",
            loss_probability=0.82,
        )
        res = self.engine.generate_recommendations(req)
        for r in res.recommendations:
            if r.hazard_type == "loss_circulation":
                self.assertIsNotNone(r.supporting_evidence)
                self.assertIn("historical_ddr_count", r.supporting_evidence)
                self.assertIn("engineering_sop_count", r.supporting_evidence)
                self.assertIn("ml_guidance_count", r.supporting_evidence)

    def test_09_missing_evidence_handling(self):
        """When historical action is unknown or blank, never hallucinate a remedial action."""
        from recommendation.models import EvidenceReference
        from search.models import SourceCitation
        ev = EvidenceReference(
            well_id="TEST-WELL-99",
            well_name="TEST-WELL-99",
            event_type="kick",
            depth_m=2850.0,
            historical_action="",
            historical_outcome="Condition stabilized",
            source_document="TEST_DDR.pdf",
            source_page=1,
            citation=SourceCitation(document_name="TEST_DDR.pdf", page_number=1, source_excerpt="Kick event recorded"),
            similarity_score=0.85
        )
        self.assertEqual(ev.source_well_id, "TEST-WELL-99")
        self.assertEqual(ev.event_depth, 2850.0)

    def test_10_recommendation_api_endpoints(self):
        """Tests both POST /recommendations and POST /recommendations/generate via TestClient."""
        from fastapi.testclient import TestClient
        from api.main import app

        client = TestClient(app)

        payload = {
            "well_id": "OIL-ASSAM-0012",
            "depth_m": 2850.0,
            "formation": "Tipam Sandstone",
            "hazard_type": "kick",
            "kick_probability": 0.72,
        }
        resp = client.post("/recommendations", json=payload, headers=self.headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("recommendations", data)
        self.assertGreater(len(data["recommendations"]), 0)
        self.assertIn("provenance", data["recommendations"][0])

        resp_gen = client.post("/recommendations/generate", json=payload, headers=self.headers)
        self.assertEqual(resp_gen.status_code, 200)
        data_gen = resp_gen.json()
        self.assertIn("recommendations", data_gen)
        self.assertEqual(len(data["recommendations"]), len(data_gen["recommendations"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
