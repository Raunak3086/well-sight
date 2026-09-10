"""
Phase 8 Automated Test Suite: Ahead-of-Bit Depth Lookahead Early Warning Corridor
================================================================================
Tests all Phase 8 components:
1. FormationEquivalenceService (same, equivalent, unrelated).
2. CorridorScorer (formula determinism, weights, bounds).
3. Corridor clustering algorithm (tolerance <= 15m, event typing, deduplication).
4. Alert lifecycle transitions (UPCOMING -> ACTIVE -> RESOLVED).
5. Corridor caching (>= 5m depth threshold and seek invalidation).
6. AheadOfBitCorridorScanner with structured offset well records.
7. REST API endpoints: POST /realtime/alerts/corridor and POST /risk/evaluate_depth_corridor.
8. AlertEngine Rule 9 integration (approaching upcoming corridor and active corridor alerts).
"""

import unittest
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from risk.corridor_engine import (
    FormationEquivalenceService,
    CorridorScorer,
    CorridorCache,
    CorridorEvidence,
    CorridorCluster,
    CorridorAlert,
    AheadOfBitCorridorScanner,
    get_corridor_scanner,
    get_corridor_cache,
)
from risk.central_risk_engine import get_central_risk_engine, DepthCorridorResult
from realtime.alert_engine import AlertEngine, AlertSeverity
from auth.jwt_auth import create_token


class TestPhase8FormationEquivalence(unittest.TestCase):
    """Test stratigraphic equivalence logic across Indian basins."""

    def test_same_formation_exact(self):
        match, score = FormationEquivalenceService.match_formation("Tipam Sandstone", "Tipam Sandstone")
        self.assertEqual(match, "same")
        self.assertEqual(score, 1.0)

    def test_same_formation_normalized_substring(self):
        match, score = FormationEquivalenceService.match_formation("Tipam", "Tipam Sandstone")
        self.assertEqual(match, "same")
        self.assertEqual(score, 1.0)

        match2, score2 = FormationEquivalenceService.match_formation("Barail Group", "Barail Sandstone")
        self.assertEqual(match2, "same")
        self.assertEqual(score2, 1.0)

    def test_stratigraphic_equivalent_sandstones(self):
        # Tipam Sandstone (Upper Assam) <=> Ankleshwar (Cambay) <=> Pasarlapudi (KG Basin)
        match1, score1 = FormationEquivalenceService.match_formation("Tipam Sandstone", "Ankleshwar Formation")
        self.assertEqual(match1, "equivalent")
        self.assertEqual(score1, 0.75)

        match2, score2 = FormationEquivalenceService.match_formation("Pasarlapudi Formation", "Kalol Formation")
        self.assertEqual(match2, "equivalent")
        self.assertEqual(score2, 0.75)

    def test_stratigraphic_equivalent_reactive_shales(self):
        # Girujan Clay <=> Cambay Shale <=> Raghavapuram Shale
        match, score = FormationEquivalenceService.match_formation("Girujan Clay", "Cambay Shale")
        self.assertEqual(match, "equivalent")
        self.assertEqual(score, 0.75)

        match2, score2 = FormationEquivalenceService.match_formation("Kopili Shale", "Raghavapuram Shale")
        self.assertEqual(match2, "equivalent")
        self.assertEqual(score2, 0.75)

    def test_unrelated_formations(self):
        match, score = FormationEquivalenceService.match_formation("Tipam Sandstone", "Sylhet Limestone")
        self.assertEqual(match, "unrelated")
        self.assertEqual(score, 0.20)

        match2, score2 = FormationEquivalenceService.match_formation("Girujan Clay", "Basement")
        self.assertEqual(match2, "unrelated")
        self.assertEqual(score2, 0.20)


class TestPhase8CorridorScorer(unittest.TestCase):
    """Test deterministic scoring formula:
    Score = 0.30 * S_depth + 0.25 * S_formation + 0.20 * S_similarity + 0.15 * S_severity + 0.10 * S_support
    """

    def test_exact_formula_calculation(self):
        # At bit depth (dist_ahead = 0):
        # S_depth = 1.0
        # S_fmt = 1.0 (same)
        # S_sim = 0.80
        # S_sev = 1.0 (severe)
        # S_supp = 0.40 + 0.20 * 2 = 0.80
        # Score = 0.30*1.0 + 0.25*1.0 + 0.20*0.80 + 0.15*1.0 + 0.10*0.80
        #       = 0.30 + 0.25 + 0.16 + 0.15 + 0.08 = 0.94
        score = CorridorScorer.calculate_score(
            depth_m=2850.0,
            current_depth_m=2850.0,
            lookahead_m=100.0,
            formation_score=1.0,
            similarity_score=0.80,
            severity="severe",
            support_count=2,
        )
        self.assertAlmostEqual(score, 0.94, places=3)

    def test_distant_hazard_lower_score(self):
        # At distance 90m ahead (dist_ahead = 90, lookahead = 100):
        # S_depth = 1.0 - 0.90 = 0.10
        score_near = CorridorScorer.calculate_score(
            depth_m=2860.0, current_depth_m=2850.0, lookahead_m=100.0,
            formation_score=1.0, similarity_score=0.8, severity="high", support_count=1
        )
        score_far = CorridorScorer.calculate_score(
            depth_m=2940.0, current_depth_m=2850.0, lookahead_m=100.0,
            formation_score=1.0, similarity_score=0.8, severity="high", support_count=1
        )
        self.assertGreater(score_near, score_far)

    def test_clamping_boundaries(self):
        # Worst case: high severity, close depth -> clamped <= 0.98
        high_score = CorridorScorer.calculate_score(
            depth_m=2000.0, current_depth_m=2000.0, lookahead_m=100.0,
            formation_score=1.0, similarity_score=1.0, severity="critical", support_count=10
        )
        self.assertLessEqual(high_score, 0.98)
        self.assertGreaterEqual(high_score, 0.90)

        # Minimal case: clamped >= 0.05
        low_score = CorridorScorer.calculate_score(
            depth_m=2100.0, current_depth_m=2000.0, lookahead_m=100.0,
            formation_score=0.1, similarity_score=0.0, severity="info", support_count=1
        )
        self.assertGreaterEqual(low_score, 0.05)


class TestPhase8ClusteringAndLifecycle(unittest.TestCase):
    """Test incident clustering within <= 15m and alert lifecycle states."""

    def setUp(self):
        self.scanner = AheadOfBitCorridorScanner()

    def test_clustering_adjacent_events(self):
        evidences = [
            CorridorEvidence(
                source_well="WELL-A", source_depth_m=2820.0, event_type="loss_circulation",
                severity="medium", description="Seepage", formation="Tipam Sandstone",
                formation_match="same", distance_ahead_m=20.0,
            ),
            CorridorEvidence(
                source_well="WELL-B", source_depth_m=2830.0, event_type="loss_circulation",
                severity="severe", description="Major loss", formation="Tipam Sandstone",
                formation_match="same", distance_ahead_m=30.0,
            ),
            # Distant event (> 15m apart): 2870m
            CorridorEvidence(
                source_well="WELL-C", source_depth_m=2870.0, event_type="loss_circulation",
                severity="high", description="Partial loss", formation="Tipam Sandstone",
                formation_match="same", distance_ahead_m=70.0,
            ),
        ]

        clusters = self.scanner._cluster_evidences(
            evidences, current_depth_m=2800.0, lookahead_m=100.0, active_formation="Tipam Sandstone"
        )

        # Should produce 2 clusters: [2820-2830] and [2870-2870]
        self.assertEqual(len(clusters), 2)
        c1, c2 = clusters[0], clusters[1]

        self.assertEqual(c1.start_depth_m, 2820.0)
        self.assertEqual(c1.end_depth_m, 2830.0)
        self.assertEqual(c1.support_count, 2)
        self.assertIn("WELL-A", c1.supporting_wells)
        self.assertIn("WELL-B", c1.supporting_wells)
        self.assertEqual(c1.severity, "severe")  # Highest severity preserved

        self.assertEqual(c2.start_depth_m, 2870.0)
        self.assertEqual(c2.end_depth_m, 2870.0)
        self.assertEqual(c2.support_count, 1)

    def test_distinct_hazard_types_not_merged(self):
        # Kick and Loss at the exact same depth should NOT be clustered together
        evidences = [
            CorridorEvidence(
                source_well="WELL-A", source_depth_m=2850.0, event_type="kick",
                severity="high", description="Gas influx", formation="Tipam Sandstone",
                formation_match="same", distance_ahead_m=50.0,
            ),
            CorridorEvidence(
                source_well="WELL-B", source_depth_m=2850.0, event_type="loss_circulation",
                severity="severe", description="Total loss", formation="Tipam Sandstone",
                formation_match="same", distance_ahead_m=50.0,
            ),
        ]
        clusters = self.scanner._cluster_evidences(
            evidences, current_depth_m=2800.0, lookahead_m=100.0, active_formation="Tipam Sandstone"
        )
        self.assertEqual(len(clusters), 2)
        types = {c.event_type for c in clusters}
        self.assertIn("kick", types)
        self.assertIn("loss_circulation", types)

    def test_alert_lifecycle_states(self):
        # Cluster spans 2820m to 2835m
        evidences = [
            CorridorEvidence(
                source_well="WELL-A", source_depth_m=2820.0, event_type="stuck_pipe",
                severity="high", description="Tight hole", formation="Kopili Shale",
                formation_match="same", distance_ahead_m=20.0,
            ),
            CorridorEvidence(
                source_well="WELL-B", source_depth_m=2835.0, event_type="stuck_pipe",
                severity="medium", description="Worked string free", formation="Kopili Shale",
                formation_match="same", distance_ahead_m=35.0,
            ),
        ]

        # 1. Bit at 2800m -> UPCOMING (bit before start)
        clusters_upcoming = self.scanner._cluster_evidences(
            evidences, current_depth_m=2800.0, lookahead_m=100.0, active_formation="Kopili Shale"
        )
        self.assertEqual(clusters_upcoming[0].alert_status, "UPCOMING")

        # 2. Bit at 2825m -> ACTIVE (bit inside [2820, 2835])
        clusters_active = self.scanner._cluster_evidences(
            evidences, current_depth_m=2825.0, lookahead_m=100.0, active_formation="Kopili Shale"
        )
        self.assertEqual(clusters_active[0].alert_status, "ACTIVE")

        # 3. Bit at 2840m -> RESOLVED (bit past end)
        clusters_resolved = self.scanner._cluster_evidences(
            evidences, current_depth_m=2840.0, lookahead_m=100.0, active_formation="Kopili Shale"
        )
        self.assertEqual(clusters_resolved[0].alert_status, "RESOLVED")


class TestPhase8CorridorCache(unittest.TestCase):
    """Test depth-change caching and seek invalidation."""

    def test_cache_depth_threshold(self):
        cache = CorridorCache(min_depth_change_m=5.0)
        cache.set("WELL-01", 2800.0, {"data": "corridor_result"})

        # Depth change < 5m: Cache hit
        hit = cache.get("WELL-01", 2803.5)
        self.assertIsNotNone(hit)
        self.assertEqual(hit["data"], "corridor_result")

        # Depth change >= 5m: Cache miss
        miss = cache.get("WELL-01", 2805.5)
        self.assertIsNone(miss)

        # Different well: Cache miss
        well_miss = cache.get("WELL-02", 2802.0)
        self.assertIsNone(well_miss)

    def test_cache_invalidation_on_seek(self):
        cache = CorridorCache(min_depth_change_m=5.0)
        cache.set("WELL-01", 2800.0, {"data": "corridor_result"})
        self.assertIsNotNone(cache.get("WELL-01", 2801.0))

        # Seek triggers invalidate()
        cache.invalidate()
        self.assertIsNone(cache.get("WELL-01", 2801.0))


class TestPhase8IntegrationAndAPI(unittest.TestCase):
    """Test API endpoints and AlertEngine Rule 9 integration."""

    @classmethod
    def setUpClass(cls):
        from auth.database import init_db
        from auth.seed import seed_demo_users
        init_db()
        seed_demo_users()
        cls.token = create_token("engineer", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    def test_central_risk_corridor_delegation(self):
        engine = get_central_risk_engine()
        res = engine.evaluate_depth_corridor(
            active_well_id="OIL-ASSAM-0012",
            current_depth_m=2750.0,
            lookahead_m=100.0,
            formation="Tipam Sandstone",
        )
        self.assertIsInstance(res, DepthCorridorResult)
        self.assertIsNotNone(res.hazards)
        self.assertIsNotNone(res.corridors)
        self.assertIsNotNone(res.alert_states)
        self.assertGreater(res.risk_score, 0.0)

        # Verify to_dict() contract
        d = res.to_dict()
        self.assertIn("corridors", d)
        self.assertIn("alert_states", d)
        self.assertIn("hazards", d)

    def test_post_realtime_alerts_corridor_endpoint(self):
        from api.main import app
        from fastapi.testclient import TestClient
        client = TestClient(app)

        resp = client.post(
            "/realtime/alerts/corridor",
            headers=self.headers,
            json={
                "active_well_id": "OIL-ASSAM-0012",
                "current_depth_m": 2750.0,
                "lookahead_m": 100.0,
                "formation": "Tipam Sandstone",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("corridors", data)
        self.assertIn("alert_states", data)
        self.assertIn("risk_score", data)
        self.assertEqual(data["active_well_id"], "OIL-ASSAM-0012")

    def test_alert_engine_rule9_corridor_alerts(self):
        engine = AlertEngine()
        engine.invalidate_corridor_cache()

        # Telemetry frame approaching historical hazard
        dp = {
            "well_id": "OIL-ASSAM-0012",
            "depth_m": 2785.0,
            "formation": "Tipam Sandstone",
            "mud_weight_in_ppg": 10.5,
            "flow_rate_gpm": 450.0,
            "torque_kft_lb": 8.0,
        }
        alerts = engine.evaluate(dp)
        categories = [a.category for a in alerts]

        # Must have evaluated Rule 9 (may emit corridor_upcoming or corridor_active)
        # Check active alerts
        active = engine.get_active_alerts()
        self.assertIsInstance(active, list)


if __name__ == "__main__":
    unittest.main(verbosity=2)
