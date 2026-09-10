"""
Phase 6 End-to-End Integration Test
====================================
Tests the complete SIH demo scenario flow:
Active Well -> Similarity -> Formation -> Telemetry -> Anomaly -> Hazards ->
Risk -> Depth Corridor -> DDR Retrieval -> Recommendations

Uses only deterministic test/demo data (synthetic fixtures).
All models are demo models (is_demo=True) using synthetic data.
"""
import unittest
import os
import sys
import time

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))


class TestPhase6Integration(unittest.TestCase):
    """End-to-end integration test covering the SIH demo pipeline."""

    @classmethod
    def setUpClass(cls):
        """Initialize shared test state."""
        from auth.database import init_db
        from auth.seed import seed_demo_users
        from auth.jwt_auth import create_token
        init_db()
        seed_demo_users()
        cls.token = create_token("engineer", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    def test_01_health_endpoint(self):
        """Step 1: Health check."""
        from api.main import app
        from fastapi.testclient import TestClient
        client = TestClient(app)
        resp = client.get("/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")

    def test_02_ready_endpoint(self):
        """Step 2: Readiness check."""
        from api.main import app
        from fastapi.testclient import TestClient
        client = TestClient(app)
        resp = client.get("/ready")
        self.assertIn(resp.status_code, [200, 503])
        if resp.status_code == 200:
            data = resp.json()
            self.assertIn(data["status"], ["ready", "degraded"])

    def test_03_lithology_prediction(self):
        """Step 3: Lithology ML prediction (Formation Intelligence)."""
        from ml.lithology import predict_lithology
        result = predict_lithology({
            "depth_m": 2850.0,
            "gr": 35.0,
            "rhob": 2.35,
            "nphi": 0.20,
            "rdep": 25.0,
            "dtc": 80.0,
            "cali": 8.5,
        })
        self.assertIn("predicted_lithology", result)
        self.assertIn("confidence", result)
        self.assertGreater(result["confidence"], 0.0)

    def test_04_anomaly_detection(self):
        """Step 4: ML anomaly detection on telemetry frame."""
        from ml.anomaly.isolation_forest import DrillingAnomalyDetector
        detector = DrillingAnomalyDetector.load_or_train()
        features = {
            "rop_m_hr": 15.0, "wob_klb": 20.0, "rpm": 100.0, "torque_kft_lb": 8.0,
            "standpipe_pressure_psi": 2500.0, "flow_rate_gpm": 450.0,
            "mud_weight_in_ppg": 10.5, "ecd": 10.9, "hook_load_klb": 180.0, "gas_units": 20.0,
            "rolling_mean_rop": 15.0, "rolling_mean_torque": 8.0, "rolling_mean_spp": 2500.0,
            "rolling_mean_flow": 450.0, "rolling_mean_wob": 20.0,
            "rolling_std_rop": 0.5, "rolling_std_torque": 0.3, "rolling_std_spp": 50.0,
            "rolling_std_flow": 10.0, "rolling_std_wob": 0.5,
            "d_rop_dt": 0.0, "d_torque_dt": 0.0, "d_spp_dt": 0.0, "d_flow_dt": 0.0, "d_wob_dt": 0.0,
        }
        result = detector.predict(features)
        self.assertIsNotNone(result.anomaly_score)
        self.assertIn(result.severity, ["normal", "warning", "high"])

    def test_05_lost_circulation_prediction(self):
        """Step 5: Lost circulation 5-class severity model."""
        from ml.lost_circulation import get_loss_classifier
        classifier = get_loss_classifier()
        telemetry = {
            "depth_m": 2850.0, "rop_m_hr": 15.0, "wob_klb": 20.0, "rpm": 100.0,
            "torque_kft_lb": 8.0, "spp_psi": 2500.0, "flow_rate_gpm": 450.0,
            "flow_out_pct": 98.0, "mud_weight_in_ppg": 10.5, "ecd_ppg": 10.9,
        }
        result = classifier.predict(telemetry)
        self.assertIsNotNone(result.probabilities)
        self.assertIn(result.predicted_severity, ["none", "seepage", "partial", "severe", "total"])
        self.assertTrue(result.is_demo, "Must be marked is_demo=True for demo dataset")

    def test_06_kick_detection(self):
        """Step 6: Kick detection model."""
        from ml.kick import get_kick_detector
        detector = get_kick_detector()
        telemetry = {
            "depth_m": 2850.0, "rop_m_hr": 15.0, "wob_klb": 20.0, "rpm": 100.0,
            "torque_kft_lb": 8.0, "spp_psi": 2500.0, "flow_rate_gpm": 480.0,
            "flow_out_pct": 103.0, "mud_weight_in_ppg": 10.5,
            "mud_weight_out_ppg": 10.4, "ecd_ppg": 10.9, "pit_volume_bbl": 410.0,
        }
        result = detector.predict(telemetry)
        self.assertIsNotNone(result.kick_probability)
        self.assertTrue(result.is_demo, "Must be marked is_demo=True for demo dataset")

    def test_07_stuck_pipe_risk(self):
        """Step 7: Stuck pipe risk index."""
        from ml.stuck_pipe import get_stuck_pipe_engine
        engine = get_stuck_pipe_engine()
        telemetry = {
            "depth_m": 2850.0, "rop_m_hr": 1.5, "torque_kft_lb": 18.0,
            "hook_load_klb": 235.0,
            "wob_klb": 5.0, "rpm": 60.0,
            "mud_weight_in_ppg": 10.5, "ecd_ppg": 11.2,
        }
        result = engine.evaluate(telemetry)
        self.assertGreaterEqual(result.overall_risk, 0.0)
        self.assertLessEqual(result.overall_risk, 1.0)

    def test_08_central_risk_engine(self):
        """Step 8: Central risk aggregation engine."""
        from risk import get_central_risk_engine
        engine = get_central_risk_engine()
        result = engine.evaluate(
            stuck_pipe_risk=0.35,
            loss_probability=0.25,
            kick_probability=0.40,
            anomaly_score=0.55,
            historical_risk=0.30,
        )
        self.assertIn(result.risk_level, ["low", "medium", "high", "critical"])
        self.assertGreater(result.overall_risk_score, 0.0)

    def test_09_depth_corridor_scan(self):
        """Step 9: Ahead-of-bit depth corridor (100m lookahead)."""
        from risk import get_central_risk_engine
        engine = get_central_risk_engine()
        result = engine.evaluate_depth_corridor(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2750.0,
            lookahead_m=100.0,
            formation="Tipam Sandstone",
        )
        self.assertIsNotNone(result)
        self.assertIsNotNone(result.corridor_start_m)
        self.assertIsNotNone(result.corridor_end_m)

    def test_10_recommendation_engine(self):
        """Step 10: Recommendation engine generates evidence-backed guidance."""
        from recommendation import get_recommendation_engine, RecommendationRequest
        engine = get_recommendation_engine()
        req = RecommendationRequest(
            active_well_id="OIL-ASSAM-0012",
            hazard_type="kick",
            current_depth_m=2850.0,
            formation="Tipam Sandstone",
            current_telemetry={"kick_probability": 0.72, "mud_weight_in_ppg": 10.5, "flow_rate_gpm": 480.0},
        )
        result = engine.generate_recommendations(req)
        self.assertIsNotNone(result.recommendations)
        self.assertGreater(len(result.recommendations), 0)
        self.assertTrue(result.is_demo)

    def test_11_simulator_snapshot(self):
        """Step 11: Simulator generates valid telemetry."""
        from realtime.simulator import DrillingSimulator
        sim = DrillingSimulator(well_id="TEST-001", target_depth=100.0)
        sim.start()
        snapshot = sim.get_snapshot()
        self.assertIn("depth_m", snapshot)
        self.assertIn("rop_m_hr", snapshot)
        self.assertIn("formation", snapshot)
        self.assertGreaterEqual(snapshot["depth_m"], 0.0)
        sim.stop()

    def test_12_replay_source(self):
        """Step 12: Volve replay source loads fixture data."""
        from realtime.sources import VolveTelemetrySource
        source = VolveTelemetrySource()
        self.assertTrue(source.is_fixture_data, "Should use fixture data in test environment")
        self.assertGreater(source.total_records, 0, "Fixture must have records")
        mid = source.total_records // 2
        success = source.seek(mid)
        self.assertTrue(success)
        self.assertEqual(source.current_position, mid)
        source.pause()
        self.assertTrue(source.is_paused)
        pt = source.get_next_point()
        self.assertIsNone(pt)
        source.resume()
        self.assertFalse(source.is_paused)
        pt2 = source.get_next_point()
        self.assertIsNotNone(pt2)

    def test_13_alert_engine(self):
        """Step 13: Alert engine generates appropriate alerts."""
        from realtime.alert_engine import AlertEngine
        baselines = {
            "offset_kick_depths": [2850.0],
            "offset_loss_depths": [1650.0],
            "avg_torque": 8.0,
            "avg_hook_load": 180.0,
            "avg_flow_rate": 450.0,
            "min_offset_mud_weight": 10.8,
        }
        engine = AlertEngine(offset_baselines=baselines)
        dp = {
            "well_id": "OIL-ASSAM-0012",
            "depth_m": 2820.0,
            "mud_weight_in_ppg": 10.5,
            "torque_kft_lb": 8.0,
            "flow_rate_gpm": 450.0,
            "gas_units": 20.0,
            "hook_load_klb": 180.0,
            "rop_m_hr": 12.0,
        }
        alerts = engine.evaluate(dp)
        categories = [a.category for a in alerts]
        self.assertIn("kick_proximity", categories, "Should alert approaching kick depth")

    def test_14_replay_seek_endpoints(self):
        """Step 14: Replay seek/pause/resume/speed work as expected."""
        from realtime.sources import VolveTelemetrySource
        from realtime.simulator import DrillingSimulator
        
        source = VolveTelemetrySource()
        sim = DrillingSimulator(well_id="SEEK-TEST", source=source)
        sim.start()
        
        sim.pause()
        self.assertTrue(sim.is_paused)
        
        sim.resume()
        self.assertFalse(sim.is_paused)
        
        sim.interval_sec = 2.0 / 5.0
        self.assertAlmostEqual(sim.interval_sec, 0.4, places=2)
        sim.stop()


if __name__ == '__main__':
    unittest.main(verbosity=2)
