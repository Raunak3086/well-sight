"""Unit and Integration Tests for Phase 4B:
Central Risk Engine & Ahead-of-Bit Depth Corridor Forecasting
"""

import os
import unittest
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token
from risk.central_risk_engine import (
    get_central_risk_engine,
    CentralRiskEngine,
    CentralRiskResult,
    DepthCorridorResult,
    normalize_risk_weights,
    DEFAULT_RISK_WEIGHTS,
)


class TestCentralRiskEngine(unittest.TestCase):
    def setUp(self):
        self.engine = get_central_risk_engine()

    def test_default_weights_normalization(self):
        weights = normalize_risk_weights(None)
        self.assertEqual(len(weights), 5)
        self.assertAlmostEqual(sum(weights.values()), 1.0, places=3)
        self.assertEqual(weights["stuck_pipe"], 0.25)
        self.assertEqual(weights["lost_circulation"], 0.25)
        self.assertEqual(weights["kick"], 0.20)
        self.assertEqual(weights["anomaly"], 0.15)
        self.assertEqual(weights["historical"], 0.15)

    def test_custom_weights_normalization(self):
        custom = {"stuck_pipe": 1.0, "lost_circulation": 1.0, "kick": 0.0, "anomaly": 0.0, "historical": 0.0}
        weights = normalize_risk_weights(custom)
        self.assertEqual(weights["stuck_pipe"], 0.5)
        self.assertEqual(weights["lost_circulation"], 0.5)
        self.assertEqual(weights["kick"], 0.0)

    def test_risk_evaluation_composite(self):
        # 0.25*0.8 + 0.25*0.8 + 0.20*0.5 + 0.15*0.4 + 0.15*0.2 = 0.2 + 0.2 + 0.1 + 0.06 + 0.03 = 0.59
        res = self.engine.evaluate(
            stuck_pipe_risk=0.80,
            loss_probability=0.80,
            kick_probability=0.50,
            anomaly_score=0.40,
            historical_risk=0.20,
        )
        self.assertAlmostEqual(res.overall_risk_score, 0.59, places=2)
        self.assertEqual(res.risk_level, "medium")
        self.assertEqual(res.components["stuck_pipe"], 0.80)
        self.assertEqual(res.components["lost_circulation"], 0.80)
        self.assertTrue(res.provenance["is_uncalibrated_composite"])

    def test_high_risk_classification(self):
        res = self.engine.evaluate(
            stuck_pipe_risk=0.90,
            loss_probability=0.85,
            kick_probability=0.75,
            anomaly_score=0.80,
            historical_risk=0.80,
        )
        self.assertGreaterEqual(res.overall_risk_score, 0.70)
        self.assertEqual(res.risk_level, "high")

    def test_low_risk_classification(self):
        res = self.engine.evaluate(
            stuck_pipe_risk=0.10,
            loss_probability=0.05,
            kick_probability=0.05,
            anomaly_score=0.10,
            historical_risk=0.10,
        )
        self.assertLess(res.overall_risk_score, 0.40)
        self.assertEqual(res.risk_level, "low")

    def test_depth_corridor_evaluation(self):
        res = self.engine.evaluate_depth_corridor(
            active_well_id="TEST-WELL-01",
            current_depth_m=2800.0,
            lookahead_m=100.0,
            formation="Tipam Sandstone",
        )
        self.assertEqual(res.corridor_start_m, 2800.0)
        self.assertEqual(res.corridor_end_m, 2900.0)
        self.assertEqual(res.formation, "Tipam Sandstone")
        self.assertGreater(len(res.hazards), 0)
        for h in res.hazards:
            self.assertGreaterEqual(h.distance_ahead_m, 0.0)
            self.assertLessEqual(h.distance_ahead_m, 100.0)
            self.assertIn(h.type, ["loss_circulation", "kick", "stuck_pipe", "drilling_event"])


class TestCentralRiskAPI(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.token = create_token("risk_analyst", "analyst")
        self.headers = {"Authorization": f"Bearer {self.token}"}

    def test_evaluate_risk_requires_auth(self):
        res = self.client.post("/risk/evaluate", json={"stuck_pipe_risk": 0.5})
        self.assertEqual(res.status_code, 401)

    def test_evaluate_risk_endpoint(self):
        res = self.client.post(
            "/risk/evaluate",
            json={
                "stuck_pipe_risk": 0.65,
                "loss_probability": 0.70,
                "kick_probability": 0.40,
                "anomaly_score": 0.50,
                "historical_risk": 0.30,
            },
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("overall_risk_score", data)
        self.assertIn("risk_level", data)
        self.assertIn("components", data)
        self.assertIn("provenance", data)

    def test_depth_corridor_endpoint(self):
        res = self.client.post(
            "/risk/evaluate_depth_corridor",
            json={
                "active_well_id": "OIL-ASSAM-0001",
                "current_depth_m": 2400.0,
                "lookahead_m": 100.0,
                "formation": "Barail Coal Shale",
            },
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["active_well_id"], "OIL-ASSAM-0001")
        self.assertEqual(data["corridor_start_m"], 2400.0)
        self.assertEqual(data["corridor_end_m"], 2500.0)
        self.assertIn("hazards", data)
        self.assertIn("risk_score", data)


if __name__ == "__main__":
    unittest.main()
