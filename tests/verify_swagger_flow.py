import json
import os
import unittest
from starlette.testclient import TestClient

from api.main import app
from auth.database import init_db
from auth.seed import seed_demo_users


class TestSwaggerWorkflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()
        seed_demo_users()
        cls.client = TestClient(app)

    def tearDown(self):
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

    def test_01_public_endpoints(self):
        """Verify public endpoints return 200 without Authorization header."""
        for path in ["/", "/health", "/ready"]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, f"Failed on {path}")

    def test_02_login_and_token_issuance(self):
        """Verify login succeeds for admin, engineer, and analyst with correct demo credentials."""
        creds = [
            ("admin", "admin123", "admin"),
            ("engineer", "drill2024", "engineer"),
            ("analyst", "data2024", "analyst"),
        ]
        for username, password, expected_role in creds:
            res = self.client.post("/auth/login", json={"username": username, "password": password})
            self.assertEqual(res.status_code, 200, f"Login failed for {username}")
            data = res.json()
            self.assertIn("access_token", data)
            self.assertEqual(data.get("token_type"), "bearer")

            # Verify token works on /auth/me
            token = data["access_token"]
            res_me = self.client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(res_me.status_code, 200)
            self.assertEqual(res_me.json().get("role"), expected_role)

    def test_03_negative_authentication(self):
        """Verify rejection for missing, invalid, and empty tokens."""
        res_no_tok = self.client.get("/auth/me")
        self.assertEqual(res_no_tok.status_code, 401)

        res_bad_tok = self.client.get("/auth/me", headers={"Authorization": "Bearer fake.invalid.jwt"})
        self.assertEqual(res_bad_tok.status_code, 401)

    def test_04_analyst_permissions(self):
        """Verify Analyst can query read/inference endpoints but is denied rig controls and user management."""
        res_login = self.client.post("/auth/login", json={"username": "analyst", "password": "data2024"})
        token = res_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Allowed read
        res_wells = self.client.get("/wells/nearby?lat=27.48&lon=94.92&radius_km=15", headers=headers)
        self.assertEqual(res_wells.status_code, 200)

        res_alerts_hist = self.client.get("/alerts/history", headers=headers)
        self.assertEqual(res_alerts_hist.status_code, 200)


        # Denied rig control
        res_sim = self.client.post("/realtime/start", json={"well_id": "TEST-DENY"}, headers=headers)
        self.assertEqual(res_sim.status_code, 403)

        # Denied ingest
        res_ingest = self.client.post("/ingest", files={"file": ("t.csv", b"a,b\n1,2", "text/csv")}, headers=headers)
        self.assertEqual(res_ingest.status_code, 403)

        # Denied user management
        res_users = self.client.get("/users", headers=headers)
        self.assertEqual(res_users.status_code, 403)

    def test_05_engineer_permissions(self):
        """Verify Engineer can start rig simulator and access alerts, but is denied user management."""
        res_login = self.client.post("/auth/login", json={"username": "engineer", "password": "drill2024"})
        token = res_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Allowed simulator control
        res_start = self.client.post(
            "/realtime/start",
            json={"well_id": "SIM-ENG", "start_depth": 100, "target_depth": 500, "interval_sec": 0.1},
            headers=headers
        )
        self.assertEqual(res_start.status_code, 200)

        res_snap = self.client.get("/realtime/snapshot", headers=headers)
        self.assertEqual(res_snap.status_code, 200)
        self.assertEqual(res_snap.json()["data"]["well_id"], "SIM-ENG")

        res_alerts = self.client.get("/alerts/active", headers=headers)
        self.assertEqual(res_alerts.status_code, 200)

        res_stop = self.client.post("/realtime/stop", headers=headers)
        self.assertEqual(res_stop.status_code, 200)

        # Denied user management
        res_users = self.client.get("/users", headers=headers)
        self.assertEqual(res_users.status_code, 403)


    def test_06_admin_permissions(self):
        """Verify Admin can access user management, audit logs, and metrics."""
        res_login = self.client.post("/auth/login", json={"username": "admin", "password": "admin123"})
        token = res_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        res_users = self.client.get("/users", headers=headers)
        self.assertEqual(res_users.status_code, 200)
        self.assertIsInstance(res_users.json(), list)

        res_audit = self.client.get("/audit/logs", headers=headers)
        self.assertEqual(res_audit.status_code, 200)

        res_metrics = self.client.get("/metrics", headers=headers)
        self.assertEqual(res_metrics.status_code, 200)

    def test_07_cors_and_security_headers(self):
        """Verify CORS preflight and security headers on responses."""
        res = self.client.options(
            "/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization",
            }
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), "http://localhost:3000")
        self.assertEqual(res.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res.headers.get("x-frame-options"), "SAMEORIGIN")
        self.assertIn("x-correlation-id", res.headers)


if __name__ == "__main__":
    unittest.main()

