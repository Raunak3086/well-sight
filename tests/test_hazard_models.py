"""Unit and Integration Tests for Phase 4B:
Specialized Hazard Prediction (Lost Circulation, Kick, Stuck Pipe) & Formation Pressure
"""

import json
import os
import unittest
import numpy as np
import pandas as pd
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token
from ml.lost_circulation import (
    get_loss_classifier,
    LostCirculationClassifier,
    load_loss_dataset,
    SEVERITY_LABELS,
)
from ml.kick import (
    get_kick_detector,
    KickDetector,
    load_kick_dataset,
)
from ml.stuck_pipe import (
    get_stuck_pipe_engine,
    StuckPipeRiskEngine,
    StuckPipeRiskResult,
)
from ml.pressure import (
    get_pressure_engine,
    PressureEngine,
    eaton_pore_pressure,
    fracture_gradient_eaton,
    hydrostatic_pressure_psi,
)
from ml.explainability import (
    SHAPExplainer,
    FeatureExplanation,
)


class TestLostCirculationModel(unittest.TestCase):
    def setUp(self):
        self.clf = get_loss_classifier()

    def test_loss_dataset_loader(self):
        X, y, is_fixture, source_name = load_loss_dataset()
        self.assertGreater(len(X), 0)
        self.assertEqual(len(X), len(y))
        self.assertTrue(is_fixture)
        self.assertIn("flow_out_pct", X.columns)
        self.assertIn("depth_m", X.columns)

    def test_loss_classifier_training_and_predict(self):
        clf = LostCirculationClassifier()
        X, y, is_fixture, source_name = load_loss_dataset()
        metrics = clf.train(X, y, is_demo=is_fixture, source_name=source_name)
        self.assertIn("accuracy", metrics)
        self.assertIn("macro_f1", metrics)

        # Test inference with severe loss symptoms
        test_frame = {
            "depth_m": 2600.0,
            "flow_out_pct": 35.0,
            "mud_weight_in_ppg": 13.0,
            "mud_weight_out_ppg": 11.5,
            "spp_psi": 1900.0,
        }
        res = clf.predict(test_frame)
        self.assertIn(res.predicted_severity, SEVERITY_LABELS)
        self.assertEqual(len(res.probabilities), 5)
        self.assertAlmostEqual(sum(res.probabilities.values()), 1.0, places=2)
        self.assertTrue(res.is_demo)
        self.assertEqual(res.model_version, "loss-xgb-v1-demo")

    def test_loss_classifier_missing_features_imputation(self):
        # Only 1 feature provided
        res = self.clf.predict({"depth_m": 2000.0})
        self.assertIn(res.predicted_severity, SEVERITY_LABELS)
        self.assertEqual(len(res.probabilities), 5)


class TestKickDetectionModel(unittest.TestCase):
    def setUp(self):
        self.detector = get_kick_detector()

    def test_kick_dataset_loader(self):
        X, y, is_fixture, source_name = load_kick_dataset()
        self.assertGreater(len(X), 0)
        self.assertEqual(len(X), len(y))
        self.assertTrue(is_fixture)
        self.assertIn("flow_rate_in_gpm", X.columns)
        self.assertIn("flow_rate_out_gpm", X.columns)

    def test_kick_detector_training_and_predict(self):
        detector = KickDetector()
        X, y, is_fixture, source_name = load_kick_dataset()
        metrics = detector.train(X, y, is_demo=is_fixture, source_name=source_name)
        self.assertIn("accuracy", metrics)
        self.assertIn("f1", metrics)

        # Influx condition
        test_frame = {
            "depth_m": 2200.0,
            "flow_rate_in_gpm": 480.0,
            "flow_rate_out_gpm": 560.0,
            "delta_flow_gpm": 80.0,
            "delta_pit_volume_bbl": 18.0,
            "spp_psi": 2000.0,
            "gas_pct": 6.5,
        }
        res = detector.predict(test_frame)
        self.assertGreaterEqual(res.kick_probability, 0.50)
        self.assertTrue(res.is_kick_risk)
        self.assertIn("flow_out_gain", res.indicators)
        self.assertIn("pit_volume_gain", res.indicators)
        self.assertEqual(res.model_version, "kick-xgb-v1-demo")


class TestStuckPipeEngine(unittest.TestCase):
    def setUp(self):
        self.engine = get_stuck_pipe_engine()

    def test_mechanical_sticking_detection(self):
        frame = {
            "depth_m": 2500.0,
            "hook_load_klb": 220.0,
            "nominal_string_weight_klb": 170.0,  # 50 klb overpull
            "torque_kft_lb": 16.0,
            "rolling_std_torque": 3.8,
        }
        res = self.engine.evaluate(frame)
        self.assertGreater(res.mechanical_risk, 0.6)
        self.assertIn("severe_overpull", res.indicators)
        self.assertIn("torque_instability", res.indicators)

    def test_differential_sticking_detection(self):
        frame = {
            "depth_m": 2500.0,
            "mud_weight_in_ppg": 13.5,
            "pore_pressure_ppg": 9.5,  # 4 ppg overbalance
            "rpm": 0.0,
            "rop_m_hr": 0.0,
            "static_time_min": 25.0,
            "formation": "Tipam Sandstone",
        }
        res = self.engine.evaluate(frame)
        self.assertGreater(res.differential_risk, 0.5)
        self.assertIn("high_overbalance", res.indicators)
        self.assertIn("prolonged_static_pipe", res.indicators)
        self.assertIn("permeable_formation", res.indicators)

    def test_packoff_sticking_detection(self):
        frame = {
            "depth_m": 2500.0,
            "flow_rate_gpm": 320.0,
            "spp_psi": 3300.0,
            "dFlow_dt": -25.0,
            "dSPP_dt": 35.0,
            "rop_m_hr": 1.2,
        }
        res = self.engine.evaluate(frame)
        self.assertGreater(res.packoff_risk, 0.5)
        self.assertIn("packoff_flow_spp_divergence", res.indicators)

    def test_historical_proximity_detection(self):
        frame = {"depth_m": 2500.0}
        offset_events = [{"type": "stuck_pipe", "depth_m": 2515.0}]
        res = self.engine.evaluate(frame, historical_offset_events=offset_events)
        self.assertGreater(res.historical_proximity, 0.8)


class TestFormationPressureEngine(unittest.TestCase):
    def setUp(self):
        self.engine = get_pressure_engine()

    def test_eaton_formula(self):
        pp = eaton_pore_pressure(depth_m=2500.0, sonic_dt_us_ft=120.0, normal_compaction_trend=80.0)
        self.assertGreater(pp, 8.95)
        self.assertLess(pp, 18.0)

    def test_fracture_gradient_formula(self):
        fg = fracture_gradient_eaton(depth_m=2500.0, pore_pressure_ppg=12.0)
        self.assertGreater(fg, 12.0)
        self.assertLess(fg, 21.5)

    def test_pressure_predict_and_margins(self):
        frame = {"depth_m": 2600.0, "mud_weight_ppg": 12.5, "ecd_ppg": 13.0}
        res = self.engine.predict(frame)
        self.assertAlmostEqual(res.kick_margin_ppg, res.mud_weight_ppg - res.pore_pressure_ppg, places=2)
        self.assertAlmostEqual(res.fracture_margin_ppg, res.fracture_gradient_ppg - res.ecd_ppg, places=2)

    def test_pressure_profile_generation(self):
        prof = self.engine.generate_profile("WL-001", total_depth_m=1000.0, step_m=200.0)
        self.assertEqual(len(prof.points), 5)
        self.assertEqual(prof.points[0].depth_m, 200.0)
        self.assertEqual(prof.points[-1].depth_m, 1000.0)


class TestSHAPExplainability(unittest.TestCase):
    def test_shap_explanation_structure(self):
        clf = get_loss_classifier()
        X_test = pd.DataFrame([{feat: 10.0 for feat in clf.feature_names}])
        explainer = SHAPExplainer(clf.model, clf.feature_names)
        exps = explainer.explain(X_test, target_class_idx=3, top_k=5)
        self.assertLessEqual(len(exps), 5)
        for exp in exps:
            self.assertIsInstance(exp, FeatureExplanation)
            self.assertIn(exp.direction, ["increases_risk", "reduces_risk"])
            self.assertGreaterEqual(exp.importance, 0.0)


class TestHazardEndpointsAPI(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.token = create_token("engineer_user", "engineer")
        self.headers = {"Authorization": f"Bearer {self.token}"}

    def test_predict_lost_circulation_requires_auth(self):
        res = self.client.post("/ml/predict_lost_circulation", json={"telemetry": {"depth_m": 2000.0}})
        self.assertEqual(res.status_code, 401)

    def test_predict_lost_circulation_endpoint(self):
        res = self.client.post(
            "/ml/predict_lost_circulation",
            json={"telemetry": {"depth_m": 2500.0, "flow_out_pct": 40.0}, "explain": True},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("predicted_severity", data)
        self.assertIn("probabilities", data)
        self.assertTrue(data["is_demo"])

    def test_predict_kick_endpoint(self):
        res = self.client.post(
            "/ml/predict_kick",
            json={"telemetry": {"depth_m": 2500.0, "flow_rate_in_gpm": 500, "flow_rate_out_gpm": 580}, "explain": True},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("kick_probability", data)
        self.assertIn("indicators", data)

    def test_stuck_pipe_risk_endpoint(self):
        res = self.client.post(
            "/ml/stuck_pipe_risk",
            json={"telemetry": {"depth_m": 2500.0, "hook_load_klb": 210.0, "nominal_string_weight_klb": 170.0}},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("overall_risk", data)
        self.assertIn("risk_level", data)

    def test_pressure_endpoints(self):
        # Single point
        res = self.client.post(
            "/ml/predict_pressure",
            json={"telemetry": {"depth_m": 2200.0, "mud_weight_ppg": 11.5}},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("pore_pressure_ppg", res.json())

        # Profile
        res2 = self.client.get("/wells/WL-001/pressure_profile?total_depth_m=800&step_m=200", headers=self.headers)
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(len(res2.json()["points"]), 4)


if __name__ == "__main__":
    unittest.main()
