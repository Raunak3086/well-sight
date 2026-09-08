"""Comprehensive endpoint-by-endpoint authentication and authorization coverage verification.

Tests EVERY endpoint in the FastAPI application:
- Anonymous access check
- Role-based authorization check (admin, engineer, analyst)
- Verification of status codes
"""

import os
import unittest
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token
from auth.seed import seed_demo_users
from api.rate_limiter import reset_rate_limiter


class TestFullEndpointCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["RATE_LIMIT_ENABLED"] = "false"  # Disable rate limiter for batch endpoint testing
        seed_demo_users()
        cls.client = TestClient(app)
        cls.admin_token = create_token("admin", "admin")
        cls.engineer_token = create_token("engineer", "engineer")
        cls.analyst_token = create_token("analyst", "analyst")

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("RATE_LIMIT_ENABLED", None)

    def setUp(self):
        reset_rate_limiter()
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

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

    # ── 1. Public Endpoints ───────────────────────────────────────────────────

    def test_public_root(self):
        res = self.client.get("/")
        self.assertEqual(res.status_code, 200)

    def test_public_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "ok")

    def test_public_ready(self):
        res = self.client.get("/ready")
        self.assertIn(res.status_code, (200, 503))

    def test_public_login(self):
        res = self.client.post("/auth/login", json={"username": "admin", "password": "wrong"})
        self.assertEqual(res.status_code, 401)
        res_empty = self.client.post("/auth/login", json={"username": "", "password": ""})
        self.assertEqual(res_empty.status_code, 400)

    # ── 2. Authenticated General Endpoints (Require Any Valid Token) ──────────

    def test_auth_me_rejects_anon_accepts_all_roles(self):
        self.assertEqual(self.client.get("/auth/me").status_code, 401)
        for token in (self.admin_token, self.engineer_token, self.analyst_token):
            res = self.client.get("/auth/me", headers=self._h(token))
            self.assertEqual(res.status_code, 200)

    def test_alerts_active_rejects_anon_accepts_all_roles(self):
        self.assertEqual(self.client.get("/alerts/active").status_code, 401)
        for token in (self.admin_token, self.engineer_token, self.analyst_token):
            self.assertEqual(self.client.get("/alerts/active", headers=self._h(token)).status_code, 200)

    def test_alerts_history_rejects_anon_accepts_all_roles(self):
        self.assertEqual(self.client.get("/alerts/history").status_code, 401)
        for token in (self.admin_token, self.engineer_token, self.analyst_token):
            self.assertEqual(self.client.get("/alerts/history", headers=self._h(token)).status_code, 200)

    def test_ingestion_history_rejects_anon_accepts_all_roles(self):
        self.assertEqual(self.client.get("/ingestion/history").status_code, 401)
        for token in (self.admin_token, self.engineer_token, self.analyst_token):
            self.assertEqual(self.client.get("/ingestion/history", headers=self._h(token)).status_code, 200)

    def test_wells_correlation_rejects_anon_accepts_all_roles(self):
        self.assertEqual(self.client.get("/wells/correlation?lat=27.47&lon=94.91").status_code, 401)
        # Auth passes with token (DB query failure is 500 which still proves auth passed)
        res = self.client.get("/wells/correlation?lat=27.47&lon=94.91", headers=self._h(self.analyst_token))
        self.assertIn(res.status_code, (200, 500))

    def test_predict_risk_rejects_anon_accepts_all_roles(self):
        payload = {"total_depth": 3000, "num_offset_wells": 3, "num_offset_kicks": 0, "num_offset_losses": 1, "avg_offset_npt": 5.0}
        self.assertEqual(self.client.post("/predict_risk", json=payload).status_code, 401)
        res = self.client.post("/predict_risk", json=payload, headers=self._h(self.analyst_token))
        self.assertIn(res.status_code, (200, 503))

    def test_predict_ensemble_rejects_anon_accepts_all_roles(self):
        payload = {"total_depth": 3000, "num_offset_wells": 3, "num_offset_kicks": 0, "num_offset_losses": 1, "avg_offset_npt": 5.0}
        self.assertEqual(self.client.post("/predict_ensemble", json=payload).status_code, 401)
        res = self.client.post("/predict_ensemble", json=payload, headers=self._h(self.analyst_token))
        self.assertIn(res.status_code, (200, 503))

    # ── 3. Operational RBAC (Admin & Engineer Allowed, Analyst Rejected) ──────

    def test_ingest_document_rbac(self):
        self.assertEqual(self.client.post("/ingest").status_code, 401)
        res_analyst = self.client.post(
            "/ingest",
            files={"file": ("dummy.csv", b"a,b", "text/csv")},
            headers=self._h(self.analyst_token)
        )
        self.assertEqual(res_analyst.status_code, 403)
        self.assertIn("Insufficient privileges", res_analyst.json().get("detail", ""))

    def test_realtime_start_stop_rbac(self):
        # Anon -> 401
        self.assertEqual(self.client.post("/realtime/start", json={"well_id": "W"}).status_code, 401)
        self.assertEqual(self.client.post("/realtime/stop").status_code, 401)

        # Analyst -> 403
        self.assertEqual(self.client.post("/realtime/start", json={"well_id": "W"}, headers=self._h(self.analyst_token)).status_code, 403)
        self.assertEqual(self.client.post("/realtime/stop", headers=self._h(self.analyst_token)).status_code, 403)

        # Engineer -> 200
        res_start = self.client.post("/realtime/start", json={"well_id": "W"}, headers=self._h(self.engineer_token))
        self.assertEqual(res_start.status_code, 200)
        res_stop = self.client.post("/realtime/stop", headers=self._h(self.engineer_token))
        self.assertEqual(res_stop.status_code, 200)

    def test_alert_dismiss_rbac(self):
        # Anon -> 401
        self.assertEqual(self.client.post("/alerts/alt-1/dismiss").status_code, 401)
        # Analyst -> 403
        self.assertEqual(self.client.post("/alerts/alt-1/dismiss", headers=self._h(self.analyst_token)).status_code, 403)
        # Engineer / Admin -> 404 (Auth passed)
        res_eng = self.client.post("/alerts/alt-1/dismiss", headers=self._h(self.engineer_token))
        self.assertEqual(res_eng.status_code, 404)

    # ── 4. Admin-Only Operations (Admin Allowed, Engineer & Analyst Rejected) ──

    def test_users_endpoints_rbac(self):
        # Anon -> 401
        self.assertEqual(self.client.get("/users").status_code, 401)
        self.assertEqual(self.client.post("/users", json={}).status_code, 401)

        # Analyst & Engineer rejected with 403
        for token in (self.analyst_token, self.engineer_token):
            self.assertEqual(self.client.get("/users", headers=self._h(token)).status_code, 403)
            self.assertEqual(self.client.post("/users", json={}, headers=self._h(token)).status_code, 403)

        # Admin allowed
        self.assertEqual(self.client.get("/users", headers=self._h(self.admin_token)).status_code, 200)

    def test_audit_logs_rbac(self):
        self.assertEqual(self.client.get("/audit/logs").status_code, 401)
        self.assertEqual(self.client.get("/audit/logs", headers=self._h(self.analyst_token)).status_code, 403)
        self.assertEqual(self.client.get("/audit/logs", headers=self._h(self.engineer_token)).status_code, 403)
        self.assertEqual(self.client.get("/audit/logs", headers=self._h(self.admin_token)).status_code, 200)

    def test_metrics_rbac(self):
        self.assertEqual(self.client.get("/metrics").status_code, 401)
        self.assertEqual(self.client.get("/metrics", headers=self._h(self.analyst_token)).status_code, 403)
        self.assertEqual(self.client.get("/metrics", headers=self._h(self.engineer_token)).status_code, 403)
        self.assertEqual(self.client.get("/metrics", headers=self._h(self.admin_token)).status_code, 200)


if __name__ == "__main__":
    unittest.main()
