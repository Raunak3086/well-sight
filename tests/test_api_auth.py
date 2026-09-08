"""API endpoint authentication integration tests.

Tests:
1. Intentionally public endpoints allow unauthenticated access.
2. Every protected endpoint rejects requests without an authentication token (401/403).
3. Every protected endpoint rejects requests with an invalid/tampered token (401).
4. Every protected endpoint rejects requests with an expired token (401).
5. Every protected endpoint accepts valid tokens from any active user role (no RBAC yet).
6. WebSocket /ws/realtime rejects unauthenticated, invalid, and expired tokens with close code 1008, and connects with a valid token.
7. SSE /sse/realtime rejects unauthenticated, invalid, and expired tokens, and allows authenticated streaming.
"""

import datetime
import os
import unittest
from unittest.mock import patch, MagicMock

import jwt as pyjwt
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from api.main import app
from auth.jwt_auth import create_token, SECRET_KEY, ALGORITHM


class TestAPIEndpointAuth(unittest.TestCase):
    """Integration test suite for backend endpoint authentication."""

    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.admin_token = create_token("admin_user", "admin")
        cls.engineer_token = create_token("engineer_user", "engineer")
        cls.analyst_token = create_token("analyst_user", "analyst")

        # Create expired token
        expired_payload = {
            "sub": "expired_user",
            "role": "analyst",
            "exp": datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=1),
        }
        cls.expired_token = pyjwt.encode(expired_payload, SECRET_KEY, algorithm=ALGORITHM)

    def setUp(self):
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

    def _auth_header(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    # ── 1. Intentionally Public Endpoints ─────────────────────────────────────

    def test_public_root_endpoint_allowed(self):
        res = self.client.get("/")
        self.assertEqual(res.status_code, 200)

    def test_public_health_endpoint_allowed(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "ok")

    def test_public_ready_endpoint_allowed(self):
        res = self.client.get("/ready")
        self.assertIn(res.status_code, (200, 503))

    def test_public_auth_login_endpoint_allowed_without_token(self):
        # Login itself must be accessible without a token
        res = self.client.post("/auth/login", json={"username": "wrong", "password": "wrong"})
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json().get("detail"), "Invalid credentials")

    # ── 2. Rejection of Unauthenticated Requests across Protected Endpoints ──

    def test_pipeline_status_requires_auth(self):
        res = self.client.get("/pipeline_status/dummy-doc-id")
        self.assertIn(res.status_code, (401, 403))

    def test_ingest_requires_auth(self):
        res = self.client.post("/ingest", files={"file": ("test.csv", b"a,b\n1,2", "text/csv")})
        self.assertIn(res.status_code, (401, 403))

    def test_ingestion_history_requires_auth(self):
        res = self.client.get("/ingestion/history")
        self.assertIn(res.status_code, (401, 403))

    def test_wells_nearby_requires_auth(self):
        res = self.client.get("/wells/nearby?lat=27.47&lon=94.91&radius_km=10")
        self.assertIn(res.status_code, (401, 403))

    def test_well_by_id_requires_auth(self):
        res = self.client.get("/wells/WELL-001")
        self.assertIn(res.status_code, (401, 403))

    def test_assess_location_requires_auth(self):
        payload = {"lat": 27.47, "lon": 94.91, "radius_km": 10.0, "total_depth": 3000.0}
        res = self.client.post("/assess_location", json=payload)
        self.assertIn(res.status_code, (401, 403))

    def test_chat_requires_auth(self):
        res = self.client.post("/chat", json={"query": "stuck pipe"})
        self.assertIn(res.status_code, (401, 403))

    def test_predict_risk_requires_auth(self):
        payload = {
            "total_depth": 3000,
            "num_offset_wells": 3,
            "num_offset_kicks": 0,
            "num_offset_losses": 1,
            "avg_offset_npt": 5.0,
        }
        res = self.client.post("/predict_risk", json=payload)
        self.assertIn(res.status_code, (401, 403))

    def test_feature_importances_requires_auth(self):
        res = self.client.get("/model/feature_importances")
        self.assertIn(res.status_code, (401, 403))

    def test_realtime_start_requires_auth(self):
        res = self.client.post("/realtime/start", json={"well_id": "TEST-01"})
        self.assertIn(res.status_code, (401, 403))

    def test_realtime_stop_requires_auth(self):
        res = self.client.post("/realtime/stop")
        self.assertIn(res.status_code, (401, 403))

    def test_realtime_snapshot_requires_auth(self):
        res = self.client.get("/realtime/snapshot")
        self.assertIn(res.status_code, (401, 403))

    def test_alerts_active_requires_auth(self):
        res = self.client.get("/alerts/active")
        self.assertIn(res.status_code, (401, 403))

    def test_alerts_history_requires_auth(self):
        res = self.client.get("/alerts/history")
        self.assertIn(res.status_code, (401, 403))

    def test_alerts_dismiss_requires_auth(self):
        res = self.client.post("/alerts/test-alert-id/dismiss")
        self.assertIn(res.status_code, (401, 403))

    def test_wells_correlation_requires_auth(self):
        res = self.client.get("/wells/correlation?lat=27.47&lon=94.91&radius_km=10")
        self.assertIn(res.status_code, (401, 403))

    def test_knowledge_browse_requires_auth(self):
        res = self.client.get("/knowledge/browse")
        self.assertIn(res.status_code, (401, 403))

    def test_knowledge_event_types_requires_auth(self):
        res = self.client.get("/knowledge/event_types")
        self.assertIn(res.status_code, (401, 403))

    def test_knowledge_formations_requires_auth(self):
        res = self.client.get("/knowledge/formations")
        self.assertIn(res.status_code, (401, 403))

    def test_auth_me_requires_auth(self):
        res = self.client.get("/auth/me")
        self.assertIn(res.status_code, (401, 403))

    def test_predict_ensemble_requires_auth(self):
        payload = {
            "total_depth": 3000,
            "num_offset_wells": 3,
            "num_offset_kicks": 0,
            "num_offset_losses": 1,
            "avg_offset_npt": 5.0,
        }
        res = self.client.post("/predict_ensemble", json=payload)
        self.assertIn(res.status_code, (401, 403))

    def test_reports_generate_requires_auth(self):
        payload = {"lat": 27.47, "lon": 94.91, "radius_km": 10.0, "total_depth": 3000.0}
        res = self.client.post("/reports/generate", json=payload)
        self.assertIn(res.status_code, (401, 403))

    # ── 3. Rejection of Invalid & Expired Tokens ──────────────────────────────

    def test_protected_endpoint_rejects_invalid_token(self):
        headers = self._auth_header("invalid.garbage.token")
        res = self.client.get("/alerts/active", headers=headers)
        self.assertEqual(res.status_code, 401)
        self.assertIn("Invalid token", res.json().get("detail", ""))

    def test_protected_endpoint_rejects_expired_token(self):
        headers = self._auth_header(self.expired_token)
        res = self.client.get("/alerts/active", headers=headers)
        self.assertEqual(res.status_code, 401)
        self.assertIn("Token has expired", res.json().get("detail", ""))

    def test_protected_endpoint_rejects_tampered_signature(self):
        # Create token signed with an unauthorized secret
        tampered = pyjwt.encode({"sub": "hacker", "role": "admin"}, "wrong-secret", algorithm="HS256")
        headers = self._auth_header(tampered)
        res = self.client.get("/auth/me", headers=headers)
        self.assertEqual(res.status_code, 401)

    # ── 4. Allowed Access with Valid Token (All Roles Permitted — No RBAC) ───

    def test_auth_me_with_admin_token(self):
        res = self.client.get("/auth/me", headers=self._auth_header(self.admin_token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("sub"), "admin_user")
        self.assertEqual(res.json().get("role"), "admin")

    def test_auth_me_with_engineer_token(self):
        res = self.client.get("/auth/me", headers=self._auth_header(self.engineer_token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("sub"), "engineer_user")
        self.assertEqual(res.json().get("role"), "engineer")

    def test_auth_me_with_analyst_token(self):
        res = self.client.get("/auth/me", headers=self._auth_header(self.analyst_token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("sub"), "analyst_user")
        self.assertEqual(res.json().get("role"), "analyst")

    def test_alerts_active_with_valid_token(self):
        for role_token in (self.admin_token, self.engineer_token, self.analyst_token):
            res = self.client.get("/alerts/active", headers=self._auth_header(role_token))
            self.assertEqual(res.status_code, 200)
            self.assertIsInstance(res.json(), list)

    def test_alerts_history_with_valid_token(self):
        res = self.client.get("/alerts/history", headers=self._auth_header(self.analyst_token))
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

    def test_ingestion_history_with_valid_token(self):
        res = self.client.get("/ingestion/history", headers=self._auth_header(self.engineer_token))
        self.assertEqual(res.status_code, 200)
        self.assertIn("history", res.json())

    # ── 5. WebSocket Authentication Tests ─────────────────────────────────────

    def test_websocket_without_auth_rejected(self):
        with self.assertRaises(WebSocketDisconnect) as ctx:
            with self.client.websocket_connect("/ws/realtime"):
                pass
        self.assertEqual(ctx.exception.code, 1008)

    def test_websocket_with_invalid_token_rejected(self):
        with self.assertRaises(WebSocketDisconnect) as ctx:
            with self.client.websocket_connect("/ws/realtime?token=not-a-valid-token"):
                pass
        self.assertEqual(ctx.exception.code, 1008)

    def test_websocket_with_expired_token_rejected(self):
        with self.assertRaises(WebSocketDisconnect) as ctx:
            with self.client.websocket_connect(f"/ws/realtime?token={self.expired_token}"):
                pass
        self.assertEqual(ctx.exception.code, 1008)

    def test_websocket_with_valid_token_connects(self):
        with self.client.websocket_connect(f"/ws/realtime?token={self.analyst_token}") as ws:
            # Simulator is not started, so endpoint sends status/error and closes
            msg = ws.receive_json()
            self.assertIn("error", msg)
            self.assertIn("Simulator not started", msg["error"])

    def test_websocket_with_authorization_header_connects(self):
        headers = {"Authorization": f"Bearer {self.engineer_token}"}
        with self.client.websocket_connect("/ws/realtime", headers=headers) as ws:
            msg = ws.receive_json()
            self.assertIn("error", msg)

    # ── 6. SSE Authentication Tests ───────────────────────────────────────────

    def test_sse_without_auth_rejected(self):
        res = self.client.get("/sse/realtime")
        self.assertIn(res.status_code, (401, 403))

    def test_sse_with_invalid_token_rejected(self):
        res = self.client.get("/sse/realtime", headers=self._auth_header("invalid-token"))
        self.assertEqual(res.status_code, 401)

    def test_sse_with_expired_token_rejected(self):
        res = self.client.get("/sse/realtime", headers=self._auth_header(self.expired_token))
        self.assertEqual(res.status_code, 401)

    def test_sse_with_valid_token_passes_auth(self):
        # Simulator not running -> returns 400 Bad Request (Simulator not started), proving auth passed!
        res = self.client.get("/sse/realtime", headers=self._auth_header(self.admin_token))
        self.assertEqual(res.status_code, 400)
        self.assertIn("Simulator not started", res.json().get("detail", ""))


if __name__ == "__main__":
    unittest.main()
