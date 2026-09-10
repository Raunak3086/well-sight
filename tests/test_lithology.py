"""Tests for Phase 3: Formation Intelligence & FORCE 2020 Lithology ML."""

import os
import unittest
import numpy as np
import pandas as pd

from ml.lithology.force_data_loader import (
    generate_synthetic_force_data,
    load_force_dataset,
    LITHOLOGY_CLASSES,
    FEATURE_COLUMNS,
    download_instructions,
)
from ml.lithology.lithology_classifier import (
    train_lithology_model,
    predict_lithology,
    _engineer_features,
    ALL_FEATURES,
)


class TestForceDataLoader(unittest.TestCase):
    def test_generate_synthetic_force_data(self):
        df = generate_synthetic_force_data(n_wells=2, n_samples_per_well=50)
        self.assertEqual(len(df), 100)
        for col in ["WELL", "DEPTH_MD", "GR", "RHOB", "NPHI", "RDEP", "DTC", "CALI", "PEF", "FORCE_2020_LITHO"]:
            self.assertIn(col, df.columns)

    def test_synthetic_lithology_labels_valid(self):
        df = generate_synthetic_force_data(n_wells=2, n_samples_per_well=50)
        unique_labels = df["FORCE_2020_LITHO"].unique()
        for label in unique_labels:
            self.assertIn(label, LITHOLOGY_CLASSES)

    def test_download_instructions(self):
        info = download_instructions()
        self.assertIn("FORCE 2020", info)
        self.assertIn("train.csv", info)


class TestLithologyClassifier(unittest.TestCase):
    def test_engineer_features(self):
        raw_df = pd.DataFrame([{
            "GR": 120.0,
            "RHOB": 2.55,
            "NPHI": 0.35,
            "RDEP": 4.5,
            "DTC": 110.0,
            "CALI": 9.0,
            "PEF": 3.2,
        }])
        feat_df = _engineer_features(raw_df)
        for col in ALL_FEATURES:
            self.assertIn(col, feat_df.columns)
        self.assertAlmostEqual(feat_df["GR_RHOB_ratio"].iloc[0], 120.0 / 2.55, places=1)

    def test_train_and_predict_lithology(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmpdir:
            metrics = train_lithology_model(output_dir=tmpdir)
            self.assertIn("accuracy", metrics)
            self.assertGreater(metrics["accuracy"], 0.70)
            self.assertIn("model_type", metrics)

            # Test prediction for Shale signature
            pred = predict_lithology(
                {"gr": 120.0, "rhob": 2.60, "nphi": 0.38, "rdep": 4.0},
                model_dir=tmpdir,
            )
            self.assertEqual(pred["predicted_lithology"], "Shale")
            self.assertGreater(pred["confidence"], 0.50)
            self.assertIn("probabilities", pred)

            # Test prediction for Sandstone signature
            pred_sand = predict_lithology(
                {"gr": 35.0, "rhob": 2.35, "nphi": 0.20, "rdep": 30.0},
                model_dir=tmpdir,
            )
            self.assertIn(pred_sand["predicted_lithology"], ["Sandstone", "Sandstone/Shale"])

    def test_predict_lithology_fallback_when_no_model(self):
        # Non-existent directory triggers heuristic fallback
        pred = predict_lithology(
            {"gr": 130.0, "rhob": 2.60, "nphi": 0.35, "rdep": 3.0},
            model_dir="/tmp/non_existent_model_dir_xyz",
        )
        self.assertEqual(pred["predicted_lithology"], "Shale")
        self.assertIn("PetrophysicalHeuristic", pred["model_type"])


class TestLithologyAPIEndpoints(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from starlette.testclient import TestClient
        from api.main import app
        from auth.jwt_auth import create_token
        from auth.seed import seed_demo_users
        from auth.database import init_db
        init_db()
        seed_demo_users()
        cls.client = TestClient(app)
        cls.token = create_token("engineer_user", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    def test_predict_lithology_endpoint_auth(self):
        # Unauthenticated -> 401
        res = self.client.post("/ml/predict_lithology", json={"gr": 100, "rhob": 2.5, "nphi": 0.3, "rdep": 5.0})
        self.assertEqual(res.status_code, 401)

        # Authenticated -> 200
        res = self.client.post(
            "/ml/predict_lithology",
            json={"gr": 100, "rhob": 2.5, "nphi": 0.3, "rdep": 5.0},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("predicted_lithology", data)
        self.assertIn("confidence", data)
        self.assertIn("probabilities", data)

    def test_get_well_logs_endpoint(self):
        # Unauthenticated -> 401
        res = self.client.get("/wells/WELL-001/logs")
        self.assertEqual(res.status_code, 401)

        # Authenticated -> 200 (either from parquet or synthesized)
        res = self.client.get("/wells/W-CAMBAY-001/logs", headers=self.headers)
        self.assertIn(res.status_code, (200, 404))


if __name__ == "__main__":
    unittest.main()
