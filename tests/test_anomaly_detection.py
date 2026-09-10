"""
Unit and Integration Tests for Phase 4A:
Drilling Time-Series Foundation & ML-based Anomaly Detection
"""

import json
import os
import tempfile
import time
import unittest
import numpy as np
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token
from realtime.validation import (
    validate_telemetry_frame,
    sanitize_telemetry_frame,
    TelemetryValidationResult,
)
from realtime.feature_engine import (
    RollingFeatureEngine,
    FEATURE_NAMES,
)
from realtime.sources import (
    VolveTelemetrySource,
    SyntheticTelemetrySource,
    DEFAULT_FIXTURE_PATH,
)
from ml.anomaly.isolation_forest import (
    DrillingAnomalyDetector,
    AnomalyDetectionResult,
    generate_synthetic_training_features,
)


class TestTelemetryValidation(unittest.TestCase):
    def test_valid_telemetry_frame(self):
        frame = {
            "timestamp": time.time(),
            "well_id": "TEST-01",
            "depth_m": 2500.0,
            "rop_m_hr": 16.5,
            "wob_klb": 22.0,
            "rpm": 120.0,
            "torque_kft_lb": 8.5,
            "standpipe_pressure_psi": 2600.0,
            "mud_weight_in_ppg": 10.2,
            "flow_rate_gpm": 450.0,
            "ecd": 10.6,
        }
        res = validate_telemetry_frame(frame)
        self.assertTrue(res.is_valid)
        self.assertIsNotNone(res.sanitized_data)
        self.assertEqual(len(res.errors), 0)

    def test_negative_depth_fails_validation(self):
        frame = {
            "depth_m": -10.0,
            "rop_m_hr": 10.0,
        }
        res = validate_telemetry_frame(frame)
        self.assertFalse(res.is_valid)
        self.assertTrue(any("depth_m cannot be negative" in e for e in res.errors))

    def test_negative_rop_and_pressure_fails(self):
        frame = {
            "depth_m": 100.0,
            "rop_m_hr": -5.0,
            "standpipe_pressure_psi": -200.0,
        }
        res = validate_telemetry_frame(frame)
        self.assertFalse(res.is_valid)
        self.assertEqual(len(res.errors), 2)

    def test_invalid_mud_weight_and_ecd_fail(self):
        frame = {
            "depth_m": 500.0,
            "mud_weight_in_ppg": 0.0,
            "ecd": -0.5,
        }
        res = validate_telemetry_frame(frame)
        self.assertFalse(res.is_valid)
        self.assertTrue(any("mud_weight_in_ppg" in e for e in res.errors))
        self.assertTrue(any("ecd" in e for e in res.errors))

    def test_timestamp_missing_generates_warning_and_heals(self):
        frame = {
            "well_id": "AUTO-TS",
            "depth_m": 1200.0,
        }
        res = validate_telemetry_frame(frame)
        self.assertTrue(res.is_valid)
        self.assertIn("timestamp", res.sanitized_data)
        self.assertGreater(res.sanitized_data["timestamp"], 0)
        self.assertTrue(len(res.warnings) > 0)

    def test_sanitize_frame_non_crashing(self):
        dirty = {
            "depth_m": "invalid",
            "rop_m_hr": -20.0,
            "torque_kft_lb": None,
        }
        cleaned = sanitize_telemetry_frame(dirty, fallback_well_id="FALLBACK")
        self.assertEqual(cleaned["depth_m"], 0.0)
        self.assertEqual(cleaned["rop_m_hr"], 0.0)
        self.assertEqual(cleaned["torque_kft_lb"], 0.0)
        self.assertEqual(cleaned["well_id"], "FALLBACK")


class TestRollingFeatureEngine(unittest.TestCase):
    def setUp(self):
        self.engine = RollingFeatureEngine(window_size=10)

    def test_rolling_statistics_calculation(self):
        pts = [
            {"timestamp": 100.0 + i, "depth_m": 1000.0 + i, "rop_m_hr": 10.0 + i, "torque_kft_lb": 5.0}
            for i in range(5)
        ]
        feat = None
        for p in pts:
            feat = self.engine.add_point(p)

        self.assertIsNotNone(feat)
        self.assertAlmostEqual(feat["rolling_mean_rop"], 12.0, places=2)
        self.assertGreater(feat["rolling_std_rop"], 0.0)
        self.assertAlmostEqual(feat["rolling_mean_torque"], 5.0, places=2)
        self.assertAlmostEqual(feat["rolling_std_torque"], 0.0, places=2)

    def test_derivatives_positive_and_zero_dt(self):
        p1 = {"timestamp": 100.0, "depth_m": 1000.0, "rop_m_hr": 10.0, "torque_kft_lb": 5.0, "standpipe_pressure_psi": 2500.0}
        p2 = {"timestamp": 102.0, "depth_m": 1000.5, "rop_m_hr": 14.0, "torque_kft_lb": 8.0, "standpipe_pressure_psi": 2600.0}
        self.engine.add_point(p1)
        feat2 = self.engine.add_point(p2)

        # dt = 2.0s -> dROP/dt = (14-10)/2 = 2.0
        self.assertAlmostEqual(feat2["d_rop_dt"], 2.0, places=2)
        self.assertAlmostEqual(feat2["d_torque_dt"], 1.5, places=2)
        self.assertAlmostEqual(feat2["d_spp_dt"], 50.0, places=2)

        # Duplicate timestamp (dt = 0) should not raise division by zero
        p3 = {"timestamp": 102.0, "depth_m": 1000.5, "rop_m_hr": 18.0}
        feat3 = self.engine.add_point(p3)
        self.assertEqual(feat3["d_rop_dt"], 0.0)

    def test_feature_vector_matches_names_length(self):
        feat = self.engine.add_point({"timestamp": 10.0, "depth_m": 500.0, "rop_m_hr": 15.0})
        vec = self.engine.to_feature_vector(feat)
        self.assertEqual(len(vec), len(FEATURE_NAMES))
        self.assertEqual(len(vec), 25)


class TestVolveLoaderAndSources(unittest.TestCase):
    def test_volve_fixture_loading(self):
        source = VolveTelemetrySource(file_path=DEFAULT_FIXTURE_PATH, playback_speed=2.0)
        self.assertTrue(source.is_fixture_data)
        self.assertGreater(len(source.records), 0)

        pt = source.get_next_point()
        self.assertIsNotNone(pt)
        self.assertEqual(pt.well_id, "NO-15/9-F-12")
        self.assertGreater(pt.depth_m, 2000.0)
        self.assertGreater(pt.rop_m_hr, 0.0)
        self.assertIsNotNone(pt.ecd)
        self.assertIsNotNone(pt.temperature_c)

    def test_synthetic_telemetry_source(self):
        source = SyntheticTelemetrySource(well_id="SYN-TEST", start_depth=100.0)
        pt = source.get_next_point()
        self.assertIsNotNone(pt)
        self.assertEqual(pt.well_id, "SYN-TEST")
        self.assertGreaterEqual(pt.depth_m, 100.0)
        self.assertIn("Surface", pt.formation)

    def test_missing_file_falls_back_to_fixture(self):
        source = VolveTelemetrySource(file_path="non_existent_file_path_123.csv")
        self.assertTrue(source.is_fixture_data)
        self.assertGreater(len(source.records), 0)


class TestIsolationForestDetector(unittest.TestCase):
    def setUp(self):
        self.detector = DrillingAnomalyDetector()
        X_train = generate_synthetic_training_features(n_samples=100)
        self.detector.train(X_train, is_demo=True)

    def test_detector_is_fitted(self):
        self.assertTrue(self.detector.is_fitted())
        self.assertEqual(self.detector.training_metadata["sample_count"], 100)

    def test_score_range_and_normalization(self):
        # Normal drilling conditions
        normal_vec = [15.0, 20.0, 120.0, 7.5, 2600.0, 450.0, 10.2, 10.6, 180.0, 10.0] + [0.0] * 15
        res_normal = self.detector.predict(normal_vec)
        self.assertGreaterEqual(res_normal.anomaly_score, 0.0)
        self.assertLessEqual(res_normal.anomaly_score, 1.0)
        self.assertIn(res_normal.severity, ["normal", "warning", "high"])

    def test_anomalous_conditions_trigger_flags(self):
        # Severe torque spike and flow drop
        feat_dict = {
            "rop_m_hr": 2.0,
            "torque_kft_lb": 25.0,
            "d_torque_dt": 2.5,
            "flow_rate_gpm": 250.0,
            "d_flow_dt": -45.0,
            "standpipe_pressure_psi": 3100.0,
            "d_spp_dt": 65.0,
            "gas_units": 60.0,
        }
        res = self.detector.predict(feat_dict)
        self.assertIn("torque_spike", res.flags)
        self.assertIn("flow_drop", res.flags)
        self.assertIn("spp_change", res.flags)
        self.assertIn("gas_spike", res.flags)

    def test_save_and_load_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp_dir:
            self.detector.save(tmp_dir)
            self.assertTrue(os.path.exists(os.path.join(tmp_dir, "isolation_forest.joblib")))
            self.assertTrue(os.path.exists(os.path.join(tmp_dir, "scaler.joblib")))
            self.assertTrue(os.path.exists(os.path.join(tmp_dir, "metadata.json")))

            loaded = DrillingAnomalyDetector()
            success = loaded.load(tmp_dir)
            self.assertTrue(success)
            self.assertTrue(loaded.is_fitted())


class TestAnomalyAndReplayAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.admin_token = create_token("admin", "admin")
        cls.engineer_token = create_token("engineer", "engineer")

    def tearDown(self):
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

    def _h(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_detect_anomaly_requires_auth(self):
        res = self.client.post("/ml/detect_anomaly", json={"point": {"depth_m": 1500.0}})
        self.assertEqual(res.status_code, 401)

    def test_detect_anomaly_with_auth(self):
        payload = {
            "point": {
                "timestamp": time.time(),
                "well_id": "API-TEST",
                "depth_m": 2200.0,
                "rop_m_hr": 14.5,
                "torque_kft_lb": 7.8,
                "standpipe_pressure_psi": 2550.0,
                "flow_rate_gpm": 450.0,
            }
        }
        res = self.client.post(
            "/ml/detect_anomaly",
            json=payload,
            headers=self._h(self.engineer_token),
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("anomaly_score", data)
        self.assertIn("severity", data)
        self.assertIn("flags", data)
        self.assertIn("model_version", data)
        self.assertGreaterEqual(data["anomaly_score"], 0.0)
        self.assertLessEqual(data["anomaly_score"], 1.0)

    def test_replay_start_and_snapshot(self):
        res = self.client.post(
            "/realtime/replay/start",
            json={"well_id": "VOLVE-REPLAY", "source_dataset": "volve", "playback_speed": 5.0},
            headers=self._h(self.engineer_token),
        )
        self.assertEqual(res.status_code, 200)
        info = res.json()
        self.assertEqual(info["status"], "started")
        self.assertEqual(info["playback_speed"], 5.0)

        # Snapshot should deliver point with anomaly metadata
        snap = self.client.get("/realtime/snapshot", headers=self._h(self.engineer_token))
        self.assertEqual(snap.status_code, 200)
        body = snap.json()
        self.assertIn("data", body)
        self.assertIn("anomaly_score", body["data"])
        self.assertIn("anomaly_severity", body["data"])


if __name__ == "__main__":
    unittest.main()
