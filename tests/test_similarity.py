"""Tests for Phase 2: Well Similarity Engine."""

import unittest
from typing import Dict

from similarity.models import (
    SimilarityPillar,
    SimilarityResult,
    SimilarityRequest,
    SimilarityResponse,
    ActiveWell,
)
from similarity.similarity_engine import (
    DEFAULT_WEIGHTS,
    calculate_geo_similarity,
    calculate_formation_similarity,
    calculate_depth_similarity,
    calculate_trajectory_similarity,
    calculate_risk_similarity,
    calculate_log_similarity,
    calculate_composite_similarity,
    compute_well_similarity,
    rank_similar_wells,
    normalize_weights,
)


class TestPillarFunctions(unittest.TestCase):
    def test_geo_similarity_zero_distance(self):
        score = calculate_geo_similarity(0, 50)
        self.assertAlmostEqual(score, 1.0)

    def test_geo_similarity_at_max_radius(self):
        score = calculate_geo_similarity(50, 50)
        self.assertAlmostEqual(score, 0.0)

    def test_geo_similarity_beyond_max_radius(self):
        score = calculate_geo_similarity(60, 50)
        self.assertEqual(score, 0.0)

    def test_formation_similarity_identical(self):
        f1 = ["Sandstone", "Shale"]
        f2 = ["Shale", "Sandstone"]
        score = calculate_formation_similarity(f1, f2)
        self.assertAlmostEqual(score, 1.0)

    def test_formation_similarity_disjoint(self):
        f1 = ["Sandstone"]
        f2 = ["Limestone"]
        score = calculate_formation_similarity(f1, f2)
        self.assertAlmostEqual(score, 0.0)

    def test_formation_similarity_partial(self):
        f1 = ["Sandstone", "Shale"]
        f2 = ["Shale", "Limestone"]
        score = calculate_formation_similarity(f1, f2)
        self.assertAlmostEqual(score, 1 / 3)

    def test_depth_similarity_identical(self):
        score = calculate_depth_similarity(2000.0, 2000.0)
        self.assertAlmostEqual(score, 1.0)

    def test_depth_similarity_different(self):
        score = calculate_depth_similarity(1000.0, 3000.0)
        self.assertAlmostEqual(score, 1 / 3, places=2)

    def test_depth_similarity_none(self):
        score = calculate_depth_similarity(None, 2000.0)
        self.assertAlmostEqual(score, 0.5)
        score2 = calculate_depth_similarity(None, None)
        self.assertAlmostEqual(score2, 0.5)

    def test_trajectory_similarity_same(self):
        score = calculate_trajectory_similarity("Vertical", "Vertical")
        self.assertAlmostEqual(score, 1.0)

    def test_trajectory_similarity_different(self):
        score = calculate_trajectory_similarity("Vertical", "Horizontal")
        self.assertLess(score, 1.0)

    def test_risk_similarity_both_clean(self):
        score = calculate_risk_similarity([], [])
        self.assertAlmostEqual(score, 0.8)

    def test_risk_similarity_shared_events(self):
        score = calculate_risk_similarity(["Kick"], ["Kick", "Lost Circulation"])
        self.assertTrue(score > 0.0)

    def test_log_similarity_none(self):
        score = calculate_log_similarity(None, None)
        self.assertAlmostEqual(score, 0.5)


class TestCompositeSimilarity(unittest.TestCase):
    def test_identical_wells_high_score(self):
        w1 = {"distance": 0, "formations": ["A"], "depth": 1000, "trajectory": "V", "events": []}
        w2 = {"distance": 0, "formations": ["A"], "depth": 1000, "trajectory": "V", "events": []}
        score = calculate_composite_similarity(w1, w2, DEFAULT_WEIGHTS)
        self.assertGreaterEqual(score, 0.95)

    def test_weights_normalization(self):
        custom_weights = {"geo": 3.0, "depth": 1.0}
        normalized = normalize_weights(custom_weights)
        self.assertAlmostEqual(sum(normalized.values()), 1.0)
        self.assertAlmostEqual(normalized["geo"], 0.75)

    def test_default_weights_sum_to_one(self):
        self.assertAlmostEqual(sum(DEFAULT_WEIGHTS.values()), 1.0)

    def test_rank_similar_wells(self):
        active = {"well_id": "ACT-1", "depth": 2000, "formations": ["Sandstone"]}
        candidates = [
            {"well_id": "C-1", "distance": 5.0, "depth": 2000, "formations": ["Sandstone"]},
            {"well_id": "C-2", "distance": 15.0, "depth": 2500, "formations": ["Shale"]},
            {"well_id": "C-3", "distance": 45.0, "depth": 3500, "formations": ["Limestone"]},
        ]
        results = rank_similar_wells(active, candidates, top_k=2)
        self.assertEqual(len(results), 2)
        self.assertTrue(results[0].composite_score >= results[1].composite_score)
        self.assertEqual(results[0].well_id, "C-1")


class TestSimilarityModels(unittest.TestCase):
    def test_active_well_validation(self):
        well = ActiveWell(well_id="W1", lat=10.0, lon=20.0, formations=["A"], trajectory="V")
        self.assertEqual(well.well_id, "W1")
        self.assertIsNone(well.depth)

    def test_similarity_request_validation(self):
        well = ActiveWell(well_id="W1", lat=10.0, lon=20.0, formations=["A"], trajectory="V")
        req = SimilarityRequest(active_well=well, top_k=3, weights={"geo": 0.5})
        self.assertEqual(req.top_k, 3)
        self.assertEqual(req.weights["geo"], 0.5)

    def test_similarity_result_validation(self):
        res = SimilarityResult(well_id="C1", composite_score=0.9, geo_score=0.8)
        self.assertEqual(res.well_id, "C1")
        self.assertEqual(res.composite_score, 0.9)

class TestSimilarityAPIEndpoints(unittest.TestCase):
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

    def test_active_wells_list_requires_auth(self):
        res = self.client.get("/wells/active/list")
        self.assertEqual(res.status_code, 401)

    def test_active_wells_list_with_auth(self):
        res = self.client.get("/wells/active/list", headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

    def test_similarity_post_requires_auth(self):
        res = self.client.post("/wells/similarity", json={"reference_well_id": "TEST-1"})
        self.assertEqual(res.status_code, 401)

    def test_similarity_post_missing_well_id(self):
        res = self.client.post("/wells/similarity", json={}, headers=self.headers)
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
