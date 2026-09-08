"""Security and Observability integration test suite (Phase 7 Stages 6, 7, 9, 10, 11, 12).

Verifies:
1. Audit Logging: records login (success/failure), user management, operations without secret leakage.
2. Audit Logs API: Admin can query logs, non-admins receive 403.
3. Rate Limiting: 429 Too Many Requests with Retry-After header, window enforcement.
4. Health & Readiness Probes: /health always 200, /ready checks dependencies.
5. Observability: /metrics returns summary stats (admin only).
6. Security Headers: nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy, X-Correlation-ID.
"""

import os
import shutil
import tempfile
import time
import unittest

from starlette.testclient import TestClient

from api.main import app
import auth.database as db_mod
import auth.audit as audit_mod
from auth.jwt_auth import create_token
from auth.seed import seed_demo_users
from api.rate_limiter import reset_rate_limiter


class TestSecurityAndObservability(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmpdir = tempfile.mkdtemp()
        cls._auth_db = os.path.join(cls._tmpdir, "test_auth.sqlite3")
        cls._audit_db = os.path.join(cls._tmpdir, "test_audit.sqlite3")
        os.environ["AUTH_DB_PATH"] = cls._auth_db
        os.environ["AUDIT_DB_PATH"] = cls._audit_db
        os.environ["RATE_LIMIT_ENABLED"] = "true"
        os.environ["RATE_LIMIT_LOGIN"] = "5/minute"

        db_mod.reset(cls._auth_db)
        audit_mod.reset_audit_db(cls._audit_db)
        seed_demo_users()

        cls.client = TestClient(app)
        cls.admin_token = create_token("admin", "admin")
        cls.engineer_token = create_token("engineer", "engineer")
        cls.analyst_token = create_token("analyst", "analyst")

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("AUTH_DB_PATH", None)
        os.environ.pop("AUDIT_DB_PATH", None)
        os.environ.pop("RATE_LIMIT_ENABLED", None)
        os.environ.pop("RATE_LIMIT_LOGIN", None)
        db_mod.reset()
        audit_mod.reset_audit_db()
        shutil.rmtree(cls._tmpdir, ignore_errors=True)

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

    def _headers(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    # ── 1. Audit Logging Tests ────────────────────────────────────────────────

    def test_audit_logs_recorded_on_login_success_and_failure(self):
        # 1. Failed login
        res_fail = self.client.post("/auth/login", json={"username": "admin", "password": "wrong-password"})
        self.assertEqual(res_fail.status_code, 401)

        # 2. Successful login
        res_ok = self.client.post("/auth/login", json={"username": "admin", "password": "admin123"})
        self.assertEqual(res_ok.status_code, 200)

        # Admin inspects audit logs
        res_logs = self.client.get("/audit/logs", headers=self._headers(self.admin_token))
        self.assertEqual(res_logs.status_code, 200)
        logs = res_logs.json()
        self.assertIsInstance(logs, list)

        actions = [log["action"] for log in logs]
        self.assertIn("login_failure", actions)
        self.assertIn("login_success", actions)

        # Ensure no secrets or passwords in details_json
        for log in logs:
            if log.get("details_json"):
                self.assertNotIn("admin123", log["details_json"])
                self.assertNotIn("wrong-password", log["details_json"])

    def test_audit_logs_endpoint_restricted_to_admin(self):
        # Analyst rejected
        res_analyst = self.client.get("/audit/logs", headers=self._headers(self.analyst_token))
        self.assertEqual(res_analyst.status_code, 403)

        # Engineer rejected
        res_engineer = self.client.get("/audit/logs", headers=self._headers(self.engineer_token))
        self.assertEqual(res_engineer.status_code, 403)

        # Admin accepted
        res_admin = self.client.get("/audit/logs", headers=self._headers(self.admin_token))
        self.assertEqual(res_admin.status_code, 200)

    def test_audit_logs_recorded_on_user_lifecycle(self):
        # Create user
        username = f"audit_user_{int(time.time() * 1000)}"
        res_create = self.client.post(
            "/users",
            json={"username": username, "password": "password123", "role": "analyst"},
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(res_create.status_code, 201)
        user_id = res_create.json()["id"]

        # Modify user
        res_patch = self.client.patch(
            f"/users/{user_id}",
            json={"role": "engineer"},
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(res_patch.status_code, 200)

        # Delete user
        res_del = self.client.delete(f"/users/{user_id}", headers=self._headers(self.admin_token))
        self.assertEqual(res_del.status_code, 200)

        # Verify audit entries exist
        res_logs = self.client.get("/audit/logs?limit=50", headers=self._headers(self.admin_token))
        logs = res_logs.json()
        actions = [log["action"] for log in logs]
        self.assertIn("user_created", actions)
        self.assertIn("user_updated", actions)
        self.assertIn("user_deleted", actions)

    # ── 2. Rate Limiting Tests ────────────────────────────────────────────────

    def test_rate_limiter_triggers_429_with_retry_after(self):
        # RATE_LIMIT_LOGIN is configured to 5/minute
        # First 5 should succeed (or fail auth, but not 429)
        for _ in range(5):
            res = self.client.post(
                "/auth/login",
                json={"username": "rate_test", "password": "wrong"},
            )
            self.assertEqual(res.status_code, 401)

        # 6th request must trigger 429 Too Many Requests
        res_blocked = self.client.post(
            "/auth/login",
            json={"username": "rate_test", "password": "wrong"},
        )
        self.assertEqual(res_blocked.status_code, 429)
        self.assertIn("Retry-After", res_blocked.headers)
        retry_after = int(res_blocked.headers["Retry-After"])
        self.assertGreaterEqual(retry_after, 1)

    def test_health_endpoints_not_rate_limited(self):
        # /health and /ready should never be rate-limited even under many requests
        for _ in range(25):
            res = self.client.get("/health")
            self.assertEqual(res.status_code, 200)

    # ── 3. Health & Readiness Probes ──────────────────────────────────────────

    def test_health_liveness_probe_returns_200(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "ok")

    def test_readiness_probe_structure_and_user_store(self):
        res = self.client.get("/ready")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("checks", data)
        self.assertEqual(data["checks"].get("user_store"), "ready")

    # ── 4. Observability & Metrics ────────────────────────────────────────────

    def test_metrics_endpoint_restricted_to_admin(self):
        # Non-admin rejected
        res_non_admin = self.client.get("/metrics", headers=self._headers(self.analyst_token))
        self.assertEqual(res_non_admin.status_code, 403)

        # Admin gets metrics
        res_admin = self.client.get("/metrics", headers=self._headers(self.admin_token))
        self.assertEqual(res_admin.status_code, 200)
        metrics = res_admin.json()
        self.assertIn("requests_total", metrics)
        self.assertIn("uptime_seconds", metrics)
        self.assertIn("auth_failures_total", metrics)
        self.assertGreaterEqual(metrics["requests_total"], 1)

    # ── 5. Security Headers & Tracing ─────────────────────────────────────────

    def test_security_headers_and_correlation_id_present(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)

        # Security headers
        self.assertEqual(res.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(res.headers.get("X-Frame-Options"), "SAMEORIGIN")
        self.assertEqual(res.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin")
        self.assertIn("geolocation=()", res.headers.get("Permissions-Policy", ""))

        # Correlation ID tracing
        self.assertTrue(bool(res.headers.get("X-Correlation-ID")))

    def test_incoming_correlation_id_propagated(self):
        custom_id = "test-corr-12345"
        res = self.client.get("/health", headers={"X-Correlation-ID": custom_id})
        self.assertEqual(res.headers.get("X-Correlation-ID"), custom_id)


if __name__ == "__main__":
    unittest.main()
